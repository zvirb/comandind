/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { climatesOf } from "../src/data/matchArt.js";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    GRASS_FIRE_BEATER_ANIMS,
    GRASS_FIRE_BEATER_FRAMES,
    GRASS_FIRE_CORNERS,
    GRASS_FIRE_ENDS,
    GRASS_FIRE_FUELS,
    GRASS_FIRE_FUEL_PROFILES,
    GRASS_FIRE_FX_ANIMS,
    GRASS_FIRE_FX_FRAMES,
    GRASS_FIRE_LIGHT_ANIMS,
    GRASS_FIRE_LIGHT_FRAMES,
    GRASS_FIRE_LIGHT_SIZE,
    GRASS_FIRE_LOOP_FRAMES,
    GRASS_FIRE_SMOKE_MAX_ALPHA,
    GRASS_FIRE_SPRITE_IDS,
    GRASS_FIRE_STAGE_ANIMS,
    GRASS_FIRE_STAGE_FRAMES,
    GRASS_FIRE_TILE_SIZE,
    GRASS_FIRE_VERSIONS,
    GRASS_FIRE_WIND_DIRS,
    buildFuelAnimationsSpec
} from "../src/data/grassFireCatalog.js";
import {
    drawGrassFireBeaterFrame,
    drawGrassFireFuelFrame,
    drawGrassFireFxFrame,
    drawGrassFireLightFrame
} from "../scripts/art/grassFireEffects.js";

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

function diffPixels(a, b, threshold = 4) {
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
        if (
            Math.abs(a[i] - b[i]) > threshold
            || Math.abs(a[i + 1] - b[i + 1]) > threshold
            || Math.abs(a[i + 2] - b[i + 2]) > threshold
            || Math.abs(a[i + 3] - b[i + 3]) > threshold
        ) {
            diff++;
        }
    }
    return diff;
}

function seamDiff(a, b, size, side) {
    let sum = 0;
    for (let k = 0; k < size; k++) {
        const ai = side === "h" ? (k * size + (size - 1)) * 4 : ((size - 1) * size + k) * 4;
        const bi = side === "h" ? (k * size + 0) * 4 : (0 * size + k) * 4;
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

/** Centroid of the brightest warm flame pixels (hot tips displace downwind). */
function flameCentroid(data, size) {
    let sx = 0;
    let sy = 0;
    let w = 0;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > 120 && r > 200 && g > 120 && (r - b) > 40) {
                const weight = (r + g) * (a / 255);
                sx += x * weight;
                sy += y * weight;
                w += weight;
            }
        }
    }
    return w > 0 ? { x: sx / w, y: sy / w } : { x: size / 2, y: size / 2 };
}

/** Centroid of dark scorch base (coal/ash bed). */
function charCentroid(data, size) {
    let sx = 0;
    let sy = 0;
    let w = 0;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a > 100 && r < 110 && g < 100 && b < 95) {
                sx += x;
                sy += y;
                w += 1;
            }
        }
    }
    return w > 0 ? { x: sx / w, y: sy / w } : { x: size / 2, y: size / 2 };
}

describe("GV18: grass, dry brush & ripe wheat fires (M32)", () => {
    test("all 6 n-grass-fire-* sheets exist with valid sprite.json, lean frame counts, and shared routing", () => {
        const expectedFuelAnims = Object.keys(buildFuelAnimationsSpec());
        let totalRawPx = 0;

        for (const id of GRASS_FIRE_SPRITE_IDS) {
            const dir = path.join(SHARED_DIR, id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(climatesOf(id)).toBeNull();

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.facings).toBe(1);
            expect(config.team).toBe(false);
            const frames = expectedFrames(config);
            expect(frames.length).toBeGreaterThan(0);
            totalRawPx += frames.length * config.size[0] * config.size[1];

            if (GRASS_FIRE_FUELS.some((f) => id === `n-grass-fire-${f}`)) {
                expect(config.size).toEqual([GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE]);
                expect(Object.keys(config.animations)).toEqual(expectedFuelAnims);
            } else if (id === "n-grass-fire-fx") {
                expect(config.size).toEqual([GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE]);
                expect(Object.keys(config.animations)).toEqual(GRASS_FIRE_FX_ANIMS.map((a) => a.name));
            } else if (id === "n-grass-fire-light") {
                expect(config.size).toEqual([GRASS_FIRE_LIGHT_SIZE, GRASS_FIRE_LIGHT_SIZE]);
                expect(Object.keys(config.animations)).toEqual(GRASS_FIRE_LIGHT_ANIMS.map((a) => a.name));
            } else if (id === "n-grass-fire-beater") {
                expect(config.size).toEqual([GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE]);
                expect(Object.keys(config.animations)).toEqual(GRASS_FIRE_BEATER_ANIMS.map((a) => a.name));
            }
        }
        // Raw uncompressed RGBA budget stays comfortably <= 4.0 MB (well below 8 MB atlas cap!)
        expect(totalRawPx * 4).toBeLessThanOrEqual(4 * 1024 * 1024);
    });

    test("grass, dry brush & ripe wheat are distinct, deterministic, and have 4 seamless versions each", () => {
        const fuelSamples = {};
        for (const fuelId of GRASS_FIRE_FUELS) {
            const versions = [];
            for (const v of GRASS_FIRE_VERSIONS) {
                const f0a = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                    drawGrassFireFuelFrame(ctx, fuelId, { animation: v, frame: 0, frames: GRASS_FIRE_LOOP_FRAMES }));
                const f0b = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                    drawGrassFireFuelFrame(ctx, fuelId, { animation: v, frame: 0, frames: GRASS_FIRE_LOOP_FRAMES }));
                // Strictly deterministic
                expect(diffPixels(f0a, f0b, 0)).toBe(0);

                // Animated loop changes between frame 0 and frame 2
                const f2 = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                    drawGrassFireFuelFrame(ctx, fuelId, { animation: v, frame: 2, frames: GRASS_FIRE_LOOP_FRAMES }));
                expect(diffPixels(f0a, f2, 4)).toBeGreaterThan(80);
                versions.push(f0a);
            }

            // All 4 versions within the same fuel are visually distinct
            for (let i = 0; i < 4; i++) {
                for (let j = i + 1; j < 4; j++) {
                    expect(diffPixels(versions[i], versions[j], 6)).toBeGreaterThan(120);
                }
            }

            // Every pair (vA, vB) joins seamlessly on both horizontal and vertical tile seams!
            let maxSeam = 0;
            for (let i = 0; i < 4; i++) {
                for (let j = 0; j < 4; j++) {
                    maxSeam = Math.max(
                        maxSeam,
                        seamDiff(versions[i], versions[j], GRASS_FIRE_TILE_SIZE, "h"),
                        seamDiff(versions[i], versions[j], GRASS_FIRE_TILE_SIZE, "v")
                    );
                }
            }
            expect(maxSeam).toBeLessThan(6.5);
            fuelSamples[fuelId] = versions[0];
        }

        // Grass, dry brush & ripe wheat are clearly distinct from one another
        expect(diffPixels(fuelSamples.grass, fuelSamples.brush, 8)).toBeGreaterThan(400);
        expect(diffPixels(fuelSamples.grass, fuelSamples.wheat, 8)).toBeGreaterThan(400);
        expect(diffPixels(fuelSamples.brush, fuelSamples.wheat, 8)).toBeGreaterThan(400);

        // Height hierarchy in DS22 profiles: grass < brush < wheat
        expect(GRASS_FIRE_FUEL_PROFILES.grass.flameHeight).toBeLessThan(GRASS_FIRE_FUEL_PROFILES.brush.flameHeight);
        expect(GRASS_FIRE_FUEL_PROFILES.brush.flameHeight).toBeLessThan(GRASS_FIRE_FUEL_PROFILES.wheat.flameHeight);
    });

    test("8 wind directions visibly lean in 8 distinct compass vectors around 360 degrees", () => {
        const angles = [];
        for (const dir of GRASS_FIRE_WIND_DIRS) {
            const data = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                drawGrassFireFuelFrame(ctx, "grass", { animation: `front-${dir.id}`, frame: 0, frames: GRASS_FIRE_LOOP_FRAMES }));
            const flameC = flameCentroid(data, GRASS_FIRE_TILE_SIZE);
            const charC = charCentroid(data, GRASS_FIRE_TILE_SIZE);
            const vx = flameC.x - charC.x;
            const vy = flameC.y - charC.y;
            const mag = Math.hypot(vx, vy);
            expect(mag).toBeGreaterThan(2.5);
            // Dot product with expected wind vector must be strongly positive!
            const dot = (vx * dir.wx + vy * dir.wy) / mag;
            expect(dot).toBeGreaterThan(0.75);
            angles.push(Math.atan2(vy, vx));
        }

        // All 8 angles must be well separated (>= 25° apart from every other direction)
        for (let i = 0; i < angles.length; i++) {
            for (let j = i + 1; j < angles.length; j++) {
                let d = Math.abs(angles[i] - angles[j]);
                if (d > Math.PI) d = 2 * Math.PI - d;
                expect(d).toBeGreaterThan((25 * Math.PI) / 180);
            }
        }
    });

    test("corners, ends, and all 5 ignition/dying stages render cleanly with unclipped freestanding borders", () => {
        for (const fuelId of GRASS_FIRE_FUELS) {
            for (const c of GRASS_FIRE_CORNERS) {
                const data = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                    drawGrassFireFuelFrame(ctx, fuelId, { animation: `corner-${c}`, frame: 0, frames: GRASS_FIRE_LOOP_FRAMES }));
                expect(statsOf(data, GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE).coverage).toBeGreaterThan(0.12);
            }
            for (const e of GRASS_FIRE_ENDS) {
                const data = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                    drawGrassFireFuelFrame(ctx, fuelId, { animation: `end-${e}`, frame: 0, frames: GRASS_FIRE_LOOP_FRAMES }));
                const st = statsOf(data, GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE);
                expect(st.edgeMax).toBe(0);
                expect(st.coverage).toBeGreaterThan(0.08);
            }
            for (const s of GRASS_FIRE_STAGE_ANIMS) {
                const f0 = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                    drawGrassFireFuelFrame(ctx, fuelId, { animation: s.name, frame: 0, frames: GRASS_FIRE_STAGE_FRAMES }));
                const f3 = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                    drawGrassFireFuelFrame(ctx, fuelId, { animation: s.name, frame: 3, frames: GRASS_FIRE_STAGE_FRAMES }));
                const st0 = statsOf(f0, GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE);
                expect(st0.edgeMax).toBe(0);
                expect(st0.coverage).toBeGreaterThan(0.04);
                expect(diffPixels(f0, f3, 4)).toBeGreaterThan(25);
                if (s.name === "last-smoke") {
                    expect(st0.maxAlpha).toBeLessThanOrEqual(0.75);
                }
            }
        }
    });

    test("smoke, airborne embers, foam, rain+steam, night firelight, and beating soldiers pass DS16 caps", () => {
        for (const an of GRASS_FIRE_FX_ANIMS) {
            const f0 = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                drawGrassFireFxFrame(ctx, { animation: an.name, frame: 0, frames: GRASS_FIRE_FX_FRAMES }));
            const f2 = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                drawGrassFireFxFrame(ctx, { animation: an.name, frame: 2, frames: GRASS_FIRE_FX_FRAMES }));
            const st = statsOf(f0, GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE);
            expect(st.edgeMax).toBe(0);
            expect(st.coverage).toBeGreaterThan(0.04);
            expect(diffPixels(f0, f2, 4)).toBeGreaterThan(30);
            if (an.name === "smoke-low" || an.name === "smoke-thin") {
                expect(st.maxAlpha).toBeLessThanOrEqual(GRASS_FIRE_SMOKE_MAX_ALPHA + 0.02);
            }
            if (an.name === "embers-air") {
                // Warm orange/gold — never crystal blue (DS16 §7)
                expect(st.meanR).toBeGreaterThan(st.meanG);
                expect(st.meanG).toBeGreaterThan(st.meanB);
            }
        }

        // Night firelight pools strictly warm amber, unclipped 2px border, scaled low < front < flare
        const lightAlphas = {};
        for (const an of GRASS_FIRE_LIGHT_ANIMS) {
            const f0 = renderToData(GRASS_FIRE_LIGHT_SIZE, GRASS_FIRE_LIGHT_SIZE, (ctx) =>
                drawGrassFireLightFrame(ctx, { animation: an.name, frame: 0, frames: GRASS_FIRE_LIGHT_FRAMES }));
            const st = statsOf(f0, GRASS_FIRE_LIGHT_SIZE, GRASS_FIRE_LIGHT_SIZE);
            expect(st.edgeMax).toBe(0);
            expect(st.meanR).toBeGreaterThan(st.meanG);
            expect(st.meanG).toBeGreaterThan(st.meanB);
            lightAlphas[an.name] = st.meanAlpha;
        }
        expect(lightAlphas["night-low"]).toBeLessThan(lightAlphas["night-front"]);
        expect(lightAlphas["night-front"]).toBeLessThan(lightAlphas["night-flare"]);

        // 1950s soldiers beating out fire
        for (const an of GRASS_FIRE_BEATER_ANIMS) {
            const f0 = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                drawGrassFireBeaterFrame(ctx, { animation: an.name, frame: 0, frames: GRASS_FIRE_BEATER_FRAMES }));
            const f3 = renderToData(GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE, (ctx) =>
                drawGrassFireBeaterFrame(ctx, { animation: an.name, frame: 3, frames: GRASS_FIRE_BEATER_FRAMES }));
            const st = statsOf(f0, GRASS_FIRE_TILE_SIZE, GRASS_FIRE_TILE_SIZE);
            expect(st.edgeMax).toBe(0);
            expect(st.coverage).toBeGreaterThan(0.08);
            expect(diffPixels(f0, f3, 4)).toBeGreaterThan(40);
        }
    });
});
