/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { GATHER_PEOPLE_SPECS } from "../scripts/art/hd/gather-people-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

describe("GV104 1950s townspeople who gather", () => {
    test("catalog defines 30 sprites (10 groups × 3 variants) with 8 facings and team: false", () => {
        expect(GATHER_PEOPLE_SPECS).toHaveLength(30);
        for (const s of GATHER_PEOPLE_SPECS) {
            expect(s.facings).toBe(8);
            expect(s.team).toBe(false);
        }
    });

    test("all 30 sprites render with 0 team masks and 0 clipped cells at strict alpha > 2", async () => {
        const problems = [];
        for (const spec of GATHER_PEOPLE_SPECS) {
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
                            hit = true; break;
                        }
                    }
                }
                if (hit) clipped++;
            }
            if (clipped > 0) problems.push(`${spec.id}: ${clipped} clipped cell(s) at alpha > 2`);
        }
        expect(problems).toEqual([]);
    }, 60000);

    test("pit rescue stretchers use pale blue blanket and zero red cross pixels", async () => {
        for (const region of ["temperate", "desert", "alpine"]) {
            const id = `n-gather-pit-rescue-${region}`;
            const dir = path.join(process.cwd(), "art/shared", id);
            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const layout = getSheetLayout(raw);
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const [fw, fh] = raw.size;
            const col = layout.columns.findIndex((x) => x.animation === "stand" && x.frame === 0);
            const d = ctx.getImageData(col * fw, 6 * fh, fw, fh).data;
            let red = 0, pb = 0;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 160) continue;
                if (d[i] > 170 && d[i + 1] < 85 && d[i + 2] < 85) red++;
                if (d[i + 2] > 160 && d[i + 1] > 125 && d[i] < 180 && d[i + 2] - d[i] > 25) pb++;
            }
            expect(red).toBe(0);
            expect(pb).toBeGreaterThan(10);
        }
    });
});
