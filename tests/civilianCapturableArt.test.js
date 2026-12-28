/**
 * Automated checks for CV08 1950s capturable neutral buildings (M13):
 * town-hospital, university-lab, oil-derrick, grain-silo, and trade-depot.
 * These are the ONLY civilian buildings with `team: true` (for the owner-colour
 * capture flag only).
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    CAPTURABLE_CIVILIAN_SPRITES_1950,
    CIVILIAN_BUILDING_IDS_1950,
    spriteJsonForBuilding
} from "../scripts/art/buildingCatalog.js";

const CV08_IDS = [
    "n-1950-town-hospital",
    "n-1950-university-lab",
    "n-1950-oil-derrick",
    "n-1950-grain-silo",
    "n-1950-trade-depot"
];

const TEAM_FLAG_CIVILIAN_IDS = new Set([
    ...CV08_IDS,
    "n-1950-checkpoint-booth" // CV21: checkpoint booth may carry a side's flag
]);

describe("CV08 1950s capturable civilian buildings", () => {
    test("CAPTURABLE_CIVILIAN_SPRITES_1950 maps M13 roles to CV08 ids and only allow-listed flag buildings have team: true", () => {
        expect(Object.values(CAPTURABLE_CIVILIAN_SPRITES_1950).sort()).toEqual([...CV08_IDS].sort());
        for (const id of CIVILIAN_BUILDING_IDS_1950) {
            const sj = spriteJsonForBuilding(id);
            expect(sj.nightMask).toBe(true);
            expect(sj.team).toBe(TEAM_FLAG_CIVILIAN_IDS.has(id));
        }
    });

    test.each(CV08_IDS)("%s renders all 4 states cleanly with 0 clipped borders and a valid team flag mask", async (id) => {
        const dir = path.join(process.cwd(), "art/buildings", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        expect(config.team).toBe(true);
        const teamSheetPath = path.join(dir, "sheet.team.png");
        expect(fs.existsSync(teamSheetPath)).toBe(true);

        // Verify team mask has non-zero pixels strictly for the capture flag (small fraction of sprite)
        const teamImg = await loadImage(teamSheetPath);
        const tc = createCanvas(teamImg.width, teamImg.height);
        const tctx = tc.getContext("2d");
        tctx.drawImage(teamImg, 0, 0);
        const tdata = tctx.getImageData(0, 0, teamImg.width, teamImg.height).data;
        let teamPixels = 0;
        for (let i = 3; i < tdata.length; i += 4) {
            if (tdata[i] > 128) teamPixels++;
        }
        expect(teamPixels).toBeGreaterThan(20);
        expect(teamPixels).toBeLessThan(teamImg.width * teamImg.height * 0.08);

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
});
