/**
 * Automated checks for GT13 changed-ground overlays and track/footprint strips.
 *
 * Verifies:
 *  - sprite.json contracts match atlas packer (frame counts, sizes, anchors)
 *  - every frame renders deterministically, non-empty, and all 4 versions differ
 *  - outer 1 px perimeter stays transparent (0 clipped cells, zero square edges)
 *  - progressive strength ordering: sumAlpha(0) < sumAlpha(1) < sumAlpha(2)
 *  - DS15 / DS03 legibility at 50% zoom against all 8 TEAM_COLORS and winter <= 68% L
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame as drawTemperateOverlay } from "../art/shared/changed-ground-temperate/draw.js";
import { drawFrame as drawDesertOverlay } from "../art/shared/changed-ground-desert/draw.js";
import { drawFrame as drawWinterOverlay } from "../art/shared/changed-ground-winter/draw.js";
import { drawFrame as drawTracks } from "../art/shared/ground-tracks/draw.js";
import { drawFrame as drawTemperateTerrain } from "../art/shared/terrain-temperate/draw.js";
import { drawFrame as drawDesertTerrain } from "../art/shared/terrain-desert/draw.js";
import { drawFrame as drawWinterTerrain } from "../art/shared/terrain-winter/draw.js";
import {
    CHANGED_GROUND_CLIMATES,
    CHANGED_GROUND_FRAMES,
    CHANGED_GROUND_OVERLAYS,
    CHANGED_GROUND_OVERLAY_SIZE,
    CHANGED_GROUND_STRENGTHS,
    CHANGED_GROUND_TRACK_SIZE,
    CHANGED_GROUND_VERSIONS,
    TRACK_ANIMATIONS,
    changedGroundFrame,
    changedGroundSpriteId
} from "../src/rendering/changedGroundCatalog.js";
import { TEAM_COLORS } from "../src/theme/colors.js";

const OVERLAY_DRAWERS = {
    temperate: drawTemperateOverlay,
    desert: drawDesertOverlay,
    winter: drawWinterOverlay
};

const TERRAIN_DRAWERS = {
    temperate: drawTemperateTerrain,
    desert: drawDesertTerrain,
    winter: drawWinterTerrain
};

function renderFrame(drawer, size, animation, frame, frames) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    drawer(ctx, { animation, frame, frames, layer: "base", width: size, height: size });
    return ctx.getImageData(0, 0, size, size).data;
}

function rgbToLightness(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    return ((Math.max(rn, gn, bn) + Math.min(rn, gn, bn)) * 0.5) * 100;
}

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbDist(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function compositeOverlayOnGround(groundData, overlayData, outW, outH) {
    const halfW = Math.floor(outW / 2);
    const halfH = Math.floor(outH / 2);
    const tile = 48;
    const off = (outW - tile) / 2;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumL = 0;
    let count = 0;
    for (let y = 0; y < outH; y += 2) {
        for (let x = 0; x < outW; x += 2) {
            // 2x2 block simulating 50% zoom
            let br = 0;
            let bg = 0;
            let bb = 0;
            for (let dy = 0; dy < 2; dy++) {
                for (let dx = 0; dx < 2; dx++) {
                    const px = x + dx;
                    const py = y + dy;
                    const gx = ((Math.floor(px - off) % tile) + tile) % tile;
                    const gy = ((Math.floor(py - off) % tile) + tile) % tile;
                    const gi = (gy * tile + gx) * 4;
                    const oi = (py * outW + px) * 4;
                    const a = overlayData[oi + 3] / 255;
                    br += groundData[gi] * (1 - a) + overlayData[oi] * a;
                    bg += groundData[gi + 1] * (1 - a) + overlayData[oi + 1] * a;
                    bb += groundData[gi + 2] * (1 - a) + overlayData[oi + 2] * a;
                }
            }
            const r = br / 4;
            const g = bg / 4;
            const b = bb / 4;
            sumR += r;
            sumG += g;
            sumB += b;
            sumL += rgbToLightness(r, g, b);
            count++;
        }
    }
    void halfW;
    void halfH;
    return {
        rgb: [sumR / count, sumG / count, sumB / count],
        meanL: sumL / count
    };
}

function alphaSum(data) {
    let sum = 0;
    for (let i = 3; i < data.length; i += 4) sum += data[i];
    return sum;
}

function maxAlpha(data) {
    let max = 0;
    for (let i = 3; i < data.length; i += 4) {
        if (data[i] > max) max = data[i];
    }
    return max;
}

function maxBorderAlpha(data, size) {
    let max = 0;
    for (let i = 0; i < size; i++) {
        max = Math.max(
            max,
            data[i * 4 + 3],
            data[((size - 1) * size + i) * 4 + 3],
            data[(i * size) * 4 + 3],
            data[(i * size + (size - 1)) * 4 + 3]
        );
    }
    return max;
}

describe("GT13 changed-ground overlays (all three climates)", () => {
    for (const climate of CHANGED_GROUND_CLIMATES) {
        const id = changedGroundSpriteId(climate);
        const drawer = OVERLAY_DRAWERS[climate];
        const spritePath = path.join(process.cwd(), "art/shared", id, "sprite.json");
        const rawConfig = JSON.parse(fs.readFileSync(spritePath, "utf8"));
        const { config, errors } = normalizeSpriteConfig(rawConfig);

        test(`${id} conforms to 64x64 atlas contract with 180 frames`, () => {
            expect(errors).toEqual([]);
            expect(config.size).toEqual([CHANGED_GROUND_OVERLAY_SIZE, CHANGED_GROUND_OVERLAY_SIZE]);
            expect(config.anchor).toEqual([0.5, 0.5]);
            expect(config.facings).toBe(1);
            expect(config.team).toBe(false);
            expect(Object.keys(config.animations)).toEqual(CHANGED_GROUND_OVERLAYS);
            expect(expectedFrames(config)).toHaveLength(CHANGED_GROUND_OVERLAYS.length * CHANGED_GROUND_FRAMES);
        });

        test(`${id} frames are deterministic, non-empty, unclipped, distinct per version, and monotonic by strength`, () => {
            const ground = renderFrame(TERRAIN_DRAWERS[climate], 48, "ground", 0, 16);
            const teamRgbs = TEAM_COLORS.map((tc) => hexToRgb(tc.base));

            for (const overlay of CHANGED_GROUND_OVERLAYS) {
                const strengthAlphaTotals = [];
                for (let strength = 0; strength < CHANGED_GROUND_STRENGTHS; strength++) {
                    const digests = new Set();
                    let totalAlpha = 0;
                    for (let version = 0; version < CHANGED_GROUND_VERSIONS; version++) {
                        const frame = changedGroundFrame(strength, version);
                        const first = renderFrame(drawer, CHANGED_GROUND_OVERLAY_SIZE, overlay, frame, CHANGED_GROUND_FRAMES);
                        const second = renderFrame(drawer, CHANGED_GROUND_OVERLAY_SIZE, overlay, frame, CHANGED_GROUND_FRAMES);
                        expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
                        expect(maxAlpha(first)).toBeGreaterThan(40);
                        expect(maxBorderAlpha(first, CHANGED_GROUND_OVERLAY_SIZE)).toBeLessThanOrEqual(2);
                        digests.add(Buffer.from(first).toString("base64"));
                        totalAlpha += alphaSum(first);

                        if (strength === CHANGED_GROUND_STRENGTHS - 1 && version === 0) {
                            const comp = compositeOverlayOnGround(ground, first, CHANGED_GROUND_OVERLAY_SIZE, CHANGED_GROUND_OVERLAY_SIZE);
                            if (climate === "winter") {
                                expect(comp.meanL).toBeLessThanOrEqual(68);
                                expect(comp.meanL).toBeGreaterThanOrEqual(15);
                            } else {
                                expect(comp.meanL).toBeGreaterThanOrEqual(15);
                                expect(comp.meanL).toBeLessThanOrEqual(64);
                            }
                            for (const teamRgb of teamRgbs) {
                                expect(rgbDist(comp.rgb, teamRgb)).toBeGreaterThan(24);
                            }
                        }
                    }
                    expect(digests.size).toBe(CHANGED_GROUND_VERSIONS);
                    strengthAlphaTotals.push(totalAlpha);
                }
                expect(strengthAlphaTotals[0]).toBeLessThan(strengthAlphaTotals[1]);
                expect(strengthAlphaTotals[1]).toBeLessThan(strengthAlphaTotals[2]);
            }
        });
    }
});

describe("GT13 shared vehicle tracks and footprints", () => {
    const spritePath = path.join(process.cwd(), "art/shared/ground-tracks/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spritePath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("ground-tracks conforms to 48x48 atlas contract with 144 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([CHANGED_GROUND_TRACK_SIZE, CHANGED_GROUND_TRACK_SIZE]);
        expect(config.anchor).toEqual([0.5, 0.5]);
        expect(config.facings).toBe(1);
        expect(config.team).toBe(false);
        expect(Object.keys(config.animations)).toEqual(TRACK_ANIMATIONS);
        expect(expectedFrames(config)).toHaveLength(TRACK_ANIMATIONS.length * CHANGED_GROUND_VERSIONS);
    });

    test("all track and footprint frames are deterministic, non-empty, unclipped, and distinct per version", () => {
        for (const anim of TRACK_ANIMATIONS) {
            const digests = new Set();
            for (let v = 0; v < CHANGED_GROUND_VERSIONS; v++) {
                const first = renderFrame(drawTracks, CHANGED_GROUND_TRACK_SIZE, anim, v, CHANGED_GROUND_VERSIONS);
                const second = renderFrame(drawTracks, CHANGED_GROUND_TRACK_SIZE, anim, v, CHANGED_GROUND_VERSIONS);
                expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
                expect(maxAlpha(first)).toBeGreaterThan(35);
                expect(maxBorderAlpha(first, CHANGED_GROUND_TRACK_SIZE)).toBeLessThanOrEqual(2);
                digests.add(Buffer.from(first).toString("base64"));
            }
            expect(digests.size).toBe(CHANGED_GROUND_VERSIONS);
        }
    });
});
