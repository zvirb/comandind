/**
 * Automated checks for GN-U02 neutral civilian HD sprite (`n-civilian`).
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/units/n-civilian/draw.js";

describe("GN-U02 neutral civilian sprite (n-civilian)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/units/n-civilian/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 16-facing neutral infantry contract (team: false)", () => {
        expect(errors).toEqual([]);
        expect(config.facings).toBe(16);
        expect(config.team).toBe(false);
        expect(config.size).toEqual([48, 48]);
        expect(Object.keys(config.animations).sort()).toEqual(["death", "flee", "idle", "move"]);
    });

    test("all frames render non-empty pixels with 0 clipped borders", () => {
        const [w, h] = config.size;
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");
        let clipped = 0;

        for (const { animation, facing, frame } of expectedFrames(config)) {
            ctx.clearRect(0, 0, w, h);
            drawFrame(ctx, {
                layer: "base",
                animation,
                facing,
                frame,
                width: w,
                height: h,
                facings: config.facings,
                frames: config.animations[animation].frames
            });
            const data = ctx.getImageData(0, 0, w, h).data;
            let opaque = 0;
            let borderHit = false;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const a = data[(y * w + x) * 4 + 3];
                    if (a > 64) opaque++;
                    if (a > 128 && (x === 0 || x === w - 1 || y === 0 || y === h - 1)) {
                        borderHit = true;
                    }
                }
            }
            expect(opaque).toBeGreaterThan(80);
            if (borderHit) clipped++;
        }

        expect(clipped).toBe(0);
    });
});
