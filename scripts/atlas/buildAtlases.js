import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createCanvas, loadImage } from "canvas";
import { FRAME_EXTENSIONS, expectedFrames, framePath, normalizeSpriteConfig, packRects, trimBounds } from "./pack.js";
import { downscaleRGBA } from "./downscale.js";

const sha = (...parts) => {
    const hash = crypto.createHash("sha256");
    for (const part of parts) hash.update(part);
    return hash.digest("hex");
};

const subfolders = (dir) => fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

/** Image files below a sprite folder, as paths relative to it with forward slashes. */
function imageFiles(dir, prefix = "") {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const relative = prefix + entry.name;
        if (entry.isDirectory()) out.push(...imageFiles(path.join(dir, entry.name), `${relative}/`));
        else if (FRAME_EXTENSIONS.includes(path.extname(entry.name).toLowerCase())) out.push(relative);
    }
    return out;
}

/**
 * Legacy shadow edge fade fallback (GV138): until a unit or building has its
 * own separate `sheet.shadow.png`, fade dark semi-transparent shadow pixels
 * smoothly over the last `fadePx` pixels at the frame border so no hard
 * straight cut appears. Solid hulls, outlines (alpha >= 180) and bright pixels
 * are untouched.
 */
export function fadeEdgeShadows(data, width, height, fadePx = 8) {
    if (!fadePx || fadePx <= 0 || width <= 0 || height <= 0) return data;
    let out = null;
    for (let y = 0; y < height; y++) {
        const dy = Math.min(y, height - 1 - y);
        const inY = dy < fadePx;
        for (let x = 0; x < width; x++) {
            const dx = Math.min(x, width - 1 - x);
            const dist = inY ? Math.min(dx, dy) : dx;
            if (dist >= fadePx) continue;
            const i = (y * width + x) * 4;
            const a = data[i + 3];
            if (a === 0 || a >= 180) continue;
            if (data[i] > 24 || data[i + 1] > 24 || data[i + 2] > 24) continue;
            if (!out) out = new Uint8ClampedArray(data);
            const t = dist / fadePx;
            const smooth = t * t * (3 - 2 * t);
            out[i + 3] = Math.round(a * smooth);
        }
    }
    return out || data;
}

/**
 * Returns `render(frame, layer) -> canvas` for a sprite folder, backed by its
 * draw.js or by its PNG/SVG frames. Problems are added to `errors`.
 */
async function frameRenderer(dir, config, importModule, errors) {
    const [width, height] = config.size;
    const layers = ["base"];
    if (config.team) layers.push("team");
    if (config.shadow) layers.push("shadow");
    const sizeOf = (layer) => (layer === "shadow" ? config.shadowSize : [width, height]);
    const drawFile = path.join(dir, "draw.js");

    if (fs.existsSync(drawFile)) {
        const { drawFrame } = await importModule(drawFile);
        if (typeof drawFrame !== "function") {
            errors.push("draw.js must export a drawFrame(ctx, info) function");
            return null;
        }
        return async ({ animation, facing, frame }, layer) => {
            const [lw, lh] = sizeOf(layer);
            const canvas = createCanvas(lw, lh);
            drawFrame(canvas.getContext("2d"), {
                layer, animation, facing, frame, width: lw, height: lh,
                facings: config.facings,
                frames: config.animations[animation].frames,
                angle: (facing / config.facings) * Math.PI * 2
            });
            return canvas;
        };
    }

    const files = new Set(imageFiles(dir));
    const sources = new Map();
    for (const { animation, facing, frame } of expectedFrames(config)) {
        for (const layer of layers) {
            const suffix = layer === "team" ? ".team" : layer === "shadow" ? ".shadow" : "";
            const stem = framePath(animation, facing, frame) + suffix;
            const file = FRAME_EXTENSIONS.map((ext) => stem + ext).find((name) => files.has(name));
            if (!file) errors.push(`missing frame ${stem}.png (or .svg)`);
            else {
                sources.set(stem, file);
                files.delete(file);
            }
        }
    }
    for (const extra of files) errors.push(`unexpected image ${extra} (not a frame named in sprite.json)`);

    return async ({ animation, facing, frame }, layer) => {
        const [lw, lh] = sizeOf(layer);
        const suffix = layer === "team" ? ".team" : layer === "shadow" ? ".shadow" : "";
        const file = sources.get(framePath(animation, facing, frame) + suffix);
        const image = await loadImage(path.join(dir, file));
        if (image.width !== lw || image.height !== lh) {
            throw new Error(`${file} is ${image.width}x${image.height}, sprite.json says ${lw}x${lh}`);
        }
        const canvas = createCanvas(lw, lh);
        canvas.getContext("2d").drawImage(image, 0, 0);
        image.src = Buffer.alloc(0);
        return canvas;
    };
}

/** RGBA of a part of RGBA pixels. */
function cutPixels(data, width, { x, y, width: cutWidth, height: cutHeight }) {
    const out = new Uint8ClampedArray(cutWidth * cutHeight * 4);
    for (let row = 0; row < cutHeight; row++) {
        const from = ((y + row) * width + x) * 4;
        out.set(data.subarray(from, from + cutWidth * 4), row * cutWidth * 4);
    }
    return out;
}

/** RGBA with its outermost pixels repeated once more on every side. */
export function extrude(data, width, height) {
    const outWidth = width + 2;
    const out = new Uint8ClampedArray(outWidth * (height + 2) * 4);
    for (let y = -1; y <= height; y++) {
        const from = Math.min(height - 1, Math.max(0, y)) * width * 4;
        const row = (y + 1) * outWidth * 4;
        out.set(data.subarray(from, from + width * 4), row + 4);
        out.set(data.subarray(from, from + 4), row);
        out.set(data.subarray(from + (width - 1) * 4, from + width * 4), row + (width + 1) * 4);
    }
    return out;
}

/** Collects trimmed frames for one bundle of pages; identical pixels are stored once. */
class FrameStore {
    /** @param {Array} manifestFrames list of all bundles together, in which each new frame takes a place */
    constructor(manifestFrames) {
        this.manifestFrames = manifestFrames;
        this.rects = [];
        this.rectByHash = new Map();
        this.frames = [];
        this.frameByKey = new Map();
    }

    /**
     * @param {Uint8ClampedArray} data RGBA, `width` x `height` of them at `x`, `y` in the frame (a smaller copy gives a part)
     * @returns {number} index into the manifest's frames
     */
    addPixels(data, width, height, x = 0, y = 0, kind = "") {
        const inBlock = trimBounds(data, width, height);
        // Only the part with a drawing is kept: whole frames of all the art together don't fit in 16 GB of memory.
        // Kept as plain pixels, not canvases, whose memory the garbage collector can't see and the system doesn't get back
        const pixels = cutPixels(data, width, inBlock);
        return this.place({ ...inBlock, x: inBlock.x + x, y: inBlock.y + y }, pixels, kind);
    }

    place(trim, pixels, kind = "") {
        const hash = sha(`${trim.width}x${trim.height}:`, pixels);
        if (!this.rectByHash.has(hash)) {
            this.rectByHash.set(hash, this.rects.length);
            this.rects.push({ width: trim.width, height: trim.height, pixels });
        }
        const rect = this.rectByHash.get(hash);
        const key = `${kind}:${rect}:${trim.x}:${trim.y}`;
        if (!this.frameByKey.has(key)) {
            const index = this.manifestFrames.push(null) - 1;
            this.frameByKey.set(key, index);
            this.frames.push({ index, rect, x: trim.x, y: trim.y });
        }
        return this.frameByKey.get(key);
    }
}

/** The one set there is without picture sets: every picture at full size, in the atlas folder itself. */
export const FULL_SIZE_SET = Object.freeze({ id: "ultra", folder: "", scaleFor: () => 1, stepFor: () => 1 });

/** Manifest entry of one sprite in one set; frame lists are filled in while its bundles are packed. */
function spriteEntry(group, config, scale, stepFor) {
    const animations = {};
    for (const [name, { fps, loop, frames }] of Object.entries(config.animations)) {
        const step = stepFor(group, name, frames);
        const kept = Math.ceil(frames / step);
        const perFacing = () => Array.from({ length: config.facings }, () => new Array(kept).fill(null));
        // Fewer pictures of a run take as long: each is shown longer
        animations[name] = { fps: fps / step, loop, frames: perFacing() };
        if (config.team) animations[name].team = perFacing();
        if (config.shadow) animations[name].shadow = perFacing();
    }
    const density = config.density !== undefined || scale !== 1 ? (config.density ?? 1) * scale : undefined;
    return {
        group,
        size: config.size,
        anchor: config.anchor,
        facings: config.facings,
        ...(config.shadow ? {
            shadowSize: config.shadowSize,
            shadowAnchor: config.shadowAnchor,
            shadowScale: config.shadowScale
        } : {}),
        ...(config.facingIds !== undefined ? { facingIds: config.facingIds } : {}),
        ...(config.doors !== undefined ? { doors: config.doors } : {}),
        ...(density !== undefined ? { density } : {}),
        ...(config.displayScale !== undefined ? { displayScale: config.displayScale } : {}),
        ...(config.sizeFactor !== undefined ? { sizeFactor: config.sizeFactor } : {}),
        ...(config.bogieSpacingPx !== undefined ? { bogieSpacingPx: config.bogieSpacingPx } : {}),
        ...(config.couplerPx !== undefined ? { couplerPx: config.couplerPx } : {}),
        ...(config.turretPivot !== undefined ? { turretPivot: config.turretPivot } : {}),
        ...(config.placeholder ? { placeholder: true } : {}),
        // Pictures of this set are this share of `size`; the game draws them over the same ground (atlasManifest.frameGeometry)
        ...(scale !== 1 ? { pictureScale: scale } : {}),
        animations
    };
}

/**
 * Pack every sprite under `artDir` (art/<group>/<sprite-id>/sprite.json) into
 * atlas pages plus one manifest in `outDir`, which is replaced only when all went well.
 * With several picture `sets`, each gets its own pages and manifest in its folder
 * below `outDir`, with every frame scaled by itself before packing (P06).
 *
 * One bundle is drawn, packed and written at a time, so memory holds one bundle's
 * pictures, not all of them.
 *
 * @param {object} options
 * @param {Object<string, Set<string>>} [options.knownIds] allowed sprite ids per group; unlisted groups accept any id
 * @param {(file: string) => Promise<object>} options.importModule loads a draw.js
 * @param {(group: string, id: string) => string} [options.bundleFor] names the pages a sprite goes on, so that sprites
 *     loaded together share pages and no others; by default a group shares its pages
 * @param {Array<{id: string, folder: string, scaleFor: Function, stepFor: Function}>} [options.sets] picture sets:
 *     `scaleFor(config, group)` is the share of width and height kept, `stepFor(group, animation, frames)` keeps every nth picture
 * @returns {Promise<{manifest: object, report: object, sets: Array<{id: string, manifest: object, report: object}>}>}
 *     `manifest` and `report` are those of the first set
 */
export async function buildAtlases({
    artDir, outDir, importModule, knownIds = {}, bundleFor = (group) => group,
    bundleForFrame = (group, id, _frame) => bundleFor(group, id), excludeGroups = [],
    maxSize = 2048, padding = 2, sets = [FULL_SIZE_SET]
}) {
    const errors = [];
    const excluded = new Set(excludeGroups);
    const outputs = sets.map((set) => ({
        set,
        manifest: { version: 1, ...(set.folder ? { pictureSet: set.id } : {}), pages: [], frames: [], sprites: {} },
        report: { sprites: [], pages: [], manifestBytes: 0, totalBytes: 0, textureBytes: 0 }
    }));

    // First every sprite.json: problems show before anything is drawn, and each bundle knows its frames
    const work = new Map(); // bundle -> [{ group, id, render, config, frame, scales, entries }]
    const ids = new Set();
    for (const group of fs.existsSync(artDir) ? subfolders(artDir).filter((name) => !excluded.has(name)) : []) {
        for (const id of subfolders(path.join(artDir, group))) {
            const dir = path.join(artDir, group, id);
            const fail = (message) => errors.push(`${group}/${id}: ${message}`);
            if (knownIds[group] && !knownIds[group].has(id)) {
                fail("id is not a known sprite id (see spriteIdFor in src/data/gameData.js)");
                continue;
            }
            if (ids.has(id)) {
                fail("the same id is already used in another group");
                continue;
            }
            ids.add(id);
            try {
                const file = path.join(dir, "sprite.json");
                if (!fs.existsSync(file)) throw new Error("sprite.json is missing");
                const { config, errors: problems } = normalizeSpriteConfig(JSON.parse(fs.readFileSync(file, "utf8")));
                const render = problems.length === 0 && await frameRenderer(dir, config, importModule, problems);
                if (problems.length > 0) {
                    problems.forEach(fail);
                    continue;
                }
                const scales = outputs.map(({ set }) => set.scaleFor(config, group));
                const entries = outputs.map(({ set, manifest }, i) => {
                    manifest.sprites[id] = spriteEntry(group, config, scales[i], set.stepFor);
                    return manifest.sprites[id];
                });
                const expected = expectedFrames(config);
                for (const frame of expected) {
                    const bundle = bundleForFrame(group, id, frame);
                    if (!work.has(bundle)) work.set(bundle, []);
                    work.get(bundle).push({ group, id, render, config, frame, scales, entries });
                }
                for (const { report } of outputs) report.sprites.push({ id, group, frames: expected.length, placeholder: config.placeholder });
            } catch (error) {
                fail(error.message);
            }
        }
    }
    if (errors.length > 0) {
        // Draw the rest too, only to name every problem at once (a picture of the wrong size shows only when drawn)
        for (const tasks of work.values()) {
            for (const { group, id, render, config, frame } of tasks) {
                try {
                    const layers = ["base"];
                    if (config.team) layers.push("team");
                    if (config.shadow) layers.push("shadow");
                    for (const layer of layers) {
                        const canvas = await render(frame, layer);
                        canvas.width = 0;
                        canvas.height = 0;
                    }
                } catch (error) {
                    errors.push(`${group}/${id}: ${error.message}`);
                }
            }
        }
        throw new Error(`Atlas build failed:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
    }

    const building = `${outDir}.building`;
    fs.rmSync(building, { recursive: true, force: true });
    const folderOf = ({ set }) => path.join(building, set.folder);
    for (const output of outputs) fs.mkdirSync(folderOf(output), { recursive: true });

    try {
        for (const [bundle, tasks] of work) {
            const stores = outputs.map(({ manifest }) => new FrameStore(manifest.frames));
            for (const { group, id, render, config, frame, scales, entries } of tasks) {
                try {
                    const layers = ["base"];
                    if (config.team) layers.push("team");
                    if (config.shadow) layers.push("shadow");
                    for (const layer of layers) {
                        const canvas = await render(frame, layer);
                        const { width, height } = canvas;
                        let data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
                        // Gives the pixels back at once; the garbage collector sees too little of them to hurry
                        canvas.width = 0;
                        canvas.height = 0;
                        // GV138 fallback: fade legacy in-sheet shadows smoothly over the last 8 px at the frame edge
                        if (layer === "base" && !config.shadow && (group === "units" || group === "buildings")) {
                            data = fadeEdgeShadows(data, width, height, 8);
                        }
                        const drawn = trimBounds(data, width, height);
                        const layerKey = layer === "team" ? "team" : layer === "shadow" ? "shadow" : "frames";
                        const kind = layer === "shadow" ? "shadow" : "";
                        const place = (i, index) => {
                            const animation = entries[i].animations[frame.animation];
                            const step = outputs[i].set.stepFor(group, frame.animation, config.animations[frame.animation].frames);
                            animation[layerKey][frame.facing][frame.frame / step] = index;
                        };
                        outputs.forEach(({ set }, i) => {
                            const step = set.stepFor(group, frame.animation, config.animations[frame.animation].frames);
                            if (frame.frame % step !== 0) return;
                            if (scales[i] === 1) {
                                place(i, stores[i].addPixels(data, width, height, 0, 0, kind));
                                return;
                            }
                            const copy = downscaleRGBA(data, width, height, scales[i], drawn);
                            place(i, stores[i].addPixels(copy.data, copy.width, copy.height, copy.x, copy.y, kind));
                        });
                    }
                } catch (error) {
                    errors.push(`${group}/${id}: ${error.message}`);
                }
            }
            if (errors.length > 0) continue;
            outputs.forEach((output, i) => {
                const { manifest, report } = output;
                const store = stores[i];
                const pageOffset = manifest.pages.length;
                const { placements, pages } = packRects(store.rects, { maxSize, padding });
                pages.forEach(({ width, height }, index) => {
                    const canvas = createCanvas(width, height);
                    const ctx = canvas.getContext("2d");
                    store.rects.forEach(({ width: rectWidth, height: rectHeight, pixels }, r) => {
                        const at = placements[r];
                        if (at.page !== index) return;
                        // One more pixel of its own edge all round, in the padding: a picture drawn larger than it is stored
                        // (a smaller set, or a zoom) reads its own edge there and not the gap, so ground tiles show no seams
                        const edge = padding >= 2 ? 1 : 0;
                        const image = ctx.createImageData(rectWidth + 2 * edge, rectHeight + 2 * edge);
                        image.data.set(edge ? extrude(pixels, rectWidth, rectHeight) : pixels);
                        ctx.putImageData(image, at.x - edge, at.y - edge);
                    });
                    const png = canvas.toBuffer("image/png");
                    canvas.width = 0;
                    canvas.height = 0;
                    // Content hash in the name: the web server caches images for a long time.
                    const image = `${bundle}-${index}-${sha(png).slice(0, 8)}.png`;
                    fs.writeFileSync(path.join(folderOf(output), image), png);
                    manifest.pages.push({ image, width, height });
                    report.pages.push({ image, width, height, bytes: png.length });
                    report.textureBytes += width * height * 4;
                    report.totalBytes += png.length;
                });
                for (const { index, rect, x, y } of store.frames) {
                    const at = placements[rect];
                    const { width, height } = store.rects[rect];
                    // [page, x, y, width, height, offset inside the untrimmed frame x, y]
                    manifest.frames[index] = [pageOffset + at.page, at.x, at.y, width, height, x, y];
                }
            });
            if (process.env.ATLAS_PROGRESS) {
                const mb = (bytes) => Math.round(bytes / 1048576);
                const { rss, heapUsed, external } = process.memoryUsage();
                console.log(`${bundle}: ${tasks.length} frames, ${mb(rss)} MB in use (${mb(heapUsed)} MB scripts, ${mb(external)} MB buffers)`);
            }
        }
        if (errors.length > 0) {
            throw new Error(`Atlas build failed:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
        }
        for (const output of outputs) {
            const json = Buffer.from(JSON.stringify(output.manifest));
            fs.writeFileSync(path.join(folderOf(output), "manifest.json"), json);
            output.report.manifestBytes = json.length;
            output.report.totalBytes += json.length;
        }
    } catch (error) {
        fs.rmSync(building, { recursive: true, force: true });
        throw error;
    }

    fs.rmSync(outDir, { recursive: true, force: true });
    fs.renameSync(building, outDir);
    const [first] = outputs;
    return {
        manifest: first.manifest,
        report: first.report,
        sets: outputs.map(({ set, manifest, report }) => ({ id: set.id, manifest, report }))
    };
}
