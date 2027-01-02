/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { climatesOf } from "../src/data/matchArt.js";
import {
    MINE_GROWTH_2050_PLANNED,
    MINE_GROWTH_CLIMATES,
    MINE_GROWTH_FACTIONS,
    MINE_GROWTH_FRAME_PX,
    MINE_GROWTH_MOBILE_MINE_UNCHANGED,
    MINE_GROWTH_PIT_ANIMS,
    MINE_GROWTH_SPRITE_IDS,
    MINE_GROWTH_WATER_ANIMS,
    MINE_GROWTH_WORKS_ANIMS
} from "../src/data/mineGrowthCatalog.js";

const ROOT = process.cwd();
const SHARED_DIR = path.join(ROOT, "art/shared");

function readFrameStats(ctx, col, row, fw, fh) {
    const d = ctx.getImageData(col * fw, row * fh, fw, fh).data;
    let edgeHit = 0;
    let solid = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    for (let x = 0; x < fw; x++) {
        if (d[x * 4 + 3] > 2) edgeHit++;
        if (d[((fh - 1) * fw + x) * 4 + 3] > 2) edgeHit++;
    }
    for (let y = 0; y < fh; y++) {
        if (d[(y * fw) * 4 + 3] > 2) edgeHit++;
        if (d[(y * fw + (fw - 1)) * 4 + 3] > 2) edgeHit++;
    }
    for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 100) {
            solid++;
            sumR += d[i];
            sumG += d[i + 1];
            sumB += d[i + 2];
        }
    }
    return {
        data: d,
        edgeHit,
        solid,
        meanR: solid ? sumR / solid : 0,
        meanG: solid ? sumG / solid : 0,
        meanB: solid ? sumB / solid : 0
    };
}

function diffPixels(a, b) {
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) > 10 || Math.abs(a[i + 1] - b[i + 1]) > 10 || Math.abs(a[i + 3] - b[i + 3]) > 20) {
            diff++;
        }
    }
    return diff;
}

describe("GV66: mines that grow (benches, deep pit, shaft mine, pumps, waste heaps)", () => {
    test("all 7 GV66 sheets exist with valid sprite.json, draw.js, zero clipped cells, and climate routing", async () => {
        for (const id of MINE_GROWTH_SPRITE_IDS) {
            const dir = path.join(SHARED_DIR, id);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                const p = path.join(dir, f);
                expect(fs.existsSync(p)).toBe(true);
                expect(fs.statSync(p).size).toBeGreaterThan(0);
            }
            if (id.startsWith("n-mine-growth-pit-")) {
                const clim = id.slice("n-mine-growth-pit-".length);
                expect(climatesOf(id)).toEqual([clim]);
            } else {
                expect(climatesOf(id)).toBeNull();
            }

            const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            expect(meta.size).toEqual([MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX]);
            expect(meta.anchor).toEqual([0.5, 0.5]);
            expect(meta.facings).toBe(1);
            expect(meta.team).toBe(false);

            const names = Object.keys(meta.animations);
            const expectedCols = Math.max(...names.map((n) => meta.animations[n].frames));
            const img = await loadImage(path.join(dir, "sheet.png"));
            expect(img.width).toBe(expectedCols * MINE_GROWTH_FRAME_PX);
            expect(img.height).toBe(names.length * MINE_GROWTH_FRAME_PX);

            const canvas = createCanvas(img.width, img.height);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);

            const clipped = [];
            const empty = [];
            for (let row = 0; row < names.length; row++) {
                const animName = names[row];
                const frames = meta.animations[animName].frames;
                for (let col = 0; col < frames; col++) {
                    const stats = readFrameStats(ctx, col, row, MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
                    if (stats.edgeHit > 0) clipped.push({ id, animName, col, edgeHit: stats.edgeHit });
                    if (stats.solid < 400) empty.push({ id, animName, col, solid: stats.solid });
                }
            }
            expect(clipped).toEqual([]);
            expect(empty).toEqual([]);
        }
    });

    test.each(MINE_GROWTH_CLIMATES)("%s pit sheet has distinct steel/copper/stone bench colours and escalating waste heaps", async (climate) => {
        const dir = path.join(SHARED_DIR, `n-mine-growth-pit-${climate}`);
        const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const names = Object.keys(meta.animations);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);

        const steel = readFrameStats(ctx, 0, names.indexOf("bench-ring-steel-south"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        const copper = readFrameStats(ctx, 0, names.indexOf("bench-ring-copper-south"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        const stone = readFrameStats(ctx, 0, names.indexOf("bench-ring-stone-south"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        expect(diffPixels(steel.data, copper.data)).toBeGreaterThan(500);
        expect(diffPixels(copper.data, stone.data)).toBeGreaterThan(500);
        expect(diffPixels(steel.data, stone.data)).toBeGreaterThan(500);

        const heapSizes = [1, 2, 3, 4].map((n) =>
            readFrameStats(ctx, 0, names.indexOf(`waste-heap-${n}`), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX).solid
        );
        expect(heapSizes[1]).toBeGreaterThan(heapSizes[0]);
        expect(heapSizes[2]).toBeGreaterThan(heapSizes[1]);
        expect(heapSizes[3]).toBeGreaterThan(heapSizes[2]);

        const crack1 = readFrameStats(ctx, 0, names.indexOf("ramp-cracks-1"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        const crack2 = readFrameStats(ctx, 0, names.indexOf("ramp-cracks-2"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        const slide2 = readFrameStats(ctx, 0, names.indexOf("ramp-slide-2"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        expect(diffPixels(crack1.data, crack2.data)).toBeGreaterThan(100);
        expect(diffPixels(crack2.data, slide2.data)).toBeGreaterThan(400);
    });

    test("rising pit water increases footprint monotonically across levels 1..4 and ripples animate", async () => {
        const dir = path.join(SHARED_DIR, "n-mine-growth-water");
        const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const names = Object.keys(meta.animations);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);

        const areas = MINE_GROWTH_WATER_ANIMS.map((spec) =>
            readFrameStats(ctx, 0, names.indexOf(spec.name), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX).solid
        );
        expect(areas[1]).toBeGreaterThan(areas[0]);
        expect(areas[2]).toBeGreaterThan(areas[1]);
        expect(areas[3]).toBeGreaterThan(areas[2]);

        const f0 = readFrameStats(ctx, 0, names.indexOf("water-level-3"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        const f1 = readFrameStats(ctx, 1, names.indexOf("water-level-3"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        expect(diffPixels(f0.data, f1.data)).toBeGreaterThan(100);
    });

    test("all 3 factions have distinct 1950s works, animated turning winding wheel, and distinct broken states", async () => {
        const loaded = {};
        for (const f of MINE_GROWTH_FACTIONS) {
            const dir = path.join(SHARED_DIR, `n-mine-growth-works-${f.prefix}`);
            const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const names = Object.keys(meta.animations);
            for (const spec of MINE_GROWTH_WORKS_ANIMS) {
                expect(names).toContain(spec.name);
            }
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            loaded[f.prefix] = { names, ctx };

            // Winding tower wheel turns between frames
            const wtRow = names.indexOf("winding-tower");
            const wt0 = readFrameStats(ctx, 0, wtRow, MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
            const wt1 = readFrameStats(ctx, 1, wtRow, MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
            const wt3 = readFrameStats(ctx, 3, wtRow, MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
            expect(diffPixels(wt0.data, wt1.data)).toBeGreaterThan(120);
            expect(diffPixels(wt0.data, wt3.data)).toBeGreaterThan(120);

            // Broken pump & winding tower differ clearly from intact ones
            const pIntact = readFrameStats(ctx, 0, names.indexOf("pump-raft"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
            const pBroken = readFrameStats(ctx, 0, names.indexOf("pump-raft-broken"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
            expect(diffPixels(pIntact.data, pBroken.data)).toBeGreaterThan(400);

            const wtBroken = readFrameStats(ctx, 0, names.indexOf("winding-tower-broken"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
            expect(diffPixels(wt0.data, wtBroken.data)).toBeGreaterThan(800);
        }

        // Cross-faction visual separation
        const rowA = loaded.a.names.indexOf("winding-tower");
        const wtA = readFrameStats(loaded.a.ctx, 0, rowA, MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        const wtB = readFrameStats(loaded.b.ctx, 0, loaded.b.names.indexOf("winding-tower"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        const wtC = readFrameStats(loaded.c.ctx, 0, loaded.c.names.indexOf("winding-tower"), MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX);
        expect(diffPixels(wtA.data, wtB.data)).toBeGreaterThan(600);
        expect(diffPixels(wtA.data, wtC.data)).toBeGreaterThan(600);
        expect(diffPixels(wtB.data, wtC.data)).toBeGreaterThan(600);
    });

    test("2050 versions are named in catalog, NOT drawn, obey canon, and mobile mine stays untouched", () => {
        expect(MINE_GROWTH_2050_PLANNED).toHaveLength(18);
        const forbidden = /\b(GDI|Nod|Forgotten|mutant|walker|Tiberium)\b/i;
        for (const item of MINE_GROWTH_2050_PLANNED) {
            expect(item.drawn).toBe(false);
            expect(item.era).toBe("2050");
            expect(item.id).toMatch(/^[abc]-2050-mine-/);
            expect(item.name).not.toMatch(forbidden);
            expect(fs.existsSync(path.join(SHARED_DIR, item.id))).toBe(false);
        }
        expect(MINE_GROWTH_PIT_ANIMS.length).toBe(28);
        expect(MINE_GROWTH_MOBILE_MINE_UNCHANGED).toEqual(["a-mobile-mine", "b-mobile-mine", "c-mobile-mine"]);
    });
});
