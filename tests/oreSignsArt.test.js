/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { climatesOf } from "../src/data/matchArt.js";
import { normalizeSpriteConfig } from "../scripts/atlas/pack.js";

const CLIMATES = ["temperate", "desert", "winter"];
const EXPECTED_ANIMS = [
    ["stain-iron", 4],
    ["stain-copper", 4],
    ["stain-limestone", 4],
    ["survey-stakes", 4],
    ["drill-rig", 4],
    ["core-box-iron", 2],
    ["core-box-copper", 2],
    ["core-box-limestone", 2],
    ["core-box-rock", 2],
    ["test-shaft", 4],
    ["patch-rock-floor", 4],
    ["overburden-clearing", 4],
    ["band-iron-wall", 4],
    ["band-copper-wall", 4],
    ["band-limestone-wall", 4],
    ["band-coal-wall", 4],
    ["soil-ironstone", 4],
    ["rocks-ironstone", 4],
    ["soil-copper-mountain", 4],
    ["rocks-copper-mountain", 4],
    ["soil-oil-basin", 4],
    ["rocks-oil-basin", 4]
];

const NO_BLUE_ANIMS = new Set([
    "stain-iron", "stain-copper", "stain-limestone",
    "patch-rock-floor", "overburden-clearing",
    "band-iron-wall", "band-copper-wall", "band-limestone-wall", "band-coal-wall",
    "soil-ironstone", "rocks-ironstone",
    "soil-copper-mountain", "rocks-copper-mountain",
    "soil-oil-basin", "rocks-oil-basin"
]);

describe("GV69: signs of ore below the ground (n-ore-signs-<climate>)", () => {
    for (const climate of CLIMATES) {
        const id = `n-ore-signs-${climate}`;
        const dir = path.resolve(process.cwd(), "art/shared", id);

        test(`${id} has valid 64x64 anchored manifest, single-climate routing, 0 clipped cells, and anti-crystal palette`, async () => {
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                const p = path.join(dir, f);
                expect(fs.existsSync(p)).toBe(true);
                expect(fs.statSync(p).size).toBeGreaterThan(0);
            }
            expect(climatesOf(id)).toEqual([climate]);

            const rawMeta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(rawMeta);
            expect(errors).toEqual([]);
            expect(config.size).toEqual([64, 64]);
            expect(config.anchor).toEqual([0.5, 0.5]);
            expect(config.facings).toBe(1);
            expect(config.team).toBe(false);

            const names = Object.keys(config.animations);
            expect(names).toEqual(EXPECTED_ANIMS.map(([n]) => n));
            for (const [name, count] of EXPECTED_ANIMS) {
                expect(config.animations[name].frames).toBe(count);
            }

            const [fw, fh] = config.size;
            const img = await loadImage(path.join(dir, "sheet.png"));
            expect(img.width).toBe(4 * fw);
            expect(img.height).toBe(names.length * fh);

            const canvas = createCanvas(img.width, img.height);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);

            const clipped = [];
            const empty = [];
            const blueCrystalHits = [];
            let copperStainGreenPixels = 0;
            let copperCoreGreenPixels = 0;

            for (let row = 0; row < names.length; row++) {
                const [animName, count] = EXPECTED_ANIMS[row];
                for (let col = 0; col < count; col++) {
                    const data = ctx.getImageData(col * fw, row * fh, fw, fh).data;
                    let edgeHit = 0;
                    let visible = 0;
                    for (let x = 0; x < fw; x++) {
                        if (data[x * 4 + 3] > 2) edgeHit++;
                        if (data[((fh - 1) * fw + x) * 4 + 3] > 2) edgeHit++;
                    }
                    for (let y = 0; y < fh; y++) {
                        if (data[(y * fw) * 4 + 3] > 2) edgeHit++;
                        if (data[(y * fw + (fw - 1)) * 4 + 3] > 2) edgeHit++;
                    }
                    for (let i = 0; i < data.length; i += 4) {
                        const r = data[i];
                        const g = data[i + 1];
                        const b = data[i + 2];
                        const a = data[i + 3];
                        if (a > 40) visible++;
                        if (a > 80 && NO_BLUE_ANIMS.has(animName) && b - r > 45 && b > 120) {
                            blueCrystalHits.push({ animName, col, r, g, b });
                        }
                        if (a > 80 && animName === "stain-copper" && g - r > 12 && g - b > 12) {
                            copperStainGreenPixels++;
                        }
                        if (a > 80 && animName === "core-box-copper" && g > r + 6 && g > b + 4) {
                            copperCoreGreenPixels++;
                        }
                    }
                    if (edgeHit > 0) clipped.push({ animName, col, edgeHit });
                    if (visible < 120) empty.push({ animName, col, visible });
                }
            }

            expect(clipped).toEqual([]);
            expect(empty).toEqual([]);
            expect(blueCrystalHits).toEqual([]);
            // M54 rule: copper ground stain is rust/ochre only (no green); trace green appears in core box only!
            expect(copperStainGreenPixels).toBe(0);
            expect(copperCoreGreenPixels).toBeGreaterThan(2);
        });

        test(`legacy n-quarry-${climate} files remain intact alongside GV69`, () => {
            const legacyDir = path.resolve(process.cwd(), "art/shared", `n-quarry-${climate}`);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                expect(fs.existsSync(path.join(legacyDir, f))).toBe(true);
            }
            const meta = JSON.parse(fs.readFileSync(path.join(legacyDir, "sprite.json"), "utf8"));
            expect(meta.animations["seam-steel-floor"]).toBeDefined();
            expect(meta.animations["seam-copper-floor"]).toBeDefined();
            expect(meta.animations["seam-concrete-floor"]).toBeDefined();
        });
    }
});
