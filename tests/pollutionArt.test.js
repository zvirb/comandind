/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, Image } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { climatesOf } from "../src/data/matchArt.js";
import { GV131_3D_IDS } from "../scripts/art/hd/nature/gv131Catalog.mjs";
import {
    GV28_CATEGORIES,
    GV28_SPRITES,
    GV28_SPRITE_IDS,
    getGv28SpriteSpec
} from "../src/data/pollutionCatalog.js";
import { drawPollutionFrame } from "../scripts/art/pollutionArt.js";

const ROOT = process.cwd();
const SHARED_DIR = path.join(ROOT, "art/shared");
const GV131_3D_SET = new Set(GV131_3D_IDS);
const sheetCache = new Map();

function loadSheet(id) {
    if (!sheetCache.has(id)) {
        const img = new Image();
        img.src = fs.readFileSync(path.join(SHARED_DIR, id, "sheet.png"));
        sheetCache.set(id, img);
    }
    return sheetCache.get(id);
}

function renderFrame(id, spec, animation, frame = 0) {
    const [width, height] = spec.size;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (GV131_3D_SET.has(id)) {
        const row = Object.keys(spec.animations).indexOf(animation);
        ctx.drawImage(loadSheet(id), frame * width, row * height, width, height, 0, 0, width, height);
        return ctx.getImageData(0, 0, width, height).data;
    }
    const frames = spec.animations[animation].frames;
    drawPollutionFrame(ctx, id, {
        animation,
        frame,
        frames,
        width,
        height,
        facing: 0,
        facings: 1,
        angle: 0,
        layer: "base"
    });
    return ctx.getImageData(0, 0, width, height).data;
}

function statsOf(data, width, height) {
    let nonZero = 0;
    let maxAlpha = 0;
    let border2Max = 0;
    let brightBloodPx = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > 8) nonZero++;
            if (a > maxAlpha) maxAlpha = a;
            if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) {
                if (a > border2Max) border2Max = a;
            }
            // Guard against vivid crimson/blood pixels on people, fish, or beach sprites
            if (a > 120 && r > 175 && g < 55 && b < 55) {
                brightBloodPx++;
            }
        }
    }
    return {
        nonZero,
        coverage: nonZero / (width * height),
        maxAlpha: maxAlpha / 255,
        border2Max,
        brightBloodPx
    };
}

function diffPixels(a, b) {
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
        if (
            Math.abs(a[i] - b[i]) > 3
            || Math.abs(a[i + 1] - b[i + 1]) > 3
            || Math.abs(a[i + 2] - b[i + 2]) > 3
            || Math.abs(a[i + 3] - b[i + 3]) > 3
        ) {
            changed++;
        }
    }
    return changed;
}

describe("GV28: PL01–PL12 pollution and cleanup paired sprite sheets", () => {
    test("catalog covers every required category and asset without duplicates", () => {
        const grouped = GV28_CATEGORIES.flatMap((c) => c.sprites);
        expect(new Set(grouped).size).toBe(grouped.length);
        expect(grouped.sort()).toEqual([...GV28_SPRITE_IDS].sort());
        expect(GV28_SPRITE_IDS).toHaveLength(20);

        const required = [
            "n-poll-masked-walker",
            "n-poll-coughing-adult",
            "n-poll-hand-on-wall",
            "n-poll-washing-line",
            "n-poll-shutters",
            "n-poll-waiting-room",
            "n-poll-family-suitcases",
            "n-poll-filter-unit",
            "n-poll-tall-chimney",
            "n-poll-measuring-post",
            "n-poll-inspector",
            "n-poll-trees-decline",
            "n-poll-stone-figure",
            "n-poll-parked-vehicle-rust",
            "n-poll-coloured-river",
            "n-poll-oil-slick",
            "n-poll-dead-fish",
            "n-poll-floating-barrier",
            "n-poll-beach-cleanup",
            "n-poll-great-smog"
        ];
        for (const id of required) {
            expect(GV28_SPRITE_IDS).toContain(id);
        }
    });

    test("every folder has valid sprite.json, draw.js, shared climate routing, and lean footprint", () => {
        let totalRawPixels = 0;
        for (const spec of GV28_SPRITES) {
            const dir = path.join(SHARED_DIR, spec.id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(GV131_3D_SET.has(spec.id));
            expect(climatesOf(spec.id)).toBeNull();

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.size).toEqual([...spec.size]);
            expect(config.facings).toBe(1);
            expect(config.team).toBe(false);
            expect(config.animations[spec.pollutedAnim]).toBeDefined();
            expect(config.animations[spec.cleanAnim]).toBeDefined();

            const frames = expectedFrames(config);
            totalRawPixels += frames.length * config.size[0] * config.size[1];
        }
        // Keep raw unpacked area compact (< 1.5M px => well under 2 MB in atlas)
        expect(totalRawPixels).toBeLessThan(1_500_000);
    });

    test("every subject has strict 2 px zero-alpha border, distinct polluted vs clean states, and zero blood", () => {
        const sensitiveIds = new Set([
            "n-poll-masked-walker",
            "n-poll-coughing-adult",
            "n-poll-hand-on-wall",
            "n-poll-waiting-room",
            "n-poll-family-suitcases",
            "n-poll-dead-fish",
            "n-poll-beach-cleanup"
        ]);

        for (const spec of GV28_SPRITES) {
            const [w, h] = spec.size;
            const pollutedData = renderFrame(spec.id, spec, spec.pollutedAnim, 0);
            const cleanData = renderFrame(spec.id, spec, spec.cleanAnim, 0);
            const ps = statsOf(pollutedData, w, h);
            const cs = statsOf(cleanData, w, h);

            expect(ps.border2Max).toBe(0);
            expect(cs.border2Max).toBe(0);
            expect(ps.coverage).toBeGreaterThan(0.06);
            expect(cs.coverage).toBeGreaterThan(0.05);

            // Polluted and clean must be unmistakably distinct
            const changed = diffPixels(pollutedData, cleanData);
            expect(changed).toBeGreaterThan(Math.floor(w * h * 0.05));

            if (sensitiveIds.has(spec.id)) {
                expect(ps.brightBloodPx).toBe(0);
                expect(cs.brightBloodPx).toBe(0);
            }
        }
    });

    test("woods decline progresses cleanly across clean -> step1 -> step2 -> step3", () => {
        const spec = getGv28SpriteSpec("n-poll-trees-decline");
        const [w, h] = spec.size;
        const clean = renderFrame(spec.id, spec, "clean", 0);
        const step1 = renderFrame(spec.id, spec, "step1", 0);
        const step2 = renderFrame(spec.id, spec, "step2", 0);
        const step3 = renderFrame(spec.id, spec, "step3", 0);

        const cov0 = statsOf(clean, w, h).coverage;
        const cov1 = statsOf(step1, w, h).coverage;
        const cov2 = statsOf(step2, w, h).coverage;
        const cov3 = statsOf(step3, w, h).coverage;

        // Every consecutive step differs distinctly
        expect(diffPixels(clean, step1)).toBeGreaterThan(250);
        expect(diffPixels(step1, step2)).toBeGreaterThan(250);
        expect(diffPixels(step2, step3)).toBeGreaterThan(200);

        // Foliage visibly thins down to bare wood
        expect(cov0).toBeGreaterThan(cov2);
        expect(cov1).toBeGreaterThan(cov2);
        expect(cov2).toBeGreaterThan(cov3);
    });

    test("great smog overlay obeys DS16 §5 opacity cap <= 0.60 and clean air stays subtle", () => {
        const spec = getGv28SpriteSpec("n-poll-great-smog");
        const [w, h] = spec.size;
        for (let f = 0; f < spec.animations.polluted.frames; f++) {
            const p = statsOf(renderFrame(spec.id, spec, "polluted", f), w, h);
            expect(p.maxAlpha).toBeLessThanOrEqual(0.601);
            expect(p.maxAlpha).toBeGreaterThan(0.35);
            expect(p.border2Max).toBe(0);
        }
        const c = statsOf(renderFrame(spec.id, spec, "clean", 0), w, h);
        expect(c.maxAlpha).toBeLessThanOrEqual(0.16);
    });
});
