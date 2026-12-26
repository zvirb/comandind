/**
 * Automated checks for GV01 directional muzzle flashes across 16 facings.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/fx-muzzle-flash/draw.js";
import { MUZZLE_SIZE } from "../scripts/art/fxMuzzleFlashes.js";

function render(animation, frame, facing) {
    const canvas = createCanvas(MUZZLE_SIZE, MUZZLE_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames: 2, facing, layer: "base", width: MUZZLE_SIZE, height: MUZZLE_SIZE });
    return ctx.getImageData(0, 0, MUZZLE_SIZE, MUZZLE_SIZE).data;
}

describe("GV01 effects: muzzle flashes (DS16 §2)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/fx-muzzle-flash/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 64x64 16-facing contract with 192 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([64, 64]);
        expect(config.facings).toBe(16);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(192);
    });

    test("all 192 frames render deterministically with clean borders and distinct facings", () => {
        const seen = new Set();
        for (const { animation, frame, facing } of expectedFrames(config)) {
            const bufA = render(animation, frame, facing);
            const bufB = render(animation, frame, facing);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let y = 0; y < MUZZLE_SIZE; y++) {
                for (let x = 0; x < MUZZLE_SIZE; x++) {
                    const a = bufA[(y * MUZZLE_SIZE + x) * 4 + 3];
                    if (a > 20) opaque++;
                    if (x === 0 || x === MUZZLE_SIZE - 1 || y === 0 || y === MUZZLE_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(20);
            seen.add(Buffer.from(bufA).toString("base64"));
        }

        expect(seen.size).toBe(192);
    });
});
