/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, Image } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { climatesOf } from "../src/data/matchArt.js";
import { GV131_3D_IDS } from "../scripts/art/hd/nature/gv131Catalog.mjs";
import { GV27_GROUPS, GV27_SPRITES, GV27_SPRITE_IDS } from "../src/data/twentyIdeasCatalog.js";
import { drawTwentyIdeasFrame } from "../scripts/art/twentyIdeasArt.js";

const ROOT = process.cwd();
const SHARED_DIR = path.join(ROOT, "art/shared");
const GV131_3D_SET = new Set(GV131_3D_IDS);
const sheetCache = new Map();

function loadSheet(id) {
    if (!sheetCache.has(id)) {
        const img = new Image();
        img.src = fs.readFileSync(path.join(SHARED_DIR, id, "sheet.png"));
        sheetCache.set(id, img);
    }
    return sheetCache.get(id);
}

function renderFrame(id, spec, animation, frame) {
    const [width, height] = spec.size;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (GV131_3D_SET.has(id)) {
        const row = Object.keys(spec.animations).indexOf(animation);
        ctx.drawImage(loadSheet(id), frame * width, row * height, width, height, 0, 0, width, height);
        return ctx.getImageData(0, 0, width, height).data;
    }
    const frames = spec.animations[animation].frames;
    drawTwentyIdeasFrame(ctx, id, {
        animation,
        frame,
        frames,
        width,
        height,
        facing: 0,
        facings: 1,
        angle: 0,
        layer: "base"
    });
    return ctx.getImageData(0, 0, width, height).data;
}

function statsOf(data, width, height) {
    let nonZero = 0;
    let edgeMax = 0;
    let border2Max = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const a = data[(y * width + x) * 4 + 3];
            if (a > 8) nonZero++;
            if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
                if (a > edgeMax) edgeMax = a;
            }
            if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) {
                if (a > border2Max) border2Max = a;
            }
        }
    }
    return {
        nonZero,
        coverage: nonZero / (width * height),
        edgeMax,
        border2Max
    };
}

function diffPixels(a, b) {
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) > 2 || Math.abs(a[i + 1] - b[i + 1]) > 2 || Math.abs(a[i + 2] - b[i + 2]) > 2 || Math.abs(a[i + 3] - b[i + 3]) > 2) {
            changed++;
        }
    }
    return changed;
}

describe("GV27: C23 and WL01-WL20 battlefield detail sprites", () => {
    test("catalog groups cover every required GV27 asset without duplicates", () => {
        const grouped = GV27_GROUPS.flatMap((g) => g.sprites);
        expect(new Set(grouped).size).toBe(grouped.length);
        expect(grouped.sort()).toEqual([...GV27_SPRITE_IDS].sort());
        expect(GV27_SPRITE_IDS).toHaveLength(21);

        const required = [
            "n-wl-pipe-fire", "n-wl-oil-slick",
            "n-wl-squad-dog", "n-wl-pigeon-basket",
            "n-wl-saplings", "n-wl-hedge",
            "n-wl-bucket-chain", "n-wl-signpost", "n-wl-sign-turner",
            "n-wl-surrender", "n-wl-pow-camp",
            "n-wl-dam", "n-wl-dam-wave", "n-wl-dam-debris",
            "n-wl-well", "n-wl-oasis",
            "n-wl-breakdown", "n-wl-repair-crew",
            "n-wl-tide-flats", "n-wl-trophy", "n-wl-memorial"
        ];
        for (const id of required) {
            expect(GV27_SPRITE_IDS).toContain(id);
        }
    });

    test("every GV27 folder has valid sprite.json, draw.js, shared climate routing, and lean footprint", () => {
        let totalRawPixels = 0;
        for (const spec of GV27_SPRITES) {
            const dir = path.join(SHARED_DIR, spec.id);
            expect(fs.existsSync(path.join(dir, "sprite.json"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "draw.js"))).toBe(true);
            expect(fs.existsSync(path.join(dir, "sheet.png"))).toBe(GV131_3D_SET.has(spec.id));
            expect(climatesOf(spec.id)).toBeNull();

            const raw = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const { config, errors } = normalizeSpriteConfig(raw);
            expect(errors).toEqual([]);
            expect(config.size).toEqual([...spec.size]);
            expect(config.facings).toBe(1);
            expect(config.team).toBe(false);

            const frameList = expectedFrames(config);
            expect(frameList.length).toBeGreaterThan(0);
            totalRawPixels += frameList.length * config.size[0] * config.size[1];
        }
        // Keep raw footprint ultra-lean (< 1.2 Mpx total across all 21 sprites)
        expect(totalRawPixels).toBeLessThan(1_200_000);
    });

    test("every animation frame renders non-empty pixels, clean 2 px border, and real motion", () => {
        for (const spec of GV27_SPRITES) {
            const [w, h] = spec.size;
            for (const [animName, anim] of Object.entries(spec.animations)) {
                const rendered = [];
                for (let f = 0; f < anim.frames; f++) {
                    const data = renderFrame(spec.id, spec, animName, f);
                    const st = statsOf(data, w, h);
                    expect(st.border2Max).toBe(0);
                    expect(st.coverage).toBeGreaterThan(0.03);
                    rendered.push(data);
                }
                if (anim.frames > 1) {
                    const maxDiff = Math.max(...rendered.slice(1).map((buf) => diffPixels(rendered[0], buf)));
                    expect(maxDiff).toBeGreaterThan(0);
                }
            }
        }
    });

    test("key multi-stage and state animations are visually distinct", () => {
        const checkDistinct = (id, anims) => {
            const spec = GV27_SPRITES.find((s) => s.id === id);
            const imgs = anims.map((a) => renderFrame(id, spec, a, 0));
            for (let i = 0; i < imgs.length; i++) {
                for (let j = i + 1; j < imgs.length; j++) {
                    expect(diffPixels(imgs[i], imgs[j])).toBeGreaterThan(30);
                }
            }
        };

        checkDistinct("n-wl-pipe-fire", ["jet-left", "jet-right", "burnout"]);
        checkDistinct("n-wl-oil-slick", ["drift", "burning"]);
        checkDistinct("n-wl-squad-dog", ["sniff", "point", "bark"]);
        checkDistinct("n-wl-saplings", ["stage-1", "stage-2", "stage-3", "stage-4"]);
        checkDistinct("n-wl-hedge", ["stage-1", "stage-2", "stage-3", "stage-4"]);
        checkDistinct("n-wl-signpost", ["east", "west", "bent"]);
        checkDistinct("n-wl-pigeon-basket", ["idle", "launch", "return"]);
        checkDistinct("n-wl-pow-camp", ["camp", "open"]);
        checkDistinct("n-wl-dam", ["whole", "cracked", "broken"]);
        checkDistinct("n-wl-well", ["stone-windlass", "hand-pump"]);
        checkDistinct("n-wl-breakdown", ["steam", "flat-tyre", "thrown-track"]);
        checkDistinct("n-wl-tide-flats", ["high-ebb", "mid-wet", "low-dry"]);
        checkDistinct("n-wl-trophy", ["pennant", "plaque"]);
    });
});
