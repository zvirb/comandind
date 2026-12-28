/**
 * Automated checks for CV24 1950s major city trade, health, grand hotel,
 * transport buildings, and modular airport ground tiles (16 sprites).
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";

const CV24_IDS = [
    "n-1950-stock-exchange",
    "n-1950-company-tower",
    "n-1950-shopping-arcade",
    "n-1950-grand-hotel",
    "n-1950-teaching-hospital",
    "n-1950-isolation-wing",
    "n-1950-police-hq",
    "n-1950-fire-hq",
    "n-1950-grand-central-station",
    "n-1950-metro-entrance",
    "n-1950-airport-terminal",
    "n-1950-car-park",
    "n-1950-road-flyover",
    "n-1950-concrete-runway",
    "n-1950-airport-taxiway",
    "n-1950-airport-apron"
];

const ONE_FACING = new Set(["n-1950-airport-apron"]);
const TWO_FACING = new Set([
    "n-1950-stock-exchange",
    "n-1950-grand-hotel",
    "n-1950-teaching-hospital",
    "n-1950-grand-central-station",
    "n-1950-airport-terminal",
    "n-1950-concrete-runway"
]);

describe("CV24 1950s major city trade, hospitals, grand hotel and transport", () => {
    test("all 16 CV24 ids are registered with expected facings and zero team colour", () => {
        for (const id of CV24_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            const exp = ONE_FACING.has(id) ? 1 : TWO_FACING.has(id) ? 2 : 4;
            expect(sj.facings).toBe(exp);
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
    });

    test.each(CV24_IDS)("%s renders all facings and states cleanly with 0 clipped borders", async (id) => {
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
