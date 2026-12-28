/**
 * Automated checks for CV23 1950s major city buildings (16 sprites):
 * catalog registration, expected facings (2/4/8 via CV34 rules), zero team
 * colour, no sheet.team.png, equal 3x3 scale for cathedral & grand mosque,
 * and 0 clipped borders across all facings and states.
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

const CV23_IDS = [
    "n-1950-courtyard-block",
    "n-1950-tenement",
    "n-1950-apartment-tower",
    "n-1950-grand-residence",
    "n-1950-student-hostel",
    "n-1950-parliament",
    "n-1950-ministry",
    "n-1950-embassy",
    "n-1950-national-archive",
    "n-1950-statue-square",
    "n-1950-uni-lecture-hall",
    "n-1950-uni-laboratory",
    "n-1950-uni-library",
    "n-1950-uni-dormitory",
    "n-1950-cathedral",
    "n-1950-grand-mosque"
];

const TWO_FACING_IDS = new Set([
    "n-1950-parliament",
    "n-1950-statue-square",
    "n-1950-cathedral",
    "n-1950-grand-mosque"
]);
const EIGHT_FACING_IDS = new Set(["n-1950-tenement", "n-1950-student-hostel"]);

describe("CV23 1950s major city buildings", () => {
    test("all 16 CV23 ids are registered with expected facings and zero team colour", () => {
        for (const id of CV23_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            const expectedFacings = TWO_FACING_IDS.has(id) ? 2 : EIGHT_FACING_IDS.has(id) ? 8 : 4;
            expect(sj.facings).toBe(expectedFacings);
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
        // Cathedral & grand mosque share equal footprint and headroom
        const cat = CIVILIAN_BUILDING_SPECS_1950["n-1950-cathedral"];
        const mos = CIVILIAN_BUILDING_SPECS_1950["n-1950-grand-mosque"];
        expect(cat.width).toBe(mos.width);
        expect(cat.height).toBe(mos.height);
        expect(cat.headroomTiles).toBe(mos.headroomTiles);
    });

    test.each(CV23_IDS)("%s renders all facings and states cleanly with 0 clipped borders", async (id) => {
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
