/**
 * Automated checks for GT07 wheat, pasture, livestock, and wild herds.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/farm-resources/draw.js";
import { FARM_SIZE } from "../scripts/art/farmResources.js";

function render(animation, frame, frames = 1) {
    const canvas = createCanvas(FARM_SIZE, FARM_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, layer: "base", width: FARM_SIZE, height: FARM_SIZE });
    return ctx.getImageData(0, 0, FARM_SIZE, FARM_SIZE).data;
}

describe("GT07 wheat, pasture, livestock & wild herds (DS27 / Q21)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/farm-resources/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 48x48 contract with 25 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([48, 48]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(25);
    });

    test("all 25 frames render deterministically with non-empty content and clean borders", () => {
        const seenByAnim = new Map();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(animation, frame, total);
            const bufB = render(animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < FARM_SIZE; y++) {
                for (let x = 0; x < FARM_SIZE; x++) {
                    const a = bufA[(y * FARM_SIZE + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === FARM_SIZE - 1 || y === 0 || y === FARM_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(220);

            const digest = Buffer.from(bufA).toString("base64");
            if (!seenByAnim.has(animation)) seenByAnim.set(animation, new Set());
            seenByAnim.get(animation).add(digest);
        }

        for (const [anim, meta] of Object.entries(config.animations)) {
            expect(seenByAnim.get(anim).size).toBe(meta.frames);
        }
    });
});
