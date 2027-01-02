/** @jest-environment node */
import { TERRAIN } from "../../map/TileMap.js";
import { computeDualCornerMaskAt } from "../../mapgen/tileSockets.js";
import { createStripMineSite, planStripMineRampSteps } from "../../map/stripMines.js";
import {
    STRIP_MINE_CLIMATE_PALETTES,
    renderStripMineChunk
} from "../stripMineSurface.js";

function makeRampSite(dir, stepCount, { x = 4, y = 4, outsideSteps = 2 } = {}) {
    const horiz = dir === "east" || dir === "west";
    const stepAsc = dir === "north" || dir === "west";
    const rampW = 4;
    const width = horiz ? Math.max(12, stepCount + 6) : 12;
    const height = horiz ? 12 : Math.max(12, stepCount + 6);
    const midX = x + Math.floor((width - rampW) / 2);
    const midY = y + Math.floor((height - rampW) / 2);

    const startStep = horiz
        ? (stepAsc ? x : x + stepCount - 1)
        : (stepAsc ? y : y + stepCount - 1);
    const delta = stepAsc ? 1 : -1;

    const rampTiles = [];
    const pitTiles = [];
    for (let s = 0; s < stepCount; s++) {
        const sc = startStep + s * delta;
        for (let l = 0; l < rampW; l++) {
            const tx = horiz ? sc : midX + l;
            const ty = horiz ? midY + l : sc;
            rampTiles.push({ x: tx, y: ty });
            // Put `outsideSteps` steps at depth 0 so regressions that check rawDepth === 0 fail
            if (s >= outsideSteps) {
                pitTiles.push({ x: tx, y: ty, depth: s >= stepCount - 1 ? 2 : 1 });
            }
        }
    }
    return {
        id: `test-${dir}-${stepCount}`,
        resourceType: "steel",
        x,
        y,
        width,
        height,
        centerX: x + Math.floor(width / 2),
        centerY: y + Math.floor(height / 2),
        rampDirection: dir,
        rampWidth: rampW,
        ramps: [{ direction: dir, width: rampW, tiles: rampTiles }],
        rampTiles,
        pitTiles,
        seamPockets: [],
        seamTiles: []
    };
}

function makeGrid(width, height, stripMines, { biome = "temperate", tileSize = 48, seed = 42 } = {}) {
    return {
        width,
        height,
        tileSize,
        biome,
        seed,
        tiles: new Uint8Array(width * height).fill(TERRAIN.GROUND),
        stripMines
    };
}

function avgLuminanceBox(out, x0, y0, x1, y1) {
    let sum = 0;
    let count = 0;
    for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
            const i = (y * out.width + x) * 4;
            if (out.pixels[i + 3] < 10) continue;
            sum += out.pixels[i] * 0.299 + out.pixels[i + 1] * 0.587 + out.pixels[i + 2] * 0.114;
            count++;
        }
    }
    return count > 0 ? sum / count : 0;
}

describe("strip mine ramp step stages, shoulders, floor variation, and lighting (M59)", () => {
    test("only outermost stepIdx === 0 gets mouth stage 0 for all 4 directions and 2..8 steps", () => {
        for (const dir of ["north", "south", "east", "west"]) {
            for (let steps = 2; steps <= 8; steps++) {
                // Force first 3 steps to have depth 0 (outside pitTiles) so old bug would emit multiple mouth rows
                const site = makeRampSite(dir, steps, { outsideSteps: Math.min(3, steps - 1) });
                const { rampByKey } = planStripMineRampSteps(site);
                expect(rampByKey.size).toBe(steps * 4);

                const stageByStep = Array.from({ length: steps }, () => new Set());
                for (const info of rampByKey.values()) {
                    stageByStep[info.stepIdx].add(info.stage);
                    expect(info.lane).toBeGreaterThanOrEqual(0);
                    expect(info.lane).toBeLessThanOrEqual(3);
                }

                // Step 0 strictly mouth (0); interior steps strictly grade (1); last step strictly toe (2)
                expect([...stageByStep[0]]).toEqual([0]);
                for (let s = 1; s < steps - 1; s++) {
                    expect([...stageByStep[s]]).toEqual([1]);
                }
                expect([...stageByStep[steps - 1]]).toEqual([2]);
            }
        }
    });

    test("every climate exposes a complete palette for ramps, rubble, walls, and floor puddles", () => {
        for (const biome of ["temperate", "desert", "winter"]) {
            const p = STRIP_MINE_CLIMATE_PALETTES[biome];
            expect(p).toBeDefined();
            expect(p.rampTop).toHaveLength(3);
            expect(p.rampDeep).toHaveLength(3);
            expect(p.rubbleLight).toHaveLength(3);
            expect(p.wallSun).toHaveLength(3);
            expect(p.puddleWater).toHaveLength(3);
        }
    });

    test("renderStripMineChunk matches pixel-for-pixel across chunk borders at tileSize=16 and 48", () => {
        const site = createStripMineSite({
            id: "chunk-seam-site",
            x: 4,
            y: 4,
            width: 16,
            height: 16,
            resourceType: "copper",
            lobeMode: "cross",
            rampDirection: "north",
            rampCount: 3,
            pocketCount: 3
        });

        for (const tileSize of [16, 48]) {
            const grid = makeGrid(24, 24, [site], { biome: "desert", tileSize, seed: 7 });
            const full = renderStripMineChunk(grid, { x0: 0, y0: 0, width: 24, height: 24 }, { biome: "desert", tileSize });
            expect(full).not.toBeNull();

            let diffs = 0;
            for (const cy of [0, 8, 16]) {
                for (const cx of [0, 8, 16]) {
                    const part = renderStripMineChunk(grid, { x0: cx, y0: cy, width: 8, height: 8 }, { biome: "desert", tileSize });
                    for (let ly = 0; ly < 8 * tileSize; ly++) {
                        for (let lx = 0; lx < 8 * tileSize; lx++) {
                            const pi = (ly * (8 * tileSize) + lx) * 4;
                            const fi = ((cy * tileSize + ly) * (24 * tileSize) + (cx * tileSize + lx)) * 4;
                            for (let c = 0; c < 4; c++) {
                                const pv = part ? part.pixels[pi + c] : 0;
                                if (pv !== full.pixels[fi + c]) diffs++;
                            }
                        }
                    }
                }
            }
            expect(diffs).toBe(0);
        }
    });

    test("ramp darkens with depth, shows sun-side wall shadow, outer tracks, rubble shoulders, and uneven wear", () => {
        const tileSize = 48;
        const site = createStripMineSite({
            id: "ramp-check-north",
            x: 4,
            y: 4,
            width: 16,
            height: 14,
            resourceType: "steel",
            lobeMode: "wings",
            rampDirection: "north",
            rampCount: 1,
            pocketCount: 2
        });
        const grid = makeGrid(24, 22, [site], { biome: "temperate", tileSize, seed: 11 });
        const out = renderStripMineChunk(grid, { x0: 0, y0: 0, width: 24, height: 22 }, { biome: "temperate", tileSize });
        expect(out).not.toBeNull();

        const northRamp = site.ramps[0];
        const minX = Math.min(...northRamp.tiles.map((t) => t.x));
        const minY = Math.min(...northRamp.tiles.map((t) => t.y));
        const maxY = Math.max(...northRamp.tiles.map((t) => t.y));

        // 1. Progressive depth darkening from outer step (top) to inner step (bottom)
        const topLum = avgLuminanceBox(
            out,
            (minX + 1.5) * tileSize, (minY + 0.5) * tileSize,
            (minX + 3.5) * tileSize, (minY + 1.4) * tileSize
        );
        const botLum = avgLuminanceBox(
            out,
            (minX + 1.5) * tileSize, (maxY - 0.5) * tileSize,
            (minX + 3.5) * tileSize, (maxY + 0.5) * tileSize
        );
        expect(topLum).toBeGreaterThan(botLum + 10);

        // 2. West flank (sun-side wall casting shadow onto ramp) is darker than east flank
        const midY = Math.floor((minY + maxY) * 0.5 * tileSize);
        const westFlankLum = avgLuminanceBox(
            out,
            Math.floor((minX + 0.1) * tileSize), midY,
            Math.floor((minX + 0.6) * tileSize), midY + tileSize
        );
        const eastFlankLum = avgLuminanceBox(
            out,
            Math.floor((minX + 3.4) * tileSize), midY,
            Math.floor((minX + 3.9) * tileSize), midY + tileSize
        );
        expect(eastFlankLum).toBeGreaterThan(westFlankLum + 10);

        // 3. Outer track runout extends onto open ground above step 0
        let outerTrackAlpha = 0;
        const sampleRow = Math.floor((minY - 0.6) * tileSize);
        for (let x = minX * tileSize; x < (minX + 4) * tileSize; x++) {
            outerTrackAlpha = Math.max(outerTrackAlpha, out.pixels[(sampleRow * out.width + x) * 4 + 3]);
        }
        expect(outerTrackAlpha).toBeGreaterThan(25);

        // 4. Rubble shoulders painted outside both lateral flanks at the wall breach
        const breachY = Math.floor((minY + 1.8) * tileSize);
        const leftShoulderA = out.pixels[(breachY * out.width + Math.floor((minX - 0.25) * tileSize)) * 4 + 3];
        const rightShoulderA = out.pixels[(breachY * out.width + Math.floor((minX + 4.25) * tileSize)) * 4 + 3];
        expect(leftShoulderA).toBeGreaterThan(40);
        expect(rightShoulderA).toBeGreaterThan(40);

        // 5. Uneven per-tile wear along the ramp (wheel track luminance differs between steps)
        const trackX = Math.floor((minX + 1.34) * tileSize);
        const step1Lum = avgLuminanceBox(out, trackX - 2, Math.floor((minY + 1.2) * tileSize), trackX + 2, Math.floor((minY + 1.8) * tileSize));
        const step2Lum = avgLuminanceBox(out, trackX - 2, Math.floor((minY + 2.2) * tileSize), trackX + 2, Math.floor((minY + 2.8) * tileSize));
        expect(Math.abs(step1Lum - step2Lum)).toBeGreaterThan(1.5);
    });

    test("pit floor is deterministic per seed, varies across seeds, and lights SE wall facing NW sun", () => {
        const tileSize = 24;
        const site = createStripMineSite({
            id: "seed-floor-site",
            x: 3,
            y: 3,
            width: 16,
            height: 16,
            resourceType: "copper",
            lobeMode: "wings",
            rampDirection: "north",
            rampCount: 1,
            pocketCount: 3
        });

        const gA1 = makeGrid(22, 22, [site], { biome: "temperate", tileSize, seed: 101 });
        const gA2 = makeGrid(22, 22, [site], { biome: "temperate", tileSize, seed: 101 });
        const gB = makeGrid(22, 22, [site], { biome: "temperate", tileSize, seed: 202 });

        const outA1 = renderStripMineChunk(gA1, { x0: 0, y0: 0, width: 22, height: 22 }, { biome: "temperate", tileSize });
        const outA2 = renderStripMineChunk(gA2, { x0: 0, y0: 0, width: 22, height: 22 }, { biome: "temperate", tileSize });
        const outB = renderStripMineChunk(gB, { x0: 0, y0: 0, width: 22, height: 22 }, { biome: "temperate", tileSize });

        expect(Buffer.from(outA1.pixels).equals(Buffer.from(outA2.pixels))).toBe(true);
        expect(Buffer.from(outA1.pixels).equals(Buffer.from(outB.pixels))).toBe(false);

        // Floor has non-uniform pixels (tracks, dust, puddles, rocks)
        let floorVar = 0;
        const baseY = Math.floor(11 * tileSize);
        const refR = outA1.pixels[(baseY * outA1.width + 11 * tileSize) * 4];
        for (let y = 9 * tileSize; y < 14 * tileSize; y++) {
            for (let x = 8 * tileSize; x < 14 * tileSize; x++) {
                const i = (y * outA1.width + x) * 4;
                if (outA1.pixels[i + 3] > 20 && Math.abs(outA1.pixels[i] - refR) > 10) floorVar++;
            }
        }
        expect(floorVar).toBeGreaterThan(20);

        // South rim wall (facing NW sun) is brighter than shaded north/west wall interior
        const southWallLum = avgLuminanceBox(outA1, 9 * tileSize, 16 * tileSize, 13 * tileSize, 18 * tileSize);
        const westWallLum = avgLuminanceBox(outA1, 4 * tileSize, 10 * tileSize, 6 * tileSize, 13 * tileSize);
        expect(southWallLum).toBeGreaterThan(westWallLum + 10);
    });
});

describe("light, shade and snow stay inside the drawn rim (M108)", () => {
    // A stepped round pit without a ramp, two levels deep
    const pitTiles = [];
    const depthAt = (x, y) => {
        const r = Math.hypot(x - 10, y - 10);
        return r < 4.5 ? 2 : r < 6.5 ? 1 : 0;
    };
    for (let y = 2; y < 19; y++) for (let x = 2; x < 19; x++) if (depthAt(x, y) > 0) pitTiles.push({ x, y, depth: depthAt(x, y) });
    const site = {
        id: "round", resourceType: "steel", x: 2, y: 2, width: 17, height: 17, centerX: 10, centerY: 10,
        rampDirection: "south", rampWidth: 4, ramps: [], rampTiles: [], pitTiles, seamPockets: [], seamTiles: []
    };

    test.each(["temperate", "winter"])("nothing is painted on ground that the rim does not touch: %s", (biome) => {
        const out = renderStripMineChunk(makeGrid(21, 21, [site], { biome }), { x0: 0, y0: 0, width: 21, height: 21 }, { biome, tileSize: 24 });
        let inside = 0;
        for (let ty = 0; ty < 21; ty++) {
            for (let tx = 0; tx < 21; tx++) {
                const drawn = computeDualCornerMaskAt(depthAt, tx, ty, 1) !== 0;
                for (let y = ty * 24; y < ty * 24 + 24; y++) {
                    for (let x = tx * 24; x < tx * 24 + 24; x++) {
                        const alpha = out.pixels[(y * out.width + x) * 4 + 3];
                        if (drawn) inside += alpha > 0 ? 1 : 0;
                        else if (alpha > 0) throw new Error(`painted outside the rim at tile ${tx},${ty}`);
                    }
                }
            }
        }
        expect(inside).toBeGreaterThan(1000);
    });
});
