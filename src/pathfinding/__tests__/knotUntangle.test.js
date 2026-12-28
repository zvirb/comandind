/**
 * Gate tests and benchmarks for U64: groups that block each other untangle,
 * in narrow passes, crossings, and inside bases.
 */
import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import { MovementSystem, UnitMovementSystem } from "../../ecs/System.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../ecs/Component.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { mapFrom } from "../../dev/testMaps.js";
import { bodyRadius } from "../Crowd.js";
import { findUnitExit } from "../../ecs/building/unitExit.js";

const T = 48;
const DT = 1 / DEFAULT_SIM_TICK_HZ;
const at = (e) => e.getComponent(TransformComponent);
const mover = (e) => e.getComponent(MovementComponent);

function createSim(map, { knotEnabled = true } = {}) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const pathfinding = new PathfindingSystem(world, map);
    pathfinding.knotResolver.enabled = knotEnabled;
    world.addSystem(pathfinding);
    world.addSystem(new UnitMovementSystem(world));

    const addUnit = (tx, ty, {
        unitType = "main-tank",
        faction = "factionA",
        playerId = null,
        team = null,
        width = 1,
        speed = 110,
        movementClass = "tracked",
        turnRate = 140,
        accelTime = 0.45,
        brakeTime = 0.30,
        stance = "guard"
    } = {}) => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent((tx + width / 2) * T, (ty + width / 2) * T));
        e.addComponent(new VelocityComponent(0, 0, speed));
        e.addComponent(new HealthComponent(450, "heavy"));
        const u = new UnitComponent(unitType, faction, 900, playerId, team);
        e.addComponent(u);
        const m = new MovementComponent();
        Object.assign(m, { speed, navWidth: width, movementClass, turnRate, accelTime, brakeTime });
        e.addComponent(m);
        const cmd = new CommandComponent();
        cmd.stance = stance;
        e.addComponent(cmd);
        return world.refreshEntity(e);
    };

    const addBuilding = (tx, ty, w, h, faction = "factionA", buildingType = "power") => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent((tx + w / 2) * T, (ty + h / 2) * T));
        const b = new BuildingComponent(buildingType, faction, 300);
        b.footprintWidth = w * T;
        b.footprintHeight = h * T;
        e.addComponent(b);
        return world.refreshEntity(e);
    };

    const block = (count, cols, tx, ty, opts = {}) => Array.from({ length: count }, (_, i) => {
        const step = Math.max(1, Math.ceil(opts.width || 1));
        return addUnit(tx + (i % cols) * step, ty + Math.floor(i / cols) * step, opts);
    });

    const send = (units, tx, ty, opts = {}) => {
        for (const e of units) {
            e.getComponent(CommandComponent)?.issueCommand("move", { x: tx * T, y: ty * T });
        }
        return pathfinding.calculateGroupMovement(units, tx * T, ty * T, opts);
    };

    return { world, pathfinding, addUnit, addBuilding, block, send };
}

function makeLaneMap(width, height, laneWidth, passStart, passEnd) {
    const midY = Math.floor(height / 2);
    const y0 = midY - Math.floor(laneWidth / 2);
    const y1 = y0 + laneWidth - 1;
    const rows = Array.from({ length: height }, (_, y) => {
        let row = "";
        for (let x = 0; x < width; x++) {
            const inPassX = x >= passStart && x <= passEnd;
            const inPassY = y >= y0 && y <= y1;
            row += (inPassX && !inPassY) ? "#" : ".";
        }
        return row;
    });
    return { map: mapFrom(rows), y0, y1, midY };
}

function makeCrossingMap(size = 36, laneWidth = 3) {
    const mid = Math.floor(size / 2);
    const r0 = mid - Math.floor(laneWidth / 2);
    const r1 = r0 + laneWidth - 1;
    const rows = Array.from({ length: size }, (_, y) => {
        let row = "";
        for (let x = 0; x < size; x++) {
            const westBasin = x < 9 && Math.abs(y - mid) <= 6;
            const eastBasin = x >= size - 9 && Math.abs(y - mid) <= 6;
            const northBasin = y < 9 && Math.abs(x - mid) <= 6;
            const southBasin = y >= size - 9 && Math.abs(x - mid) <= 6;
            const inLane = (x >= r0 && x <= r1) || (y >= r0 && y <= r1);
            row += (westBasin || eastBasin || northBasin || southBasin || inLane) ? "." : "#";
        }
        return row;
    });
    return { map: mapFrom(rows), r0, r1, mid };
}

function deepestOverlap(units) {
    let worst = 0;
    for (let i = 0; i < units.length; i++) {
        const ai = at(units[i]);
        const ri = bodyRadius(mover(units[i]), T);
        for (let j = i + 1; j < units.length; j++) {
            const aj = at(units[j]);
            const rj = bodyRadius(mover(units[j]), T);
            const gap = Math.hypot(ai.x - aj.x, ai.y - aj.y);
            const ov = ri + rj - gap;
            if (ov > worst) worst = ov;
        }
    }
    return worst;
}

function runUntil(world, units, maxSeconds, checkFn = null, knotResolver = null) {
    const maxTicks = Math.round(maxSeconds * DEFAULT_SIM_TICK_HZ);
    let worst = 0;
    for (let tick = 1; tick <= maxTicks; tick++) {
        world.update(DT);
        if (tick % 5 === 0) {
            worst = Math.max(worst, deepestOverlap(units));
        }
        const done = checkFn
            ? checkFn(tick)
            : units.every((e) => !mover(e).isMoving && !(knotResolver && knotResolver.isUnderManeuver(e.id)));
        if (done) {
            return { seconds: tick / DEFAULT_SIM_TICK_HZ, tick, worst };
        }
    }
    return { seconds: Infinity, tick: maxTicks, worst };
}

describe("U64: knots untangle in narrow passes and crossings", () => {
    test.each([
        [2, 3],
        [3, 3],
        [4, 3],
        [2, 8],
        [3, 8],
        [4, 8]
    ])("%i-tile lane: %i main tanks a side swap ends within 90 s", (laneWidth, count) => {
        const { map, midY } = makeLaneMap(44, 24, laneWidth, 16, 27);
        const { world, pathfinding, block, send } = createSim(map);
        const cols = Math.min(4, count);
        const east = block(count, cols, 6, midY - 1);
        const west = block(count, cols, 33, midY - 1);
        world.update(DT);
        send(east, 35, midY);
        send(west, 8, midY);

        const res = runUntil(world, [...east, ...west], 90, null, pathfinding.knotResolver);
        const eastDone = east.every((e) => at(e).x > 27 * T);
        const westDone = west.every((e) => at(e).x < 17 * T);
        expect(res.worst).toBeLessThan(0.5);
        expect(eastDone).toBe(true);
        expect(westDone).toBe(true);
        expect(res.seconds).toBeLessThanOrEqual(90);
    }, 30000);

    test.each([2, 3, 4])("%i-tile lane: mixed soldiers, tanks, and wide trucks swap ends within 90 s", (laneWidth) => {
        const { map, midY } = makeLaneMap(46, 26, laneWidth, 17, 28);
        const { world, pathfinding, addUnit, send } = createSim(map);
        const east = [
            addUnit(8, midY - 1, { unitType: "rifle", movementClass: "infantry", speed: 95, turnRate: 0, accelTime: 0, brakeTime: 0 }),
            addUnit(8, midY, { unitType: "rifle", movementClass: "infantry", speed: 95, turnRate: 0, accelTime: 0, brakeTime: 0 }),
            addUnit(9, midY - 1, { unitType: "main-tank", speed: 110 }),
            addUnit(9, midY, { unitType: "main-tank", speed: 110 }),
            addUnit(6, midY - 1, { unitType: "mine-truck", width: 2, movementClass: "wheeled", speed: 100 })
        ];
        const west = [
            addUnit(35, midY - 1, { unitType: "rifle", movementClass: "infantry", speed: 95, turnRate: 0, accelTime: 0, brakeTime: 0 }),
            addUnit(35, midY, { unitType: "rifle", movementClass: "infantry", speed: 95, turnRate: 0, accelTime: 0, brakeTime: 0 }),
            addUnit(34, midY - 1, { unitType: "main-tank", speed: 110 }),
            addUnit(34, midY, { unitType: "main-tank", speed: 110 }),
            addUnit(36, midY - 1, { unitType: "mine-truck", width: 2, movementClass: "wheeled", speed: 100 })
        ];
        world.update(DT);
        send(east, 36, midY);
        send(west, 8, midY);

        const res = runUntil(world, [...east, ...west], 90, null, pathfinding.knotResolver);
        const eastDone = east.every((e) => at(e).x > 28 * T);
        const westDone = west.every((e) => at(e).x < 18 * T);
        expect(res.worst).toBeLessThan(0.5);
        expect(eastDone).toBe(true);
        expect(westDone).toBe(true);
        expect(res.seconds).toBeLessThanOrEqual(90);
    }, 30000);

    test("three groups at a 3-tile crossing all clear within 90 s", () => {
        const { map, mid } = makeCrossingMap(36, 3);
        const { world, pathfinding, block, send } = createSim(map);
        const east = block(6, 3, 2, mid - 1);
        const west = block(6, 3, 30, mid - 1);
        const north = block(6, 3, mid - 1, 30);
        world.update(DT);
        send(east, 31, mid);
        send(west, 4, mid);
        send(north, mid, 4);

        const res = runUntil(world, [...east, ...west, ...north], 90, null, pathfinding.knotResolver);
        const eastDone = east.every((e) => at(e).x > 24 * T);
        const westDone = west.every((e) => at(e).x < 12 * T);
        const northDone = north.every((e) => at(e).y < 12 * T);
        expect(res.worst).toBeLessThan(0.5);
        expect(eastDone).toBe(true);
        expect(westDone).toBe(true);
        expect(northDone).toBe(true);
        expect(res.seconds).toBeLessThanOrEqual(90);
    }, 30000);

    test("working lanes stay within baseline times (8/side in 5 tiles <= 43 s, 4/side in 3 tiles <= 46 s)", () => {
        const wide = makeLaneMap(44, 24, 5, 16, 27);
        const s1 = createSim(wide.map);
        const e1 = s1.block(8, 4, 6, wide.midY - 1);
        const w1 = s1.block(8, 4, 33, wide.midY - 1);
        s1.world.update(DT);
        s1.send(e1, 35, wide.midY);
        s1.send(w1, 8, wide.midY);
        const r1 = runUntil(s1.world, [...e1, ...w1], 60, null, s1.pathfinding.knotResolver);
        expect(r1.worst).toBeLessThan(0.5);
        expect(r1.seconds).toBeLessThanOrEqual(43);

        const narrow = makeLaneMap(44, 24, 3, 16, 27);
        const s2 = createSim(narrow.map);
        const e2 = s2.block(4, 2, 8, narrow.midY - 1);
        const w2 = s2.block(4, 2, 33, narrow.midY - 1);
        s2.world.update(DT);
        s2.send(e2, 35, narrow.midY);
        s2.send(w2, 8, narrow.midY);
        const r2 = runUntil(s2.world, [...e2, ...w2], 60, null, s2.pathfinding.knotResolver);
        expect(r2.worst).toBeLessThan(0.5);
        expect(r2.seconds).toBeLessThanOrEqual(46);
    }, 30000);
});

describe("U64: proactive waiting, bypasses, base knots, allies, hold, and overrides", () => {
    test("approaching group waits outside a busy narrow pass or takes a faster parallel bypass", () => {
        // Two-tile narrow pass with a short parallel bypass above it
        const rows = Array.from({ length: 22 }, (_, y) => {
            let row = "";
            for (let x = 0; x < 34; x++) {
                const isWall = x >= 12 && x <= 21 && (y < 5 || (y > 6 && y < 13) || y > 14);
                row += isWall ? "#" : ".";
            }
            return row;
        });
        const { world, pathfinding, block, send } = createSim(mapFrom(rows));
        const inside = block(4, 2, 13, 13);
        const approaching = block(3, 1, 25, 13);
        world.update(DT);
        send(inside, 27, 14);
        send(approaching, 8, 14);

        const res = runUntil(world, [...inside, ...approaching], 60);
        expect(res.worst).toBeLessThan(0.5);
        expect(res.seconds).toBeLessThanOrEqual(60);
        expect(
            pathfinding.knotResolver.stats.proactiveWaits
            + pathfinding.knotResolver.stats.proactiveDetours
            + pathfinding.knotResolver.stats.passLocksCreated
        ).toBeGreaterThan(0);
    });

    test("allied players untangle a base jam from the outside in, and enemies do not yield", () => {
        const rows = Array.from({ length: 28 }, () => ".".repeat(28));
        const { world, pathfinding, addUnit, addBuilding, send } = createSim(mapFrom(rows));
        // Buildings forming a tight 9-tile x 2-tile alley (x = 7..15, y = 11..12) inside a base
        addBuilding(7, 8, 3, 3, "factionA", "hq");
        addBuilding(10, 8, 3, 3, "factionA", "factory");
        addBuilding(13, 8, 3, 3, "factionA", "power");
        addBuilding(7, 13, 3, 3, "factionA", "barracks");
        addBuilding(10, 13, 3, 3, "factionA", "refinery");
        addBuilding(13, 13, 3, 3, "factionA", "power");

        const allies = [];
        for (let i = 0; i < 6; i++) {
            allies.push(addUnit(8 + (i % 3), 11 + Math.floor(i / 3), {
                unitType: "light-tank", faction: "factionA", playerId: "player1", team: "1", speed: 120
            }));
        }
        for (let i = 0; i < 6; i++) {
            allies.push(addUnit(12 + (i % 3), 11 + Math.floor(i / 3), {
                unitType: "scout", faction: "factionB", playerId: "player2", team: "1", speed: 140
            }));
        }
        world.update(DT);
        send(allies.slice(0, 6), 22, 12);
        send(allies.slice(6), 3, 12);

        const res = runUntil(world, allies, 60, null, pathfinding.knotResolver);
        expect(res.worst).toBeLessThan(0.5);
        expect(res.seconds).toBeLessThanOrEqual(60);
        expect(pathfinding.knotResolver.stats.knotsDetected).toBeGreaterThan(0);

        // Enemies never yield to each other in Crowd.obeys
        const enemyUnit = addUnit(2, 2, { faction: "factionC", playerId: "player3", team: "2" });
        world.update(DT);
        const bodyA = pathfinding.crowd.bodies.get(allies[0].id);
        const bodyAlly = pathfinding.crowd.bodies.get(allies[6].id);
        const bodyEnemy = pathfinding.crowd.bodies.get(enemyUnit.id);
        expect(pathfinding.crowd.obeys(bodyA, bodyAlly)).toBe(true);
        expect(pathfinding.crowd.obeys(bodyA, bodyEnemy)).toBe(false);

        // Enclosed base courtyard (wide enough that minClear >= 6): opposing groups trigger base_peel from the outside in
        const yard = createSim(mapFrom(Array.from({ length: 30 }, () => ".".repeat(30))));
        yard.addBuilding(7, 6, 3, 3, "factionA", "hq");
        yard.addBuilding(17, 6, 3, 3, "factionA", "factory");
        yard.addBuilding(7, 17, 3, 3, "factionA", "barracks");
        yard.addBuilding(17, 17, 3, 3, "factionA", "refinery");
        const sw = yard.block(8, 4, 10, 13, { unitType: "light-tank", faction: "factionA", playerId: "player1", team: "1", speed: 120 });
        const ne = yard.block(8, 4, 14, 12, { unitType: "light-tank", faction: "factionB", playerId: "player2", team: "1", speed: 120 });
        yard.world.update(DT);
        yard.send(sw, 24, 12);
        yard.send(ne, 3, 14);
        const yRes = runUntil(yard.world, [...sw, ...ne], 60, null, yard.pathfinding.knotResolver);
        expect(yRes.worst).toBeLessThan(0.5);
        expect(yRes.seconds).toBeLessThanOrEqual(60);
    });

    test("factory exit refuses to spawn into an active friendly knot zone", () => {
        const { map } = makeLaneMap(20, 20, 20, 0, 0);
        const { pathfinding, addUnit } = createSim(map);
        const tank = addUnit(5, 5);
        const spotFree = findUnitExit({
            nav: pathfinding.nav,
            building: { tx: 6, ty: 6, width: 3, height: 3 },
            movement: mover(tank),
            entities: [],
            avoidZones: []
        });
        expect(spotFree).not.toBeNull();

        const spotBlocked = findUnitExit({
            nav: pathfinding.nav,
            building: { tx: 6, ty: 6, width: 3, height: 3 },
            movement: mover(tank),
            entities: [],
            avoidZones: [{ x: 7.5 * T, y: 7.5 * T, r: 5 * T }]
        });
        expect(spotBlocked).toBeNull();
    });

    test("friendly unit on hold makes way for a knot and returns to its post", () => {
        const { map, midY } = makeLaneMap(36, 20, 2, 14, 21);
        const { world, pathfinding, addUnit, send } = createSim(map);
        const holder = addUnit(17, midY - 1, { stance: "hold" });
        const startX = at(holder).x;
        const startY = at(holder).y;
        const movers = [
            addUnit(10, midY - 1),
            addUnit(10, midY),
            addUnit(11, midY - 1)
        ];
        world.update(DT);
        send(movers, 26, midY);

        const res = runUntil(world, [...movers, holder], 60, null, pathfinding.knotResolver);
        expect(res.seconds).toBeLessThanOrEqual(60);
        expect(movers.every((e) => at(e).x > 21 * T)).toBe(true);
        // After letting movers through, holder returns near its original post
        expect(Math.hypot(at(holder).x - startX, at(holder).y - startY)).toBeLessThan(1.5 * T);
    });

    test("new player order cancels an active yield maneuver immediately", () => {
        const { map, midY } = makeLaneMap(40, 22, 2, 15, 24);
        const { world, pathfinding, block, send } = createSim(map);
        const east = block(5, 2, 10, midY - 1);
        const west = block(5, 2, 26, midY - 1);
        world.update(DT);
        send(east, 32, midY);
        send(west, 6, midY);

        // Step until a maneuver is active
        let yieldingId = null;
        for (let i = 0; i < 200 && yieldingId === null; i++) {
            world.update(DT);
            if (pathfinding.knotResolver.maneuvers.size > 0) {
                yieldingId = pathfinding.knotResolver.maneuvers.keys().next().value;
            }
        }
        expect(yieldingId).not.toBeNull();

        const unit = world.getEntityById(yieldingId);
        const newX = 36 * T;
        const newY = 2 * T;
        unit.getComponent(CommandComponent).issueCommand("move", { x: newX, y: newY });
        mover(unit).setTarget(newX, newY);
        world.update(DT);

        expect(pathfinding.knotResolver.isUnderManeuver(yieldingId)).toBe(false);
        expect(mover(unit).targetX).toBe(newX);
        expect(mover(unit).targetY).toBe(newY);
    });
});

describe("U64: determinism, save/load mid-untangle, and 1,000-unit performance", () => {
    test("same input produces identical hash and save/load mid-untangle matches uninterrupted run", () => {
        const { map, midY } = makeLaneMap(40, 22, 3, 15, 24);
        const runScenario = (saveAtTick = null) => {
            const sim = createSim(map);
            const east = sim.block(6, 3, 7, midY - 1);
            const west = sim.block(6, 3, 27, midY - 1);
            sim.world.update(DT);
            sim.send(east, 32, midY);
            sim.send(west, 7, midY);

            let world = sim.world;
            for (let t = 1; t <= 420; t++) {
                world.update(DT);
                if (saveAtTick !== null && t === saveAtTick) {
                    const json = serializeMatch({ world, seed: 42, tileMap: map });
                    const loadedSim = createSim(map);
                    deserializeMatch(json, { world: loadedSim.world });
                    world = loadedSim.world;
                }
            }
            return hashSimState(world);
        };

        const runA = runScenario(null);
        const runB = runScenario(null);
        const runLoaded = runScenario(120);
        expect(runA).toBe(runB);
        expect(runLoaded).toBe(runA);
    }, 30000);

    test("1,000 moving units step time stays fast with KnotResolver enabled", () => {
        const bench = (knotEnabled) => {
            const map = mapFrom(Array.from({ length: 80 }, () => ".".repeat(80)));
            const { world, block, send } = createSim(map, { knotEnabled });
            const groupA = block(500, 25, 2, 2);
            const groupB = block(500, 25, 50, 50);
            world.update(DT);
            send(groupA, 60, 60);
            send(groupB, 15, 15);
            // Warmup
            for (let i = 0; i < 10; i++) world.update(DT);
            const t0 = performance.now();
            for (let i = 0; i < 40; i++) world.update(DT);
            return (performance.now() - t0) / 40;
        };

        const beforeMs = bench(false);
        const afterMs = bench(true);
        expect(afterMs - beforeMs).toBeLessThan(5.0);
    }, 60000);

    test("QA27 traffic criteria: zero units stuck >= 30 s across multi-wave swaps", () => {
        const { map, midY } = makeLaneMap(44, 24, 3, 16, 27);
        const { world, pathfinding, block, send } = createSim(map);
        const east = block(6, 3, 6, midY - 1);
        const west = block(6, 3, 33, midY - 1);
        const all = [...east, ...west];
        world.update(DT);
        send(east, 35, midY);
        send(west, 8, midY);

        const trackers = new Map(all.map((e) => [e.id, { ax: at(e).x, ay: at(e).y, stuckSec: 0, maxStuckSec: 0 }]));
        const maxTicks = 90 * DEFAULT_SIM_TICK_HZ;
        let secondWaveSent = false;
        for (let tick = 1; tick <= maxTicks; tick++) {
            world.update(DT);
            if (!secondWaveSent && all.every((e) => !mover(e).isMoving && !pathfinding.knotResolver.isUnderManeuver(e.id))) {
                secondWaveSent = true;
                send(east, 8, midY);
                send(west, 35, midY);
                for (const tr of trackers.values()) {
                    tr.stuckSec = 0;
                }
            }
            for (const e of all) {
                const tr = trackers.get(e.id);
                const wantsMove = mover(e).isMoving || pathfinding.knotResolver.isUnderManeuver(e.id);
                const pos = at(e);
                if (!wantsMove || Math.hypot(pos.x - tr.ax, pos.y - tr.ay) >= 0.5 * T) {
                    tr.ax = pos.x;
                    tr.ay = pos.y;
                    tr.stuckSec = 0;
                } else {
                    tr.stuckSec += DT;
                    if (tr.stuckSec > tr.maxStuckSec) tr.maxStuckSec = tr.stuckSec;
                }
            }
            if (secondWaveSent && all.every((e) => !mover(e).isMoving && !pathfinding.knotResolver.isUnderManeuver(e.id))) {
                break;
            }
        }
        const stuck30 = [...trackers.values()].filter((tr) => tr.maxStuckSec >= 30).length;
        expect(secondWaveSent).toBe(true);
        expect(stuck30).toBe(0);
        expect(east.every((e) => at(e).x < 17 * T)).toBe(true);
        expect(west.every((e) => at(e).x > 27 * T)).toBe(true);
    }, 30000);
});
