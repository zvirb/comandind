/**
 * Automated checks for GT01 temperate terrain tiles (DS15 & DS03).
 *
 * Verifies:
 *  - sprite.json matches atlas packer contract (48x48, 272 frames, no team mask)
 *  - deterministic, fully opaque rendering for every frame
 *  - DS03 HSL ceilings (S <= 28%, L 30%-45%, intra-tile spread <= 8%)
 *  - DS15 §7 Check 1: seamless edge continuity across plain variants & 16-mask transitions
 *  - DS15 §7 Check 3: greyscale blocking contrast for cliffs & water
 */

import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame } from "../art/shared/terrain-temperate/draw.js";
import { drawFrame as drawDesertFrame } from "../art/shared/terrain-desert/draw.js";
import { drawFrame as drawWinterFrame } from "../art/shared/terrain-winter/draw.js";
import { TILE_SIZE, TRANSITION_PAIRS } from "../scripts/art/terrainTiles.js";

function renderWith(drawer, animation, frame, frames = 1) {
    const canvas = createCanvas(TILE_SIZE, TILE_SIZE);
    const ctx = canvas.getContext("2d");
    drawer(ctx, { animation, frame, frames, width: TILE_SIZE, height: TILE_SIZE });
    return ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
}

function render(animation, frame, frames = 1) {
    return renderWith(drawFrame, animation, frame, frames);
}

function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let s = 0;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    }
    return { s: s * 100, l: l * 100 };
}

function lumOf(data, x, y) {
    const i = (y * TILE_SIZE + x) * 4;
    return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
}

function meanLumRegion(data, x0, y0, w, h) {
    let sum = 0;
    let count = 0;
    for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
            sum += lumOf(data, x, y);
            count++;
        }
    }
    return sum / Math.max(1, count);
}

function edgeDiffH(leftData, rightData) {
    let sum = 0;
    for (let y = 0; y < TILE_SIZE; y++) {
        const li = (y * TILE_SIZE + (TILE_SIZE - 1)) * 4;
        const ri = (y * TILE_SIZE + 0) * 4;
        sum += (Math.abs(leftData[li] - rightData[ri])
            + Math.abs(leftData[li + 1] - rightData[ri + 1])
            + Math.abs(leftData[li + 2] - rightData[ri + 2])) / 3;
    }
    return sum / TILE_SIZE;
}

function edgeDiffV(topData, bottomData) {
    let sum = 0;
    for (let x = 0; x < TILE_SIZE; x++) {
        const ti = ((TILE_SIZE - 1) * TILE_SIZE + x) * 4;
        const bi = (0 * TILE_SIZE + x) * 4;
        sum += (Math.abs(topData[ti] - bottomData[bi])
            + Math.abs(topData[ti + 1] - bottomData[bi + 1])
            + Math.abs(topData[ti + 2] - bottomData[bi + 2])) / 3;
    }
    return sum / TILE_SIZE;
}

describe("GT01 temperate terrain tiles (DS15 / DS03)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/terrain-temperate/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);

    test("sprite.json conforms to 48x48 atlas contract with 272 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([48, 48]);
        expect(config.facings).toBe(1);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(272);
    });

    test("all 272 frames render deterministically and fully opaque", () => {
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const first = render(animation, frame, total);
            const second = render(animation, frame, total);
            expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
            expect(first.every((value, i) => i % 4 !== 3 || value === 255)).toBe(true);
        }
    });

    test("plain temperate materials stay within DS03 HSL ceilings and <= 8% spread", () => {
        const groundMats = ["shore", "ground", "earth", "road"];
        const waterLum = meanLumRegion(render("water", 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);

        for (const mat of groundMats) {
            for (let variant = 0; variant < 4; variant++) {
                const data = render(mat, variant, 4);
                let sumS = 0;
                let sumL = 0;
                const lValues = [];
                for (let i = 0; i < data.length; i += 4) {
                    const { s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
                    sumS += s;
                    sumL += l;
                    lValues.push(l);
                }
                const pxCount = data.length / 4;
                const meanS = sumS / pxCount;
                const meanL = sumL / pxCount;
                const minL = Math.min(...lValues);
                const maxL = Math.max(...lValues);

                expect(meanS).toBeLessThanOrEqual(28);
                expect(meanL).toBeGreaterThanOrEqual(30);
                expect(meanL).toBeLessThanOrEqual(45);
                expect(maxL - minL).toBeLessThanOrEqual(8.0);
                expect(meanLumRegion(data, 0, 0, TILE_SIZE, TILE_SIZE)).toBeGreaterThan(waterLum + 10);
            }
        }
    });

    test("DS15 §7 Check 1: plain variants and 16-mask transitions join seamlessly", () => {
        // Plain variants share identical border pixels
        for (const mat of ["shore", "ground", "earth", "road"]) {
            const v0 = render(mat, 0, 4);
            const v2 = render(mat, 2, 4);
            expect(edgeDiffH(v0, v2)).toBeLessThan(6);
            expect(edgeDiffV(v0, v2)).toBeLessThan(6);
        }

        // Transition mask seam pairs (matching shared corner edges)
        for (const [low, high] of TRANSITION_PAIRS) {
            const anim = `${low}-${high}`;
            const m6 = render(anim, 6, 16);   // TR+BR high
            const m9 = render(anim, 9, 16);   // TL+BL high (matches m6 right edge)
            const m12 = render(anim, 12, 16); // BR+BL high
            const m3 = render(anim, 3, 16);   // TL+TR high (matches m12 bottom edge)
            const m15 = render(anim, 15, 16); // all high
            const m0 = render(anim, 0, 16);   // all low

            expect(edgeDiffH(m6, m9)).toBeLessThan(6);
            expect(edgeDiffV(m12, m3)).toBeLessThan(6);
            expect(edgeDiffH(m0, m6)).toBeLessThan(6);
            expect(edgeDiffH(m15, m9)).toBeLessThan(6);
            expect(edgeDiffH(m9, m0)).toBeLessThan(6);
            expect(edgeDiffV(m0, m12)).toBeLessThan(6);
            expect(edgeDiffV(m15, m3)).toBeLessThan(6);
            expect(edgeDiffV(m3, m0)).toBeLessThan(6);
        }
    });

    test("DS15 §7 Check 3: cliffs and water read distinctly in greyscale", () => {
        const cliffSouth = render("cliff", 0, 12);
        const lipLum = meanLumRegion(cliffSouth, 0, 6, TILE_SIZE, 6);
        const faceLum = meanLumRegion(cliffSouth, 0, 12, TILE_SIZE, 28);
        expect(lipLum - faceLum).toBeGreaterThanOrEqual(35);

        const waterLum = meanLumRegion(render("water", 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);
        for (const mat of ["shore", "ground", "earth", "road"]) {
            const matLum = meanLumRegion(render(mat, 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);
            expect(matLum - waterLum).toBeGreaterThan(10);
        }
    });
});

describe("GT02 desert terrain tiles (DS15 / DS03)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/terrain-desert/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);
    const renderDesert = (animation, frame, frames = 1) => renderWith(drawDesertFrame, animation, frame, frames);

    test("sprite.json conforms to 48x48 atlas contract with 272 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([48, 48]);
        expect(config.facings).toBe(1);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(272);
    });

    test("all 272 frames render deterministically and fully opaque", () => {
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const first = renderDesert(animation, frame, total);
            const second = renderDesert(animation, frame, total);
            expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
            expect(first.every((value, i) => i % 4 !== 3 || value === 255)).toBe(true);
        }
    });

    test("plain desert materials stay within DS03 HSL ceilings and <= 8% spread", () => {
        const groundMats = ["shore", "ground", "earth", "road"];
        const waterLum = meanLumRegion(renderDesert("water", 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);

        for (const mat of groundMats) {
            for (let variant = 0; variant < 4; variant++) {
                const data = renderDesert(mat, variant, 4);
                let sumS = 0;
                let sumL = 0;
                const lValues = [];
                for (let i = 0; i < data.length; i += 4) {
                    const { s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
                    sumS += s;
                    sumL += l;
                    lValues.push(l);
                }
                const pxCount = data.length / 4;
                const meanS = sumS / pxCount;
                const meanL = sumL / pxCount;
                const minL = Math.min(...lValues);
                const maxL = Math.max(...lValues);

                expect(meanS).toBeLessThanOrEqual(28);
                expect(meanL).toBeGreaterThanOrEqual(35);
                expect(meanL).toBeLessThanOrEqual(62);
                expect(maxL - minL).toBeLessThanOrEqual(8.0);
                expect(meanLumRegion(data, 0, 0, TILE_SIZE, TILE_SIZE)).toBeGreaterThan(waterLum + 10);
            }
        }
    });

    test("DS15 §7 Check 1: plain variants and 16-mask transitions join seamlessly", () => {
        for (const mat of ["shore", "ground", "earth", "road"]) {
            const v0 = renderDesert(mat, 0, 4);
            const v2 = renderDesert(mat, 2, 4);
            expect(edgeDiffH(v0, v2)).toBeLessThan(6);
            expect(edgeDiffV(v0, v2)).toBeLessThan(6);
        }

        for (const [low, high] of TRANSITION_PAIRS) {
            const anim = `${low}-${high}`;
            const m6 = renderDesert(anim, 6, 16);
            const m9 = renderDesert(anim, 9, 16);
            const m12 = renderDesert(anim, 12, 16);
            const m3 = renderDesert(anim, 3, 16);
            const m15 = renderDesert(anim, 15, 16);
            const m0 = renderDesert(anim, 0, 16);

            expect(edgeDiffH(m6, m9)).toBeLessThan(6);
            expect(edgeDiffV(m12, m3)).toBeLessThan(6);
            expect(edgeDiffH(m0, m6)).toBeLessThan(6);
            expect(edgeDiffH(m15, m9)).toBeLessThan(6);
            expect(edgeDiffH(m9, m0)).toBeLessThan(6);
            expect(edgeDiffV(m0, m12)).toBeLessThan(6);
            expect(edgeDiffV(m15, m3)).toBeLessThan(6);
            expect(edgeDiffV(m3, m0)).toBeLessThan(6);
        }
    });

    test("DS15 §7 Check 3: cliffs and water read distinctly in greyscale", () => {
        const cliffSouth = renderDesert("cliff", 0, 12);
        const lipLum = meanLumRegion(cliffSouth, 0, 6, TILE_SIZE, 6);
        const faceLum = meanLumRegion(cliffSouth, 0, 12, TILE_SIZE, 28);
        expect(lipLum - faceLum).toBeGreaterThanOrEqual(35);

        const waterLum = meanLumRegion(renderDesert("water", 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);
        for (const mat of ["shore", "ground", "earth", "road"]) {
            const matLum = meanLumRegion(renderDesert(mat, 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);
            expect(matLum - waterLum).toBeGreaterThan(10);
        }
    });
});

describe("GT03 winter terrain tiles (DS15 / DS03)", () => {
    const spriteJsonPath = path.join(process.cwd(), "art/shared/terrain-winter/sprite.json");
    const rawConfig = JSON.parse(fs.readFileSync(spriteJsonPath, "utf8"));
    const { config, errors } = normalizeSpriteConfig(rawConfig);
    const renderWinter = (animation, frame, frames = 1) => renderWith(drawWinterFrame, animation, frame, frames);

    test("sprite.json conforms to 48x48 atlas contract with 272 frames", () => {
        expect(errors).toEqual([]);
        expect(config.size).toEqual([48, 48]);
        expect(config.facings).toBe(1);
        expect(config.team).toBe(false);
        expect(expectedFrames(config)).toHaveLength(272);
    });

    test("all 272 frames render deterministically and fully opaque", () => {
        for (const { animation, frame } of expectedFrames(config)) {
            const total = config.animations[animation].frames;
            const first = renderWinter(animation, frame, total);
            const second = renderWinter(animation, frame, total);
            expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
            expect(first.every((value, i) => i % 4 !== 3 || value === 255)).toBe(true);
        }
    });

    test("plain winter materials stay within DS03 HSL ceilings and <= 8% spread", () => {
        const groundMats = ["shore", "ground", "earth", "road"];
        const waterLum = meanLumRegion(renderWinter("water", 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);

        for (const mat of groundMats) {
            for (let variant = 0; variant < 4; variant++) {
                const data = renderWinter(mat, variant, 4);
                let sumS = 0;
                let sumL = 0;
                const lValues = [];
                for (let i = 0; i < data.length; i += 4) {
                    const { s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
                    sumS += s;
                    sumL += l;
                    lValues.push(l);
                }
                const pxCount = data.length / 4;
                const meanS = sumS / pxCount;
                const meanL = sumL / pxCount;
                const minL = Math.min(...lValues);
                const maxL = Math.max(...lValues);

                expect(meanS).toBeLessThanOrEqual(28);
                expect(meanL).toBeGreaterThanOrEqual(40);
                expect(meanL).toBeLessThanOrEqual(72);
                expect(maxL - minL).toBeLessThanOrEqual(8.0);
                expect(meanLumRegion(data, 0, 0, TILE_SIZE, TILE_SIZE)).toBeGreaterThan(waterLum + 10);
            }
        }
    });

    test("DS15 §7 Check 1: plain variants and 16-mask transitions join seamlessly", () => {
        for (const mat of ["shore", "ground", "earth", "road"]) {
            const v0 = renderWinter(mat, 0, 4);
            const v2 = renderWinter(mat, 2, 4);
            expect(edgeDiffH(v0, v2)).toBeLessThan(6);
            expect(edgeDiffV(v0, v2)).toBeLessThan(6);
        }

        for (const [low, high] of TRANSITION_PAIRS) {
            const anim = `${low}-${high}`;
            const m6 = renderWinter(anim, 6, 16);
            const m9 = renderWinter(anim, 9, 16);
            const m12 = renderWinter(anim, 12, 16);
            const m3 = renderWinter(anim, 3, 16);
            const m15 = renderWinter(anim, 15, 16);
            const m0 = renderWinter(anim, 0, 16);

            expect(edgeDiffH(m6, m9)).toBeLessThan(6);
            expect(edgeDiffV(m12, m3)).toBeLessThan(6);
            expect(edgeDiffH(m0, m6)).toBeLessThan(6);
            expect(edgeDiffH(m15, m9)).toBeLessThan(6);
            expect(edgeDiffH(m9, m0)).toBeLessThan(6);
            expect(edgeDiffV(m0, m12)).toBeLessThan(6);
            expect(edgeDiffV(m15, m3)).toBeLessThan(6);
            expect(edgeDiffV(m3, m0)).toBeLessThan(6);
        }
    });

    test("DS15 §7 Check 3: cliffs and water read distinctly in greyscale", () => {
        const cliffSouth = renderWinter("cliff", 0, 12);
        const lipLum = meanLumRegion(cliffSouth, 0, 6, TILE_SIZE, 6);
        const faceLum = meanLumRegion(cliffSouth, 0, 12, TILE_SIZE, 28);
        expect(lipLum - faceLum).toBeGreaterThanOrEqual(35);

        const waterLum = meanLumRegion(renderWinter("water", 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);
        for (const mat of ["shore", "ground", "earth", "road"]) {
            const matLum = meanLumRegion(renderWinter(mat, 0, 4), 0, 0, TILE_SIZE, TILE_SIZE);
            expect(matLum - waterLum).toBeGreaterThan(10);
        }
    });
});

describe("Versions of one tile fit each other (M12)", () => {
    const climates = { temperate: drawFrame, desert: drawDesertFrame, winter: drawWinterFrame };

    test.each(Object.entries(climates))("%s: any two versions join without a seam and none are alike", (climate, drawer) => {
        const { animations } = JSON.parse(fs.readFileSync(path.join(process.cwd(), `art/shared/terrain-${climate}/sprite.json`), "utf8"));
        const draw = (animation, frame) => renderWith(drawer, animation, frame, animations[animation].frames);
        const allDiffer = (tiles) => expect(new Set(tiles.map((t) => Buffer.from(t).toString("base64"))).size).toBe(tiles.length);

        for (const material of ["shore", "ground", "earth", "road", "water-still"]) {
            const versions = Array.from({ length: animations[material].frames }, (_, i) => draw(material, i));
            allDiffer(versions);
            versions.forEach((tile, i) => {
                const next = versions[(i + 1) % versions.length];
                expect(edgeDiffH(tile, next)).toBeLessThan(6);
                expect(edgeDiffV(tile, next)).toBeLessThan(6);
            });
        }
        for (const [low, high] of TRANSITION_PAIRS) {
            const name = `${low}-${high}`;
            const versions = [0, 16, 32];
            allDiffer(versions.map((v) => draw(name, 6 + v)));
            for (const a of versions) {
                for (const b of versions) {
                    expect(edgeDiffH(draw(name, 6 + a), draw(name, 9 + b))).toBeLessThan(6);
                    expect(edgeDiffV(draw(name, 12 + a), draw(name, 3 + b))).toBeLessThan(6);
                }
            }
        }
    });
});
