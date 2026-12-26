/**
 * Automated checks for GT04 biome props (DS15).
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/biome-props/draw.js";
import { PROP_SIZE } from "../scripts/art/biomeProps.js";

function render(animation, frame, frames = 4) {
    const canvas = createCanvas(PROP_SIZE, PROP_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, width: PROP_SIZE, height: PROP_SIZE });
    return ctx.getImageData(0, 0, PROP_SIZE, PROP_SIZE).data;
}

describe("GT04 biome props (DS15)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/biome-props/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 64x64 atlas contract with 32 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([64, 64]);
        expect(config.facings).toBe(1);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(32);
    });

    test("all 32 props render deterministically, non-empty, and unclipped at edges", () => {
        for (const { animation, frame } of expectedFrames(config)) {
            const first = render(animation, frame);
            const second = render(animation, frame);
            expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < PROP_SIZE; y++) {
                for (let x = 0; x < PROP_SIZE; x++) {
                    const a = first[(y * PROP_SIZE + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === PROP_SIZE - 1 || y === 0 || y === PROP_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(200);
        }
    });
});
