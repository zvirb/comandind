/**
 * Automated checks for CV21 1950s village trades, faith, water, and edge
 * pieces (21 sprites). Only `checkpoint-booth` sets `team: true` for its
 * owner-colour flag; all other 20 are `team: false`.
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";

const CV21_IDS = [
    "n-1950-smithy",
    "n-1950-village-grocer",
    "n-1950-village-butcher",
    "n-1950-tea-house",
    "n-1950-fuel-kiosk",
    "n-1950-cold-store",
    "n-1950-village-barn",
    "n-1950-windmill",
    "n-1950-pump-house",
    "n-1950-wooden-jetty",
    "n-1950-duplex",
    "n-1950-one-room-school",
    "n-1950-tiny-post-office",
    "n-1950-roadside-shrine",
    "n-1950-chapel",
    "n-1950-cistern",
    "n-1950-cemetery-wall",
    "n-1950-utility-poles",
    "n-1950-stone-bridge",
    "n-1950-culvert",
    "n-1950-checkpoint-booth"
];

describe("CV21 1950s village extras", () => {
    test("all CV21 ids are registered in CIVILIAN_BUILDING_IDS_1950 (only checkpoint-booth has team: true)", () => {
        for (const id of CV21_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.nightMask).toBe(true);
            expect(sj.team).toBe(id === "n-1950-checkpoint-booth");
            expect(Object.keys(sj.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
    });

    test.each(CV21_IDS)("%s renders all 4 states cleanly with 0 clipped borders", async (id) => {
        const dir = path.join(process.cwd(), "art/buildings", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        const isCheckpoint = id === "n-1950-checkpoint-booth";
        expect(config.team).toBe(isCheckpoint);
        const teamSheetPath = path.join(dir, "sheet.team.png");
        expect(fs.existsSync(teamSheetPath)).toBe(isCheckpoint);

        if (isCheckpoint) {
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
            expect(opaque).toBeGreaterThan(50);
            if (borderHit) clipped++;
        }
        expect(clipped).toBe(0);
    });
});
