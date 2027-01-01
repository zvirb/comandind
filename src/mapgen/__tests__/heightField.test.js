/** @jest-environment node */
/**
 * M70 gate: generated terrain is a stepped height field capped by map size,
 * not 1-tile rock strips. 10 seeds x 2, 4, 6 and 8 players x 64, 128, 256 and
 * 512 tiles: height caps, no flat-both-sides cliff strips, every plateau
 * reachable by 4-tile ramps, exact mirror symmetry and deterministic hashes.
 */
import { createNoise2D } from "simplex-noise";
import { createRngFn } from "../../core/seededRandom.js";
import { terrainHeightBoundsForMapSize } from "../../map/terrainHeight.js";
import {
    PLATEAU_RAMP_WIDTH,
    RAMP_AXIS_EW,
    RAMP_AXIS_NS,
    ensurePlateauAccess,
    findFlatCliffStrips,
    findUnreachableHeightPockets,
    keepWideGroundReachable,
    limitHeightSteps,
    openHeightLevels,
    quantizeHeight
} from "../../map/heightField.js";
import { START_DISTANCE, skirmishHeights, skirmishTerrain } from "../SkirmishTerrain.js";
import { MapValidator } from "../MapValidator.js";

const SEEDS = Array.from({ length: 10 }, (_, i) => 101 + 37 * i);
const SIZES = [64, 128, 256, 512];
const PLAYERS = [2, 4, 6, 8];

function starts(size, playerCount) {
    const c = Math.floor(size / 2);
    const r = Math.floor(size * START_DISTANCE);
    return Array.from({ length: playerCount }, (_, j) => {
        const a = (2 * Math.PI * j) / playerCount;
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        return { x: c + Math.sign(dx) * Math.round(Math.abs(dx)), y: c + Math.sign(dy) * Math.round(Math.abs(dy)) };
    });
}

function build(size, playerCount, seed) {
    const noise = {
        elevation: createNoise2D(createRngFn(seed + 101)),
        moisture: createNoise2D(createRngFn(seed + 211)),
        temperature: createNoise2D(createRngFn(seed + 307)),
        detail: createNoise2D(createRngFn(seed + 401))
    };
    const terrain = skirmishTerrain({ width: size, height: size, playerCount, climate: "temperate", noise });
    const startingPositions = starts(size, playerCount);
    const field = skirmishHeights({ width: size, height: size, playerCount, terrain, noise, startingPositions });
    return { terrain, startingPositions, ...field };
}

function hash(arrays) {
    let h = 0x811c9dc5;
    for (const a of arrays) {
        for (let i = 0; i < a.length; i++) {
            h ^= a[i] & 0xff;
            h = Math.imul(h, 0x01000193) >>> 0;
        }
    }
    return h;
}

const blockedTile = (t) => /^(water|rock|cliff|tree)-/.test(t);

describe.each(SIZES)("%i tiles", (size) => {
    const bounds = terrainHeightBoundsForMapSize(size, size);
    const stats = { raised: 0, top: 0 };

    test.each(PLAYERS)("%i players: capped, stepped, symmetric and reachable", (playerCount) => {
        for (const seed of SEEDS) {
            const { terrain, startingPositions, terrainHeight, rampAxes } = build(size, playerCount, seed);
            const n = size * size;
            const flat = terrain.flat();
            const passable = (i) => !blockedTile(flat[i]);
            const isCliff = (i) => /^(rock|cliff)-/.test(flat[i]);

            // Height levels stay inside the map size's tier
            const levels = new Set();
            let low = 0;
            let high = 0;
            for (let i = 0; i < n; i++) {
                const h = terrainHeight[i];
                levels.add(h);
                low = Math.min(low, h);
                high = Math.max(high, h);
                if (h > 0) stats.raised++;
            }
            stats.top = Math.max(stats.top, high);
            expect(low).toBe(0); // pits go below 0 later, when they are stamped
            expect(high).toBeLessThanOrEqual(bounds.maxHeight);
            expect(levels.size).toBeLessThanOrEqual(bounds.maxLevels);

            // No rock pipes: generation lays no rock strips, and none has flat ground on both sides
            expect(flat.filter((t) => /^(rock|cliff)-/.test(t)).length).toBe(0);
            expect(findFlatCliffStrips({ width: size, height: size, heights: terrainHeight, isCliff, passable })).toEqual([]);

            // Starts stay flat at level 0
            expect(startingPositions.map((s) => terrainHeight[s.y * size + s.x])).toEqual(startingPositions.map(() => 0));

            // Every step is one level; every plateau is reachable, and by the widest vehicle too
            const args = { width: size, height: size, heights: terrainHeight, ramp: rampAxes, passable, anchors: startingPositions };
            expect(findUnreachableHeightPockets(args).count).toBe(0);
            expect(keepWideGroundReachable({ ...args, heights: Int8Array.from(terrainHeight), ramp: Uint8Array.from(rampAxes) })).toBe(0);

            // Exact mirror symmetry across both axes through the centre
            const c = size / 2;
            for (let dy = -(c - 1); dy <= c - 1; dy++) {
                for (let dx = -(c - 1); dx <= c - 1; dx++) {
                    const h = terrainHeight[(c + dy) * size + c + dx];
                    if (terrainHeight[(c + dy) * size + c - dx] !== h || terrainHeight[(c - dy) * size + c + dx] !== h) {
                        throw new Error(`asymmetric at ${c + dx},${c + dy} (seed ${seed})`);
                    }
                }
            }

            // Same seed, same field
            if (seed === SEEDS[0]) {
                const again = build(size, playerCount, seed);
                expect(hash([again.terrainHeight, again.rampAxes])).toBe(hash([terrainHeight, rampAxes]));
            }
        }
    });

    test("raises plateaus, up to the tier's top on the largest maps", () => {
        expect(stats.raised).toBeGreaterThan(0);
        if (size >= 512) expect(stats.top).toBeGreaterThanOrEqual(4);
    });
});

describe("height field helpers", () => {
    test("quantizeHeight caps at the map size's top level", () => {
        expect(quantizeHeight(0.05)).toBe(0);
        expect(quantizeHeight(0.9, { maxHeight: 1 })).toBe(1);
        expect(quantizeHeight(0.9, { maxHeight: 6 })).toBe(6);
        expect(quantizeHeight(0.3, { maxHeight: 6 })).toBe(2);
    });

    test("limitHeightSteps leaves only single steps", () => {
        const w = 9;
        const h = new Int8Array(w * w);
        h[4 * w + 4] = 5;
        limitHeightSteps(h, w, w);
        expect(h[4 * w + 4]).toBe(1);
    });

    test("openHeightLevels removes a 1-tile ridge but keeps a 3-wide plateau", () => {
        const w = 12;
        const h = new Int8Array(w * w);
        for (let y = 1; y < 11; y++) h[y * w + 2] = 1; // the old rock-pipe shape
        for (let y = 2; y < 9; y++) for (let x = 6; x < 9; x++) h[y * w + x] = 1;
        openHeightLevels(h, w, w);
        for (let y = 1; y < 11; y++) expect(h[y * w + 2]).toBe(0);
        expect(h[5 * w + 7]).toBe(1);
    });

    test("a plateau gets one straight 4-tile ramp and becomes reachable", () => {
        const w = 24;
        const heights = new Int8Array(w * w);
        for (let y = 8; y < 18; y++) for (let x = 8; x < 18; x++) heights[y * w + x] = 1;
        const ramp = new Uint8Array(w * w);
        const args = { width: w, height: w, heights, ramp, passable: () => true, anchors: [{ x: 1, y: 1 }] };
        expect(findUnreachableHeightPockets(args).count).toBeGreaterThan(0);
        const result = ensurePlateauAccess(args);
        expect(result.ramps).toBe(1);
        expect(findUnreachableHeightPockets(args).count).toBe(0);
        const rampTiles = [...ramp].filter(Boolean);
        expect(rampTiles).toHaveLength(2 * PLATEAU_RAMP_WIDTH);
        expect(rampTiles.every((a) => a === rampTiles[0] && (a === RAMP_AXIS_NS || a === RAMP_AXIS_EW))).toBe(true);
    });

    test("a plateau too small for a ramp is flattened instead", () => {
        const w = 16;
        const heights = new Int8Array(w * w);
        for (let y = 6; y < 9; y++) for (let x = 6; x < 9; x++) heights[y * w + x] = 1;
        const ramp = new Uint8Array(w * w);
        const args = { width: w, height: w, heights, ramp, passable: () => true, anchors: [{ x: 1, y: 1 }] };
        expect(ensurePlateauAccess(args).flattened).toBe(1);
        expect([...heights].every((h) => h === 0)).toBe(true);
    });

    test("the validator rejects a rock strip with flat ground on both sides", () => {
        const w = 10;
        const terrain = Array.from({ length: w }, () => Array(w).fill("sand-2"));
        for (let y = 2; y < 8; y++) terrain[y][5] = "rock-1";
        const validator = new MapValidator();
        const result = validator.validateHeights({ terrain, terrainHeight: new Int8Array(w * w), rampAxes: new Uint8Array(w * w), startingPositions: [{ x: 1, y: 1 }] });
        expect(result.valid).toBe(false);
        expect(result.flatCliffStrips).toBe(6);
    });

    test("the validator rejects a plateau nobody can drive onto", () => {
        const w = 20;
        const terrain = Array.from({ length: w }, () => Array(w).fill("sand-2"));
        const terrainHeight = new Int8Array(w * w);
        for (let y = 6; y < 14; y++) for (let x = 6; x < 14; x++) terrainHeight[y * w + x] = 1;
        const validator = new MapValidator();
        const result = validator.validateHeights({ terrain, terrainHeight, rampAxes: new Uint8Array(w * w), startingPositions: [{ x: 1, y: 1 }] });
        expect(result.valid).toBe(false);
        expect(result.unreachablePockets).toBeGreaterThan(0);
    });
});
