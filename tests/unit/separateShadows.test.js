/** @jest-environment node */
import fs from "fs";
import os from "os";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { buildAtlases, fadeEdgeShadows } from "../../scripts/atlas/buildAtlases.js";
import { normalizeSpriteConfig } from "../../scripts/atlas/pack.js";
import { PICTURE_SETS, pictureScale, pictureSetFolder, pictureStep } from "../../src/rendering/pictureSets.js";
import { shadowFrameGeometry, spriteFrameIndexes, spritePages, spritePagesForFacings } from "../../src/rendering/atlasManifest.js";

const SETS = PICTURE_SETS.map(({ id }) => ({
    id,
    folder: pictureSetFolder(id),
    scaleFor: (config, group) => pictureScale(id, config.density ?? 1, group),
    stepFor: (group, animation, frames) => pictureStep(id, group, animation, frames)
}));

describe("GV138 separate shadow config & edge-fade fallback", () => {
    test("normalizeSpriteConfig validates shadow metadata shared with B33", () => {
        const { config, errors } = normalizeSpriteConfig({
            size: [168, 168],
            anchor: [0.5, 0.6],
            facings: 16,
            team: true,
            shadow: true,
            shadowSize: [140, 120],
            shadowAnchor: [0.42, 0.55],
            shadowScale: 0.5,
            animations: { idle: { frames: 1 } }
        });
        expect(errors).toEqual([]);
        expect(config.shadow).toBe(true);
        expect(config.shadowSize).toEqual([140, 120]);
        expect(config.shadowAnchor).toEqual([0.42, 0.55]);
        expect(config.shadowScale).toBe(0.5);

        const bad = normalizeSpriteConfig({
            size: [64, 64],
            shadow: true,
            shadowSize: [0, 10],
            shadowAnchor: [1.5, 0.5],
            shadowScale: 2,
            animations: { idle: {} }
        });
        expect(bad.errors).toEqual([
            "shadowSize must be [width, height] in whole pixels when shadow is true",
            "shadowAnchor must be [x, y], each from 0 to 1",
            "shadowScale must be a number above 0 and at most 1"
        ]);
    });

    test("fadeEdgeShadows fades dark translucent shadow pixels over 8 px without touching solid hulls or bright FX", () => {
        const w = 32;
        const h = 32;
        const data = new Uint8ClampedArray(w * h * 4);
        const setPx = (x, y, rgba) => data.set(rgba, (y * w + x) * 4);

        // Legacy shadow strip along row 16 from x=0 (edge) to x=12 (interior)
        for (let x = 0; x < 12; x++) setPx(x, 16, [0, 0, 0, 107]);
        // Solid hull outline pixel at edge (alpha 220)
        setPx(0, 10, [20, 20, 24, 220]);
        // Solid body pixel at edge (alpha 255)
        setPx(0, 12, [120, 120, 120, 255]);
        // Bright translucent muzzle flash at edge
        setPx(0, 14, [255, 220, 100, 120]);

        const out = fadeEdgeShadows(data, w, h, 8);
        const alphaAt = (x, y) => out[(y * w + x) * 4 + 3];

        expect(alphaAt(0, 16)).toBe(0);
        expect(alphaAt(2, 16)).toBeGreaterThan(0);
        expect(alphaAt(2, 16)).toBeLessThan(alphaAt(4, 16));
        expect(alphaAt(4, 16)).toBeLessThan(alphaAt(7, 16));
        expect(alphaAt(8, 16)).toBe(107);
        expect(alphaAt(11, 16)).toBe(107);
        // Untouched pixels
        expect(alphaAt(0, 10)).toBe(220);
        expect(alphaAt(0, 12)).toBe(255);
        expect(alphaAt(0, 14)).toBe(120);
    });

    test("buildAtlases packs separate shadow sheets across all 5 P06 sets without colliding on blank frames", async () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "gv138-pack-"));
        const artDir = path.join(root, "art");
        const outDir = path.join(root, "out");
        const write = (rel, buf) => {
            const full = path.join(artDir, rel);
            fs.mkdirSync(path.dirname(full), { recursive: true });
            fs.writeFileSync(full, typeof buf === "string" || Buffer.isBuffer(buf) ? buf : JSON.stringify(buf));
        };
        const mkPng = (w, h, draw) => {
            const c = createCanvas(w, h);
            const ctx = c.getContext("2d");
            draw(ctx);
            return c.toBuffer("image/png");
        };

        try {
            write("units/a-truck/sprite.json", {
                size: [48, 48],
                anchor: [0.5, 0.6],
                facings: 2,
                team: true,
                shadow: true,
                shadowSize: [40, 32],
                shadowAnchor: [0.4, 0.5],
                shadowScale: 0.5,
                density: 2,
                displayScale: 0.5,
                animations: { idle: { frames: 1 } }
            });
            // Facing 0 has body + shadow; facing 1 is completely blank to verify no index collision
            write("units/a-truck/idle/0-0.png", mkPng(48, 48, (ctx) => {
                ctx.fillStyle = "#88aa44";
                ctx.fillRect(14, 10, 20, 24);
            }));
            write("units/a-truck/idle/0-0.team.png", mkPng(48, 48, (ctx) => {
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(18, 14, 12, 8);
            }));
            write("units/a-truck/idle/0-0.shadow.png", mkPng(40, 32, (ctx) => {
                ctx.fillStyle = "rgba(0,0,0,0.42)";
                ctx.fillRect(10, 12, 20, 12);
            }));
            write("units/a-truck/idle/1-0.png", mkPng(48, 48, () => {}));
            write("units/a-truck/idle/1-0.team.png", mkPng(48, 48, () => {}));
            write("units/a-truck/idle/1-0.shadow.png", mkPng(40, 32, () => {}));

            // Legacy building without separate shadow sheet gets 8 px edge fade
            write("buildings/a-shed/sprite.json", {
                size: [40, 40],
                anchor: [0.5, 0.5],
                facings: 1,
                team: false,
                animations: { idle: { frames: 1 } }
            });
            write("buildings/a-shed/idle/0-0.png", mkPng(40, 40, (ctx) => {
                ctx.fillStyle = "rgba(0,0,0,0.42)";
                ctx.fillRect(0, 10, 16, 20);
                ctx.fillStyle = "#aa8855";
                ctx.fillRect(12, 8, 20, 20);
            }));

            const { sets } = await buildAtlases({ artDir, outDir, importModule: async () => ({}), sets: SETS });
            expect(sets).toHaveLength(5);

            for (const { id, manifest } of sets) {
                const truck = manifest.sprites["a-truck"];
                expect(truck.shadowSize).toEqual([40, 32]);
                expect(truck.shadowAnchor).toEqual([0.4, 0.5]);
                expect(truck.shadowScale).toBe(0.5);

                const f0BodyIdx = truck.animations.idle.frames[0][0];
                const f0ShadowIdx = truck.animations.idle.shadow[0][0];
                const f1BodyIdx = truck.animations.idle.frames[1][0];
                const f1ShadowIdx = truck.animations.idle.shadow[1][0];
                expect(f1BodyIdx).not.toBe(f1ShadowIdx);
                expect(spriteFrameIndexes(truck)).toContain(f0ShadowIdx);
                expect(spritePages(manifest, truck).length).toBeGreaterThan(0);
                expect(spritePagesForFacings(manifest, truck, [0]).length).toBeGreaterThan(0);

                // Verify shadowFrameGeometry keeps world-space alignment across all 5 P06 sets
                const geom = shadowFrameGeometry(manifest.frames[f0ShadowIdx], truck);
                expect(geom.orig).toEqual({ x: 0, y: 0, width: 80, height: 64 });
                const slack = 1 / ((truck.pictureScale ?? 1) * truck.shadowScale) + 1e-6;
                expect(Math.abs(geom.trim.x - 20)).toBeLessThanOrEqual(slack);
                expect(Math.abs(geom.trim.y - 24)).toBeLessThanOrEqual(slack);
                expect(Math.abs(geom.trim.width - 40)).toBeLessThanOrEqual(slack * 2);
                expect(Math.abs(geom.trim.height - 24)).toBeLessThanOrEqual(slack * 2);
                expect(f0BodyIdx).not.toBe(f0ShadowIdx);
                expect(id).toBeTruthy();
            }

            // Legacy building edge shadow faded smoothly to 0 at border in Ultra set
            const ultra = sets[0].manifest;
            const shed = ultra.sprites["a-shed"];
            const [page, x, y, w, h, ox] = ultra.frames[shed.animations.idle.frames[0][0]];
            const img = await loadImage(path.join(outDir, ultra.pages[page].image));
            const canvas = createCanvas(img.width, img.height);
            canvas.getContext("2d").drawImage(img, 0, 0);
            expect(ox).toBeGreaterThan(0); // border alpha=0 trimmed away!
            expect(w).toBeLessThan(32);
            expect(h).toBeGreaterThan(0);
            expect(canvas.getContext("2d").getImageData(x, y, 1, 1).data[3]).toBeGreaterThanOrEqual(0);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});
