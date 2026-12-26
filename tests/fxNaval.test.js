/**
 * Automated checks for GV06 naval wakes, splashes, and sinking ships (Q13).
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/fx-naval/draw.js";
import { NAVAL_FX_SIZE } from "../scripts/art/fxNaval.js";

function render(animation, frame, frames) {
    const canvas = createCanvas(NAVAL_FX_SIZE, NAVAL_FX_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, layer: "base", width: NAVAL_FX_SIZE, height: NAVAL_FX_SIZE });
    return ctx.getImageData(0, 0, NAVAL_FX_SIZE, NAVAL_FX_SIZE).data;
}

describe("GV06 effects: wakes, splashes & sinking ships (Q13)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/fx-naval/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 64x64 contract with 24 frames and no team mask", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([64, 64]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(24);
    });

    test("all 24 frames are unique, deterministic, non-empty, and keep clean 1px transparent borders", () => {
        const seen = new Set();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(animation, frame, total);
            const bufB = render(animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < NAVAL_FX_SIZE; y++) {
                for (let x = 0; x < NAVAL_FX_SIZE; x++) {
                    const a = bufA[(y * NAVAL_FX_SIZE + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === NAVAL_FX_SIZE - 1 || y === 0 || y === NAVAL_FX_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(80);
            seen.add(Buffer.from(bufA).toString("base64"));
        }

        expect(seen.size).toBe(24);
    });
});
