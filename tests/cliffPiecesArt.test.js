/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { climatesOf } from "../src/data/matchArt.js";

const CLIMATES = ["temperate", "desert", "winter"];
const REQUIRED_CLIFF_ANIMS = [
    "south-2", "south-3", "south-4",
    "west-2", "west-3", "west-4",
    "east-2", "east-3", "east-4",
    "north-2", "north-3", "north-4",
    "slant-se", "slant-sw", "slant-ne", "slant-nw",
    "outer-nw", "outer-ne", "outer-sw", "outer-se",
    "inner-nw", "inner-ne", "inner-sw", "inner-se",
    "end-west", "end-east", "end-north", "end-south",
    "gap-ew", "gap-ns",
    "ramp-south", "ramp-north", "ramp-east", "ramp-west",
    "terrace-south", "terrace-west", "terrace-east", "terrace-north"
];
const PIT_BASE_ANIMS = [
    "south-2", "south-3", "south-4",
    "west-2", "west-3",
    "east-2", "east-3",
    "north-2", "north-3",
    "slant-se", "slant-sw", "slant-ne", "slant-nw",
    "outer-nw", "outer-ne", "outer-sw", "outer-se",
    "inner-nw", "inner-ne", "inner-sw", "inner-se",
    "end-west", "end-east", "gap-ew",
    "ramp-south", "ramp-north", "ramp-east", "ramp-west",
    "terrace-south", "terrace-west", "terrace-east"
];
const REQUIRED_PIT_ANIMS = [
    ...PIT_BASE_ANIMS.map((n) => `d1-${n}`),
    ...PIT_BASE_ANIMS.map((n) => `d2-${n}`)
];

const SPRITES = [
    ...CLIMATES.map((c) => ({ id: `n-cliff-pieces-${c}`, climate: c, isPit: false, anims: REQUIRED_CLIFF_ANIMS })),
    ...CLIMATES.map((c) => ({ id: `n-pit-pieces-${c}`, climate: c, isPit: true, anims: REQUIRED_PIT_ANIMS }))
];

function luminance(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("GV68: multi-tile cliff pieces and two-depth excavated pit walls", () => {
    for (const item of SPRITES) {
        const dir = path.resolve(process.cwd(), "art/shared", item.id);

        test(`${item.id} exists, routes to single climate, has 3 distinct versions and 0 clipped cells`, async () => {
            for (const f of ["sheet.png", "sprite.json", "draw.js"]) {
                const p = path.join(dir, f);
                expect(fs.existsSync(p)).toBe(true);
                expect(fs.statSync(p).size).toBeGreaterThan(0);
            }
            expect(climatesOf(item.id)).toEqual([item.climate]);

            const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            expect(meta.size).toEqual([216, 216]);
            expect(meta.anchor).toEqual([0.5, 0.5]);
            expect(meta.facings).toBe(1);
            expect(meta.team).toBe(false);

            const names = Object.keys(meta.animations);
            for (const required of item.anims) {
                expect(names).toContain(required);
                expect(meta.animations[required].frames).toBe(3);
            }

            const [fw, fh] = meta.size;
            const img = await loadImage(path.join(dir, "sheet.png"));
            expect(img.width).toBe(3 * fw);
            expect(img.height).toBe(names.length * fh);

            const canvas = createCanvas(img.width, img.height);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);

            const clipped = [];
            const empty = [];
            for (let row = 0; row < names.length; row++) {
                let rowFrames = null;
                for (let col = 0; col < 3; col++) {
                    const data = ctx.getImageData(col * fw, row * fh, fw, fh).data;
                    let edgeHit = 0;
                    let solidCount = 0;
                    for (let x = 0; x < fw; x++) {
                        if (data[x * 4 + 3] > 2) edgeHit++;
                        if (data[((fh - 1) * fw + x) * 4 + 3] > 2) edgeHit++;
                    }
                    for (let y = 0; y < fh; y++) {
                        if (data[(y * fw) * 4 + 3] > 2) edgeHit++;
                        if (data[(y * fw + (fw - 1)) * 4 + 3] > 2) edgeHit++;
                    }
                    for (let i = 3; i < data.length; i += 4) {
                        if (data[i] > 180) solidCount++;
                    }
                    if (edgeHit > 0) clipped.push({ anim: names[row], col, edgeHit });
                    if (solidCount < 800) empty.push({ anim: names[row], col, solidCount });
                    if (row === 0 || names[row] === "south-4" || names[row] === "d1-south-4") {
                        rowFrames = rowFrames || [];
                        rowFrames.push(data);
                    }
                }
                if (rowFrames) {
                    let diff01 = 0;
                    let diff12 = 0;
                    for (let i = 0; i < rowFrames[0].length; i += 4) {
                        if (Math.abs(rowFrames[0][i] - rowFrames[1][i]) > 10 || Math.abs(rowFrames[0][i + 3] - rowFrames[1][i + 3]) > 20) diff01++;
                        if (Math.abs(rowFrames[1][i] - rowFrames[2][i]) > 10 || Math.abs(rowFrames[1][i + 3] - rowFrames[2][i + 3]) > 20) diff12++;
                    }
                    expect(diff01).toBeGreaterThan(200);
                    expect(diff12).toBeGreaterThan(200);
                }
            }
            expect(clipped).toEqual([]);
            expect(empty).toEqual([]);
        });

        if (item.isPit) {
            test(`${item.id} deep cut (d2) is darker than upper bench (d1)`, async () => {
                const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
                const names = Object.keys(meta.animations);
                const r1 = names.indexOf("d1-south-3");
                const r2 = names.indexOf("d2-south-3");
                const [fw, fh] = meta.size;
                const img = await loadImage(path.join(dir, "sheet.png"));
                const c = createCanvas(img.width, img.height);
                const ctx = c.getContext("2d");
                ctx.drawImage(img, 0, 0);

                const meanLum = (row) => {
                    const d = ctx.getImageData(0, row * fh, fw, fh).data;
                    let sum = 0;
                    let n = 0;
                    for (let i = 0; i < d.length; i += 4) {
                        if (d[i + 3] > 200) {
                            sum += luminance(d[i], d[i + 1], d[i + 2]);
                            n++;
                        }
                    }
                    return sum / Math.max(1, n);
                };
                const l1 = meanLum(r1);
                const l2 = meanLum(r2);
                expect(l2).toBeLessThan(l1 * 0.80);
            });
        } else {
            test(`${item.id} south-3 cliff shows strong greyscale contrast (DS15 §4/§7)`, async () => {
                const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
                const names = Object.keys(meta.animations);
                const row = names.indexOf("south-3");
                const [fw, fh] = meta.size;
                const img = await loadImage(path.join(dir, "sheet.png"));
                const c = createCanvas(img.width, img.height);
                const ctx = c.getContext("2d");
                ctx.drawImage(img, 0, 0);
                const d = ctx.getImageData(0, row * fh, fw, fh).data;
                let lo = 255;
                let hi = 0;
                for (let i = 0; i < d.length; i += 4) {
                    if (d[i + 3] > 220) {
                        const l = luminance(d[i], d[i + 1], d[i + 2]);
                        if (l < lo) lo = l;
                        if (l > hi) hi = l;
                    }
                }
                expect(hi - lo).toBeGreaterThan(55);
            });
        }
    }
});
