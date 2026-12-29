/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { SMALL_THINGS_SPECS } from "../scripts/art/hd/small-things-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const SHARED_DIR = path.resolve(process.cwd(), "art/shared");

describe("GV56 small things of streets and gardens", () => {
    test("catalog covers all required categories and climates with >= 3 versions of common items", () => {
        expect(SMALL_THINGS_SPECS.length).toBeGreaterThanOrEqual(75);
        const byCat = new Map();
        const climates = new Set();
        for (const s of SMALL_THINGS_SPECS) {
            expect(s.team).toBe(false);
            climates.add(s.climate);
            byCat.set(s.category, (byCat.get(s.category) || 0) + 1);
        }
        expect(climates.has("green")).toBe(true);
        expect(climates.has("desert")).toBe(true);
        expect(climates.has("winter")).toBe(true);
        for (const cat of ["fence-wood", "fence-wire", "fence-wattle", "wall", "pole", "market", "furniture", "street-small", "water", "garden", "debris"]) {
            expect(byCat.get(cat) || 0).toBeGreaterThanOrEqual(3);
        }
    });

    test("every sprite has sheet.png, sprite.json, draw.js, zero team masks, and 0 clipped cells at alpha > 2", async () => {
        const problems = [];
        for (const spec of SMALL_THINGS_SPECS) {
            const dir = path.join(SHARED_DIR, spec.id);
            const sheetPath = path.join(dir, "sheet.png");
            const jsonPath = path.join(dir, "sprite.json");
            const drawPath = path.join(dir, "draw.js");
            const teamPath = path.join(dir, "sheet.team.png");

            if (!fs.existsSync(sheetPath) || !fs.existsSync(jsonPath) || !fs.existsSync(drawPath)) {
                problems.push(`${spec.id}: missing required sprite file`);
                continue;
            }
            if (fs.existsSync(teamPath)) {
                problems.push(`${spec.id}: unexpected sheet.team.png`);
            }
            const sj = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
            if (sj.team !== false) {
                problems.push(`${spec.id}: sprite.json team=${sj.team}`);
            }

            const img = await loadImage(sheetPath);
            const layout = getSheetLayout(sj);
            const [fw, fh] = sj.size;
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);

            const stateSignatures = new Map();
            let clippedCount = 0;
            for (let r = 0; r < layout.rows; r++) {
                for (let col = 0; col < layout.columns.length; col++) {
                    const data = ctx.getImageData(col * fw, r * fh, fw, fh).data;
                    let opaque = 0;
                    let edgeClip = false;
                    let sumY = 0;
                    let sumRGB = 0;
                    for (let y = 0; y < fh; y++) {
                        for (let x = 0; x < fw; x++) {
                            const idx = (y * fw + x) * 4;
                            const a = data[idx + 3];
                            if (a > 2 && (x === 0 || y === 0 || x === fw - 1 || y === fh - 1)) {
                                edgeClip = true;
                            }
                            if (a > 32) {
                                opaque++;
                                sumY += y;
                                sumRGB += data[idx] + data[idx + 1] + data[idx + 2];
                            }
                        }
                    }
                    if (edgeClip) clippedCount++;
                    const slot = layout.columns[col];
                    if (opaque < 12) {
                        problems.push(`${spec.id} f${r} ${slot.animation}[${slot.frame}]: nearly empty (${opaque} px)`);
                    }
                    if (r === 0 && slot.frame === 0) {
                        stateSignatures.set(slot.animation, `${opaque}:${Math.round(sumY / Math.max(1, opaque))}:${Math.round(sumRGB / Math.max(1, opaque))}`);
                    }
                }
            }
            if (clippedCount > 0) {
                problems.push(`${spec.id}: ${clippedCount} clipped cell(s) at alpha > 2`);
            }
            if (stateSignatures.has("whole") && stateSignatures.has("flat")) {
                if (stateSignatures.get("whole") === stateSignatures.get("flat")) {
                    problems.push(`${spec.id}: whole and flat states look identical`);
                }
            }
        }
        expect(problems).toEqual([]);
    }, 60000);
});
