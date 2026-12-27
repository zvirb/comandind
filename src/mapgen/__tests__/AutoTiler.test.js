/**
 * Unit tests for M03: DS15 autotiling and terrain transitions.
 * Covers corner masks, adjacent-order buffering, shores, cliffs/ramps,
 * biome edges, O(1) tile resolution, and backward compatibility with AutoTiler.
 */

import { TERRAIN, TILE_FLAGS } from '../../map/TileMap.js';
import { isTileId, TILES } from '../TileIds.js';
import AutoTiler, {
    CLIFF_FRAME_INDEX,
    DS15_MATERIAL_ORDER,
    areCliffTilesCompatible,
    areWangMasksCompatible,
    buildWfcRulesFromCliffSockets,
    buildWfcRulesFromWangSockets,
    buildTransitionShowcaseMap,
    computeCornerMask,
    buildCornerGrid,
    enforceAdjacentOrder,
    resolveAutotileGrid,
    resolveAutotileTileAt
} from '../AutoTiler.js';
import WaveFunctionCollapse from '../WaveFunctionCollapse.js';

describe('M03 DS15 autotiling and terrain transitions', () => {
    test('computeCornerMask matches DS15 §2 (TL=1, TR=2, BR=4, BL=8)', () => {
        expect(computeCornerMask(0, 0, 0, 0)).toBe(0);
        expect(computeCornerMask(1, 0, 0, 0)).toBe(1);
        expect(computeCornerMask(0, 1, 0, 0)).toBe(2);
        expect(computeCornerMask(0, 0, 1, 0)).toBe(4);
        expect(computeCornerMask(0, 0, 0, 1)).toBe(8);
        expect(computeCornerMask(1, 1, 1, 1)).toBe(15);
        expect(computeCornerMask(1, 0, 1, 0)).toBe(5);
    });

    test('enforceAdjacentOrder inserts shore and earth buffers so hi - lo <= 1 everywhere', () => {
        const w = 6;
        const h = 6;
        const cw = w + 1;
        // Raw corners jumping straight from water (0) to road (4)
        const raw = new Uint8Array(cw * (h + 1)).fill(4);
        raw[3 * cw + 3] = 0;

        enforceAdjacentOrder(raw, w, h);

        for (let ty = 0; ty < h; ty++) {
            for (let tx = 0; tx < w; tx++) {
                const i0 = ty * cw + tx;
                const vals = [raw[i0], raw[i0 + 1], raw[i0 + cw + 1], raw[i0 + cw]];
                expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1);
            }
        }
        // Water corner remains water (0)
        expect(raw[3 * cw + 3]).toBe(0);
        expect(DS15_MATERIAL_ORDER).toEqual(['water', 'shore', 'ground', 'earth', 'road']);
    });

    test('water pond surrounded by ground resolves water -> shore -> ground transitions cleanly', () => {
        const map = Array.from({ length: 8 }, (_, y) =>
            Array.from({ length: 8 }, (_, x) => (x >= 3 && x <= 4 && y >= 3 && y <= 4 ? TILES.WATER : TILES.SAND))
        );
        const res = resolveAutotileGrid(map);
        expect(res.coverage.transitions['water-shore'].length).toBeGreaterThan(0);
        expect(res.coverage.transitions['shore-ground'].length).toBeGreaterThan(0);
        expect(res.tiles[0].animation).toBe('ground');
        expect(res.tiles[3 * 8 + 3].animation).toBe('water');
    });

    test('roads stay whole across grass and beach, and never cover water', () => {
        const width = 16;
        const height = 11;
        const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
        for (let y = 0; y < height; y++) for (let x = 6; x < 11; x++) tiles[y * width + x] = TERRAIN.SHORE;
        for (let x = 0; x < width; x++) tiles[5 * width + x] = TERRAIN.ROAD; // one tile wide
        tiles[7 * width + 2] = TERRAIN.WATER; // two tiles below the road

        const grid = { width, height, tiles, biome: 'temperate' };
        const cornerGrid = buildCornerGrid(grid);
        const full = resolveAutotileGrid(grid);
        for (let i = 0; i < tiles.length; i++) {
            const x = i % width;
            const y = (i - x) / width;
            expect(resolveAutotileTileAt({ ...grid, cornerGrid }, x, y)).toEqual(full.tiles[i]);
            if (tiles[i] === TERRAIN.WATER) expect(full.tiles[i].animation).toBe('water');
            if (tiles[i] === TERRAIN.ROAD && x > 6) expect(full.tiles[i].animation).toBe('road');
        }
    });

    test('rock inside a filled cliff block shows plateau ground, its rim shows faces', () => {
        const map = Array.from({ length: 7 }, (_, y) =>
            Array.from({ length: 7 }, (_, x) => (x > 0 && x < 6 && y > 0 && y < 6 ? TILES.ROCK : TILES.SAND))
        );
        const res = resolveAutotileGrid(map);
        expect(res.tiles[3 * 7 + 3].animation).toBe('ground');
        expect(res.tiles[1 * 7 + 3].animation).toBe('cliff');
        expect(res.tiles[5 * 7 + 5].animation).toBe('cliff');
    });

    test('closed cliff plateau with 4 ramps selects all 8 orientations and all 4 ramp pieces', () => {
        const width = 10;
        const height = 10;
        const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
        const flags = new Uint8Array(width * height);
        const plateaus = new Uint8Array(width * height);
        const rampDirections = new Map();

        for (let y = 2; y <= 7; y++) {
            for (let x = 2; x <= 7; x++) {
                const idx = y * width + x;
                if (x === 2 || x === 7 || y === 2 || y === 7) tiles[idx] = TERRAIN.CLIFF;
                else plateaus[idx] = 1;
            }
        }
        for (const [rx, ry, dir] of [[4, 2, 'north'], [4, 7, 'south'], [2, 4, 'west'], [7, 4, 'east']]) {
            const idx = ry * width + rx;
            tiles[idx] = TERRAIN.GROUND;
            flags[idx] |= TILE_FLAGS.RAMP;
            rampDirections.set(idx, dir);
        }

        const res = resolveAutotileGrid({ width, height, tiles, flags, plateaus, rampDirections });
        expect(res.coverage.cliffs).toHaveLength(Object.keys(CLIFF_FRAME_INDEX).length);
        for (const name of Object.keys(CLIFF_FRAME_INDEX)) {
            expect(res.coverage.cliffs).toContain(name);
        }
        expect(res.counts.ramps).toBe(4);
    });

    test('biome edges produce exact corner masks and null away from boundaries', () => {
        const width = 6;
        const height = 4;
        const cw = width + 1;
        const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
        const biomeCornerGrid = new Uint8Array(cw * (height + 1)).fill(0);
        for (let cy = 0; cy <= height; cy++) {
            biomeCornerGrid[cy * cw + 5] = 1;
            biomeCornerGrid[cy * cw + 6] = 1;
        }
        biomeCornerGrid[0 * cw + 5] = 2;
        biomeCornerGrid[0 * cw + 6] = 2;

        const res = resolveAutotileGrid({ width, height, tiles, biomeCornerGrid });
        expect(res.tiles[0].biomeEdge).toBeNull();
        expect(res.tiles[2 * width + 4].biomeEdge).toEqual({
            baseBiome: 'temperate',
            overlayBiome: 'desert',
            mask: computeCornerMask(0, 1, 1, 0)
        });
        expect(res.coverage.biomeEdges).toContain('temperate-desert');
        expect(res.coverage.biomeEdges).toContain('desert-winter');
    });

    test('buildTransitionShowcaseMap covers all 4 pairs, 12/12 cliffs, biome edges, and masks 1..14', () => {
        const showcase = buildTransitionShowcaseMap();
        const res = resolveAutotileGrid(showcase);

        expect(res.coverage.transitions['water-shore'].length).toBeGreaterThan(0);
        expect(res.coverage.transitions['shore-ground'].length).toBeGreaterThan(0);
        expect(res.coverage.transitions['ground-earth'].length).toBeGreaterThan(0);
        expect(res.coverage.transitions['earth-road'].length).toBeGreaterThan(0);
        expect(res.coverage.cliffs).toHaveLength(12);
        expect(res.coverage.biomeEdges).toContain('temperate-desert');
        expect(res.coverage.biomeEdges).toContain('temperate-winter');

        const seenMasks = new Set();
        for (const t of res.tiles) {
            if (t.kind === 'transition') seenMasks.add(t.mask);
        }
        for (let m = 1; m <= 14; m++) {
            expect(seenMasks.has(m)).toBe(true);
        }
    });

    test('resolveAutotileTileAt matches resolveAutotileGrid and stays O(1) on 1024x1024', () => {
        const showcase = buildTransitionShowcaseMap();
        const full = resolveAutotileGrid(showcase);
        for (let y = 0; y < showcase.height; y++) {
            for (let x = 0; x < showcase.width; x++) {
                expect(resolveAutotileTileAt(showcase, x, y)).toEqual(full.tiles[y * showcase.width + x]);
            }
        }

        const huge = {
            width: 1024,
            height: 1024,
            biome: 'temperate',
            tiles: new Uint8Array(1024 * 1024).fill(TERRAIN.GROUND)
        };
        huge.tiles[500 * 1024 + 500] = TERRAIN.WATER;
        const t0 = performance.now();
        let sample = null;
        for (let i = 0; i < 1000; i++) {
            sample = resolveAutotileTileAt(huge, 500 + (i % 4), 500);
        }
        expect(sample).toBeTruthy();
        expect(performance.now() - t0).toBeLessThan(100);
    });

    test('AutoTiler.autoTile keeps base tiles valid and attaches autotile output', () => {
        const terrain = Array.from({ length: 8 }, (_, y) =>
            Array.from({ length: 10 }, (_, x) => (x < 2 ? TILES.WATER : y % 2 ? TILES.SAND : TILES.DIRT))
        );
        const result = new AutoTiler(null, 42).autoTile(terrain);
        for (const row of result.base) {
            for (const tile of row) expect(isTileId(tile)).toBe(true);
        }
        expect(result.autotile).toBeDefined();
        expect(result.autotile.width).toBe(10);
        expect(result.autotile.height).toBe(8);
        expect(result.autotile.counts.transitions).toBeGreaterThan(0);
    });

    test("concave L-shaped cliff plateau emits c127 at inner notch while true 8-neighbor interior stays ground", () => {
        const width = 6;
        const height = 6;
        const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
        // L-shaped solid block: 4x4 square minus bottom-left 1x1 cutout at (1, 3) -> wait: put cutout at (1, 3)
        // Center notch tile is (2, 2): n(2,1), e(3,2), s(2,3), w(1,2), nw(1,1), ne(3,1), se(3,3) solid, sw(1,3) open!
        // True enclosed tile is (3, 2) surrounded on all 8 neighbors inside (2..4, 1..3)
        const solidCoords = [
            [1, 1], [2, 1], [3, 1], [4, 1],
            [1, 2], [2, 2], [3, 2], [4, 2],
            [2, 3], [3, 3], [4, 3]
        ];
        for (const [x, y] of solidCoords) tiles[y * width + x] = TERRAIN.CLIFF;
        const grid = { width, height, tiles, biome: "temperate" };
        const full = resolveAutotileGrid(grid);

        expect(full.tiles[2 * width + 2].kind).toBe("cliff");
        expect(full.tiles[2 * width + 2].cliffAnim).toBe("c127");
        expect(full.tiles[2 * width + 2].cliffCode).toBe(127);
        expect(resolveAutotileTileAt(grid, 2, 2)).toEqual(full.tiles[2 * width + 2]);

        // (3, 2) has all 8 neighbors solid -> enclosed interior plateau ground
        expect(full.tiles[2 * width + 3].kind).toBe("plain");
        expect(full.tiles[2 * width + 3].animation).toBe("ground");
    });

    test("WaveFunctionCollapse collapses Wang and cliff socket rule tables cleanly", () => {
        const wangWfc = new WaveFunctionCollapse(5, 5, buildWfcRulesFromWangSockets());
        const wangGrid = wangWfc.generate();
        expect(wangWfc.isFullyCollapsed()).toBe(true);
        for (let y = 0; y < 5; y++) {
            for (let x = 0; x < 5; x++) {
                if (x + 1 < 5) expect(areWangMasksCompatible(wangGrid[y][x], "east", wangGrid[y][x + 1])).toBe(true);
                if (y + 1 < 5) expect(areWangMasksCompatible(wangGrid[y][x], "south", wangGrid[y + 1][x])).toBe(true);
            }
        }

        const cliffRules = buildWfcRulesFromCliffSockets({ includeRamps: false, includePlateau: true, includeGround: true });
        const cliffWfc = new WaveFunctionCollapse(4, 4, cliffRules);
        const cliffGrid = cliffWfc.generate();
        expect(cliffWfc.isFullyCollapsed()).toBe(true);
        for (let y = 0; y < 4; y++) {
            for (let x = 0; x < 4; x++) {
                if (x + 1 < 4) expect(areCliffTilesCompatible(cliffGrid[y][x], "east", cliffGrid[y][x + 1])).toBe(true);
                if (y + 1 < 4) expect(areCliffTilesCompatible(cliffGrid[y][x], "south", cliffGrid[y + 1][x])).toBe(true);
            }
        }
    });
});
