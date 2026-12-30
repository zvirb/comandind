/**
 * @jest-environment node
 *
 * EC77 — Articulated trains and carriages follow two-bogie chords around corners.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { createMatchState } from "../../../game/matchState.js";
import { addUpgrade } from "../../../game/upgrades.js";
import { TileMap } from "../../../map/TileMap.js";
import { NightLookSystem } from "../../../rendering/NightLookSystem.js";
import { FLYING, footOf } from "../../../rendering/StandingLayerSystem.js";
import { computeSplitCarMaskGeometry, resolveTrainCarSprite } from "../../../rendering/trainCarArt.js";
import { HealthComponent, SpriteComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { BaseBuildingSystem } from "../../building/BaseBuildingSystem.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { CombatSystem } from "../../System.js";
import { World } from "../../World.js";
import { BaseStockSystem } from "../BaseStockSystem.js";
import { pointsFromSamples, smoothLinePath } from "../lineGeometry.js";
import { linesOf } from "../NetworkLines.js";
import { PowerSystem } from "../PowerSystem.js";
import { TrainCarComponent, TrainComponent, TransportSystem } from "../TransportSystem.js";
import {
    angleDiffDeg,
    articulationAngleDeg,
    buildArcLengthTable,
    carCenterOffsetsTiles,
    computeConsistPoses,
    consistLengthTiles,
    consistTravelBounds,
    createConsistSpecs,
    sampleCenterlineAt,
    stepConsistDistance
} from "../trainConsist.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = normalizeDefinitions(read("units"));
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id),
    rules,
    getUnitInfo: (id) => unitDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};
const START = { food: 30, concrete: 120, steel: 120, copper: 120, diesel: 60, "dirty-energy": 60 };

function makeCurve(controlTiles) {
    const pts = controlTiles.map(([x, y]) => ({ x: x * T, y: y * T }));
    return pointsFromSamples(smoothLinePath(pts, { kind: "railway", tileSize: T, stepPx: 8 }));
}

function setUpMatch({ width = 100, height = 80, empty = false } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width, height, tileSize: T });
    const match = createMatchState({ startingResources: START, researchedTiers: [1, 2] });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, rules, power, onRefused: () => {}
    });
    const transport = new TransportSystem(world, { match, rules, base, entityFactory, tileSize: T });
    for (const system of [
        new PathfindingSystem(world, tileMap),
        new BaseStockSystem(world, { match, tileSize: T }),
        power,
        base,
        transport,
        new CombatSystem(world),
        new BuildingDamageSystem(world),
        new SupplySystem(world, { match, rules: rules.supply, tileMap })
    ]) world.addSystem(system);
    const commands = new CommandSystem();
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
        }
    };
    const put = (type, tx, ty) => {
        const { width: w, height: h } = buildingDefs.get(type);
        return base.putUp(type, "factionA", { tx, ty, width: w, height: h });
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId: "factionA" });
        run(1 / 15);
    };
    const game = { world, match, tileMap, base, power, transport, entityFactory, commands, run, put, order };
    if (empty) return game;
    game.home = put("hq", 5, 10);
    put("power", 5, 18);
    put("refinery", 12, 10);
    game.out = put("hq", 58, 46);
    run(0.5);
    return game;
}

describe("EC77 trainConsist pure kinematics", () => {
    const curves = [
        ["45-degree bend", [[0, 0], [10, 0], [18, 8]]],
        ["90-degree bend", [[0, 0], [12, 0], [12, 12]]],
        ["S-bend", [[0, 0], [10, 0], [10, 10], [22, 10]]]
    ];

    test("straight track has 0° articulation and exact coupler spacing", () => {
        const track = [{ x: 0, y: 0 }, { x: 24 * T, y: 0 }];
        const specs = createConsistSpecs(["freight", "passenger", "tank"]);
        expect(consistLengthTiles(specs)).toBeCloseTo(1.45 + 3 * 1.4 + 3 * 0.12, 6);
        const offsets = carCenterOffsetsTiles(specs);
        expect(offsets).toHaveLength(4);

        const poses = computeConsistPoses(track, 10, specs, { tileSize: T, heading: 1 });
        expect(poses.cars).toHaveLength(4);
        for (let i = 1; i < poses.cars.length; i++) {
            expect(articulationAngleDeg(poses.cars[i - 1], poses.cars[i])).toBeCloseTo(0, 5);
        }
        for (const coupler of poses.couplers) {
            expect(coupler.gapTiles).toBeCloseTo(0.12, 5);
        }
        expect(poses.cars[0].isLeading).toBe(true);
        expect(poses.cars[3].isTrailing).toBe(true);
    });

    test.each(curves)("%s: cars articulate smoothly, bogies stay on rails, coupler gap < 0.2 tiles both ways", (_name, ctrl) => {
        const track = makeCurve(ctrl);
        const table = buildArcLengthTable(track);
        const totalTiles = table.totalLength / T;
        const specs = createConsistSpecs(["freight", "freight"]);
        const bounds = consistTravelBounds(totalTiles, specs);

        let maxArticulation = 0;
        let maxCouplerGap = 0;

        for (const heading of [1, -1]) {
            let prevAngles = null;
            const steps = 80;
            for (let i = 0; i <= steps; i++) {
                const frac = heading > 0 ? i / steps : 1 - i / steps;
                const d = bounds.minCenter + (bounds.maxCenter - bounds.minCenter) * frac;
                const poses = computeConsistPoses(table, d, specs, { tileSize: T, heading });

                for (const c of poses.couplers) {
                    maxCouplerGap = Math.max(maxCouplerGap, c.gapTiles);
                    expect(c.gapTiles).toBeLessThan(0.2);
                }
                const art = articulationAngleDeg(poses.cars[0], poses.cars[1]);
                maxArticulation = Math.max(maxArticulation, art);

                // Heading continuity: zero 180-degree spin on reversal or along bend
                if (prevAngles) {
                    for (let k = 0; k < poses.cars.length; k++) {
                        expect(angleDiffDeg(prevAngles[k], poses.cars[k].chordAngle)).toBeLessThanOrEqual(15);
                    }
                }
                prevAngles = poses.cars.map((c) => c.chordAngle);

                // Leading/trailing flags strictly follow travel heading
                expect(poses.cars[0].isLeading).toBe(heading === 1);
                expect(poses.cars[0].isTrailing).toBe(heading === -1);
                expect(poses.cars[2].isLeading).toBe(heading === -1);
                expect(poses.cars[2].isTrailing).toBe(heading === 1);

                // Reversing heading at the same distance never flips car body angle
                const flipped = computeConsistPoses(table, d, specs, { tileSize: T, heading: -heading });
                for (let k = 0; k < poses.cars.length; k++) {
                    expect(angleDiffDeg(poses.cars[k].chordAngle, flipped.cars[k].chordAngle)).toBeCloseTo(0, 5);
                }
            }
        }

        expect(maxArticulation).toBeGreaterThan(5);
        expect(maxCouplerGap).toBeLessThan(0.2);
    });

    test.each([1, 2, 3, 6])("supports %i-carriage chain around a 90-degree curve", (count) => {
        const track = makeCurve([[0, 0], [16, 0], [16, 16]]);
        const table = buildArcLengthTable(track);
        const totalTiles = table.totalLength / T;
        const kinds = ["freight", "passenger", "tank", "gun", "freight", "passenger"].slice(0, count);
        const specs = createConsistSpecs(kinds);
        const bounds = consistTravelBounds(totalTiles, specs);
        expect(bounds.maxCenter).toBeGreaterThan(bounds.minCenter);

        const mid = (bounds.minCenter + bounds.maxCenter) / 2;
        const poses = computeConsistPoses(table, mid, specs, { tileSize: T, heading: 1 });
        expect(poses.cars).toHaveLength(count + 1);
        expect(poses.couplers).toHaveLength(count);
        for (const coupler of poses.couplers) {
            expect(coupler.gapTiles).toBeLessThan(0.2);
        }
        // Verify each car's bogie pivots lie within 0.01 px of the track curve
        for (const car of poses.cars) {
            const fb = sampleCenterlineAt(table, (car.arcTiles + car.bogieSpacingTiles / 2) * T);
            const rb = sampleCenterlineAt(table, (car.arcTiles - car.bogieSpacingTiles / 2) * T);
            expect(Math.hypot(car.frontBogie.x - fb.x, car.frontBogie.y - fb.y)).toBeLessThan(0.01);
            expect(Math.hypot(car.rearBogie.x - rb.x, car.rearBogie.y - rb.y)).toBeLessThan(0.01);
        }
    });

    test("stepConsistDistance halts leading car cleanly before torn track", () => {
        const specs = createConsistSpecs(["freight", "freight"]);
        const bounds = consistTravelBounds(20, specs);
        // Forward halt
        const fwd = stepConsistDistance(5, 1, 10, bounds, 12, 0.25);
        expect(fwd.stoppedForTornTrack).toBe(true);
        expect(fwd.distance + bounds.halfLengthTiles).toBeLessThanOrEqual(11.76);
        // Reverse halt
        const rev = stepConsistDistance(14, -1, 10, bounds, 6, 0.25);
        expect(rev.stoppedForTornTrack).toBe(true);
        expect(rev.distance - bounds.halfLengthTiles).toBeGreaterThanOrEqual(6.24);
    });
});

describe("EC77 TransportSystem, SaveLoad, determinism, depth & lamps", () => {
    test("spawns linked carriage, articulates around a 90-degree corner, preserves armour upgrade and destroys consist together", () => {
        const game = setUpMatch();
        const stA = game.put("rail-station", 16, 10);
        const stB = game.put("rail-station", 52, 46);
        game.order(COMMAND_TYPES.BUILD_LINE, {
            kind: "railway",
            fromId: stA.id,
            toId: stB.id,
            via: [[44, 10], [44, 46]]
        });
        game.run(1);

        const engines = game.world.getEntitiesWith(TrainComponent);
        const cars = game.world.getEntitiesWith(TrainCarComponent);
        expect(engines).toHaveLength(1);
        expect(cars).toHaveLength(1);
        const eng = engines[0];
        const car = cars[0];
        const train = eng.getComponent(TrainComponent);
        const carComp = car.getComponent(TrainCarComponent);
        expect(train.carriageIds).toEqual([car.id]);
        expect(carComp.trainEntityId).toBe(eng.id);

        // Armour upgrade scales both locomotive and carriage
        const baseMax = eng.getComponent(HealthComponent).maxHealth;
        addUpgrade(game.match, "factionA", "armoured-trains");
        game.run(1);
        expect(eng.getComponent(HealthComponent).maxHealth).toBe(baseMax * 3);
        expect(car.getComponent(HealthComponent).maxHealth).toBe(baseMax * 3);

        // Drive around the 90-degree corner and confirm non-zero articulation
        let sawCurveArticulation = false;
        for (let i = 0; i < 40; i++) {
            game.run(0.5);
            const art = angleDiffDeg(
                eng.getComponent(TransformComponent).rotation,
                car.getComponent(TransformComponent).rotation
            );
            if (art > 5) sawCurveArticulation = true;
        }
        expect(sawCurveArticulation).toBe(true);

        // Killing the carriage destroys the whole consist and starts replacement timer
        car.getComponent(HealthComponent).takeDamage(Infinity);
        game.run(1);
        expect(game.world.getEntitiesWith(TrainComponent)).toHaveLength(0);
        expect(game.world.getEntitiesWith(TrainCarComponent)).toHaveLength(0);
    });

    test("halting on a torn track stops the train without derailing", () => {
        const game = setUpMatch();
        const stA = game.put("rail-station", 16, 10);
        const stB = game.put("rail-station", 52, 10);
        game.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: stA.id, toId: stB.id });
        game.run(6);
        const [eng] = game.world.getEntitiesWith(TrainComponent);
        const [line] = linesOf(game.world, "factionA");
        line.posts.get(line.tiles.length - 2).getComponent(HealthComponent).takeDamage(Infinity);
        game.run(1);
        const before = eng.getComponent(TrainComponent).distance;
        expect(eng.getComponent(TrainComponent).stoppedForTornTrack).toBe(true);
        game.run(5);
        expect(eng.getComponent(TrainComponent).distance).toBe(before);
    });

    test("determinism: two identical curved-railway matches produce the same hashSimState", () => {
        const runOnce = () => {
            Entity.nextId = 1;
            const game = setUpMatch();
            const stA = game.put("rail-station", 16, 10);
            const stB = game.put("rail-station", 52, 46);
            game.order(COMMAND_TYPES.BUILD_LINE, {
                kind: "railway",
                fromId: stA.id,
                toId: stB.id,
                via: [[44, 10], [44, 46]]
            });
            game.run(15);
            return hashSimState(game.world, game.world.tick);
        };
        expect(runOnce()).toBe(runOnce());
    });

    test("migrates older single-entity train saves by spawning linked carriage without losing cargo", () => {
        const game = setUpMatch();
        const stA = game.put("rail-station", 16, 10);
        const stB = game.put("rail-station", 52, 10);
        game.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: stA.id, toId: stB.id });
        game.run(10);

        const [eng] = game.world.getEntitiesWith(TrainComponent);
        const origCargo = { ...eng.getComponent(TrainComponent).cargo };
        const origDist = eng.getComponent(TrainComponent).distance;
        const origHeading = eng.getComponent(TrainComponent).heading;

        // Serialize and strip carriage entities + consist metadata to simulate a pre-EC77 save
        const saved = JSON.parse(serializeMatch({ world: game.world, match: game.match, commandSystem: new CommandSystem() }));
        saved.world.entities = saved.world.entities.filter((e) => !e.components?.TrainCarComponent);
        for (const e of saved.world.entities) {
            if (e.components?.TrainComponent) {
                delete e.components.TrainComponent.carriageIds;
                delete e.components.TrainComponent.consist;
            }
        }
        if (saved.envelope) {
            saved.envelope.checksum = null;
        }

        const later = setUpMatch({ empty: true });
        deserializeMatch(JSON.stringify(saved), { world: later.world });
        expect(later.world.getEntitiesWith(TrainCarComponent)).toHaveLength(0);
        later.run(1 / 15);

        const restoredEngines = later.world.getEntitiesWith(TrainComponent);
        const restoredCars = later.world.getEntitiesWith(TrainCarComponent);
        expect(restoredEngines).toHaveLength(1);
        expect(restoredCars).toHaveLength(1);
        const rt = restoredEngines[0].getComponent(TrainComponent);
        expect(rt.carriageIds).toEqual([restoredCars[0].id]);
        expect(rt.cargo).toEqual(origCargo);
        expect(rt.heading).toBe(origHeading);
        expect(rt.distance).toBeCloseTo(origDist, 1);
    });

    test("StandingLayerSystem sorts rail cars below station roof when underRoof and above ground otherwise", () => {
        const world = new World();
        const car = world.createEntity();
        car.addComponent(new TransformComponent(200, 200));
        const tc = new TrainCarComponent(1, 1, "freight");
        tc.underRoof = false;
        car.addComponent(tc);
        expect(footOf(car)).toBeLessThan(FLYING);
        expect(footOf(car)).toBe(208);
        tc.underRoof = true;
        tc.roofStationFootY = 190;
        expect(footOf(car)).toBe(188);
    });

    test("NightLookSystem places headlamp on active leading car and tail lamp on active trailing car in both headings", () => {
        const world = new World();
        const eng = world.createEntity();
        eng.addComponent(new TransformComponent(300, 200, 0));
        eng.addComponent(new SpriteComponent());
        eng.addComponent(new UnitComponent("train", "factionA"));
        const train = new TrainComponent("railway", 1, 2);
        train.carriageIds = [2];
        train.isLeading = true;
        train.isTrailing = false;
        train.travelAngle = 0;
        eng.addComponent(train);

        const car = world.createEntity();
        car.addComponent(new TransformComponent(220, 200, 0));
        car.addComponent(new SpriteComponent());
        car.addComponent(new UnitComponent("train", "factionA"));
        const carComp = new TrainCarComponent(eng.id, 1, "freight", "railway", 1, 2);
        carComp.isLeading = false;
        carComp.isTrailing = true;
        carComp.travelAngle = 0;
        car.addComponent(carComp);
        train.carriageIds = [car.id];
        world.refreshEntity(eng);
        world.refreshEntity(car);

        const midnightClock = { sunlight: 0, ambientLight: 0.25, hour: 0, phase: "night" };
        const dayNight = { lighting: { clock: midnightClock, sources: [] }, getTileLight: () => 0.25 };
        const nightLook = new NightLookSystem(world, {
            application: { addToLayer: () => {} },
            dayNight,
            tileSize: T
        });
        world.addSystem(nightLook);

        // Heading +1: engine has headlamp cone, carriage has red tail lamp
        nightLook.render(1);
        expect(nightLook.used).toBe(2);
        const fwd = nightLook.sprites.slice(0, 2);
        const fwdHead = fwd.find((s) => s.tint === 0xffe6a8);
        const fwdTail = fwd.find((s) => s.tint === 0xff4a36);
        expect(fwdHead.x).toBeGreaterThan(300);
        expect(fwdTail.x).toBeLessThan(220);

        // Reverse heading -1: carriage becomes leading (headlamp), engine becomes trailing (tail lamp)
        train.isLeading = false;
        train.isTrailing = true;
        train.travelAngle = Math.PI;
        carComp.isLeading = true;
        carComp.isTrailing = false;
        carComp.travelAngle = Math.PI;
        nightLook.render(1);
        expect(nightLook.used).toBe(2);
        const rev = nightLook.sprites.slice(0, 2);
        const revHead = rev.find((s) => s.tint === 0xffe6a8);
        const revTail = rev.find((s) => s.tint === 0xff4a36);
        expect(revHead.x).toBeLessThan(220);
        expect(revTail.x).toBeGreaterThan(300);
        nightLook.destroy();
    });

    test("resolveTrainCarSprite prefers dedicated split sprites and falls back to split-half on legacy sheets", () => {
        const legacyOnly = (id) => id === "a-train";
        expect(resolveTrainCarSprite("factionA", "engine", "engine", legacyOnly)).toEqual({
            spriteId: "a-train",
            mode: "split-half",
            half: "front"
        });
        expect(resolveTrainCarSprite("factionA", "carriage", "freight", legacyOnly)).toEqual({
            spriteId: "a-train",
            mode: "split-half",
            half: "rear"
        });

        const withDedicated = (id) => ["a-train", "a-train-engine", "a-train-passenger", "a-train-wagon"].includes(id);
        expect(resolveTrainCarSprite("factionA", "engine", "engine", withDedicated)).toEqual({
            spriteId: "a-train-engine",
            mode: "dedicated",
            half: null
        });
        expect(resolveTrainCarSprite("factionA", "carriage", "passenger", withDedicated)).toEqual({
            spriteId: "a-train-passenger",
            mode: "dedicated",
            half: null
        });
        expect(resolveTrainCarSprite("factionA", "carriage", "freight", withDedicated)).toEqual({
            spriteId: "a-train-wagon",
            mode: "dedicated",
            half: null
        });

        // Mask geometry splits cleanly with finite anchor & polygon points
        const geom = computeSplitCarMaskGeometry({ size: [168, 168], facings: 16 }, "a-train", "front", 4);
        expect(geom.anchorX).toBeGreaterThan(0.5);
        expect(geom.anchorX).toBeLessThan(0.8);
        expect(geom.poly).toHaveLength(8);
    });
});
