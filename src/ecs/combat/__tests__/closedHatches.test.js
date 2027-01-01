/**
 * C26: bullets don't shoot a tank to pieces, they blind it.
 */
import fs from "node:fs";
import * as PIXI from "pixi.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { CombatComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { SelectionSystem } from "../../SelectionSystem.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { ownSightTiles } from "../artillerySpotting.js";
import { CLOSED_HATCHES, areHatchesClosed, closeHatches } from "../closedHatches.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { hitOn, targetCost } from "../targeting.js";

const TILE = 48;
const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const at = (tiles) => (32 + tiles) * TILE;

let data, world, factory;

beforeEach(async () => {
    data = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const tileMap = new TileMap({ width: 64, height: 64, tileSize: TILE });
    world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world, null, { tileMap, combatRules: data.rules.combat }));
    world.addSystem(new ProjectileSystem(world, { tileSize: TILE, tileMap, combatRules: data.rules.combat }));
    factory = new EntityFactory(world, data);
});

const unit = (id, x, side = "factionA", y = 0, facing = null) => {
    const entity = factory.createPlayerUnit(id, at(x), at(y), side);
    if (facing !== null) entity.getComponent(TransformComponent).rotation = facing;
    return entity;
};
const healthOf = (entity) => entity.getComponent(HealthComponent).currentHealth;
const maxOf = (entity) => entity.getComponent(HealthComponent).maxHealth;
const combatOf = (entity) => entity.getComponent(CombatComponent);
const targetOf = (entity) => combatOf(entity).target;
const isDown = (entity) => !entity.active || entity.getComponent(HealthComponent).isDead;
const run = (seconds) => {
    for (let i = 0; i < Math.round(seconds * 15); i++) world.update(1 / 15);
};

describe("closed hatches", () => {
    test("bullets do no harm from the front and sides, a little from behind, and full harm to light vehicles", () => {
        const rifleman = unit("containment-rifleman", 0);
        const gun = combatOf(rifleman);
        const from = (tankFacing) => hitOn(gun, unit("salvaged-tank", 3, "factionB", 0, tankFacing), 1, rifleman);
        expect(from(Math.PI)).toBe(0);
        expect(from(Math.PI / 2)).toBe(0);
        expect(from(0)).toBeGreaterThan(0);
        expect(from(0)).toBeLessThan(hitOn(gun, unit("gun-jeep", 3, "factionB", 0, 0), 1, rifleman));
        // A builder is armoured as heavily, but it is no tank
        expect(hitOn(gun, unit("builder", 3, "factionB", 0, Math.PI), 1, rifleman)).toBeGreaterThan(0);
    });

    test("every tank has hatches, and work vehicles have none", () => {
        const withHatches = [...data.units.values()].filter((def) => def.hatches).map((def) => def.id);
        expect(withHatches).toEqual(expect.arrayContaining(["main-tank", "line-tank", "heavy-gun-tank", "salvaged-tank", "ambush-gun"]));
        for (const id of ["builder", "harvester", "containment-rifleman", "patrol-car"]) expect(withHatches).not.toContain(id);
    });

    test("rifle fire leaves a tank whole, closes its hatches and takes away part of its sight", () => {
        const tank = unit("line-tank", 0, "factionA", 0, 0);
        combatOf(tank).damage = 0;
        const open = ownSightTiles(tank);
        for (let i = 0; i < 4; i++) unit("militia-fighter", 4, "factionB", i - 2);
        run(5);
        expect(healthOf(tank)).toBe(maxOf(tank));
        expect(areHatchesClosed(tank)).toBe(true);
        expect(ownSightTiles(tank)).toBe(Math.round(open * CLOSED_HATCHES.sightShare));
    });

    test("they open again ten seconds after the last bullet", () => {
        const tank = unit("line-tank", 0);
        closeHatches(tank, { warhead: "small-arms" }, world.simTimeMs);
        run(CLOSED_HATCHES.durationMs / 1000 - 1);
        expect(areHatchesClosed(tank)).toBe(true);
        run(1.2);
        expect(areHatchesClosed(tank)).toBe(false);
        closeHatches(tank, { warhead: "armour-piercing" }, world.simTimeMs);
        expect(areHatchesClosed(tank)).toBe(false);
    });

    test("the turret turns half as fast", () => {
        const turned = (closed) => {
            const tank = unit("line-tank", closed ? 0 : 20, "factionA", 0, 0);
            unit("harvester", closed ? 0 : 20, "factionB", 5);
            if (closed) closeHatches(tank, { warhead: "small-arms" }, world.simTimeMs);
            const before = combatOf(tank).turretRotation ?? 0;
            run(0.5);
            return Math.abs((combatOf(tank).turretRotation ?? 0) - before);
        };
        const open = turned(false);
        expect(open).toBeGreaterThan(0);
        expect(turned(true)).toBeLessThan(open * 0.75);
    });

    test("soldiers right beside it are not noticed, vehicles and soldiers farther off are", () => {
        const tank = unit("line-tank", 0);
        const near = unit("recoilless-gunner", 2, "factionB");
        const cost = (target, tiles) => targetCost(tank, target, tiles * TILE);
        expect(cost(near, 2)).toBeLessThan(Infinity);
        closeHatches(tank, { warhead: "small-arms" }, world.simTimeMs);
        expect(cost(near, 2)).toBe(Infinity);
        expect(cost(near, 4)).toBeLessThan(Infinity);
        expect(cost(unit("gun-jeep", 2, "factionB", 1), 2)).toBeLessThan(Infinity);
    });

    test("a save in the middle of it keeps the hatches closed for as long", () => {
        const tank = unit("line-tank", 0);
        closeHatches(tank, { warhead: "small-arms" }, world.simTimeMs);
        const until = tank.getComponent(UnitComponent).hatchesClosedUntilMs;
        const save = JSON.parse(JSON.stringify(serializeMatch({ world, tileMap: new TileMap({ width: 64, height: 64 }) })));
        const loaded = new World();
        deserializeMatch(save, { world: loaded, tileMap: new TileMap({ width: 64, height: 64 }) });
        const copy = [...loaded.entities].map((entry) => entry[1] ?? entry).find((entity) => entity.getComponent(UnitComponent)?.hatches);
        expect(copy.getComponent(UnitComponent).hatchesClosedUntilMs).toBe(until);
    });
});

describe("choice of target", () => {
    test("riflemen shoot what they can hurt before a nearer tank, and blind the tank if there is nothing else", () => {
        const rifleman = unit("containment-rifleman", 0);
        const tank = unit("salvaged-tank", 2, "factionB", 0, Math.PI);
        combatOf(tank).damage = 0;
        run(2);
        expect(targetOf(rifleman)).toBe(tank);
        const soldier = unit("militia-fighter", 4, "factionB", 1);
        run(1.5);
        expect(targetOf(rifleman)).toBe(soldier);
    });

    test("launchers still take the tank first", () => {
        const launcher = unit("bazooka-soldier", 0);
        const tank = unit("salvaged-tank", 4, "factionB", 0, Math.PI);
        run(1);
        expect(targetOf(launcher)).toBe(tank);
    });

    test("an order against a tank that nobody selected can hurt is explained once per match", () => {
        const notices = [];
        const selection = Object.create(SelectionSystem.prototype);
        Object.assign(selection, { world, onNotice: (message) => notices.push(message), selectedEntities: new Set([unit("containment-rifleman", 0)]) });
        const tank = unit("salvaged-tank", 3, "factionB", 0, Math.PI);
        selection.warnIfUseless(unit("gun-jeep", 3, "factionB", 2).id);
        expect(notices).toHaveLength(0);
        selection.warnIfUseless(tank.id);
        selection.warnIfUseless(tank.id);
        expect(notices).toHaveLength(1);
        expect(notices[0]).toMatch(/hatches/);
        const withLauncher = Object.assign(Object.create(SelectionSystem.prototype), { world, onNotice: (message) => notices.push(message), selectedEntities: new Set([unit("bazooka-soldier", 0)]) });
        withLauncher.warnIfUseless(tank.id);
        expect(notices).toHaveLength(1);
    });
});

describe("each side has an answer in its first tier", () => {
    test.each([
        ["factionA", "bazooka-soldier", "salvaged-tank"],
        ["factionB", "recoilless-gunner", "line-tank"],
        ["factionC", "rocket", "line-tank"]
    ])("%s: six of %s with riflemen beat one %s", (side, launcher, tankId) => {
        const definition = data.units.get(launcher);
        expect(definition.tier).toBe(1);
        expect(definition.factions).toContain(side);
        const enemy = side === "factionB" ? "factionA" : "factionB";
        const tank = unit(tankId, 5, enemy, 0, Math.PI);
        const team = [0, 1, 2, 3, 4, 5].map((i) => unit(launcher, 0, side, i - 3));
        for (let i = 0; i < 4; i++) unit("rifle", 1, side, i - 2);
        run(60);
        expect(isDown(tank)).toBe(true);
        expect(team.some((entity) => !isDown(entity))).toBe(true);
    });
});
