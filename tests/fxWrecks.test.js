/**
 * Automated checks for GV05 wrecks, infantry deaths, rubble, debris, and scorch decals.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/fx-wrecks-debris/draw.js";
import { WRECK_SIZE } from "../scripts/art/fxWrecks.js";

function render(animation, frame, frames = 1) {
    const canvas = createCanvas(WRECK_SIZE, WRECK_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, layer: "base", width: WRECK_SIZE, height: WRECK_SIZE });
    return ctx.getImageData(0, 0, WRECK_SIZE, WRECK_SIZE).data;
}

describe("GV05 effects: wrecks and debris (DS16 §4)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/fx-wrecks-debris/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 64x64 contract with 20 frames and no team mask", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([64, 64]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(20);
    });

    test("all 20 frames are unique, deterministic, non-empty, and keep clean 1px transparent borders", () => {
        const seen = new Set();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(animation, frame, total);
            const bufB = render(animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < WRECK_SIZE; y++) {
                for (let x = 0; x < WRECK_SIZE; x++) {
                    const a = bufA[(y * WRECK_SIZE + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === WRECK_SIZE - 1 || y === 0 || y === WRECK_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(80);
            seen.add(Buffer.from(bufA).toString("base64"));
        }

        expect(seen.size).toBe(20);
    });
});
