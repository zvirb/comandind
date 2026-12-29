/**
 * Automated tests for CV31 1950s bazaar street: modular wall-to-wall stacking
 * houses (1x1, 1x2, 2x2, 1–4 floors, 14 fronts, 9 tops), 4 elevated over-lane
 * covers, 8 in-lane stalls/sacks/pots/cart/cats/lanterns, 2 hill steps/walls,
 * and ruined neighbour inner-wall gaps.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";
import {
    BAZAAR_FRONTS,
    BAZAAR_HILL_KINDS,
    BAZAAR_HOUSE_PRESETS,
    BAZAAR_LANE_PROP_KINDS,
    BAZAAR_OVER_LANE_KINDS,
    BAZAAR_PALETTE,
    BAZAAR_TOPS,
    bazaarSignature,
    generateBazaarHouseSpec,
    generateBazaarStreetLayout
} from "../scripts/art/hd/civilian-bazaar-recipes.mjs";

const TEAM_COLORS = new Set(["#3b82f6", "#ef4444", "#eab308", "#00ff00", "#ff0000"]);

const CV31_IDS = [
    ...BAZAAR_HOUSE_PRESETS.map((p) => p.id),
    "n-1950-bazaar-ruined-gap",
    ...BAZAAR_OVER_LANE_KINDS.map((k) => `n-1950-${k}`),
    ...BAZAAR_LANE_PROP_KINDS.map((k) => `n-1950-${k}`),
    ...BAZAAR_HILL_KINDS.map((k) => `n-1950-${k}`)
];

describe("CV31 1950s bazaar street", () => {
    test("defines >= 12 fronts, >= 8 tops, 20 distinct presets, and muted non-team palette", () => {
        expect(BAZAAR_FRONTS.length).toBeGreaterThanOrEqual(12);
        expect(BAZAAR_TOPS.length).toBeGreaterThanOrEqual(8);
        expect(BAZAAR_HOUSE_PRESETS).toHaveLength(20);

        const usedFronts = new Set(BAZAAR_HOUSE_PRESETS.map((p) => p.front));
        const usedTops = new Set(BAZAAR_HOUSE_PRESETS.map((p) => p.top));
        for (const f of BAZAAR_FRONTS) expect(usedFronts.has(f)).toBe(true);
        for (const t of BAZAAR_TOPS) expect(usedTops.has(t)).toBe(true);

        const allHex = [
            ...BAZAAR_PALETTE.walls,
            ...BAZAAR_PALETTE.lowerStone,
            ...BAZAAR_PALETTE.trim,
            ...BAZAAR_PALETTE.cloths,
            ...BAZAAR_PALETTE.dado
        ];
        for (const hex of allHex) {
            expect(TEAM_COLORS.has(hex.toLowerCase())).toBe(false);
        }
    });

    test("30-house flat and hilly bazaar layouts are deterministic, non-repeating, and step in half floors", () => {
        const a = generateBazaarHouseSpec(42, { presetIndex: 5 });
        const b = generateBazaarHouseSpec(42, { presetIndex: 5 });
        expect(a).toEqual(b);

        const flat = generateBazaarStreetLayout(30, { seed: 3101, hilly: false });
        expect(flat.count).toBe(30);
        expect(flat.backRow).toHaveLength(20);
        expect(flat.frontRow).toHaveLength(10);
        const sigs20 = new Set(flat.backRow.map(bazaarSignature));
        expect(sigs20.size).toBe(20);
        expect(flat.backRow.every((h) => h.hillStep === 0)).toBe(true);
        expect(flat.overLane.length).toBeGreaterThanOrEqual(4);
        expect(flat.laneProps.length).toBeGreaterThanOrEqual(6);

        const hilly = generateBazaarStreetLayout(30, { seed: 3101, hilly: true });
        expect(hilly.backRow[0].hillStep).toBeGreaterThan(hilly.backRow[19].hillStep);
        expect(hilly.backRow[19].hillStep).toBe(0);
    });

    test("all 35 CV31 sprites are registered with facings: 4, nightMask: true, and zero team colour", () => {
        expect(CV31_IDS).toHaveLength(35);
        for (const id of CV31_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            expect(sj.facings).toBe(4);
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
    });

    test.each(CV31_IDS)("%s renders all facings and states cleanly with 0 clipped borders", async (id) => {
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
            expect(opaque).toBeGreaterThan(40);
            if (borderHit) clipped++;
        }
        expect(clipped).toBe(0);
    });

    test("over-lane pieces leave pedestrian lane clearance open beneath the span", async () => {
        for (const kind of BAZAAR_OVER_LANE_KINDS) {
            const id = `n-1950-${kind}`;
            const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "art/buildings", id, "sprite.json"), "utf8"));
            const { config } = normalizeSpriteConfig(raw);
            const { drawFrame } = await import(`../art/buildings/${id}/draw.js`);
            const [w, h] = config.size;
            const canvas = createCanvas(w, h);
            const ctx = canvas.getContext("2d");
            drawFrame(ctx, { layer: "base", animation: "lit", facing: 0, frame: 0, width: w, height: h, facings: 4, frames: 4 });
            const data = ctx.getImageData(0, 0, w, h).data;
            const cx = Math.floor(w * 0.5);
            const footY = Math.floor(h * config.anchor[1]);
            // The pedestrian centre right at anchor foot level must be transparent (no ground slab!)
            const centerAlpha = data[(footY * w + cx) * 4 + 3];
            expect(centerAlpha).toBeLessThan(60);
        }
    });
});
