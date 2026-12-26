/**
 * Automated checks for HM02 strip mine pit tiles, haul ramps, and mineral seams.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/strip-mine-pit/draw.js";
import { MINE_TILE_SIZE } from "../scripts/art/stripMineArt.js";

function render(animation, frame, frames = 1) {
    const canvas = createCanvas(MINE_TILE_SIZE, MINE_TILE_SIZE);
    const ctx = canvas.getContext("2d");
    drawFrame(ctx, { animation, frame, frames, layer: "base", width: MINE_TILE_SIZE, height: MINE_TILE_SIZE });
    return ctx.getImageData(0, 0, MINE_TILE_SIZE, MINE_TILE_SIZE).data;
}

describe("HM02 strip mine pit art (Q21 / Q70 / HM07)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/strip-mine-pit/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 48x48 contract with 49 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([48, 48]);
        expect(config.anchor).toEqual([0, 0]);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(49);
    });

    test("all 49 frames are unique and deterministic with proper coverage", () => {
        const allDigests = new Set();
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const bufA = render(animation, frame, total);
            const bufB = render(animation, frame, total);
            expect(Buffer.from(bufA).equals(Buffer.from(bufB))).toBe(true);

            let opaque = 0;
            for (let i = 3; i < bufA.length; i += 4) {
                if (bufA[i] > 200) opaque++;
            }

            if (animation.startsWith("seam-")) {
                // Seam overlays leave outer borders transparent so they layer cleanly on any biome
                expect(opaque).toBeGreaterThan(160);
                for (let x = 0; x < MINE_TILE_SIZE; x++) {
                    expect(bufA[x * 4 + 3]).toBeLessThan(128);
                    expect(bufA[((MINE_TILE_SIZE - 1) * MINE_TILE_SIZE + x) * 4 + 3]).toBeLessThan(128);
                }
            } else {
                // Terrain benches, floors, and haul ramps are full-tile opaque
                expect(opaque).toBe(MINE_TILE_SIZE * MINE_TILE_SIZE);
            }

            allDigests.add(Buffer.from(bufA).toString("base64"));
        }

        expect(allDigests.size).toBe(49);
    });
});
