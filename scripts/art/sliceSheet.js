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

const imageCache = new Map();

function loadPngSync(pngPath) {
    let img = imageCache.get(pngPath);
    if (!img) {
        if (!fs.existsSync(pngPath)) {
            throw new Error(`Missing pre-rendered HD sheet: ${pngPath}`);
        }
        img = new Image();
        img.src = fs.readFileSync(pngPath);
        imageCache.set(pngPath, img);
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
    const layout = getSheetLayout(spriteJson);
    const basePath = path.join(unitDir, "sheet.png");
    const teamPath = path.join(unitDir, "sheet.team.png");

    return function drawFrame(ctx, info) {
        const { layer, animation, facing, frame, width, height } = info;
        const img = loadPngSync(layer === "team" ? teamPath : basePath);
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
