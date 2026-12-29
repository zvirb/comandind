/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const BRIDGES = [
    { id: "br-1950-truss", team: false, states: ["end", "span", "pier", "damaged", "fallen"], cmpState: "span" },
    { id: "br-1950-pontoon", team: false, states: ["ramp", "boat", "broken"], cmpState: "boat" },
    { id: "br-1950-lift", team: true, states: ["closed", "raising", "open", "lowering", "damaged", "fallen"], cmpState: "closed" }
];

describe("BR04: 1950s steel truss, pontoon and lifting bridges", () => {
    for (const b of BRIDGES) {
        const DIR = path.resolve(process.cwd(), "art/shared", b.id);

        test(`${b.id} exists, has 2 directions and all states, and 0 clipped cells at strict alpha > 2`, async () => {
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                const p = path.join(DIR, f);
                expect(fs.existsSync(p)).toBe(true);
                expect(fs.statSync(p).size).toBeGreaterThan(0);
            }
            if (b.team) {
                const tp = path.join(DIR, "sheet.team.png");
                expect(fs.existsSync(tp)).toBe(true);
                expect(fs.statSync(tp).size).toBeGreaterThan(0);
            }

            const meta = JSON.parse(fs.readFileSync(path.join(DIR, "sprite.json"), "utf8"));
            expect(meta.facings).toBe(2);
            for (const st of b.states) expect(meta.animations[st]).toBeDefined();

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

    test("all three bridges have distinct silhouettes", async () => {
        const frames = {};
        for (const b of BRIDGES) {
            const dir = path.resolve(process.cwd(), "art/shared", b.id);
            const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const col = getSheetLayout(meta).columns.findIndex((x) => x.animation === b.cmpState);
            const [fw, fh] = meta.size;
            const img = await loadImage(path.join(dir, "sheet.png"));
            const c = createCanvas(128, 128);
            c.getContext("2d").drawImage(img, col * fw, 0, fw, fh, 0, 0, 128, 128);
            frames[b.id] = c.getContext("2d").getImageData(0, 0, 128, 128).data;
        }
        for (const [a, b] of [["br-1950-truss", "br-1950-pontoon"], ["br-1950-truss", "br-1950-lift"], ["br-1950-pontoon", "br-1950-lift"]]) {
            let diff = 0;
            for (let i = 0; i < frames[a].length; i += 4) {
                if ((frames[a][i + 3] > 60) !== (frames[b][i + 3] > 60)) diff++;
            }
            expect(diff).toBeGreaterThan(250);
        }
    });
});
