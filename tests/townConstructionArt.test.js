/**
 * GV47 — Verification for all 20 1950s towns-under-construction sprites
 * under `art/shared/n-build-<id>/`.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { TOWN_CONSTRUCTION_SPECS } from "../scripts/art/hd/town-construction-catalog.mjs";

describe("GV47 1950s towns under construction", () => {
    test("catalog defines all 20 construction sprites with team: false", () => {
        expect(TOWN_CONSTRUCTION_SPECS).toHaveLength(20);
        for (const spec of TOWN_CONSTRUCTION_SPECS) {
            expect(spec.team).toBe(false);
        }
    });

    test.each(TOWN_CONSTRUCTION_SPECS.map((s) => s.id))(
        "%s renders all facings and frames cleanly with 0 clipped borders and no team mask",
        async (id) => {
            const dir = path.join(process.cwd(), "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(false);

            const { drawFrame } = await import(`../art/shared/${id}/draw.js`);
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
                let hit = false;
                for (let y = 0; y < h; y++) {
                    for (let x = 0; x < w; x++) {
                        const a = data[(y * w + x) * 4 + 3];
                        if (a > 64) opaque++;
                        if (a > 128 && (x === 0 || x === w - 1 || y === 0 || y === h - 1)) hit = true;
                    }
                }
                expect(opaque).toBeGreaterThan(20);
                if (hit) clipped++;
            }
            expect(clipped).toBe(0);
        }
    );
});
