/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { PARKS_AND_PLOTS_SPECS } from "../scripts/art/hd/civilian-parks-catalog.mjs";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../scripts/art/buildingCatalog.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const BUILDINGS_DIR = path.resolve(process.cwd(), "art/buildings");

describe("CV35 parks, playgrounds, avenues, street trees, plots & 2050 variants", () => {
    test("all 108 pieces are registered with zero team colour", () => {
        expect(PARKS_AND_PLOTS_SPECS.length).toBe(108);
        for (const s of PARKS_AND_PLOTS_SPECS) {
            expect(CIVILIAN_BUILDING_SPECS_1950[s.id]).toBeDefined();
        }
    });

    test("every sprite has sheet.png, sprite.json, draw.js, 0 team masks, and 0 clipped body borders (alpha > 128)", async () => {
        const problems = [];
        for (const spec of PARKS_AND_PLOTS_SPECS) {
            const dir = path.join(BUILDINGS_DIR, spec.id);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                if (!fs.existsSync(path.join(dir, f))) problems.push(`${spec.id}: missing ${f}`);
            }
            if (fs.existsSync(path.join(dir, "sheet.team.png"))) problems.push(`${spec.id}: unexpected sheet.team.png`);
            const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            if (sj.team !== false) problems.push(`${spec.id}: team=${sj.team}`);
            const layout = getSheetLayout(sj);
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const [fw, fh] = sj.size;
            let clipped = 0;
            for (let r = 0; r < layout.rows; r++) {
                for (let col = 0; col < layout.columns.length; col++) {
                    const data = ctx.getImageData(col * fw, r * fh, fw, fh).data;
                    let hit = false;
                    for (let y = 0; y < fh && !hit; y++) {
                        for (let x = 0; x < fw; x++) {
                            if ((x === 0 || y === 0 || x === fw - 1 || y === fh - 1) && data[(y * fw + x) * 4 + 3] > 128) {
                                hit = true;
                                break;
                            }
                        }
                    }
                    if (hit) clipped++;
                }
            }
            if (clipped > 0) problems.push(`${spec.id}: ${clipped} clipped cell(s) at alpha > 128`);
        }
        expect(problems).toEqual([]);
    }, 120000);

    test("playground swings, seesaw and merry-go-round animate across lit frames", async () => {
        for (const id of ["n-1950-playground-swings", "n-1950-playground-seesaw", "n-1950-playground-merry-go-round"]) {
            const sj = JSON.parse(fs.readFileSync(path.join(BUILDINGS_DIR, id, "sprite.json"), "utf8"));
            const layout = getSheetLayout(sj);
            const img = await loadImage(path.join(BUILDINGS_DIR, id, "sheet.png"));
            const [fw, fh] = sj.size;
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const c0 = layout.columns.findIndex((s) => s.animation === "lit" && s.frame === 0);
            const c1 = layout.columns.findIndex((s) => s.animation === "lit" && s.frame === 1);
            const d0 = ctx.getImageData(c0 * fw, 0, fw, fh).data;
            const d1 = ctx.getImageData(c1 * fw, 0, fw, fh).data;
            let diffs = 0;
            for (let i = 0; i < d0.length; i += 4) {
                if (Math.abs(d0[i] - d1[i]) + Math.abs(d0[i + 1] - d1[i + 1]) + Math.abs(d0[i + 2] - d1[i + 2]) + Math.abs(d0[i + 3] - d1[i + 3]) > 20) {
                    diffs++;
                }
            }
            expect(diffs).toBeGreaterThan(15);
        }
    });
});
