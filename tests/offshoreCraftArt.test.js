/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const CRAFT = [
    { id: "a-tanker-barge", label: "UNCC Amphibious Tanker (GA-U26)", size: [192, 168], footprint: { length: 2.4, width: 1.6 }, anims: ["idle", "move", "load", "unload", "death"] },
    { id: "b-offshore-oil-rig", label: "NALF Landing Craft Rig (GB-U27)", size: [224, 224], footprint: { length: 2.6, width: 1.8 }, anims: ["idle", "move", "fire", "death", "deploy", "pump", "harvest"] },
    { id: "b-tanker-barge", label: "NALF Drum Raft (GB-U28)", size: [192, 168], footprint: { length: 2.4, width: 1.6 }, anims: ["idle", "move", "load", "unload", "death"] },
    { id: "c-offshore-oil-rig", label: "GEC Pontoon Drilling Barge (GC-U25)", size: [224, 224], footprint: { length: 2.6, width: 1.8 }, anims: ["idle", "move", "fire", "death", "deploy", "pump", "harvest"] },
    { id: "c-tanker-barge", label: "GEC Pontoon Chemical Tanker (GC-U26)", size: [192, 168], footprint: { length: 2.4, width: 1.6 }, anims: ["idle", "move", "load", "unload", "death"] }
];

describe("1950s Amphibious Offshore Craft HD PBR art (GA-U26, GB-U27/U28, GC-U25/U26)", () => {
    for (const item of CRAFT) {
        const DIR = path.resolve(process.cwd(), "art/units", item.id);
        const CAMEO_DIR = path.resolve(process.cwd(), "art/cameos", `cameo-${item.id}`);

        describe(item.label, () => {
            test("art files, 16 facings, footprint metadata, and required animations exist", () => {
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
                expect(meta.size).toEqual(item.size);
                expect(meta.footprintTiles).toEqual(item.footprint);
                for (const anim of item.anims) {
                    expect(meta.animations[anim]).toBeDefined();
                }
            });

            test("sheet has 0 clipped cells at strict alpha > 2 and visible team mask", async () => {
                const meta = JSON.parse(fs.readFileSync(path.join(DIR, "sprite.json"), "utf8"));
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

                const teamImg = await loadImage(path.join(DIR, "sheet.team.png"));
                const tc = createCanvas(teamImg.width, teamImg.height);
                const tctx = tc.getContext("2d");
                tctx.drawImage(teamImg, 0, 0);
                const tdata = tctx.getImageData(0, fh * 2, fw, fh).data;
                let teamPixels = 0;
                for (let i = 0; i < tdata.length; i += 4) {
                    if (tdata[i + 3] > 10 && tdata[i] > 120) teamPixels++;
                }
                expect(teamPixels).toBeGreaterThan(20);
            });

            test("DS10 cameo has expected dimensions", async () => {
                const cameoImg = await loadImage(path.join(CAMEO_DIR, "idle/0-0.png"));
                expect(cameoImg.width).toBe(144);
                expect(cameoImg.height).toBe(108);
            });
        });
    }

    test("all 5 offshore craft have distinct silhouettes and cameos", async () => {
        const samples = [];
        for (const item of CRAFT) {
            const img = await loadImage(path.resolve(process.cwd(), "art/cameos", `cameo-${item.id}`, "idle/0-0.png"));
            const c = createCanvas(48, 36);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0, 48, 36);
            samples.push({ id: item.id, data: ctx.getImageData(0, 0, 48, 36).data });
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
