/**
 * Automated checks for CV14 1950s city transport, petrol station (with `burning`
 * state), railway station, civil airfield, gravel runway, and parked vehicles.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";

const CV14_IDS = [
    "n-1950-car-yard",
    "n-1950-petrol-station",
    "n-1950-garage",
    "n-1950-bus-station",
    "n-1950-taxi-rank",
    "n-1950-railway-station",
    "n-1950-civil-airfield",
    "n-1950-gravel-runway",
    "n-1950-parked-car",
    "n-1950-parked-bus",
    "n-1950-parked-lorry"
];

describe("CV14 1950s city transport buildings and vehicle props", () => {
    test("all CV14 ids are registered in CIVILIAN_BUILDING_IDS_1950 (petrol-station has burning)", () => {
        for (const id of CV14_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            const expected = id === "n-1950-petrol-station"
                ? ["lit", "dark", "damaged", "ruined", "burning"]
                : ["lit", "dark", "damaged", "ruined"];
            expect(Object.keys(sj.animations)).toEqual(expected);
        }
    });

    test.each(CV14_IDS)("%s renders all states cleanly with 0 clipped borders", async (id) => {
        const dir = path.join(process.cwd(), "art/buildings", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        expect(config.team).toBe(false);
        expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);
        if (id === "n-1950-petrol-station") {
            expect(Object.keys(config.animations)).toContain("burning");
            expect(config.animations.burning.frames).toBe(4);
        }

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
            expect(opaque).toBeGreaterThan(200);
            if (borderHit) clipped++;
        }

        expect(clipped).toBe(0);
    });
});
