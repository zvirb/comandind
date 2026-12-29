/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { OPEN_WORKPLACES_SPECS } from "../scripts/art/hd/open-workplaces-catalog.mjs";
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

describe("GV54 open gates, windows and work places", () => {
    test("catalog defines 23 workplace layers with team: false and day/lamp/dark states", () => {
        expect(OPEN_WORKPLACES_SPECS).toHaveLength(23);
        for (const s of OPEN_WORKPLACES_SPECS) {
            expect(s.facings).toBe(1);
            expect(s.team).toBe(false);
            expect(Object.keys(s.animations).sort()).toEqual(["dark", "day", "lamp"]);
        }
    });

    test("all 23 overlays exist with 0 team masks, 0 clipped cells (alpha > 2), and lamp brighter than dark", async () => {
        const problems = [];
        for (const spec of OPEN_WORKPLACES_SPECS) {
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
                if (hit) problems.push(`${spec.id}/${animation}: clipped at alpha > 2`);
            }

            const lampCol = layout.columns.findIndex((x) => x.animation === "lamp");
            const darkCol = layout.columns.findIndex((x) => x.animation === "dark");
            const lLamp = meanLuma(ctx.getImageData(lampCol * fw, 0, fw, fh).data);
            const lDark = meanLuma(ctx.getImageData(darkCol * fw, 0, fw, fh).data);
            if (!(lLamp > lDark)) problems.push(`${spec.id}: lamp luma (${lLamp.toFixed(1)}) not > dark (${lDark.toFixed(1)})`);
        }
        expect(problems).toEqual([]);
    });

    test("building-workplaces.json maps buildings to valid GV54 overlay IDs", () => {
        const valid = new Set(OPEN_WORKPLACES_SPECS.map((s) => s.id));
        const data = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/assets/data/building-workplaces.json"), "utf8"));
        const entries = Object.entries(data.buildings);
        expect(entries.length).toBeGreaterThanOrEqual(15);
        for (const [bId, b] of entries) {
            expect(Array.isArray(b.workplaces)).toBe(true);
            for (const wp of b.workplaces) {
                expect(valid.has(wp.id)).toBe(true);
                expect(wp.anchor).toHaveLength(3);
                expect(bId.length).toBeGreaterThan(0);
            }
        }
    });
});
