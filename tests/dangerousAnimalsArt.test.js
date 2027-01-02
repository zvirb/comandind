/** @jest-environment node */
/**
 * GV25 — Verification for all 36 dangerous-animal, young-one, and sign sprites
 * under `art/shared/n-beast-<slug>/`.
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";
import { createSheetDrawer } from "../scripts/art/sliceSheet.js";
import {
    AQUATIC_CREATURE_ANIMS,
    CREATURE_ANIMS,
    DANGEROUS_ANIMAL_SPECS,
    spriteJsonForBeast
} from "../scripts/art/hd/animals/dangerous-animals.mjs";

const ROOT = process.cwd();
const REQUIRED_CREATURE_ANIMS = Object.keys(CREATURE_ANIMS);
const REQUIRED_AQUATIC_ANIMS = Object.keys(AQUATIC_CREATURE_ANIMS);
const SIGN_IDS = new Set(["n-beast-den-cave", "n-beast-den-burrow", "n-beast-tracks", "n-beast-bones"]);

describe("GV25 dangerous animals of every region", () => {
    test("catalog defines all 36 sprites with team: false and complete animation sets", () => {
        expect(DANGEROUS_ANIMAL_SPECS).toHaveLength(36);
        const ids = new Set(DANGEROUS_ANIMAL_SPECS.map((s) => s.id));
        expect(ids.size).toBe(36);
        for (const s of DANGEROUS_ANIMAL_SPECS) {
            expect(s.id.startsWith("n-beast-")).toBe(true);
            expect(s.team).toBe(false);
        }
        // Markus's six come first (with white wolf variant right after wolf)
        expect(DANGEROUS_ANIMAL_SPECS.slice(0, 7).map((s) => s.id)).toEqual([
            "n-beast-wolf",
            "n-beast-white-wolf",
            "n-beast-alligator",
            "n-beast-crocodile",
            "n-beast-black-panther",
            "n-beast-brown-bear",
            "n-beast-polar-bear"
        ]);
    });

    test.each(DANGEROUS_ANIMAL_SPECS.map((s) => [s.id, s]))(
        "%s has valid sprite.json, draw.js, no team mask, and 0 clipped border pixels across every cell",
        async (id, spec) => {
            const dir = path.join(ROOT, "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(raw).toEqual(spriteJsonForBeast(id));
            expect(config.team).toBe(false);

            if (!SIGN_IDS.has(id)) {
                const required = spec.aquatic ? REQUIRED_AQUATIC_ANIMS : REQUIRED_CREATURE_ANIMS;
                for (const name of required) {
                    expect(config.animations[name]).toBeDefined();
                }
            }

            // Fast single-load scan of every cell in sheet.png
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
                            const idx = (y * fw + x) * 4;
                            const a = data[idx + 3];
                            if (a > 64) opaque++;
                            if (a > 128 && (x === 0 || x === fw - 1 || y === 0 || y === fh - 1)) {
                                hit = true;
                            }
                            if (id === "n-beast-bones" && a > 64) {
                                const rr = data[idx];
                                const gg = data[idx + 1];
                                const bb = data[idx + 2];
                                expect(rr > 150 && rr > gg * 1.6 && rr > bb * 1.6).toBe(false);
                            }
                        }
                    }
                    expect(opaque).toBeGreaterThan(20);
                    if (hit) clipped++;
                }
            }
            expect(clipped).toBe(0);

            // Spot-check draw.js wiring via createSheetDrawer on first and last animations
            const drawFrame = createSheetDrawer(dir, raw, "shared");
            const cell = createCanvas(fw, fh);
            const cctx = cell.getContext("2d");
            const sampleFrames = expectedFrames(config).filter((_, idx, arr) => idx === 0 || idx === arr.length - 1);
            for (const { animation, facing, frame } of sampleFrames) {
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
