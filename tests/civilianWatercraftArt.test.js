/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_WATERCRAFT_SPECS } from "../scripts/art/hd/civilian-watercraft-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

describe("GV114 1950s civilian leisure boats, police/fireboats and cruise ships", () => {
    test("catalog defines 8 watercraft with 16 facings and team: false", () => {
        expect(CIVILIAN_WATERCRAFT_SPECS).toHaveLength(8);
        for (const s of CIVILIAN_WATERCRAFT_SPECS) {
            expect(s.team).toBe(false);
            expect(s.facings).toBe(16);
        }
    });

    test.each(CIVILIAN_WATERCRAFT_SPECS.map((s) => s.id))(
        "%s renders cleanly with 0 team masks and 0 clipped cells at strict alpha > 2",
        async (id) => {
            const spec = CIVILIAN_WATERCRAFT_SPECS.find((s) => s.id === id);
            const dir = path.join(process.cwd(), "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(false);
            expect(config.facings).toBe(spec.facings);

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
        }
    );

    test("n-1950-cruise-ship lit animation shows warm night porthole glow absent in moored", async () => {
        const dir = path.join(process.cwd(), "art/shared/n-1950-cruise-ship");
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(raw);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = raw.size;
        const mCol = layout.columns.findIndex((x) => x.animation === "moored" && x.frame === 0);
        const lCol = layout.columns.findIndex((x) => x.animation === "lit" && x.frame === 0);
        const row = 4; // side view exposing porthole rows
        const countWarm = (col) => {
            const d = ctx.getImageData(col * fw, row * fh, fw, fh).data;
            let n = 0;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] > 200 && d[i] > 210 && d[i + 1] > 165 && d[i + 2] < 170) n++;
            }
            return n;
        };
        const warmMoored = countWarm(mCol);
        const warmLit = countWarm(lCol);
        expect(warmLit).toBeGreaterThan(40);
        expect(warmLit).toBeGreaterThan(warmMoored * 2 + 20);
    });

    test("n-1950-fireboat sailing animation renders active water jets differing from moored", async () => {
        const dir = path.join(process.cwd(), "art/shared/n-1950-fireboat");
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(raw);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = raw.size;
        const mCol = layout.columns.findIndex((x) => x.animation === "moored" && x.frame === 0);
        const sCol = layout.columns.findIndex((x) => x.animation === "sailing" && x.frame === 0);
        const dM = ctx.getImageData(mCol * fw, 4 * fh, fw, fh).data;
        const dS = ctx.getImageData(sCol * fw, 4 * fh, fw, fh).data;
        let diff = 0;
        for (let i = 0; i < dM.length; i += 4) {
            if (Math.abs(dM[i] - dS[i]) + Math.abs(dM[i + 1] - dS[i + 1]) + Math.abs(dM[i + 2] - dS[i + 2]) + Math.abs(dM[i + 3] - dS[i + 3]) > 40) {
                diff++;
            }
        }
        expect(diff).toBeGreaterThan(80);
    });
});
