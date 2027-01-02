/**
 * @jest-environment node
 */

import { configureGroundLift, groundLiftAt } from "../../../map/groundLift.js";
import {
    CLIMB_PX_S,
    FLIGHT_HEIGHTS,
    MIN_CLEARANCE,
    maxTerrainLiftAhead,
    nextLift,
    shadowOffset,
    shadowPlace,
    wantedLift
} from "../flightHeight.js";

const TS = 48;

/** Plain height grid: level 0 everywhere, `level` from tile `from` to tile `to` (a wall of cliffs, no ramps). */
function ridgeMap(level, { from = 20, to = 30, width = 60, height = 12 } = {}) {
    const terrainHeight = new Int8Array(width * height);
    for (let y = 0; y < height; y++) for (let x = from; x < to; x++) terrainHeight[y * width + x] = level;
    return { width, height, tileSize: TS, terrainHeight };
}

/** Fly east along row 6 at `speed` px a second, 30 frames a second, as AircraftLookSystem does. */
function flyAcross(map, { kind = "air", speed = 190, fromTile = 2, toTile = 58 } = {}) {
    const frames = [];
    const y = 6.5 * TS;
    const dt = 1 / 30;
    let x = fromTile * TS;
    let lift = FLIGHT_HEIGHTS[kind].flying;
    while (x < toTile * TS) {
        const under = groundLiftAt(map, x, y);
        const ahead = maxTerrainLiftAhead(map, x, y, { x: 1, y: 0 });
        const wanted = wantedLift(kind, false, { under, ahead });
        const before = lift;
        lift = nextLift(lift, wanted, dt, { groundUnder: under, flying: true, speed });
        frames.push({ x, under, lift, change: lift - before });
        x += speed * dt;
    }
    return frames;
}

beforeEach(() => configureGroundLift(null));

describe("aircraft climb over high ground (U67)", () => {
    test.each([1, 2, 3, 4, 5, 6, 10])("over a +%i plateau no aircraft comes near the ground, fast or slow", (level) => {
        for (const [kind, speed] of [["air", 280], ["air", 140], ["bomber", 180], ["airship", 120]]) {
            const frames = flyAcross(ridgeMap(level), { kind, speed });
            const lowest = Math.min(...frames.map((f) => f.lift - f.under));
            expect(lowest).toBeGreaterThanOrEqual(MIN_CLEARANCE[kind] * 0.5);
            // Right over the plateau's middle it has its full clearance
            const middle = frames.find((f) => f.x >= 25 * TS);
            expect(middle.lift - middle.under).toBeGreaterThanOrEqual(Math.min(MIN_CLEARANCE[kind], FLIGHT_HEIGHTS[kind].flying - middle.under));
        }
    });

    test("it starts to climb before the cliff, not on it", () => {
        const frames = flyAcross(ridgeMap(6), { speed: 190 });
        const firstClimb = frames.find((f) => f.change > 0.01);
        expect(firstClimb.x).toBeLessThan(20 * TS - 2 * TS);
        expect(firstClimb.under).toBe(0);
    });

    test("low plateaus under the cruise height change nothing", () => {
        const frames = flyAcross(ridgeMap(1));
        expect(frames.every((f) => f.lift === FLIGHT_HEIGHTS.air.flying)).toBe(true);
    });

    test("past the high ground it sinks back smoothly to its cruise height", () => {
        const frames = flyAcross(ridgeMap(6), { speed: 190 });
        const after = frames.filter((f) => f.x > 30 * TS);
        expect(Math.max(...after.map((f) => -f.change))).toBeLessThanOrEqual(CLIMB_PX_S / 30 + 1e-9);
        expect(after.at(-1).lift).toBe(FLIGHT_HEIGHTS.air.flying);
        expect(after.some((f) => f.change < 0)).toBe(true);
    });

    test("without a heading it only looks at the ground below", () => {
        const map = ridgeMap(4);
        expect(maxTerrainLiftAhead(map, 18.5 * TS, 6.5 * TS, null)).toBe(0);
        expect(maxTerrainLiftAhead(map, 18.5 * TS, 6.5 * TS, { x: 1, y: 0 })).toBe(groundLiftAt(map, 21 * TS, 6.5 * TS));
        expect(maxTerrainLiftAhead(map, 18.5 * TS, 6.5 * TS, { x: -1, y: 0 })).toBe(0);
    });
});

describe("airfields on a plateau (U67)", () => {
    const map = ridgeMap(3);
    const field = groundLiftAt(map, 25 * TS, 6 * TS);

    test("a parked aircraft sits on the plateau, an airship moored above it", () => {
        expect(field).toBeGreaterThan(0);
        expect(wantedLift("air", true, { under: field })).toBe(field);
        expect(wantedLift("airship", true, { under: field })).toBe(field + FLIGHT_HEIGHTS.airship.moored);
    });

    test("it takes off from the plateau and lands back onto it, never sinking into it", () => {
        let lift = field;
        const heights = [];
        for (let i = 0; i < 60; i++) {
            lift = nextLift(lift, wantedLift("air", false, { under: field, ahead: field }), 1 / 30, { groundUnder: field, flying: true, speed: 0 });
            heights.push(lift);
        }
        expect(heights[0]).toBeGreaterThan(field);
        expect(lift).toBe(Math.max(FLIGHT_HEIGHTS.air.flying, field + MIN_CLEARANCE.air));
        for (let i = 0; i < 120; i++) {
            lift = nextLift(lift, wantedLift("air", true, { under: field }), 1 / 30, { groundUnder: field, flying: false });
            expect(lift).toBeGreaterThanOrEqual(field);
        }
        expect(lift).toBe(field);
    });

    test("old callers without ground keep the flat-map heights", () => {
        expect(wantedLift("bomber", false)).toBe(FLIGHT_HEIGHTS.bomber.flying);
        expect(wantedLift("bomber", true)).toBe(0);
    });
});

describe("shadows over ridges and valleys (U67)", () => {
    const y = 6.5 * TS;
    const lift = 150;
    const spread = (map) => shadowPlace(map, 10 * TS, y, lift);

    test("over a ridge the shadow lies closer under the aircraft, over a valley further away", () => {
        const flat = spread(ridgeMap(0));
        const ridge = spread(ridgeMap(4, { from: 8, to: 14 }));
        const valley = spread(ridgeMap(-3, { from: 8, to: 14 }));
        const dx = (place) => place.x - 10 * TS;
        expect(dx(ridge)).toBeLessThan(dx(flat));
        expect(dx(valley)).toBeGreaterThan(dx(flat));
        expect(dx(flat)).toBe(shadowOffset(lift).x);
        // It is drawn on the ground where it falls
        expect(ridge.y).toBe(y + shadowOffset(lift - ridge.ground).y - ridge.ground);
        expect(valley.ground).toBeLessThan(0);
    });

    test("an aircraft parked on its plateau throws a short shadow there", () => {
        const map = ridgeMap(3, { from: 8, to: 14 });
        const ground = groundLiftAt(map, 10 * TS, y);
        const place = shadowPlace(map, 10 * TS, y, ground);
        expect(place.clearance).toBe(0);
        expect(place.x - 10 * TS).toBe(shadowOffset(0).x);
        expect(shadowOffset(-20)).toEqual(shadowOffset(0));
    });
});
