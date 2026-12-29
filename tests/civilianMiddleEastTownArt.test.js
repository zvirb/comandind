/**
 * Automated checks for CV30 1950s Middle Eastern old town and new streets
 * (22 sprites).
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";

const CV30_IDS = [
    "n-1950-mashrabiya-house-narrow",
    "n-1950-mashrabiya-house-wide",
    "n-1950-souq-lane-straight",
    "n-1950-souq-lane-corner",
    "n-1950-souq-lane-crossing",
    "n-1950-souq-lane-gate",
    "n-1950-hammam",
    "n-1950-madrasa",
    "n-1950-sabil",
    "n-1950-old-town-gate",
    "n-1950-coppersmith",
    "n-1950-dyers-workshop",
    "n-1950-wind-tower-house",
    "n-1950-southern-tower-house",
    "n-1950-levant-flats",
    "n-1950-arcaded-shops",
    "n-1950-desert-cinema",
    "n-1950-colonial-station",
    "n-1950-palm-villa",
    "n-1950-neighbourhood-mosque",
    "n-1950-eastern-church",
    "n-1950-small-synagogue"
];

const ONE_FACING = new Set(["n-1950-souq-lane-crossing"]);
const TWO_FACING = new Set([
    "n-1950-desert-cinema",
    "n-1950-neighbourhood-mosque",
    "n-1950-eastern-church",
    "n-1950-small-synagogue"
]);
const EIGHT_FACING = new Set([
    "n-1950-mashrabiya-house-narrow",
    "n-1950-sabil",
    "n-1950-coppersmith"
]);

describe("CV30 1950s Middle Eastern old town and new streets", () => {
    test("all 22 CV30 ids are registered with expected facings and zero team colour", () => {
        for (const id of CV30_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            const exp = ONE_FACING.has(id) ? 1 : TWO_FACING.has(id) ? 2 : EIGHT_FACING.has(id) ? 8 : 4;
            expect(sj.facings).toBe(exp);
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
    });

    test.each(CV30_IDS)("%s renders all facings and states cleanly with 0 clipped borders", async (id) => {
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
