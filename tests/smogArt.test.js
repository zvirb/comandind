/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { climatesOf } from "../src/data/matchArt.js";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    SMOG_BANK_DRIFT_FRAMES,
    SMOG_BANK_MASKS,
    SMOG_BANK_TRANSITION_FRAMES,
    SMOG_CHIMNEY_FRAMES,
    SMOG_FRAME_BANK,
    SMOG_FRAME_CHIMNEY,
    SMOG_FRAME_GLOW,
    SMOG_GLOW_ANIMS,
    SMOG_GLOW_FRAMES,
    SMOG_SPRITE_IDS,
    SMOG_STEPS,
    SMOG_TIMES_OF_DAY,
    getSmogMapTint,
    getSmogStepConfig
} from "../src/data/smogCatalog.js";
import { SMOG_TIERS } from "../src/game/resources.js";
import { drawSmogBankTile, drawSmogChimneyPlume, drawSmogGlow } from "../scripts/art/smogEffects.js";

const ROOT = process.cwd();
const SHARED_DIR = path.join(ROOT, "art/shared");

function renderToData(width, height, drawFn) {
    const c = createCanvas(width, height);
    const ctx = c.getContext("2d");
    drawFn(ctx);
    return ctx.getImageData(0, 0, width, height).data;
}

function statsOf(data, width, height) {
    let maxAlpha = 0;
    let sumAlpha = 0;
    let nonZero = 0;
    let edgeMax = 0;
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
            sumAlpha += a;
            if (a > 8) nonZero++;
            if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
                if (a > edgeMax) edgeMax = a;
            }
            if (a > 0) {
                sumR += r * a;
                sumG += g * a;
                sumB += b * a;
                weight += a;
            }
        }
    }
    const px = width * height;
    return {
        maxAlpha: maxAlpha / 255,
        meanAlpha: sumAlpha / (px * 255),
        coverage: nonZero / px,
        edgeMax,
        meanR: weight ? sumR / weight : 0,
        meanG: weight ? sumG / weight : 0,
        meanB: weight ? sumB / weight : 0,
        meanLuma: weight ? (0.299 * sumR + 0.587 * sumG + 0.114 * sumB) / weight : 0
    };
}

function diffFrames(a, b) {
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) > 2 || Math.abs(a[i + 1] - b[i + 1]) > 2 || Math.abs(a[i + 3] - b[i + 3]) > 2) {
            diff++;
        }
    }
    return diff;
}

function edgeDiff(a, b, size, side) {
    let sum = 0;
    for (let k = 0; k < size; k++) {
        const ai = side === "h" ? (k * size + (size - 1)) * 4 : ((size - 1) * size + k) * 4;
        const bi = side === "h" ? (k * size + 0) * 4 : (0 * size + k) * 4;
        // Compare alpha + premultiplied brightness difference along the seam
        const aa = a[ai + 3] / 255;
        const ba = b[bi + 3] / 255;
        const dA = Math.abs(aa - ba) * 255;
        const dR = Math.abs(a[ai] * aa - b[bi] * ba);
        const dG = Math.abs(a[ai + 1] * aa - b[bi + 1] * ba);
        const dB = Math.abs(a[ai + 2] * aa - b[bi + 2] * ba);
        sum += (dA + dR + dG + dB) / 4;
    }
    return sum / size;
}

describe("GV17: smog effects catalog & sprite sheets (London, Dec 1952)", () => {
    test("smogCatalog defines 4 steps aligned with SMOG_TIERS, DS16 caps, and map tints", () => {
        expect(SMOG_STEPS).toHaveLength(4);
        expect(SMOG_SPRITE_IDS).toEqual([
            "n-smog-chimney",
            "n-smog-bank-1",
            "n-smog-bank-2",
            "n-smog-bank-3",
            "n-smog-bank-4",
            "n-smog-glow"
        ]);
        for (let i = 0; i < 4; i++) {
            const cfg = SMOG_STEPS[i];
            expect(cfg.step).toBe(i + 1);
            expect(cfg.tierId).toBe(SMOG_TIERS[i].id);
            expect(cfg.min).toBe(SMOG_TIERS[i].min);
            expect(cfg.max).toBe(SMOG_TIERS[i].max);
            expect(cfg.bankMaxAlpha).toBeLessThanOrEqual(0.60);
            expect(cfg.plumeMaxAlpha).toBeLessThanOrEqual(0.60);
            for (const tod of SMOG_TIMES_OF_DAY) {
                const tint = getSmogMapTint(cfg.step, tod);
                expect(tint.color).toMatch(/^#[0-9A-F]{6}$/i);
                expect(tint.alpha).toBeGreaterThan(0);
                expect(tint.alpha).toBeLessThanOrEqual(0.24);
            }
            if (i > 0) {
                expect(cfg.bankMaxAlpha).toBeGreaterThan(SMOG_STEPS[i - 1].bankMaxAlpha);
                expect(cfg.plumeMaxAlpha).toBeGreaterThan(SMOG_STEPS[i - 1].plumeMaxAlpha);
            }
        }
        // EC32: lamps reach half as far at thickest smog step
        expect(SMOG_STEPS[3].lampHaloScale).toBe(0.5);
        expect(getSmogStepConfig(0, { isPollution: true }).step).toBe(1);
        expect(getSmogStepConfig(45, { isPollution: true }).step).toBe(2);
        expect(getSmogStepConfig(72, { isPollution: true }).step).toBe(3);
        expect(getSmogStepConfig(99, { isPollution: true }).step).toBe(4);
    });

    test("all 6 n-smog-* folders have valid sprite.json, draw.js, and shared climate routing", () => {
        for (const id of SMOG_SPRITE_IDS) {
            const dir = path.join(SHARED_DIR, id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(climatesOf(id)).toBeNull();

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.facings).toBe(1);
            expect(config.team).toBe(false);
            expect(expectedFrames(config).length).toBeGreaterThan(0);

            if (id === "n-smog-chimney") {
                expect(config.size).toEqual(SMOG_FRAME_CHIMNEY);
                expect(Object.keys(config.animations)).toEqual(["plume-1", "plume-2", "plume-3", "plume-4"]);
            } else if (id.startsWith("n-smog-bank-")) {
                expect(config.size).toEqual([SMOG_FRAME_BANK, SMOG_FRAME_BANK]);
                for (const m of SMOG_BANK_MASKS) {
                    expect(config.animations[`m${m}`]).toEqual({ frames: SMOG_BANK_DRIFT_FRAMES, fps: 4, loop: true });
                }
                expect(config.animations.gather.frames).toBe(SMOG_BANK_TRANSITION_FRAMES);
                expect(config.animations.thin.frames).toBe(SMOG_BANK_TRANSITION_FRAMES);
            } else if (id === "n-smog-glow") {
                expect(config.size).toEqual([SMOG_FRAME_GLOW, SMOG_FRAME_GLOW]);
                for (const spec of SMOG_GLOW_ANIMS) {
                    expect(config.animations[spec.name].frames).toBe(SMOG_GLOW_FRAMES);
                }
            }
        }
    });

    test("chimney smoke plumes: 4 rising strengths, capped <= 0.60, zero clipped pixels, animated", () => {
        const [w, h] = SMOG_FRAME_CHIMNEY;
        let prevMean = 0;
        let prevLuma = 255;

        for (const cfg of SMOG_STEPS) {
            const frames = [];
            for (let f = 0; f < SMOG_CHIMNEY_FRAMES; f++) {
                const data = renderToData(w, h, (ctx) => drawSmogChimneyPlume(ctx, {
                    animation: cfg.chimneyAnim,
                    frame: f,
                    frames: SMOG_CHIMNEY_FRAMES,
                    width: w,
                    height: h
                }));
                const st = statsOf(data, w, h);
                expect(st.edgeMax).toBe(0);
                expect(st.maxAlpha).toBeLessThanOrEqual(cfg.plumeMaxAlpha + 0.005);
                expect(st.maxAlpha).toBeLessThanOrEqual(0.605);
                expect(st.coverage).toBeGreaterThan(0.08);
                // Warm grey-brown / yellow-brown (never crystal blue or neon green)
                expect(st.meanR).toBeGreaterThanOrEqual(st.meanB);
                frames.push({ data, st });
            }
            expect(diffFrames(frames[0].data, frames[2].data)).toBeGreaterThan(100);
            expect(frames[0].st.meanAlpha).toBeGreaterThan(prevMean);
            expect(frames[0].st.meanLuma).toBeLessThan(prevLuma);
            prevMean = frames[0].st.meanAlpha;
            prevLuma = frames[0].st.meanLuma;
        }
    });

    test("smog banks: 4 densities, dark soot at step 4, gather/thin transitions, seamless 128 Wang pairs", () => {
        let prevMean = 0;
        let prevLuma = 255;

        for (const cfg of SMOG_STEPS) {
            const m15 = renderToData(SMOG_FRAME_BANK, SMOG_FRAME_BANK, (ctx) => drawSmogBankTile(ctx, cfg.step, {
                animation: "m15",
                frame: 0,
                frames: SMOG_BANK_DRIFT_FRAMES,
                width: SMOG_FRAME_BANK,
                height: SMOG_FRAME_BANK
            }));
            const st = statsOf(m15, SMOG_FRAME_BANK, SMOG_FRAME_BANK);
            expect(st.maxAlpha).toBeLessThanOrEqual(cfg.bankMaxAlpha + 0.005);
            expect(st.maxAlpha).toBeLessThanOrEqual(0.605);
            expect(st.meanAlpha).toBeGreaterThan(prevMean);
            expect(st.meanLuma).toBeLessThan(prevLuma);
            // Yellow-brown / grey-brown progression (R > B, zero Cherenkovite blue dominance)
            expect(st.meanR).toBeGreaterThan(st.meanB);
            prevMean = st.meanAlpha;
            prevLuma = st.meanLuma;

            // Drift animation produces distinct frames
            const m15Next = renderToData(SMOG_FRAME_BANK, SMOG_FRAME_BANK, (ctx) => drawSmogBankTile(ctx, cfg.step, {
                animation: "m15",
                frame: 1,
                frames: SMOG_BANK_DRIFT_FRAMES,
                width: SMOG_FRAME_BANK,
                height: SMOG_FRAME_BANK
            }));
            expect(diffFrames(m15, m15Next)).toBeGreaterThan(200);

            // Gather ramps UP and Thin ramps DOWN
            const g0 = statsOf(renderToData(SMOG_FRAME_BANK, SMOG_FRAME_BANK, (ctx) => drawSmogBankTile(ctx, cfg.step, {
                animation: "gather", frame: 0, frames: SMOG_BANK_TRANSITION_FRAMES, width: SMOG_FRAME_BANK, height: SMOG_FRAME_BANK
            })), SMOG_FRAME_BANK, SMOG_FRAME_BANK);
            const g5 = statsOf(renderToData(SMOG_FRAME_BANK, SMOG_FRAME_BANK, (ctx) => drawSmogBankTile(ctx, cfg.step, {
                animation: "gather", frame: 5, frames: SMOG_BANK_TRANSITION_FRAMES, width: SMOG_FRAME_BANK, height: SMOG_FRAME_BANK
            })), SMOG_FRAME_BANK, SMOG_FRAME_BANK);
            expect(g5.meanAlpha).toBeGreaterThan(g0.meanAlpha * 3);

            const t0 = statsOf(renderToData(SMOG_FRAME_BANK, SMOG_FRAME_BANK, (ctx) => drawSmogBankTile(ctx, cfg.step, {
                animation: "thin", frame: 0, frames: SMOG_BANK_TRANSITION_FRAMES, width: SMOG_FRAME_BANK, height: SMOG_FRAME_BANK
            })), SMOG_FRAME_BANK, SMOG_FRAME_BANK);
            const t5 = statsOf(renderToData(SMOG_FRAME_BANK, SMOG_FRAME_BANK, (ctx) => drawSmogBankTile(ctx, cfg.step, {
                animation: "thin", frame: 5, frames: SMOG_BANK_TRANSITION_FRAMES, width: SMOG_FRAME_BANK, height: SMOG_FRAME_BANK
            })), SMOG_FRAME_BANK, SMOG_FRAME_BANK);
            expect(t0.meanAlpha).toBeGreaterThan(t5.meanAlpha * 3);
        }

        // Exhaustive 128 matching Wang edge pairs on Step 4 (thickest smog)
        const tiles = new Map();
        for (const m of SMOG_BANK_MASKS) {
            tiles.set(m, renderToData(SMOG_FRAME_BANK, SMOG_FRAME_BANK, (ctx) => drawSmogBankTile(ctx, 4, {
                animation: `m${m}`,
                frame: 0,
                frames: SMOG_BANK_DRIFT_FRAMES,
                width: SMOG_FRAME_BANK,
                height: SMOG_FRAME_BANK
            })));
        }
        // Check zero spill on all-zero sides of m1 (TL corner only -> E & S borders empty)
        const m1 = tiles.get(1);
        for (let i = 0; i < SMOG_FRAME_BANK; i++) {
            expect(m1[(i * SMOG_FRAME_BANK + (SMOG_FRAME_BANK - 1)) * 4 + 3]).toBe(0);
            expect(m1[((SMOG_FRAME_BANK - 1) * SMOG_FRAME_BANK + i) * 4 + 3]).toBe(0);
        }

        let maxSeam = 0;
        for (const a of SMOG_BANK_MASKS) {
            for (const b of SMOG_BANK_MASKS) {
                const aTR = (a >> 1) & 1, aBR = (a >> 2) & 1, aBL = (a >> 3) & 1;
                const bTL = b & 1, bTR = (b >> 1) & 1, bBL = (b >> 3) & 1;
                if (aTR === bTL && aBR === bBL) {
                    maxSeam = Math.max(maxSeam, edgeDiff(tiles.get(a), tiles.get(b), SMOG_FRAME_BANK, "h"));
                }
                if (aBL === bTL && aBR === bTR) {
                    maxSeam = Math.max(maxSeam, edgeDiff(tiles.get(a), tiles.get(b), SMOG_FRAME_BANK, "v"));
                }
            }
        }
        expect(maxSeam).toBeLessThan(6.5);
    });

    test("day/dusk/night lamp halos & dull fire glows stay inside frame and scale with time of day", () => {
        const lampAlpha = {};
        const fireAlpha = {};
        for (const spec of SMOG_GLOW_ANIMS) {
            const f0 = renderToData(SMOG_FRAME_GLOW, SMOG_FRAME_GLOW, (ctx) => drawSmogGlow(ctx, {
                animation: spec.name,
                frame: 0,
                frames: SMOG_GLOW_FRAMES,
                width: SMOG_FRAME_GLOW,
                height: SMOG_FRAME_GLOW
            }));
            const f1 = renderToData(SMOG_FRAME_GLOW, SMOG_FRAME_GLOW, (ctx) => drawSmogGlow(ctx, {
                animation: spec.name,
                frame: 1,
                frames: SMOG_GLOW_FRAMES,
                width: SMOG_FRAME_GLOW,
                height: SMOG_FRAME_GLOW
            }));
            const st = statsOf(f0, SMOG_FRAME_GLOW, SMOG_FRAME_GLOW);
            expect(st.edgeMax).toBe(0);
            expect(st.coverage).toBeGreaterThan(0.05);
            // Warm tungsten / dull ember hues (never blue or neon green)
            expect(st.meanR).toBeGreaterThan(st.meanG);
            expect(st.meanG).toBeGreaterThan(st.meanB);
            expect(diffFrames(f0, f1)).toBeGreaterThan(20);
            if (spec.kind === "lamp") lampAlpha[spec.timeOfDay] = st.meanAlpha;
            else fireAlpha[spec.timeOfDay] = st.meanAlpha;
        }
        expect(lampAlpha.night).toBeGreaterThan(lampAlpha.dusk);
        expect(lampAlpha.dusk).toBeGreaterThan(lampAlpha.day);
        expect(fireAlpha.night).toBeGreaterThan(fireAlpha.dusk);
        expect(fireAlpha.dusk).toBeGreaterThan(fireAlpha.day);
    });
});
