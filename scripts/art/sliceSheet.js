/**
 * Synchronous sprite-sheet slicer for pre-rendered Three.js HD PBR unit sheets.
 *
 * `buildAtlases.js` calls each unit's `draw.js` once per (animation, facing,
 * frame, layer). Loading `sheet.png` / `sheet.team.png` synchronously via
 * node-canvas `Image` + `fs.readFileSync` keeps CI completely WebGL-free and
 * packs all 48 HD units in a few seconds.
 */
import fs from "fs";
import path from "path";
import { Image } from "canvas";
import { getSheetLayout } from "./unitCatalog.js";

// The sheets used last. All of them together, unpacked, don't fit in 16 GB of memory
const KEPT_SHEETS = 4;
const imageCache = new Map();

function loadPngSync(pngPath) {
    let img = imageCache.get(pngPath);
    if (!img) {
        if (!fs.existsSync(pngPath)) {
            throw new Error(`Missing pre-rendered HD sheet: ${pngPath}`);
        }
        img = new Image();
        img.src = fs.readFileSync(pngPath);
    }
    // Last in the map is the newest
    imageCache.delete(pngPath);
    imageCache.set(pngPath, img);
    if (imageCache.size > KEPT_SHEETS) {
        const [oldest, unused] = imageCache.entries().next().value;
        imageCache.delete(oldest);
        // Gives the pixels back at once, without waiting for the garbage collector
        unused.src = Buffer.alloc(0);
    }
    return img;
}

/**
 * Create a `drawFrame(ctx, info)` function backed by `<unitDir>/sheet.png`
 * and `<unitDir>/sheet.team.png`. Accepts either an absolute directory path
 * or a unit sprite id (resolved under `<cwd>/art/units/<id>`) so generated
 * `draw.js` files work in both Node ESM and Jest CommonJS transforms without
 * `import.meta.url`.
 */
export function createSheetDrawer(unitIdOrDir, spriteJson, group = "units") {
    const unitDir = path.isAbsolute(unitIdOrDir)
        ? unitIdOrDir
        : path.resolve(process.cwd(), "art", group, unitIdOrDir);
    // The sprite.json beside a sheet was written with it; the catalogue may have moved on since
    const ownJson = path.join(unitDir, "sprite.json");
    const resolvedJson = fs.existsSync(ownJson) ? JSON.parse(fs.readFileSync(ownJson, "utf8")) : spriteJson;
    const layout = getSheetLayout(resolvedJson);
    const basePath = path.join(unitDir, "sheet.png");
    const teamPath = path.join(unitDir, "sheet.team.png");
    const shadowPath = path.join(unitDir, "sheet.shadow.png");

    return function drawFrame(ctx, info) {
        const { layer, animation, facing, frame, width, height } = info;
        const imgPath = layer === "team" ? teamPath : layer === "shadow" ? shadowPath : basePath;
        const img = loadPngSync(imgPath);
        const slot = layout.slotFor(animation, frame, facing);
        if (!slot) {
            throw new Error(`No sheet slot for ${path.basename(unitDir)} ${animation}/${facing}-${frame}`);
        }
        ctx.drawImage(
            img,
            slot.col * width,
            slot.row * height,
            width,
            height,
            0,
            0,
            width,
            height
        );
    };
}

/**
 * A `drawFrame` for simulated effects (scripts/art/hd/fx): every animation is a
 * strip `<animation>.png` of pictures side by side, cut to the part that is
 * used, and `strips.json` says where that part sits in the frame.
 */
export function createStripDrawer(id, group = "shared") {
    const dir = path.resolve(process.cwd(), "art", group, id);
    const boxes = JSON.parse(fs.readFileSync(path.join(dir, "strips.json"), "utf8"));

    return function drawFrame(ctx, { animation, frame }) {
        const box = boxes[animation];
        if (!box) throw new Error(`No strip for ${id} ${animation}`);
        const [x, y, width, height] = box;
        ctx.drawImage(loadPngSync(path.join(dir, `${animation}.png`)), frame * width, 0, width, height, x, y, width, height);
    };
}

/** A `drawFrame` for trees and ground details (scripts/art/hd/nature): `sheet.png` has a row per animation and a column per frame. */
export function createRowDrawer(id, group = "shared") {
    const dir = path.resolve(process.cwd(), "art", group, id);
    const rows = Object.keys(JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8")).animations);

    return function drawFrame(ctx, { animation, frame, width, height }) {
        const row = rows.indexOf(animation);
        if (row < 0) throw new Error(`No row for ${id} ${animation}`);
        ctx.drawImage(loadPngSync(path.join(dir, "sheet.png")), frame * width, row * height, width, height, 0, 0, width, height);
    };
}
