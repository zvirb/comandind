/**
 * Deterministic tests for AB05: Mines: lay, find, clear and friendly avoidance.
 */

import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../Component.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { SelectionSystem } from "../../SelectionSystem.js";
import { StealthSystem } from "../../StealthSystem.js";
import { World } from "../../World.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TileMap } from "../../../map/TileMap.js";
import { isVitalBuildingEntity } from "../../../game/winConditions.js";
import {
    DEFAULT_MINE_RULES,
    MineSystem,
    MinefieldComponent,
    isMineClearerUnit,
    isMineEntity
} from "../MineSystem.js";

const T = DEFAULT_TILE_SIZE;

function makeMap(width = 24, height = 16) {
    const map = new TileMap({ width, height, tileSize: T });
    map.terrain.fill(TERRAIN.GROUND);
    return map;
}

function makeHarness({ withPathfinding = false } = {}) {
    const world = new World();
    const tileMap = makeMap();
    const stealth = new StealthSystem(world, { tileSize: T });
    const mines = new MineSystem(world, { tileMap, tileSize: T });
    const commands = new CommandSystem({ defaultPlayerId: "factionB" });
    world.addSystem(stealth);
    let pathfinding = null;
    if (withPathfinding) {
        world.addSystem(new MovementSystem(world));
        pathfinding = new PathfindingSystem(world, tileMap);
        world.addSystem(pathfinding);
        world.addSystem(new UnitMovementSystem(world));
    }
    world.addSystem(mines);
    return { world, tileMap, stealth, mines, commands, pathfinding };
}

function addUnit(world, unitType, tx, ty, faction, {
    unitClass = "infantry",
    movementClass = unitClass === "vehicle" ? "wheeled" : (unitClass === "air" ? "air" : "infantry"),
    hp = 300,
    speed = 120
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
    const u = new UnitComponent(unitType, faction, 100, faction);
    u.unitClass = unitClass;
    e.addComponent(u);
    e.addComponent(new HealthComponent(hp, unitClass === "vehicle" ? "light" : "none"));
    const mv = new MovementComponent();
    mv.movementClass = movementClass;
    mv.speed = speed;
    e.addComponent(mv);
    e.addComponent(new VelocityComponent(0, 0, speed));
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

function addMinefield(world, tx, ty, faction = "factionB", { constructing = false } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
    const b = new BuildingComponent("minefield", faction, 160, faction);
    b.blocksGround = false;
    b.constructing = constructing;
    b.footprintWidth = T;
    b.footprintHeight = T;
    e.addComponent(b);
    e.addComponent(new HealthComponent(90, "none"));
    world.refreshEntity(e);
    return e;
}

function step(world, commands, seconds, hz = 10) {
    const dt = 1 / hz;
    const ticks = Math.round(seconds * hz);
    for (let i = 0; i < ticks; i++) {
        if (commands) commands.processTick(world.tick + 1, { world });
        world.update(dt);
    }
}

describe("AB05 Mines: lay, find, clear and friendly avoidance", () => {
    test("NALF saboteur lays single mines on passable ground and obeys cooldown", () => {
        const { world, tileMap, mines, commands } = makeHarness();
        tileMap.setTerrain(12, 8, TERRAIN.WATER);
        const sab = addUnit(world, "saboteur", 8, 8, "factionB", { unitClass: "infantry" });

        commands.enqueue(
            COMMAND_TYPES.LAY_MINE,
            { entityIds: [sab.id], x: 8.5 * T, y: 8.5 * T },
            { tick: world.tick + 1, playerId: "factionB" }
        );
        step(world, commands, 0.5);
        expect(mines.getActiveMines()).toHaveLength(1);
        const [mine] = mines.getActiveMines();
        expect(isMineEntity(mine)).toBe(true);
        expect(mine.getComponent(MinefieldComponent)).toMatchObject({
            kind: "single-mine",
            chargesRemaining: 1,
            maxCharges: 1
        });

        // Cooldown prevents immediate second mine on adjacent tile.
        expect(mines.laySingleMine(sab, { x: 9.5 * T, y: 8.5 * T })).toEqual({ ok: false, reason: "cooldown" });

        // Impassable water tile rejected after cooldown expires.
        world.simTimeMs += DEFAULT_MINE_RULES.saboteurLayCooldownMs + 1;
        expect(mines.laySingleMine(sab, { x: 12.5 * T, y: 8.5 * T })).toEqual({ ok: false, reason: "impassable_tile" });

        // Built 1x1 minefield auto-hydrates with 3 charges once finished.
        const field = addMinefield(world, 15, 8, "factionB", { constructing: false });
        step(world, commands, 0.1);
        expect(field.getComponent(MinefieldComponent)).toMatchObject({
            kind: "minefield",
            chargesRemaining: 3,
            maxCharges: 3
        });
    });

    test("mines stay hidden from ordinary infantry and reveal only to detectors", () => {
        const { world, stealth, mines } = makeHarness();
        const mine = mines.spawnMineEntity({ x: 10.5 * T, y: 8.5 * T, faction: "factionB" });
        const sab = addUnit(world, "saboteur", 10, 8, "factionB", { unitClass: "infantry" });

        // Ordinary enemy rifle standing on top of the mine does NOT reveal it.
        const rifle = addUnit(world, "rifle", 10, 8, "factionA", { unitClass: "infantry" });
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionA", mine)).toBe(false);
        expect(stealth.canSideSeeTarget("factionA", sab)).toBe(true);
        rifle.active = false;

        // Owner always sees own mine.
        expect(stealth.canSideSeeTarget("factionB", mine)).toBe(true);

        // UNCC Field Engineer detects mines at 3 tiles, not saboteur.
        const eng = addUnit(world, "field-engineer", 12, 8, "factionA", { unitClass: "infantry" });
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionA", mine)).toBe(true);
        expect(stealth.canSideSeeTarget("factionA", sab)).toBe(false);
        eng.active = false;

        // UNCC Breaching Tank detects mines at 3 tiles, not saboteur.
        const breach = addUnit(world, "breaching-tank", 13, 8, "factionA", { unitClass: "vehicle", movementClass: "tracked" });
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionA", mine)).toBe(true);
        expect(stealth.canSideSeeTarget("factionA", sab)).toBe(false);
        breach.active = false;

        // GEC Chemical Survey Engineer detects mines at 4 tiles.
        const survey = addUnit(world, "survey-engineer", 14, 8, "factionC", { unitClass: "infantry" });
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionC", mine)).toBe(true);
        survey.active = false;

        // GEC Rangefinder Recon Car detects mines at 7 tiles.
        const recon = addUnit(world, "rangefinder-car", 17, 8, "factionC", { unitClass: "vehicle", movementClass: "wheeled" });
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionC", mine)).toBe(true);
        recon.active = false;

        // Outside detector range, hidden again.
        stealth.invalidateCache();
        expect(stealth.canSideSeeTarget("factionC", mine)).toBe(false);
    });

    test("mines detonate only under enemy ground vehicles (never infantry, air, own vehicles, or breaching tank)", () => {
        const { world, mines } = makeHarness();
        const mine = mines.spawnMineEntity({ x: 10.5 * T, y: 8.5 * T, faction: "factionB", kind: "single-mine" });

        const ownTank = addUnit(world, "main-tank", 10, 8, "factionB", { unitClass: "vehicle", movementClass: "tracked", hp: 400 });
        const enemyInf = addUnit(world, "rifle", 10, 8, "factionA", { unitClass: "infantry", hp: 100 });
        const enemyAir = addUnit(world, "jet-fighter", 10, 8, "factionA", { unitClass: "air", movementClass: "air", hp: 150 });
        step(world, null, 0.2);

        expect(isMineEntity(mine)).toBe(true);
        expect(ownTank.getComponent(HealthComponent).currentHealth).toBe(400);
        expect(enemyInf.getComponent(HealthComponent).currentHealth).toBe(100);
        expect(enemyAir.getComponent(HealthComponent).currentHealth).toBe(150);

        // Enemy truck triggers single mine and takes blast damage; mine is consumed.
        const enemyTruck = addUnit(world, "troop-carrier", 10, 8, "factionA", { unitClass: "vehicle", movementClass: "tracked", hp: 400 });
        step(world, null, 0.2);
        expect(enemyTruck.getComponent(HealthComponent).currentHealth).toBeLessThan(400);
        expect(isMineEntity(mine)).toBe(false);
    });

    test("breaching tank plows mines safely; field and survey engineers disarm detected mines with zero blast", () => {
        const { world, mines, stealth, commands } = makeHarness();
        const m1 = mines.spawnMineEntity({ x: 10.5 * T, y: 8.5 * T, faction: "factionB", kind: "single-mine" });
        const m2 = mines.spawnMineEntity({ x: 14.5 * T, y: 8.5 * T, faction: "factionB", kind: "single-mine" });
        const m3 = mines.spawnMineEntity({ x: 18.5 * T, y: 8.5 * T, faction: "factionB", kind: "single-mine" });

        // Breaching tank plows m1 within 1.4 tiles with 0 damage.
        const breach = addUnit(world, "breaching-tank", 9.3, 8, "factionA", { unitClass: "vehicle", movementClass: "tracked", hp: 500 });
        expect(isMineClearerUnit(breach)).toBe(true);
        step(world, commands, 0.2);
        expect(isMineEntity(m1)).toBe(false);
        expect(breach.getComponent(HealthComponent).currentHealth).toBe(500);

        // Field engineer disarms m2 via right-click CLEAR_MINE resolution + command.
        const fieldEng = addUnit(world, "field-engineer", 13.8, 8, "factionA", { unitClass: "infantry", hp: 100 });
        stealth.invalidateCache();
        const order = SelectionSystem.prototype.resolveRightClickOrder.call({
            selectedEntities: new Set([fieldEng]),
            playerFaction: "factionA",
            world,
            getEntityAtPosition: () => m2
        }, { worldPos: { x: 14.5 * T, y: 8.5 * T } });
        expect(order).toMatchObject({ kind: "clear_mine", target: m2, clearerIds: [fieldEng.id] });

        commands.enqueue(COMMAND_TYPES.CLEAR_MINE, { entityIds: [fieldEng.id], targetId: m2.id }, { tick: world.tick + 1, playerId: "factionA" });
        step(world, commands, 2.0);
        expect(isMineEntity(m2)).toBe(false);
        expect(fieldEng.getComponent(HealthComponent).currentHealth).toBe(100);

        // GEC Survey Engineer auto-disarms detected m3 within 2.5 tiles.
        const survey = addUnit(world, "survey-engineer", 17.5, 8, "factionC", { unitClass: "infantry", hp: 100 });
        stealth.invalidateCache();
        step(world, commands, 2.0);
        expect(isMineEntity(m3)).toBe(false);
        expect(survey.getComponent(HealthComponent).currentHealth).toBe(100);
    });

    test("own vehicles route around friendly mines while enemy vehicles hit undetected mines", () => {
        const { world, mines, pathfinding, commands } = makeHarness({ withPathfinding: true });
        const mine = addMinefield(world, 10, 8, "factionB");
        const friendlyTruck = addUnit(world, "mine-truck", 6, 8, "factionB", { unitClass: "vehicle", movementClass: "wheeled", hp: 300, speed: 120 });

        // Friendly truck avoids own minefield and arrives intact on the east side.
        expect(mines.getAvoidZonesForEntity(friendlyTruck)).toHaveLength(1);
        const enemyTank = addUnit(world, "main-tank", 6, 12, "factionA", { unitClass: "vehicle", movementClass: "tracked", hp: 400 });
        // Undetected enemy mine is NOT in enemy tank's avoid zones.
        expect(mines.getAvoidZonesForEntity(enemyTank)).toHaveLength(0);

        commands.enqueue(
            COMMAND_TYPES.MOVE,
            { entityIds: [friendlyTruck.id], x: 14.5 * T, y: 8.5 * T },
            { tick: world.tick + 1, playerId: "factionB" }
        );

        let minDist = Infinity;
        for (let i = 0; i < 160; i++) {
            commands.processTick(world.tick + 1, { world, pathfindingSystem: pathfinding });
            world.update(0.1);
            const pos = friendlyTruck.getComponent(TransformComponent);
            const d = Math.hypot(pos.x - 10.5 * T, pos.y - 8.5 * T);
            if (d < minDist) minDist = d;
        }
        const finalPos = friendlyTruck.getComponent(TransformComponent);
        expect(finalPos.x).toBeGreaterThan(13 * T);
        expect(minDist).toBeGreaterThan(0.75 * T);
        expect(isMineEntity(mine)).toBe(true);
    });

    test("friendly vehicle already in motion re-routes around a mine laid mid-journey", () => {
        const { world, mines, pathfinding, commands } = makeHarness({ withPathfinding: true });
        const truck = addUnit(world, "mine-truck", 4, 8, "factionB", { unitClass: "vehicle", movementClass: "wheeled", hp: 300, speed: 120 });

        commands.enqueue(
            COMMAND_TYPES.MOVE,
            { entityIds: [truck.id], x: 15.5 * T, y: 8.5 * T },
            { tick: world.tick + 1, playerId: "factionB" }
        );
        step(world, commands, 0.5);
        expect(truck.getComponent(TransformComponent).x).toBeGreaterThan(4.5 * T);

        // Lay a friendly single mine directly ahead of the moving truck.
        const midMine = mines.spawnMineEntity({ x: 10.5 * T, y: 8.5 * T, faction: "factionB", kind: "single-mine" });

        let minDist = Infinity;
        for (let i = 0; i < 180; i++) {
            commands.processTick(world.tick + 1, { world, pathfindingSystem: pathfinding });
            world.update(0.1);
            const pos = truck.getComponent(TransformComponent);
            const d = Math.hypot(pos.x - 10.5 * T, pos.y - 8.5 * T);
            if (d < minDist) minDist = d;
        }
        expect(truck.getComponent(TransformComponent).x).toBeGreaterThan(14 * T);
        expect(minDist).toBeGreaterThan(0.75 * T);
        expect(isMineEntity(midMine)).toBe(true);
    });

    test("MinefieldComponent survives save/load and minefields are non-vital buildings", () => {
        const { world, mines } = makeHarness();
        const mine = addMinefield(world, 8, 8, "factionB");
        step(world, null, 0.1);
        const mc = mine.getComponent(MinefieldComponent);
        mc.chargesRemaining = 2;
        mc.disarmProgressMs = 600;

        expect(isVitalBuildingEntity(mine)).toBe(false);
        expect(mines.getActiveMines()).toHaveLength(1);

        const saved = serializeMatch({ world });
        const restoredWorld = new World();
        deserializeMatch(saved, { world: restoredWorld });
        const restored = [...restoredWorld.entities].find((e) => e.id === mine.id);
        expect(restored.getComponent(MinefieldComponent)).toMatchObject({
            kind: "minefield",
            chargesRemaining: 2,
            maxCharges: 3,
            disarmProgressMs: 600
        });
    });
});
