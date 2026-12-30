/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { IDLE_LIFE_SPECS } from "../scripts/art/hd/idle-life-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

function countFlamePixels(data) {
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 120) continue;
        if (data[i] > 220 && data[i + 1] > 120 && data[i + 2] < 180) n++;
    }
    return n;
}

describe("GV102 1950s idle-life, social & camp animations", () => {
    test("catalog defines 51 sprites across all 6 categories with 8 facings and team: false", () => {
        expect(IDLE_LIFE_SPECS).toHaveLength(51);
        const groups = {};
        for (const s of IDLE_LIFE_SPECS) {
            expect(s.facings).toBe(8);
            expect(s.team).toBe(false);
            groups[s.group] = (groups[s.group] || 0) + 1;
        }
        expect(groups.cards).toBeGreaterThanOrEqual(9);
        expect(groups.meals).toBeGreaterThanOrEqual(9);
        expect(groups.smoking).toBeGreaterThanOrEqual(6);
        expect(groups.flirting).toBeGreaterThanOrEqual(6);
        expect(groups.sleeping).toBeGreaterThanOrEqual(6);
        expect(groups.camp).toBeGreaterThanOrEqual(15);
    });

    test("all 51 sprites exist with 0 team masks and 0 clipped cells at strict alpha > 2", async () => {
        const problems = [];
        for (const spec of IDLE_LIFE_SPECS) {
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
                const data = ctx.getImageData(col * fw, facing * fh, fw, fh).data;
                let hit = false;
                for (let y = 0; y < fh && !hit; y++) {
                    for (let x = 0; x < fw; x++) {
                        if ((x === 0 || y === 0 || x === fw - 1 || y === fh - 1) && data[(y * fw + x) * 4 + 3] > 2) {
                            hit = true;
                            break;
                        }
                    }
                }
                if (hit) clipped++;
            }
            if (clipped > 0) problems.push(`${spec.id}: ${clipped} clipped cell(s) at alpha > 2`);
        }
        expect(problems).toEqual([]);
    }, 90000);

    test("campfires increase flame pixels monotonically from out < low < med < high", async () => {
        for (const id of ["n-camp-fire-v1", "n-camp-fire-v2", "n-camp-fire-v3"]) {
            const dir = path.join(process.cwd(), "art/shared", id);
            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const layout = getSheetLayout(raw);
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const [fw, fh] = raw.size;
            const counts = {};
            for (const anim of ["out", "low", "med", "high"]) {
                const col = layout.columns.findIndex((x) => x.animation === anim && x.frame === 0);
                counts[anim] = countFlamePixels(ctx.getImageData(col * fw, 2 * fh, fw, fh).data);
            }
            expect(counts.out).toBe(0);
            expect(counts.low).toBeGreaterThan(0);
            expect(counts.med).toBeGreaterThan(counts.low);
            expect(counts.high).toBeGreaterThan(counts.med);
        }
    });

    test("smoking draw frame shows a warm glowing ember pixel", async () => {
        const dir = path.join(process.cwd(), "art/shared", "n-life-smoke-cig-soldier");
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(raw);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = raw.size;
        const col = layout.columns.findIndex((x) => x.animation === "draw" && x.frame === 0);
        let ember = 0;
        for (const row of [2, 3, 4]) {
            const d = ctx.getImageData(col * fw, row * fh, fw, fh).data;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] > 100 && d[i] > 200 && d[i + 1] > 100 && d[i] - d[i + 2] > 55) ember++;
            }
        }
        expect(ember).toBeGreaterThan(0);
    });
});
