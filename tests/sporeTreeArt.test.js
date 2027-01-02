/**
 * Focused automated tests for RA10 diseased, leafless 3D spore trees:
 *   1. All 3 climate sheets (`n-spore-tree-{temperate,desert,winter}`) exist with valid metadata.
 *   2. >= 4 distinct variants per climate, each with `idle` and `vent` looping animations.
 *   3. Zero clipped outer-border pixels (exact `rosterViewer.js` rule: border alpha <= 2).
 *   4. Zero green-dominant foliage pixels (bark is grey/brown/frost; veins/spores are pale blue).
 *   5. Venting frames carry drifting pale dust extending beyond idle frames.
 *   6. Legacy `art/shared/blossom-tree` stays completely intact.
 *   7. Deterministic variant selection by map position & M28 `StandingLayerSystem` integration.
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame as drawTemperate } from "../art/shared/n-spore-tree-temperate/draw.js";
import { drawFrame as drawDesert } from "../art/shared/n-spore-tree-desert/draw.js";
import { drawFrame as drawWinter } from "../art/shared/n-spore-tree-winter/draw.js";
import {
    SPORE_TREE_SPRITE_PREFIX,
    SPORE_TREE_VARIANT_COUNT,
    sporeTreeAnimationName,
    sporeTreeFrameState,
    sporeTreeVariantAt
} from "../src/rendering/sporeTreeRendering.js";

const CLIMATES = [
    ["temperate", drawTemperate],
    ["desert", drawDesert],
    ["winter", drawWinter]
];

function renderFrame(drawer, w, h, animation, frame, total) {
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");
    drawer(ctx, { animation, frame, frames: total, width: w, height: h });
    return ctx.getImageData(0, 0, w, h).data;
}

function analyzeFrame(data, w, h) {
    let opaque = 0;
    let visible = 0;
    let greenDominant = 0;
    let blueAccent = 0;
    let edgeHits = 0;
    let maxRightX = 0;

    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if ((x === 0 || x === w - 1 || y === 0 || y === h - 1) && a > 2) edgeHits++;
            if (a > 12) {
                visible++;
                if (x > maxRightX) maxRightX = x;
            }
            if (a > 90) {
                opaque++;
                // Strictly forbid green foliage pixels (distinct green hue, ignoring neutral grey bloom-over-sand anti-aliasing)
                if (g > r + 20 && g > b + 20) greenDominant++;
                // Pale blue Cherenkovite veins/spores
                if (b > r + 24 && b > 140) blueAccent++;
            }
        }
    }
    return { opaque, visible, greenDominant, blueAccent, edgeHits, maxRightX };
}

describe("RA10 spore tree 3D sheets", () => {
    test("preserves existing legacy blossom-tree art untouched", () => {
        const dir = path.join(process.cwd(), "art/shared/blossom-tree");
        expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
        expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        expect(raw.size).toEqual([64, 80]);
    });

    test.each(CLIMATES)("%s has 4 distinct leafless variants, blue veins, vent dust, 0 green foliage, 0 clipped cells", (climate, drawer) => {
        const id = `${SPORE_TREE_SPRITE_PREFIX}-${climate}`;
        const dir = path.join(process.cwd(), "art/shared", id);
        expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        const [w, h] = config.size;
        expect(w).toBe(160);
        expect(h).toBe(160);
        expect(config.facings).toBe(1);
        expect(config.team).toBe(false);

        // Must have >= 4 variants with both idle and vent animations
        for (let v = 0; v < SPORE_TREE_VARIANT_COUNT; v++) {
            expect(config.animations[sporeTreeAnimationName(v, "idle")]).toBeDefined();
            expect(config.animations[sporeTreeAnimationName(v, "vent")]).toBeDefined();
        }

        const frames = expectedFrames(config);
        expect(frames.length).toBeGreaterThanOrEqual(SPORE_TREE_VARIANT_COUNT * 8);

        for (const { animation, frame } of frames) {
            const total = config.animations[animation].frames;
            const pixels = renderFrame(drawer, w, h, animation, frame, total);
            const stats = analyzeFrame(pixels, w, h);
            expect(stats.edgeHits).toBe(0);
            expect(stats.opaque).toBeGreaterThan(280);
            expect(stats.greenDominant).toBe(0);
            expect(stats.blueAccent).toBeGreaterThan(8);
        }

        // Compare the 4 variants' idle frame 0 to ensure distinct silhouettes
        const variantBuffers = [];
        for (let v = 0; v < SPORE_TREE_VARIANT_COUNT; v++) {
            const anim = sporeTreeAnimationName(v, "idle");
            const buf = renderFrame(drawer, w, h, anim, 0, config.animations[anim].frames);
            variantBuffers.push(Buffer.from(buf));
        }
        for (let a = 0; a < variantBuffers.length; a++) {
            for (let b = a + 1; b < variantBuffers.length; b++) {
                expect(variantBuffers[a].equals(variantBuffers[b])).toBe(false);
            }
        }

        // Verify venting adds drifting dust pixels relative to idle for variant 0
        const idle0 = analyzeFrame(renderFrame(drawer, w, h, "v0-idle", 0, 4), w, h);
        const ventPeak = analyzeFrame(renderFrame(drawer, w, h, "v0-vent", 2, 6), w, h);
        expect(ventPeak.visible).toBeGreaterThan(idle0.visible);
    });
});

describe("RA10 deterministic selection & animation timing", () => {
    test("sporeTreeVariantAt is deterministic per tile and covers all 4 variants", () => {
        const seen = new Set();
        for (let y = 0; y < 24; y++) {
            for (let x = 0; x < 24; x++) {
                const v = sporeTreeVariantAt(x, y, SPORE_TREE_VARIANT_COUNT);
                expect(v).toBe(sporeTreeVariantAt(x, y, SPORE_TREE_VARIANT_COUNT));
                expect(v).toBeGreaterThanOrEqual(0);
                expect(v).toBeLessThan(SPORE_TREE_VARIANT_COUNT);
                seen.add(v);
            }
        }
        expect(seen.size).toBe(SPORE_TREE_VARIANT_COUNT);
    });

    test("sporeTreeFrameState cycles cleanly between idle and vent with per-tile phase offsets", () => {
        let sawIdle = false;
        let sawVent = false;
        for (let t = 0; t <= 8000; t += 200) {
            const st = sporeTreeFrameState({ tx: 10, ty: 20, timeMs: t });
            if (st.state === "idle") {
                sawIdle = true;
                expect(st.isVenting).toBe(false);
                expect(st.frame).toBeGreaterThanOrEqual(0);
                expect(st.frame).toBeLessThan(4);
            } else {
                sawVent = true;
                expect(st.isVenting).toBe(true);
                expect(st.frame).toBeGreaterThanOrEqual(0);
                expect(st.frame).toBeLessThan(6);
            }
        }
        expect(sawIdle).toBe(true);
        expect(sawVent).toBe(true);
    });
});
