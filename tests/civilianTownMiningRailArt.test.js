/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { TOWN_MINING_SPECS } from "../scripts/art/hd/civilian-town-mining-catalog.mjs";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../scripts/art/buildingCatalog.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const BUILDINGS_DIR = path.resolve(process.cwd(), "art/buildings");

async function loadSheet(id) {
    const dir = path.join(BUILDINGS_DIR, id);
    const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
    const img = await loadImage(path.join(dir, "sheet.png"));
    const c = createCanvas(img.width, img.height);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return { sj, layout: getSheetLayout(sj), ctx };
}

function frameData(sheet, anim, frame = 0, row = 0) {
    const col = sheet.layout.columns.findIndex((c) => c.animation === anim && c.frame === frame);
    if (col < 0) throw new Error(`Missing anim ${anim}:${frame}`);
    const [fw, fh] = sheet.sj.size;
    return sheet.ctx.getImageData(col * fw, row * fh, fw, fh).data;
}

describe("CV40 1950s mine, foundry and railway buildings of a town", () => {
    test("all 27 sprites are registered with zero team colour and 4 facings", () => {
        expect(TOWN_MINING_SPECS).toHaveLength(27);
        for (const s of TOWN_MINING_SPECS) {
            expect(CIVILIAN_BUILDING_SPECS_1950[s.id]).toBeDefined();
            expect(CIVILIAN_BUILDING_SPECS_1950[s.id].facings).toBe(4);
        }
    });

    test("every sprite renders with 0 team masks and 0 clipped body borders (alpha > 128)", async () => {
        const problems = [];
        for (const spec of TOWN_MINING_SPECS) {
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

    test("town-mine and winding-tower turn sheave wheels across lit frames 0..3", async () => {
        for (const id of ["n-1950-town-mine", "n-1950-winding-tower"]) {
            const s = await loadSheet(id);
            const f0 = frameData(s, "lit", 0, 0);
            const f1 = frameData(s, "lit", 1, 0);
            let diff = 0;
            for (let i = 0; i < f0.length; i += 4) {
                if (Math.abs(f0[i] - f1[i]) + Math.abs(f0[i + 1] - f1[i + 1]) + Math.abs(f0[i + 2] - f1[i + 2]) > 25) diff++;
            }
            expect(diff).toBeGreaterThan(20);
        }
    });

    test("foundry shows warm orange molten glow in lit and stays cold in dark", async () => {
        for (const id of ["n-1950-foundry", "n-1950-foundry-desert", "n-1950-foundry-snow"]) {
            const s = await loadSheet(id);
            const lit = frameData(s, "lit", 0, 0);
            const dark = frameData(s, "dark", 0, 0);
            const countOrange = (d) => {
                let n = 0;
                for (let i = 0; i < d.length; i += 4) {
                    if (d[i + 3] > 200 && d[i] > 210 && d[i + 1] > 100 && d[i + 1] < 210 && d[i + 2] < 100) n++;
                }
                return n;
            };
            const litOrange = countOrange(lit);
            const darkOrange = countOrange(dark);
            expect(litOrange).toBeGreaterThan(25);
            expect(litOrange).toBeGreaterThan(darkOrange * 3 + 15);
        }
    });
});
