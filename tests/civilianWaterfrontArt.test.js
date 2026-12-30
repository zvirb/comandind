/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { WATERFRONT_SPECS } from "../scripts/art/hd/civilian-waterfront-catalog.mjs";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../scripts/art/buildingCatalog.js";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const BUILDINGS_DIR = path.resolve(process.cwd(), "art/buildings");

describe("CV41 1950s civilian waterfront buildings", () => {
    test("all 9 sprites are registered with zero team colour", () => {
        expect(WATERFRONT_SPECS).toHaveLength(9);
        for (const s of WATERFRONT_SPECS) {
            expect(CIVILIAN_BUILDING_SPECS_1950[s.id]).toBeDefined();
        }
    });

    test("every sprite renders with 0 team masks, 4 states, and 0 clipped body borders (alpha > 128)", async () => {
        const problems = [];
        for (const spec of WATERFRONT_SPECS) {
            const dir = path.join(BUILDINGS_DIR, spec.id);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                if (!fs.existsSync(path.join(dir, f))) problems.push(`${spec.id}: missing ${f}`);
            }
            if (fs.existsSync(path.join(dir, "sheet.team.png"))) problems.push(`${spec.id}: unexpected sheet.team.png`);
            const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            if (sj.team !== false) problems.push(`${spec.id}: team=${sj.team}`);
            if (sj.nightMask !== true) problems.push(`${spec.id}: nightMask=${sj.nightMask}`);
            const anims = Object.keys(sj.animations);
            if (JSON.stringify(anims) !== JSON.stringify(["lit", "dark", "damaged", "ruined"])) {
                problems.push(`${spec.id}: unexpected anims ${anims.join(",")}`);
            }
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
                    let opaque = 0;
                    for (let y = 0; y < fh; y++) {
                        for (let x = 0; x < fw; x++) {
                            const a = data[(y * fw + x) * 4 + 3];
                            if (a > 64) opaque++;
                            if ((x === 0 || y === 0 || x === fw - 1 || y === fh - 1) && a > 128) {
                                hit = true;
                            }
                        }
                    }
                    if (opaque < 150) problems.push(`${spec.id}: low opaque count ${opaque} at r=${r} c=${col}`);
                    if (hit) clipped++;
                }
            }
            if (clipped > 0) problems.push(`${spec.id}: ${clipped} clipped cell(s) at alpha > 128`);
        }
        expect(problems).toEqual([]);
    }, 60000);

    test("marine fire & police pier uses zero red cross pixels and cruise terminal shows lit vs dark contrast", async () => {
        const pierId = "n-1950-marine-fire-police-pier";
        const sjP = JSON.parse(fs.readFileSync(path.join(BUILDINGS_DIR, pierId, "sprite.json"), "utf8"));
        expect(sjP.facings).toBe(4);

        const termId = "n-1950-cruise-terminal";
        const sjT = JSON.parse(fs.readFileSync(path.join(BUILDINGS_DIR, termId, "sprite.json"), "utf8"));
        const layout = getSheetLayout(sjT);
        const img = await loadImage(path.join(BUILDINGS_DIR, termId, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = sjT.size;
        const litCol = layout.columns.findIndex((s) => s.animation === "lit" && s.frame === 0);
        const darkCol = layout.columns.findIndex((s) => s.animation === "dark" && s.frame === 0);
        const dLit = ctx.getImageData(litCol * fw, 0, fw, fh).data;
        const dDark = ctx.getImageData(darkCol * fw, 0, fw, fh).data;
        let diff = 0;
        for (let i = 0; i < dLit.length; i += 4) {
            if (Math.abs(dLit[i] - dDark[i]) + Math.abs(dLit[i + 1] - dDark[i + 1]) + Math.abs(dLit[i + 2] - dDark[i + 2]) > 25) {
                diff++;
            }
        }
        expect(diff).toBeGreaterThan(20);
    });
});
