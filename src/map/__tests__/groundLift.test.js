/**
 * @jest-environment node
 */

import fs from "node:fs";
import { World } from "../../ecs/World.js";
import { MovementSystem, RenderingSystem } from "../../ecs/System.js";
import { MovementComponent, SpriteComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../ecs/Component.js";
import { groundLiftOf, liftOf, setLift } from "../../ecs/air/flightHeight.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { TILE_FLAGS, TileMap } from "../TileMap.js";
import { DEFAULT_CHUNK_TILES } from "../../rendering/terrainChunkMath.js";
import {
    DEFAULT_LIFT_PX_PER_LEVEL,
    cliffShadowInto,
    configureGroundLift,
    groundLevelAt,
    groundLiftAt,
    groundLiftSettings,
    pitShadeAlpha
} from "../groundLift.js";

const TS = 48;
const STEP = DEFAULT_LIFT_PX_PER_LEVEL;

/** A plain at 0 with a `+1` plateau east of x = 10, reached by a 2-tile east-west ramp at x = 9 (0) and x = 10 (+1). */
function plateauMap() {
    const map = new TileMap({ width: 24, height: 12 });
    for (let y = 0; y < 12; y++) for (let x = 10; x < 24; x++) map.setHeight(x, y, 1);
    for (let y = 4; y < 8; y++) {
        for (const x of [9, 10]) map.setFlag(x, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
    }
    return map;
}

/** The slope walked in small steps never jumps by more than `most` levels. */
function largestJump(map, from, to, steps = 400) {
    let last = groundLevelAt(map, from.x, from.y);
    let most = 0;
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const level = groundLevelAt(map, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
        most = Math.max(most, Math.abs(level - last));
        last = level;
    }
    return most;
}

beforeEach(() => configureGroundLift(null));

describe("groundLiftAt (M69)", () => {
    test("flat tiles are lifted by whole steps: up on plateaus, down in pits, nothing on the plain or without a map", () => {
        const map = new TileMap({ width: 12, height: 12 });
        map.setHeight(2, 2, 3);
        map.setHeight(5, 5, -2);
        expect(groundLiftAt(map, 2.5 * TS, 2.5 * TS)).toBe(3 * STEP);
        expect(groundLiftAt(map, 5.5 * TS, 5.5 * TS)).toBe(-2 * STEP);
        expect(groundLiftAt(map, 8.5 * TS, 8.5 * TS)).toBe(0);
        expect(Object.is(groundLiftAt(map, 8.5 * TS, 8.5 * TS), -0)).toBe(false);
        expect(groundLiftAt(null, 10, 10)).toBe(0);
        expect(groundLiftAt(map, 2.5 * TS, 2.5 * TS, 10)).toBe(30);
    });

    test("the step size comes from rules.json terrainHeight and falls back to the default", () => {
        const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8"));
        expect(rules.terrainHeight.liftPxPerLevel).toBeGreaterThan(0);
        const map = new TileMap({ width: 6, height: 6 });
        map.setHeight(1, 1, 2);
        configureGroundLift({ ...rules.terrainHeight, liftPxPerLevel: 20 });
        expect(groundLiftAt(map, 1.5 * TS, 1.5 * TS)).toBe(40);
        expect(groundLiftSettings({}).liftPxPerLevel).toBe(DEFAULT_LIFT_PX_PER_LEVEL);
    });

    test("a single-step ramp runs straight from the foot to the top with no jump", () => {
        const map = plateauMap();
        const y = 5.5 * TS;
        expect(groundLevelAt(map, 8.5 * TS, y)).toBe(0); // plain before the ramp
        expect(groundLevelAt(map, 9 * TS, y)).toBeCloseTo(0); // foot of the ramp
        expect(groundLevelAt(map, 10 * TS, y)).toBeCloseTo(0.5); // where the two ramp tiles meet
        expect(groundLevelAt(map, 11 * TS - 0.001, y)).toBeCloseTo(1, 2); // top of the ramp
        expect(groundLevelAt(map, 11.5 * TS, y)).toBe(1); // the plateau
        expect(largestJump(map, { x: 7 * TS, y }, { x: 13 * TS, y })).toBeLessThan(0.02);
        // Rising all the way: never down on the way up
        let last = -Infinity;
        for (let x = 8 * TS; x <= 12 * TS; x += 4) {
            const level = groundLevelAt(map, x, y);
            expect(level).toBeGreaterThanOrEqual(last - 1e-9);
            last = level;
        }
    });

    test("a cliff beside the ramp is still a wall: the plain next to the plateau jumps a whole step", () => {
        const map = plateauMap();
        const y = 1.5 * TS; // no ramp on this row
        expect(largestJump(map, { x: 8 * TS, y }, { x: 12 * TS, y })).toBeCloseTo(1);
    });

    test("a ramp of several steps (0 -> -1 -> -2 haul road) goes down smoothly end to end", () => {
        const map = new TileMap({ width: 16, height: 8 });
        for (let x = 0; x < 16; x++) {
            for (let y = 0; y < 8; y++) {
                const h = x <= 4 ? 0 : x === 5 ? -1 : -2;
                map.setHeight(x, y, h);
            }
        }
        // A haul road down two steps, running east-west
        for (let y = 2; y < 6; y++) {
            for (const x of [4, 5, 6]) map.setFlag(x, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
        }
        const y = 3.5 * TS;
        expect(groundLevelAt(map, 3.5 * TS, y)).toBe(0);
        expect(groundLevelAt(map, 8.5 * TS, y)).toBe(-2);
        expect(largestJump(map, { x: 2 * TS, y }, { x: 10 * TS, y }, 1600)).toBeLessThan(0.02);
        expect(groundLevelAt(map, 6 * TS, y)).toBeCloseTo(-1.5);
    });

    test("north-south ramps only slope along their axis", () => {
        const map = new TileMap({ width: 8, height: 12 });
        for (let y = 6; y < 12; y++) for (let x = 0; x < 8; x++) map.setHeight(x, y, 1);
        for (let x = 2; x < 6; x++) {
            map.setFlag(x, 5, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
            map.setFlag(x, 6, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS);
        }
        expect(largestJump(map, { x: 3.5 * TS, y: 3 * TS }, { x: 3.5 * TS, y: 9 * TS })).toBeLessThan(0.02);
        // Across the ramp (east-west) it is level
        expect(groundLevelAt(map, 2.1 * TS, 5.5 * TS)).toBeCloseTo(groundLevelAt(map, 5.9 * TS, 5.5 * TS));
    });

    test("the lift is continuous across a chunk border, on a ramp that straddles it", () => {
        const n = DEFAULT_CHUNK_TILES;
        const map = new TileMap({ width: n * 2, height: 8 });
        for (let y = 0; y < 8; y++) for (let x = n; x < n * 2; x++) map.setHeight(x, y, 1);
        for (let y = 2; y < 6; y++) {
            map.setFlag(n - 1, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
            map.setFlag(n, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
        }
        const y = 3.5 * TS;
        expect(groundLevelAt(map, n * TS - 0.01, y)).toBeCloseTo(groundLevelAt(map, n * TS + 0.01, y), 2);
        expect(largestJump(map, { x: (n - 3) * TS, y }, { x: (n + 3) * TS, y })).toBeLessThan(0.02);
    });
});

describe("pit shade and cliff shadows (M69)", () => {
    test("deeper pit floors are darker; the plain and plateaus are not shaded", () => {
        expect(pitShadeAlpha(0)).toBe(0);
        expect(pitShadeAlpha(3)).toBe(0);
        expect(pitShadeAlpha(-1)).toBeGreaterThan(0);
        expect(pitShadeAlpha(-2)).toBeGreaterThan(pitShadeAlpha(-1));
        expect(pitShadeAlpha(-3)).toBeGreaterThan(pitShadeAlpha(-2));
        expect(pitShadeAlpha(-3)).toBeLessThanOrEqual(0.6);
    });

    test("cliffs throw their shadow lower right, longer the higher they are, reaching into the next tile", () => {
        const map = new TileMap({ width: 12, height: 12 });
        map.setHeight(3, 5, 1);
        map.setHeight(3, 8, 6);
        const low = cliffShadowInto(map, 4, 5, { pxPerLevel: 10 });
        expect(low.west).toBe(10);
        expect(low.north).toBe(0);
        const high = cliffShadowInto(map, 4, 8, { pxPerLevel: 10 });
        expect(high.west).toBe(48); // 60 px: the whole next tile...
        expect(cliffShadowInto(map, 5, 8, { pxPerLevel: 10 }).west).toBe(12); // ...and 12 px of the one after
        map.setHeight(4, 10, -2);
        expect(cliffShadowInto(map, 4, 10, { pxPerLevel: 10 })).toMatchObject({ west: 0, north: 0 }); // a pit's edge has its own shade
        expect(cliffShadowInto(map, 2, 5, { pxPerLevel: 10 }).west).toBe(0); // nothing to the upper left side
        expect(cliffShadowInto(map, 3, 6, { pxPerLevel: 10 }).north).toBe(10); // the south side gets it from the north
    });

    test("ramps throw no shadow, and shadows carry over a chunk border", () => {
        const map = plateauMap();
        // Plateau west of the plain instead: swap heights
        const flipped = new TileMap({ width: 24, height: 12 });
        for (let y = 0; y < 12; y++) for (let x = 0; x < 10; x++) flipped.setHeight(x, y, 1);
        for (let y = 4; y < 8; y++) for (const x of [9, 10]) flipped.setFlag(x, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
        expect(cliffShadowInto(flipped, 10, 5).west).toBe(0); // on the ramp
        expect(cliffShadowInto(flipped, 10, 1).west).toBeGreaterThan(0); // beside it, the wall
        expect(cliffShadowInto(map, 9, 1).west).toBe(0); // the plateau is east: no shadow on the plain

        const n = DEFAULT_CHUNK_TILES;
        const wide = new TileMap({ width: n * 2, height: 4 });
        for (let y = 0; y < 4; y++) wide.setHeight(n - 1, y, 2);
        expect(cliffShadowInto(wide, n, 1).west).toBeGreaterThan(0); // first tile of the next chunk
    });
});

describe("the match stays flat (M69)", () => {
    function run({ render }) {
        const map = plateauMap();
        map.setHeight(3, 2, -2);
        const world = new World();
        world.tileMap = map;
        world.addSystem(new MovementSystem(world));
        const renderer = new RenderingSystem(world, null);
        world.addSystem(renderer);
        const sprites = [];
        const add = (x, y, vx, movementClass = "tracked") => {
            const e = world.createEntity();
            e.addComponent(new TransformComponent(x, y));
            e.addComponent(new VelocityComponent(vx, 0));
            const mv = new MovementComponent();
            mv.movementClass = movementClass;
            e.addComponent(mv);
            e.addComponent(new UnitComponent("medium-tank", "p0"));
            const sc = new SpriteComponent(null);
            const sprite = { x: 0, y: 0, rotation: 0, alpha: 1, tint: 0, visible: true, scale: { set() {} }, anchor: { set() {} } };
            sc.sprite = sprite;
            e.addComponent(sc);
            world.refreshEntity(e);
            sprites.push({ e, sprite });
            return e;
        };
        add(9.5 * TS, 5.5 * TS, 40); // on the ramp
        add(12.5 * TS, 2.5 * TS, 0); // waits on the plateau
        add(3.5 * TS, 2.5 * TS, 0); // waits in the pit
        const plane = add(12.5 * TS, 8.5 * TS, 0, "air");
        setLift(plane, 110);
        const hashes = [];
        const shownOver = [];
        const places = [];
        for (let tick = 0; tick < 60; tick++) {
            world.update(1 / 15);
            const before = hashSimState(world, tick);
            if (render) world.render(1);
            hashes.push(before);
            shownOver.push(hashSimState(world, tick) === before);
            places.push(sprites.map(({ e }) => {
                const t = e.getComponent(TransformComponent);
                return [t.x, t.y];
            }));
        }
        return { hashes, shownOver, places, sprites, world };
    }

    test("showing the ground's height changes no hash of the match", () => {
        const shown = run({ render: true });
        const hidden = run({ render: false });
        // Drawing never changes the state, and the units move the same with or without it
        expect(shown.shownOver.every(Boolean)).toBe(true);
        expect(shown.places).toEqual(hidden.places);
        const [climber, high, low, plane] = shown.sprites;
        const at = (e) => e.getComponent(TransformComponent);
        // The sprites are lifted; the transforms are where the match put them
        expect(high.sprite.y).toBeCloseTo(at(high.e).y - STEP);
        expect(low.sprite.y).toBeCloseTo(at(low.e).y + 2 * STEP);
        expect(groundLiftOf(high.e)).toBe(STEP);
        expect(liftOf(low.e)).toBe(-2 * STEP);
        expect(climber.sprite.y).toBeLessThan(at(climber.e).y);
        // An aircraft keeps its own height: no ground lift on top
        expect(groundLiftOf(plane.e)).toBe(0);
        expect(liftOf(plane.e)).toBe(110);
        expect(plane.sprite.y).toBe(at(plane.e).y);
    });
});
