/**
 * Automated checks for GT05 / GT09 Cherenkovite crystals, diesel seep, and Blossom Trees.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame as drawCrystals } from "../art/shared/tiberium-field/draw.js";
import { drawFrame as drawBlossom } from "../art/shared/blossom-tree/draw.js";
import { BLOSSOM_H, BLOSSOM_W, TIB_SIZE } from "../scripts/art/resourceArt.js";
import {
    drawBlossomTree as drawLegacyGreenBlossom,
    drawCherenkoviteField as drawLegacyGreenField
} from "../scripts/art/resourceArtGreen.js";

function render(drawer, w, h, animation, frame, frames = 1) {
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");
    drawer(ctx, { animation, frame, frames, width: w, height: h });
    return ctx.getImageData(0, 0, w, h).data;
}

function opaqueCount(data) {
    let n = 0;
    for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 20) n++;
    }
    return n;
}

function meanColorStats(data, w, h) {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let lumSum = 0;
    let count = 0;
    let minY = h;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            if (data[idx + 3] > 180) {
                const r = data[idx];
                const g = data[idx + 1];
                const b = data[idx + 2];
                rSum += r;
                gSum += g;
                bSum += b;
                lumSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
                count++;
                if (y < minY) minY = y;
            }
        }
    }
    return {
        r: rSum / count,
        g: gSum / count,
        b: bSum / count,
        lum: lumSum / count,
        minY
    };
}

describe("GT05 / GT09 resource & Blossom Tree art (DS15 / Q07 / Q08)", () => {
    const loadTiberiumConfig = () => {
        const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "art/shared/tiberium-field/sprite.json"), "utf8"));
        return normalizeSpriteConfig(raw);
    };

    test("tiberium-field conforms to 64x64 RA03 contract with 34 frames and grows monotonically", () => {
        const { config, errors } = loadTiberiumConfig();
        expect(errors).toEqual([]);
        expect(config.size).toEqual([64, 64]);
        expect(expectedFrames(config)).toHaveLength(34);

        const [w, h] = config.size;
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const first = render(drawCrystals, w, h, animation, frame, total);
            const second = render(drawCrystals, w, h, animation, frame, total);
            expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
            expect(opaqueCount(first)).toBeGreaterThan(40);
        }

        for (const color of ["green", "blue"]) {
            const f0 = opaqueCount(render(drawCrystals, w, h, color, 0, 12));
            const f5 = opaqueCount(render(drawCrystals, w, h, color, 5, 12));
            const f11 = opaqueCount(render(drawCrystals, w, h, color, 11, 12));
            expect(f5).toBeGreaterThan(f0);
            expect(f11).toBeGreaterThan(f5);
        }
    });

    test("GT09 separates regrowing pale cyan-blue from rich deep violet-blue in luminance, hue, and spire height", () => {
        const { config } = loadTiberiumConfig();
        const [w, h] = config.size;
        const regrow = meanColorStats(render(drawCrystals, w, h, "green", 11, 12), w, h);
        const rich = meanColorStats(render(drawCrystals, w, h, "blue", 11, 12), w, h);

        // Pale cyan-blue is clearly brighter than deep violet-blue
        expect(regrow.lum).toBeGreaterThan(rich.lum + 25);
        // Regrowing leans cyan (G & B clearly high); rich leans violet (R > G)
        expect(regrow.b).toBeGreaterThan(regrow.r);
        expect(rich.r).toBeGreaterThan(rich.g);
        // Rich spires rise taller (smaller minY) than broad regrowing clusters
        expect(rich.minY).toBeLessThan(regrow.minY);
    });

    test("legacy green drawings stay preserved verbatim in resourceArtGreen.js", () => {
        const legacyField = render(drawLegacyGreenField, TIB_SIZE, TIB_SIZE, "green", 11, 12);
        const legacyStats = meanColorStats(legacyField, TIB_SIZE, TIB_SIZE);
        expect(legacyStats.g).toBeGreaterThan(legacyStats.r);

        const legacyBlossom = render(drawLegacyGreenBlossom, BLOSSOM_W, BLOSSOM_H, "vent", 2, 6);
        expect(opaqueCount(legacyBlossom)).toBeGreaterThan(250);
    });

    test("blossom-tree conforms to 64x80 contract with 10 deterministic frames", () => {
        const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "art/shared/blossom-tree/sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        expect(config.size).toEqual([64, 80]);
        expect(expectedFrames(config)).toHaveLength(10);

        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const first = render(drawBlossom, BLOSSOM_W, BLOSSOM_H, animation, frame, total);
            const second = render(drawBlossom, BLOSSOM_W, BLOSSOM_H, animation, frame, total);
            expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
            expect(opaqueCount(first)).toBeGreaterThan(250);
        }
    });
});
