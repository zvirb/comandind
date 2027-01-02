/** @jest-environment node */
import fs from "fs";
import os from "os";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { expectedFrames, formatBytes, normalizeSpriteConfig, packRects, trimBounds } from "../../scripts/atlas/pack.js";
import { buildAtlases, extrude } from "../../scripts/atlas/buildAtlases.js";

const overlaps = (a, b) => a.page === b.page
    && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("normalizeSpriteConfig", () => {
    test("fills in defaults", () => {
        const { config, errors } = normalizeSpriteConfig({ size: [8, 8], animations: { idle: {} } });
        expect(errors).toEqual([]);
        expect(config).toEqual({
            size: [8, 8], anchor: [0.5, 0.5], facings: 1, team: false, placeholder: false,
            animations: { idle: { frames: 1, fps: 10, loop: true } }
        });
    });

    test("lists every problem", () => {
        const { errors } = normalizeSpriteConfig({ size: [0, 8], anchor: [2, 0], facings: 1.5, animations: { "Bad Name": { frames: 0, fps: 0 } } });
        expect(errors).toHaveLength(6);
        expect(normalizeSpriteConfig(null).errors).toHaveLength(2);
    });

    test("validates and preserves train bogie and coupler metadata", () => {
        const { config, errors } = normalizeSpriteConfig({
            size: [112, 112],
            facings: 32,
            bogieSpacingPx: 32,
            couplerPx: { front: { x: 0, y: -35 }, rear: { x: 0, y: 35 } },
            animations: { idle: {} }
        });
        expect(errors).toEqual([]);
        expect(config.bogieSpacingPx).toBe(32);
        expect(config.couplerPx).toEqual({ front: { x: 0, y: -35 }, rear: { x: 0, y: 35 } });
        expect(normalizeSpriteConfig({
            size: [112, 112],
            bogieSpacingPx: 0,
            couplerPx: { front: { x: 0, y: 1 } },
            animations: { idle: {} }
        }).errors).toEqual([
            "bogieSpacingPx must be a positive finite number",
            "couplerPx must contain finite front and rear {x, y} offsets"
        ]);
    });

    test("expectedFrames covers facings x frames for each animation", () => {
        const { config } = normalizeSpriteConfig({ size: [8, 8], facings: 8, animations: { idle: {}, move: { frames: 4 } } });
        expect(expectedFrames(config)).toHaveLength(8 + 32);
    });
});

describe("trimBounds", () => {
    test("finds the opaque area, or one pixel when there is none", () => {
        const data = new Uint8ClampedArray(5 * 4 * 4);
        expect(trimBounds(data, 5, 4)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
        data[(1 * 5 + 2) * 4 + 3] = 1;
        data[(3 * 5 + 4) * 4 + 3] = 255;
        expect(trimBounds(data, 5, 4)).toEqual({ x: 2, y: 1, width: 3, height: 3 });
    });
});

describe("packRects", () => {
    test("nothing overlaps or leaves its page, across several pages", () => {
        const rects = Array.from({ length: 60 }, (_, i) => ({ width: 5 + (i * 7) % 23, height: 4 + (i * 11) % 19 }));
        const { placements, pages } = packRects(rects, { maxSize: 64, padding: 2 });
        expect(pages.length).toBeGreaterThan(1);
        const placed = placements.map((p, i) => ({ ...p, ...rects[i] }));
        placed.forEach((a, i) => {
            expect(a.x + a.width + 2).toBeLessThanOrEqual(pages[a.page].width);
            expect(a.y + a.height + 2).toBeLessThanOrEqual(pages[a.page].height);
            expect(Math.max(pages[a.page].width, pages[a.page].height)).toBeLessThanOrEqual(64);
            for (const b of placed.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
        });
    });

    test("no rects need no pages; an oversized one is an error", () => {
        expect(packRects([])).toEqual({ placements: [], pages: [] });
        expect(() => packRects([{ width: 63, height: 5 }], { maxSize: 64 })).toThrow("63x5");
    });
});

test("extrude repeats the outermost pixels once on every side", () => {
    const data = new Uint8ClampedArray([1, 1, 1, 1, 2, 2, 2, 2]); // 2x1
    const out = extrude(data, 2, 1);
    const at = (x, y) => out[(y * 4 + x) * 4];
    expect([0, 1, 2, 3].map((x) => at(x, 0))).toEqual([1, 1, 2, 2]);
    expect([0, 1, 2, 3].map((x) => at(x, 1))).toEqual([1, 1, 2, 2]);
    expect([0, 1, 2, 3].map((x) => at(x, 2))).toEqual([1, 1, 2, 2]);
});

test("formatBytes", () => {
    expect([512, 1536, 2097152].map(formatBytes)).toEqual(["512 B", "1.5 KB", "2.00 MB"]);
});

describe("buildAtlases", () => {
    let root, artDir, outDir;
    const importModule = async (file) => jest.requireActual(file);

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-"));
        artDir = path.join(root, "art");
        outDir = path.join(root, "out");
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    const write = (relative, data) => {
        const file = path.join(artDir, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data));
    };
    const png = (color, x, y, w, h, size = 10) => {
        const canvas = createCanvas(size, size);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        return canvas.toBuffer("image/png");
    };
    const config = { size: [10, 10], facings: 2, team: true, animations: { idle: {} } };

    test("packs PNG frames with masks: trimmed, deduplicated, pixels intact", async () => {
        write("units/a-x/sprite.json", config);
        write("units/a-x/idle/0-0.png", png("#ff0000", 2, 3, 4, 5));
        write("units/a-x/idle/1-0.png", png("#ff0000", 1, 1, 4, 5)); // same pixels, other offset
        write("units/a-x/idle/0-0.team.png", png("#ffffff", 4, 4, 2, 2));
        write("units/a-x/idle/1-0.team.png", png("#ffffff", 4, 4, 2, 2)); // identical
        const { manifest, report } = await buildAtlases({ artDir, outDir, importModule });

        const sprite = manifest.sprites["a-x"];
        const { frames, team } = sprite.animations.idle;
        expect(sprite.facings).toBe(2);
        expect(team[0]).toEqual(team[1]);
        expect(manifest.frames).toHaveLength(3);
        const [page, x, y, w, h, ox, oy] = manifest.frames[frames[0][0]];
        expect([w, h, ox, oy]).toEqual([4, 5, 2, 3]);
        expect(manifest.frames[frames[1][0]]).toEqual([page, x, y, w, h, 1, 1]);

        const image = await loadImage(path.join(outDir, manifest.pages[page].image));
        const canvas = createCanvas(image.width, image.height);
        canvas.getContext("2d").drawImage(image, 0, 0);
        const pixel = (px, py) => [...canvas.getContext("2d").getImageData(px, py, 1, 1).data];
        expect(pixel(x, y)).toEqual([255, 0, 0, 255]);
        expect(pixel(x + w - 1, y + h - 1)).toEqual([255, 0, 0, 255]);
        // The edge is repeated once into the padding (no seams when drawn larger), then the gap stays empty
        expect(pixel(x + w, y)).toEqual([255, 0, 0, 255]);
        expect(pixel(x - 1, y - 1)).toEqual([255, 0, 0, 255]);
        expect(pixel(x + w + 1, y)[3]).toBe(0);

        const written = fs.readdirSync(outDir);
        expect(written.sort()).toEqual([manifest.pages[0].image, "manifest.json"].sort());
        expect(report.totalBytes).toBe(written.reduce((sum, f) => sum + fs.statSync(path.join(outDir, f)).size, 0));
    });

    test("keeps train bogie and coupler metadata in the atlas manifest", async () => {
        const metadata = {
            bogieSpacingPx: 40,
            couplerPx: { front: { x: 0, y: -34 }, rear: { x: 0, y: 34 } }
        };
        write("units/a-train-wagon/sprite.json", {
            size: [10, 10],
            facings: 1,
            team: false,
            animations: { idle: {} },
            ...metadata
        });
        write("units/a-train-wagon/idle/0-0.png", png("#ff0000", 2, 3, 4, 5));

        const { manifest } = await buildAtlases({ artDir, outDir, importModule });
        expect(manifest.sprites["a-train-wagon"]).toMatchObject(metadata);
    });

    test("sprites of different bundles never share a page", async () => {
        for (const id of ["a-x", "b-x", "a-y"]) {
            write(`units/${id}/sprite.json`, { ...config, facings: 1, team: false });
            write(`units/${id}/idle/0-0.png`, png("#ff0000", 2, 3, 4, id === "a-y" ? 6 : 5));
        }
        const { manifest } = await buildAtlases({ artDir, outDir, importModule, bundleFor: (group, id) => `${group}-${id[0]}` });
        const imageOf = (id) => manifest.pages[manifest.frames[manifest.sprites[id].animations.idle.frames[0][0]][0]].image;
        expect(imageOf("a-x")).toMatch(/^units-a-0-/);
        expect(imageOf("a-y")).toBe(imageOf("a-x"));
        expect(imageOf("b-x")).toMatch(/^units-b-0-/);
    });

    test("reports every art problem and leaves the old output alone", async () => {
        fs.mkdirSync(outDir);
        fs.writeFileSync(path.join(outDir, "manifest.json"), "old");
        write("units/a-x/sprite.json", config);
        write("units/a-x/idle/0-0.png", png("#ff0000", 0, 0, 1, 1));
        write("units/a-x/idle/2-0.png", png("#ff0000", 0, 0, 1, 1));
        write("units/a-size/sprite.json", { ...config, facings: 1, team: false });
        write("units/a-size/idle/0-0.png", png("#ff0000", 0, 0, 1, 1, 12));
        write("units/a-typo/sprite.json", config);
        const build = buildAtlases({ artDir, outDir, importModule, knownIds: { units: new Set(["a-x", "a-size"]) } });
        const error = await build.then(() => null, (e) => e);
        for (const text of ["missing frame idle/1-0.png", "missing frame idle/0-0.team.png", "unexpected image idle/2-0.png",
            "is 12x12, sprite.json says 10x10", "units/a-typo: id is not a known sprite id"]) {
            expect(error.message).toContain(text);
        }
        expect(fs.readFileSync(path.join(outDir, "manifest.json"), "utf8")).toBe("old");
    });

    test("an empty art folder gives an empty manifest", async () => {
        const { manifest } = await buildAtlases({ artDir, outDir, importModule });
        expect(manifest).toEqual({ version: 1, pages: [], frames: [], sprites: {} });
    });

    test("draws draw.js frames from the repo's units, the same every time", async () => {
        const onlyTank = path.resolve(__dirname, "../../art/units/a-main-tank");
        const tmpArt = path.join(root, "tmp-real-art");
        fs.mkdirSync(path.join(tmpArt, "units/a-main-tank"), { recursive: true });
        fs.copyFileSync(path.join(onlyTank, "sprite.json"), path.join(tmpArt, "units/a-main-tank/sprite.json"));
        fs.writeFileSync(path.join(tmpArt, "units/a-main-tank/draw.js"), "// delegated via test importModule\n");
        const realImport = () => importModule(path.join(onlyTank, "draw.js"));
        const first = await buildAtlases({ artDir: tmpArt, outDir, importModule: realImport });
        const second = await buildAtlases({ artDir: tmpArt, outDir, importModule: realImport });
        expect(second.manifest).toEqual(first.manifest);
        const tank = first.manifest.sprites["a-main-tank"];
        expect(tank.facings).toBe(16);
        expect(tank.animations.move.frames).toHaveLength(16);
        for (const facing of tank.animations.move.frames) {
            expect(facing.length).toBeGreaterThanOrEqual(2);
            expect(new Set(facing).size).toBe(facing.length);
        }
    });
});
