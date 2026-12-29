/**
 * Automated tests for GT12 Storyboard I campaign set-piece props under
 * `art/shared/n-story-*`.
 *
 * Verifies:
 *   - All 9 sprites exist with valid sprite.json (`team: false`), draw.js, no sheet.team.png
 *   - Every animation & facing renders non-empty pixels with 0 clipped border pixels (alpha > 2)
 *   - Truce Medical Tent has ZERO red-cross/red-crescent pixels and uses pale-blue + white
 *   - Station One `full-load` glows brighter cyan-white than `idle`
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { STORY_SETPIECE_SPECS } from "../scripts/art/hd/story-setpieces-catalog.mjs";

const IDS = STORY_SETPIECE_SPECS.map((s) => s.id);

describe("GT12 Storyboard I campaign set-piece props", () => {
    test("defines all 9 required campaign set-piece sprites with team: false", () => {
        expect(IDS).toHaveLength(9);
        for (const s of STORY_SETPIECE_SPECS) {
            expect(s.team).toBe(false);
        }
    });

    test.each(IDS)("%s renders all facings and states cleanly with 0 clipped borders (alpha > 2)", async (id) => {
        const dir = path.join(process.cwd(), "art/shared", id);
        expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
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
            const d = ctx.getImageData(0, 0, w, h).data;
            let opaque = 0;
            let edgeHit = false;
            for (let x = 0; x < w; x++) {
                if (d[x * 4 + 3] > 2 || d[((h - 1) * w + x) * 4 + 3] > 2) edgeHit = true;
            }
            for (let y = 0; y < h; y++) {
                if (d[y * w * 4 + 3] > 2 || d[(y * w + w - 1) * 4 + 3] > 2) edgeHit = true;
            }
            for (let i = 3; i < d.length; i += 4) {
                if (d[i] > 64) opaque++;
            }
            expect(opaque).toBeGreaterThan(80);
            if (edgeHit) clipped++;
        }
        expect(clipped).toBe(0);
    });

    test("truce medical tent has ZERO red-cross emblem pixels and uses pale-blue medical markings", async () => {
        const id = "n-story-truce-medical-tent";
        const dir = path.join(process.cwd(), "art/shared", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config } = normalizeSpriteConfig(raw);
        const { drawFrame } = await import(`../art/shared/${id}/draw.js`);
        const [w, h] = config.size;
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");

        let redPixels = 0;
        let paleBluePixels = 0;
        for (const { animation, facing, frame } of expectedFrames(config)) {
            ctx.clearRect(0, 0, w, h);
            drawFrame(ctx, { layer: "base", animation, facing, frame, width: w, height: h, facings: config.facings, frames: config.animations[animation].frames });
            const d = ctx.getImageData(0, 0, w, h).data;
            for (let i = 0; i < d.length; i += 4) {
                const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
                if (a < 128) continue;
                if (r > 170 && g < 75 && b < 75) redPixels++;
                if (b > r + 25 && g > r + 10 && b > 140) paleBluePixels++;
            }
        }
        expect(redPixels).toBe(0);
        expect(paleBluePixels).toBeGreaterThan(40);
    });

    test("Station One full-load glows brighter cyan-white than idle", async () => {
        const id = "n-story-station-one";
        const dir = path.join(process.cwd(), "art/shared", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config } = normalizeSpriteConfig(raw);
        const { drawFrame } = await import(`../art/shared/${id}/draw.js`);
        const [w, h] = config.size;
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");

        const measureCyanBrightness = (animation) => {
            ctx.clearRect(0, 0, w, h);
            drawFrame(ctx, { layer: "base", animation, facing: 0, frame: 0, width: w, height: h, facings: 1, frames: 4 });
            const d = ctx.getImageData(0, 0, w, h).data;
            let sum = 0;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] > 64) sum += (d[i + 1] + d[i + 2]) * 0.5;
            }
            return sum;
        };
        expect(measureCyanBrightness("full-load")).toBeGreaterThan(measureCyanBrightness("idle"));
    });
});
