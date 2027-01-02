/** @jest-environment node */
import fs from "fs";
import os from "os";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { downscaleRGBA, scaledLength } from "../../scripts/atlas/downscale.js";
import { buildAtlases, FULL_SIZE_SET } from "../../scripts/atlas/buildAtlases.js";
import { PICTURE_SETS, pictureScale, pictureSetFallbacks, pictureSetFolder, pictureSetsThatFit, pictureStep, resolvePictureSet } from "../../src/rendering/pictureSets.js";
import { frameGeometry, spriteFrameIndexes } from "../../src/rendering/atlasManifest.js";

const rgba = (width, height, fill) => {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) data.set(fill(x, y) ?? [0, 0, 0, 0], (y * width + x) * 4);
    }
    return data;
};
const pixel = ({ data, width }, x, y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];

/** The sets as `npm run atlas` makes them. */
const SETS = PICTURE_SETS.map(({ id }) => ({
    id,
    folder: pictureSetFolder(id),
    scaleFor: (config, group) => pictureScale(id, config.density ?? 1, group),
    stepFor: (group, animation, frames) => pictureStep(id, group, animation, frames)
}));

describe("picture sets", () => {
    test("units drawn at two picture pixels per screen pixel shrink first, the rest later", () => {
        expect(PICTURE_SETS.map(({ id }) => id)).toEqual(["ultra", "high", "medium", "low", "very-low"]);
        expect(PICTURE_SETS.map(({ id }) => pictureScale(id, 2))).toEqual([1, 0.75, 0.5, 0.375, 0.25]);
        expect(PICTURE_SETS.map(({ id }) => pictureScale(id, 1))).toEqual([1, 1, 0.75, 0.5, 0.375]);
        expect(pictureScale("medium")).toBe(0.75);
        expect(pictureScale("very-low", 1, "cameos")).toBe(1);
        expect(() => pictureScale("huge", 1)).toThrow("huge");
    });

    test("only Low and Very low keep every second picture, and only of a soldier's run", () => {
        expect(pictureStep("low", "units", "move", 12)).toBe(2);
        expect(pictureStep("very-low", "units", "move", 12)).toBe(2);
        expect(pictureStep("medium", "units", "move", 12)).toBe(1);
        expect(pictureStep("low", "units", "move", 4)).toBe(1);
        expect(pictureStep("low", "units", "fire", 12)).toBe(1);
        expect(pictureStep("low", "shared", "move", 12)).toBe(1);
    });

    test("a wish for a set is read loosely and falls back to full size", () => {
        expect(resolvePictureSet("Very low")).toBe("very-low");
        expect(resolvePictureSet("LOW")).toBe("low");
        expect(resolvePictureSet("potato")).toBe("ultra");
        expect(resolvePictureSet(undefined)).toBe("ultra");
        expect(pictureSetFolder("ultra")).toBe("");
        expect(pictureSetFolder("high")).toBe("high");
    });
});

describe("a site that can't hold all five", () => {
    // Sizes of 2 Jan 2027 without the drawings no match shows, in MB
    const sizes = { ultra: 627, high: 529, medium: 307, low: 163, "very-low": 95 };

    test("keeps the full-size set and as many small ones as fit, smallest first", () => {
        expect(pictureSetsThatFit(sizes, Infinity)).toEqual(["ultra", "high", "medium", "low", "very-low"]);
        expect(pictureSetsThatFit(sizes, 2000)).toEqual(["ultra", "high", "medium", "low", "very-low"]);
        expect(pictureSetsThatFit(sizes, 900)).toEqual(["ultra", "low", "very-low"]);
        expect(pictureSetsThatFit(sizes, 790)).toEqual(["ultra", "very-low"]);
        expect(pictureSetsThatFit(sizes, 100)).toEqual(["ultra"]);
        expect(pictureSetsThatFit({ ultra: 1 }, 100)).toEqual(["ultra"]);
    });

    test("a missing set gives way to the nearest, the smaller one first", () => {
        expect(pictureSetFallbacks("medium")).toEqual(["medium", "low", "high", "very-low", "ultra"]);
        expect(pictureSetFallbacks("high")).toEqual(["high", "medium", "ultra", "low", "very-low"]);
        expect(pictureSetFallbacks("ultra")).toEqual(["ultra", "high", "medium", "low", "very-low"]);
        expect(pictureSetFallbacks("very-low")).toEqual(["very-low", "low", "medium", "high", "ultra"]);
    });
});

describe("downscaleRGBA", () => {
    test("keeps every source pixel: sizes round up", () => {
        expect(scaledLength(96, 0.375)).toBe(36);
        expect(scaledLength(10, 0.375)).toBe(4);
        expect(scaledLength(1, 0.25)).toBe(1);
        const out = downscaleRGBA(new Uint8ClampedArray(10 * 7 * 4), 10, 7, 0.75);
        expect([out.width, out.height]).toEqual([8, 6]);
    });

    test("averages area: a flat colour stays the same, a checkerboard turns grey", () => {
        const flat = downscaleRGBA(rgba(8, 8, () => [10, 200, 30, 255]), 8, 8, 0.375);
        expect(pixel(flat, 1, 1)).toEqual([10, 200, 30, 255]);
        const checks = downscaleRGBA(rgba(8, 8, (x, y) => ((x + y) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255])), 8, 8, 0.5);
        expect(pixel(checks, 2, 2)).toEqual([128, 128, 128, 255]);
    });

    test("premultiplied: transparent pixels never darken an edge, they only thin it", () => {
        // Red half, transparent black half: straight averaging would give dark red
        const edge = downscaleRGBA(rgba(4, 2, (x) => (x < 1 ? [255, 0, 0, 255] : [0, 0, 0, 0])), 4, 2, 0.5);
        expect(pixel(edge, 0, 0)).toEqual([255, 0, 0, 128]);
        expect(pixel(edge, 1, 0)).toEqual([0, 0, 0, 0]);
        // A faint shadow keeps its colour
        const shadow = downscaleRGBA(rgba(4, 4, () => [20, 20, 30, 60]), 4, 4, 0.25);
        expect(pixel(shadow, 0, 0)).toEqual([20, 20, 30, 60]);
    });

    test("a picture lands at scale times its place, so a team colour mask stays on its body", () => {
        const at = (x0, y0) => rgba(16, 16, (x, y) => (x >= x0 && x < x0 + 4 && y >= y0 && y < y0 + 4 ? [255, 255, 255, 255] : null));
        const body = downscaleRGBA(at(8, 4), 16, 16, 0.5);
        expect(pixel(body, 4, 2)).toEqual([255, 255, 255, 255]);
        expect(pixel(body, 5, 3)).toEqual([255, 255, 255, 255]);
        expect(pixel(body, 3, 2)[3]).toBe(0);
        expect(pixel(body, 6, 2)[3]).toBe(0);
        expect(() => downscaleRGBA(at(0, 0), 16, 16, 1.5)).toThrow("at most 1");
    });
});

describe("five picture sets from one art folder", () => {
    let root, artDir, outDir;
    const importModule = async (file) => jest.requireActual(file);
    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "picture-sets-"));
        artDir = path.join(root, "art");
        outDir = path.join(root, "out");
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    const write = (relative, data) => {
        const file = path.join(artDir, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data));
    };
    const png = (color, x, y, w, h, size = 48) => {
        const canvas = createCanvas(size, size);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        return canvas.toBuffer("image/png");
    };

    /** A soldier with a 12-picture run and a team mask, a house with one picture per pixel, and a real tank drawn by draw.js. */
    async function buildFive() {
        write("units/a-soldier/sprite.json", {
            size: [48, 48], anchor: [0.5, 0.75], facings: 2, team: true, density: 2, displayScale: 0.5,
            animations: { idle: { frames: 1 }, move: { frames: 12, fps: 18 } }
        });
        for (let facing = 0; facing < 2; facing++) {
            write(`units/a-soldier/idle/${facing}-0.png`, png("#336633", 18 + facing, 10, 12, 26));
            write(`units/a-soldier/idle/${facing}-0.team.png`, png("#ffffff", 20 + facing, 14, 6, 6));
            for (let frame = 0; frame < 12; frame++) {
                write(`units/a-soldier/move/${facing}-${frame}.png`, png("#336633", 16 + frame, 10 + facing, 12, 26));
                write(`units/a-soldier/move/${facing}-${frame}.team.png`, png("#ffffff", 18 + frame, 14 + facing, 6, 6));
            }
        }
        write("buildings/a-house/sprite.json", { size: [48, 48], anchor: [0.5, 0.5], animations: { idle: {} } });
        write("buildings/a-house/idle/0-0.png", png("#aa8844", 5, 7, 37, 29));
        const tank = path.resolve(__dirname, "../../art/units/a-main-tank");
        fs.mkdirSync(path.join(artDir, "units/a-main-tank"), { recursive: true });
        fs.copyFileSync(path.join(tank, "sprite.json"), path.join(artDir, "units/a-main-tank/sprite.json"));
        fs.writeFileSync(path.join(artDir, "units/a-main-tank/draw.js"), "// drawn by the repo's draw.js\n");
        const load = (file) => (file.includes("a-main-tank") ? importModule(path.join(tank, "draw.js")) : importModule(file));
        return buildAtlases({ artDir, outDir, importModule: load, sets: SETS });
    }

    test("every set holds the same sprites, facings and pictures, in its own folder", async () => {
        const { sets, manifest } = await buildFive();
        expect(sets.map(({ id }) => id)).toEqual(["ultra", "high", "medium", "low", "very-low"]);
        expect(manifest).toBe(sets[0].manifest);
        expect(fs.existsSync(path.join(outDir, "manifest.json"))).toBe(true);
        for (const { id, manifest: set } of sets.slice(1)) {
            const onDisk = JSON.parse(fs.readFileSync(path.join(outDir, id, "manifest.json"), "utf8"));
            expect(onDisk).toEqual(set);
            expect(set.pictureSet).toBe(id);
            for (const page of set.pages) expect(fs.existsSync(path.join(outDir, id, page.image))).toBe(true);
        }
        for (const { id, manifest: set } of sets) {
            expect(Object.keys(set.sprites)).toEqual(Object.keys(manifest.sprites));
            for (const [spriteId, full] of Object.entries(manifest.sprites)) {
                const sprite = set.sprites[spriteId];
                expect([sprite.size, sprite.anchor, sprite.facings, sprite.displayScale]).toEqual([full.size, full.anchor, full.facings, full.displayScale]);
                expect(Object.keys(sprite.animations)).toEqual(Object.keys(full.animations));
                for (const [name, animation] of Object.entries(full.animations)) {
                    const step = pictureStep(id, full.group, name, animation.frames[0].length);
                    expect(sprite.animations[name].fps).toBe(animation.fps / step);
                    for (const layer of ["frames", "team"]) {
                        if (!animation[layer]) continue;
                        expect(sprite.animations[name][layer].map((list) => list.length))
                            .toEqual(animation[layer].map((list) => Math.ceil(list.length / step)));
                    }
                }
                for (const index of spriteFrameIndexes(sprite)) expect(set.frames[index]).toHaveLength(7);
            }
        }
        expect(sets[3].manifest.sprites["a-soldier"].animations.move.frames[0]).toHaveLength(6);
        expect(sets[2].manifest.sprites["a-soldier"].animations.move.frames[0]).toHaveLength(12);
    });

    test("each picture covers the same ground in all five, and shrinks as planned", async () => {
        const { sets } = await buildFive();
        const full = sets[0].manifest;
        const onGround = (sprite, frame, scale) => {
            const { orig, trim } = frameGeometry(frame, sprite.size, scale);
            const draw = sprite.displayScale ?? 1;
            return {
                size: [orig.width * draw, orig.height * draw],
                anchor: [sprite.anchor[0] * orig.width * draw, sprite.anchor[1] * orig.height * draw],
                box: [trim.x * draw, trim.y * draw, (trim.x + trim.width) * draw, (trim.y + trim.height) * draw]
            };
        };
        for (const { id, manifest } of sets) {
            for (const [spriteId, sprite] of Object.entries(manifest.sprites)) {
                const fullSprite = full.sprites[spriteId];
                const scale = sprite.pictureScale ?? 1;
                expect(scale).toBe(pictureScale(id, fullSprite.density ?? 1, fullSprite.group));
                expect(sprite.density ?? 1).toBeCloseTo((fullSprite.density ?? 1) * scale, 9);
                for (const [name, animation] of Object.entries(sprite.animations)) {
                    const step = pictureStep(id, sprite.group, name, fullSprite.animations[name].frames[0].length);
                    for (const layer of ["frames", "team"]) {
                        (animation[layer] ?? []).forEach((list, facing) => list.forEach((index, kept) => {
                            const frame = manifest.frames[index];
                            const here = onGround(sprite, frame, scale);
                            const there = onGround(fullSprite, full.frames[fullSprite.animations[name][layer][facing][kept * step]], 1);
                            expect(here.size).toEqual(there.size);
                            expect(here.anchor).toEqual(there.anchor);
                            // The copy's box is the full picture's within one of its own pixels: it can grow by the pixels an
                            // edge shares, or lose an edge too faint to keep once averaged
                            const slack = (sprite.displayScale ?? 1) / scale + 1e-9;
                            here.box.forEach((edge, side) => {
                                const grows = side < 2 ? there.box[side] - edge : edge - there.box[side];
                                expect(grows).toBeLessThanOrEqual(slack);
                                expect(grows).toBeGreaterThanOrEqual(-2 * slack);
                            });
                            // The picture on the page really is smaller
                            expect(frame[3]).toBeLessThanOrEqual(Math.ceil(full.frames[fullSprite.animations[name][layer][facing][kept * step]][3] * scale) + 1);
                        }));
                    }
                }
            }
        }
        const memory = sets.map(({ report }) => report.textureBytes);
        for (let i = 1; i < memory.length; i++) expect(memory[i]).toBeLessThan(memory[i - 1] + 1);
        expect(memory[4]).toBeLessThan(memory[0] / 4);
    });

    test("a smaller copy keeps the house's colour and its team mask on the body", async () => {
        const { sets } = await buildFive();
        const low = sets[3];
        const read = async (manifest, index) => {
            const [page, x, y, w, h] = manifest.frames[index];
            const image = await loadImage(path.join(outDir, pictureSetFolder(low.id), manifest.pages[page].image));
            const canvas = createCanvas(image.width, image.height);
            canvas.getContext("2d").drawImage(image, 0, 0);
            return { data: canvas.getContext("2d").getImageData(x, y, w, h).data, width: w, height: h };
        };
        const house = low.manifest.sprites["a-house"];
        expect(house.pictureScale).toBe(0.5);
        const wall = await read(low.manifest, house.animations.idle.frames[0][0]);
        expect(pixel(wall, 5, 5)).toEqual([0xaa, 0x88, 0x44, 255]);

        const soldier = low.manifest.sprites["a-soldier"];
        const body = frameGeometry(low.manifest.frames[soldier.animations.idle.frames[0][0]], soldier.size, soldier.pictureScale);
        const mask = frameGeometry(low.manifest.frames[soldier.animations.idle.team[0][0]], soldier.size, soldier.pictureScale);
        // Drawn at 20..26 and 14..20 of the full picture, the mask stays there within one smaller pixel
        const pixelSize = 1 / soldier.pictureScale;
        expect(mask.trim.x).toBeGreaterThan(20 - pixelSize - 1e-9);
        expect(mask.trim.x + mask.trim.width).toBeLessThan(26 + pixelSize + 1e-9);
        expect(mask.trim.y).toBeGreaterThan(14 - pixelSize - 1e-9);
        expect(mask.trim.x).toBeGreaterThanOrEqual(body.trim.x);
        expect(mask.trim.y + mask.trim.height).toBeLessThanOrEqual(body.trim.y + body.trim.height);
    });

    test("without sets it packs the full-size pictures only, as before", async () => {
        write("buildings/a-house/sprite.json", { size: [48, 48], anchor: [0.5, 0.5], animations: { idle: {} } });
        write("buildings/a-house/idle/0-0.png", png("#aa8844", 5, 7, 37, 29));
        const { sets } = await buildAtlases({ artDir, outDir, importModule });
        expect(sets.map(({ id }) => id)).toEqual([FULL_SIZE_SET.id]);
        expect(fs.readdirSync(outDir).filter((name) => !name.endsWith(".png"))).toEqual(["manifest.json"]);
        expect(sets[0].manifest.sprites["a-house"].pictureScale).toBeUndefined();
    });
});
