/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { PROPAGANDA_SIGN_SPECS } from "../scripts/art/hd/propaganda-signs-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

describe("GV22 posters, leaflets, banners and shop signs of the three sides", () => {
    const localePath = path.join(process.cwd(), "public/locales/en/propaganda-signs.json");
    const locale = JSON.parse(fs.readFileSync(localePath, "utf8"));

    test("locale file supplies >= 8 posters per side plus banners, slogans, leaflets and GEC signs", () => {
        for (const side of ["uncc", "nalf", "gec"]) {
            expect(locale[side].posters.length).toBeGreaterThanOrEqual(8);
            expect(locale[side].banner).toBeTruthy();
            expect(locale[side].slogan).toBeTruthy();
            expect(locale[side].leaflet).toBeTruthy();
        }
        expect(locale.gec.enamelSigns.length).toBeGreaterThanOrEqual(2);
        expect(locale.gec.roofAd).toBeTruthy();
    });

    test("catalog defines all 39 sprites with team: false and 8 multi-state posters per side", () => {
        expect(PROPAGANDA_SIGN_SPECS).toHaveLength(39);
        for (const spec of PROPAGANDA_SIGN_SPECS) {
            expect(spec.team).toBe(false);
        }
        for (const prefix of ["a", "b", "c"]) {
            const posters = PROPAGANDA_SIGN_SPECS.filter((s) => s.id.startsWith(`${prefix}-prop-poster-`));
            expect(posters).toHaveLength(8);
            for (const p of posters) {
                expect(Object.keys(p.animations).sort()).toEqual(["pasted-over", "torn", "whole"]);
            }
        }
    });

    test.each(PROPAGANDA_SIGN_SPECS.map((s) => s.id))(
        "%s renders all frames cleanly with non-empty pixels and 0 clipped border pixels (alpha > 2)",
        async (id) => {
            const dir = path.join(process.cwd(), "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(false);

            const layout = getSheetLayout(raw);
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const [fw, fh] = raw.size;

            let clipped = 0;
            for (const { facing, animation, frame } of expectedFrames(config)) {
                const col = layout.columns.findIndex((x) => x.animation === animation && x.frame === frame);
                const data = ctx.getImageData(col * fw, facing * fh, fw, fh).data;
                let opaque = 0;
                let hit = false;
                for (let y = 0; y < fh; y++) {
                    for (let x = 0; x < fw; x++) {
                        const a = data[(y * fw + x) * 4 + 3];
                        if (a > 64) opaque++;
                        if (a > 2 && (x === 0 || y === 0 || x === fw - 1 || y === fh - 1)) hit = true;
                    }
                }
                expect(opaque).toBeGreaterThan(40);
                if (hit) clipped++;
            }
            expect(clipped).toBe(0);
        }
    );
});
