/**
 * Automated checks for RA04 (v2) seamless 3D cliffs (`n-cliffs-<climate>`, 64x64 skirted,
 * 8-neighbor topology) and 3D strip mines / embedded seams (`n-quarry-<climate>`, 48x48,
 * DS15 16-corner-mask terraces, 3-stage x 4-lane feathered ramps, rock-embedded seams).
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame as drawCliffTemp } from "../art/shared/n-cliffs-temperate/draw.js";
import { drawFrame as drawCliffDesert } from "../art/shared/n-cliffs-desert/draw.js";
import { drawFrame as drawCliffWinter } from "../art/shared/n-cliffs-winter/draw.js";
import { drawFrame as drawQuarryTemp } from "../art/shared/n-quarry-temperate/draw.js";
import { drawFrame as drawQuarryDesert } from "../art/shared/n-quarry-desert/draw.js";
import { drawFrame as drawQuarryWinter } from "../art/shared/n-quarry-winter/draw.js";

const CLIFF_DRAWERS = { temperate: drawCliffTemp, desert: drawCliffDesert, winter: drawCliffWinter };
const QUARRY_DRAWERS = { temperate: drawQuarryTemp, desert: drawQuarryDesert, winter: drawQuarryWinter };
const CLIMATES = ["temperate", "desert", "winter"];
const TILE = 48;
const CLIFF_SIZE = 64;

function render(drawer, animation, frame, frames = 1, size = TILE) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    drawer(ctx, { animation, frame, frames, layer: "base", width: size, height: size });
    return ctx.getImageData(0, 0, size, size).data;
}

function drawOn(ctx, drawer, animation, frame, frames, x, y, size) {
    const tmp = createCanvas(size, size);
    drawer(tmp.getContext("2d"), { animation, frame, frames, layer: "base", width: size, height: size });
    ctx.drawImage(tmp, x, y);
}

function lum(data, idx) {
    return 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
}

function meanLum(data, size, x0 = 0, y0 = 0, w = size, h = size) {
    let sum = 0;
    let count = 0;
    for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
            const i = (y * size + x) * 4;
            if (data[i + 3] > 200) {
                sum += lum(data, i);
                count++;
            }
        }
    }
    return count > 0 ? sum / count : 0;
}

function edgeDiffH(leftData, rightData, size = TILE) {
    let sum = 0;
    for (let y = 0; y < size; y++) {
        const li = (y * size + (size - 1)) * 4;
        const ri = (y * size + 0) * 4;
        sum += (Math.abs(leftData[li] - rightData[ri])
            + Math.abs(leftData[li + 1] - rightData[ri + 1])
            + Math.abs(leftData[li + 2] - rightData[ri + 2])) / 3;
    }
    return sum / size;
}

function edgeDiffV(topData, bottomData, size = TILE) {
    let sum = 0;
    for (let x = 0; x < size; x++) {
        const ti = ((size - 1) * size + x) * 4;
        const bi = (0 * size + x) * 4;
        sum += (Math.abs(topData[ti] - bottomData[bi])
            + Math.abs(topData[ti + 1] - bottomData[bi + 1])
            + Math.abs(topData[ti + 2] - bottomData[bi + 2])) / 3;
    }
    return sum / size;
}

function borderDiffH(data, width, seamX, y0, y1) {
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y++) {
        const li = (y * width + (seamX - 1)) * 4;
        const ri = (y * width + seamX) * 4;
        sum += (Math.abs(data[li] - data[ri])
            + Math.abs(data[li + 1] - data[ri + 1])
            + Math.abs(data[li + 2] - data[ri + 2])) / 3;
        n++;
    }
    return sum / Math.max(1, n);
}

function borderDiffV(data, width, seamY, x0, x1) {
    let sum = 0;
    let n = 0;
    for (let x = x0; x < x1; x++) {
        const ti = ((seamY - 1) * width + x) * 4;
        const bi = (seamY * width + x) * 4;
        sum += (Math.abs(data[ti] - data[bi])
            + Math.abs(data[ti + 1] - data[bi + 1])
            + Math.abs(data[ti + 2] - data[bi + 2])) / 3;
        n++;
    }
    return sum / Math.max(1, n);
}

describe("RA04 3D cliffs (n-cliffs-<climate>, 64x64 skirted 8-neighbor)", () => {
    for (const climate of CLIMATES) {
        const spritePath = path.join(process.cwd(), `art/shared/n-cliffs-${climate}/sprite.json`);
        const { config, errors } = normalizeSpriteConfig(JSON.parse(fs.readFileSync(spritePath, "utf8")));

        test(`n-cliffs-${climate} conforms to 64x64 anchored contract with 102 frames & clean outer border`, () => {
            expect(errors).toEqual([]);
            expect(config.size).toEqual([CLIFF_SIZE, CLIFF_SIZE]);
            expect(config.anchor).toEqual([0.5, 0.5]);
            expect(config.team).toBe(false);
            expect(expectedFrames(config)).toHaveLength(102);

            const drawer = CLIFF_DRAWERS[climate];
            for (const { animation, frame } of expectedFrames(config)) {
                const total = config.animations[animation].frames;
                const a = render(drawer, animation, frame, total, CLIFF_SIZE);
                const b = render(drawer, animation, frame, total, CLIFF_SIZE);
                expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
                // Outer 1 px skirt border is strictly transparent (zero roster clipping)
                for (let i = 0; i < CLIFF_SIZE; i++) {
                    expect(a[i * 4 + 3]).toBeLessThanOrEqual(2);
                    expect(a[((CLIFF_SIZE - 1) * CLIFF_SIZE + i) * 4 + 3]).toBeLessThanOrEqual(2);
                    expect(a[(i * CLIFF_SIZE) * 4 + 3]).toBeLessThanOrEqual(2);
                    expect(a[(i * CLIFF_SIZE + CLIFF_SIZE - 1) * 4 + 3]).toBeLessThanOrEqual(2);
                }
            }
        });

        test(`n-cliffs-${climate} diagonal chain connects solidly across shared corners & south cliff joins ramp-south`, () => {
            const drawer = CLIFF_DRAWERS[climate];
            const c = createCanvas(TILE * 3, TILE * 3);
            const ctx = c.getContext("2d");
            drawOn(ctx, drawer, "c64", 0, 1, 0 * TILE - 8, 0 * TILE - 8, CLIFF_SIZE);
            drawOn(ctx, drawer, "c80", 0, 2, 1 * TILE - 8, 1 * TILE - 8, CLIFF_SIZE);
            drawOn(ctx, drawer, "c16", 0, 1, 2 * TILE - 8, 2 * TILE - 8, CLIFF_SIZE);
            const img = ctx.getImageData(0, 0, TILE * 3, TILE * 3).data;

            // Both diagonal miter junctions (48, 48) and (96, 96) must be solid unbroken rock!
            for (const [cx, cy] of [[48, 48], [96, 96]]) {
                let solid = 0;
                for (let dy = -3; dy <= 3; dy++) {
                    for (let dx = -3; dx <= 3; dx++) {
                        if (img[((cy + dy) * TILE * 3 + (cx + dx)) * 4 + 3] >= 220) solid++;
                    }
                }
                expect(solid).toBeGreaterThanOrEqual(45);
            }

            // south <-> ramp-south shared vertical flank seam must join smoothly
            const rc = createCanvas(TILE * 2, TILE);
            const rCtx = rc.getContext("2d");
            rCtx.fillStyle = "#5a6648";
            rCtx.fillRect(0, 0, TILE * 2, TILE);
            drawOn(rCtx, drawer, "south", 0, 2, -8, -8, CLIFF_SIZE);
            drawOn(rCtx, drawer, "ramp-south", 0, 2, TILE - 8, -8, CLIFF_SIZE);
            const rImg = rCtx.getImageData(0, 0, TILE * 2, TILE).data;
            expect(borderDiffH(rImg, TILE * 2, TILE, 14, 42)).toBeLessThan(8.5);
        });
    }

    test("all 3 climates share identical south-cliff rock silhouette geometry", () => {
        const t = render(drawCliffTemp, "south", 0, 2, CLIFF_SIZE);
        const d = render(drawCliffDesert, "south", 0, 2, CLIFF_SIZE);
        const w = render(drawCliffWinter, "south", 0, 2, CLIFF_SIZE);
        const profile = (data) => Array.from({ length: CLIFF_SIZE }, (_, y) => meanLum(data, CLIFF_SIZE, 0, y, CLIFF_SIZE, 1));
        const corr = (a, b) => {
            const ma = a.reduce((s, v) => s + v, 0) / a.length;
            const mb = b.reduce((s, v) => s + v, 0) / b.length;
            let num = 0;
            let da = 0;
            let db = 0;
            for (let i = 0; i < a.length; i++) {
                num += (a[i] - ma) * (b[i] - mb);
                da += (a[i] - ma) ** 2;
                db += (b[i] - mb) ** 2;
            }
            return num / Math.sqrt(da * db);
        };
        expect(corr(profile(t), profile(d))).toBeGreaterThan(0.95);
        expect(corr(profile(t), profile(w))).toBeGreaterThan(0.90);
    });
});

describe("RA04 3D strip mines & embedded seams (n-quarry-<climate>, 16-corner-mask)", () => {
    for (const climate of CLIMATES) {
        const spritePath = path.join(process.cwd(), `art/shared/n-quarry-${climate}/sprite.json`);
        const { config, errors } = normalizeSpriteConfig(JSON.parse(fs.readFileSync(spritePath, "utf8")));

        test(`n-quarry-${climate} conforms to 48x48 contract with 152 frames & seamless floors`, () => {
            expect(errors).toEqual([]);
            expect(config.size).toEqual([TILE, TILE]);
            expect(config.anchor).toEqual([0, 0]);
            expect(config.team).toBe(false);
            expect(expectedFrames(config)).toHaveLength(152);

            const drawer = QUARRY_DRAWERS[climate];
            for (const { animation, frame } of expectedFrames(config)) {
                const total = config.animations[animation].frames;
                const a = render(drawer, animation, frame, total, TILE);
                const b = render(drawer, animation, frame, total, TILE);
                expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);

                if (animation.startsWith("seam-")) {
                    for (let x = 0; x < TILE; x++) {
                        expect(a[x * 4 + 3]).toBeLessThanOrEqual(2);
                        expect(a[((TILE - 1) * TILE + x) * 4 + 3]).toBeLessThanOrEqual(2);
                    }
                } else if (animation === "bench-flat" || animation === "deep-floor" || (animation.startsWith("ramp-") && (frame === 5 || frame === 6))) {
                    expect(a.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
                } else {
                    let transparent = 0;
                    for (let i = 3; i < a.length; i += 4) if (a[i] < 16) transparent++;
                    expect(transparent).toBeGreaterThan(20);
                }
            }

            // Strictly periodic bench-flat and deep-floor variants join with < 4.5 diff
            const b0 = render(drawer, "bench-flat", 0, 4, TILE);
            const b2 = render(drawer, "bench-flat", 2, 4, TILE);
            const d0 = render(drawer, "deep-floor", 0, 4, TILE);
            const d2 = render(drawer, "deep-floor", 2, 4, TILE);
            expect(edgeDiffH(b0, b2)).toBeLessThan(4.5);
            expect(edgeDiffV(b0, b2)).toBeLessThan(4.5);
            expect(edgeDiffH(d0, d2)).toBeLessThan(4.5);
            expect(edgeDiffV(d0, d2)).toBeLessThan(4.5);
            expect(meanLum(d0, TILE)).toBeLessThan(meanLum(b0, TILE) - 8);
        });

        test(`n-quarry-${climate} corner masks, 3-stage ramps, and rock-embedded seams fit without gaps or sand spill`, () => {
            const drawer = QUARRY_DRAWERS[climate];

            // Valid corner-mask composition matching every shared corner bit:
            // row 0: [empty, m4(BR), m12(BR+BL)]
            // row 1: [m4(BR), m14(TR+BR+BL), bench-flat(ALL)]
            const qc = createCanvas(TILE * 3, TILE * 2);
            const qCtx = qc.getContext("2d");
            qCtx.fillStyle = "#9a8562";
            qCtx.fillRect(0, 0, TILE * 3, TILE * 2);
            drawOn(qCtx, drawer, "bench-m4", 0, 2, 1 * TILE, 0, TILE);
            drawOn(qCtx, drawer, "bench-m12", 0, 2, 2 * TILE, 0, TILE);
            drawOn(qCtx, drawer, "bench-m4", 0, 2, 0 * TILE, TILE, TILE);
            drawOn(qCtx, drawer, "bench-m14", 0, 2, 1 * TILE, TILE, TILE);
            drawOn(qCtx, drawer, "bench-flat", 0, 4, 2 * TILE, TILE, TILE);
            const qData = qCtx.getImageData(0, 0, TILE * 3, TILE * 2).data;
            expect(borderDiffH(qData, TILE * 3, TILE, TILE, TILE * 2)).toBeLessThan(5.0);
            expect(borderDiffH(qData, TILE * 3, TILE * 2, 0, TILE * 2)).toBeLessThan(5.0);
            expect(borderDiffV(qData, TILE * 3, TILE, TILE, TILE * 3)).toBeLessThan(5.0);

            // 3-stage x 4-lane north ramp continuity + feathered outer mouth & outer flanks
            const rc = createCanvas(TILE * 4, TILE * 3);
            const rCtx = rc.getContext("2d");
            rCtx.fillStyle = "#9a8562";
            rCtx.fillRect(0, 0, TILE * 4, TILE * 3);
            for (let stage = 0; stage < 3; stage++) {
                for (let lane = 0; lane < 4; lane++) {
                    drawOn(rCtx, drawer, "ramp-north", stage * 4 + lane, 12, lane * TILE, stage * TILE, TILE);
                }
            }
            const rData = rCtx.getImageData(0, 0, TILE * 4, TILE * 3).data;
            expect(borderDiffH(rData, TILE * 4, TILE, TILE, TILE * 2)).toBeLessThan(5.0);
            expect(borderDiffH(rData, TILE * 4, TILE * 2, TILE, TILE * 2)).toBeLessThan(5.0);
            expect(borderDiffH(rData, TILE * 4, TILE * 3, TILE, TILE * 2)).toBeLessThan(5.0);
            expect(borderDiffV(rData, TILE * 4, TILE, TILE, TILE * 3)).toBeLessThan(5.0);
            expect(borderDiffV(rData, TILE * 4, TILE * 2, TILE, TILE * 3)).toBeLessThan(5.0);

            const m0 = render(drawer, "ramp-north", 0, 12, TILE);
            const m3 = render(drawer, "ramp-north", 3, 12, TILE);
            for (let x = 0; x < TILE; x++) expect(m0[x * 4 + 3]).toBeLessThanOrEqual(4); // feathered mouth
            for (let y = 0; y < TILE; y++) {
                expect(m0[(y * TILE) * 4 + 3]).toBeLessThanOrEqual(4); // outer left flank
                expect(m3[(y * TILE + TILE - 1) * 4 + 3]).toBeLessThanOrEqual(4); // outer right flank
            }

            // Shifted seam-steel-wall on bench-m4 leaves outside sand (x<20 && y<20) 100% clear
            const sc = createCanvas(TILE, TILE);
            const sCtx = sc.getContext("2d");
            drawOn(sCtx, drawer, "seam-steel-wall", 0, 6, 0.24 * TILE, 0.24 * TILE, TILE);
            const sData = sCtx.getImageData(0, 0, TILE, TILE).data;
            let spill = 0;
            for (let y = 0; y < 20; y++) {
                for (let x = 0; x < 20; x++) {
                    if (sData[(y * TILE + x) * 4 + 3] > 2) spill++;
                }
            }
            expect(spill).toBe(0);

            // All 3 seam types differ across full / half-dug / empty
            for (const res of ["steel", "copper", "concrete"]) {
                for (const place of ["wall", "floor"]) {
                    const anim = `seam-${res}-${place}`;
                    const full = Buffer.from(render(drawer, anim, 0, 6, TILE)).toString("base64");
                    const half = Buffer.from(render(drawer, anim, 2, 6, TILE)).toString("base64");
                    const empty = Buffer.from(render(drawer, anim, 4, 6, TILE)).toString("base64");
                    expect(new Set([full, half, empty]).size).toBe(3);
                }
            }
        });
    }
});
