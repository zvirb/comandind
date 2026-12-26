/**
 * Automated checks for GT05 Cherenkovite crystals, diesel seep, and Blossom Trees.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame as drawCrystals } from "../art/shared/tiberium-field/draw.js";
import { drawFrame as drawBlossom } from "../art/shared/blossom-tree/draw.js";
import { BLOSSOM_H, BLOSSOM_W, TIB_SIZE } from "../scripts/art/resourceArt.js";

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

describe("GT05 resource & Blossom Tree art (DS15 / Q07 / Q08)", () => {
    test("tiberium-field conforms to 48x48 contract with 28 frames and grows monotonically", () => {
        const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "art/shared/tiberium-field/sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        expect(config.size).toEqual([48, 48]);
        expect(expectedFrames(config)).toHaveLength(28);

        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const first = render(drawCrystals, TIB_SIZE, TIB_SIZE, animation, frame, total);
            const second = render(drawCrystals, TIB_SIZE, TIB_SIZE, animation, frame, total);
            expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
            expect(opaqueCount(first)).toBeGreaterThan(40);
        }

        for (const color of ["green", "blue"]) {
            const f0 = opaqueCount(render(drawCrystals, TIB_SIZE, TIB_SIZE, color, 0, 12));
            const f5 = opaqueCount(render(drawCrystals, TIB_SIZE, TIB_SIZE, color, 5, 12));
            const f11 = opaqueCount(render(drawCrystals, TIB_SIZE, TIB_SIZE, color, 11, 12));
            expect(f5).toBeGreaterThan(f0);
            expect(f11).toBeGreaterThan(f5);
        }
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
