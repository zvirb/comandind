/** @jest-environment node */
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { isBridge, isBuildable, isTileId, TILES } from "../../mapgen/TileIds.js";
import { tileToMaterialIndex } from "../../mapgen/AutoTiler.js";
import { mapDataToTileGrid } from "../terrainChunkMath.js";
import crypto from "node:crypto";
import {
    ROAD_CLIMATE_PALETTES,
    ROAD_MARGIN_TILES,
    findOpenRoadEnds,
    renderRoadChunk
} from "../roadSurface.js";

function makeGrid(width, height, fill = TERRAIN.GROUND) {
    return {
        width,
        height,
        tileSize: 48,
        tiles: new Uint8Array(width * height).fill(fill),
        stripMines: []
    };
}

function setRect(grid, x0, y0, x1, y1, value) {
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            if (x >= 0 && y >= 0 && x < grid.width && y < grid.height) {
                grid.tiles[y * grid.width + x] = value;
            }
        }
    }
}

function luminance(pixels, w, x, y) {
    const i = (y * w + x) * 4;
    return (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114);
}

describe("road palettes, wheel tracks, verges, ditches, runouts and bridges (M30)", () => {
    test("bridge tile id is valid, non-buildable, and maps to water under-layer", () => {
        expect(isTileId(TILES.BRIDGE)).toBe(true);
        expect(isBridge(TILES.BRIDGE)).toBe(true);
        expect(isBuildable(TILES.BRIDGE)).toBe(false);
        expect(tileToMaterialIndex(TILES.BRIDGE)).toBe(0);
        expect(tileToMaterialIndex(TERRAIN.BRIDGE)).toBe(0);
        expect(tileToMaterialIndex(TILES.ROAD)).toBe(4);
        expect(tileToMaterialIndex(TERRAIN.ROAD)).toBe(4);
    });

    test("every climate uses warm dusty grey-brown gravel/asphalt (never blue-grey)", () => {
        for (const biome of ["temperate", "desert", "winter"]) {
            const p = ROAD_CLIMATE_PALETTES[biome];
            expect(p.crown[0]).toBeGreaterThanOrEqual(p.crown[2]);
            expect(p.surface[0]).toBeGreaterThanOrEqual(p.surface[2]);
            expect(p.rut[0]).toBeGreaterThanOrEqual(p.rut[2]);
            expect(p.dirtTrack[0]).toBeGreaterThanOrEqual(p.dirtTrack[2]);
        }
    });

    test("3-tile straight road shows two pairs of darker wheel tracks, verge, and ditch", () => {
        const tileSize = 48;
        const grid = makeGrid(24, 24);
        // Horizontal 3-tile-wide straight road (y = 10..12)
        setRect(grid, 0, 10, 23, 12, TERRAIN.ROAD);

        const out = renderRoadChunk(grid, { x0: 4, y0: 8, width: 16, height: 8 }, { biome: "temperate", tileSize });
        expect(out).not.toBeNull();
        expect(out.hasGround).toBe(true);
        expect(out.hasBridge).toBe(false);

        const w = out.width;
        const sampleX = 8 * tileSize;
        // Collect mean luminance across a 5px strip along the roadbed (ignores single 2px pebbles)
        const roadStartY = 2 * tileSize;
        const roadEndY = 5 * tileSize;
        const profile = [];
        for (let y = roadStartY; y < roadEndY; y++) {
            let sum = 0;
            for (let dx = -2; dx <= 2; dx++) sum += luminance(out.groundPixels, w, sampleX + dx, y);
            profile.push(sum / 5);
        }
        const median = [...profile].sort((a, b) => a - b)[Math.floor(profile.length / 2)];
        // Count distinct dark rut troughs separated by >= 8px
        let troughs = 0;
        let inTrough = false;
        let lastTrough = -999;
        for (let y = 4; y < profile.length - 4; y++) {
            const dark = profile[y] < median - 8;
            if (dark && !inTrough && y - lastTrough >= 8) {
                troughs++;
                lastTrough = y;
            }
            inTrough = dark;
        }
        expect(troughs).toBe(4);

        // Verge and ditch pixels exist outside the roadbed (alpha > 0 in y=9.2..9.8 -> local y=58..88)
        let vergeAlpha = 0;
        for (let y = Math.floor(1.2 * tileSize); y < Math.floor(1.9 * tileSize); y++) {
            vergeAlpha = Math.max(vergeAlpha, out.groundPixels[(y * w + sampleX) * 4 + 3]);
        }
        expect(vergeAlpha).toBeGreaterThan(80);
    });

    test("open road ends taper into a 3-tile dirt track and fade out past 3.5 tiles", () => {
        const tileSize = 48;
        const grid = makeGrid(24, 16);
        // Horizontal 2-tile-wide road ending cleanly at x = 9
        setRect(grid, 0, 7, 9, 8, TERRAIN.ROAD);

        const ends = findOpenRoadEnds(grid.tiles, grid.width, grid.height, { x0: 0, y0: 0, width: 24, height: 16 }, ROAD_MARGIN_TILES);
        expect(ends).toHaveLength(1);
        expect(ends[0].ox).toBe(1);
        expect(ends[0].oy).toBe(0);

        const out = renderRoadChunk(grid, { x0: 8, y0: 4, width: 8, height: 8 }, { biome: "desert", tileSize });
        expect(out.hasGround).toBe(true);

        const maxAlphaAtX = (worldTileX) => {
            const lx = Math.floor((worldTileX - 8) * tileSize);
            let maxA = 0;
            for (let ly = Math.floor(2.5 * tileSize); ly < Math.floor(5.5 * tileSize); ly++) {
                maxA = Math.max(maxA, out.groundPixels[(ly * out.width + lx) * 4 + 3]);
            }
            return maxA;
        };

        expect(maxAlphaAtX(10.8)).toBeGreaterThan(40);
        expect(maxAlphaAtX(12.2)).toBeGreaterThan(15);
        expect(maxAlphaAtX(13.6)).toBe(0);
    });

    test("vertical road with 1-tile jog keeps 4 wheel tracks and emits zero sideways runouts", () => {
        const tileSize = 48;
        const grid = makeGrid(20, 28);
        setRect(grid, 8, 0, 10, 13, TERRAIN.ROAD);
        setRect(grid, 9, 13, 11, 27, TERRAIN.ROAD);

        const ends = findOpenRoadEnds(grid.tiles, grid.width, grid.height, { x0: 0, y0: 0, width: 20, height: 28 }, ROAD_MARGIN_TILES);
        const sideways = ends.filter((e) => e.ox !== 0);
        expect(sideways).toHaveLength(0);

        const out = renderRoadChunk(grid, { x0: 6, y0: 4, width: 8, height: 16 }, { biome: "temperate", tileSize });
        expect(out.hasGround).toBe(true);
        const w = out.width;
        const sampleY = 5 * tileSize;
        const profile = [];
        for (let x = 2 * tileSize; x < 5 * tileSize; x++) {
            let sum = 0;
            for (let dy = -2; dy <= 2; dy++) sum += luminance(out.groundPixels, w, x, sampleY + dy);
            profile.push(sum / 5);
        }
        const median = [...profile].sort((a, b) => a - b)[Math.floor(profile.length / 2)];
        let troughs = 0;
        let inTrough = false;
        let lastTrough = -999;
        for (let x = 4; x < profile.length - 4; x++) {
            const dark = profile[x] < median - 8;
            if (dark && !inTrough && x - lastTrough >= 8) {
                troughs++;
                lastTrough = x;
            }
            inTrough = dark;
        }
        expect(troughs).toBe(4);
    });

    test("oriented bridge renders deck, bank abutment, shadow, and lateral parapet rails over water", () => {
        const tileSize = 48;
        const grid = makeGrid(24, 16);
        setRect(grid, 9, 2, 13, 13, TERRAIN.WATER);
        setRect(grid, 2, 6, 8, 8, TERRAIN.ROAD);
        setRect(grid, 9, 6, 13, 8, TERRAIN.BRIDGE);
        setRect(grid, 14, 6, 20, 8, TERRAIN.ROAD);

        const out = renderRoadChunk(grid, { x0: 8, y0: 4, width: 8, height: 8 }, { biome: "temperate", tileSize });
        expect(out.hasBridge).toBe(true);

        // Bridge mid-tile (world x=11.5, y=7.5 -> local x=3.5*48, y=3.5*48) has opaque deck
        const midX = Math.floor(3.5 * tileSize);
        const midY = Math.floor(3.5 * tileSize);
        const midIdx = (midY * out.width + midX) * 4;
        expect(out.bridgePixels[midIdx + 3]).toBeGreaterThan(240);

        // Road-to-bridge bank boundary (world x=9.05, y=7.5) stays opaque (no water moat)
        const bankIdx = (midY * out.width + Math.floor(1.05 * tileSize)) * 4;
        expect(out.bridgePixels[bankIdx + 3]).toBeGreaterThanOrEqual(245);

        // Lateral parapet rail cap near north edge (world y=5.94 -> local y=1.94*tileSize) differs visibly from interior deck
        const railIdx = (Math.floor(1.94 * tileSize) * out.width + midX) * 4;
        expect(out.bridgePixels[railIdx + 3]).toBeGreaterThan(200);
        const railDiff = Math.abs(out.bridgePixels[railIdx] - out.bridgePixels[midIdx])
            + Math.abs(out.bridgePixels[railIdx + 1] - out.bridgePixels[midIdx + 1])
            + Math.abs(out.bridgePixels[railIdx + 2] - out.bridgePixels[midIdx + 2]);
        expect(railDiff).toBeGreaterThan(15);

        // Water immediately south of the south parapet (world y=9.15..9.45) has a translucent shadow
        let shadowAlpha = 0;
        const sx = Math.floor(3.5 * tileSize);
        for (let sy = Math.floor(5.15 * tileSize); sy < Math.floor(5.45 * tileSize); sy++) {
            shadowAlpha = Math.max(shadowAlpha, out.bridgePixels[(sy * out.width + sx) * 4 + 3]);
        }
        expect(shadowAlpha).toBeGreaterThan(20);
        expect(shadowAlpha).toBeLessThan(180);
    });

    test("chunk-boundary rendering matches a single monolithic chunk pixel-for-pixel", () => {
        const tileSize = 16;
        const grid = makeGrid(32, 32);
        // Straight + bend + T-fork + bridge + open end crossing chunk border (x=16, y=16)
        setRect(grid, 4, 14, 24, 16, TERRAIN.ROAD);
        setRect(grid, 14, 16, 16, 27, TERRAIN.ROAD);
        setRect(grid, 18, 10, 21, 20, TERRAIN.WATER);
        setRect(grid, 18, 14, 21, 16, TERRAIN.BRIDGE);

        const full = renderRoadChunk(grid, { x0: 0, y0: 0, width: 32, height: 32 }, { biome: "temperate", tileSize });
        let groundDiffs = 0;
        let bridgeDiffs = 0;
        for (const [cx, cy] of [[0, 0], [16, 0], [0, 16], [16, 16]]) {
            const part = renderRoadChunk(grid, { x0: cx, y0: cy, width: 16, height: 16 }, { biome: "temperate", tileSize });
            expect(part).not.toBeNull();
            for (let ly = 0; ly < 16 * tileSize; ly++) {
                for (let lx = 0; lx < 16 * tileSize; lx++) {
                    const pi = (ly * (16 * tileSize) + lx) * 4;
                    const fi = ((cy * tileSize + ly) * (32 * tileSize) + (cx * tileSize + lx)) * 4;
                    for (let c = 0; c < 4; c++) {
                        if (part.groundPixels[pi + c] !== full.groundPixels[fi + c]) groundDiffs++;
                        if (full.bridgePixels && part.bridgePixels && part.bridgePixels[pi + c] !== full.bridgePixels[fi + c]) {
                            bridgeDiffs++;
                        }
                    }
                }
            }
        }
        expect(groundDiffs).toBe(0);
        expect(bridgeDiffs).toBe(0);
    });

    test("large-coordinate bridges keep straight transverse joints with zero moire beside intersections", () => {
        const tileSize = 48;
        const grid = makeGrid(256, 256);

        // Horizontal 3-wide bridge at x=177..184, y=127..129 beside a 4-way intersection
        setRect(grid, 174, 120, 176, 135, TERRAIN.ROAD);
        setRect(grid, 168, 127, 190, 129, TERRAIN.ROAD);
        setRect(grid, 177, 123, 184, 133, TERRAIN.WATER);
        setRect(grid, 177, 127, 184, 129, TERRAIN.BRIDGE);

        const findDarkBands = (samples) => {
            const median = [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)];
            const threshold = median * 0.94;
            const centers = [];
            let inBand = false;
            let start = 0;
            for (let i = 0; i < samples.length; i++) {
                const dark = samples[i] < threshold;
                if (dark && !inBand) {
                    inBand = true;
                    start = i;
                } else if (!dark && inBand) {
                    inBand = false;
                    centers.push((start + i - 1) * 0.5);
                }
            }
            if (inBand) centers.push((start + samples.length - 1) * 0.5);
            return centers;
        };

        const outH = renderRoadChunk(grid, { x0: 176, y0: 126, width: 8, height: 5 }, { biome: "temperate", tileSize });
        expect(outH).not.toBeNull();
        expect(outH.hasBridge).toBe(true);
        const lyA = Math.floor(1.55 * tileSize);
        const lyB = Math.floor(2.45 * tileSize);
        const rowA = [];
        const rowB = [];
        for (let lx = 2 * tileSize; lx < 7 * tileSize; lx++) {
            rowA.push(luminance(outH.bridgePixels, outH.width, lx, lyA));
            rowB.push(luminance(outH.bridgePixels, outH.width, lx, lyB));
        }
        const jointsA = findDarkBands(rowA);
        const jointsB = findDarkBands(rowB);
        expect(jointsA.length).toBeGreaterThanOrEqual(8);
        expect(jointsB.length).toBe(jointsA.length);
        for (let i = 0; i < jointsA.length; i++) {
            expect(Math.abs(jointsA[i] - jointsB[i])).toBeLessThanOrEqual(1);
        }

        // 3x3 vertical bridge (x=180..182, y=106..108) over E-W water channel with N-S road
        const vGrid = makeGrid(256, 256);
        setRect(vGrid, 175, 106, 187, 108, TERRAIN.WATER);
        setRect(vGrid, 180, 100, 182, 114, TERRAIN.ROAD);
        setRect(vGrid, 180, 106, 182, 108, TERRAIN.BRIDGE);

        const outV = renderRoadChunk(vGrid, { x0: 179, y0: 105, width: 5, height: 5 }, { biome: "desert", tileSize });
        expect(outV).not.toBeNull();
        expect(outV.hasBridge).toBe(true);
        const lxA = Math.floor(1.55 * tileSize);
        const lxB = Math.floor(2.45 * tileSize);
        const colA = [];
        const colB = [];
        for (let ly = Math.floor(1.4 * tileSize); ly < Math.floor(3.6 * tileSize); ly++) {
            colA.push(luminance(outV.bridgePixels, outV.width, lxA, ly));
            colB.push(luminance(outV.bridgePixels, outV.width, lxB, ly));
        }
        const vJointsA = findDarkBands(colA);
        const vJointsB = findDarkBands(colB);
        expect(vJointsA.length).toBeGreaterThanOrEqual(4);
        expect(vJointsB.length).toBe(vJointsA.length);
        for (let i = 0; i < vJointsA.length; i++) {
            expect(Math.abs(vJointsA[i] - vJointsB[i])).toBeLessThanOrEqual(1);
        }
    });
});

describe("deterministic road network and unchanged movement costs (M30)", () => {
    test("same seed gives identical terrain in every climate with a bridge beside water", async () => {
        for (const climate of ["temperate", "desert", "winter"]) {
            const genA = createCompetitiveGenerator(2, { width: 64, height: 64, seed: 7, biome: climate, climate });
            const genB = createCompetitiveGenerator(2, { width: 64, height: 64, seed: 7, biome: climate, climate });
            const a = await genA.generateMap({ seed: 7, biome: climate, climate });
            const b = await genB.generateMap({ seed: 7, biome: climate, climate });
            expect(a.terrain).toEqual(b.terrain);

            let bridgesBesideWater = 0;
            for (let y = 1; y < a.terrain.length - 1; y++) {
                for (let x = 1; x < a.terrain[0].length - 1; x++) {
                    if (a.terrain[y][x] !== "bridge-1") continue;
                    const nearWater = [
                        a.terrain[y - 1][x], a.terrain[y + 1][x],
                        a.terrain[y][x - 1], a.terrain[y][x + 1]
                    ].some((t) => typeof t === "string" && t.startsWith("water-"));
                    if (nearWater) bridgesBesideWater++;
                }
            }
            expect(bridgesBesideWater).toBeGreaterThan(0);
        }
    });

    test("road and bridge movement costs remain unchanged in TileMap", () => {
        const map = new TileMap({ width: 8, height: 8 });
        map.setTerrain(2, 2, TERRAIN.ROAD);
        map.setTerrain(3, 2, TERRAIN.BRIDGE);
        map.setTerrain(4, 2, TERRAIN.GROUND);
        expect(map.getMovementCost(2, 2, "wheeled")).toBeLessThan(map.getMovementCost(4, 2, "wheeled"));
        expect(map.getMovementCost(3, 2, "wheeled")).toBe(1.0);
        expect(map.getMovementCost(2, 2, "infantry")).toBeLessThanOrEqual(map.getMovementCost(4, 2, "infantry"));
    });

    test("64x64 generated competitive map matches exact road/bridge pixel digests across chunks", async () => {
        const gen = createCompetitiveGenerator(2, { width: 64, height: 64, seed: 7, biome: "temperate", climate: "temperate" });
        const mapData = await gen.generateMap({ seed: 7, biome: "temperate", climate: "temperate" });
        const grid = mapDataToTileGrid(mapData, 48);

        const expected = new Map([
            ["0,1", { g: "13cd20e2b8a608fe", b: "33eb54ace229b496" }],
            ["1,1", { g: "41334fed1da385c4", b: "none" }],
            ["2,1", { g: "ece98bf94c01e852", b: "none" }],
            ["3,1", { g: "55625505364e504e", b: "none" }],
            ["0,2", { g: "9951a58785c11174", b: "c2dc294c406d97ba" }],
            ["1,2", { g: "166c52eaa0153a27", b: "none" }],
            ["2,2", { g: "efe4fcdf4fbcce47", b: "none" }],
            ["3,2", { g: "e9995116b82a9a1c", b: "none" }]
        ]);

        const digest = (buf) => crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);
        for (let cy = 0; cy < 4; cy++) {
            for (let cx = 0; cx < 4; cx++) {
                const out = renderRoadChunk(grid, { x0: cx * 16, y0: cy * 16, width: 16, height: 16 }, { biome: "temperate", tileSize: 48 });
                const key = `${cx},${cy}`;
                const exp = expected.get(key);
                if (!exp) {
                    expect(out).toBeNull();
                    continue;
                }
                expect(out).not.toBeNull();
                expect(out.hasGround ? digest(out.groundPixels) : "none").toBe(exp.g);
                expect(out.hasBridge ? digest(out.bridgePixels) : "none").toBe(exp.b);
            }
        }
    });
});
