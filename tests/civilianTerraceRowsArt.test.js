/**
 * Automated tests for CV33 1950s terrace row houses (5 families, dry & snow,
 * flush party walls, half-floor slope stepping, bricked-up windows, repaired
 * roofs, bombed wallpaper/fireplace gaps, 6 backyard pieces, and CV12
 * `n-1950-row-house` deduplication).
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";
import {
    TERRACE_FAMILIES,
    TERRACE_FAMILY_IDS,
    TERRACE_FAMILY_PALETTES,
    generateTerraceHouseSpec,
    generateTerraceStreetSpecs
} from "../scripts/art/hd/civilian-recipes.mjs";

const TEAM_COLORS = new Set(["#3b82f6", "#ef4444", "#eab308", "#00ff00", "#ff0000"]);
const YARD_KINDS = [
    "yard-wall",
    "yard-shed",
    "yard-washing",
    "yard-coal-bunker",
    "yard-vegetables",
    "yard-bicycle"
];

function collectCv33Ids() {
    const ids = ["n-1950-row-house"];
    for (const fam of TERRACE_FAMILY_IDS) {
        for (let v = 1; v <= 8; v++) {
            if (!(fam === "brick-terrace" && v === 1)) ids.push(`n-1950-${fam}-${v}`);
            ids.push(`n-1950-${fam}-${v}-snow`);
        }
    }
    ids.push("n-1950-terrace-bombed-gap", "n-1950-terrace-bombed-gap-snow");
    for (const y of YARD_KINDS) {
        ids.push(`n-1950-${y}`, `n-1950-${y}-snow`);
    }
    return ids;
}

const CV33_IDS = collectCv33Ids();

function isEqualNeighbor(a, b) {
    return a.role === b.role
        && a.paintWallHex === b.paintWallHex
        && a.paintTrimHex === b.paintTrimHex
        && a.doorSide === b.doorSide
        && a.roof === b.roof
        && a.curtainStyle === b.curtainStyle
        && a.chimneyPotCount === b.chimneyPotCount
        && a.defect === b.defect;
}

describe("CV33 1950s terrace houses in whole rows", () => {
    test("5 terrace families have deterministic recipes, muted period paint, and zero team colours", () => {
        expect(TERRACE_FAMILY_IDS).toEqual([
            "brick-terrace",
            "plaster-terrace",
            "canal-terrace",
            "balcony-terrace",
            "alpine-terrace"
        ]);
        for (const fam of TERRACE_FAMILY_IDS) {
            const a = generateTerraceHouseSpec(fam, 777, { variantIndex: 2 });
            const b = generateTerraceHouseSpec(fam, 777, { variantIndex: 2 });
            expect(a).toEqual(b);
            expect(a.widthTiles).toBe(1);
            expect(a.depthTiles).toBe(2);
            expect(a.fixedParts).toEqual({});
            expect(TERRACE_FAMILIES[fam]).toBeDefined();

            const pal = TERRACE_FAMILY_PALETTES[fam];
            expect(pal.walls.length).toBeGreaterThanOrEqual(5);
            expect(pal.trim.length).toBeGreaterThanOrEqual(5);
            for (const c of [...pal.walls, ...pal.trim, ...pal.roofs]) {
                expect(TEAM_COLORS.has(c.toLowerCase())).toBe(false);
            }
        }
    });

    test("24-house streets (flat and sloped) have no equal neighbours, end/corner caps, ~1-in-10 defects, and half-floor steps", () => {
        for (const fam of TERRACE_FAMILY_IDS) {
            const flat = generateTerraceStreetSpecs(fam, 24, { seed: 2026, sloped: false });
            expect(flat).toHaveLength(24);
            expect(flat[0].role).toBe("end-left");
            expect(flat[23].role).toBe("corner-shop");
            expect(flat.every((s) => s.slopeStep === 0)).toBe(true);
            for (let i = 1; i < flat.length; i++) {
                expect(isEqualNeighbor(flat[i - 1], flat[i])).toBe(false);
            }
            const defects = flat.filter((s) => s.defect === "bricked-window" || s.defect === "repaired-roof");
            expect(defects.length).toBeGreaterThanOrEqual(2);
            expect(flat.some((s) => s.defect === "bricked-window")).toBe(true);
            expect(flat.some((s) => s.defect === "repaired-roof")).toBe(true);

            const sloped = generateTerraceStreetSpecs(fam, 24, { seed: 2026, sloped: true });
            expect(sloped[0].slopeStep).toBeGreaterThan(sloped[23].slopeStep);
            expect(sloped[23].slopeStep).toBe(0);
        }
    });

    test("n-1950-row-house routes through CV33 civilian-terrace.mjs instead of being drawn twice", () => {
        const wrapper = fs.readFileSync(path.join(process.cwd(), "scripts/art/hd/buildings/n-1950-row-house.mjs"), "utf8");
        expect(wrapper).toContain("/hd/civilian-terrace.mjs");
        expect(wrapper).toContain("buildTerraceHouse");

        const mainStreet = fs.readFileSync(path.join(process.cwd(), "scripts/art/hd/civilian-main-street.mjs"), "utf8");
        expect(mainStreet).toContain("/hd/civilian-terrace.mjs");
        expect(mainStreet).not.toContain("function buildRowHouse(");
    });

    test("all 94 CV33 sprites (including n-1950-row-house) are registered with zero team colour", () => {
        expect(CV33_IDS).toHaveLength(94);
        for (const id of CV33_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            expect(sj.facings).toBe(id === "n-1950-row-house" ? 8 : 4);
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
    });

    test.each(CV33_IDS)("%s renders all facings and states cleanly with 0 clipped borders", async (id) => {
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
            expect(opaque).toBeGreaterThan(80);
            if (borderHit) clipped++;
        }
        expect(clipped).toBe(0);
    });

    test("bombed terrace gap and middle ruined state show standing party walls flanking lower central rubble", async () => {
        const targets = ["n-1950-terrace-bombed-gap", "n-1950-brick-terrace-2"];
        for (const id of targets) {
            const dir = path.join(process.cwd(), "art/buildings", id);
            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config } = normalizeSpriteConfig(raw);
            const { drawFrame } = await import(`../art/buildings/${id}/draw.js`);
            const [w, h] = config.size;
            const canvas = createCanvas(w, h);
            const ctx = canvas.getContext("2d");
            drawFrame(ctx, {
                layer: "base",
                animation: id === "n-1950-terrace-bombed-gap" ? "lit" : "ruined",
                facing: 0,
                frame: 0,
                width: w,
                height: h,
                facings: config.facings,
                frames: 1
            });
            const data = ctx.getImageData(0, 0, w, h).data;
            const topOpaqueY = (x0, x1) => {
                let minY = h;
                for (let x = x0; x < x1; x++) {
                    for (let y = 0; y < h; y++) {
                        if (data[(y * w + x) * 4 + 3] > 180) {
                            if (y < minY) minY = y;
                            break;
                        }
                    }
                }
                return minY;
            };
            const cx = Math.floor(w * 0.5);
            const leftWallTop = topOpaqueY(cx - 24, cx - 16);
            const rightWallTop = topOpaqueY(cx + 16, cx + 24);
            const midRubbleTop = topOpaqueY(cx - 4, cx + 4);
            // Smaller Y means taller on screen — both neighbour party walls stand above central rubble
            expect(leftWallTop).toBeLessThan(midRubbleTop);
            expect(rightWallTop).toBeLessThan(midRubbleTop);
        }
    });
});
