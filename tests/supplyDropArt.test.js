/**
 * Automated checks for GV07 supply plane and parachuting fuel crate art.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame as drawPlane } from "../art/shared/supply-plane/draw.js";
import { drawFrame as drawCrate } from "../art/shared/fuel-crate/draw.js";
import { CRATE_H, CRATE_W, PLANE_H, PLANE_W } from "../scripts/art/supplyDropArt.js";

function render(drawer, w, h, animation, frame, frames) {
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");
    drawer(ctx, { animation, frame, frames, layer: "base", width: w, height: h });
    return ctx.getImageData(0, 0, w, h).data;
}

describe("GV07 supply plane and fuel crate art", () => {
    test("supply-plane conforms to 144x112 contract with 8 unique deterministic frames", () => {
        const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "art/shared/supply-plane/sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        expect(config.size).toEqual([144, 112]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(8);

        const seen = new Set();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(drawPlane, PLANE_W, PLANE_H, animation, frame, total);
            const bufB = render(drawPlane, PLANE_W, PLANE_H, animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < PLANE_H; y++) {
                for (let x = 0; x < PLANE_W; x++) {
                    const a = bufA[(y * PLANE_W + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === PLANE_W - 1 || y === 0 || y === PLANE_H - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(800);
            seen.add(Buffer.from(bufA).toString("base64"));
        }
        expect(seen.size).toBe(8);
    });

    test("fuel-crate conforms to 48x64 contract with 8 unique deterministic frames", () => {
        const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "art/shared/fuel-crate/sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        expect(config.size).toEqual([48, 64]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(8);

        const seen = new Set();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(drawCrate, CRATE_W, CRATE_H, animation, frame, total);
            const bufB = render(drawCrate, CRATE_W, CRATE_H, animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < CRATE_H; y++) {
                for (let x = 0; x < CRATE_W; x++) {
                    const a = bufA[(y * CRATE_W + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === CRATE_W - 1 || y === 0 || y === CRATE_H - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(220);
            seen.add(Buffer.from(bufA).toString("base64"));
        }
        expect(seen.size).toBe(8);
    });
});
