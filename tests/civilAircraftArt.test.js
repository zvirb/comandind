/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVIL_AIRCRAFT_SPECS } from "../scripts/art/hd/civil-aircraft-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

async function loadSheet(id) {
    const dir = path.join(process.cwd(), "art/shared", id);
    const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
    const img = await loadImage(path.join(dir, "sheet.png"));
    const c = createCanvas(img.width, img.height);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return { raw, layout: getSheetLayout(raw), ctx };
}

describe("GV42 1950s civil aircraft", () => {
    test("catalog defines 13 aircraft at 16 facings with team: false", () => {
        expect(CIVIL_AIRCRAFT_SPECS).toHaveLength(13);
        for (const s of CIVIL_AIRCRAFT_SPECS) {
            expect(s.facings).toBe(16);
            expect(s.team).toBe(false);
        }
    });

    test.each(CIVIL_AIRCRAFT_SPECS.map((s) => s.id))(
        "%s renders all 16 facings with 0 team masks and 0 clipped cells at strict alpha > 2",
        async (id) => {
            const dir = path.join(process.cwd(), "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const { raw, layout, ctx } = await loadSheet(id);
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(false);
            expect(config.facings).toBe(16);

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

    test("air ambulance and rescue helicopter use pale blue markings and zero red cross pixels", async () => {
        for (const id of ["n-air-ambulance", "n-air-rescue-heli"]) {
            const { raw, layout, ctx } = await loadSheet(id);
            const [fw, fh] = raw.size;
            const col = layout.columns.findIndex((x) => x.animation === "parked" && x.frame === 0);
            const d = ctx.getImageData(col * fw, 14 * fh, fw, fh).data;
            let red = 0, paleBlue = 0;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 160) continue;
                const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
                if (r > 170 && g < 85 && b < 85) red++;
                if (b > 160 && g > 125 && r < 180 && b - r > 25) paleBlue++;
            }
            expect(red).toBe(0);
            expect(paleBlue).toBeGreaterThanOrEqual(10);
        }
    });

    test("passenger jet lit animation shows warm cabin windows absent in parked", async () => {
        const { raw, layout, ctx } = await loadSheet("n-air-passenger-jet");
        const [fw, fh] = raw.size;
        const pCol = layout.columns.findIndex((x) => x.animation === "parked" && x.frame === 0);
        const lCol = layout.columns.findIndex((x) => x.animation === "lit" && x.frame === 0);
        const row = 2;
        const countWarm = (col) => {
            const d = ctx.getImageData(col * fw, row * fh, fw, fh).data;
            let n = 0;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] > 200 && d[i] > 190 && d[i + 1] > 145 && d[i + 2] < 185) n++;
            }
            return n;
        };
        const warmParked = countWarm(pCol);
        const warmLit = countWarm(lCol);
        expect(warmLit).toBeGreaterThan(10);
        expect(warmLit).toBeGreaterThan(warmParked * 2 + 5);
    });
});
