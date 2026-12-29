/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { SALVAGE_SPECS } from "../scripts/art/hd/salvage-ships-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

describe("GV62 salvage ships, divers, wreck steps, charge blast and buoy", () => {
    test("catalog defines 7 shared sprites with 3 team-masked faction salvage ships", () => {
        expect(SALVAGE_SPECS).toHaveLength(7);
        const ships = SALVAGE_SPECS.filter((s) => s.team);
        expect(ships.map((s) => s.id)).toEqual(["a-salvage-barge", "b-salvage-tug", "c-salvage-pontoon"]);
        for (const s of ships) {
            expect(s.facings).toBe(16);
            expect(s.cameo).toBe(true);
        }
    });

    test.each(SALVAGE_SPECS.map((s) => s.id))(
        "%s renders cleanly with expected team mask and 0 clipped cells at strict alpha > 2",
        async (id) => {
            const spec = SALVAGE_SPECS.find((s) => s.id === id);
            const dir = path.join(process.cwd(), "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(Boolean(spec.team));

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(Boolean(spec.team));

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
                expect(opaque).toBeGreaterThan(20);
                if (hit) clipped++;
            }
            expect(clipped).toBe(0);

            if (spec.team) {
                const tImg = await loadImage(path.join(dir, "sheet.team.png"));
                const tc = createCanvas(tImg.width, tImg.height);
                const tctx = tc.getContext("2d");
                tctx.drawImage(tImg, 0, 0);
                const td = tctx.getImageData(0, 0, tImg.width, tImg.height).data;
                let teamPx = 0;
                for (let i = 3; i < td.length; i += 4) if (td[i] > 128) teamPx++;
                expect(teamPx).toBeGreaterThan(200);
            }
            if (spec.cameo) {
                expect(fs.existsSync(path.join(process.cwd(), "art/cameos", `cameo-${id}`, "idle/0-0.png"))).toBe(true);
            }
        }
    );

    test("n-salvage-buoy lit frame differs sharply from dark frame", async () => {
        const dir = path.join(process.cwd(), "art/shared/n-salvage-buoy");
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(raw);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = raw.size;
        const lCol = layout.columns.findIndex((x) => x.animation === "lit" && x.frame === 0);
        const dCol = layout.columns.findIndex((x) => x.animation === "dark" && x.frame === 0);
        const dl = ctx.getImageData(lCol * fw, 0, fw, fh).data;
        const dd = ctx.getImageData(dCol * fw, 0, fw, fh).data;
        let diff = 0;
        for (let i = 0; i < dl.length; i += 4) {
            if (Math.abs(dl[i] - dd[i]) + Math.abs(dl[i + 1] - dd[i + 1]) + Math.abs(dl[i + 2] - dd[i + 2]) > 50) diff++;
        }
        expect(diff).toBeGreaterThan(15);
    });
});
