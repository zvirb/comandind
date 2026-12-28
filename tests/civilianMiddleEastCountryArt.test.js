/**
 * Automated checks for CV29 1950s Middle Eastern countryside buildings (17 sprites):
 * catalog registration, region/U39 metadata, zero team colour, no sheet.team.png,
 * and 0 clipped border pixels across all 4 states.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    CIVILIAN_BUILDING_IDS_1950,
    MIDDLE_EAST_COUNTRY_META_1950,
    spriteJsonForBuilding
} from "../scripts/art/buildingCatalog.js";

const CV29_IDS = Object.keys(MIDDLE_EAST_COUNTRY_META_1950);

describe("CV29 1950s Middle Eastern countryside buildings", () => {
    test("all 17 CV29 ids are registered with valid region and U39 roofGarrison metadata", () => {
        expect(CV29_IDS.length).toBe(17);
        for (const id of CV29_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
            const meta = MIDDLE_EAST_COUNTRY_META_1950[id];
            expect(["egypt", "levant", "gulf", "desert"]).toContain(meta.region);
            expect(typeof meta.roofGarrison).toBe("boolean");
        }
        // Domes, tents & palm huts must never allow U39 roof garrisoning
        expect(MIDDLE_EAST_COUNTRY_META_1950["n-1950-domed-tomb"].roofGarrison).toBe(false);
        expect(MIDDLE_EAST_COUNTRY_META_1950["n-1950-village-oven"].roofGarrison).toBe(false);
        expect(MIDDLE_EAST_COUNTRY_META_1950["n-1950-palm-hut"].roofGarrison).toBe(false);
        expect(MIDDLE_EAST_COUNTRY_META_1950["n-1950-goat-tent-open"].roofGarrison).toBe(false);
        expect(MIDDLE_EAST_COUNTRY_META_1950["n-1950-goat-tent-closed"].roofGarrison).toBe(false);
    });

    test.each(CV29_IDS)("%s renders all 4 states cleanly with 0 clipped borders", async (id) => {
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
