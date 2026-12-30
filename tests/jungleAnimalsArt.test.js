/** @jest-environment node */
/**
 * GV101 — Verification for 19 peaceful jungle wildlife sprites
 * under `art/shared/n-jungle-<slug>/`.
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";
import { createSheetDrawer } from "../scripts/art/sliceSheet.js";
import { JUNGLE_ANIMAL_SPECS, spriteJsonForJungle } from "../scripts/art/hd/animals/jungle-animals.mjs";

const ROOT = process.cwd();
// Natural scarlet macaw plumage is excluded from the red blood-pixel heuristic.
const SCARLET_PLUMAGE_IDS = new Set(["n-jungle-macaw-pair", "n-jungle-parrot-flock"]);

describe("GV101 peaceful animals of the jungle", () => {
    test("catalog defines 19 jungle sprites with team: false and required animations", () => {
        expect(JUNGLE_ANIMAL_SPECS).toHaveLength(19);
        const byId = new Map(JUNGLE_ANIMAL_SPECS.map((s) => [s.id, s]));
        expect(byId.size).toBe(19);
        for (const s of JUNGLE_ANIMAL_SPECS) {
            expect(s.id.startsWith("n-jungle-")).toBe(true);
            expect(s.team).toBe(false);
            expect(s.animations.idle).toBeDefined();
        }
        for (const id of ["n-jungle-monkey-macaque", "n-jungle-monkey-capuchin"]) {
            expect(Object.keys(byId.get(id).animations)).toEqual(
                expect.arrayContaining(["idle", "sit", "walk", "run", "climb", "leap", "shout", "steal", "eat", "rest", "alarm", "fall"])
            );
        }
        expect(Object.keys(byId.get("n-jungle-buffalo-cart").animations)).toEqual(
            expect.arrayContaining(["idle", "walk", "run", "rest", "alarm", "fall"])
        );
        expect(Object.keys(byId.get("n-jungle-buffalo-plough").animations)).toEqual(
            expect.arrayContaining(["idle", "walk", "run", "wade", "rest", "alarm", "fall"])
        );
        expect(Object.keys(byId.get("n-jungle-turtles-log").animations)).toEqual(
            expect.arrayContaining(["idle", "rest", "eat", "alarm", "dive", "fall"])
        );
        expect(Object.keys(byId.get("n-jungle-fireflies").animations)).toEqual(
            expect.arrayContaining(["idle", "fly", "alarm"])
        );
    });

    test.each(JUNGLE_ANIMAL_SPECS.map((s) => [s.id]))(
        "%s has valid sprite.json, draw.js, no team mask, zero blood pixels, and 0 clipped border pixels",
        async (id) => {
            const dir = path.join(ROOT, "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(raw).toEqual(spriteJsonForJungle(id));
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
            let bloodPixels = 0;
            const checkBlood = !SCARLET_PLUMAGE_IDS.has(id);
            for (let r = 0; r < layout.rows; r++) {
                for (let c = 0; c < layout.cols; c++) {
                    const data = fctx.getImageData(c * fw, r * fh, fw, fh).data;
                    let visible = 0;
                    let hit = false;
                    for (let y = 0; y < fh; y++) {
                        for (let x = 0; x < fw; x++) {
                            const i = (y * fw + x) * 4;
                            const red = data[i];
                            const green = data[i + 1];
                            const blue = data[i + 2];
                            const a = data[i + 3];
                            if (a > 24) visible++;
                            if (a > 2 && (x === 0 || x === fw - 1 || y === 0 || y === fh - 1)) hit = true;
                            if (checkBlood && a > 140 && red > 165 && green < 55 && blue < 55) bloodPixels++;
                        }
                    }
                    expect(visible).toBeGreaterThan(20);
                    if (hit) clipped++;
                }
            }
            expect(clipped).toBe(0);
            expect(bloodPixels).toBe(0);

            const drawFrame = createSheetDrawer(dir, raw, "shared");
            const cell = createCanvas(fw, fh);
            const cctx = cell.getContext("2d");
            const sample = expectedFrames(config).filter((_, idx, arr) => idx === 0 || idx === arr.length - 1);
            for (const { animation, facing, frame } of sample) {
                cctx.clearRect(0, 0, fw, fh);
                drawFrame(cctx, { animation, facing, frame, layer: "base", width: fw, height: fh });
                const d = cctx.getImageData(0, 0, fw, fh).data;
                let any = 0;
                for (let i = 3; i < d.length; i += 4) if (d[i] > 24) any++;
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
