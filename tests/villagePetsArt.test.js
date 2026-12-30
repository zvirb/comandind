/** @jest-environment node */
/**
 * GV21 — Verification for all 15 pets, stray animals, and village poultry sprites
 * under `art/shared/n-pet-<slug>/`.
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";
import { createSheetDrawer } from "../scripts/art/sliceSheet.js";
import { VILLAGE_PET_SPECS, spriteJsonForPet } from "../scripts/art/hd/animals/village-pets.mjs";

const ROOT = process.cwd();

describe("GV21 pets, stray animals and village poultry", () => {
    test("catalog defines all 15 required sprites with team: false and species-specific animations", () => {
        expect(VILLAGE_PET_SPECS).toHaveLength(15);
        const byId = new Map(VILLAGE_PET_SPECS.map((s) => [s.id, s]));
        expect(byId.size).toBe(15);
        for (const s of VILLAGE_PET_SPECS) {
            expect(s.id.startsWith("n-pet-")).toBe(true);
            expect(s.team).toBe(false);
            expect(s.animations.idle).toBeDefined();
        }
        for (const dog of ["n-pet-dog-shepherd", "n-pet-dog-terrier", "n-pet-dog-hound", "n-pet-dog-mountain"]) {
            expect(Object.keys(byId.get(dog).animations)).toEqual(expect.arrayContaining(["walk", "run", "sleep", "eat", "bark", "wag", "fall"]));
        }
        for (const cat of ["n-pet-cat-tabby", "n-pet-cat-ginger", "n-pet-cat-tuxedo"]) {
            expect(Object.keys(byId.get(cat).animations)).toEqual(expect.arrayContaining(["walk", "run", "sleep", "eat", "sit", "jump", "fall"]));
        }
        for (const bird of ["n-pet-pigeon", "n-pet-sparrow"]) {
            expect(Object.keys(byId.get(bird).animations)).toEqual(expect.arrayContaining(["walk", "run", "sleep", "eat", "fly", "fall"]));
        }
        expect(Object.keys(byId.get("n-pet-cage-bird").animations)).toEqual(expect.arrayContaining(["idle", "eat", "sleep", "sing"]));
        expect(Object.keys(byId.get("n-pet-hen-chicks").animations)).toEqual(expect.arrayContaining(["walk", "run", "sleep", "eat", "flutter", "fall"]));
        expect(Object.keys(byId.get("n-pet-cockerel").animations)).toEqual(expect.arrayContaining(["walk", "run", "sleep", "eat", "flutter", "crow", "fall"]));
        expect(Object.keys(byId.get("n-pet-duck").animations)).toEqual(expect.arrayContaining(["walk", "run", "sleep", "eat", "flutter", "water", "fall"]));
    });

    test.each(VILLAGE_PET_SPECS.map((s) => [s.id]))(
        "%s has valid sprite.json, draw.js, no team mask, and 0 clipped border pixels across every cell",
        async (id) => {
            const dir = path.join(ROOT, "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(raw).toEqual(spriteJsonForPet(id));
            expect(config.team).toBe(false);

            const img = await loadImage(path.join(dir, "sheet.png"));
            const layout = getSheetLayout(raw);
            const [fw, fh] = config.size;
            expect(img.width).toBe(layout.cols * fw);
            expect(img.height).toBe(layout.rows * fh);

            const full = createCanvas(img.width, img.height);
            const fctx = full.getContext("2d");
            fctx.drawImage(img, 0, 0);

            let clipped = 0;
            for (let r = 0; r < layout.rows; r++) {
                for (let c = 0; c < layout.cols; c++) {
                    const data = fctx.getImageData(c * fw, r * fh, fw, fh).data;
                    let opaque = 0;
                    let hit = false;
                    for (let y = 0; y < fh; y++) {
                        for (let x = 0; x < fw; x++) {
                            const a = data[(y * fw + x) * 4 + 3];
                            if (a > 64) opaque++;
                            if (a > 128 && (x === 0 || x === fw - 1 || y === 0 || y === fh - 1)) hit = true;
                        }
                    }
                    expect(opaque).toBeGreaterThan(20);
                    if (hit) clipped++;
                }
            }
            expect(clipped).toBe(0);

            const drawFrame = createSheetDrawer(dir, raw, "shared");
            const cell = createCanvas(fw, fh);
            const cctx = cell.getContext("2d");
            const sample = expectedFrames(config).filter((_, idx, arr) => idx === 0 || idx === arr.length - 1);
            for (const { animation, facing, frame } of sample) {
                cctx.clearRect(0, 0, fw, fh);
                drawFrame(cctx, { animation, facing, frame, layer: "base", width: fw, height: fh });
                const d = cctx.getImageData(0, 0, fw, fh).data;
                let any = 0;
                for (let i = 3; i < d.length; i += 4) if (d[i] > 64) any++;
                expect(any).toBeGreaterThan(20);
            }
            const checkFacing = config.facings > 3 ? 3 : 0;
            for (const [animName, animCfg] of Object.entries(config.animations)) {
                if (animCfg.frames < 2) continue;
                let prev = null;
                for (let f = 0; f < animCfg.frames; f++) {
                    cctx.clearRect(0, 0, fw, fh);
                    drawFrame(cctx, { animation: animName, facing: checkFacing, frame: f, layer: "base", width: fw, height: fh });
                    const buf = Buffer.from(cctx.getImageData(0, 0, fw, fh).data);
                    if (prev) expect(Buffer.compare(prev, buf)).not.toBe(0);
                    prev = buf;
                }
            }
        }
    );
});
