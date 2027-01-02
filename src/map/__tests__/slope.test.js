/**
 * @jest-environment node
 */

import { World } from "../../ecs/World.js";
import { MovementSystem, UnitMovementSystem, groundSlopeMultiplier, slopeTiltFor } from "../../ecs/System.js";
import { MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../ecs/Component.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "../../ecs/economy/FoodHarvesterSystem.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { TILE_FLAGS } from "../TileMap.js";
import { configureGroundLift, groundLiftAt } from "../groundLift.js";
import {
    DEFAULT_SLOPE_SPEED,
    configureSlopeSpeed,
    easeTilt,
    infantryLean,
    slopeAlong,
    slopeGradient,
    slopeSpeedMultiplier,
    slopeSpeedSettings,
    tiltFromGradient,
    tiltOf
} from "../slope.js";

const TS = 48;
const EAST = 0;
const SOUTH = Math.PI / 2;
const WEST = Math.PI;
const NORTH = -Math.PI / 2;

/**
 * Plain grid 40 x 40 at `base`, climbing one level a tile up a ramp from
 * tile 10 to tile 10 + steps, then a plateau. `axis` "ew" climbs eastward,
 * "ns" climbs southward. Heights go from -3 to +6 with `base: -3, steps: 9`.
 */
function rampMap({ axis = "ew", base = 0, steps = 3 } = {}) {
    const width = 40;
    const height = 40;
    const terrainHeight = new Int8Array(width * height);
    const flags = new Uint16Array(width * height);
    const rampFlag = TILE_FLAGS.RAMP | (axis === "ew" ? TILE_FLAGS.RAMP_EW : TILE_FLAGS.RAMP_NS);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const along = axis === "ew" ? x : y;
            const level = base + Math.max(0, Math.min(steps, along - 10));
            terrainHeight[y * width + x] = level;
            if (along >= 10 && along <= 10 + steps) flags[y * width + x] = rampFlag;
        }
    }
    return { width, height, tileSize: TS, terrainHeight, flags };
}

function vehicle(world, x, y, { cls = "tracked", heading = EAST, loaded = false } = {}) {
    const entity = world.createEntity();
    const transform = new TransformComponent(x, y);
    transform.rotation = heading;
    entity.addComponent(transform);
    entity.addComponent(new VelocityComponent(0, 0, 200));
    entity.addComponent(new UnitComponent("tank", "factionA"));
    const movement = new MovementComponent();
    movement.movementClass = cls;
    movement.speed = 60;
    entity.addComponent(movement);
    if (loaded) {
        const harvester = new HarvesterComponent(700);
        harvester.currentLoad = 300;
        entity.addComponent(harvester);
    }
    world.refreshEntity?.(entity);
    return entity;
}

beforeEach(() => {
    configureGroundLift(null);
    configureSlopeSpeed(null);
});

describe("ground under a ramp (U44)", () => {
    test.each([
        ["east", "ew", EAST, 1],
        ["west", "ew", WEST, -1],
        ["south", "ns", SOUTH, 1],
        ["north", "ns", NORTH, -1]
    ])("driving %s over a -3..+6 ramp the height never jumps and the nose points the right way", (_name, axis, heading, sign) => {
        const map = rampMap({ axis, base: -3, steps: 9 });
        const ux = Math.cos(heading);
        const uy = Math.sin(heading);
        const start = sign > 0 ? 4 * TS : 26 * TS;
        let last = null;
        let most = 0;
        let pitched = 0;
        for (let d = 0; d <= 22 * TS; d += 2) {
            const x = axis === "ew" ? start + Math.sign(ux) * d : 20.5 * TS;
            const y = axis === "ns" ? start + Math.sign(uy) * d : 20.5 * TS;
            const lift = groundLiftAt(map, x, y);
            if (last !== null) most = Math.max(most, Math.abs(lift - last));
            last = lift;
            const { along } = slopeGradient(map, x, y, heading);
            if (Math.abs(along) > 0.05) pitched = pitched || Math.sign(along);
            expect(Math.sign(along) * sign).toBeGreaterThanOrEqual(0);
        }
        expect(most).toBeLessThanOrEqual(1); // 2 px steps, a level is 16 px over 48
        expect(pitched).toBe(sign);
        expect(groundLiftAt(map, 30 * TS, 30 * TS)).toBe(6 * 16);
        expect(groundLiftAt(map, 2 * TS, 2 * TS)).toBe(-3 * 16);
    });

    test("crossing a ramp sideways leans the vehicle, not its nose", () => {
        const map = rampMap({ axis: "ew", steps: 3 });
        const onRamp = { x: 11.5 * TS, y: 20.5 * TS };
        const across = slopeGradient(map, onRamp.x, onRamp.y, NORTH);
        expect(Math.abs(across.along)).toBeLessThan(1e-9);
        expect(across.across).not.toBe(0);
        const up = slopeGradient(map, onRamp.x, onRamp.y, EAST);
        expect(up.along).toBeGreaterThan(0);
        expect(Math.abs(up.across)).toBeLessThan(1e-9);
        // The ground plane is the same whichever way it points
        expect(across.gx).toBeCloseTo(up.gx, 9);
        expect(across.gy).toBeCloseTo(up.gy, 9);
    });

    test("at the crest the nose tips over", () => {
        const map = rampMap({ axis: "ew", steps: 3 });
        const along = (tx) => slopeGradient(map, tx * TS, 20.5 * TS, EAST).along;
        expect(along(12)).toBeGreaterThan(0);
        expect(along(13.9)).toBeLessThan(along(12));
        expect(along(15)).toBe(0);
    });

    test("the picture is bent onto the ground: nose up going east, taller going south up the hill", () => {
        const east = tiltFromGradient({ gx: 1 / 3, gy: 0 });
        expect(east.skewY).toBeLessThan(0); // the front (east) end is drawn higher
        expect(east.scaleY).toBe(1);
        expect(Math.cos(east.skewY) * east.scaleX).toBeCloseTo(1, 9); // same width
        const south = tiltFromGradient({ gx: 0, gy: 1 / 3 });
        expect(south.skewY).toBe(0);
        expect(south.scaleY).toBeCloseTo(2 / 3);
        expect(tiltFromGradient({})).toEqual({ skewX: 0, skewY: 0, scaleX: 1, scaleY: 1 });
        // A soldier leaning forward to the east has its head moved east: PIXI shifts the top by -sin(skew.x)
        const lean = tiltFromGradient({ lean: infantryLean(0.5, EAST) });
        expect(-Math.sin(lean.skewX)).toBeGreaterThan(0);
    });
});

describe("beside a cliff (U44 review)", () => {
    test("a vehicle on flat ground next to a wall does not tilt, one on a ramp does", () => {
        const walls = rampMap({ axis: "ew", steps: 3 });
        walls.flags.fill(0); // the same steps as cliffs
        const flat = slopeGradient(walls, 10.5 * TS, 20.5 * TS, EAST, { halfLength: 38, halfWidth: 23 });
        expect(flat.gx).toBe(0);
        expect(flat.gy).toBe(0);
        const ramp = rampMap({ axis: "ew", steps: 3 });
        expect(slopeGradient(ramp, 11.5 * TS, 20.5 * TS, EAST, { halfLength: 38, halfWidth: 23 }).gx).toBeGreaterThan(0);
    });
});

describe("the lean goes in and out (U44)", () => {
    test("over about a third of a second, and not at all while paused", () => {
        const flat = { gx: 0, gy: 0, lean: 0 };
        const tilted = { gx: 0.3, gy: 0, lean: 0 };
        expect(easeTilt(flat, tilted, 0)).toEqual(flat);
        const tenth = easeTilt(flat, tilted, 0.1);
        expect(tenth.gx).toBeGreaterThan(0.1);
        expect(tenth.gx).toBeLessThan(0.3);
        expect(easeTilt(flat, tilted, 1 / 3).gx).toBeGreaterThan(0.28);
        expect(easeTilt(flat, tilted, 2).gx).toBe(0.3);
    });

    test("a vehicle that turns and stops on a ramp keeps lying on it", () => {
        const world = new World();
        const map = rampMap({ axis: "ew", steps: 3 });
        const tank = vehicle(world, 11.5 * TS, 20.5 * TS);
        slopeTiltFor(tank, map, 11.5 * TS, 20.5 * TS, EAST, 0);
        const first = tiltOf(tank);
        expect(first.gx).toBeGreaterThan(0);
        // Turned to the north and standing still, a second later
        slopeTiltFor(tank, map, 11.5 * TS, 20.5 * TS, NORTH, 1000);
        const after = tiltOf(tank);
        expect(after.gx).toBeCloseTo(first.gx, 6);
        expect(after.gy).toBeCloseTo(first.gy, 6);
        // Off the ramp it eases back to flat
        slopeTiltFor(tank, map, 30 * TS, 20.5 * TS, EAST, 3000);
        expect(tiltOf(tank).gx).toBe(0);
    });

    test("soldiers lean into the hill, aircraft and ships are left out", () => {
        expect(infantryLean(0.5, EAST)).toBeGreaterThan(0);
        expect(infantryLean(-0.5, EAST)).toBeLessThan(0);
        expect(Math.abs(infantryLean(-0.5, EAST))).toBeLessThan(infantryLean(0.5, EAST));
        expect(infantryLean(0, EAST)).toBe(0);
        const world = new World();
        const map = rampMap({ axis: "ew", steps: 3 });
        for (const cls of ["air", "naval"]) {
            expect(slopeTiltFor(vehicle(world, 11.5 * TS, 20.5 * TS, { cls }), map, 11.5 * TS, 20.5 * TS, EAST, 0)).toBeNull();
        }
        const soldier = vehicle(world, 11.5 * TS, 20.5 * TS, { cls: "infantry" });
        soldier.getComponent(MovementComponent).isMoving = true;
        expect(slopeTiltFor(soldier, map, 11.5 * TS, 20.5 * TS, EAST, 0).lean).toBeGreaterThan(0);
    });
});

describe("speed on slopes (U44)", () => {
    test("slower uphill, slower still with a load, a little faster downhill, from rules.json", () => {
        expect(slopeSpeedMultiplier(0.5)).toBeCloseTo(DEFAULT_SLOPE_SPEED.uphill);
        expect(slopeSpeedMultiplier(0.5, { loaded: true })).toBeCloseTo(DEFAULT_SLOPE_SPEED.uphillLoaded);
        expect(slopeSpeedMultiplier(-1)).toBeCloseTo(DEFAULT_SLOPE_SPEED.downhill);
        expect(slopeSpeedMultiplier(0)).toBe(1);
        expect(slopeSpeedMultiplier(0.25)).toBeCloseTo(0.9);
        expect(slopeSpeedSettings({ slopeSpeed: { uphill: 0.7 } })).toEqual({ uphill: 0.7, uphillLoaded: 0.65, downhill: 1.1 });
    });

    test("a cliff is no slope, the flat is none", () => {
        const map = rampMap({ axis: "ew", steps: 3 });
        map.flags.fill(0); // the same steps as walls
        expect(slopeAlong(map, 11 * TS, 20.5 * TS, 1, 0)).toBe(0);
        expect(slopeAlong(map, 30 * TS, 20.5 * TS, 1, 0)).toBe(0);
        const ramp = rampMap({ axis: "ew", steps: 3 });
        expect(slopeAlong(ramp, 11.5 * TS, 20.5 * TS, 1, 0)).toBeCloseTo(1);
        expect(slopeAlong(ramp, 11.5 * TS, 20.5 * TS, -1, 0)).toBeCloseTo(-1);
        expect(slopeAlong(ramp, 11.5 * TS, 20.5 * TS, 0, 1)).toBe(0);
    });

    test("a loaded harvester climbs slower than an empty one; infantry and aircraft are not slowed", () => {
        const world = new World();
        const map = rampMap({ axis: "ew", steps: 3 });
        const at = (e) => e.getComponent(TransformComponent);
        const empty = vehicle(world, 11.5 * TS, 20.5 * TS, { cls: "wheeled" });
        const full = vehicle(world, 11.5 * TS, 20.5 * TS, { cls: "wheeled", loaded: true });
        const helium = vehicle(world, 11.5 * TS, 20.5 * TS, { cls: "wheeled" });
        helium.addComponent(Object.assign(new MetalTruckComponent(), { currentLoad: 0, bonusHeliumLoad: 5 }));
        world.refreshEntity?.(helium);
        const food = vehicle(world, 11.5 * TS, 20.5 * TS, { cls: "wheeled" });
        food.addComponent(new FoodHarvesterComponent({ currentLoad: 10 }));
        world.refreshEntity?.(food);
        const share = (e) => groundSlopeMultiplier(e, e.getComponent(MovementComponent), map, at(e), 1, 0);
        expect(share(empty)).toBeCloseTo(0.8);
        expect(share(full)).toBeCloseTo(0.65);
        expect(share(helium)).toBeCloseTo(0.65);
        expect(share(food)).toBeCloseTo(0.65);
        expect(groundSlopeMultiplier(empty, empty.getComponent(MovementComponent), map, at(empty), -1, 0)).toBeCloseTo(1.1);
        for (const cls of ["infantry", "air", "naval"]) {
            const other = vehicle(world, 11.5 * TS, 20.5 * TS, { cls });
            expect(share(other)).toBe(1);
        }
    });

    function driveUp(seedDraw) {
        const world = new World();
        world.tileMap = rampMap({ axis: "ew", steps: 3 });
        world.addSystem(new UnitMovementSystem(world));
        world.addSystem(new MovementSystem(world));
        const tanks = [vehicle(world, 10.1 * TS, 20.5 * TS), vehicle(world, 10.1 * TS, 22.5 * TS, { loaded: true }), vehicle(world, 10.1 * TS, 24.5 * TS, { cls: "infantry" })];
        for (const tank of tanks) tank.getComponent(MovementComponent).setTarget(20 * TS, tank.getComponent(TransformComponent).y);
        for (let i = 0; i < 400; i++) {
            world.update(1 / 15);
            // Drawing the lean never changes the match
            if (seedDraw) for (const tank of tanks) slopeTiltFor(tank, world.tileMap, tank.getComponent(TransformComponent).x, tank.getComponent(TransformComponent).y, EAST, i * 66);
        }
        // Entity ids count on across worlds, so hash the same world before and after drawing instead
        const before = hashSimState(world);
        for (const tank of tanks) slopeTiltFor(tank, world.tileMap, tank.getComponent(TransformComponent).x, tank.getComponent(TransformComponent).y, EAST, 99999);
        expect(hashSimState(world)).toBe(before);
        const exact = tanks.map((t) => [t.getComponent(TransformComponent).fx, t.getComponent(TransformComponent).fy, t.getComponent(VelocityComponent).fvx]);
        return { exact, xs: tanks.map((t) => t.getComponent(TransformComponent).x) };
    }

    test("same result every time, drawn or not; the loaded one is behind", () => {
        const drawn = driveUp(true);
        const plain = driveUp(false);
        expect(drawn.exact).toEqual(plain.exact);
        expect(drawn.xs).toEqual(plain.xs);
        expect(drawn.xs[1]).toBeLessThan(drawn.xs[0]);
        expect(drawn.xs[0]).toBeLessThan(drawn.xs[2]); // soldiers are not slowed
        const gained = drawn.xs.map((x) => x - 10.1 * TS);
        expect(gained[0] / gained[2]).toBeCloseTo(0.8, 1);
        expect(gained[1] / gained[2]).toBeCloseTo(0.65, 1);
    });
});

describe("200 vehicles on ramps (U44)", () => {
    test("working out their lean stays well inside a frame", () => {
        const world = new World();
        const map = rampMap({ axis: "ew", base: -3, steps: 9 });
        const tanks = Array.from({ length: 200 }, (_, i) => vehicle(world, (9 + (i % 12)) * TS, (2 + Math.floor(i / 12) * 2) * TS));
        const frames = 60;
        const started = performance.now();
        for (let f = 0; f < frames; f++) {
            for (const tank of tanks) {
                const { x, y } = tank.getComponent(TransformComponent);
                slopeTiltFor(tank, map, x, y, (f / frames) * Math.PI * 2, f * 16);
                tiltFromGradient(tiltOf(tank));
            }
        }
        const perFrame = (performance.now() - started) / frames;
        expect(perFrame).toBeLessThan(4); // of a 16.7 ms frame, even on a slow CI runner
    });
});
