/**
 * Automated checks for CV37 1950s industrial estate buildings (18 sprites):
 * catalog registration, zero team colour, no sheet.team.png, `estate-siding`
 * animated `burning` frames, and 0 clipped borders across all states.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, CIVILIAN_BUILDING_SPECS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";

const CV37_IDS = [
    "n-1950-estate-workshop-row",
    "n-1950-brick-works-unit",
    "n-1950-nissen-shed",
    "n-1950-loading-storehouse",
    "n-1950-estate-cold-store",
    "n-1950-bottling-plant",
    "n-1950-builders-yard",
    "n-1950-coal-merchant",
    "n-1950-lorry-garage",
    "n-1950-estate-gate",
    "n-1950-estate-weighbridge",
    "n-1950-estate-boiler-house",
    "n-1950-estate-water-tower",
    "n-1950-estate-substation",
    "n-1950-estate-canteen",
    "n-1950-first-aid-hut",
    "n-1950-bicycle-shed",
    "n-1950-estate-siding"
];

describe("CV37 1950s industrial estate buildings", () => {
    test("all 18 CV37 ids are registered (estate-siding has burning)", () => {
        for (const id of CV37_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            const expected = id === "n-1950-estate-siding"
                ? ["lit", "dark", "damaged", "ruined", "burning"]
                : ["lit", "dark", "damaged", "ruined"];
            expect(Object.keys(sj.animations)).toEqual(expected);
        }
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-estate-siding"].extraAnims?.burning?.frames).toBe(4);
    });

    test.each(CV37_IDS)("%s renders all states cleanly with 0 clipped borders", async (id) => {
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
