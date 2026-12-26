/**
 * Automated checks for GT06 neutral capturable tech buildings & civilian structures.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/neutral-buildings/draw.js";
import { NEUTRAL_SIZE } from "../scripts/art/neutralBuildings.js";

function render(animation, frame, layer, frames = 1) {
    const canvas = createCanvas(NEUTRAL_SIZE, NEUTRAL_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, layer, width: NEUTRAL_SIZE, height: NEUTRAL_SIZE });
    return ctx.getImageData(0, 0, NEUTRAL_SIZE, NEUTRAL_SIZE).data;
}

describe("GT06 neutral tech buildings & civilian structures (Q48 / DS15)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/neutral-buildings/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 96x96 team-masked contract with 18 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([96, 96]);
        expect(config.team).toBe(true);
        expect(expectedFrames(config)).toHaveLength(18);
    });

    test("all 18 frames render deterministically with non-empty base, team masks, and clean borders", () => {
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const baseA = render(animation, frame, "base", total);
            const baseB = render(animation, frame, "base", total);
            const teamA = render(animation, frame, "team", total);
            expect(Buffer.from(baseA).equals(Buffer.from(baseB))).toBe(true);

            let baseOpaque = 0;
            let teamOpaque = 0;
            for (let y = 0; y < NEUTRAL_SIZE; y++) {
                for (let x = 0; x < NEUTRAL_SIZE; x++) {
                    const a = baseA[(y * NEUTRAL_SIZE + x) * 4 + 3];
                    const ta = teamA[(y * NEUTRAL_SIZE + x) * 4 + 3];
                    if (a > 20) baseOpaque++;
                    if (ta > 20) teamOpaque++;
                    if (x === 0 || x === NEUTRAL_SIZE - 1 || y === 0 || y === NEUTRAL_SIZE - 1) {
                        expect(a).toBeLessThan(128);
                    }
                }
            }
            expect(baseOpaque).toBeGreaterThan(600);
            expect(teamOpaque).toBeGreaterThan(40);
        }
    });
});
