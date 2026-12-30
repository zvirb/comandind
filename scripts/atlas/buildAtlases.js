import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createCanvas, loadImage } from "canvas";
import { FRAME_EXTENSIONS, expectedFrames, framePath, normalizeSpriteConfig, packRects, trimBounds } from "./pack.js";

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
 * Returns `render(frame, layer) -> canvas` for a sprite folder, backed by its
 * draw.js or by its PNG/SVG frames. Problems are added to `errors`.
 */
async function frameRenderer(dir, config, importModule, errors) {
    const [width, height] = config.size;
    const layers = config.team ? ["base", "team"] : ["base"];
    const drawFile = path.join(dir, "draw.js");

    if (fs.existsSync(drawFile)) {
        const { drawFrame } = await importModule(drawFile);
        if (typeof drawFrame !== "function") {
            errors.push("draw.js must export a drawFrame(ctx, info) function");
            return null;
        }
        return async ({ animation, facing, frame }, layer) => {
            const canvas = createCanvas(width, height);
            drawFrame(canvas.getContext("2d"), {
                layer, animation, facing, frame, width, height,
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
            const stem = framePath(animation, facing, frame) + (layer === "team" ? ".team" : "");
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
        const file = sources.get(framePath(animation, facing, frame) + (layer === "team" ? ".team" : ""));
        const image = await loadImage(path.join(dir, file));
        if (image.width !== width || image.height !== height) {
            throw new Error(`${file} is ${image.width}x${image.height}, sprite.json says ${width}x${height}`);
        }
        const canvas = createCanvas(width, height);
        canvas.getContext("2d").drawImage(image, 0, 0);
        image.src = Buffer.alloc(0);
        return canvas;
    };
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

    /** @returns {number} index into the manifest's frames */
    add(canvas) {
        const { width, height } = canvas;
        const trim = trimBounds(canvas.getContext("2d").getImageData(0, 0, width, height).data, width, height);
        const pixels = canvas.getContext("2d").getImageData(trim.x, trim.y, trim.width, trim.height).data;
        const hash = sha(`${trim.width}x${trim.height}:`, pixels);
        if (!this.rectByHash.has(hash)) {
            this.rectByHash.set(hash, this.rects.length);
            // Only the part with a drawing is kept: whole frames of all the art together don't fit in 16 GB of memory
            const cut = createCanvas(trim.width, trim.height);
            cut.getContext("2d").drawImage(canvas, trim.x, trim.y, trim.width, trim.height, 0, 0, trim.width, trim.height);
            this.rects.push({ width: trim.width, height: trim.height, canvas: cut });
        }
        const rect = this.rectByHash.get(hash);
        const key = `${rect}:${trim.x}:${trim.y}`;
        if (!this.frameByKey.has(key)) {
            const index = this.manifestFrames.push(null) - 1;
            this.frameByKey.set(key, index);
            this.frames.push({ index, rect, x: trim.x, y: trim.y });
        }
        // Gives the pixels back at once; the garbage collector sees too little of them to hurry
        canvas.width = 0;
        canvas.height = 0;
        return this.frameByKey.get(key);
    }
}

/**
 * Pack every sprite under `artDir` (art/<group>/<sprite-id>/sprite.json) into
 * atlas pages plus one manifest in `outDir`, which is emptied first.
 *
 * @param {object} options
 * @param {Object<string, Set<string>>} [options.knownIds] allowed sprite ids per group; unlisted groups accept any id
 * @param {(file: string) => Promise<object>} options.importModule loads a draw.js
 * @param {(group: string, id: string) => string} [options.bundleFor] names the pages a sprite goes on, so that sprites
 *     loaded together share pages and no others; by default a group shares its pages
 * @returns {Promise<{manifest: object, report: object}>}
 */
export async function buildAtlases({ artDir, outDir, importModule, knownIds = {}, bundleFor = (group) => group, bundleForFrame = (group, id, _frame) => bundleFor(group, id), maxSize = 2048, padding = 2 }) {
    const errors = [];
    const manifest = { version: 1, pages: [], frames: [], sprites: {} };
    const output = [];
    const report = { sprites: [], pages: [], manifestBytes: 0, totalBytes: 0, textureBytes: 0 };

    const stores = new Map(); // bundle -> FrameStore

    for (const group of fs.existsSync(artDir) ? subfolders(artDir) : []) {
        for (const id of subfolders(path.join(artDir, group))) {
            const dir = path.join(artDir, group, id);
            const fail = (message) => errors.push(`${group}/${id}: ${message}`);
            if (knownIds[group] && !knownIds[group].has(id)) {
                fail("id is not a known sprite id (see spriteIdFor in src/data/gameData.js)");
                continue;
            }
            if (manifest.sprites[id]) {
                fail("the same id is already used in another group");
                continue;
            }
            try {
                const file = path.join(dir, "sprite.json");
                if (!fs.existsSync(file)) throw new Error("sprite.json is missing");
                const { config, errors: problems } = normalizeSpriteConfig(JSON.parse(fs.readFileSync(file, "utf8")));
                const render = problems.length === 0 && await frameRenderer(dir, config, importModule, problems);
                if (problems.length > 0) {
                    problems.forEach(fail);
                    continue;
                }

                const animations = {};
                for (const [name, { fps, loop }] of Object.entries(config.animations)) {
                    const perFacing = () => Array.from({ length: config.facings }, () => []);
                    animations[name] = { fps, loop, frames: perFacing() };
                    if (config.team) animations[name].team = perFacing();
                }
                const expected = expectedFrames(config);
                for (const frame of expected) {
                    const frameBundle = bundleForFrame(group, id, frame);
                    if (!stores.has(frameBundle)) stores.set(frameBundle, new FrameStore(manifest.frames));
                    const store = stores.get(frameBundle);
                    const animation = animations[frame.animation];
                    animation.frames[frame.facing].push(store.add(await render(frame, "base")));
                    if (config.team) {
                        animation.team[frame.facing].push(store.add(await render(frame, "team")));
                    }
                }
                manifest.sprites[id] = {
                    group,
                    size: config.size,
                    anchor: config.anchor,
                    facings: config.facings,
                    ...(config.facingIds !== undefined ? { facingIds: config.facingIds } : {}),
                    ...(config.doors !== undefined ? { doors: config.doors } : {}),
                    ...(config.density !== undefined ? { density: config.density } : {}),
                    ...(config.displayScale !== undefined ? { displayScale: config.displayScale } : {}),
                    ...(config.sizeFactor !== undefined ? { sizeFactor: config.sizeFactor } : {}),
                    ...(config.turretPivot !== undefined ? { turretPivot: config.turretPivot } : {}),
                    ...(config.bogieSpacingPx !== undefined ? { bogieSpacingPx: config.bogieSpacingPx } : {}),
                    ...(config.couplerPx !== undefined ? { couplerPx: config.couplerPx } : {}),
                    ...(config.placeholder ? { placeholder: true } : {}),
                    animations
                };
                report.sprites.push({ id, group, frames: expected.length, placeholder: config.placeholder });
            } catch (error) {
                fail(error.message);
            }
        }
    }

    for (const [bundle, store] of errors.length > 0 ? [] : stores) {
        const pageOffset = manifest.pages.length;
        const { placements, pages } = packRects(store.rects, { maxSize, padding });
        pages.forEach(({ width, height }, index) => {
            const canvas = createCanvas(width, height);
            const ctx = canvas.getContext("2d");
            store.rects.forEach(({ canvas: source }, i) => {
                const at = placements[i];
                if (at.page !== index) return;
                ctx.drawImage(source, at.x, at.y);
            });
            const png = canvas.toBuffer("image/png");
            // Content hash in the name: the web server caches images for a long time.
            const image = `${bundle}-${index}-${sha(png).slice(0, 8)}.png`;
            output.push([image, png]);
            manifest.pages.push({ image, width, height });
            report.pages.push({ image, width, height, bytes: png.length });
            report.textureBytes += width * height * 4;
        });
        for (const { index, rect, x, y } of store.frames) {
            const at = placements[rect];
            const { width, height } = store.rects[rect];
            // [page, x, y, width, height, offset inside the untrimmed frame x, y]
            manifest.frames[index] = [pageOffset + at.page, at.x, at.y, width, height, x, y];
        }
    }

    if (errors.length > 0) {
        throw new Error(`Atlas build failed:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
    }

    const json = Buffer.from(JSON.stringify(manifest));
    output.push(["manifest.json", json]);
    report.manifestBytes = json.length;
    report.totalBytes = output.reduce((sum, [, data]) => sum + data.length, 0);

    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });
    for (const [name, data] of output) fs.writeFileSync(path.join(outDir, name), data);
    return { manifest, report };
}
