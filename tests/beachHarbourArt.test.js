/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const ITEMS = [
    { id: "a-supply-dump", team: true, facings: 1 },
    { id: "b-supply-dump", team: true, facings: 1 },
    { id: "c-supply-dump", team: true, facings: 1 },
    { id: "n-towed-harbour-piece", team: false, facings: 16 },
    { id: "n-towed-harbour-ramp", team: false, facings: 4 },
    { id: "n-towed-harbour-head", team: false, facings: 4 },
    { id: "n-beach-markers", team: false, facings: 1 },
    { id: "n-floating-cargo", team: false, facings: 1 },
    { id: "n-sea-route-icons", team: false, facings: 1 }
];

describe("GV107: A beach at work art (supply dumps, towed harbour, markers, cargo, icons)", () => {
    for (const item of ITEMS) {
        const DIR = path.resolve(process.cwd(), "art/shared", item.id);

        test(`${item.id} exists, matches facings/states, and has 0 clipped cells at strict alpha > 2`, async () => {
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                const p = path.join(DIR, f);
                expect(fs.existsSync(p)).toBe(true);
                expect(fs.statSync(p).size).toBeGreaterThan(0);
            }
            if (item.team) {
                const tp = path.join(DIR, "sheet.team.png");
                expect(fs.existsSync(tp)).toBe(true);
                expect(fs.statSync(tp).size).toBeGreaterThan(0);
            }

            const meta = JSON.parse(fs.readFileSync(path.join(DIR, "sprite.json"), "utf8"));
            expect(meta.facings).toBe(item.facings);
            if (item.id.endsWith("-supply-dump")) {
                for (const st of ["setup", "level0", "level1", "level2", "level3", "level4", "burning", "burnt", "ruined"]) {
                    expect(meta.animations[st]).toBeDefined();
                }
            }
            const layout = getSheetLayout(meta);
            const [fw, fh] = meta.size;
            const img = await loadImage(path.join(DIR, "sheet.png"));
            expect(img.width).toBe(layout.cols * fw);
            expect(img.height).toBe(layout.rows * fh);

            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);

            const clipped = [];
            for (let r = 0; r < layout.rows; r++) {
                for (let col = 0; col < layout.cols; col++) {
                    const data = ctx.getImageData(col * fw, r * fh, fw, fh).data;
                    let edgeHit = 0;
                    for (let x = 0; x < fw; x++) {
                        if (data[x * 4 + 3] > 2) edgeHit++;
                        if (data[((fh - 1) * fw + x) * 4 + 3] > 2) edgeHit++;
                    }
                    for (let y = 0; y < fh; y++) {
                        if (data[(y * fw) * 4 + 3] > 2) edgeHit++;
                        if (data[(y * fw + (fw - 1)) * 4 + 3] > 2) edgeHit++;
                    }
                    if (edgeHit > 0) clipped.push({ row: r, col, edgeHit });
                }
            }
            expect(clipped).toEqual([]);
        });
    }

    test("three faction supply dumps have distinct silhouettes", async () => {
        const imgs = {};
        for (const id of ["a-supply-dump", "b-supply-dump", "c-supply-dump"]) {
            const dir = path.resolve(process.cwd(), "art/shared", id);
            const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const col = getSheetLayout(meta).columns.findIndex((x) => x.animation === "level4");
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(192, 168);
            c.getContext("2d").drawImage(img, 192 * col, 0, 192, 168, 0, 0, 192, 168);
            imgs[id] = c.getContext("2d").getImageData(0, 0, 192, 168).data;
        }
        for (const [a, b] of [["a-supply-dump", "b-supply-dump"], ["a-supply-dump", "c-supply-dump"], ["b-supply-dump", "c-supply-dump"]]) {
            let diff = 0;
            for (let i = 0; i < imgs[a].length; i += 4) {
                if ((imgs[a][i + 3] > 60) !== (imgs[b][i + 3] > 60)) diff++;
            }
            expect(diff).toBeGreaterThan(200);
        }
    });
});
