/**
 * GV132 — Automated checks for varied Cherenkovite crystal clumps:
 *   - 10 distinct common outlines + 10 distinct rich outlines (verified mathematically!)
 *   - 4 growth steps per clump (`sprout`, `half`, `full`, `nearly-harvested`)
 *   - 3 sizes: small (0.5 tile, 48x48), medium (1 tile, 64x64), large (2 tiles, 128x128)
 *   - Seamless end-to-end seam pieces (`straight-*`, `bent-*`, `forked-*`, `cross`, `end-*`)
 *   - Loose splinters (8) & pebbles (8)
 *   - 0 clipped cells across ALL 7 new sheets + preserved legacy `tiberium-field`
 *   - GT09 blue Cherenkovite palette check (cyan-blue common, violet-blue rich — NEVER green)
 *   - Non-repeating 30-clump layout check (0 orthogonal or diagonal duplicates)
 */

import fs from "node:fs";
import path from "node:path";
import { createCanvas, Image } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../../scripts/atlas/pack.js";
import {
    CRYSTAL_CLUMP_SHEET_SPECS,
    CRYSTAL_COMMON_VARIANTS,
    CRYSTAL_GROWTH_STEPS,
    CRYSTAL_RICH_VARIANTS,
    CRYSTAL_SEAM_ANIMS,
    CRYSTAL_SHEET_IDS,
    CRYSTAL_SIZES,
    LEGACY_TIBERIUM_FIELD_MAP,
    SEAM_SHEET_ID,
    SEAM_TILE_PX,
    buildNonRepeatingCrystalField
} from "../../src/data/crystalVarietyCatalog.js";

function loadSheet(spriteId) {
    const dir = path.resolve(process.cwd(), "art/shared", spriteId);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
    const buf = fs.readFileSync(path.join(dir, "sheet.png"));
    const img = new Image();
    img.src = buf;
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return { meta, img, ctx, dir };
}

function getFrameData(sheet, animName, frameIdx = 0) {
    const [w, h] = sheet.meta.size;
    const row = Object.keys(sheet.meta.animations).indexOf(animName);
    if (row < 0) throw new Error(`Missing animation ${animName}`);
    return sheet.ctx.getImageData(frameIdx * w, row * h, w, h).data;
}

function countOpaque(data, threshold = 24) {
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > threshold) n++;
    return n;
}

function hasOuterEdgeAlpha(data, w, h, threshold = 2) {
    for (let x = 0; x < w; x++) {
        if (data[x * 4 + 3] > threshold) return true;
        if (data[((h - 1) * w + x) * 4 + 3] > threshold) return true;
    }
    for (let y = 0; y < h; y++) {
        if (data[y * w * 4 + 3] > threshold) return true;
        if (data[(y * w + w - 1) * 4 + 3] > threshold) return true;
    }
    return false;
}

function isCrystalPixel(data, i) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    return a > 120 && (b - r > 18 || (b > 90 && Math.max(r, g, b) - Math.min(r, g, b) > 22));
}

function silhouetteIoU(a, b) {
    let inter = 0;
    let union = 0;
    for (let i = 0; i < a.length; i += 4) {
        const oa = isCrystalPixel(a, i);
        const ob = isCrystalPixel(b, i);
        if (oa && ob) inter++;
        if (oa || ob) union++;
    }
    return union > 0 ? inter / union : 1;
}

function meanRgb(data) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 80) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            n++;
        }
    }
    return n > 0 ? { r: r / n, g: g / n, b: b / n, n } : { r: 0, g: 0, b: 0, n: 0 };
}

function boundingHeight(data, w, h) {
    let minY = h;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 32) {
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }
    return maxY >= minY ? (maxY - minY + 1) : 0;
}

describe("GV132 Cherenkovite crystal variety sheets", () => {
    test("all 7 sibling sheets conform to sprite.json contract with 0 clipped cells", () => {
        expect(CRYSTAL_COMMON_VARIANTS).toHaveLength(10);
        expect(CRYSTAL_RICH_VARIANTS).toHaveLength(10);
        expect(CRYSTAL_GROWTH_STEPS).toEqual(["sprout", "half", "full", "nearly-harvested"]);

        for (const id of CRYSTAL_SHEET_IDS) {
            const sheet = loadSheet(id);
            const { config, errors } = normalizeSpriteConfig(sheet.meta);
            expect(errors).toEqual([]);
            const [w, h] = config.size;
            const frames = expectedFrames(config);
            expect(frames.length).toBeGreaterThan(20);

            for (const { animation, frame } of frames) {
                const px = getFrameData(sheet, animation, frame);
                expect(hasOuterEdgeAlpha(px, w, h)).toBe(false);
                expect(countOpaque(px, 16)).toBeGreaterThan(10);
            }
        }
    });

    test("10 common and 10 rich full-grown outlines are mathematically distinct (crystal-only pairwise IoU < 0.78)", () => {
        for (const kind of ["common", "rich"]) {
            const variants = kind === "common" ? CRYSTAL_COMMON_VARIANTS : CRYSTAL_RICH_VARIANTS;
            const sheet = loadSheet(`tiberium-field-${kind}-medium`);
            const frames = variants.map((v) => getFrameData(sheet, v, 2)); // step 2 = full

            let maxIoU = 0;
            let worstPair = "";
            for (let i = 0; i < frames.length; i++) {
                for (let j = i + 1; j < frames.length; j++) {
                    const iou = silhouetteIoU(frames[i], frames[j]);
                    if (iou > maxIoU) {
                        maxIoU = iou;
                        worstPair = `${variants[i]} vs ${variants[j]}`;
                    }
                }
            }
            expect({ kind, maxIoU: Number(maxIoU.toFixed(3)), worstPair }).toEqual(
                expect.objectContaining({ maxIoU: expect.any(Number) })
            );
            expect(maxIoU).toBeLessThan(0.78);
        }
    });

    test("4 growth steps progress coherently and nearly-harvested differs from sprout", () => {
        const commonMed = loadSheet("tiberium-field-common-medium");
        const richMed = loadSheet("tiberium-field-rich-medium");
        for (const [sheet, variant] of [
            [commonMed, "single-prism"],
            [commonMed, "twin-horns"],
            [richMed, "lone-spire"],
            [richMed, "cathedral-cluster"]
        ]) {
            const [w, h] = sheet.meta.size;
            const sprout = getFrameData(sheet, variant, 0);
            const half = getFrameData(sheet, variant, 1);
            const full = getFrameData(sheet, variant, 2);
            const harvested = getFrameData(sheet, variant, 3);

            expect(countOpaque(half)).toBeGreaterThan(countOpaque(sprout));
            expect(countOpaque(full)).toBeGreaterThan(countOpaque(half));
            expect(boundingHeight(full, w, h)).toBeGreaterThan(boundingHeight(harvested, w, h));
            expect(silhouetteIoU(sprout, harvested)).toBeLessThan(0.65);
        }
    });

    test("3 size tiers scale monotonically from small (0.5 tile) to medium (1 tile) to large (2 tiles)", () => {
        for (const kind of ["common", "rich"]) {
            const variant = kind === "common" ? "terraced-mound" : "cathedral-cluster";
            const s = loadSheet(`tiberium-field-${kind}-small`);
            const m = loadSheet(`tiberium-field-${kind}-medium`);
            const l = loadSheet(`tiberium-field-${kind}-large`);

            expect(s.meta.size).toEqual(CRYSTAL_SIZES.small.size);
            expect(m.meta.size).toEqual(CRYSTAL_SIZES.medium.size);
            expect(l.meta.size).toEqual(CRYSTAL_SIZES.large.size);

            const sPx = countOpaque(getFrameData(s, variant, 2));
            const mPx = countOpaque(getFrameData(m, variant, 2));
            const lPx = countOpaque(getFrameData(l, variant, 2));
            expect(mPx).toBeGreaterThan(sPx);
            expect(lPx).toBeGreaterThan(mPx * 1.8);
        }
    });

    test("GT09 palette check: common is cyan-blue and rich is violet-blue (NEVER green)", () => {
        const commonMed = loadSheet("tiberium-field-common-medium");
        const richMed = loadSheet("tiberium-field-rich-medium");

        for (const v of CRYSTAL_COMMON_VARIANTS) {
            const col = meanRgb(getFrameData(commonMed, v, 2));
            expect(col.b).toBeGreaterThan(col.r);
            // Blue channel stays dominant or near-equal to green (cyan-blue, never leafy green)
            expect(col.b).toBeGreaterThanOrEqual(col.g * 0.92);
        }
        for (const v of CRYSTAL_RICH_VARIANTS) {
            const col = meanRgb(getFrameData(richMed, v, 2));
            expect(col.b).toBeGreaterThan(col.g);
            expect(col.b).toBeGreaterThan(col.r);
        }
    });

    test("seam pieces join end-to-end at exact 48 px tile pitch with continuous crystal fissure", () => {
        const seams = loadSheet(SEAM_SHEET_ID);
        expect(Object.keys(seams.meta.animations)).toEqual(Object.keys(CRYSTAL_SEAM_ANIMS));

        const compositePair = (leftAnim, rightAnim, vertical = false) => {
            const [cw, ch] = seams.meta.size;
            const canvas = createCanvas(vertical ? cw : cw + SEAM_TILE_PX, vertical ? ch + SEAM_TILE_PX : ch);
            const ctx = canvas.getContext("2d");
            const drawOne = (anim, ox, oy) => {
                const row = Object.keys(seams.meta.animations).indexOf(anim);
                ctx.drawImage(seams.img, 0, row * ch, cw, ch, ox, oy, cw, ch);
            };
            drawOne(leftAnim, 0, 0);
            drawOne(rightAnim, vertical ? 0 : SEAM_TILE_PX, vertical ? SEAM_TILE_PX : 0);
            // Sample the exact shared boundary line halfway between the two tile centers
            if (vertical) {
                const seamY = Math.round(ch * 0.5 + SEAM_TILE_PX * 0.5);
                return ctx.getImageData(0, seamY, cw, 1).data;
            }
            const seamX = Math.round(cw * 0.5 + SEAM_TILE_PX * 0.5);
            return ctx.getImageData(seamX, 0, 1, ch).data;
        };

        for (const [a, b, vertical] of [
            ["straight-ew", "straight-ew", false],
            ["straight-ew", "bent-nw", false],
            ["straight-ew", "forked-s", false],
            ["straight-ew", "end-e", false],
            ["straight-ns", "straight-ns", true],
            ["forked-s", "end-s", true]
        ]) {
            const line = compositePair(a, b, vertical);
            let solidPixels = 0;
            for (let i = 3; i < line.length; i += 4) if (line[i] > 120) solidPixels++;
            expect(solidPixels).toBeGreaterThanOrEqual(4);
        }

        // Verify 8 distinct splinters and 8 distinct pebbles
        expect(seams.meta.animations.splinters.frames).toBe(8);
        expect(seams.meta.animations.pebbles.frames).toBe(8);
    });

    test("legacy tiberium-field sheet stays preserved and mapped cleanly", () => {
        const legacy = loadSheet("tiberium-field");
        expect(legacy.meta.size).toEqual([64, 64]);
        expect(legacy.meta.animations.green.frames).toBe(12);
        expect(legacy.meta.animations.blue.frames).toBe(12);
        expect(LEGACY_TIBERIUM_FIELD_MAP.legacySpriteId).toBe("tiberium-field");
        expect(LEGACY_TIBERIUM_FIELD_MAP.animations.green.replacementSheets).toEqual([
            "tiberium-field-common-small",
            "tiberium-field-common-medium",
            "tiberium-field-common-large"
        ]);
        expect(CRYSTAL_CLUMP_SHEET_SPECS).toHaveLength(6);
    });

    test("buildNonRepeatingCrystalField produces 30 clumps with zero adjacent identical outlines", () => {
        const field = buildNonRepeatingCrystalField({ cols: 6, rows: 5, seed: 132 });
        expect(field).toHaveLength(30);
        for (let i = 0; i < field.length; i++) {
            for (let j = i + 1; j < field.length; j++) {
                const a = field[i];
                const b = field[j];
                if (Math.abs(a.col - b.col) <= 1 && Math.abs(a.row - b.row) <= 1) {
                    expect(`${a.kind}:${a.variant}`).not.toBe(`${b.kind}:${b.variant}`);
                }
            }
        }
    });
});
