/**
 * Automated checks for GT08 marine oil seeps and burning oil-slick hazard art.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/marine-oil-hazard/draw.js";
import { MARINE_OIL_SIZE } from "../scripts/art/marineOilArt.js";

function render(animation, frame, frames) {
    const canvas = createCanvas(MARINE_OIL_SIZE, MARINE_OIL_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, layer: "base", width: MARINE_OIL_SIZE, height: MARINE_OIL_SIZE });
    return ctx.getImageData(0, 0, MARINE_OIL_SIZE, MARINE_OIL_SIZE).data;
}

describe("GT08 marine oil seeps & burning oil-slick hazard art (Q68 / HM08 / EC16)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/marine-oil-hazard/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 64x64 contract with 22 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([64, 64]);
        expect(config.anchor).toEqual([0.5, 0.5]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(22);
    });

    test("all 22 frames are unique, deterministic, non-empty, and keep clean 1px transparent borders", () => {
        const seen = new Set();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(animation, frame, total);
            const bufB = render(animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < MARINE_OIL_SIZE; y++) {
                for (let x = 0; x < MARINE_OIL_SIZE; x++) {
                    const a = bufA[(y * MARINE_OIL_SIZE + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === MARINE_OIL_SIZE - 1 || y === 0 || y === MARINE_OIL_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(300);
            seen.add(Buffer.from(bufA).toString("base64"));
        }

        expect(seen.size).toBe(22);
    });
});
