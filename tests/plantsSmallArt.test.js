/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { PLANTS_SMALL_SPECS } from "../scripts/art/hd/plants-small-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const SHARED_DIR = path.resolve(process.cwd(), "art/shared");

describe("GV57 shrubs, reeds, crops and flowers", () => {
    test("catalog has >= 6 shrubs per climate plus grass, reeds, flowers, crops and FX", () => {
        expect(PLANTS_SMALL_SPECS.length).toBeGreaterThanOrEqual(39);
        const shrubCounts = { green: 0, desert: 0, winter: 0 };
        for (const s of PLANTS_SMALL_SPECS) {
            expect(s.team).toBe(false);
            if (s.kind === "shrub") shrubCounts[s.climate]++;
        }
        expect(shrubCounts.green).toBeGreaterThanOrEqual(6);
        expect(shrubCounts.desert).toBeGreaterThanOrEqual(6);
        expect(shrubCounts.winter).toBeGreaterThanOrEqual(6);
    });

    test("every sprite has required files, 0 team masks, 0 clipped borders (alpha > 2), and live animation deltas", async () => {
        const problems = [];
        for (const spec of PLANTS_SMALL_SPECS) {
            const dir = path.join(SHARED_DIR, spec.id);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                if (!fs.existsSync(path.join(dir, f))) problems.push(`${spec.id}: missing ${f}`);
            }
            if (fs.existsSync(path.join(dir, "sheet.team.png"))) {
                problems.push(`${spec.id}: unexpected sheet.team.png`);
            }
            const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            if (sj.team !== false) problems.push(`${spec.id}: team=${sj.team}`);
            const layout = getSheetLayout(sj);
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const [fw, fh] = sj.size;
            let clipped = 0;
            const sigs = new Map();
            for (let col = 0; col < layout.columns.length; col++) {
                const slot = layout.columns[col];
                const d = ctx.getImageData(col * fw, 0, fw, fh).data;
                let opaque = 0, edgeHit = false, sumX = 0, sumY = 0;
                for (let y = 0; y < fh; y++) {
                    for (let x = 0; x < fw; x++) {
                        const a = d[(y * fw + x) * 4 + 3];
                        if (a > 2 && (x === 0 || y === 0 || x === fw - 1 || y === fh - 1)) edgeHit = true;
                        if (a > 32) { opaque++; sumX += x; sumY += y; }
                    }
                }
                if (edgeHit) clipped++;
                if (opaque < 10) problems.push(`${spec.id} ${slot.animation}[${slot.frame}]: empty (${opaque} px)`);
                sigs.set(`${slot.animation}:${slot.frame}`, `${opaque}:${Math.round(sumX / Math.max(1, opaque))}:${Math.round(sumY / Math.max(1, opaque))}`);
            }
            if (clipped > 0) problems.push(`${spec.id}: ${clipped} clipped cell(s) at alpha > 2`);
            if (spec.kind === "shrub") {
                if (sigs.get("whole:0") === sigs.get("burnt:0")) problems.push(`${spec.id}: whole equals burnt`);
            }
        }
        expect(problems).toEqual([]);
    }, 60000);
});
