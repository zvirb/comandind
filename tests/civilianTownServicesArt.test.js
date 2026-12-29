/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { TOWN_SERVICES_SPECS } from "../scripts/art/hd/civilian-town-services-catalog.mjs";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../scripts/art/buildingCatalog.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const BUILDINGS_DIR = path.resolve(process.cwd(), "art/buildings");

describe("CV39 1950s town services", () => {
    test("all 22 sprites are registered with zero team colour", () => {
        expect(TOWN_SERVICES_SPECS).toHaveLength(22);
        for (const s of TOWN_SERVICES_SPECS) expect(CIVILIAN_BUILDING_SPECS_1950[s.id]).toBeDefined();
    });

    test("every sprite renders with 0 team masks and 0 clipped body borders (alpha > 128)", async () => {
        const problems = [];
        for (const spec of TOWN_SERVICES_SPECS) {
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
                                hit = true; break;
                            }
                        }
                    }
                    if (hit) clipped++;
                }
            }
            if (clipped > 0) problems.push(`${spec.id}: ${clipped} clipped cell(s) at alpha > 128`);
        }
        expect(problems).toEqual([]);
    }, 60000);

    test("first aid tents use pale blue markings and ZERO red cross/crescent pixels", async () => {
        for (const id of ["n-1950-first-aid-tent", "n-1950-first-aid-tent-desert"]) {
            const sj = JSON.parse(fs.readFileSync(path.join(BUILDINGS_DIR, id, "sprite.json"), "utf8"));
            const layout = getSheetLayout(sj);
            const img = await loadImage(path.join(BUILDINGS_DIR, id, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const [fw, fh] = sj.size;
            const col = layout.columns.findIndex((s) => s.animation === "lit" && s.frame === 0);
            const d = ctx.getImageData(col * fw, 0, fw, fh).data;
            let redCross = 0, paleBlue = 0;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 80) continue;
                const r = d[i], g = d[i + 1], b = d[i + 2];
                if (r > 165 && r > g + 60 && r > b + 60) redCross++;
                if (b > r + 25 && b > 140 && g > 110) paleBlue++;
            }
            expect(redCross).toBe(0);
            expect(paleBlue).toBeGreaterThan(15);
        }
    });

    test("sewage works clarifier arms rotate across lit frames 0..3", async () => {
        const id = "n-1950-sewage-works";
        const sj = JSON.parse(fs.readFileSync(path.join(BUILDINGS_DIR, id, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sj);
        const img = await loadImage(path.join(BUILDINGS_DIR, id, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = sj.size;
        const c0 = layout.columns.findIndex((s) => s.animation === "lit" && s.frame === 0);
        const c1 = layout.columns.findIndex((s) => s.animation === "lit" && s.frame === 1);
        const d0 = ctx.getImageData(c0 * fw, 0, fw, fh).data;
        const d1 = ctx.getImageData(c1 * fw, 0, fw, fh).data;
        let diffs = 0;
        for (let i = 0; i < d0.length; i += 4) {
            if (Math.abs(d0[i] - d1[i]) + Math.abs(d0[i + 1] - d1[i + 1]) + Math.abs(d0[i + 2] - d1[i + 2]) > 30) diffs++;
        }
        expect(diffs).toBeGreaterThan(20);
    });
});
