/**
 * @jest-environment node
 *
 * U63 tests: units hit from out of reach react by stance, capability, terrain,
 * visibility, anti-bait leash, explicit orders, and throttled UI05 alert.
 */

import fs from "node:fs";
import path from "node:path";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { AlertManager } from "../../../ui/alertModel.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { resolveWarheads } from "../damage.js";
import { resolveWeapons } from "../weapons.js";
import {
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../Component.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import {
    GUARD_CLOSE_IN_TILES,
    hasHoldSign,
    hasReachableFiringPosition,
    notifyOutOfReachHit
} from "../outOfReachReaction.js";
import { STANCES } from "../stances.js";

const TILE = 48;
const STEP = 1 / DEFAULT_SIM_TICK_HZ;
const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");

let gameData;

beforeAll(() => {
    const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
    const warheads = normalizeDefinitions(readJson("warheads.json"));
    const weapons = resolveWarheads(normalizeDefinitions(readJson("weapons.json")), warheads);
    const units = resolveWeapons(normalizeDefinitions(readJson("units.json")), weapons);
    const buildings = resolveWeapons(normalizeDefinitions(readJson("buildings.json")), weapons);
    const rules = readJson("rules.json");
    const factions = normalizeDefinitions(readJson("factions.json"));
    const armour = normalizeDefinitions(readJson("armour.json"));
    gameData = {
        units,
        buildings,
        weapons,
        warheads,
        factions,
        armour,
        rules,
        emotions: {},
        getTileSize: () => TILE,
        getFactionColor: () => 0xffffff,
        getPlaceholderTexture: () => null,
        getUnitInfo: (id) => units.get(id) || null,
        getBuildingInfo: (id) => buildings.get(id) || null
    };
});

function createArena({ width = 48, height = 32, buildTerrain = null } = {}) {
    const world = new World({ seed: 42 });
    const tileMap = new TileMap({ width, height, tileSize: TILE });
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            tileMap.setTerrain(x, y, TERRAIN.GROUND);
        }
    }
    if (buildTerrain) buildTerrain(tileMap);
    world.tileMap = tileMap;

    const pathfinding = new PathfindingSystem(world, tileMap);
    const projectileSystem = new ProjectileSystem(world, { tileMap, tileSize: TILE, combatRules: gameData.rules.combat });
    const combatSystem = new CombatSystem(world, projectileSystem, { tileMap, combatRules: gameData.rules.combat });
    const movement = new MovementSystem(world);
    const unitMovement = new UnitMovementSystem(world);
    const aiSystem = new AISystem(world);
    for (const sys of [movement, pathfinding, unitMovement, combatSystem, projectileSystem, aiSystem]) {
        world.addSystem(sys);
    }

    const commands = new CommandSystem();
    const factory = new EntityFactory(world, gameData, null, { headless: true });

    const spawnUnit = (unitType, tx, ty, side = "factionA", opts = {}) => {
        const x = (tx + 0.5) * TILE;
        const y = (ty + 0.5) * TILE;
        const e = factory.createPlayerUnit(unitType, x, y, side);
        if (opts.hp) {
            const h = e.getComponent(HealthComponent);
            h.maxHealth = opts.hp;
            h.currentHealth = opts.hp;
        }
        // The distances below are laid out for a tank that reaches 5 tiles, whatever its gun does in the data
        const rangeTiles = opts.rangeTiles ?? (unitType === "main-tank" ? 5 : undefined);
        if (rangeTiles !== undefined) {
            e.getComponent(CombatComponent).range = rangeTiles * TILE;
        }
        if (opts.damage !== undefined) {
            e.getComponent(CombatComponent).damage = opts.damage;
        }
        if (opts.stance) {
            issue(COMMAND_TYPES.STANCE, { entityIds: [e.id], stance: opts.stance }, side);
        }
        return e;
    };

    const spawnGun = (tx, ty, side = "factionB", { rangeTiles = 8, hp = 320, damage = 24, attackSpeed = 0.8 } = {}) => {
        const e = factory.createBuilding("turret", (tx + 0.5) * TILE, (ty + 0.5) * TILE, side);
        const t = e.getComponent(TransformComponent);
        t.rotation = Math.PI;
        const c = e.getComponent(CombatComponent);
        c.range = rangeTiles * TILE;
        c.damage = damage;
        c.attackSpeed = attackSpeed;
        c.turretRotation = Math.PI;
        c.turretTraverseRate = 0;
        const h = e.getComponent(HealthComponent);
        h.maxHealth = hp;
        h.currentHealth = hp;
        return e;
    };

    const issue = (type, payload, playerId = "factionA") => {
        commands.enqueue(type, payload, { tick: world.tick, playerId });
        return commands.processTick(world.tick, { world, pathfindingSystem: pathfinding });
    };

    const run = (seconds, each = null) => {
        const steps = Math.round(seconds * DEFAULT_SIM_TICK_HZ);
        for (let i = 0; i < steps; i++) {
            if (each) each(world.simTimeMs);
            world.update(STEP);
        }
    };

    return { world, tileMap, pathfinding, projectileSystem, factory, spawnUnit, spawnGun, issue, run };
}

function tilePos(entity) {
    const t = entity.getComponent(TransformComponent);
    return { x: t.x / TILE, y: t.y / TILE, px: t.x, py: t.y };
}

function distTiles(a, b) {
    const pa = tilePos(a);
    const pb = tilePos(b);
    return Math.hypot(pa.x - pb.x, pa.y - pb.y);
}

describe("U63: Shot at from out of reach", () => {
    test("measured gate case: 3 idle main tanks vs 1 range-8 gun at 7.5 tiles destroy the gun within 20s", () => {
        const arena = createArena();
        const tanks = [
            arena.spawnUnit("main-tank", 15, 14, "factionA"),
            arena.spawnUnit("main-tank", 15, 15, "factionA"),
            arena.spawnUnit("main-tank", 15, 16, "factionA")
        ];
        const gun = arena.spawnGun(22.5, 15, "factionB", { rangeTiles: 8, hp: 320, damage: 24 });

        let gunDeadAt = null;
        for (let s = 1; s <= 20; s++) {
            arena.run(1);
            if (!gun.active || gun.getComponent(HealthComponent).isDead) {
                gunDeadAt = s;
                break;
            }
        }

        expect(gunDeadAt).not.toBeNull();
        expect(gunDeadAt).toBeLessThanOrEqual(20);
        expect(tanks.every((t) => t.active && !t.getComponent(HealthComponent).isDead)).toBe(true);
    });

    test("stance AGGRESSIVE closes in beyond 8 tiles and destroys the gun", () => {
        const arena = createArena();
        const tank = arena.spawnUnit("main-tank", 12, 15, "factionA", { stance: STANCES.AGGRESSIVE, hp: 900 });
        const gun = arena.spawnGun(26, 15, "factionB", { rangeTiles: 16, hp: 200, damage: 12 });

        arena.run(28);
        expect(!gun.active || Boolean(gun.getComponent(HealthComponent)?.isDead)).toBe(true);
        expect(tilePos(tank).x).toBeGreaterThan(20);
    });

    test("stance GUARD closes in up to 8 tiles, destroys the gun, and returns to its original post", () => {
        const arena = createArena();
        const tank = arena.spawnUnit("main-tank", 15, 15, "factionA", { stance: STANCES.GUARD, hp: 1000 });
        const startPos = tilePos(tank);
        // Placed at 9.5 tiles (outside guard alertRadius=8, inside GUARD close-in 8 + tank range 5 = 13).
        const gun = arena.spawnGun(24.5, 15, "factionB", { rangeTiles: 12, hp: 120, damage: 20, attackSpeed: 1.5 });

        let closedIn = false;
        for (let i = 0; i < 24 * 15; i++) {
            arena.world.update(STEP);
            if (tilePos(tank).x > startPos.x + 1.5) closedIn = true;
            if (!gun.active || gun.getComponent(HealthComponent)?.isDead) break;
        }
        expect(closedIn).toBe(true);
        expect(!gun.active || Boolean(gun.getComponent(HealthComponent)?.isDead)).toBe(true);

        arena.run(16);
        const backPos = tilePos(tank);
        expect(Math.hypot(backPos.x - startPos.x, backPos.y - startPos.y)).toBeLessThanOrEqual(1.2);
    });

    test("stance RETURN_FIRE rallies 6-tile allies, fires back, and returns to post", () => {
        const arena = createArena();
        const hitTank = arena.spawnUnit("main-tank", 15, 15, "factionA", { stance: STANCES.RETURN_FIRE, hp: 1000 });
        const allyTank = arena.spawnUnit("main-tank", 15, 18, "factionA", { stance: STANCES.RETURN_FIRE, hp: 1000 });
        const allyStart = tilePos(allyTank);
        const gun = arena.spawnGun(22.5, 15, "factionB", { rangeTiles: 8, hp: 160, damage: 15 });

        let allyMoved = false;
        for (let i = 0; i < 22 * 15; i++) {
            arena.world.update(STEP);
            if (tilePos(allyTank).x > allyStart.x + 1.0) allyMoved = true;
            if (!gun.active || gun.getComponent(HealthComponent)?.isDead) break;
        }
        expect(allyMoved).toBe(true);
        expect(!gun.active || Boolean(gun.getComponent(HealthComponent)?.isDead)).toBe(true);
        expect(hitTank.active).toBe(true);

        arena.run(12);
        const back = tilePos(allyTank);
        expect(Math.hypot(back.x - allyStart.x, back.y - allyStart.y)).toBeLessThanOrEqual(1.5);
    });

    test("stance HOLD stays put and raises the overhead Hold sign", () => {
        const arena = createArena();
        const tank = arena.spawnUnit("main-tank", 15, 15, "factionA", { stance: STANCES.HOLD, hp: 1000 });
        const start = tilePos(tank);
        arena.spawnGun(22.5, 15, "factionB", { rangeTiles: 8, hp: 300, damage: 15, attackSpeed: 1.5 });

        arena.run(6);
        const after = tilePos(tank);
        expect(Math.hypot(after.x - start.x, after.y - start.y)).toBeLessThanOrEqual(0.05);
        expect(hasHoldSign(tank, arena.world.simTimeMs)).toBe(true);
    });

    test("soldiers far from a long-range gun back off out of reach instead of charging in", () => {
        const arena = createArena();
        const soldier = arena.spawnUnit("rifle", 18, 15, "factionA", { stance: STANCES.RETURN_FIRE, hp: 300 });
        const gun = arena.spawnGun(25, 15, "factionB", { rangeTiles: 8, hp: 300, damage: 8, attackSpeed: 1.5 });
        const initialDist = distTiles(soldier, gun);

        arena.run(8);
        expect(distTiles(soldier, gun)).toBeGreaterThan(initialDist + 1.5);
    });

    test("tanks hit by an enemy aircraft they cannot hurt back off out of reach", () => {
        const arena = createArena();
        const tank = arena.spawnUnit("main-tank", 18, 15, "factionA", { hp: 800 });
        const air = arena.world.createEntity();
        air.addComponent(new TransformComponent(24.5 * TILE, 15.5 * TILE));
        air.addComponent(new VelocityComponent(0, 0, 0));
        air.addComponent(new HealthComponent(300, "light"));
        air.addComponent(new UnitComponent("fighter", "factionB"));
        const airMove = Object.assign(new MovementComponent(), { movementClass: "air", speed: 0 });
        air.addComponent(airMove);
        air.addComponent(new CombatComponent(15, 8 * TILE, 1));
        arena.world.refreshEntity(air);

        const initialDist = distTiles(tank, air);
        notifyOutOfReachHit({
            world: arena.world,
            tileMap: arena.tileMap,
            target: tank,
            attacker: air,
            attackerId: air.id,
            attackerSide: "factionB",
            simTimeMs: arena.world.simTimeMs
        });
        arena.run(5);
        expect(distTiles(tank, air)).toBeGreaterThan(initialDist + 1.5);
    });

    test("idle unarmed vehicle drives away; moving unarmed vehicle drives on without turning around", () => {
        const arena = createArena();
        const idleTruck = arena.spawnUnit("supply-truck", 18, 15, "factionA");
        const movingTruck = arena.spawnUnit("supply-truck", 18, 17, "factionA");
        arena.issue(COMMAND_TYPES.MOVE, { entityIds: [movingTruck.id], x: 32.5 * TILE, y: 17.5 * TILE });
        const gun = arena.spawnGun(27.5, 15, "factionB", { rangeTiles: 11, hp: 300, damage: 5, attackSpeed: 1.5 });

        const idleStartDist = distTiles(idleTruck, gun);
        arena.run(6);
        expect(distTiles(idleTruck, gun)).toBeGreaterThan(idleStartDist + 1.5);
        expect(tilePos(movingTruck).x).toBeGreaterThan(21);
    });

    test("unseen shooter: units flee out of the hit place and never move toward the hidden shooter", () => {
        const arena = createArena();
        const tank = arena.spawnUnit("main-tank", 18, 15, "factionA", { hp: 800 });
        const gun = arena.spawnGun(25, 15, "factionB", { rangeTiles: 8, hp: 300, damage: 15, attackSpeed: 1.5 });
        arena.world.canSeeEntity = (side, entity) => side !== "factionA" || entity !== gun;

        const hitPlace = tilePos(tank);
        const startDistToGun = distTiles(tank, gun);
        arena.run(9);
        const end = tilePos(tank);
        expect(Math.hypot(end.x - hitPlace.x, end.y - hitPlace.y)).toBeGreaterThanOrEqual(4);
        expect(distTiles(tank, gun)).toBeGreaterThanOrEqual(startDistToGun + 3);
    });

    test("across an impassable river with no bridge, tanks back off instead of dying at the bank", () => {
        const arena = createArena({
            width: 48,
            height: 32,
            buildTerrain: (tileMap) => {
                // 6-tile river: tank range (5) from the west bank cannot reach the gun on the east bank.
                for (let y = 0; y < 32; y++) {
                    for (let x = 20; x <= 25; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
                }
            }
        });
        const tank = arena.spawnUnit("main-tank", 18, 15, "factionA", { hp: 800 });
        const gun = arena.spawnGun(27, 15, "factionB", { rangeTiles: 11, hp: 300, damage: 15, attackSpeed: 1.5 });
        expect(hasReachableFiringPosition(tank, gun, { tileMap: arena.tileMap, world: arena.world })).toBe(false);

        const initialDist = distTiles(tank, gun);
        arena.run(7);
        expect(distTiles(tank, gun)).toBeGreaterThan(initialDist + 1.5);
    });

    test("anti-bait: a poking gun cannot lure GUARD defenders beyond 8 tiles from their original post", () => {
        const arena = createArena();
        const defenders = [
            arena.spawnUnit("main-tank", 12, 14, "factionA", { stance: STANCES.GUARD, hp: 1200 }),
            arena.spawnUnit("main-tank", 12, 15, "factionA", { stance: STANCES.GUARD, hp: 1200 }),
            arena.spawnUnit("main-tank", 12, 16, "factionA", { stance: STANCES.GUARD, hp: 1200 })
        ];
        const posts = defenders.map((d) => tilePos(d));
        // Poke first from 7.5 tiles (within reach after closing <= 8 tiles), then pull back to 15 tiles away.
        const kiter = arena.spawnUnit("artillery", 19.5, 15, "factionB", { hp: 1200, damage: 10, rangeTiles: 13 });
        arena.issue(COMMAND_TYPES.STANCE, { entityIds: [kiter.id], stance: STANCES.HOLD }, "factionB");

        let maxDrift = 0;
        const track = () => {
            defenders.forEach((d, i) => {
                const p = tilePos(d);
                const drift = Math.hypot(p.x - posts[i].x, p.y - posts[i].y);
                if (drift > maxDrift) maxDrift = drift;
            });
        };

        arena.run(2, track);
        // Move kiter way beyond original post + 8 + 5 = 25 -> x = 27.5 (15.5 tiles away from post)
        const kt = kiter.getComponent(TransformComponent);
        kt.x = 27.5 * TILE;
        arena.run(16, track);

        expect(maxDrift).toBeLessThanOrEqual(GUARD_CLOSE_IN_TILES + 0.6);
        defenders.forEach((d, i) => {
            const p = tilePos(d);
            expect(Math.hypot(p.x - posts[i].x, p.y - posts[i].y)).toBeLessThanOrEqual(2.0);
        });
    });

    test("running MOVE order always wins over out-of-reach fire", () => {
        const arena = createArena();
        const tank = arena.spawnUnit("main-tank", 12, 15, "factionA", { hp: 900 });
        arena.spawnGun(18, 22, "factionB", { rangeTiles: 9, hp: 300, damage: 15 });
        arena.issue(COMMAND_TYPES.MOVE, { entityIds: [tank.id], x: 30.5 * TILE, y: 15.5 * TILE });

        arena.run(8);
        expect(tilePos(tank).x).toBeGreaterThan(19);
        expect(tank.getComponent(UnitComponent).outOfReachReaction).toBeNull();
    });

    test("player hears of out-of-reach fire once (UI05) with the hit location", () => {
        const arena = createArena();
        const alertManager = new AlertManager({ now: () => arena.world.simTimeMs });
        const emitted = [];
        arena.world.onOutOfReachFire = (ev) => {
            if (ev.side !== "factionA") return;
            const res = alertManager.push({ kind: "under-long-range-fire", x: ev.x, y: ev.y });
            if (res.emitted) emitted.push(res.alert);
        };

        arena.spawnUnit("main-tank", 15, 14, "factionA", { stance: STANCES.HOLD, hp: 1000 });
        arena.spawnUnit("main-tank", 15, 15, "factionA", { stance: STANCES.HOLD, hp: 1000 });
        arena.spawnUnit("main-tank", 15, 16, "factionA", { stance: STANCES.HOLD, hp: 1000 });
        arena.spawnGun(22.5, 15, "factionB", { rangeTiles: 8, hp: 300, damage: 12, attackSpeed: 1.5 });

        arena.run(6);
        expect(emitted).toHaveLength(1);
        expect(emitted[0].kind).toBe("under-long-range-fire");
        expect(Number.isFinite(emitted[0].x)).toBe(true);
        expect(Number.isFinite(emitted[0].y)).toBe(true);
    });
});
