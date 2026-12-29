/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { TOWN_GATHERING_SPECS } from "../scripts/art/hd/civilian-town-gathering-catalog.mjs";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../scripts/art/buildingCatalog.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const BUILDINGS_DIR = path.resolve(process.cwd(), "art/buildings");

describe("CV38 1950s town gathering and making buildings", () => {
    test("all 30 sprites are registered with zero team colour", () => {
        expect(TOWN_GATHERING_SPECS).toHaveLength(30);
        for (const s of TOWN_GATHERING_SPECS) expect(CIVILIAN_BUILDING_SPECS_1950[s.id]).toBeDefined();
    });

    test("every sprite renders with 0 team masks and 0 clipped body borders (alpha > 128)", async () => {
        const problems = [];
        for (const spec of TOWN_GATHERING_SPECS) {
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
});
