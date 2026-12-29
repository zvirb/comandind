/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../scripts/art/buildingCatalog.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const BUILDINGS_DIR = path.resolve(process.cwd(), "art/buildings");
const CAMEOS_DIR = path.resolve(process.cwd(), "art/cameos");
const CV26_IDS = [
    "n-1950-harvester-loading-bay",
    "n-1950-annex-entrance",
    "n-1950-switching-hall"
];

describe("CV26 1950s story places", () => {
    test("catalog specs are registered with team=false and required extraAnims", () => {
        for (const id of CV26_IDS) {
            expect(CIVILIAN_BUILDING_SPECS_1950[id]).toBeDefined();
        }
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-harvester-loading-bay"].extraAnims["night-crystal"]).toBeDefined();
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-switching-hall"].extraAnims["going-dark"].frames).toBe(4);
    });

    test("all 3 buildings have sheets, 0 team masks, and 0 clipped body borders (alpha > 128)", async () => {
        const problems = [];
        for (const id of CV26_IDS) {
            const bDir = path.join(BUILDINGS_DIR, id);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                if (!fs.existsSync(path.join(bDir, f))) problems.push(`${id}: missing ${f}`);
            }
            if (fs.existsSync(path.join(bDir, "sheet.team.png"))) {
                problems.push(`${id}: unexpected sheet.team.png`);
            }
            const cDir = path.join(CAMEOS_DIR, `cameo-${id}`);
            if (fs.existsSync(path.join(cDir, "idle/0-0.team.png"))) {
                problems.push(`${id}: unexpected cameo idle/0-0.team.png`);
            }

            const sj = JSON.parse(fs.readFileSync(path.join(bDir, "sprite.json"), "utf8"));
            if (sj.team !== false) problems.push(`${id}: sprite.json team=${sj.team}`);
            const layout = getSheetLayout(sj);
            const img = await loadImage(path.join(bDir, "sheet.png"));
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
            if (clipped > 0) problems.push(`${id}: ${clipped} clipped cell(s) at alpha > 128`);
        }
        expect(problems).toEqual([]);
    }, 30000);

    test("loading bay night-crystal shows brighter cyan pixels than lit day ash", async () => {
        const id = "n-1950-harvester-loading-bay";
        const sj = JSON.parse(fs.readFileSync(path.join(BUILDINGS_DIR, id, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sj);
        const img = await loadImage(path.join(BUILDINGS_DIR, id, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = sj.size;

        const cyanCount = (anim) => {
            const col = layout.columns.findIndex((s) => s.animation === anim && s.frame === 0);
            const data = ctx.getImageData(col * fw, 0, fw, fh).data;
            let count = 0;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i + 3] > 64 && data[i + 2] > data[i] + 35 && data[i + 1] > data[i] + 20) count++;
            }
            return count;
        };
        expect(cyanCount("night-crystal")).toBeGreaterThan(cyanCount("lit") + 30);
    });

    test("switching hall going-dark dims progressively across frames 0..3", async () => {
        const id = "n-1950-switching-hall";
        const sj = JSON.parse(fs.readFileSync(path.join(BUILDINGS_DIR, id, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sj);
        const img = await loadImage(path.join(BUILDINGS_DIR, id, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = sj.size;

        const warmGlow = (anim, frame) => {
            const col = layout.columns.findIndex((s) => s.animation === anim && s.frame === frame);
            const data = ctx.getImageData(col * fw, 0, fw, fh).data;
            let count = 0;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i + 3] > 64 && data[i] > 205 && data[i + 1] > 165 && data[i + 2] < 190) count++;
            }
            return count;
        };
        const litVal = warmGlow("lit", 0);
        const g0 = warmGlow("going-dark", 0);
        const g1 = warmGlow("going-dark", 1);
        const g2 = warmGlow("going-dark", 2);
        const g3 = warmGlow("going-dark", 3);
        expect(litVal).toBeGreaterThan(g0);
        expect(g0).toBeGreaterThan(g1);
        expect(g1).toBeGreaterThan(g2);
        expect(g2).toBeGreaterThan(g3);
    });
});
