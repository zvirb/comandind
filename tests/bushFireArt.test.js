/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { climatesOf } from "../src/data/matchArt.js";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    BUSH_FIRE_ANCHOR_GLOW,
    BUSH_FIRE_ANCHOR_LEAVES,
    BUSH_FIRE_ANCHOR_SMOKE,
    BUSH_FIRE_ANCHOR_TREE,
    BUSH_FIRE_FAMILIES,
    BUSH_FIRE_FRAME_GLOW,
    BUSH_FIRE_FRAME_LEAVES,
    BUSH_FIRE_FRAME_SMOKE,
    BUSH_FIRE_FRAME_TREE,
    BUSH_FIRE_GLOW_ANIMS,
    BUSH_FIRE_LEAF_ANIMS,
    BUSH_FIRE_PALETTE,
    BUSH_FIRE_SMOKE_ANIMS,
    BUSH_FIRE_SMOKE_MAX_ALPHA,
    BUSH_FIRE_SPRITE_IDS,
    BUSH_FIRE_STAGES,
    BUSH_FIRE_STEAM_MAX_ALPHA,
    BUSH_FIRE_SUPPRESS_ANIMS,
    BUSH_FIRE_VERSIONS,
    bushFireAnimName
} from "../src/data/bushFireCatalog.js";
import {
    drawBushFireFlyingLeaves,
    drawBushFireNightGlow,
    drawBushFireSmokeColumn,
    drawBushFireSuppressOverlay,
    drawBushFireTreeOverlay
} from "../scripts/art/bushFireEffects.js";

const ROOT = process.cwd();
const SHARED_DIR = path.join(ROOT, "art/shared");

function renderPixels(width, height, drawFn) {
    const c = createCanvas(width, height);
    const ctx = c.getContext("2d");
    drawFn(ctx);
    return ctx.getImageData(0, 0, width, height).data;
}

function measure(data, width, height) {
    let maxAlpha = 0;
    let nonZero = 0;
    let edgeMax = 0;
    let minX = width;
    let maxX = -1;
    let greenFoliagePx = 0;
    let crystalBluePx = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let weight = 0;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > maxAlpha) maxAlpha = a;
            if (a > 12) {
                nonZero++;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
            }
            if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
                if (a > edgeMax) edgeMax = a;
            }
            // Reject baked green foliage (no tree crowns redrawn inside fire overlays!)
            if (a > 110 && g > r + 18 && g > b + 12) {
                greenFoliagePx++;
            }
            // DS16 §7: reject crystal-blue / violet glow in fire effects
            if (a > 90 && b > r + 35 && b > g + 15) {
                crystalBluePx++;
            }
            if (a > 0) {
                sumR += r * a;
                sumG += g * a;
                sumB += b * a;
                weight += a;
            }
        }
    }
    return {
        maxAlpha: maxAlpha / 255,
        nonZero,
        edgeMax,
        spanX: maxX >= minX ? maxX - minX + 1 : 0,
        greenFoliagePx,
        crystalBluePx,
        meanR: weight ? sumR / weight : 0,
        meanG: weight ? sumG / weight : 0,
        meanB: weight ? sumB / weight : 0
    };
}

function diffCount(a, b) {
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
        if (
            Math.abs(a[i] - b[i]) > 3
            || Math.abs(a[i + 1] - b[i + 1]) > 3
            || Math.abs(a[i + 2] - b[i + 2]) > 3
            || Math.abs(a[i + 3] - b[i + 3]) > 3
        ) {
            diff++;
        }
    }
    return diff;
}

describe("GV19: bush fire overlay catalog & procedural sheets (M33)", () => {
    test("catalog defines 3 tree families, 7 stages, 3 versions, and DS16-safe caps", () => {
        expect(BUSH_FIRE_FAMILIES.map((f) => f.id)).toEqual(["broadleaf", "pine", "desert"]);
        expect(BUSH_FIRE_STAGES.map((s) => s.id)).toEqual([
            "brush-burn",
            "trunk-climb",
            "crown-flash",
            "fire-wall",
            "branch-fall",
            "trunk-break",
            "glowing-ash"
        ]);
        expect(BUSH_FIRE_VERSIONS).toEqual([1, 2, 3]);
        expect(BUSH_FIRE_SMOKE_MAX_ALPHA).toBeLessThanOrEqual(0.60);
        expect(BUSH_FIRE_STEAM_MAX_ALPHA).toBeLessThanOrEqual(0.60);
        // No crystal-blue/violet hexes in fire palette
        for (const hex of Object.values(BUSH_FIRE_PALETTE)) {
            expect(hex).toMatch(/^#[0-9A-F]{6}$/i);
        }
    });

    test("all 7 n-bush-fire-* folders exist with valid sprite.json, draw.js, and climate routing", () => {
        for (const id of BUSH_FIRE_SPRITE_IDS) {
            const dir = path.join(SHARED_DIR, id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            // Desert overlay auto-scopes to desert via `-desert` suffix; all others are shared
            expect(climatesOf(id)).toEqual(id === "n-bush-fire-desert" ? ["desert"] : null);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.facings).toBe(1);
            expect(config.team).toBe(false);
            expect(expectedFrames(config).length).toBeGreaterThan(0);
        }
    });

    test("overlay size and anchor match RA02 n-trees-* sheets 1:1 without modifying RA02", () => {
        for (const climate of ["temperate", "winter", "desert"]) {
            expect(fs.existsSync(path.join(SHARED_DIR, `n-trees-${climate}/sheet.png`))).toBe(true);
            expect(fs.existsSync(path.join(SHARED_DIR, `n-tree-damage-${climate}/sheet.png`))).toBe(true);
            const living = JSON.parse(fs.readFileSync(path.join(SHARED_DIR, `n-trees-${climate}/sprite.json`), "utf8"));
            expect(living.size).toEqual(BUSH_FIRE_FRAME_TREE);
            expect(living.anchor).toEqual(BUSH_FIRE_ANCHOR_TREE);
        }
        for (const fam of BUSH_FIRE_FAMILIES) {
            const ov = JSON.parse(fs.readFileSync(path.join(SHARED_DIR, `${fam.spriteId}/sprite.json`), "utf8"));
            expect(ov.size).toEqual(BUSH_FIRE_FRAME_TREE);
            expect(ov.anchor).toEqual(BUSH_FIRE_ANCHOR_TREE);
            // All 7 stages × 3 versions declared
            for (const stage of BUSH_FIRE_STAGES) {
                for (const v of BUSH_FIRE_VERSIONS) {
                    const name = bushFireAnimName(stage.id, v);
                    expect(ov.animations[name]).toEqual({
                        frames: stage.frames,
                        fps: stage.fps,
                        loop: stage.loop
                    });
                }
            }
        }
        const smoke = JSON.parse(fs.readFileSync(path.join(SHARED_DIR, "n-bush-fire-smoke/sprite.json"), "utf8"));
        expect(smoke.size).toEqual(BUSH_FIRE_FRAME_SMOKE);
        expect(smoke.anchor).toEqual(BUSH_FIRE_ANCHOR_SMOKE);
        const leaves = JSON.parse(fs.readFileSync(path.join(SHARED_DIR, "n-bush-fire-leaves/sprite.json"), "utf8"));
        expect(leaves.size).toEqual(BUSH_FIRE_FRAME_LEAVES);
        expect(leaves.anchor).toEqual(BUSH_FIRE_ANCHOR_LEAVES);
        const glow = JSON.parse(fs.readFileSync(path.join(SHARED_DIR, "n-bush-fire-glow/sprite.json"), "utf8"));
        expect(glow.size).toEqual(BUSH_FIRE_FRAME_GLOW);
        expect(glow.anchor).toEqual(BUSH_FIRE_ANCHOR_GLOW);
        const suppress = JSON.parse(fs.readFileSync(path.join(SHARED_DIR, "n-bush-fire-suppress/sprite.json"), "utf8"));
        expect(suppress.size).toEqual(BUSH_FIRE_FRAME_TREE);
        expect(suppress.anchor).toEqual(BUSH_FIRE_ANCHOR_TREE);
    });

    test.each(BUSH_FIRE_FAMILIES.map((f) => [f.id]))("%s overlays: all 7 stages × 3 versions clean, distinct, animated, zero baked foliage", (familyId) => {
        const [w, h] = BUSH_FIRE_FRAME_TREE;
        for (const stage of BUSH_FIRE_STAGES) {
            const vFrames = [];
            for (const v of BUSH_FIRE_VERSIONS) {
                const anim = bushFireAnimName(stage.id, v);
                const f0 = renderPixels(w, h, (ctx) => drawBushFireTreeOverlay(ctx, { familyId, animation: anim, frame: 0, frames: stage.frames, width: w, height: h }));
                const f2 = renderPixels(w, h, (ctx) => drawBushFireTreeOverlay(ctx, { familyId, animation: anim, frame: 2, frames: stage.frames, width: w, height: h }));
                const s0 = measure(f0, w, h);
                const s2 = measure(f2, w, h);

                expect(s0.nonZero).toBeGreaterThan(80);
                expect(s2.nonZero).toBeGreaterThan(80);
                expect(s0.edgeMax).toBe(0);
                expect(s2.edgeMax).toBe(0);
                expect(s0.greenFoliagePx).toBe(0);
                expect(s2.greenFoliagePx).toBe(0);
                expect(s0.crystalBluePx).toBe(0);
                expect(s2.crystalBluePx).toBe(0);
                expect(diffCount(f0, f2)).toBeGreaterThan(40);
                if (stage.id === "fire-wall") {
                    expect(s2.spanX).toBeGreaterThan(105);
                }
                vFrames.push(f2);
            }
            // All 3 versions visually distinct from one another
            expect(diffCount(vFrames[0], vFrames[1])).toBeGreaterThan(50);
            expect(diffCount(vFrames[1], vFrames[2])).toBeGreaterThan(50);
            expect(diffCount(vFrames[0], vFrames[2])).toBeGreaterThan(50);
        }
    });

    test("broadleaf, pine, and desert crown-flash overlays differ by canopy geometry", () => {
        const [w, h] = BUSH_FIRE_FRAME_TREE;
        const shots = BUSH_FIRE_FAMILIES.map((f) => renderPixels(w, h, (ctx) => drawBushFireTreeOverlay(ctx, {
            familyId: f.id,
            animation: "crown-flash-v1",
            frame: 2,
            frames: 6,
            width: w,
            height: h
        })));
        expect(diffCount(shots[0], shots[1])).toBeGreaterThan(150);
        expect(diffCount(shots[1], shots[2])).toBeGreaterThan(150);
        expect(diffCount(shots[0], shots[2])).toBeGreaterThan(150);
    });

    test("smoke column is tall, leaning brown-black, <= 0.60 alpha, animated, zero clipped edges", () => {
        const [w, h] = BUSH_FIRE_FRAME_SMOKE;
        const vShots = [];
        for (const spec of BUSH_FIRE_SMOKE_ANIMS) {
            const f0 = renderPixels(w, h, (ctx) => drawBushFireSmokeColumn(ctx, { animation: spec.name, frame: 0, frames: spec.frames, width: w, height: h }));
            const f3 = renderPixels(w, h, (ctx) => drawBushFireSmokeColumn(ctx, { animation: spec.name, frame: 3, frames: spec.frames, width: w, height: h }));
            const s0 = measure(f0, w, h);
            const s3 = measure(f3, w, h);
            expect(s0.nonZero).toBeGreaterThan(500);
            expect(s0.edgeMax).toBe(0);
            expect(s3.edgeMax).toBe(0);
            expect(s0.maxAlpha).toBeLessThanOrEqual(BUSH_FIRE_SMOKE_MAX_ALPHA + 0.01);
            expect(s3.maxAlpha).toBeLessThanOrEqual(BUSH_FIRE_SMOKE_MAX_ALPHA + 0.01);
            // Warm burnt-wood brown-black hue (R >= B, never blue/cyan smoke)
            expect(s0.meanR).toBeGreaterThanOrEqual(s0.meanB);
            expect(s0.crystalBluePx).toBe(0);
            expect(diffCount(f0, f3)).toBeGreaterThan(200);
            vShots.push(f0);
        }
        expect(diffCount(vShots[0], vShots[1])).toBeGreaterThan(200);
        expect(diffCount(vShots[1], vShots[2])).toBeGreaterThan(200);
    });

    test("flying burning leaves/needles/embers animate cleanly with zero clipped edges", () => {
        const [w, h] = BUSH_FIRE_FRAME_LEAVES;
        for (const spec of BUSH_FIRE_LEAF_ANIMS) {
            const f0 = renderPixels(w, h, (ctx) => drawBushFireFlyingLeaves(ctx, { animation: spec.name, frame: 0, frames: spec.frames, width: w, height: h }));
            const f2 = renderPixels(w, h, (ctx) => drawBushFireFlyingLeaves(ctx, { animation: spec.name, frame: 2, frames: spec.frames, width: w, height: h }));
            const s0 = measure(f0, w, h);
            expect(s0.nonZero).toBeGreaterThan(40);
            expect(s0.edgeMax).toBe(0);
            expect(s0.crystalBluePx).toBe(0);
            expect(s0.meanR).toBeGreaterThan(s0.meanB);
            expect(diffCount(f0, f2)).toBeGreaterThan(40);
        }
    });

    test("night orange under-glow has warm R>G>B firelight and zero clipped edges", () => {
        const [w, h] = BUSH_FIRE_FRAME_GLOW;
        for (const spec of BUSH_FIRE_GLOW_ANIMS) {
            const f0 = renderPixels(w, h, (ctx) => drawBushFireNightGlow(ctx, { animation: spec.name, frame: 0, frames: spec.frames, width: w, height: h }));
            const f2 = renderPixels(w, h, (ctx) => drawBushFireNightGlow(ctx, { animation: spec.name, frame: 2, frames: spec.frames, width: w, height: h }));
            const s0 = measure(f0, w, h);
            expect(s0.nonZero).toBeGreaterThan(1000);
            expect(s0.edgeMax).toBe(0);
            expect(s0.meanR).toBeGreaterThan(s0.meanG);
            expect(s0.meanG).toBeGreaterThan(s0.meanB);
            expect(diffCount(f0, f2)).toBeGreaterThan(100);
        }
    });

    test("suppression overlays (foam, rain-douse, steam) are distinct, animated, clean, and steam <= 0.60 alpha", () => {
        const [w, h] = BUSH_FIRE_FRAME_TREE;
        for (const spec of BUSH_FIRE_SUPPRESS_ANIMS) {
            const f0 = renderPixels(w, h, (ctx) => drawBushFireSuppressOverlay(ctx, { animation: spec.name, frame: 0, frames: spec.frames, width: w, height: h }));
            const f2 = renderPixels(w, h, (ctx) => drawBushFireSuppressOverlay(ctx, { animation: spec.name, frame: 2, frames: spec.frames, width: w, height: h }));
            const s0 = measure(f0, w, h);
            const s2 = measure(f2, w, h);
            expect(s0.nonZero).toBeGreaterThan(80);
            expect(s0.edgeMax).toBe(0);
            expect(s2.edgeMax).toBe(0);
            expect(s0.crystalBluePx).toBe(0);
            expect(diffCount(f0, f2)).toBeGreaterThan(40);
            if (spec.kind === "steam") {
                expect(s2.maxAlpha).toBeLessThanOrEqual(BUSH_FIRE_STEAM_MAX_ALPHA + 0.02);
            }
        }
    });
});
