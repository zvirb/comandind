/**
 * Automated checks for RA04 3D cliffs (`n-cliffs-<climate>`) and 3D strip mines
 * / embedded mineral seams (`n-quarry-<climate>`).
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
const SIZE = 48;

function render(drawer, animation, frame, frames = 1) {
    const canvas = createCanvas(SIZE, SIZE);
    const ctx = canvas.getContext("2d");
    drawer(ctx, { animation, frame, frames, layer: "base", width: SIZE, height: SIZE });
    return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

function lum(data, idx) {
    return 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
}

function meanLum(data, x0 = 0, y0 = 0, w = SIZE, h = SIZE) {
    let sum = 0;
    let count = 0;
    for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
            const i = (y * SIZE + x) * 4;
            if (data[i + 3] > 200) {
                sum += lum(data, i);
                count++;
            }
        }
    }
    return count > 0 ? sum / count : 0;
}

describe("RA04 3D cliffs (n-cliffs-<climate>)", () => {
    for (const climate of CLIMATES) {
        const spritePath = path.join(process.cwd(), `art/shared/n-cliffs-${climate}/sprite.json`);
        const { config, errors } = normalizeSpriteConfig(JSON.parse(fs.readFileSync(spritePath, "utf8")));

        test(`n-cliffs-${climate} conforms to 48x48 opaque contract with 32 frames`, () => {
            expect(errors).toEqual([]);
            expect(config.size).toEqual([SIZE, SIZE]);
            expect(config.anchor).toEqual([0, 0]);
            expect(config.team).toBe(false);
            expect(expectedFrames(config)).toHaveLength(32);

            const drawer = CLIFF_DRAWERS[climate];
            for (const { animation, frame } of expectedFrames(config)) {
                const total = config.animations[animation].frames;
                const a = render(drawer, animation, frame, total);
                const b = render(drawer, animation, frame, total);
                expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
                if (animation.startsWith("ramp-")) {
                    expect(a.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
                } else {
                    let solid = 0;
                    for (let i = 3; i < a.length; i += 4) if (a[i] >= 250) solid++;
                    expect(solid).toBeGreaterThan(SIZE * SIZE * 0.35);
                }
            }
        });

        test(`n-cliffs-${climate} south cliff reads clearly in greyscale (lit rim > shadowed face)`, () => {
            const south = render(CLIFF_DRAWERS[climate], "south", 0, 4);
            const rimLum = meanLum(south, 0, 6, SIZE, 10);
            const faceLum = meanLum(south, 0, 20, SIZE, 16);
            expect(rimLum - faceLum).toBeGreaterThan(22);
        });
    }

    test("all 3 climates share identical south-cliff rock silhouette geometry", () => {
        const t = render(drawCliffTemp, "south", 0, 4);
        const d = render(drawCliffDesert, "south", 0, 4);
        const w = render(drawCliffWinter, "south", 0, 4);
        // Compute normalized row luminance profile correlation (same lighting & ridge heights)
        const profile = (data) => Array.from({ length: SIZE }, (_, y) => meanLum(data, 0, y, SIZE, 1));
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

describe("RA04 3D strip mines & embedded seams (n-quarry-<climate>)", () => {
    for (const climate of CLIMATES) {
        const spritePath = path.join(process.cwd(), `art/shared/n-quarry-${climate}/sprite.json`);
        const { config, errors } = normalizeSpriteConfig(JSON.parse(fs.readFileSync(spritePath, "utf8")));

        test(`n-quarry-${climate} conforms to 48x48 contract with 96 frames and proper alpha edges`, () => {
            expect(errors).toEqual([]);
            expect(config.size).toEqual([SIZE, SIZE]);
            expect(config.anchor).toEqual([0, 0]);
            expect(config.team).toBe(false);
            expect(expectedFrames(config)).toHaveLength(96);

            const drawer = QUARRY_DRAWERS[climate];
            for (const { animation, frame } of expectedFrames(config)) {
                const total = config.animations[animation].frames;
                const a = render(drawer, animation, frame, total);
                const b = render(drawer, animation, frame, total);
                expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);

                const isBenchEdge = animation.startsWith("bench-") && animation !== "bench-flat";
                const isSeam = animation.startsWith("seam-");
                if (isSeam) {
                    // Embedded seams leave outer 1 px border transparent (no floating square outline)
                    for (let x = 0; x < SIZE; x++) {
                        expect(a[x * 4 + 3]).toBeLessThanOrEqual(2);
                        expect(a[((SIZE - 1) * SIZE + x) * 4 + 3]).toBeLessThanOrEqual(2);
                    }
                } else if (isBenchEdge) {
                    // Outer bench rims keep some transparent lip behind the jagged rock edge
                    let transparent = 0;
                    for (let i = 3; i < a.length; i += 4) if (a[i] < 16) transparent++;
                    expect(transparent).toBeGreaterThan(20);
                } else {
                    expect(a.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
                }
            }
        });

        test(`n-quarry-${climate} deep floor is darker than bench floor and seam states differ`, () => {
            const drawer = QUARRY_DRAWERS[climate];
            const benchLum = meanLum(render(drawer, "bench-flat", 0, 4));
            const deepLum = meanLum(render(drawer, "deep-floor", 0, 4));
            expect(deepLum).toBeLessThan(benchLum - 8);

            for (const res of ["steel", "copper", "concrete"]) {
                for (const place of ["wall", "floor"]) {
                    const anim = `seam-${res}-${place}`;
                    const full = Buffer.from(render(drawer, anim, 0, 6)).toString("base64");
                    const half = Buffer.from(render(drawer, anim, 2, 6)).toString("base64");
                    const empty = Buffer.from(render(drawer, anim, 4, 6)).toString("base64");
                    expect(new Set([full, half, empty]).size).toBe(3);
                }
            }
        });
    }
});
