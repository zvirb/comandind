/**
 * @jest-environment node
 *
 * GV81 — Moving pictures of acid rain (PL06) and the great smog (PL10).
 * Verifies sprite existence, metadata, sheet dimensions, strict 2 px outer-ring
 * alpha = 0 on every frame, fog opacity ceiling (<= 0.60 per DS16 §5), and
 * 1950s story canon compliance.
 */
import fs from "fs";
import path from "path";
import { loadImage, createCanvas } from "canvas";
import {
    GV81_CATEGORIES,
    GV81_SPRITES,
    GV81_SPRITE_IDS,
    getGv81CategorySprites,
    getGv81SpriteSpec
} from "../../src/data/acidRainSmogCatalog.js";
import { hasAcidRainSmogSprites } from "../../src/dev/acidRainSmogViewer.js";

const ROOT = process.cwd();
const SHARED_DIR = path.join(ROOT, "art/shared");

function readSheetPixels(sheetPath) {
    return loadImage(sheetPath).then((img) => {
        const cv = createCanvas(img.width, img.height);
        const ctx = cv.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return {
            width: img.width,
            height: img.height,
            data: ctx.getImageData(0, 0, img.width, img.height).data
        };
    });
}

describe("GV81 acid rain and great smog animated sheets", () => {
    test("catalog defines all 13 non-colliding PL06/PL10 sheets with clean metadata", () => {
        expect(GV81_SPRITES.length).toBe(13);
        expect(new Set(GV81_SPRITE_IDS).size).toBe(13);
        expect(GV81_CATEGORIES.map((c) => c.id)).toEqual(["acid-rain", "great-smog"]);
        expect(getGv81CategorySprites("acid-rain").length).toBe(9);
        expect(getGv81CategorySprites("great-smog").length).toBe(4);
        for (const id of GV81_SPRITE_IDS) {
            expect(id.startsWith("n-acid-") || id.startsWith("n-smog-")).toBe(true);
            // Must never collide with GV28 `n-poll-*` or GV17 `n-smog-bank-*` / chimney / glow
            expect(id.startsWith("n-poll-")).toBe(false);
            expect(["n-smog-bank-1", "n-smog-bank-2", "n-smog-bank-3", "n-smog-bank-4", "n-smog-chimney", "n-smog-glow"]).not.toContain(id);
            const spec = getGv81SpriteSpec(id);
            expect(spec.team).toBe(false);
            expect(spec.anchor[0]).toBeGreaterThanOrEqual(0);
            expect(spec.anchor[0]).toBeLessThanOrEqual(1);
            expect(spec.anchor[1]).toBeGreaterThanOrEqual(0);
            expect(spec.anchor[1]).toBeLessThanOrEqual(1);
        }
    });

    test("hasAcidRainSmogSprites checks full manifest presence", () => {
        const fakeManifest = { sprites: Object.fromEntries(GV81_SPRITE_IDS.map((id) => [id, {}])) };
        expect(hasAcidRainSmogSprites(fakeManifest)).toBe(true);
        delete fakeManifest.sprites["n-smog-flare-bus"];
        expect(hasAcidRainSmogSprites(fakeManifest)).toBe(false);
    });

    test("every GV81 sheet exists with matching sprite.json, draw.js, dimensions, and strict 2 px alpha = 0 border", async () => {
        for (const spec of GV81_SPRITES) {
            const dir = path.join(SHARED_DIR, spec.id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);

            const json = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            expect(json.size).toEqual([...spec.size]);
            expect(json.anchor).toEqual([...spec.anchor]);
            expect(json.facings).toBe(spec.facings);
            expect(json.team).toBe(false);
            expect(Object.keys(json.animations)).toEqual(Object.keys(spec.animations));
            for (const [animName, def] of Object.entries(spec.animations)) {
                expect(json.animations[animName].frames).toBe(def.frames);
            }

            const [fw, fh] = spec.size;
            const cols = spec.facings > 1
                ? Object.values(spec.animations).reduce((sum, a) => sum + a.frames, 0)
                : Math.max(...Object.values(spec.animations).map((a) => a.frames));
            const rows = spec.facings > 1
                ? spec.facings
                : Object.keys(spec.animations).length;
            const pixels = await readSheetPixels(path.join(dir, "sheet.png"));
            expect(pixels.width).toBe(fw * cols);
            expect(pixels.height).toBe(fh * rows);

            // Verify strict 2 px outer-ring alpha = 0 on every cell
            const { data, width } = pixels;
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const x0 = c * fw;
                    const y0 = r * fh;
                    let maxBorderAlpha = 0;
                    for (let y = 0; y < fh; y++) {
                        for (let x = 0; x < fw; x++) {
                            if (x < 2 || x >= fw - 2 || y < 2 || y >= fh - 2) {
                                const a = data[((y0 + y) * width + (x0 + x)) * 4 + 3];
                                if (a > maxBorderAlpha) maxBorderAlpha = a;
                            }
                        }
                    }
                    expect(maxBorderAlpha).toBe(0);
                }
            }
        }
    });

    test("great smog and acid rain atmospheric overlays stay strictly <= 0.60 peak alpha (DS16 §5)", async () => {
        for (const id of ["n-acid-rain-overlay", "n-smog-roll-overlay"]) {
            const { data } = await readSheetPixels(path.join(SHARED_DIR, id, "sheet.png"));
            let maxAlpha = 0;
            for (let i = 3; i < data.length; i += 4) {
                if (data[i] > maxAlpha) maxAlpha = data[i];
            }
            expect(maxAlpha / 255).toBeLessThanOrEqual(0.60);
            expect(maxAlpha).toBeGreaterThan(25); // non-empty visible atmosphere
        }
    });

    test("GV81 catalog, viewer, and model sources contain zero forbidden canon terms", () => {
        const forbidden = [
            /\bmutant/i,
            /\bwalking machine/i,
            /\btiberium\b/i,
            /\bGDI\b/,
            /\bNod\b/,
            /\bForgotten\b/,
            /\bred cross\b/i,
            /\bblood\b/i,
            /\bsuffering child/i,
            /\bgreen crystal/i
        ];
        const files = [
            "src/data/acidRainSmogCatalog.js",
            "scripts/art/hd/weather/gv81Models.mjs",
            "scripts/art/hd/weather/generate-gv81-overlays.py"
        ];
        for (const rel of files) {
            const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
            // Strip comments before checking so safety rules in headers don't self-trigger
            const stripped = src
                .replace(/\/\*[\s\S]*?\*\//g, "")
                .replace(/\/\/.*$/gm, "")
                .replace(/"""[\s\S]*?"""/g, "")
                .replace(/#.*$/gm, "");
            for (const rx of forbidden) {
                expect(`${rel} matched ${rx}: ${rx.test(stripped)}`).toBe(`${rel} matched ${rx}: false`);
            }
        }
    });
});
