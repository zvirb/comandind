/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { ROOF_LAYER_SPECS, ROOF_SOLDIER_SPECS, ROOFTOP_COMBAT_SPECS } from "../scripts/art/hd/rooftop-combat-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

function meanLuma(data) {
    let sum = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 40) continue;
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        n++;
    }
    return n ? sum / n : 0;
}

describe("GV51 roofs that soldiers can stand on", () => {
    test("catalog defines 9 rooftop layers and 3 × 16-facing soldier sets with team: false", () => {
        expect(ROOF_LAYER_SPECS).toHaveLength(9);
        expect(ROOF_SOLDIER_SPECS).toHaveLength(3);
        for (const s of ROOF_SOLDIER_SPECS) {
            expect(s.facings).toBe(16);
            expect(s.team).toBe(false);
        }
        for (const s of ROOF_LAYER_SPECS) {
            expect(s.facings).toBe(1);
            expect(s.team).toBe(false);
            expect(Object.keys(s.animations).sort()).toEqual(["day", "night"]);
        }
    });

    test("all 12 sprites exist with 0 team masks, 0 clipped cells (alpha > 2), and day brighter than night", async () => {
        const problems = [];
        for (const spec of ROOFTOP_COMBAT_SPECS) {
            const dir = path.join(process.cwd(), "art/shared", spec.id);
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                if (!fs.existsSync(path.join(dir, f))) problems.push(`${spec.id}: missing ${f}`);
            }
            if (fs.existsSync(path.join(dir, "sheet.team.png"))) problems.push(`${spec.id}: unexpected sheet.team.png`);
            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            if (errors.length) problems.push(`${spec.id}: ${errors.join(", ")}`);
            const layout = getSheetLayout(raw);
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const [fw, fh] = raw.size;

            let clipped = 0;
            for (const { facing, animation, frame } of expectedFrames(config)) {
                const col = layout.columns.findIndex((x) => x.animation === animation && x.frame === frame);
                const d = ctx.getImageData(col * fw, facing * fh, fw, fh).data;
                let hit = false;
                for (let y = 0; y < fh && !hit; y++) {
                    for (let x = 0; x < fw; x++) {
                        if ((x === 0 || y === 0 || x === fw - 1 || y === fh - 1) && d[(y * fw + x) * 4 + 3] > 2) {
                            hit = true;
                            break;
                        }
                    }
                }
                if (hit) clipped++;
            }
            if (clipped > 0) problems.push(`${spec.id}: ${clipped} clipped cell(s) at alpha > 2`);

            if (spec.layer) {
                const dCol = layout.columns.findIndex((x) => x.animation === "day");
                const nCol = layout.columns.findIndex((x) => x.animation === "night");
                const ld = meanLuma(ctx.getImageData(dCol * fw, 0, fw, fh).data);
                const ln = meanLuma(ctx.getImageData(nCol * fw, 0, fw, fh).data);
                if (!(ld > ln)) problems.push(`${spec.id}: day luma (${ld.toFixed(1)}) not > night (${ln.toFixed(1)})`);
            }
        }
        expect(problems).toEqual([]);
    }, 60000);

    test("building-rooftops.json maps buildings to valid GV51 layer and soldier IDs", () => {
        const valid = new Set(ROOFTOP_COMBAT_SPECS.map((s) => s.id));
        const data = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/assets/data/building-rooftops.json"), "utf8"));
        for (const sId of Object.values(data.soldierSprites)) expect(valid.has(sId)).toBe(true);
        const entries = Object.entries(data.buildings);
        expect(entries.length).toBeGreaterThanOrEqual(10);
        for (const [, b] of entries) {
            expect(b.roofZ).toBeGreaterThan(0);
            expect(valid.has(b.parapet)).toBe(true);
            expect(valid.has(b.hatch.id)).toBe(true);
            for (const f of b.fortifications) expect(valid.has(f.id)).toBe(true);
            expect(b.slots.length).toBeGreaterThanOrEqual(2);
        }
    });
});
