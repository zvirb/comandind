/**
 * Automated checks for CV25 1950s major city heavy industry, power, gas
 * refinery and culture buildings (13 sprites).
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    CIVILIAN_BUILDING_IDS_1950,
    CIVILIAN_BUILDING_SPECS_1950,
    spriteJsonForBuilding
} from "../scripts/art/buildingCatalog.js";

const CV25_IDS = [
    "n-1950-city-power-plant",
    "n-1950-city-power-plant-cold",
    "n-1950-steelworks",
    "n-1950-oil-refinery",
    "n-1950-chemical-works",
    "n-1950-freight-warehouse",
    "n-1950-cold-storage-hall",
    "n-1950-pumping-station",
    "n-1950-gas-refinery",
    "n-1950-opera-house",
    "n-1950-stadium",
    "n-1950-botanical-garden",
    "n-1950-grand-bazaar"
];

const ONE_FACING = new Set(["n-1950-botanical-garden"]);
const FOUR_FACING = new Set([
    "n-1950-freight-warehouse",
    "n-1950-cold-storage-hall",
    "n-1950-pumping-station"
]);
const BURNING = new Set([
    "n-1950-oil-refinery",
    "n-1950-chemical-works",
    "n-1950-gas-refinery"
]);

describe("CV25 1950s major city heavy industry, power and culture", () => {
    test("all 13 CV25 ids are registered with expected facings, zero team colour, and burning states", () => {
        for (const id of CV25_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            const exp = ONE_FACING.has(id) ? 1 : FOUR_FACING.has(id) ? 4 : 2;
            expect(sj.facings).toBe(exp);
            const anims = BURNING.has(id)
                ? ["lit", "dark", "damaged", "ruined", "burning"]
                : ["lit", "dark", "damaged", "ruined"];
            expect(Object.keys(sj.animations)).toEqual(anims);
        }
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-gas-refinery"].width).toBe(5);
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-gas-refinery"].height).toBe(4);
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-stadium"].width).toBe(6);
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-stadium"].height).toBe(4);
    });

    test.each(CV25_IDS)("%s renders all facings and states cleanly with 0 clipped borders", async (id) => {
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
            expect(opaque).toBeGreaterThan(50);
            if (borderHit) clipped++;
        }
        expect(clipped).toBe(0);
    });
});
