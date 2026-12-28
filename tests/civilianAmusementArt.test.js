/**
 * CV36 — 1950s amusement park single rides & stalls (26 sprites).
 * Rides declare 2 facings, stalls declare 4 straight facings (CV34),
 * zero team colour, no sheet.team.png, 0 clipped borders.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";

const CV36_RIDES = [
    "n-1950-big-wheel", "n-1950-carousel", "n-1950-coaster-piece",
    "n-1950-dodgems", "n-1950-swing-boats", "n-1950-chair-swing",
    "n-1950-ghost-train", "n-1950-slide-tower", "n-1950-roundabout",
    "n-1950-boat-flume"
];

const CV36_STALLS = [
    "n-1950-fair-gate", "n-1950-ticket-office", "n-1950-shooting-gallery",
    "n-1950-hoopla-stall", "n-1950-tin-throwing", "n-1950-hall-of-mirrors",
    "n-1950-toffee-stall", "n-1950-sausage-stall", "n-1950-beer-tent",
    "n-1950-dance-floor", "n-1950-fortune-teller", "n-1950-photo-booth",
    "n-1950-fair-toilets", "n-1950-generator-lorry", "n-1950-fair-fence-lamps",
    "n-1950-fair-caravan"
];

const CV36_ALL = [...CV36_RIDES, ...CV36_STALLS];

describe("CV36 1950s amusement park rides and stalls", () => {
    test("all 26 CV36 ids are registered with 2 facings on rides and 4 on stalls, zero team colour", () => {
        for (const id of CV36_RIDES) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.facings).toBe(2);
            expect(sj.team).toBe(false);
        }
        for (const id of CV36_STALLS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.facings).toBe(4);
            expect(sj.team).toBe(false);
        }
    });

    test.each(CV36_ALL)("%s renders all facings and states cleanly with 0 clipped borders", async (id) => {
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
                layer: "base", animation, facing, frame,
                width: w, height: h, facings: config.facings,
                frames: config.animations[animation].frames
            });
            const data = ctx.getImageData(0, 0, w, h).data;
            let opaque = 0, hit = false;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const a = data[(y * w + x) * 4 + 3];
                    if (a > 64) opaque++;
                    if (a > 128 && (x === 0 || x === w - 1 || y === 0 || y === h - 1)) hit = true;
                }
            }
            expect(opaque).toBeGreaterThan(30);
            if (hit) clipped++;
        }
        expect(clipped).toBe(0);
    });
});
