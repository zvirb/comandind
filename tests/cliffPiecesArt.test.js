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

describe("GV68 + GV115: multi-tile cliff pieces and two-depth excavated pit walls", () => {
    for (const item of SPRITES) {
        const dir = path.resolve(process.cwd(), "art/shared", item.id);

        test(`${item.id} exists, routes to single climate, has 3 distinct versions and 0 clipped cells`, async () => {
            for (const f of ["sheet.png", "sprite.json", "draw.js", "tiles.json"]) {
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
            expect(names.length).toBe(item.anims.length);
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
                    // GV115: outer 2 px ring must have alpha 0
                    for (let x = 0; x < fw; x++) {
                        if (data[x * 4 + 3] > 0) edgeHit++;
                        if (data[(fw + x) * 4 + 3] > 0) edgeHit++;
                        if (data[((fh - 2) * fw + x) * 4 + 3] > 0) edgeHit++;
                        if (data[((fh - 1) * fw + x) * 4 + 3] > 0) edgeHit++;
                    }
                    for (let y = 0; y < fh; y++) {
                        if (data[(y * fw) * 4 + 3] > 0) edgeHit++;
                        if (data[(y * fw + 1) * 4 + 3] > 0) edgeHit++;
                        if (data[(y * fw + (fw - 2)) * 4 + 3] > 0) edgeHit++;
                        if (data[(y * fw + (fw - 1)) * 4 + 3] > 0) edgeHit++;
                    }
                    for (let i = 3; i < data.length; i += 4) {
                        if (data[i] > 180) solidCount++;
                    }
                    if (edgeHit > 0) clipped.push({ anim: names[row], col, edgeHit });
                    if (solidCount < 600) empty.push({ anim: names[row], col, solidCount });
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

        test(`${item.id} has a valid tiles.json covering all drawn solid rock`, async () => {
            const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const tileTable = JSON.parse(fs.readFileSync(path.join(dir, "tiles.json"), "utf8"));
            expect(tileTable.spriteId).toBe(item.id);
            expect(tileTable.tilePx).toBe(48);
            expect(tileTable.piecePx).toBe(216);
            expect(tileTable.anchorPx).toEqual([108, 108]);

            const names = Object.keys(meta.animations);
            expect(Object.keys(tileTable.pieces).sort()).toEqual([...names].sort());

            const [fw, fh] = meta.size;
            const img = await loadImage(path.join(dir, "sheet.png"));
            const canvas = createCanvas(img.width, img.height);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);

            const uncovered = [];
            for (let row = 0; row < names.length; row++) {
                const animName = names[row];
                const entry = tileTable.pieces[animName];
                expect(entry).toBeDefined();
                expect(Array.isArray(entry.tiles)).toBe(true);
                expect(entry.tiles.length).toBeGreaterThan(0);

                for (const t of entry.tiles) {
                    expect(typeof t.tx).toBe("number");
                    expect(typeof t.ty).toBe("number");
                    expect(typeof t.heightStep).toBe("number");
                    expect(typeof t.blocked).toBe("boolean");
                    expect(typeof t.ramp).toBe("boolean");
                    expect(typeof t.role).toBe("string");
                }

                const isRamp = entry.kind === "ramp";
                const isGap = entry.kind === "gap";
                if (isRamp) {
                    expect(entry.tiles.some((t) => !t.blocked && t.ramp)).toBe(true);
                    expect(entry.tiles.some((t) => t.blocked)).toBe(true);
                } else if (isGap) {
                    expect(entry.tiles.some((t) => !t.blocked && !t.ramp && t.role === "gap")).toBe(true);
                    expect(entry.tiles.some((t) => t.blocked)).toBe(true);
                } else {
                    expect(entry.freeCount).toBe(0);
                    expect(entry.tiles.every((t) => t.blocked)).toBe(true);
                }

                const covered = new Set(entry.tiles.map((t) => `${t.tx},${t.ty}`));
                // Check every solid pixel in all 3 versions is inside a covered tile
                // (and for non-ramp/non-gap pieces, that tile is strictly blocked: true).
                for (let col = 0; col < 3; col++) {
                    const data = ctx.getImageData(col * fw, row * fh, fw, fh).data;
                    let miss = 0;
                    for (let y = 0; y < fh; y++) {
                        for (let x = 0; x < fw; x++) {
                            const a = data[(y * fw + x) * 4 + 3];
                            if (a >= 160) {
                                const tx = Math.floor((x - 108) / 48);
                                const ty = Math.floor((y - 108) / 48);
                                if (!covered.has(`${tx},${ty}`)) miss++;
                            }
                        }
                    }
                    if (miss > 0) uncovered.push({ anim: animName, col, miss });
                }
            }
            expect(uncovered).toEqual([]);
        });

        test(`${item.id} has no baked opaque turf band or flat dirt foot strip`, async () => {
            const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const names = Object.keys(meta.animations);
            const [fw, fh] = meta.size;
            const img = await loadImage(path.join(dir, "sheet.png"));
            const canvas = createCanvas(img.width, img.height);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);

            const southNames = item.isPit
                ? ["d1-south-2", "d1-south-3", "d1-south-4", "d2-south-2", "d2-south-3", "d2-south-4"]
                : ["south-2", "south-3", "south-4"];

            for (const sName of southNames) {
                const row = names.indexOf(sName);
                const d = ctx.getImageData(0, row * fh, fw, fh).data;

                // Measure per-row opaque counts and flat-color dirt / green-turf checks
                const opaqueYs = [];
                let greenTurfRows = 0;
                for (let y = 0; y < fh; y++) {
                    let opaqueCount = 0;
                    let greenCount = 0;
                    for (let x = 0; x < fw; x++) {
                        const i = (y * fw + x) * 4;
                        if (d[i + 3] >= 180) {
                            opaqueCount++;
                            if (d[i + 1] > d[i] + 10 && d[i + 1] > d[i + 2] + 10) greenCount++;
                        }
                    }
                    if (opaqueCount >= 20) opaqueYs.push({ y, opaqueCount });
                    if (!item.isPit && item.climate === "temperate" && greenCount >= 12) greenTurfRows++;
                }
                expect(greenTurfRows).toBe(0);
                expect(opaqueYs.length).toBeGreaterThan(20);

                // Below the lowest solid rock row, there must be NO continuous opaque dirt strip
                // (isolated small fallen talus stones are allowed; soft shadows stay alpha < 160).
                const lastRockY = opaqueYs[opaqueYs.length - 1].y;
                let opaqueBelowFoot = 0;
                for (let y = lastRockY + 2; y < fh; y++) {
                    let run = 0;
                    let maxRun = 0;
                    for (let x = 0; x < fw; x++) {
                        if (d[(y * fw + x) * 4 + 3] >= 160) {
                            run++;
                            if (run > maxRun) maxRun = run;
                        } else {
                            run = 0;
                        }
                    }
                    if (maxRun >= 32) opaqueBelowFoot++;
                }
                expect(opaqueBelowFoot).toBe(0);
            }
        });

        if (item.isPit) {
            test(`${item.id} deep cut (d2) is darker than upper bench (d1) on south and north`, async () => {
                const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
                const names = Object.keys(meta.animations);
                const [fw, fh] = meta.size;
                const img = await loadImage(path.join(dir, "sheet.png"));
                const c = createCanvas(img.width, img.height);
                const ctx = c.getContext("2d");
                ctx.drawImage(img, 0, 0);

                const meanLum = (animName) => {
                    const row = names.indexOf(animName);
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
                expect(meanLum("d2-south-3")).toBeLessThan(meanLum("d1-south-3") * 0.80);
                expect(meanLum("d2-north-3")).toBeLessThan(meanLum("d1-north-3") * 0.80);
            });
        } else {
            test(`${item.id} south-facing faces are 48-60 px tall and north lips are >= 16 px`, async () => {
                const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
                const names = Object.keys(meta.animations);
                const [fw, fh] = meta.size;
                const img = await loadImage(path.join(dir, "sheet.png"));
                const c = createCanvas(img.width, img.height);
                const ctx = c.getContext("2d");
                ctx.drawImage(img, 0, 0);

                const measureFaceSpan = (animName) => {
                    const row = names.indexOf(animName);
                    const d = ctx.getImageData(0, row * fh, fw, fh).data;
                    let minY = fh;
                    let maxY = -1;
                    for (let y = 0; y < fh; y++) {
                        let rowCount = 0;
                        for (let x = 0; x < fw; x++) {
                            if (d[(y * fw + x) * 4 + 3] >= 120) rowCount++;
                        }
                        // Ignore isolated single stray boulder pixels; measure actual rock-face rows
                        if (rowCount >= 16) {
                            if (y < minY) minY = y;
                            if (y > maxY) maxY = y;
                        }
                    }
                    return maxY >= minY ? maxY - minY + 1 : 0;
                };

                for (const sName of ["south-2", "south-3", "south-4"]) {
                    const h = measureFaceSpan(sName);
                    expect(h).toBeGreaterThanOrEqual(48);
                    expect(h).toBeLessThanOrEqual(60);
                }
                for (const nName of ["north-2", "north-3", "north-4"]) {
                    const h = measureFaceSpan(nName);
                    expect(h).toBeGreaterThanOrEqual(16);
                }
            });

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

            test(`${item.id} straight spans have exact tile widths and join end-to-end with zero gap (M52)`, async () => {
                const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
                const tileTable = JSON.parse(fs.readFileSync(path.join(dir, "tiles.json"), "utf8"));
                expect(tileTable.pieces["south-2"].bounds).toMatchObject({ width: 2, height: 2 });
                expect(tileTable.pieces["south-3"].bounds).toMatchObject({ width: 3, height: 2 });
                expect(tileTable.pieces["south-4"].bounds).toMatchObject({ width: 4, height: 2 });

                const names = Object.keys(meta.animations);
                const [fw, fh] = meta.size;
                const img = await loadImage(path.join(dir, "sheet.png"));

                const canvas = createCanvas(9 * 48, 3 * 48);
                const ctx = canvas.getContext("2d");
                // Place south-4 at anchor vx=3 (covers x=1..5) and south-3 at vx=6 (covers x=5..8).
                const r4 = names.indexOf("south-4");
                const r3 = names.indexOf("south-3");
                ctx.drawImage(img, 0 * fw, r4 * fh, fw, fh, 3 * 48 - 108, 1 * 48 - 108, fw, fh);
                ctx.drawImage(img, 1 * fw, r3 * fh, fw, fh, 6 * 48 - 108, 1 * 48 - 108, fw, fh);

                // Seam sits at x = 5 * 48 = 240. Compare columns 239 and 240 across the solid rock face!
                const leftCol = ctx.getImageData(239, 0, 1, canvas.height).data;
                const rightCol = ctx.getImageData(240, 0, 1, canvas.height).data;
                let leftOpaque = 0;
                let rightOpaque = 0;
                let lumDiffSum = 0;
                let sharedRows = 0;
                for (let y = 0; y < canvas.height; y++) {
                    const la = leftCol[y * 4 + 3];
                    const ra = rightCol[y * 4 + 3];
                    if (la >= 160) leftOpaque++;
                    if (ra >= 160) rightOpaque++;
                    if (la >= 160 && ra >= 160) {
                        const ll = luminance(leftCol[y * 4], leftCol[y * 4 + 1], leftCol[y * 4 + 2]);
                        const rl = luminance(rightCol[y * 4], rightCol[y * 4 + 1], rightCol[y * 4 + 2]);
                        lumDiffSum += Math.abs(ll - rl);
                        sharedRows++;
                    }
                }
                expect(leftOpaque).toBeGreaterThanOrEqual(24);
                expect(rightOpaque).toBeGreaterThanOrEqual(24);
                expect(sharedRows).toBeGreaterThanOrEqual(24);
                expect(lumDiffSum / sharedRows).toBeLessThan(28);
            });
        }
    }
});
