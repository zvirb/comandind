/**
 * Automated checks for CV15 1950s city leisure buildings: zoo (with `empty`
 * state), cinema, theatre, hotel, sports ground, swimming pool, park, and
 * camp site (amusement park is split to CV36).
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { CIVILIAN_BUILDING_IDS_1950, CIVILIAN_BUILDING_SPECS_1950, spriteJsonForBuilding } from "../scripts/art/buildingCatalog.js";

const CV15_IDS = [
    "n-1950-zoo",
    "n-1950-cinema",
    "n-1950-theatre",
    "n-1950-hotel",
    "n-1950-sports-ground",
    "n-1950-swimming-pool",
    "n-1950-park",
    "n-1950-camp-site"
];

describe("CV15 1950s city leisure buildings", () => {
    test("all CV15 ids are registered in CIVILIAN_BUILDING_IDS_1950 (zoo has empty, amusement-park excluded)", () => {
        for (const id of CV15_IDS) {
            expect(CIVILIAN_BUILDING_IDS_1950).toContain(id);
            const sj = spriteJsonForBuilding(id);
            expect(sj.team).toBe(false);
            expect(sj.nightMask).toBe(true);
            const expected = id === "n-1950-zoo"
                ? ["lit", "dark", "damaged", "ruined", "empty"]
                : ["lit", "dark", "damaged", "ruined"];
            expect(Object.keys(sj.animations)).toEqual(expected);
        }
        expect(CIVILIAN_BUILDING_SPECS_1950["n-1950-zoo"].extraAnims?.empty?.frames).toBe(1);
        expect(CIVILIAN_BUILDING_IDS_1950).not.toContain("n-1950-amusement-park");
    });

    test.each(CV15_IDS)("%s renders all states cleanly with 0 clipped borders", async (id) => {
        const dir = path.join(process.cwd(), "art/buildings", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);
        expect(config.team).toBe(false);
        expect(fs.existsSync(path.join(dir, "sheet.team.png"))).toBe(false);
        if (id === "n-1950-zoo") {
            expect(Object.keys(config.animations)).toContain("empty");
            expect(config.animations.empty.frames).toBe(1);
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
            expect(opaque).toBeGreaterThan(80);
            if (borderHit) clipped++;
        }
        expect(clipped).toBe(0);

        if (id === "n-1950-zoo") {
            const frames = expectedFrames(config);
            const litIdx = frames.findIndex((f) => f.animation === "lit" && f.frame === 0);
            const emptyIdx = frames.findIndex((f) => f.animation === "empty" && f.frame === 0);
            expect(litIdx).toBeGreaterThanOrEqual(0);
            expect(emptyIdx).toBeGreaterThanOrEqual(0);
            const sheetImg = await loadImage(path.join(dir, "sheet.png"));
            const sc = createCanvas(sheetImg.width, sheetImg.height);
            const sctx = sc.getContext("2d");
            sctx.drawImage(sheetImg, 0, 0);
            const litData = sctx.getImageData(litIdx * w, 0, w, h).data;
            const emptyData = sctx.getImageData(emptyIdx * w, 0, w, h).data;
            let diffPixels = 0;
            for (let i = 0; i < litData.length; i += 4) {
                if (
                    Math.abs(litData[i] - emptyData[i]) +
                    Math.abs(litData[i + 1] - emptyData[i + 1]) +
                    Math.abs(litData[i + 2] - emptyData[i + 2]) +
                    Math.abs(litData[i + 3] - emptyData[i + 3]) > 16
                ) diffPixels++;
            }
            expect(diffPixels).toBeGreaterThan(200);
        }
    });
});
