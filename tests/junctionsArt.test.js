/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { JUNCTION_SPECS } from "../scripts/art/hd/junctions-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

describe("GT10 the five capturable map junctions", () => {
    test("catalog defines all 5 junctions with team: true capture flags", () => {
        expect(JUNCTION_SPECS.map((s) => s.id)).toEqual([
            "n-junction-rail",
            "n-junction-port",
            "n-junction-dam",
            "n-junction-oil-terminal",
            "n-junction-radio-station"
        ]);
        for (const s of JUNCTION_SPECS) expect(s.team).toBe(true);
    });

    test.each(JUNCTION_SPECS.map((s) => s.id))(
        "%s renders cleanly with non-empty team flag mask and 0 clipped cells (alpha > 128)",
        async (id) => {
            const dir = path.join(process.cwd(), "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(true);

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
                        if (a > 128 && (x === 0 || y === 0 || x === fw - 1 || y === fh - 1)) hit = true;
                    }
                }
                expect(opaque).toBeGreaterThan(200);
                if (hit) clipped++;
            }
            expect(clipped).toBe(0);

            const tImg = await loadImage(path.join(dir, "sheet.team.png"));
            const tc = createCanvas(tImg.width, tImg.height);
            const tctx = tc.getContext("2d");
            tctx.drawImage(tImg, 0, 0);
            const td = tctx.getImageData(0, 0, tImg.width, tImg.height).data;
            let teamPx = 0;
            for (let i = 3; i < td.length; i += 4) if (td[i] > 128) teamPx++;
            expect(teamPx).toBeGreaterThan(80);
        }
    );
});
