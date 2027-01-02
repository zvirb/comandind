/** @jest-environment node */
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { isBridge, isBuildable, isTileId, TILES } from "../../mapgen/TileIds.js";
import { tileToMaterialIndex } from "../../mapgen/AutoTiler.js";
import { mapDataToTileGrid } from "../terrainChunkMath.js";
import crypto from "node:crypto";
import {
    ROAD_CLIMATE_PALETTES,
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

    /** Dark lines across a road, in a profile of mean brightness, `step` dots apart. */
    const darkLines = (profile) => {
        const smooth = profile.map((_, i) => {
            const part = profile.slice(Math.max(0, i - 2), i + 3);
            return part.reduce((a, b) => a + b, 0) / part.length;
        });
        const median = [...smooth].sort((a, b) => a - b)[smooth.length >> 1];
        let count = 0;
        for (let i = 6; i < smooth.length - 6; i++) {
            const least = Math.min(...smooth.slice(i - 6, i + 7));
            if (smooth[i] === least && smooth[i] < median - 3) count++;
        }
        return count;
    };
    const across = (out, tileSize, from, to, at, along) => {
        const profile = [];
        for (let y = Math.floor(from * tileSize); y < Math.floor(to * tileSize); y++) {
            let sum = 0;
            for (let d = 0; d < tileSize * along; d++) sum += luminance(out.groundPixels, out.width, Math.floor(at * tileSize) + d, y);
            profile.push(sum / (tileSize * along));
        }
        return profile;
    };

    test("a 3-tile road has two lanes with one pair of soft wheel tracks each, at most half as dark as their colour (M104)", () => {
        const grid = makeGrid(40, 24);
        setRect(grid, 0, 10, 39, 12, TERRAIN.ROAD);
        const out = renderRoadChunk(grid, { x0: 8, y0: 8, width: 24, height: 8 }, { biome: "temperate", tileSize: 48 });
        expect(out.hasGround).toBe(true);
        expect(out.hasBridge).toBe(false);
        expect(darkLines(across(out, 48, 2.3, 4.7, 2, 20))).toBe(4);
        const narrow = makeGrid(40, 24);
        setRect(narrow, 0, 10, 39, 11, TERRAIN.ROAD);
        const one = renderRoadChunk(narrow, { x0: 8, y0: 8, width: 24, height: 8 }, { biome: "temperate", tileSize: 48 });
        expect(darkLines(across(one, 48, 2.3, 3.7, 2, 20))).toBe(2);
    });

    test("the edge of a road runs out softly and is no even dark band", () => {
        const grid = makeGrid(40, 24);
        setRect(grid, 0, 10, 39, 12, TERRAIN.ROAD);
        const out = renderRoadChunk(grid, { x0: 8, y0: 8, width: 24, height: 8 }, { biome: "temperate", tileSize: 48 });
        const edge = new Set();
        for (let x = 0; x < out.width; x += 24) {
            let y = 0;
            while (out.groundPixels[(y * out.width + x) * 4 + 3] < 128) y++;
            edge.add(y);
            expect(y / 48).toBeGreaterThan(1.4);
            expect(y / 48).toBeLessThan(2.6);
        }
        expect(edge.size).toBeGreaterThan(8);
    });

    test("an open end thins out within two tiles", () => {
        const grid = makeGrid(24, 16);
        setRect(grid, 0, 7, 9, 8, TERRAIN.ROAD);
        const out = renderRoadChunk(grid, { x0: 8, y0: 4, width: 8, height: 8 }, { biome: "desert", tileSize: 48 });
        const most = (x) => {
            let a = 0;
            for (let y = 2 * 48; y < 6 * 48; y++) a = Math.max(a, out.groundPixels[(y * out.width + Math.floor((x - 8) * 48)) * 4 + 3]);
            return a;
        };
        expect(most(8.2)).toBeGreaterThan(200);
        expect(most(12.1)).toBe(0);
        expect(most(10.3)).toBeGreaterThan(0);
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
            ["3,0", { g: "581c3183144cd0b6", b: "none" }],
            ["0,1", { g: "11f099270c9ef437", b: "c64e4635737c6fa1" }],
            ["1,1", { g: "5e3008dd963b224f", b: "none" }],
            ["2,1", { g: "c25a343182975f90", b: "none" }],
            ["3,1", { g: "41ce64ffb6274ffd", b: "none" }],
            ["0,2", { g: "8a9234207326cd89", b: "a105e89d11709a38" }],
            ["1,2", { g: "ddb491d25159a327", b: "none" }],
            ["2,2", { g: "9dbedec508930262", b: "none" }],
            ["3,2", { g: "132e213a39d5061a", b: "none" }]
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
