/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

const CARRIERS = [
    { id: "a-aircraft-carrier", label: "UNCC Fleet Carrier (GA-U33)", capacity: 6 },
    { id: "b-aircraft-carrier", label: "NALF Merchant Carrier (GB-U35)", capacity: 4 },
    { id: "c-aircraft-carrier", label: "GEC Turboprop Carrier (GC-U33)", capacity: 4 }
];

describe("1950s Aircraft Carrier HD PBR art (GA-U33, GB-U35, GC-U33)", () => {
    for (const ship of CARRIERS) {
        const UNIT_DIR = path.resolve(process.cwd(), "art/units", ship.id);
        const CAMEO_DIR = path.resolve(process.cwd(), "art/cameos", `cameo-${ship.id}`);

        describe(ship.label, () => {
            test("art files and flightDeck metadata exist and are valid", () => {
                for (const f of ["sheet.png", "sheet.team.png", "sprite.json", "draw.js"]) {
                    const p = path.join(UNIT_DIR, f);
                    expect(fs.existsSync(p)).toBe(true);
                    expect(fs.statSync(p).size).toBeGreaterThan(0);
                }
                for (const f of ["idle/0-0.png", "sprite.json"]) {
                    const p = path.join(CAMEO_DIR, f);
                    expect(fs.existsSync(p)).toBe(true);
                    expect(fs.statSync(p).size).toBeGreaterThan(0);
                }

                const meta = JSON.parse(fs.readFileSync(path.join(UNIT_DIR, "sprite.json"), "utf8"));
                expect(meta.facings).toBe(16);
                expect(meta.team).toBe(true);
                expect(meta.footprintTiles).toEqual({ length: 10, width: 3 });
                for (const anim of ["idle", "move", "fire", "lift", "damaged", "death"]) {
                    expect(meta.animations[anim]).toBeDefined();
                }
                expect(meta.flightDeck.capacity).toBe(ship.capacity);
                expect(meta.flightDeck.parkingSpots).toHaveLength(ship.capacity);
                expect(meta.flightDeck.launchPoint).toBeDefined();
                expect(meta.flightDeck.landingPoint).toBeDefined();
            });

            test("sheet has 0 clipped cells at strict alpha > 2 and visible team mask", async () => {
                const meta = JSON.parse(fs.readFileSync(path.join(UNIT_DIR, "sprite.json"), "utf8"));
                const layout = getSheetLayout(meta);
                const [fw, fh] = meta.size;

                const img = await loadImage(path.join(UNIT_DIR, "sheet.png"));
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

                const teamImg = await loadImage(path.join(UNIT_DIR, "sheet.team.png"));
                expect(teamImg.width).toBe(img.width);
                expect(teamImg.height).toBe(img.height);
                const tc = createCanvas(teamImg.width, teamImg.height);
                const tctx = tc.getContext("2d");
                tctx.drawImage(teamImg, 0, 0);
                const tdata = tctx.getImageData(0, 0, fw, fh).data;
                let teamPixels = 0;
                for (let i = 0; i < tdata.length; i += 4) {
                    if (tdata[i + 3] > 10 && tdata[i] > 120) teamPixels++;
                }
                expect(teamPixels).toBeGreaterThan(20);
            });

            test("cameo has expected DS10 dimensions", async () => {
                const cameoImg = await loadImage(path.join(CAMEO_DIR, "idle/0-0.png"));
                expect(cameoImg.width).toBe(144);
                expect(cameoImg.height).toBe(108);
            });
        });
    }

    test("Faction A, B and C carrier silhouettes are all distinct (never recolours)", async () => {
        const imgs = await Promise.all(
            CARRIERS.map((s) => loadImage(path.resolve(process.cwd(), "art/units", s.id, "sheet.png")))
        );
        const datas = imgs.map((im) => {
            const c = createCanvas(320, 320);
            c.getContext("2d").drawImage(im, 0, 320 * 4, 320, 320, 0, 0, 320, 320);
            return c.getContext("2d").getImageData(0, 0, 320, 320).data;
        });
        for (let a = 0; a < datas.length; a++) {
            for (let b = a + 1; b < datas.length; b++) {
                let alphaDiff = 0;
                for (let i = 0; i < datas[a].length; i += 4) {
                    if ((datas[a][i + 3] > 60) !== (datas[b][i + 3] > 60)) alphaDiff++;
                }
                expect(alphaDiff).toBeGreaterThan(400);
            }
        }
    });
});
