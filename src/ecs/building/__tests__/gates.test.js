import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem, validateCommand } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { NavMap, gateClassFor } from "../../../pathfinding/NavMap.js";
import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../Component.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { isBlockingBuilding, isSolidBlastWall } from "../../combat/lineOfFire.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";
import { gateFootprint } from "../gates.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const WALL_X = 20;
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const gameData = { getBuildingInfo: (id) => buildingDefs.get(id), getPlaceholderTexture: () => PIXI.Texture.EMPTY, getTileSize: () => T, getFactionColor: () => 0xffffff };

/** A map cut in two by water with one gap of three tiles at 20, 9 to 11: the only way from west to east. */
function setUp({ gate = true, type = "blast-gate" } = {}) {
    Entity.nextId = 1;
    const match = createMatchState({ startingResources: { concrete: 200, steel: 200 } });
    const world = new World();
    const tileMap = new TileMap({ width: 40, height: 20, tileSize: T });
    for (let y = 0; y < 20; y++) if (y < 9 || y > 11) tileMap.setTerrain(WALL_X, y, TERRAIN.WATER);
    const pathfinding = new PathfindingSystem(world, tileMap);
    const refused = [];
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory: new EntityFactory(world, gameData), buildingDefs, rules: read("rules"), pathfinding,
        onRefused: (_, message) => refused.push(message)
    });
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), base]) world.addSystem(system);
    const commands = new CommandSystem();
    const run = (ticks, each = () => {}) => {
        for (let i = 0; i < ticks; i++) {
            commands.processTick(world.tick + 1, { world, match, buildingDefs, enforceOwnership: true, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
            each();
        }
    };
    const put = (id, tx, ty, { side = "factionA", facing = 0 } = {}) => {
        const def = buildingDefs.get(id);
        return base.putUp(id, side, { tx, ty, ...(def.effects?.isGate ? gateFootprint(def, facing) : { width: def.width, height: def.height }) });
    };
    const unit = (tx, ty, { side = "factionA", width = 1, movementClass = "tracked" } = {}) => {
        const entity = world.createEntity();
        const movement = Object.assign(new MovementComponent(), { speed: 150, navWidth: width, movementClass });
        for (const component of [new TransformComponent(tx * T, ty * T), new VelocityComponent(), movement, new HealthComponent(100), new UnitComponent("main-tank", side, 0, side)]) entity.addComponent(component);
        world.refreshEntity(entity);
        return entity;
    };
    const send = (entity, tx, ty) => entity.getComponent(MovementComponent).setTarget(tx * T, ty * T);
    const tileX = (entity) => entity.getComponent(TransformComponent).x / T;
    const order = (kind, payload, playerId = "factionA") => commands.enqueue(kind, payload, { tick: world.tick + 1, playerId });
    const built = gate ? put(type, WALL_X, 9, { facing: 1 }) : null;
    run(6);
    return { world, match, tileMap, base, pathfinding, commands, refused, run, put, unit, send, tileX, order, gate: built, leaves: built?.getComponent(BuildingComponent) };
}

describe("who gets through a gate", () => {
    test.each([["a soldier", 1, "infantry"], ["a tank", 2, "tracked"], ["the widest builder", 3, "wheeled"]])("%s of the owner drives through, and the gate opens and shuts by itself", (_, width, movementClass) => {
        const game = setUp();
        const mover = game.unit(12, 10.5, { width, movementClass });
        game.run(6);
        expect(game.leaves.gateOpen).toBe(0);
        game.send(mover, 30, 10.5);
        let widest = 0;
        let openInside = 1;
        game.run(15 * 12, () => {
            widest = Math.max(widest, game.leaves.gateOpen);
            if (Math.abs(game.tileX(mover) - WALL_X - 0.5) < 0.5) openInside = Math.min(openInside, game.leaves.gateOpen);
        });
        expect(game.tileX(mover)).toBeGreaterThan(28);
        expect(widest).toBe(1);
        expect(openInside).toBeGreaterThan(0.5);
        expect(game.leaves.gateOpen).toBe(0);
    });

    test("an ally gets through and an enemy does not, not even behind one of the owner's", () => {
        const game = setUp();
        game.world.diplomacy = null;
        const friend = game.unit(12, 9.5, { side: "factionB" });
        const enemy = game.unit(10, 10.5, { side: "factionC" });
        const own = game.unit(14, 10.5);
        for (const entity of [friend, enemy]) entity.getComponent(UnitComponent).team = null;
        game.match.players = ["A", "B", "C"].map((name) => ({ id: `faction${name}`, faction: `faction${name}`, team: name === "C" ? "east" : "west" }));
        game.run(6);
        for (const entity of [friend, enemy, own]) game.send(entity, 30, 10.5);
        game.run(15 * 15);
        expect(game.tileX(own)).toBeGreaterThan(25);
        expect(game.tileX(friend)).toBeGreaterThan(25);
        expect(game.tileX(enemy)).toBeLessThan(WALL_X);
    });

    test("a unit that only stands or drives past does not open it", () => {
        const game = setUp();
        const mover = game.unit(18, 6);
        game.run(6);
        game.send(mover, 18, 15);
        let widest = 0;
        game.run(15 * 6, () => { widest = Math.max(widest, game.leaves.gateOpen); });
        expect(game.tileX(mover)).toBeCloseTo(18, 0);
        expect(widest).toBe(0);
    });

    test("locked shut it stops everyone, locked open it stops nobody, and it can go back to opening by itself", () => {
        const game = setUp();
        const own = game.unit(12, 10.5);
        const enemy = game.unit(12, 9.5, { side: "factionB" });
        game.order(COMMAND_TYPES.LOCK_GATE, { entityId: game.gate.id, lock: "shut" });
        game.run(6);
        game.send(own, 30, 10.5);
        game.run(15 * 8);
        expect(game.tileX(own)).toBeLessThan(WALL_X);
        game.order(COMMAND_TYPES.LOCK_GATE, { entityId: game.gate.id, lock: "open" });
        game.run(15);
        expect(game.leaves.gateOpen).toBe(1);
        game.send(enemy, 30, 9.5);
        game.run(15 * 12);
        expect(game.tileX(enemy)).toBeGreaterThan(25);
        game.order(COMMAND_TYPES.LOCK_GATE, { entityId: game.gate.id, lock: null });
        game.run(30);
        expect(game.leaves.gateOpen).toBe(0);
        game.send(enemy, 12, 9.5);
        game.run(15 * 8);
        expect(game.tileX(enemy)).toBeGreaterThan(WALL_X);
    });

    test("a gate locked while somebody is in it waits until they are out, and nobody is thrown out of it", () => {
        const game = setUp();
        const own = game.unit(16, 10.5);
        game.run(6);
        game.send(own, WALL_X + 0.5, 10.5);
        game.run(15 * 4);
        expect(Math.abs(game.tileX(own) - WALL_X - 0.5)).toBeLessThan(0.3);
        game.order(COMMAND_TYPES.LOCK_GATE, { entityId: game.gate.id, lock: "shut" });
        game.run(45);
        expect(Math.abs(game.tileX(own) - WALL_X - 0.5)).toBeLessThan(0.3);
        game.send(own, 26, 10.5);
        game.run(15 * 6);
        expect(game.tileX(own)).toBeGreaterThan(24);
        game.send(own, 12, 10.5);
        game.run(15 * 6);
        expect(game.tileX(own)).toBeGreaterThan(WALL_X);
    });

    test("only the owner locks it, and only a gate can be locked", () => {
        const game = setUp();
        const wall = game.put("blast-wall", 25, 5);
        game.order(COMMAND_TYPES.LOCK_GATE, { entityId: game.gate.id, lock: "open" }, "factionB");
        game.order(COMMAND_TYPES.LOCK_GATE, { entityId: wall.id, lock: "open" });
        game.run(3);
        expect(game.leaves.gateLock).toBeNull();
        expect(wall.getComponent(BuildingComponent).gateLock).toBeNull();
        const check = (payload) => validateCommand({ type: COMMAND_TYPES.LOCK_GATE, tick: 1, playerId: "factionA", seq: 0, payload }).valid;
        expect([check({ entityId: 3, lock: "open" }), check({ entityId: 3, lock: null }), check({ entityId: 3, lock: "ajar" }), check({ lock: "open" })]).toEqual([true, true, false, false]);
    });

    test("shots stop at a shut gate and pass an open one, and always pass wire", () => {
        const game = setUp();
        const stops = (entity) => isSolidBlastWall(entity) || isBlockingBuilding(entity);
        expect(stops(game.gate)).toBe(true);
        game.order(COMMAND_TYPES.LOCK_GATE, { entityId: game.gate.id, lock: "open" });
        game.run(20);
        expect(stops(game.gate)).toBe(false);
        expect(stops(setUp({ type: "wire-gate" }).gate)).toBe(false);
    });

    test("when the gate is gone the way is open to all, and no ground is kept for it", () => {
        const game = setUp();
        const enemy = game.unit(12, 10.5, { side: "factionB" });
        const own = game.unit(12, 9.5);
        game.run(6);
        expect(own.getComponent(MovementComponent).gateClass).toBe("tracked@factionA");
        game.gate.active = false;
        game.run(6);
        expect(own.getComponent(MovementComponent).gateClass).toBeNull();
        expect([...game.pathfinding.nav.layers.keys()].filter((key) => key.includes("@"))).toEqual([]);
        game.send(enemy, 30, 10.5);
        game.run(15 * 12);
        expect(game.tileX(enemy)).toBeGreaterThan(25);
    });
});

test("the ground of a side with gates is the same whether it is copied or worked out from nothing", () => {
    const game = setUp();
    game.unit(5, 5);
    game.put("blast-gate", 30, 9, { facing: 1 });
    game.run(6);
    const { nav } = game.pathfinding;
    for (const width of [1, 2, 3]) {
        const copied = nav.layer(gateClassFor("tracked", "factionA"), width);
        const fresh = new NavMap(game.tileMap);
        for (const [id, sides] of nav.gates) fresh.gates.set(id, sides);
        fresh.map = game.tileMap;
        const worked = fresh.layer("tracked", width) && fresh.layer(gateClassFor("tracked", "factionA"), width);
        fresh.refresh(0, 0, game.tileMap.width - 1, game.tileMap.height - 1);
        expect([...copied.cost]).toEqual([...worked.cost]);
        expect([...copied.labels]).toEqual([...worked.labels]);
        expect([...copied.component]).toEqual([...worked.component]);
        expect(copied.sectors.map(({ nodes, dist }) => [nodes, [...dist]])).toEqual(worked.sectors.map(({ nodes, dist }) => [nodes, [...dist]]));
        expect(copied.componentOf(10 * 40 + 5)).toBe(copied.componentOf(10 * 40 + 25));
        expect(nav.layer("tracked", width).componentOf(10 * 40 + 5)).not.toBe(nav.layer("tracked", width).componentOf(10 * 40 + 25));
    }
});

describe("putting a gate down", () => {
    const withWall = () => {
        const game = setUp({ gate: false });
        game.put("hq", 2, 2);
        for (let y = 6; y < 13; y++) game.put("blast-wall", 9, y);
        game.run(3);
        const yard = game.base.yardOf("factionA");
        const hq = [...game.world.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "hq");
        yard.ready.push("blast-gate");
        yard.readyEntries.push({ itemId: "blast-gate", payer: hq.id, paid: { concrete: 14, steel: 10 } });
        return game;
    };
    const standing = (game, type) => [...game.world.entities].filter((e) => e.active && e.getComponent(BuildingComponent)?.buildingType === type);

    test("it turns with the wall, takes the place of three pieces and gives back what they cost", () => {
        const game = withWall();
        expect(game.base.gateFacing("factionA", "blast-gate", 9, 9)).toBe(1);
        expect(game.base.gateFacing("factionA", "blast-gate", 15, 9)).toBe(0);
        const { concrete } = getFactionResources(game.match, "factionA");
        game.order(COMMAND_TYPES.PLACE_BUILDING, { buildingType: "blast-gate", x: 9.5 * T, y: 9.5 * T, tileX: 9, tileY: 8, facing: 1 });
        game.run(4);
        expect(game.refused).toEqual([]);
        expect(standing(game, "blast-wall")).toHaveLength(4);
        const [gate] = standing(game, "blast-gate");
        expect(gate.getComponent(BuildingComponent)).toMatchObject({ footprintWidth: T, footprintHeight: 3 * T });
        expect([7, 8, 9, 10, 11].map((y) => game.tileMap.getBuildingAt(9, y) === gate.id)).toEqual([false, true, true, true, false]);
        expect(getFactionResources(game.match, "factionA").concrete - concrete).toBe(3 * buildingDefs.get("blast-wall").costs.concrete);
        const grid = game.base.wallGrid("factionA");
        expect(grid.joins("blast-wall", 9, 8, 0, 1)).toBe(true);
    });

    test("it does not go over another kind of wall, another building or someone else's wall", () => {
        const game = withWall();
        game.put("wire-fence", 15, 8);
        game.put("blast-wall", 15, 14, { side: "factionB" });
        game.run(3);
        const valid = (tx, ty, facing) => game.base.evaluate("factionA", "blast-gate", tx, ty, null, facing).valid;
        expect([valid(9, 8, 1), valid(8, 8, 0), valid(15, 7, 1), valid(15, 13, 1), valid(3, 3, 0)]).toEqual([true, true, false, false, false]);
    });
});

test("a saved match keeps how a gate is locked and how far it is open, and a replay plays the same", () => {
    const play = (orders) => {
        const game = setUp();
        game.mover = game.unit(12, 10.5, { width: 2 });
        game.run(6);
        orders(game);
        return game;
    };
    const recorder = new ReplayRecorder({ seed: 7 });
    const live = play((game) => {
        recorder.recordCommand(game.order(COMMAND_TYPES.MOVE, { entityIds: [game.mover.id], x: 30 * T, y: 10.5 * T }));
        game.run(25);
        recorder.recordCommand(game.order(COMMAND_TYPES.LOCK_GATE, { entityId: game.gate.id, lock: "open" }));
        game.run(6);
    });
    const json = serializeMatch({ world: live.world, match: live.match, commandSystem: live.commands });
    const { gateOpen } = live.leaves;
    expect(gateOpen).toBeGreaterThan(0);
    live.run(120);
    recorder.finish({ finalTick: live.world.tick, finalHash: hashSimState(live.world) });

    const again = play(() => {});
    const player = new ReplayPlayer(recorder.toJSON());
    player.currentTick = again.world.tick;
    expect(player.runToEnd({ world: again.world, match: again.match, buildingDefs, enforceOwnership: true, onEvent: (event) => again.base.handleCommand(event) }).matchesExpected).toBe(true);

    const loaded = setUp({ gate: false });
    Object.assign(loaded.match, deserializeMatch(json, { world: loaded.world, commandSystem: loaded.commands }).match);
    const gate = [...loaded.world.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "blast-gate").getComponent(BuildingComponent);
    expect(gate).toMatchObject({ gateLock: "open", gateOpen });
    loaded.run(120);
    const mover = [...loaded.world.entities].find((e) => e.hasComponent(UnitComponent));
    expect(loaded.tileX(mover)).toBeGreaterThan(28);
});
