/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const WARSHIPS = [
    { id: "a-frigate", label: "UNCC Flak Frigate (GA-U29)", size: [224, 176], footprint: { length: 5, width: 2 } },
    { id: "b-frigate", label: "NALF Armed Freighter (GB-U31)", size: [224, 176], footprint: { length: 5, width: 2 } },
    { id: "c-frigate", label: "GEC Fire-Control Frigate (GC-U29)", size: [224, 176], footprint: { length: 5, width: 2 } },
    { id: "a-cruiser", label: "UNCC Gun Cruiser (GA-U30)", size: [320, 240], footprint: { length: 8, width: 3 }, turretId: "a-cruiser-turret", turretPivot: [0, -57] },
    { id: "b-cruiser", label: "NALF Rocket Freighter (GB-U32)", size: [320, 240], footprint: { length: 8, width: 3 }, turretId: "b-cruiser-turret", turretPivot: [0, -62] },
    { id: "c-cruiser", label: "GEC Chemical-Rocket Cruiser (GC-U30)", size: [320, 240], footprint: { length: 8, width: 3 }, turretId: "c-cruiser-turret", turretPivot: [0, -59] }
];

async function countClippedCells(sheetPath, meta) {
    const layout = getSheetLayout(meta);
    const [fw, fh] = meta.size;
    const img = await loadImage(sheetPath);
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
    return clipped;
}

describe("1950s Warship HD PBR art (GA-U29/U30, GB-U31/U32, GC-U29/U30)", () => {
    for (const w of WARSHIPS) {
        const DIR = path.resolve(process.cwd(), "art/units", w.id);
        const CAMEO_DIR = path.resolve(process.cwd(), "art/cameos", `cameo-${w.id}`);

        describe(w.label, () => {
            test("art files, 16 facings, footprint metadata, and 4 animations exist", () => {
                for (const f of ["sheet.png", "sheet.team.png", "sprite.json", "draw.js"]) {
                    const p = path.join(DIR, f);
                    expect(fs.existsSync(p)).toBe(true);
                    expect(fs.statSync(p).size).toBeGreaterThan(0);
                }
                for (const f of ["idle/0-0.png", "sprite.json"]) {
                    const p = path.join(CAMEO_DIR, f);
                    expect(fs.existsSync(p)).toBe(true);
                    expect(fs.statSync(p).size).toBeGreaterThan(0);
                }
                const meta = JSON.parse(fs.readFileSync(path.join(DIR, "sprite.json"), "utf8"));
                expect(meta.facings).toBe(16);
                expect(meta.team).toBe(true);
                expect(meta.size).toEqual(w.size);
                expect(meta.footprintTiles).toEqual(w.footprint);
                for (const anim of ["idle", "move", "fire", "death"]) {
                    expect(meta.animations[anim]).toBeDefined();
                }
            });

            test("sheet has 0 clipped cells at strict alpha > 2 and visible team mask", async () => {
                const meta = JSON.parse(fs.readFileSync(path.join(DIR, "sprite.json"), "utf8"));
                const [fw, fh] = meta.size;
                expect(await countClippedCells(path.join(DIR, "sheet.png"), meta)).toEqual([]);

                const teamImg = await loadImage(path.join(DIR, "sheet.team.png"));
                const tc = createCanvas(teamImg.width, teamImg.height);
                const tctx = tc.getContext("2d");
                tctx.drawImage(teamImg, 0, 0);
                const tdata = tctx.getImageData(fw * 2, fh * 14, fw, fh).data;
                let teamPixels = 0;
                for (let i = 0; i < tdata.length; i += 4) {
                    if (tdata[i + 3] > 10 && tdata[i] > 120) teamPixels++;
                }
                expect(teamPixels).toBeGreaterThan(20);
            });

            if (w.turretId) {
                test(`independent turret sprite ${w.turretId} exists with 0 clipped cells`, async () => {
                    const tDir = path.resolve(process.cwd(), "art/units", w.turretId);
                    for (const f of ["sheet.png", "sheet.team.png", "sprite.json", "draw.js"]) {
                        const p = path.join(tDir, f);
                        expect(fs.existsSync(p)).toBe(true);
                        expect(fs.statSync(p).size).toBeGreaterThan(0);
                    }
                    const tMeta = JSON.parse(fs.readFileSync(path.join(tDir, "sprite.json"), "utf8"));
                    expect(tMeta.facings).toBe(16);
                    expect(tMeta.turretPivot).toEqual(w.turretPivot);
                    expect(tMeta.animations.idle).toBeDefined();
                    expect(tMeta.animations.fire).toBeDefined();
                    expect(await countClippedCells(path.join(tDir, "sheet.png"), tMeta)).toEqual([]);
                });
            }

            test("DS10 cameo has expected dimensions", async () => {
                const cameoImg = await loadImage(path.join(CAMEO_DIR, "idle/0-0.png"));
                expect(cameoImg.width).toBe(144);
                expect(cameoImg.height).toBe(108);
            });
        });
    }

    test("all 6 warships have distinct silhouettes and cameos", async () => {
        const samples = [];
        for (const w of WARSHIPS) {
            const img = await loadImage(path.resolve(process.cwd(), "art/cameos", `cameo-${w.id}`, "idle/0-0.png"));
            const c = createCanvas(48, 36);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0, 48, 36);
            samples.push({ id: w.id, data: ctx.getImageData(0, 0, 48, 36).data });
        }
        for (let i = 0; i < samples.length; i++) {
            for (let j = i + 1; j < samples.length; j++) {
                let diff = 0;
                const a = samples[i].data, b = samples[j].data;
                for (let k = 0; k < a.length; k += 4) {
                    const dr = Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]);
                    if (dr > 36) diff++;
                }
                expect(diff).toBeGreaterThan(80);
            }
        }
    });
});
