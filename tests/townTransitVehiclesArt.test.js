/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { TOWN_TRANSIT_VEHICLE_SPECS } from "../scripts/art/hd/town-transit-vehicles-catalog.mjs";
import { getSheetLayout } from "../scripts/art/unitCatalog.js";

describe("GV106 1950s town transit, haulage and rural vehicles", () => {
    test("catalog defines 5 vehicles with tram at 16 facings and others at 8 facings, team: false", () => {
        expect(TOWN_TRANSIT_VEHICLE_SPECS).toHaveLength(5);
        for (const s of TOWN_TRANSIT_VEHICLE_SPECS) {
            expect(s.team).toBe(false);
            expect(s.facings).toBe(s.id === "n-svc-tram" ? 16 : 8);
        }
    });

    test.each(TOWN_TRANSIT_VEHICLE_SPECS.map((s) => s.id))(
        "%s renders cleanly with 0 team masks and 0 clipped cells at strict alpha > 2",
        async (id) => {
            const spec = TOWN_TRANSIT_VEHICLE_SPECS.find((s) => s.id === id);
            const dir = path.join(process.cwd(), "art/shared", id);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.team).toBe(false);
            expect(config.facings).toBe(spec.facings);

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
                let opaque = 0;
                let hit = false;
                for (let y = 0; y < fh; y++) {
                    for (let x = 0; x < fw; x++) {
                        const a = data[(y * fw + x) * 4 + 3];
                        if (a > 64) opaque++;
                        if (a > 2 && (x === 0 || y === 0 || x === fw - 1 || y === fh - 1)) hit = true;
                    }
                }
                expect(opaque).toBeGreaterThan(20);
                if (hit) clipped++;
            }
            expect(clipped).toBe(0);
        }
    );

    test("n-svc-tram lit animation shows warm window glow absent in parked", async () => {
        const dir = path.join(process.cwd(), "art/shared/n-svc-tram");
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const layout = getSheetLayout(raw);
        const img = await loadImage(path.join(dir, "sheet.png"));
        const c = createCanvas(img.width, img.height);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const [fw, fh] = raw.size;
        const pCol = layout.columns.findIndex((x) => x.animation === "parked" && x.frame === 0);
        const lCol = layout.columns.findIndex((x) => x.animation === "lit" && x.frame === 0);
        const row = 4; // side view clearly exposing passenger windows
        const countWarm = (col) => {
            const d = ctx.getImageData(col * fw, row * fh, fw, fh).data;
            let n = 0;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] > 200 && d[i] > 200 && d[i + 1] > 160 && d[i + 2] < 180) n++;
            }
            return n;
        };
        const warmParked = countWarm(pCol);
        const warmLit = countWarm(lCol);
        expect(warmLit).toBeGreaterThan(20);
        expect(warmLit).toBeGreaterThan(warmParked * 2 + 10);
    });
});
