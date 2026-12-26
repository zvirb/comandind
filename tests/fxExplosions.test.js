/**
 * Automated checks for GV03 explosions (DS16 §3, §5).
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/fx-explosions/draw.js";
import { EXPLOSION_SIZE } from "../scripts/art/fxExplosions.js";

function render(animation, frame, frames) {
    const canvas = createCanvas(EXPLOSION_SIZE, EXPLOSION_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, layer: "base", width: EXPLOSION_SIZE, height: EXPLOSION_SIZE });
    return ctx.getImageData(0, 0, EXPLOSION_SIZE, EXPLOSION_SIZE).data;
}

describe("GV03 effects: explosions small/medium/large + air (DS16 §3, §5)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/fx-explosions/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 96x96 contract with 36 frames and no team mask", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([96, 96]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(36);
    });

    test("all 36 frames are unique, deterministic, non-empty, and keep clean 1px transparent borders", () => {
        const seen = new Set();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(animation, frame, total);
            const bufB = render(animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            let maxAlpha = 0;
            for (let y = 0; y < EXPLOSION_SIZE; y++) {
                for (let x = 0; x < EXPLOSION_SIZE; x++) {
                    const a = bufA[(y * EXPLOSION_SIZE + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (a > maxAlpha) maxAlpha = a;
                    if (x === 0 || x === EXPLOSION_SIZE - 1 || y === 0 || y === EXPLOSION_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(80);
            // Final smoke-only frame stays translucent (<= 60% alpha / <= 165/255) per DS16 §5
            if (frame === total - 1) {
                expect(maxAlpha).toBeLessThanOrEqual(165);
            }
            seen.add(Buffer.from(bufA).toString("base64"));
        }

        expect(seen.size).toBe(36);
    });
});
