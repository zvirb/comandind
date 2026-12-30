/**
 * @jest-environment node
 *
 * Unit, determinism, seam, and budget tests for M60 soft borders between
 * kinds of ground, slow 10-20 tile interior variation, shared border lightness
 * convergence, GroundState (M19/M20), and PL25 warming transitions.
 */

import { BIOMES, GroundState, TERRAIN, TERRAIN_COST, TileMap } from "../../map/index.js";
import { buildCornerGrid, resolveAutotileTileAt } from "../../mapgen/AutoTiler.js";
import {
    buildSoftLandCornerGrid,
    collectSoftBorderStamps,
    groundMacroFieldAt,
    groundTileTintAt,
    sampleBorderNeighbor,
    sampleSoftBorder
} from "../../map/groundBorder.js";
import { detailsOn, patchPixels } from "../terrainVariety.js";
import { getVisibleChunkBounds } from "../terrainChunkMath.js";
import { GROUND_BORDER_PALETTES, GROUND_BORDER_SUB, prepareGroundBorderStaticChunk, renderGroundBorderChunk } from "../groundBorderSurface.js";

function makeStraightBorderMap(seed = 77) {
    const width = 24;
    const height = 24;
    const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
    for (let y = 0; y < height; y++) {
        for (let x = 12; x < width; x++) tiles[y * width + x] = TERRAIN.EARTH;
    }
    // Add a vertical cliff ridge along x=3 (y=4..18), water pond (x=18..22, y=18..22), and road row y=2
    for (let y = 4; y <= 18; y++) tiles[y * width + 3] = TERRAIN.CLIFF;
    for (let y = 18; y <= 22; y++) {
        for (let x = 18; x <= 22; x++) tiles[y * width + x] = TERRAIN.WATER;
    }
    for (let x = 0; x < width; x++) tiles[2 * width + x] = TERRAIN.ROAD;
    return {
        width,
        height,
        seed,
        biome: "temperate",
        tiles,
        stripMines: [{
            pitTiles: [
                { x: 16, y: 8, depth: 1 }, { x: 17, y: 8, depth: 1 },
                { x: 16, y: 9, depth: 1 }, { x: 17, y: 9, depth: 1 }
            ],
            rampTiles: []
        }]
    };
}

/** Rasterize soft-border stamps + land tile tints into an RGBA buffer for chunk-seam checks. */
function rasterizeChunkComposite(grid, chunkTiles, ground = null) {
    const tilePx = 8;
    const wPx = grid.width * tilePx;
    const hPx = grid.height * tilePx;
    const buf = new Float32Array(wPx * hPx * 4);
    const cornerGrid = buildSoftLandCornerGrid(grid);
    const ag = { ...grid, cornerGrid };
    const cols = Math.ceil(grid.width / chunkTiles);
    const rows = Math.ceil(grid.height / chunkTiles);

    for (let cy = 0; cy < rows; cy++) {
        for (let cx = 0; cx < cols; cx++) {
            const rect = {
                x0: cx * chunkTiles,
                y0: cy * chunkTiles,
                width: Math.min(chunkTiles, grid.width - cx * chunkTiles),
                height: Math.min(chunkTiles, grid.height - cy * chunkTiles)
            };
            const stamps = collectSoftBorderStamps(grid, rect, { biome: grid.biome || "temperate", ground, margin: 2 });
            // Paint land base tint per tile in this chunk
            for (let ty = rect.y0; ty < rect.y0 + rect.height; ty++) {
                for (let tx = rect.x0; tx < rect.x0 + rect.width; tx++) {
                    const tile = resolveAutotileTileAt(ag, tx, ty);
                    const { neighborKind, neighborWeight } = sampleBorderNeighbor(grid.tiles, grid.width, grid.height, tx, ty, "ground");
                    const tint = groundTileTintAt(grid.biome || "temperate", tx, ty, "ground", neighborKind, neighborWeight, grid.seed).tint;
                    const r = (tint >> 16) & 255;
                    const g = (tint >> 8) & 255;
                    const b = tint & 255;
                    for (let py = 0; py < tilePx; py++) {
                        for (let px = 0; px < tilePx; px++) {
                            const i = ((ty * tilePx + py) * wPx + (tx * tilePx + px)) * 4;
                            buf[i] = r + tile.mask;
                            buf[i + 1] = g;
                            buf[i + 2] = b;
                            buf[i + 3] = 255;
                        }
                    }
                }
            }
            // Stamp soft border discs clipped strictly to chunk rect bounds
            const xMin = rect.x0 * tilePx;
            const yMin = rect.y0 * tilePx;
            const xMax = (rect.x0 + rect.width) * tilePx;
            const yMax = (rect.y0 + rect.height) * tilePx;
            for (const st of stamps) {
                const scx = st.x * tilePx;
                const scy = st.y * tilePx;
                const rad = (tilePx * 0.65) * st.scale;
                const rSq = rad * rad;
                const bx0 = Math.max(xMin, Math.floor(scx - rad));
                const by0 = Math.max(yMin, Math.floor(scy - rad));
                const bx1 = Math.min(xMax - 1, Math.ceil(scx + rad));
                const by1 = Math.min(yMax - 1, Math.ceil(scy + rad));
                const sr = (st.tint >> 16) & 255;
                const sg = (st.tint >> 8) & 255;
                const sb = st.tint & 255;
                for (let py = by0; py <= by1; py++) {
                    for (let px = bx0; px <= bx1; px++) {
                        const dx = px + 0.5 - scx;
                        const dy = py + 0.5 - scy;
                        const d2 = dx * dx + dy * dy;
                        if (d2 >= rSq) continue;
                        const falloff = 1 - d2 / rSq;
                        const a = st.alpha * falloff;
                        const i = (py * wPx + px) * 4;
                        buf[i] = buf[i] * (1 - a) + sr * a;
                        buf[i + 1] = buf[i + 1] * (1 - a) + sg * a;
                        buf[i + 2] = buf[i + 2] * (1 - a) + sb * a;
                    }
                }
            }
        }
    }
    return buf;
}

describe("M60 soft borders between kinds of ground", () => {
    test("same seed produces identical borders, macro tone, patches, and details; different seed varies", () => {
        const gA1 = makeStraightBorderMap(77);
        const gA2 = makeStraightBorderMap(77);
        const gB = makeStraightBorderMap(78);
        const rect = { x0: 0, y0: 0, width: 24, height: 24 };

        const cA1 = buildSoftLandCornerGrid(gA1);
        const cA2 = buildSoftLandCornerGrid(gA2);
        const cB = buildSoftLandCornerGrid(gB);
        expect(Array.from(cA1)).toEqual(Array.from(cA2));
        expect(Array.from(cA1)).not.toEqual(Array.from(cB));

        const sA1 = collectSoftBorderStamps(gA1, rect, { biome: "temperate", margin: 0 });
        const sA2 = collectSoftBorderStamps(gA2, rect, { biome: "temperate", margin: 0 });
        const sB = collectSoftBorderStamps(gB, rect, { biome: "temperate", margin: 0 });
        expect(sA1).toEqual(sA2);
        expect(sA1).not.toEqual(sB);

        expect(groundMacroFieldAt(10, 12, 77)).toEqual(groundMacroFieldAt(10, 12, 77));
        expect(groundMacroFieldAt(10, 12, 77)).not.toEqual(groundMacroFieldAt(10, 12, 78));

        expect(Buffer.from(patchPixels("temperate", 64, 0.19, 77)).equals(Buffer.from(patchPixels("temperate", 64, 0.19, 77)))).toBe(true);
        expect(Buffer.from(patchPixels("temperate", 64, 0.19, 77)).equals(Buffer.from(patchPixels("temperate", 64, 0.19, 78)))).toBe(false);

        const terrainAt = (x, y) => (x < 0 || y < 0 || x >= 24 || y >= 24 ? TERRAIN.CLIFF : gA1.tiles[y * 24 + x]);
        const dA1 = [];
        const dA2 = [];
        const dB = [];
        for (let y = 5; y <= 17; y++) {
            dA1.push(detailsOn(12, y, "temperate", terrainAt, { seed: 77 }));
            dA2.push(detailsOn(12, y, "temperate", terrainAt, { seed: 77 }));
            dB.push(detailsOn(12, y, "temperate", terrainAt, { seed: 78 }));
        }
        expect(dA1).toEqual(dA2);
        expect(dA1).not.toEqual(dB);
    });

    test("1-2 tile uneven border breaks straight lines and scatters bare spots, grass tufts, and stones while keeping water/roads clean", () => {
        const grid = makeStraightBorderMap(42);
        const cornerGrid = buildSoftLandCornerGrid(grid);
        const ag = { ...grid, cornerGrid };

        // Check border column x=11/12 masks along y=4..17 never stay identical for > 4 tiles (mean <= 2.5)
        const runs = [];
        let prev = null;
        let run = 0;
        for (let y = 4; y <= 17; y++) {
            const sig = `${resolveAutotileTileAt(ag, 11, y).mask}:${resolveAutotileTileAt(ag, 12, y).mask}`;
            if (sig === prev) {
                run++;
            } else {
                if (run > 0) runs.push(run);
                prev = sig;
                run = 1;
            }
        }
        if (run > 0) runs.push(run);
        const maxRun = Math.max(...runs);
        const meanRun = runs.reduce((a, b) => a + b, 0) / runs.length;
        expect(maxRun).toBeLessThanOrEqual(4);
        expect(meanRun).toBeLessThanOrEqual(2.5);

        // Protected water/road corners must remain untouched
        const baseCorners = buildCornerGrid(grid);
        const cw = grid.width + 1;
        for (let cy = 0; cy <= grid.height; cy++) {
            for (let cx = 0; cx <= grid.width; cx++) {
                const bv = baseCorners[cy * cw + cx];
                if (bv === 0 || bv === 4) {
                    expect(cornerGrid[cy * cw + cx]).toBe(bv);
                }
            }
        }

        // Border stamps: bare spots in grass, grassy spots in dirt, stony scree along cliff & pit rim
        const stamps = collectSoftBorderStamps(grid, { x0: 0, y0: 0, width: 24, height: 24 }, { biome: "temperate", margin: 0 });
        expect(stamps.some((s) => s.kind === "bare" && s.x >= 9 && s.x < 12 && s.y >= 4 && s.y <= 17)).toBe(true);
        expect(stamps.some((s) => s.kind === "grass" && s.x >= 12 && s.x < 15 && s.y >= 4 && s.y <= 17)).toBe(true);
        expect(stamps.some((s) => s.kind === "rock" && s.x >= 1 && s.x <= 6 && s.y >= 4 && s.y <= 18)).toBe(true);
        expect(stamps.some((s) => s.kind === "rock" && s.x >= 14 && s.x <= 20 && s.y >= 6 && s.y <= 12)).toBe(true);
        // Never stamp onto water or roads
        expect(stamps.some((s) => {
            const tx = Math.floor(s.x);
            const ty = Math.floor(s.y);
            const t = grid.tiles[ty * 24 + tx];
            return t === TERRAIN.WATER || t === TERRAIN.ROAD || t === TERRAIN.CLIFF;
        })).toBe(false);

        // detailsOn spawns grass tufts reaching into dirt and stones/pebbles along rock
        const terrainAt = (x, y) => (x < 0 || y < 0 || x >= 24 || y >= 24 ? TERRAIN.CLIFF : grid.tiles[y * 24 + x]);
        const dirtTufts = [];
        const rockStones = [];
        for (let y = 4; y <= 17; y++) {
            for (let x = 12; x <= 13; x++) {
                for (const d of detailsOn(x, y, "temperate", terrainAt, { seed: 42 })) {
                    if (d.animation === "tuft" || d.animation === "tallgrass") dirtTufts.push(d);
                }
            }
            for (const x of [2, 4]) {
                for (const d of detailsOn(x, y, "temperate", terrainAt, { seed: 42 })) {
                    if (d.animation === "stones" || d.animation === "pebbles") rockStones.push(d);
                }
            }
        }
        expect(dirtTufts.length).toBeGreaterThan(0);
        expect(rockStones.length).toBeGreaterThan(0);
    });

    test("10-20 tile slow variation, shared-border lightness convergence, and preserved M29 contrast", () => {
        // Adjacent tiles differ gently while points 10-16 tiles apart show meaningful tone/growth swing
        let stepSum = 0;
        let maxWave = -1;
        let minWave = 1;
        let maxGrowth = -1;
        let minGrowth = 1;
        for (let x = 0; x < 48; x++) {
            const a = groundMacroFieldAt(x, 10, 17);
            const b = groundMacroFieldAt(x + 1, 10, 17);
            stepSum += Math.abs(b.lightnessDelta - a.lightnessDelta);
            if (a.wave > maxWave) maxWave = a.wave;
            if (a.wave < minWave) minWave = a.wave;
            if (a.growth > maxGrowth) maxGrowth = a.growth;
            if (a.growth < minGrowth) minGrowth = a.growth;
        }
        expect(stepSum / 48).toBeLessThan(0.02);
        expect(maxWave - minWave).toBeGreaterThan(0.6);
        expect(maxGrowth - minGrowth).toBeGreaterThan(0.5);

        // Shared-border lightness moves ground & earth closer together while keeping interior contrast clear
        const baseLuma = {
            temperate: { ground: 0.384, earth: 0.373 },
            desert: { ground: 0.533, earth: 0.447 },
            winter: { ground: 0.651, earth: 0.561 },
            wetland: { ground: 0.330, earth: 0.300 }
        };
        for (const biome of BIOMES) {
            const gInt = groundTileTintAt(biome, 5, 5, "ground", null, 0, 1).lumaFactor * baseLuma[biome].ground;
            const eInt = groundTileTintAt(biome, 5, 5, "earth", null, 0, 1).lumaFactor * baseLuma[biome].earth;
            const gEdge = groundTileTintAt(biome, 5, 5, "ground", "earth", 1, 1).lumaFactor * baseLuma[biome].ground;
            const eEdge = groundTileTintAt(biome, 5, 5, "earth", "ground", 1, 1).lumaFactor * baseLuma[biome].earth;
            expect(Math.abs(gEdge - eEdge)).toBeLessThan(Math.abs(gInt - eInt));
            if (biome === "winter") {
                expect(gInt).toBeLessThan(0.68);
                expect(gEdge).toBeLessThan(0.68);
            }
        }

        // Good vs slow terrain movement costs stay completely untouched
        expect(TERRAIN_COST.wheeled[TERRAIN.GROUND]).toBeLessThan(TERRAIN_COST.wheeled[TERRAIN.EARTH]);
        expect(TERRAIN_COST.wheeled[TERRAIN.ROAD]).toBeLessThan(TERRAIN_COST.wheeled[TERRAIN.GROUND]);
    });

    test("GroundState (wet, burnt, worn) and PL25 warming use the same soft border kernel and respect road rules", () => {
        const tm = new TileMap({ width: 20, height: 20, biome: "temperate" });
        for (let x = 0; x < 20; x++) tm.setTerrain(x, 10, TERRAIN.ROAD);
        const gs = new GroundState(tm);
        // Mark a 4x4 square patch of wet, burnt, worn
        for (let y = 5; y <= 8; y++) {
            for (let x = 5; x <= 8; x++) {
                gs.setWet(x, y, 240);
                gs.setBurnt(x, y, 220);
                gs.setWorn(x, y, 200);
            }
        }
        // Adjacent road tile (y=10) accepts burnt/shelled only, not wet or worn
        gs.setWet(10, 9, 255);
        gs.setWorn(10, 9, 255);
        gs.setBurnt(10, 9, 255);

        const warming = new Uint8Array(20 * 20);
        for (let y = 12; y <= 16; y++) {
            for (let x = 12; x <= 16; x++) warming[y * 20 + x] = 4;
        }

        const grid = { width: 20, height: 20, seed: 19, biome: "temperate", tiles: tm.terrain, warming };
        const stamps = collectSoftBorderStamps(grid, { x0: 0, y0: 0, width: 20, height: 20 }, { biome: "temperate", ground: gs, margin: 0 });
        expect(stamps.some((s) => s.kind === "wet" && Math.floor(s.x) === 4 && Math.floor(s.y) >= 5 && Math.floor(s.y) <= 8)).toBe(true);
        expect(stamps.some((s) => s.kind === "burnt" && Math.floor(s.x) === 4 && Math.floor(s.y) >= 5 && Math.floor(s.y) <= 8)).toBe(true);
        expect(stamps.some((s) => s.kind === "worn" && Math.floor(s.x) === 4 && Math.floor(s.y) >= 5 && Math.floor(s.y) <= 8)).toBe(true);
        expect(stamps.some((s) => s.kind === "warming" && Math.floor(s.x) === 11 && Math.floor(s.y) >= 12 && Math.floor(s.y) <= 16)).toBe(true);
        expect(stamps.some((s) => (s.kind === "wet" || s.kind === "worn") && Math.floor(s.y) === 10)).toBe(false);

        // Verify direct sampleSoftBorder kernel output contract
        const sb = sampleSoftBorder((x, y) => (x >= 5 && x <= 8 && y >= 5 && y <= 8 ? 1 : 0), 4, 6, 19, 1);
        expect(sb.bleedIn).toBeGreaterThan(0);
        expect(sb.reachTiles).toBeGreaterThanOrEqual(0.55);
        expect(sb.reachTiles).toBeLessThanOrEqual(2.15);
    });

    test("zero visible seam across chunk borders (chunkTiles=16 vs chunkTiles=8)", () => {
        const tm = new TileMap({ width: 16, height: 16, biome: "temperate" });
        for (let y = 0; y < 16; y++) {
            for (let x = 8; x < 16; x++) tm.setTerrain(x, y, TERRAIN.EARTH);
        }
        tm.setTerrain(7, 7, TERRAIN.CLIFF);
        tm.setTerrain(8, 7, TERRAIN.CLIFF);
        const gs = new GroundState(tm);
        gs.setBurnt(7, 8, 255);
        gs.setWet(8, 8, 230);
        const warming = new Uint8Array(16 * 16);
        for (let y = 6; y <= 10; y++) warming[y * 16 + 7] = 3;
        const grid = { width: 16, height: 16, seed: 55, biome: "temperate", tiles: tm.terrain, warming };

        const oneChunk = rasterizeChunkComposite(grid, 16, gs);
        const fourChunks = rasterizeChunkComposite(grid, 8, gs);
        let maxDiff = 0;
        for (let i = 0; i < oneChunk.length; i++) {
            const d = Math.abs(oneChunk[i] - fourChunks[i]);
            if (d > maxDiff) maxDiff = d;
        }
        expect(maxDiff).toBe(0);
    });

    test("corner-grid memory footprint matches baseline (0% overhead) and 160x160 culling stays within budget", () => {
        const width = 160;
        const height = 160;
        const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
        for (let y = 20; y < 140; y++) {
            for (let x = 80; x < 140; x++) tiles[y * width + x] = TERRAIN.EARTH;
        }
        const grid = { width, height, seed: 3, biome: "temperate", tiles };

        const baseCorners = buildCornerGrid(grid);
        const softCorners = buildSoftLandCornerGrid(grid);
        expect(softCorners.byteLength).toBe(baseCorners.byteLength);

        const t0 = performance.now();
        for (let i = 0; i < 200; i++) {
            getVisibleChunkBounds({ x: (i * 19) % 4000, y: (i * 13) % 4000, width: 1280, height: 720 }, width, height, 48, 16, 0);
        }
        const elapsedMs = (performance.now() - t0) / 200;
        expect(elapsedMs).toBeLessThan(1.0);
    });
});

describe("M60 continuous world-space groundBorderSurface", () => {
    function makeSurfaceGrid(seed = 77, biome = "temperate") {
        const tm = new TileMap({ width: 16, height: 16, biome });
        for (let y = 0; y < 16; y++) {
            for (let x = 8; x < 16; x++) tm.setTerrain(x, y, TERRAIN.EARTH);
        }
        // Vertical cliff wall along x=3 and water pond in bottom-right
        for (let y = 4; y <= 12; y++) tm.setTerrain(3, y, TERRAIN.CLIFF);
        for (let y = 13; y <= 15; y++) {
            for (let x = 13; x <= 15; x++) tm.setTerrain(x, y, TERRAIN.WATER);
        }
        const gs = new GroundState(tm);
        gs.setWet(6, 7, 230);
        gs.setBurnt(8, 8, 220);
        gs.setWorn(10, 6, 200);
        const warming = new Uint8Array(16 * 16);
        for (let y = 2; y <= 5; y++) {
            for (let x = 10; x <= 13; x++) warming[y * 16 + x] = 4;
        }
        return {
            ground: gs,
            grid: { width: 16, height: 16, seed, biome, tiles: tm.terrain, warming, stripMines: [] }
        };
    }

    test("deterministic per seed and distinct across seeds", () => {
        const rect = { x0: 0, y0: 0, width: 16, height: 16 };
        const a1 = renderGroundBorderChunk(makeSurfaceGrid(77).grid, rect, { biome: "temperate" });
        const a2 = renderGroundBorderChunk(makeSurfaceGrid(77).grid, rect, { biome: "temperate" });
        const b = renderGroundBorderChunk(makeSurfaceGrid(78).grid, rect, { biome: "temperate" });
        expect(Buffer.from(a1.pixels).equals(Buffer.from(a2.pixels))).toBe(true);
        expect(Buffer.from(a1.pixels).equals(Buffer.from(b.pixels))).toBe(false);
        expect(a1.width).toBe(16 * GROUND_BORDER_SUB + 2);
        expect(a1.height).toBe(16 * GROUND_BORDER_SUB + 2);
    });

    test("exact 0-diff pixels across internal chunk boundaries (chunkTiles=16 vs 8)", () => {
        const { grid, ground } = makeSurfaceGrid(55, "temperate");
        const full = renderGroundBorderChunk(grid, { x0: 0, y0: 0, width: 16, height: 16 }, { biome: "temperate", ground });
        const sub = full.sub;
        let maxDiff = 0;

        for (let cy = 0; cy < 2; cy++) {
            for (let cx = 0; cx < 2; cx++) {
                const rect = { x0: cx * 8, y0: cy * 8, width: 8, height: 8 };
                const part = renderGroundBorderChunk(grid, rect, { biome: "temperate", ground });
                // Every sub-texel including the 1-sub-texel border pad must match the full-map buffer bit-for-bit
                for (let iy = 0; iy < part.height; iy++) {
                    const fy = cy * 8 * sub + iy;
                    for (let ix = 0; ix < part.width; ix++) {
                        const fx = cx * 8 * sub + ix;
                        const pi = (iy * part.width + ix) * 4;
                        const fi = (fy * full.width + fx) * 4;
                        for (let c = 0; c < 4; c++) {
                            const d = Math.abs(part.pixels[pi + c] - full.pixels[fi + c]);
                            if (d > maxDiff) maxDiff = d;
                        }
                    }
                }
            }
        }
        expect(maxDiff).toBe(0);
    });

    test("smooth interior gradients (no 48px tile steps), climate-matched rock skirt, and clean water", () => {
        for (const biome of BIOMES) {
            const { grid, ground } = makeSurfaceGrid(19, biome);
            const rendered = renderGroundBorderChunk(grid, { x0: 0, y0: 0, width: 16, height: 16 }, { biome, ground });
            const sub = rendered.sub;

            // Check no sharp tile-edge alpha/color jump across x=1 and x=2 in interior grass (y=2.5)
            const iy = Math.floor(2.5 * sub) + 1;
            let maxStep = 0;
            for (let ix = Math.floor(0.5 * sub) + 1; ix < Math.floor(2.2 * sub) + 1; ix++) {
                const i0 = (iy * rendered.width + ix) * 4;
                const i1 = (iy * rendered.width + ix + 1) * 4;
                for (let c = 0; c < 4; c++) {
                    maxStep = Math.max(maxStep, Math.abs(rendered.pixels[i1 + c] - rendered.pixels[i0 + c]));
                }
            }
            expect(maxStep).toBeLessThan(8);

            // Check rock skirt alpha near cliff (x=4, y=8) stays gently bounded by climate screeMaxAlpha
            const cliffAdjAlpha = rendered.pixels[((8 * sub + Math.floor(sub / 2) + 1) * rendered.width + (4 * sub + 2)) * 4 + 3] / 255;
            expect(cliffAdjAlpha).toBeLessThanOrEqual(GROUND_BORDER_PALETTES[biome].screeMaxAlpha + 0.14);

            // Water tiles stay completely transparent (alpha=0)
            const waterIdx = ((14 * sub + 4) * rendered.width + (14 * sub + 4)) * 4 + 3;
            expect(rendered.pixels[waterIdx]).toBe(0);
        }
    });

    test("GroundState (wet, burnt, worn) and PL25 warming visibly tint the continuous surface", () => {
        const { grid, ground } = makeSurfaceGrid(42, "temperate");
        const bare = renderGroundBorderChunk({ ...grid, warming: null }, { x0: 0, y0: 0, width: 16, height: 16 }, { biome: "temperate", ground: null });
        const full = renderGroundBorderChunk(grid, { x0: 0, y0: 0, width: 16, height: 16 }, { biome: "temperate", ground });
        const diffAtTile = (tx, ty) => {
            const ix = tx * full.sub + Math.floor(full.sub / 2) + 1;
            const iy = ty * full.sub + Math.floor(full.sub / 2) + 1;
            const i = (iy * full.width + ix) * 4;
            return Math.abs(full.pixels[i] - bare.pixels[i])
                + Math.abs(full.pixels[i + 1] - bare.pixels[i + 1])
                + Math.abs(full.pixels[i + 2] - bare.pixels[i + 2])
                + Math.abs(full.pixels[i + 3] - bare.pixels[i + 3]);
        };
        expect(diffAtTile(6, 7)).toBeGreaterThan(10); // wet
        expect(diffAtTile(8, 8)).toBeGreaterThan(10); // burnt
        expect(diffAtTile(10, 6)).toBeGreaterThan(5); // worn
        expect(diffAtTile(11, 3)).toBeGreaterThan(10); // PL25 warming
    });

    test("prepareGroundBorderStaticChunk matches uncached renderGroundBorderChunk byte-for-byte", () => {
        const { grid, ground } = makeSurfaceGrid(42, "temperate");
        const rect = { x0: 0, y0: 0, width: 16, height: 16 };
        const staticChunk = prepareGroundBorderStaticChunk(grid, rect, { biome: "temperate" });
        expect(staticChunk).not.toBeNull();

        // Static-only path (no ground marks, no warming)
        const bareGrid = { ...grid, warming: null };
        const bareUncached = renderGroundBorderChunk(bareGrid, rect, { biome: "temperate", ground: null });
        const bareCached = renderGroundBorderChunk(bareGrid, rect, { biome: "temperate", ground: null, staticChunk });
        expect(bareCached.isStaticOnly).toBe(true);
        expect(Buffer.from(bareCached.pixels).equals(Buffer.from(bareUncached.pixels))).toBe(true);

        // Dynamic path (wet, burnt, shelled, crystal, worn, warming)
        ground.setShelled(7, 5, 160);
        ground.setCrystal(9, 4, 190);
        const fullUncached = renderGroundBorderChunk(grid, rect, { biome: "temperate", ground });
        const fullCached = renderGroundBorderChunk(grid, rect, { biome: "temperate", ground, staticChunk });
        expect(fullCached.isStaticOnly).toBe(false);
        expect(Buffer.from(fullCached.pixels).equals(Buffer.from(fullUncached.pixels))).toBe(true);
    });
});
