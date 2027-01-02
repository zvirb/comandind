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
    FLOOD_BUILDING_STATES,
    FLOOD_CLIMATES,
    FLOOD_DEBRIS_ITEMS,
    FLOOD_DEPTHS,
    FLOOD_DEPTH_CONFIGS,
    FLOOD_DIKE_STATES,
    FLOOD_DIRECTIONS,
    FLOOD_DRAIN_STATES,
    FLOOD_EDGE_MASKS,
    FLOOD_RIPPLE_OBSTACLES,
    FLOOD_RIVER_STEPS,
    FLOOD_ROOF_WAVERS,
    FLOOD_TIMES_OF_DAY,
    FLOOD_WAVE_DIRECTIONS,
    GV73_GROUPS,
    GV73_SPRITES,
    GV73_SPRITE_IDS,
    getFloodTint
} from "../src/data/floodCatalog.js";
import { drawFloodFrame } from "../scripts/art/floodArt.js";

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

function renderFrame(id, spec, animation, frame) {
    const [width, height] = spec.size;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (GV131_3D_SET.has(id)) {
        const row = Object.keys(spec.animations).indexOf(animation);
        ctx.drawImage(loadSheet(id), frame * width, row * height, width, height, 0, 0, width, height);
        return ctx.getImageData(0, 0, width, height).data;
    }
    const frames = spec.animations[animation].frames;
    drawFloodFrame(ctx, id, {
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
    let sumAlpha = 0;
    let border2Max = 0;
    let sumR = 0;
    let sumB = 0;
    let weight = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > maxAlpha) maxAlpha = a;
            sumAlpha += a;
            if (a > 8) nonZero++;
            if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) {
                if (a > border2Max) border2Max = a;
            }
            if (a > 0) {
                sumR += r * a;
                sumB += b * a;
                weight += a;
            }
        }
    }
    return {
        coverage: nonZero / (width * height),
        maxAlpha: maxAlpha / 255,
        meanAlpha: sumAlpha / (width * height * 255),
        border2Max,
        meanR: weight ? sumR / weight : 0,
        meanB: weight ? sumB / weight : 0
    };
}

function meanAbsDelta(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i += 4) {
        sum += Math.abs(a[i] - b[i])
            + Math.abs(a[i + 1] - b[i + 1])
            + Math.abs(a[i + 2] - b[i + 2])
            + Math.abs(a[i + 3] - b[i + 3]);
    }
    return sum / a.length;
}

function diffPixels(a, b) {
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) > 2 || Math.abs(a[i + 1] - b[i + 1]) > 2 || Math.abs(a[i + 2] - b[i + 2]) > 2 || Math.abs(a[i + 3] - b[i + 3]) > 2) {
            changed++;
        }
    }
    return changed;
}

function tileEdgeDiff(data, width, height, side) {
    let sum = 0;
    const n = side === "h" ? height : width;
    for (let k = 0; k < n; k++) {
        const ai = side === "h" ? (k * width + (width - 1)) * 4 : ((height - 1) * width + k) * 4;
        const bi = side === "h" ? (k * width + 0) * 4 : (0 * width + k) * 4;
        const aa = data[ai + 3] / 255;
        const ba = data[bi + 3] / 255;
        sum += (Math.abs(aa - ba) * 255
            + Math.abs(data[ai] * aa - data[bi] * ba)
            + Math.abs(data[ai + 1] * aa - data[bi + 1] * ba)
            + Math.abs(data[ai + 2] * aa - data[bi + 2] * ba)) / 4;
    }
    return sum / n;
}

describe("GV73: Flood effects — rising brown water, driftwood, mud and dikes", () => {
    test("catalog covers every required depth, direction, step, prop, structure, climate and time of day", () => {
        const grouped = GV73_GROUPS.flatMap((g) => g.sprites);
        expect(new Set(grouped).size).toBe(grouped.length);
        expect(grouped.sort()).toEqual([...GV73_SPRITE_IDS].sort());

        expect(FLOOD_DEPTHS).toEqual(["shallow", "mid", "deep"]);
        expect(FLOOD_DIRECTIONS.map((d) => d.id)).toEqual(["n", "ne", "e", "se", "s", "sw", "w", "nw"]);
        expect(FLOOD_EDGE_MASKS).toHaveLength(14);
        expect(FLOOD_RIPPLE_OBSTACLES).toEqual(["wall", "tree", "vehicle"]);
        expect(FLOOD_RIVER_STEPS).toEqual(["step-1", "step-2", "step-3", "step-4"]);
        expect(FLOOD_DEBRIS_ITEMS).toEqual(["driftwood", "barrel", "hay-bale", "shed-roof", "empty-boat"]);
        expect(FLOOD_WAVE_DIRECTIONS).toEqual(["bore-n", "bore-e", "bore-s", "bore-w"]);
        expect(FLOOD_DRAIN_STATES).toEqual(["seep", "spout", "culvert"]);
        expect(FLOOD_ROOF_WAVERS).toEqual(["soldier-wave", "townspeople-wave", "family-lantern"]);
        expect(FLOOD_BUILDING_STATES).toEqual(["standing-water", "wet-line", "mud-after", "example-submerged", "example-mud"]);
        expect(FLOOD_DIKE_STATES).toEqual(["intact", "seep", "break", "pour"]);

        for (const depth of FLOOD_DEPTHS) {
            expect(FLOOD_DEPTH_CONFIGS[depth].maxAlpha).toBeLessThanOrEqual(0.65);
        }

        // All 3 climates × day/night tokens present & distinct
        const dayWater = new Set();
        for (const clim of FLOOD_CLIMATES) {
            const day = getFloodTint(clim, "day");
            const night = getFloodTint(clim, "night");
            expect(day.waterTint).toMatch(/^#[0-9A-F]{6}$/i);
            expect(night.ambientAlpha).toBeGreaterThan(day.ambientAlpha);
            expect(night.lanternAlpha).toBeGreaterThan(day.lanternAlpha);
            dayWater.add(day.waterTint);
        }
        expect(dayWater.size).toBe(3);
        expect(FLOOD_TIMES_OF_DAY).toEqual(["day", "night"]);
    });

    test("every n-flood-* folder has valid sprite.json, draw.js, shared climate routing and lean budget", () => {
        let totalRawPixels = 0;
        for (const spec of GV73_SPRITES) {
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

            const frameList = expectedFrames(config);
            totalRawPixels += frameList.length * config.size[0] * config.size[1];
        }
        // Keep raw footprint ultra-lean (< 1.1 Mpx total across all 10 flood sheets)
        expect(totalRawPixels).toBeLessThan(1_100_000);
    });

    test("brown flood water: 3 depths <= 0.65 alpha, 8 distinct seamless dirs, smooth looping", () => {
        const spec = GV73_SPRITES.find((s) => s.id === "n-flood-water");
        const [w, h] = spec.size;
        let prevAlpha = 0;

        for (const depth of FLOOD_DEPTHS) {
            const cfg = FLOOD_DEPTH_CONFIGS[depth];
            const f0 = renderFrame(spec.id, spec, `${depth}-e`, 0);
            const st = statsOf(f0, w, h);
            expect(st.maxAlpha).toBeLessThanOrEqual(cfg.maxAlpha + 0.008);
            expect(st.maxAlpha).toBeLessThanOrEqual(0.655);
            // Murky brown (R > B, never Cherenkovite blue)
            expect(st.meanR).toBeGreaterThan(st.meanB);
            expect(st.meanAlpha).toBeGreaterThan(prevAlpha);
            prevAlpha = st.meanAlpha;
        }

        // All 8 flow directions visually distinct & tile seamlessly horizontally & vertically
        const dirBufs = FLOOD_DIRECTIONS.map((d) => renderFrame(spec.id, spec, `mid-${d.id}`, 0));
        for (let i = 0; i < dirBufs.length; i++) {
            expect(tileEdgeDiff(dirBufs[i], w, h, "h")).toBeLessThan(18);
            expect(tileEdgeDiff(dirBufs[i], w, h, "v")).toBeLessThan(18);
            for (let j = i + 1; j < dirBufs.length; j++) {
                expect(diffPixels(dirBufs[i], dirBufs[j])).toBeGreaterThan(100);
            }
        }
    });

    test("freestanding sprites have clean 2 px borders, real motion and smooth loop wrap", () => {
        for (const spec of GV73_SPRITES) {
            const [w, h] = spec.size;
            for (const [animName, anim] of Object.entries(spec.animations)) {
                const bufs = [];
                for (let f = 0; f < anim.frames; f++) {
                    const data = renderFrame(spec.id, spec, animName, f);
                    const st = statsOf(data, w, h);
                    expect(st.coverage).toBeGreaterThan(0.02);
                    if (!spec.fullBleed) {
                        expect(st.border2Max).toBe(0);
                    }
                    bufs.push(data);
                }
                if (anim.frames > 1) {
                    const maxDiff = Math.max(...bufs.slice(1).map((b) => diffPixels(bufs[0], b)));
                    expect(maxDiff).toBeGreaterThan(0);

                    if (anim.loop && anim.frames >= 4) {
                        // Seamless loop check: wrap delta (last -> first) stays consistent with adjacent frames
                        const adjDeltas = [];
                        for (let f = 0; f < anim.frames - 1; f++) {
                            adjDeltas.push(meanAbsDelta(bufs[f], bufs[f + 1]));
                        }
                        const avgAdj = adjDeltas.reduce((s, v) => s + v, 0) / adjDeltas.length;
                        const wrapDelta = meanAbsDelta(bufs[anim.frames - 1], bufs[0]);
                        expect(wrapDelta).toBeLessThanOrEqual(Math.max(avgAdj * 2.1, 6));
                    }
                }
            }
        }
    });

    test("swelling river tiles seamlessly L<->R and grows across all 4 steps", () => {
        const spec = GV73_SPRITES.find((s) => s.id === "n-flood-river");
        const [w, h] = spec.size;
        let prevCov = 0;
        for (const step of FLOOD_RIVER_STEPS) {
            const buf = renderFrame(spec.id, spec, step, 0);
            const st = statsOf(buf, w, h);
            expect(tileEdgeDiff(buf, w, h, "h")).toBeLessThan(18);
            expect(st.coverage).toBeGreaterThan(prevCov);
            prevCov = st.coverage;
        }
    });

    test("debris items, drains, roof wavers, buildings and dike stages are visually distinct", () => {
        const checkDistinct = (id, anims) => {
            const spec = GV73_SPRITES.find((s) => s.id === id);
            const imgs = anims.map((a) => renderFrame(id, spec, a, 0));
            for (let i = 0; i < imgs.length; i++) {
                for (let j = i + 1; j < imgs.length; j++) {
                    expect(diffPixels(imgs[i], imgs[j])).toBeGreaterThan(50);
                }
            }
        };
        checkDistinct("n-flood-ripples", FLOOD_RIPPLE_OBSTACLES);
        checkDistinct("n-flood-debris", FLOOD_DEBRIS_ITEMS);
        checkDistinct("n-flood-wavefront", FLOOD_WAVE_DIRECTIONS);
        checkDistinct("n-flood-drain", FLOOD_DRAIN_STATES);
        checkDistinct("n-flood-roof-wavers", FLOOD_ROOF_WAVERS);
        checkDistinct("n-flood-building", FLOOD_BUILDING_STATES);
        checkDistinct("n-flood-dike", FLOOD_DIKE_STATES);
    });
});
