/**
 * Automated checks for GV02 projectiles and trails (DS16 §1).
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/fx-projectiles/draw.js";
import { PROJ_SIZE } from "../scripts/art/fxProjectiles.js";

function render(animation, frame, frames = 1) {
    const canvas = createCanvas(PROJ_SIZE, PROJ_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, layer: "base", width: PROJ_SIZE, height: PROJ_SIZE });
    return ctx.getImageData(0, 0, PROJ_SIZE, PROJ_SIZE).data;
}

describe("GV02 effects: projectiles and trails (DS16 §1)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/fx-projectiles/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 48x48 contract with 18 frames and no team mask", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([48, 48]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(18);
    });

    test("all 18 frames are unique, deterministic, non-empty, and keep clean 1px transparent borders", () => {
        const seen = new Set();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(animation, frame, total);
            const bufB = render(animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < PROJ_SIZE; y++) {
                for (let x = 0; x < PROJ_SIZE; x++) {
                    const a = bufA[(y * PROJ_SIZE + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === PROJ_SIZE - 1 || y === 0 || y === PROJ_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(24);
            seen.add(Buffer.from(bufA).toString("base64"));
        }

        expect(seen.size).toBe(18);
    });
});
