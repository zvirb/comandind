/**
 * Automated checks for CV07 1950s civilian buildings: refugee camp (3 family
 * tents, camp kitchen, school tent, water tank) and a street in Cairo
 * (newspaper office, city cafe, city block, tram stop).
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";

const CV07_IDS = [
    "n-1950-family-tent-1",
    "n-1950-family-tent-2",
    "n-1950-family-tent-3",
    "n-1950-camp-kitchen",
    "n-1950-school-tent",
    "n-1950-camp-water-tank",
    "n-1950-newspaper-office",
    "n-1950-city-cafe",
    "n-1950-city-block",
    "n-1950-tram-stop"
];

describe("CV07 1950s refugee camp and Cairo street buildings", () => {
    test("all CV07 ids are registered in CIVILIAN_BUILDING_IDS_1950", () => {
        for (const id of CV07_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
    });

    test.each(CV07_IDS)("%s renders all 4 states cleanly with 0 clipped borders", async (id) => {
        const dir = path.join(process.cwd(), "art/buildings", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        expect(config.team).toBe(false);
        expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);

        const { drawFrame } = await import(`../art/buildings/${id}/draw.js`);
        const [w, h] = config.size;
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");
        let clipped = 0;

        for (const { animation, facing, frame } of expectedFrames(config)) {
            ctx.clearRect(0, 0, w, h);
            drawFrame(ctx, {
                layer: "base",
                animation,
                facing,
                frame,
                width: w,
                height: h,
                facings: config.facings,
                frames: config.animations[animation].frames
            });
            const data = ctx.getImageData(0, 0, w, h).data;
            let opaque = 0;
            let borderHit = false;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const a = data[(y * w + x) * 4 + 3];
                    if (a > 64) opaque++;
                    if (a > 128 && (x === 0 || x === w - 1 || y === 0 || y === h - 1)) {
                        borderHit = true;
                    }
                }
            }
            expect(opaque).toBeGreaterThan(80);
            if (borderHit) clipped++;
        }
        expect(clipped).toBe(0);
    });
});
