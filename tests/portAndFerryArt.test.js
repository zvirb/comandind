/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { PORT_VILLAGE_SPECS, FERRY_SPEC } from "../scripts/art/hd/civilian-port-village-catalog.mjs";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../scripts/art/buildingCatalog.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const BUILDINGS_DIR = path.resolve(process.cwd(), "art/buildings");
const FERRY_DIR = path.resolve(process.cwd(), "art/shared/n-1950-ferry");

describe("CV17 1950s fishing village, industrial port, ferry port & car ferry", () => {
    test("all 8 buildings are registered with 4 states and zero team masks", () => {
        expect(PORT_VILLAGE_SPECS).toHaveLength(8);
        for (const s of PORT_VILLAGE_SPECS) {
            expect(CIVILIAN_BUILDING_SPECS_1950[s.id]).toBeDefined();
            const dir = path.join(BUILDINGS_DIR, s.id);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                expect(fs.existsSync(path.join(dir, f))).toBe(true);
            }
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);
            const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
    });

    test("every building cell and ferry cell has 0 clipped pixels at strict alpha > 2", async () => {
        const checkSheet = async (label, dir) => {
            const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const layout = getSheetLayout(sj);
            const [fw, fh] = sj.size;
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const hits = [];
            for (let r = 0; r < layout.rows; r++) {
                for (let col = 0; col < layout.columns.length; col++) {
                    const data = ctx.getImageData(col * fw, r * fh, fw, fh).data;
                    let edge = 0;
                    for (let x = 0; x < fw; x++) {
                        if (data[x * 4 + 3] > 2) edge++;
                        if (data[((fh - 1) * fw + x) * 4 + 3] > 2) edge++;
                    }
                    for (let y = 0; y < fh; y++) {
                        if (data[(y * fw) * 4 + 3] > 2) edge++;
                        if (data[(y * fw + (fw - 1)) * 4 + 3] > 2) edge++;
                    }
                    if (edge > 0) hits.push({ label, r, col, edge });
                }
            }
            return hits;
        };

        const problems = [];
        for (const s of PORT_VILLAGE_SPECS) {
            problems.push(...await checkSheet(s.id, path.join(BUILDINGS_DIR, s.id)));
        }
        problems.push(...await checkSheet(FERRY_SPEC.id, FERRY_DIR));
        expect(problems).toEqual([]);
    }, 60000);

    test("n-1950-ferry has 16 facings, neutral team=false, and idle/move/ramp/death animations", () => {
        for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
            expect(fs.existsSync(path.join(FERRY_DIR, f))).toBe(true);
        }
        expect(fs.existsSync(path.join(FERRY_DIR, "sheet.team.png"))).toBe(false);
        const sj = JSON.parse(fs.readFileSync(path.join(FERRY_DIR, "sprite.json"), "utf8"));
        expect(sj.facings).toBe(16);
        expect(sj.team).toBe(false);
        for (const a of ["idle", "move", "ramp", "death"]) {
            expect(sj.animations[a]).toBeDefined();
        }
    });
});
