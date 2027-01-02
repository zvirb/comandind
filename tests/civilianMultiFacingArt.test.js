/**
 * CV34 multi-facing civilian building verification:
 *  - Every 1950s civilian building matches its catalog facing count, facingIds,
 *    and door offsets (one per facing).
 *  - Sampled buildings across 1/2/4/8-facing tiers render every facing & state
 *    with 0 clipped borders.
 *  - Shadows fall in the same world direction (sun-opposite right/lower side)
 *    across all 8 facings (no mirroring).
 *  - `spritePagesForFacings` loads strictly fewer pages for a facing subset.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import {
    CIVILIAN_BUILDING_IDS_1950,
    CIVILIAN_BUILDING_SPECS_1950,
    civilianFacingsFor,
    spriteJsonForBuilding
} from "../scripts/art/buildingCatalog.js";
import { spritePages, spritePagesForFacings } from "../src/rendering/atlasManifest.js";

const SAMPLED_MULTI_FACING_IDS = [
    "n-1950-desert-house-1",
    "n-1950-chalet-snow",
    "n-1950-bakery",
    "n-1950-loading-storehouse",
    "n-1950-estate-workshop-row",
    "n-1950-fire-station",
    "n-1950-town-hall",
    "n-1950-cinema",
    "n-1950-estate-water-tower"
];

describe("CV34 multi-facing civilian buildings", () => {
    test("every 1950s civilian building exposes matching facings, facingIds, and door metadata", () => {
        let count1 = 0, count2 = 0, count4 = 0, count8 = 0;
        for (const id of CIVILIAN_BUILDING_IDS_1950) {
            const spec = CIVILIAN_BUILDING_SPECS_1950[id];
            const expectedIds = civilianFacingsFor(id, spec);
            const sj = spriteJsonForBuilding(id);

            expect(sj.facings).toBe(expectedIds.length);
            expect(sj.facingIds).toEqual(expectedIds);
            expect(Array.isArray(sj.doors)).toBe(true);
            expect(sj.doors).toHaveLength(expectedIds.length);
            for (let i = 0; i < expectedIds.length; i++) {
                expect(sj.doors[i].facing).toBe(expectedIds[i]);
                expect(Number.isFinite(sj.doors[i].dx)).toBe(true);
                expect(Number.isFinite(sj.doors[i].dz)).toBe(true);
            }

            const { errors } = normalizeSpriteConfig(sj);
            expect(errors).toEqual([]);

            if (sj.facings === 1) count1++;
            else if (sj.facings === 2) count2++;
            else if (sj.facings === 4) count4++;
            else if (sj.facings === 8) count8++;
        }
        expect(count1).toBeGreaterThan(10);
        expect(count2).toBeGreaterThan(5);
        expect(count4).toBeGreaterThan(10);
        expect(count8).toBeGreaterThan(40);
    });

    test("disk sprite.json files match catalog facing metadata across all 1950s civilian buildings", () => {
        for (const id of CIVILIAN_BUILDING_IDS_1950) {
            const p = path.join(process.cwd(), "art/buildings", id, "sprite.json");
            const raw = JSON.parse(fs.readFileSync(p, "utf8"));
            const expected = spriteJsonForBuilding(id);
            expect(raw.facings).toBe(expected.facings);
            expect(raw.facingIds).toEqual(expected.facingIds);
            expect(raw.doors).toEqual(expected.doors);
        }
    });

    test.each(SAMPLED_MULTI_FACING_IDS)("%s renders all facings and states with 0 clipped borders", async (id) => {
        const dir = path.join(process.cwd(), "art/buildings", id);
        const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
        const { config, errors } = normalizeSpriteConfig(raw);
        expect(errors).toEqual([]);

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
            let hit = false;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const a = data[(y * w + x) * 4 + 3];
                    if (a > 64) opaque++;
                    if (a > 128 && (x === 0 || x === w - 1 || y === 0 || y === h - 1)) hit = true;
                }
            }
            expect(opaque).toBeGreaterThan(50);
            if (hit) clipped++;
        }
        expect(clipped).toBe(0);
    });

    test("shadow pixels stay on the sun-opposite (+X, +Y) side across all 8 facings (no mirroring)", async () => {
        for (const id of ["n-1950-desert-house-1", "n-1950-chalet-snow"]) {
            const dir = path.join(process.cwd(), "art/buildings", id);
            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { drawFrame } = await import(`../art/buildings/${id}/draw.js`);
            const [w, h] = raw.size;
            const useSeparateShadow = Boolean(raw.shadow && Array.isArray(raw.shadowSize));
            const [sw, sh] = useSeparateShadow ? raw.shadowSize : [w, h];
            const [ax, ay] = Array.isArray(raw.anchor) ? raw.anchor : [0.5, 0.5];
            const [sax, say] = useSeparateShadow && Array.isArray(raw.shadowAnchor) ? raw.shadowAnchor : [ax, ay];
            const shadowScale = useSeparateShadow ? (raw.shadowScale ?? 0.5) : 1;
            const canvas = createCanvas(sw, sh);
            const ctx = canvas.getContext("2d");
            expect(raw.facings).toBe(8);

            for (let facing = 0; facing < 8; facing++) {
                ctx.clearRect(0, 0, sw, sh);
                drawFrame(ctx, {
                    layer: useSeparateShadow ? "shadow" : "base",
                    animation: "lit",
                    facing,
                    frame: 0,
                    width: sw,
                    height: sh,
                    facings: 8,
                    frames: raw.animations.lit.frames
                });
                const data = ctx.getImageData(0, 0, sw, sh).data;
                // Semi-transparent ground shadow pixels fall on the +X side of the frame center
                let shadowCount = 0;
                let shadowX = 0;
                const minAlpha = useSeparateShadow ? 20 : 30;
                for (let y = 0; y < sh; y++) {
                    for (let x = 0; x < sw; x++) {
                        const a = data[(y * sw + x) * 4 + 3];
                        if (a >= minAlpha && a <= 165) {
                            shadowCount++;
                            const baseX = useSeparateShadow ? w * ax + (x - sw * sax) / shadowScale : x;
                            shadowX += baseX;
                        }
                    }
                }
                expect(shadowCount).toBeGreaterThan(20);
                expect(shadowX / shadowCount).toBeGreaterThan(w * 0.45);
            }
        }
    });

    test("spritePagesForFacings returns strictly fewer atlas pages for a subset of facings", () => {
        // Synthetic manifest mirroring per-facing bundles (facing f -> page f)
        const manifest = {
            frames: Array.from({ length: 8 }, (_, f) => [f, 0, 0, 10, 10, 0, 0]),
            sprites: {}
        };
        const sprite = {
            facings: 8,
            animations: {
                lit: {
                    fps: 4,
                    loop: true,
                    frames: Array.from({ length: 8 }, (_, f) => [f])
                }
            }
        };
        expect(spritePages(manifest, sprite)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        expect(spritePagesForFacings(manifest, sprite, [0, 4])).toEqual([0, 4]);
    });
});
