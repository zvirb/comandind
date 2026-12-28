/**
 * Automated checks for CV22 1950s big town buildings (24 sprites):
 * catalog registration, expected facings (1/4/8 via CV34 rules), zero team
 * colour, no sheet.team.png, burning animations on gasworks & town-fuel-depot,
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

const CV22_IDS = [
    "n-1950-workers-dormitory",
    "n-1950-villa",
    "n-1950-roadside-inn",
    "n-1950-small-clinic",
    "n-1950-bath-house",
    "n-1950-covered-market-hall",
    "n-1950-bandstand",
    "n-1950-hardware-shop",
    "n-1950-bookshop",
    "n-1950-night-chemist",
    "n-1950-goods-platform",
    "n-1950-signal-box-siding",
    "n-1950-lorry-warehouse",
    "n-1950-town-weighbridge",
    "n-1950-concrete-road-bridge",
    "n-1950-gasworks",
    "n-1950-cannery",
    "n-1950-textile-mill",
    "n-1950-timber-yard",
    "n-1950-small-water-works",
    "n-1950-town-substation",
    "n-1950-town-fuel-depot",
    "n-1950-radio-mast",
    "n-1950-water-reservoir"
];

const ONE_FACING_IDS = new Set(["n-1950-bandstand", "n-1950-radio-mast", "n-1950-water-reservoir"]);
const FOUR_FACING_IDS = new Set([
    "n-1950-workers-dormitory",
    "n-1950-roadside-inn",
    "n-1950-covered-market-hall",
    "n-1950-goods-platform",
    "n-1950-signal-box-siding",
    "n-1950-lorry-warehouse",
    "n-1950-town-weighbridge",
    "n-1950-concrete-road-bridge",
    "n-1950-gasworks",
    "n-1950-cannery",
    "n-1950-textile-mill",
    "n-1950-timber-yard",
    "n-1950-town-fuel-depot"
]);
const BURNING_IDS = new Set(["n-1950-gasworks", "n-1950-town-fuel-depot"]);

describe("CV22 1950s big town buildings", () => {
    test("all 24 CV22 ids are registered with expected facings, zero team colour, and burning states", () => {
        for (const id of CV22_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            const expectedFacings = ONE_FACING_IDS.has(id) ? 1 : FOUR_FACING_IDS.has(id) ? 4 : 8;
            expect(sj.facings).toBe(expectedFacings);
            const expectedAnims = BURNING_IDS.has(id)
                ? ["lit", "dark", "damaged", "ruined", "burning"]
                : ["lit", "dark", "damaged", "ruined"];
            expect(Object.keys(sj.animations)).toEqual(expectedAnims);
        }
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-gasworks"].extraAnims?.burning?.frames).toBe(4);
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-town-fuel-depot"].extraAnims?.burning?.frames).toBe(4);
    });

    test.each(CV22_IDS)("%s renders all facings and states cleanly with 0 clipped borders", async (id) => {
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
