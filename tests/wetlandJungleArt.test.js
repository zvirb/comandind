/**
 * GV26: Wetland and jungle ground, water and plants.
 *
 * Checks:
 *   1. `terrain-wetland`, `n-trees-wetland`, and `n-ground-wetland` exist with valid sprite.json & draw.js.
 *   2. Every tree family (mangrove, palm, giant, dead) has >= 8 versions.
 *   3. All 9 ground/water detail families (reeds, moss, roots, ferns, vines, lilypads, deadlog, walkway, ford) exist.
 *   4. Zero clipped outer-border pixels on `n-trees-wetland/sheet.png` and `n-ground-wetland/sheet.png`.
 *   5. All 4 x 16 Wang transition pairs of `terrain-wetland` join cleanly across matching borders.
 */

import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import {
    TILE_SIZE,
    TRANSITION_PAIRS,
    drawTerrainTile
} from "../scripts/art/terrainTiles.js";

const ROOT = process.cwd();
const SHARED = path.join(ROOT, "art", "shared");

function readJson(p) {
    return JSON.parse(fs.readFileSync(p, "utf8"));
}

function renderTile(animation, frame, frames = 1) {
    const c = createCanvas(TILE_SIZE, TILE_SIZE);
    const ctx = c.getContext("2d");
    drawTerrainTile(ctx, "wetland", { animation, frame, frames });
    return ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
}

function meanBorderDiff(a, b, dir) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < TILE_SIZE; i++) {
        const idxA = dir === "h" ? (i * TILE_SIZE + (TILE_SIZE - 1)) * 4 : ((TILE_SIZE - 1) * TILE_SIZE + i) * 4;
        const idxB = dir === "h" ? (i * TILE_SIZE) * 4 : i * 4;
        for (let ch = 0; ch < 3; ch++) {
            sum += Math.abs(a[idxA + ch] - b[idxB + ch]);
        }
        count += 3;
    }
    return sum / count;
}

describe("GV26: Wetland and jungle ground, water and plants", () => {
    test("terrain-wetland sprite.json and draw.js exist with matching terrain animations", () => {
        const dir = path.join(SHARED, "terrain-wetland");
        expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
        const meta = readJson(path.join(dir, "sprite.json"));
        expect(meta.size).toEqual([48, 48]);
        expect(meta.team).toBe(false);
        for (const anim of ["water", "water-still", "shore", "ground", "earth", "road", "water-shore", "shore-ground", "ground-earth", "earth-road", "cliff"]) {
            expect(meta.animations[anim]).toBeDefined();
        }
    });

    test("n-trees-wetland has >= 8 versions of mangrove, palm, giant and dead, with 0 clipped border pixels", async () => {
        const dir = path.join(SHARED, "n-trees-wetland");
        expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
        const meta = readJson(path.join(dir, "sprite.json"));
        const [fw, fh] = meta.size;
        for (const kind of ["mangrove", "palm", "giant", "dead"]) {
            expect(meta.animations[kind]?.frames).toBeGreaterThanOrEqual(8);
        }
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const clipped = [];
        Object.entries(meta.animations).forEach(([name, spec], row) => {
            for (let col = 0; col < spec.frames; col++) {
                const data = ctx.getImageData(col * fw, row * fh, fw, fh).data;
                let borderHits = 0;
                for (let x = 0; x < fw; x++) {
                    if (data[x * 4 + 3] > 2) borderHits++;
                    if (data[((fh - 1) * fw + x) * 4 + 3] > 2) borderHits++;
                }
                for (let y = 0; y < fh; y++) {
                    if (data[(y * fw) * 4 + 3] > 2) borderHits++;
                    if (data[(y * fw + (fw - 1)) * 4 + 3] > 2) borderHits++;
                }
                if (borderHits > 0) clipped.push(`${name}[${col}]:${borderHits}`);
            }
        });
        expect(clipped).toEqual([]);
    });

    test("n-ground-wetland has all 9 detail families with 0 clipped border pixels", async () => {
        const dir = path.join(SHARED, "n-ground-wetland");
        expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
        const meta = readJson(path.join(dir, "sprite.json"));
        const [fw, fh] = meta.size;
        for (const kind of ["reeds", "moss", "roots", "ferns", "vines", "lilypads", "deadlog", "walkway", "ford"]) {
            expect(meta.animations[kind]?.frames).toBeGreaterThanOrEqual(6);
        }
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const clipped = [];
        Object.entries(meta.animations).forEach(([name, spec], row) => {
            for (let col = 0; col < spec.frames; col++) {
                const data = ctx.getImageData(col * fw, row * fh, fw, fh).data;
                let borderHits = 0;
                for (let x = 0; x < fw; x++) {
                    if (data[x * 4 + 3] > 2) borderHits++;
                    if (data[((fh - 1) * fw + x) * 4 + 3] > 2) borderHits++;
                }
                for (let y = 0; y < fh; y++) {
                    if (data[(y * fw) * 4 + 3] > 2) borderHits++;
                    if (data[(y * fw + (fw - 1)) * 4 + 3] > 2) borderHits++;
                }
                if (borderHits > 0) clipped.push(`${name}[${col}]:${borderHits}`);
            }
        });
        expect(clipped).toEqual([]);
    });

    test("all 4 x 16 Wang transition pairs of terrain-wetland join seamlessly across matching borders", () => {
        for (const [low, high] of TRANSITION_PAIRS) {
            const anim = `${low}-${high}`;
            const tiles = Array.from({ length: 16 }, (_, m) => renderTile(anim, m, 48));
            let worst = 0;
            for (let a = 0; a < 16; a++) {
                const aTR = (a >> 1) & 1;
                const aBR = (a >> 2) & 1;
                const aBL = (a >> 3) & 1;
                for (let b = 0; b < 16; b++) {
                    const bTL = b & 1;
                    const bTR = (b >> 1) & 1;
                    const bBL = (b >> 3) & 1;
                    if (aTR === bTL && aBR === bBL) {
                        worst = Math.max(worst, meanBorderDiff(tiles[a], tiles[b], "h"));
                    }
                    if (aBL === bTL && aBR === bTR) {
                        worst = Math.max(worst, meanBorderDiff(tiles[a], tiles[b], "v"));
                    }
                }
            }
            expect(worst).toBeLessThan(8.5);
        }
    });
});
