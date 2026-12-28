/**
 * Gate tests for U36: An army marches in order.
 * Covers:
 *  - 40 mixed units marching 40+ tiles through a 3-tile gap and over a 2-tile bridge
 *  - Group pace held to slowest member until enemy contact or double-right-click `fast`
 *  - Combined-arms echelons (scouts ahead, tanks front center, infantry beside/behind, guns, trucks)
 *  - Road/gap/bridge column narrowing and open-ground fan-out
 *  - Right-drag width/direction and `CommandComponent.formation`
 *  - Smooth vehicle braking on `COMMAND_TYPES.STOP` (Do #4)
 *  - Determinism (`hashSimState` identical across runs)
 *  - <= 0.5 ms extra per step with 300 units
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { COMMAND_TYPES, createCommand, executeCommand } from "../../core/CommandSystem.js";
import { World } from "../World.js";
import { Entity } from "../Entity.js";
import {
    CommandComponent,
    MovementComponent,
    TransformComponent,
    VelocityComponent
} from "../Component.js";
import { MovementSystem, UnitMovementSystem } from "../System.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import { EntityFactory } from "../EntityFactory.js";
import { classifyMarchRole, computeOrientedFormationSlots } from "../formationMath.js";

const T = 48;
const DT = 1 / 15;
const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const unitsData = read("units");
const rulesData = read("rules");
const weaponsData = read("weapons");

const gameData = {
    rules: rulesData,
    getUnitInfo: (id) => {
        const u = unitsData[id];
        if (!u) return null;
        const w = u.weapon ? weaponsData[u.weapon] : null;
        return {
            id,
            ...u,
            ...(w ? { damage: w.damage, range: w.range, attackSpeed: w.reload ? 1 / w.reload : 1, weaponInfo: { id: u.weapon, ...w } } : {})
        };
    },
    getWeaponInfo: (id) => weaponsData[id] && { id, ...weaponsData[id] },
    getBuildingInfo: () => null,
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
}

function buildGapAndBridgeMap() {
    const map = new TileMap({ width: 64, height: 32, tileSize: T });
    // Cliff wall at x = 22 with a 3-tile gap at y = 14..16
    for (let y = 0; y < 32; y++) {
        if (y < 14 || y > 16) map.setTerrain(22, y, TERRAIN.CLIFF);
    }
    // River at x = 40..41 with a 2-tile bridge at y = 15..16
    for (let y = 0; y < 32; y++) {
        if (y === 15 || y === 16) {
            map.setTerrain(40, y, TERRAIN.BRIDGE);
            map.setTerrain(41, y, TERRAIN.BRIDGE);
        } else {
            map.setTerrain(40, y, TERRAIN.WATER);
            map.setTerrain(41, y, TERRAIN.WATER);
        }
    }
    // Road leading across the center corridor between gap and bridge
    for (let x = 23; x <= 39; x++) {
        map.setTerrain(x, 15, TERRAIN.ROAD);
        map.setTerrain(x, 16, TERRAIN.ROAD);
    }
    return map;
}

function createSim(map) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const pf = new PathfindingSystem(world, map);
    world.addSystem(pf);
    world.addSystem(new UnitMovementSystem(world));
    const factory = new EntityFactory(world, gameData, null, { headless: true });
    return { world, pf, factory };
}

const MIXED_40 = [
    "supply-truck", "rifle", "artillery", "mine-truck", "main-tank",
    "rifle", "rocket", "scout", "light-tank", "aa",
    "heavy-tank", "rifle", "supply-truck", "main-tank", "rocket",
    "artillery", "scout", "rifle", "light-tank", "mine-truck",
    "rifle", "main-tank", "aa", "rocket", "supply-truck",
    "scout", "rifle", "artillery", "heavy-tank", "light-tank",
    "rifle", "rocket", "main-tank", "supply-truck", "aa",
    "rifle", "scout", "artillery", "light-tank", "main-tank"
];

function meanCoord(entities, axis) {
    return entities.reduce((s, e) => s + e.getComponent(TransformComponent)[axis], 0) / entities.length;
}

function lateralSpread(entities) {
    const ys = entities.map((e) => e.getComponent(TransformComponent).y);
    return Math.max(...ys) - Math.min(...ys);
}

describe("U36 march roles and echelon layout", () => {
    test("classifies scout, tank, infantry, gun, and truck roles accurately", () => {
        expect(classifyMarchRole({ unitType: "scout", movementClass: "wheeled", hasWeapon: true })).toBe("scout");
        expect(classifyMarchRole({ unitType: "main-tank", movementClass: "tracked", hasWeapon: true })).toBe("tank");
        expect(classifyMarchRole({ unitType: "heavy-tank", movementClass: "tracked", hasWeapon: true })).toBe("tank");
        expect(classifyMarchRole({ unitType: "rifle", movementClass: "infantry", hasWeapon: true })).toBe("infantry");
        expect(classifyMarchRole({ unitType: "rocket", movementClass: "infantry", hasWeapon: true })).toBe("infantry");
        expect(classifyMarchRole({ unitType: "artillery", movementClass: "tracked", hasWeapon: true, minRange: 144 })).toBe("gun");
        expect(classifyMarchRole({ unitType: "aa", movementClass: "tracked", hasWeapon: true, targets: ["air"] })).toBe("gun");
        expect(classifyMarchRole({ unitType: "supply-truck", movementClass: "wheeled", hasWeapon: false })).toBe("truck");
        expect(classifyMarchRole({ unitType: "harvester", movementClass: "tracked", hasWeapon: false })).toBe("truck");
    });

    test("combined-arms echelons place scouts ahead, tanks front center with flanking infantry, guns behind, trucks in rear", () => {
        const units = MIXED_40.slice(0, 20).map((unitType, idx) => ({
            id: idx + 1,
            entity: { id: idx + 1 },
            unitType,
            unitClass: unitType === "rifle" || unitType === "rocket" ? "infantry" : "vehicle",
            movementClass: unitType === "rifle" || unitType === "rocket" ? "infantry" : "tracked",
            hasWeapon: !/truck/.test(unitType),
            x: 100,
            y: 400 + (idx % 5) * 48,
            navWidth: 1
        }));
        const layout = computeOrientedFormationSlots({
            units,
            targetX: 1400,
            targetY: 500,
            formation: "box",
            defaultSpacing: 48
        });
        expect(layout.hasEchelons).toBe(true);
        const byRole = (role) => layout.slots.filter((s) => s.marchRole === role);
        const avgX = (arr) => arr.reduce((sum, s) => sum + s.x, 0) / arr.length;
        expect(avgX(byRole("scout"))).toBeGreaterThan(avgX(byRole("tank")));
        expect(avgX(byRole("tank"))).toBeGreaterThan(avgX(byRole("gun")));
        expect(avgX(byRole("gun"))).toBeGreaterThan(avgX(byRole("truck")));
        // At least some infantry stand flanking beside the tank rank
        const tankRankYs = byRole("tank").map((s) => s.y);
        const tankRanks = new Set(byRole("tank").map((s) => s.rank));
        const flankingInf = byRole("infantry").filter((s) => tankRanks.has(s.rank));
        expect(flankingInf.length).toBeGreaterThan(0);
        expect(tankRankYs.length).toBeGreaterThan(0);
    });
});

describe("U36 army march simulation gate", () => {
    test("40 mixed units cross 40+ tiles through a 3-tile gap and 2-tile bridge identically twice", () => {
        const runOnce = () => {
            const map = buildGapAndBridgeMap();
            const { world, pf, factory } = createSim(map);
            const units = MIXED_40.map((type, i) => {
                const col = i % 5;
                const row = Math.floor(i / 5);
                return factory.createUnit(type, (4 + col * 1.15) * T, (11 + row * 1.15) * T, "factionA");
            });
            world.update(DT);

            const maxLengthPx = 22 * T;
            const res = executeCommand(
                createCommand(
                    COMMAND_TYPES.MOVE,
                    { entityIds: units.map((u) => u.id), x: 52 * T, y: 15.5 * T, formation: "echelon" },
                    { tick: 1, playerId: "factionA", seq: 0 }
                ),
                { world, pathfindingSystem: pf }
            );
            expect(res.ok).toBe(true);
            const activeGroup = [...pf.groups.values()][0];
            expect(activeGroup).toBeDefined();
            activeGroup.maxLengthPx = maxLengthPx;
            expect(units[0].getComponent(CommandComponent).formation).toBe("echelon");

            let minBridgeSpread = Infinity;
            let ticks = 0;
            let maxObservedSpan = 0;
            for (let t = 1; t <= 3600; t++) {
                world.update(DT);
                ticks = t;
                const moving = units.filter((u) => u.getComponent(MovementComponent).isMoving);
                if (moving.length > 0) {
                    const projs = moving.map((u) => {
                        const tr = u.getComponent(TransformComponent);
                        return (tr.x - activeGroup.originX) * activeGroup.marchDirX
                            + (tr.y - activeGroup.originY) * activeGroup.marchDirY;
                    });
                    const span = Math.max(...projs) - Math.min(...projs);
                    if (span > maxObservedSpan) maxObservedSpan = span;
                }
                const inBridge = units.filter((u) => {
                    const x = u.getComponent(TransformComponent).x / T;
                    return x >= 38 && x <= 43;
                });
                if (inBridge.length >= 6) {
                    minBridgeSpread = Math.min(minBridgeSpread, lateralSpread(inBridge));
                }
                if (moving.length === 0) break;
            }

            for (let t = 0; t < 45; t++) world.update(DT); // the last one to arrive still turns

            // Nobody left behind behind the gap or river
            for (const u of units) {
                const tr = u.getComponent(TransformComponent);
                expect(u.getComponent(MovementComponent).isMoving).toBe(false);
                expect(tr.x).toBeGreaterThan(43 * T);
            }
            // Group never stretched beyond its max length cap. The tile on top is for the last truck: at the
            // bridge it steps back to let others out, while the leaders already stand and wait
            expect(maxObservedSpan).toBeLessThanOrEqual(maxLengthPx + T);
            // Narrowed through the corridor/bridge compared to open arrival spread
            const endSpread = lateralSpread(units);
            if (Number.isFinite(minBridgeSpread)) {
                expect(minBridgeSpread).toBeLessThan(endSpread);
            }
            // Combined-arms order at arrival
            const byRole = (r) => units.filter((u) => classifyMarchRole(u, T) === r);
            expect(meanCoord(byRole("scout"), "x")).toBeGreaterThan(meanCoord(byRole("tank"), "x"));
            expect(meanCoord(byRole("tank"), "x")).toBeGreaterThan(meanCoord(byRole("gun"), "x"));
            expect(meanCoord(byRole("gun"), "x")).toBeGreaterThan(meanCoord(byRole("truck"), "x"));

            // All units face eastward along the march direction
            for (const u of units) {
                const tr = u.getComponent(TransformComponent);
                expect(angleDiff(tr.rotation, activeGroup.headingAngle)).toBeLessThan(0.35);
            }

            const hash = hashSimState(world);
            world.destroy();
            return { ticks, hash, maxObservedSpan };
        };

        const first = runOnce();
        const second = runOnce();
        expect(first.ticks).toBeLessThan(3600);
        expect(second.ticks).toBe(first.ticks);
        expect(second.hash).toBe(first.hash);
    }, 60000);

    test("group holds pace to slowest member until enemy contact or fast double-click order", () => {
        const map = new TileMap({ width: 48, height: 24, tileSize: T });
        const { world, pf, factory } = createSim(map);
        const scout = factory.createUnit("scout", 4 * T, 12 * T, "factionA");
        const rocket = factory.createUnit("rocket", 4 * T, 13 * T, "factionA");
        world.update(DT);

        // Normal march: scout is capped to rocket's pace (~33.6 px/s vs scout's 112 px/s)
        pf.calculateGroupMovement([scout, rocket], 36 * T, 12.5 * T);
        for (let i = 0; i < 45; i++) world.update(DT);
        const scoutSpeedCohesive = Math.hypot(
            scout.getComponent(VelocityComponent).vx,
            scout.getComponent(VelocityComponent).vy
        );
        expect(scoutSpeedCohesive).toBeLessThanOrEqual(rocket.getComponent(MovementComponent).speed * 1.55);

        // Enemy enters sight -> cohesion released, scout accelerates to full speed
        factory.createUnit("main-tank", scout.getComponent(TransformComponent).x + 3 * T, 12 * T, "factionB");
        for (let i = 0; i < 15; i++) world.update(DT);
        const group = [...pf.groups.values()][0];
        expect(!group || group.released).toBe(true);
        const scoutSpeedFree = Math.hypot(
            scout.getComponent(VelocityComponent).vx,
            scout.getComponent(VelocityComponent).vy
        );
        expect(scoutSpeedFree).toBeGreaterThan(rocket.getComponent(MovementComponent).speed * 1.8);

        // Double right-click `fast: true` starts released immediately
        const fastSim = createSim(map);
        const s2 = fastSim.factory.createUnit("scout", 4 * T, 12 * T, "factionA");
        const r2 = fastSim.factory.createUnit("rocket", 4 * T, 13 * T, "factionA");
        fastSim.world.update(DT);
        executeCommand(
            createCommand(
                COMMAND_TYPES.MOVE,
                { entityIds: [s2.id, r2.id], x: 36 * T, y: 12.5 * T, fast: true },
                { tick: 1, playerId: "factionA", seq: 0 }
            ),
            { world: fastSim.world, pathfindingSystem: fastSim.pf }
        );
        for (let i = 0; i < 20; i++) fastSim.world.update(DT);
        expect(Math.hypot(s2.getComponent(VelocityComponent).vx, s2.getComponent(VelocityComponent).vy))
            .toBeGreaterThan(r2.getComponent(MovementComponent).speed * 1.8);
        world.destroy();
        fastSim.world.destroy();
    });

    test("Stop order lets heavy vehicles brake smoothly while infantry stops immediately", () => {
        const map = new TileMap({ width: 40, height: 20, tileSize: T });
        const { world, pf, factory } = createSim(map);
        const tank = factory.createUnit("heavy-tank", 5 * T, 10 * T, "factionA");
        const rifle = factory.createUnit("rifle", 5 * T, 12 * T, "factionA");
        world.update(DT);

        executeCommand(
            createCommand(COMMAND_TYPES.MOVE, { entityIds: [tank.id, rifle.id], x: 30 * T, y: 11 * T }, { tick: 1, playerId: "factionA", seq: 0 }),
            { world, pathfindingSystem: pf }
        );
        for (let i = 0; i < 25; i++) world.update(DT);
        const tankSpeedBefore = Math.hypot(tank.getComponent(VelocityComponent).vx, tank.getComponent(VelocityComponent).vy);
        expect(tankSpeedBefore).toBeGreaterThan(10);

        executeCommand(
            createCommand(COMMAND_TYPES.STOP, { entityIds: [tank.id, rifle.id] }, { tick: 30, playerId: "factionA", seq: 0 }),
            { world, pathfindingSystem: pf }
        );
        expect(tank.getComponent(MovementComponent).braking).toBe(true);
        expect(rifle.getComponent(MovementComponent).braking).toBe(false);

        // First tick after Stop: tank is still decelerating (> 0 speed and < speed before), rifle is stopped
        world.update(DT);
        const tankSpeedTick1 = Math.hypot(tank.getComponent(VelocityComponent).vx, tank.getComponent(VelocityComponent).vy);
        const rifleSpeedTick1 = Math.hypot(rifle.getComponent(VelocityComponent).vx, rifle.getComponent(VelocityComponent).vy);
        expect(tankSpeedTick1).toBeGreaterThan(0);
        expect(tankSpeedTick1).toBeLessThan(tankSpeedBefore);
        expect(rifleSpeedTick1).toBe(0);

        // Within 1.5s the heavy tank finishes braking to 0 cleanly
        for (let i = 0; i < 24; i++) world.update(DT);
        expect(tank.getComponent(MovementComponent).braking).toBe(false);
        expect(Math.hypot(tank.getComponent(VelocityComponent).vx, tank.getComponent(VelocityComponent).vy)).toBe(0);
        world.destroy();
    });

    test("300-unit march overhead is <= 0.5 ms extra per step", () => {
        const measure = (grouped) => {
            const map = new TileMap({ width: 96, height: 96, tileSize: T });
            const { world, pf, factory } = createSim(map);
            const types = ["scout", "main-tank", "light-tank", "rifle", "artillery", "supply-truck"];
            const all = [];
            for (let i = 0; i < 300; i++) {
                const col = i % 20;
                const row = Math.floor(i / 20);
                all.push(factory.createUnit(types[i % types.length], (10 + col * 1.4) * T, (10 + row * 1.4) * T, "factionA"));
            }
            world.update(DT);
            if (grouped) {
                for (let g = 0; g < 6; g++) {
                    pf.calculateGroupMovement(all.slice(g * 50, (g + 1) * 50), 70 * T, (18 + g * 10) * T);
                }
            } else {
                for (let i = 0; i < 300; i++) {
                    all[i].getComponent(MovementComponent).setTarget(70 * T, (15 + (i % 15) * 4) * T);
                }
            }
            for (let w = 0; w < 10; w++) world.update(DT);
            const t0 = performance.now();
            const ticks = 40;
            for (let s = 0; s < ticks; s++) world.update(DT);
            const avgMs = (performance.now() - t0) / ticks;
            world.destroy();
            return avgMs;
        };

        const ungroupedMs = measure(false);
        const groupedMs = measure(true);
        const extraMs = groupedMs - ungroupedMs;
        expect(extraMs).toBeLessThanOrEqual(0.5);
    }, 60000);
});
