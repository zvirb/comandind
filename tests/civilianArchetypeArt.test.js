/**
 * GV30 — Verification for all 96 modular 1950s civilian archetype sprites
 * (24 archetypes x 4 climates), 2-channel non-military cloth-tint masks,
 * pale-blue medical armband (zero red cross), and fixed HD sun shadow asymmetry.
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    BODY_BUILDS,
    CIVILIAN_ARCHETYPES,
    CIVILIAN_CLIMATES,
    CIVILIAN_SPECS,
    IDLE_GESTURES
} from "../scripts/art/hd/civilians/archetypes-catalog.mjs";
import { REGIONAL_CLOTH_PALETTES, applyClothTintPixels } from "../src/rendering/clothTint.js";
import { suitsShared } from "../src/data/matchArt.js";

describe("GV30 modular 3D civilian archetype wardrobe rig", () => {
    test("defines all 24 archetypes across 4 climates (96 specs), 3 body builds, and 6 idle micro-gestures", () => {
        expect(CIVILIAN_ARCHETYPES).toHaveLength(24);
        expect(CIVILIAN_CLIMATES).toEqual(["desert", "temperate", "winter", "wetland"]);
        expect(BODY_BUILDS).toEqual(["slight", "medium", "broad-or-stooped"]);
        expect(IDLE_GESTURES).toHaveLength(6);
        expect(CIVILIAN_SPECS).toHaveLength(96);
    });

    test("every GV30 sprite has valid sprite.json (team: false), no sheet.team.png, and a matching cloth-tint mask", () => {
        for (const spec of CIVILIAN_SPECS) {
            const dir = path.join(process.cwd(), "art/shared", spec.id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.cloth.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);
            expect(fs.existsSync(path.join(process.cwd(), "public/assets/cloth-masks", `${spec.id}.png`))).toBe(true);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(false);
            expect(config.facings).toBe(8);
            expect(Object.keys(config.animations)).toEqual(["walk", ...IDLE_GESTURES]);
        }
    });

    test("doctor-nurse (all 4 climates) has pale-blue armband and ZERO red-cross emblems", async () => {
        for (const climate of CIVILIAN_CLIMATES) {
            const id = `n-civ-doctor-nurse-${climate}`;
            const img = await loadImage(path.join(process.cwd(), "art/shared", id, "sheet.png"));
            const canvas = createCanvas(img.width, img.height);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const d = ctx.getImageData(0, 0, img.width, img.height).data;
            let brightRed = 0;
            let paleBlue = 0;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 128) continue;
                const r = d[i];
                const g = d[i + 1];
                const b = d[i + 2];
                if (r > 180 && g < 70 && b < 70) brightRed++;
                if (b > r + 25 && b > 140 && g > 110) paleBlue++;
            }
            expect(brightRed).toBe(0);
            expect(paleBlue).toBeGreaterThan(20);
        }
    });

    test("cloth-tint mask separates upper (R) & lower (G) and leaves unmasked pixels byte-identical", async () => {
        const sampleIds = [
            "n-civ-farmer-desert",
            "n-civ-market-seller-temperate",
            "n-civ-watchman-constable-winter",
            "n-civ-farmer-wetland"
        ];
        for (const id of sampleIds) {
            const baseImg = await loadImage(path.join(process.cwd(), "art/shared", id, "sheet.png"));
            const maskImg = await loadImage(path.join(process.cwd(), "art/shared", id, "sheet.cloth.png"));
            expect(maskImg.width).toBe(baseImg.width);
            expect(maskImg.height).toBe(baseImg.height);

            const bc = createCanvas(baseImg.width, baseImg.height);
            const bctx = bc.getContext("2d");
            bctx.drawImage(baseImg, 0, 0);
            const baseData = bctx.getImageData(0, 0, baseImg.width, baseImg.height).data;

            const mc = createCanvas(maskImg.width, maskImg.height);
            const mctx = mc.getContext("2d");
            mctx.drawImage(maskImg, 0, 0);
            const maskData = mctx.getImageData(0, 0, maskImg.width, maskImg.height).data;

            let upperCount = 0;
            let lowerCount = 0;
            let blueChannel = 0;
            for (let i = 0; i < maskData.length; i += 4) {
                if (maskData[i + 3] === 0) continue;
                if (maskData[i] > 200) upperCount++;
                if (maskData[i + 1] > 200) lowerCount++;
                if (maskData[i + 2] > 0) blueChannel++;
            }
            expect(upperCount).toBeGreaterThan(100);
            expect(lowerCount).toBeGreaterThan(100);
            expect(blueChannel).toBe(0);

            const tinted = applyClothTintPixels(baseData, maskData, REGIONAL_CLOTH_PALETTES.desert[0].upper, REGIONAL_CLOTH_PALETTES.desert[0].lower);
            let mismatches = 0;
            for (let i = 0; i < maskData.length; i += 4) {
                if (maskData[i] === 0 && maskData[i + 1] === 0) {
                    if (
                        tinted[i] !== baseData[i]
                        || tinted[i + 1] !== baseData[i + 1]
                        || tinted[i + 2] !== baseData[i + 2]
                        || tinted[i + 3] !== baseData[i + 3]
                    ) {
                        mismatches++;
                    }
                }
            }
            expect(mismatches).toBe(0);
        }
    });

    test("fixed HD sun shadows do not horizontally mirror opposite facings and frames stay unclipped", async () => {
        const samples = ["n-civ-doctor-nurse-desert", "n-civ-farmer-wetland", "n-civ-mayor-councillor-temperate", "n-civ-village-elder-winter"];
        for (const id of samples) {
            const dir = path.join(process.cwd(), "art/shared", id);
            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config } = normalizeSpriteConfig(raw);
            const { drawFrame } = await import(`../art/shared/${id}/draw.js`);
            const [w, h] = config.size;
            const c = createCanvas(w, h);
            const ctx = c.getContext("2d");

            let clipped = 0;
            for (const { animation, facing, frame } of expectedFrames(config)) {
                ctx.clearRect(0, 0, w, h);
                drawFrame(ctx, { layer: "base", animation, facing, frame, width: w, height: h, facings: config.facings });
                const d = ctx.getImageData(0, 0, w, h).data;
                let edge = false;
                for (let x = 0; x < w && !edge; x++) {
                    if (d[x * 4 + 3] > 180 || d[((h - 1) * w + x) * 4 + 3] > 180) edge = true;
                }
                for (let y = 0; y < h && !edge; y++) {
                    if (d[(y * w) * 4 + 3] > 180 || d[(y * w + (w - 1)) * 4 + 3] > 180) edge = true;
                }
                if (edge) clipped++;
            }
            expect(clipped).toBe(0);

            // Facing 2 (East) vs Facing 6 (West) must NOT be horizontal mirrors (fixed sun!)
            ctx.clearRect(0, 0, w, h);
            drawFrame(ctx, { layer: "base", animation: "walk", facing: 2, frame: 0, width: w, height: h, facings: 8 });
            const eData = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
            ctx.clearRect(0, 0, w, h);
            drawFrame(ctx, { layer: "base", animation: "walk", facing: 6, frame: 0, width: w, height: h, facings: 8 });
            const wData = ctx.getImageData(0, 0, w, h).data;
            let mirrorDiffs = 0;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const a = (y * w + x) * 4;
                    const b = (y * w + (w - 1 - x)) * 4;
                    if (Math.abs(eData[a + 3] - wData[b + 3]) > 40) mirrorDiffs++;
                }
            }
            expect(mirrorDiffs).toBeGreaterThan(20);
        }

        // Climate isolation via matchArt.js
        expect(suitsShared("n-civ-farmer-wetland", { climate: "jungle" })).toBe(true);
        expect(suitsShared("n-civ-farmer-wetland", { climate: "winter" })).toBe(false);
        expect(suitsShared("n-civ-farmer-desert", { climate: "desert" })).toBe(true);
    });
});
