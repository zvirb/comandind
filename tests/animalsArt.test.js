/** @jest-environment node */
/**
 * Automated verification for all 12 3D HD PBR animal sprite sheets (RA12).
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { ANIMAL_CATALOG, ANIMAL_DENSITY, ANIMAL_DISPLAY_SCALE, ANIMAL_FACINGS, spriteJsonForAnimal } from "../scripts/art/hd/animals/animals.mjs";
import { createSheetDrawer } from "../scripts/art/sliceSheet.js";
import { SPECIES, animalSpriteId } from "../src/game/livestock.js";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";

const ROOT = process.cwd();

describe("RA12 3D HD PBR animal sprites (12 species, 16 facings)", () => {
    const speciesList = Object.keys(SPECIES);

    test("SPECIES in livestock.js and ANIMAL_CATALOG cover the exact same 12 species", () => {
        expect(speciesList.sort()).toEqual(Object.keys(ANIMAL_CATALOG).sort());
        expect(speciesList).toHaveLength(12);
    });

    test.each(speciesList)("%s has valid sprite.json, draw.js, and sheet.png with 0 clipped border pixels", (species) => {
        const id = animalSpriteId(species);
        const dir = path.join(ROOT, "art/shared", id);
        expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
        expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
        expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);

        const rawCfg = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(rawCfg);
        expect(errors).toEqual([]);
        expect(rawCfg).toEqual(spriteJsonForAnimal(species));
        expect(config.facings).toBe(ANIMAL_FACINGS);
        expect(config.team).toBe(false);
        expect(rawCfg.density).toBe(ANIMAL_DENSITY);
        expect(rawCfg.displayScale).toBe(ANIMAL_DISPLAY_SCALE);

        const drawFrame = createSheetDrawer(dir, rawCfg, "shared");
        const [w, h] = config.size;
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");

        const facingDigests = new Set();
        const animDigests = new Set();
        for (const { animation, facing, frame } of expectedFrames(config)) {
            ctx.clearRect(0, 0, w, h);
            drawFrame(ctx, { animation, facing, frame, layer: "base", width: w, height: h });
            const data = ctx.getImageData(0, 0, w, h).data;

            let opaque = 0;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const a = data[(y * w + x) * 4 + 3];
                    if (a > 20) opaque++;
                    // Outer 1px border must never clip body or shadow (3px shadow rim taper guarantees alpha <= 2)
                    if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
                        expect(a).toBeLessThanOrEqual(2);
                    }
                    if (species !== "hen" && a > 140) {
                        const r = data[(y * w + x) * 4];
                        const g = data[(y * w + x) * 4 + 1];
                        const b = data[(y * w + x) * 4 + 2];
                        expect(r > 165 && g < 55 && b < 55).toBe(false);
                    }
                }
            }
            expect(opaque).toBeGreaterThan(80);

            if (animation === "idle" && frame === 0) {
                facingDigests.add(Buffer.from(data).toString("base64"));
            }
            if (facing === 3 && frame === 0) {
                animDigests.add(Buffer.from(data).toString("base64"));
            }
        }
        // Every multi-frame animation must advance visually between consecutive frames
        for (const [animName, animCfg] of Object.entries(config.animations)) {
            if (animCfg.frames < 2) continue;
            let prev = null;
            for (let f = 0; f < animCfg.frames; f++) {
                ctx.clearRect(0, 0, w, h);
                drawFrame(ctx, { animation: animName, facing: 3, frame: f, layer: "base", width: w, height: h });
                const buf = Buffer.from(ctx.getImageData(0, 0, w, h).data);
                if (prev) expect(Buffer.compare(prev, buf)).not.toBe(0);
                prev = buf;
            }
        }
        // Distinct 3D silhouettes across all 16 facings and across animations
        expect(facingDigests.size).toBeGreaterThanOrEqual(12);
        expect(animDigests.size).toBeGreaterThanOrEqual(4);
    });
});
