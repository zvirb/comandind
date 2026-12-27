#!/usr/bin/env node
/**
 * Reusable terrain tile seam auditor, 1x+4x diagnostic contact-sheet generator,
 * and before/after screenshot stitcher for `terrain-tile-fitting` skill.
 *
 * Uses repo `canvas` and `scripts/atlas/pack.js` (zero extra dependencies).
 * Writes outputs to explicit paths and prints concise JSON status.
 *
 * Exit codes: 0 pass, 1 seam/contract failure, 2 usage/runtime error.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { createCanvas, Image } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../../../../scripts/atlas/pack.js";
import {
    ALL_DIRECTIONS,
    CARDINAL_DIRECTIONS,
    CLIFF_TILE_SOCKETS,
    OPPOSITE_DIRECTION,
    QUARRY_RAMP_SOCKETS,
    WANG_MASK_SOCKETS,
    areCliffTilesCompatible,
    areQuarryRampTilesCompatible,
    areWangMasksCompatible,
    selectConnectingCliffTile,
    selectConnectingWangMask,
    validateAutotileGridSockets
} from "../../../../src/mapgen/tileSockets.js";
import { buildTransitionShowcaseMap } from "../../../../src/mapgen/AutoTiler.js";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const CLIMATES = ["temperate", "desert", "winter"];
const TILE = 48;
const CLIFF_SIZE = 64;
const CLIMATE_BG = {
    temperate: "#5a6648",
    desert: "#9a8562",
    winter: "#9fa8b0"
};

const ALL_TERRAIN_SPRITES = [
    ...CLIMATES.map((c) => `terrain-${c}`),
    ...CLIMATES.map((c) => `n-cliffs-${c}`),
    ...CLIMATES.map((c) => `n-quarry-${c}`),
    ...CLIMATES.map((c) => `changed-ground-${c}`),
    "ground-tracks"
];

const HELP = `check-tile-seams: audit terrain/cliff/quarry tile joins, verify neighbor sockets, query matching tiles, render 1x+4x contact sheets, or stitch before/after PNGs.

Usage:
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --all-terrain [--out report.json]
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --check-sockets [--out report.json]
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --match-cliff "north=c5,east=c10"
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --match-wang "north=12,east=9"
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --sprite n-cliffs-desert --sprite n-quarry-desert [--out report.json]
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --contact-sheet /tmp/seam-contact.png [--climate desert]
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --stitch /tmp/compare.png --pair "Before::/tmp/a.png::After::/tmp/b.png" [--pair ...]

Options:
  --sprite <id>            Sprite folder under art/shared/ (repeatable)
  --all-terrain            Audit all terrain-*, n-cliffs-*, n-quarry-*, changed-ground-*, and ground-tracks sprites (includes --check-sockets)
  --check-sockets          Audit symmetry of CLIFF_TILE_SOCKETS, WANG_MASK_SOCKETS, QUARRY_RAMP_SOCKETS, and showcase grid validation
  --match-cliff <spec>     Query best cliff tile matching comma-separated dir=tileId pairs (e.g. "north=c5,east=c10")
  --match-wang <spec>      Query best Wang mask (0..15) matching comma-separated dir=mask pairs (e.g. "north=12,east=9")
  --out <file.json>        Write full JSON audit report to disk
  --contact-sheet <png>    Render diagnostic 1x + 4x contact sheet of cliff & quarry joins
  --climate <name>         temperate, desert, or winter for --contact-sheet (default: desert)
  --stitch <png>           Stitch labeled side-by-side comparison PNG rows
  --pair <spec>            "Left Label::/path/left.png::Right Label::/path/right.png" (repeatable)
  --root <folder>          Repo root (default: checkout containing this script)
  --help                   Show this help text

Exit codes: 0 pass, 1 audit failure, 2 usage/input error.`;

const CLASSIC_BY_CODE = Object.freeze({
    59: "south",
    206: "north",
    157: "east",
    103: "west",
    70: "corner-nw",
    140: "corner-ne",
    35: "corner-sw",
    25: "corner-se"
});

function climateOf(spriteId) {
    for (const c of CLIMATES) {
        if (spriteId.endsWith(`-${c}`)) return c;
    }
    return "temperate";
}

function renderToCanvas(drawer, size, animation, frame, frames = 1) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    drawer(ctx, { animation, frame, frames, layer: "base", width: size, height: size });
    return canvas;
}

function renderData(drawer, size, animation, frame, frames = 1) {
    const c = renderToCanvas(drawer, size, animation, frame, frames);
    return c.getContext("2d").getImageData(0, 0, size, size).data;
}

function drawOn(ctx, drawer, size, animation, frame, frames, x, y) {
    ctx.drawImage(renderToCanvas(drawer, size, animation, frame, frames), x, y);
}

function lum(data, idx) {
    return 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
}

function borderDiffH(data, width, seamX, y0, y1) {
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y++) {
        const li = (y * width + (seamX - 1)) * 4;
        const ri = (y * width + seamX) * 4;
        sum += (Math.abs(data[li] - data[ri])
            + Math.abs(data[li + 1] - data[ri + 1])
            + Math.abs(data[li + 2] - data[ri + 2])) / 3;
        n++;
    }
    return sum / Math.max(1, n);
}

function borderDiffV(data, width, seamY, x0, x1) {
    let sum = 0;
    let n = 0;
    for (let x = x0; x < x1; x++) {
        const ti = ((seamY - 1) * width + x) * 4;
        const bi = (seamY * width + x) * 4;
        sum += (Math.abs(data[ti] - data[bi])
            + Math.abs(data[ti + 1] - data[bi + 1])
            + Math.abs(data[ti + 2] - data[bi + 2])) / 3;
        n++;
    }
    return sum / Math.max(1, n);
}

function edgeDiffH(leftData, rightData, size) {
    let sum = 0;
    for (let y = 0; y < size; y++) {
        const li = (y * size + (size - 1)) * 4;
        const ri = (y * size) * 4;
        sum += (Math.abs(leftData[li] - rightData[ri])
            + Math.abs(leftData[li + 1] - rightData[ri + 1])
            + Math.abs(leftData[li + 2] - rightData[ri + 2])) / 3;
    }
    return sum / size;
}

function edgeDiffV(topData, bottomData, size) {
    let sum = 0;
    for (let x = 0; x < size; x++) {
        const ti = ((size - 1) * size + x) * 4;
        const bi = x * 4;
        sum += (Math.abs(topData[ti] - bottomData[bi])
            + Math.abs(topData[ti + 1] - bottomData[bi + 1])
            + Math.abs(topData[ti + 2] - bottomData[bi + 2])) / 3;
    }
    return sum / size;
}

function maxBorderAlpha(data, size) {
    let max = 0;
    for (let i = 0; i < size; i++) {
        max = Math.max(
            max,
            data[i * 4 + 3],
            data[((size - 1) * size + i) * 4 + 3],
            data[(i * size) * 4 + 3],
            data[(i * size + (size - 1)) * 4 + 3]
        );
    }
    return max;
}

/** Check all 64 valid horizontal + 64 valid vertical pairs of a 16-corner-mask tile family. */
function checkWang128(getTileCanvas, bgStyle, bgCanvas = null, threshold = 6.0) {
    const paintBg = (ctx, w, h) => {
        if (bgCanvas) {
            for (let y = 0; y < h; y += TILE) {
                for (let x = 0; x < w; x += TILE) ctx.drawImage(bgCanvas, x, y);
            }
        } else {
            ctx.fillStyle = bgStyle;
            ctx.fillRect(0, 0, w, h);
        }
    };

    const hCanvas = createCanvas(TILE * 2, TILE);
    const hCtx = hCanvas.getContext("2d");
    const vCanvas = createCanvas(TILE, TILE * 2);
    const vCtx = vCanvas.getContext("2d");

    let maxH = 0;
    let worstH = null;
    let maxV = 0;
    let worstV = null;
    let hPairs = 0;
    let vPairs = 0;

    for (let a = 0; a < 16; a++) {
        const aTR = (a >> 1) & 1;
        const aBR = (a >> 2) & 1;
        const aBL = (a >> 3) & 1;
        const ca = getTileCanvas(a);
        for (let b = 0; b < 16; b++) {
            const bTL = b & 1;
            const bTR = (b >> 1) & 1;
            const bBL = (b >> 3) & 1;
            const cb = getTileCanvas(b);

            if (aTR === bTL && aBR === bBL) {
                hPairs++;
                hCtx.clearRect(0, 0, TILE * 2, TILE);
                paintBg(hCtx, TILE * 2, TILE);
                if (ca) hCtx.drawImage(ca, 0, 0);
                if (cb) hCtx.drawImage(cb, TILE, 0);
                const d = borderDiffH(hCtx.getImageData(0, 0, TILE * 2, TILE).data, TILE * 2, TILE, 0, TILE);
                if (d > maxH) {
                    maxH = d;
                    worstH = `m${a}->m${b}`;
                }
            }

            if (aBL === bTL && aBR === bTR) {
                vPairs++;
                vCtx.clearRect(0, 0, TILE, TILE * 2);
                paintBg(vCtx, TILE, TILE * 2);
                if (ca) vCtx.drawImage(ca, 0, 0);
                if (cb) vCtx.drawImage(cb, 0, TILE);
                const d = borderDiffV(vCtx.getImageData(0, 0, TILE, TILE * 2).data, TILE, TILE, 0, TILE);
                if (d > maxV) {
                    maxV = d;
                    worstV = `m${a}/m${b}`;
                }
            }
        }
    }

    return {
        ok: maxH < threshold && maxV < threshold,
        threshold,
        hPairs,
        vPairs,
        maxH: Number(maxH.toFixed(2)),
        worstH,
        maxV: Number(maxV.toFixed(2)),
        worstV
    };
}

function accumulateAlpha(alphaBuf, bufW, bufH, tileData, tileSize, ox, oy) {
    let maxAcc = 0;
    for (let y = 0; y < tileSize; y++) {
        const gy = oy + y;
        if (gy < 0 || gy >= bufH) continue;
        for (let x = 0; x < tileSize; x++) {
            const gx = ox + x;
            if (gx < 0 || gx >= bufW) continue;
            const a = tileData[(y * tileSize + x) * 4 + 3];
            const gi = gy * bufW + gx;
            alphaBuf[gi] += a;
            if (alphaBuf[gi] > maxAcc) maxAcc = alphaBuf[gi];
        }
    }
    return maxAcc;
}

function loadSpriteBundle(spriteId, root) {
    const dir = path.join(root, "art/shared", spriteId);
    const configPath = path.join(dir, "sprite.json");
    const drawPath = path.join(dir, "draw.js");
    if (!fs.existsSync(configPath) || !fs.existsSync(drawPath)) {
        throw new Error(`Missing sprite.json or draw.js for ${spriteId} in ${dir}`);
    }
    const rawConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    return { rawConfig, drawPath };
}

/**
 * Audit a single sprite in `art/shared/<spriteId>` for contract, determinism,
 * border alpha, periodic variant continuity, 128-pair Wang seams, multi-stage
 * ramp seams, and 8-neighbor skirted cliff joins.
 */
export async function auditSpriteSeams({
    spriteId,
    root = DEFAULT_ROOT,
    rawConfig = null,
    drawer = null
}) {
    let cfgRaw = rawConfig;
    let drawFn = drawer;
    if (!cfgRaw || !drawFn) {
        const loaded = loadSpriteBundle(spriteId, root);
        cfgRaw = cfgRaw || loaded.rawConfig;
        if (!drawFn) {
            const mod = await import(pathToFileURL(loaded.drawPath).href);
            drawFn = mod.drawFrame;
        }
    }

    const { config, errors: configErrors } = normalizeSpriteConfig(cfgRaw);
    const [w, h] = config.size;
    const isSquare = w === h;
    const failures = [];
    const checks = {};

    if (configErrors.length > 0) failures.push(`sprite.json errors: ${configErrors.join("; ")}`);
    const frames = expectedFrames(config);
    checks.frameCount = frames.length;

    const isOverlay = spriteId.startsWith("changed-ground-") || spriteId === "ground-tracks";
    const isSkirtedCliff = spriteId.startsWith("n-cliffs-") && w === CLIFF_SIZE && h === CLIFF_SIZE;
    const isQuarry = spriteId.startsWith("n-quarry-");
    const isTerrain = spriteId.startsWith("terrain-");

    // 1. Determinism + outer 1 px transparency where required
    let maxEdgeAlpha = 0;
    let nonDet = 0;
    for (const { animation, frame } of frames) {
        const total = config.animations[animation].frames;
        const a = renderData(drawFn, w, animation, frame, total);
        if (frame === 0) {
            const b = renderData(drawFn, w, animation, frame, total);
            if (!Buffer.from(a).equals(Buffer.from(b))) nonDet++;
        }
        if (isOverlay || isSkirtedCliff || animation.startsWith("seam-")) {
            const edge = isSquare ? maxBorderAlpha(a, w) : 0;
            if (edge > maxEdgeAlpha) maxEdgeAlpha = edge;
        }
    }
    checks.determinism = nonDet === 0;
    if (nonDet > 0) failures.push(`${nonDet} animation(s) rendered non-deterministically`);
    if (isOverlay || isSkirtedCliff) {
        checks.maxOuterBorderAlpha = maxEdgeAlpha;
        if (maxEdgeAlpha > 2) failures.push(`outer 1px border alpha ${maxEdgeAlpha} > 2`);
    }

    // 2. Periodic plain/floor variant seams
    const plainNames = isTerrain
        ? ["shore", "ground", "earth", "road"]
        : isQuarry
            ? ["bench-flat", "deep-floor"]
            : [];
    if (plainNames.length > 0) {
        let maxPlainDiff = 0;
        let worstPlain = null;
        for (const name of plainNames) {
            const total = config.animations[name]?.frames ?? 0;
            if (total < 2) continue;
            const d0 = renderData(drawFn, w, name, 0, total);
            const d1 = renderData(drawFn, w, name, Math.min(2, total - 1), total);
            const dh = edgeDiffH(d0, d1, w);
            const dv = edgeDiffV(d0, d1, w);
            const d = Math.max(dh, dv);
            if (d > maxPlainDiff) {
                maxPlainDiff = d;
                worstPlain = `${name} (${dh >= dv ? "H" : "V"})`;
            }
        }
        checks.plainVariantMaxDiff = Number(maxPlainDiff.toFixed(2));
        checks.plainVariantWorst = worstPlain;
        if (maxPlainDiff >= 6.0) failures.push(`plain variant seam ${maxPlainDiff.toFixed(2)} >= 6.0 (${worstPlain})`);
    }

    // 3. Exhaustive 128-pair Wang edge checks
    if (isTerrain) {
        const pairs = ["water-shore", "shore-ground", "ground-earth", "earth-road"].filter((p) => config.animations[p]);
        const wang = {};
        for (const p of pairs) {
            const cache = Array.from({ length: 16 }, (_, m) => renderToCanvas(drawFn, TILE, p, m, 16));
            wang[p] = checkWang128((m) => cache[m], CLIMATE_BG[climateOf(spriteId)], null, 6.0);
            if (!wang[p].ok) failures.push(`${p} Wang seam failed (H=${wang[p].maxH} ${wang[p].worstH}, V=${wang[p].maxV} ${wang[p].worstV})`);
        }
        checks.wang = wang;
    }

    if (isQuarry && config.animations["bench-m1"]) {
        const benchCache = Array.from({ length: 16 }, (_, m) => {
            if (m === 0) return null;
            if (m === 15) return renderToCanvas(drawFn, TILE, "bench-flat", 0, config.animations["bench-flat"].frames);
            return renderToCanvas(drawFn, TILE, `bench-m${m}`, 0, config.animations[`bench-m${m}`].frames);
        });
        const deepCache = Array.from({ length: 16 }, (_, m) => {
            if (m === 0) return null;
            if (m === 15) return renderToCanvas(drawFn, TILE, "deep-floor", 0, config.animations["deep-floor"].frames);
            return renderToCanvas(drawFn, TILE, `deep-m${m}`, 0, config.animations[`deep-m${m}`].frames);
        });
        const benchFlat = benchCache[15];
        const benchWang = checkWang128((m) => benchCache[m], CLIMATE_BG[climateOf(spriteId)], null, 6.0);
        const deepWang = checkWang128((m) => deepCache[m], CLIMATE_BG[climateOf(spriteId)], benchFlat, 6.0);
        checks.wang = { bench: benchWang, deep: deepWang };
        if (!benchWang.ok) failures.push(`bench Wang seam failed (H=${benchWang.maxH} ${benchWang.worstH}, V=${benchWang.maxV} ${benchWang.worstV})`);
        if (!deepWang.ok) failures.push(`deep Wang seam failed (H=${deepWang.maxH} ${deepWang.worstH}, V=${deepWang.maxV} ${deepWang.worstV})`);

        // 4. Multi-stage ramp seams & feathering
        if (config.animations["ramp-north"]?.frames === 12) {
            const rc = createCanvas(TILE * 4, TILE * 3);
            const rCtx = rc.getContext("2d");
            rCtx.fillStyle = CLIMATE_BG[climateOf(spriteId)];
            rCtx.fillRect(0, 0, TILE * 4, TILE * 3);
            for (let stage = 0; stage < 3; stage++) {
                for (let lane = 0; lane < 4; lane++) {
                    drawOn(rCtx, drawFn, TILE, "ramp-north", stage * 4 + lane, 12, lane * TILE, stage * TILE);
                }
            }
            const rData = rCtx.getImageData(0, 0, TILE * 4, TILE * 3).data;
            const laneDiffs = [1, 2, 3].map((i) => borderDiffH(rData, TILE * 4, i * TILE, TILE, TILE * 2));
            const stageDiffs = [1, 2].map((i) => borderDiffV(rData, TILE * 4, i * TILE, TILE, TILE * 3));
            const maxLane = Math.max(...laneDiffs);
            const maxStage = Math.max(...stageDiffs);
            const m0 = renderData(drawFn, TILE, "ramp-north", 0, 12);
            const m3 = renderData(drawFn, TILE, "ramp-north", 3, 12);
            let mouthAlpha = 0;
            let flankAlpha = 0;
            for (let i = 0; i < TILE; i++) {
                mouthAlpha = Math.max(mouthAlpha, m0[i * 4 + 3]);
                flankAlpha = Math.max(flankAlpha, m0[(i * TILE) * 4 + 3], m3[(i * TILE + TILE - 1) * 4 + 3]);
            }
            checks.rampNorth = {
                maxLaneDiff: Number(maxLane.toFixed(2)),
                maxStageDiff: Number(maxStage.toFixed(2)),
                mouthAlpha,
                flankAlpha
            };
            if (maxLane >= 5.0) failures.push(`ramp-north inter-lane diff ${maxLane.toFixed(2)} >= 5.0`);
            if (maxStage >= 5.0) failures.push(`ramp-north inter-stage diff ${maxStage.toFixed(2)} >= 5.0`);
            if (mouthAlpha > 4) failures.push(`ramp-north mouth alpha ${mouthAlpha} > 4`);
            if (flankAlpha > 4) failures.push(`ramp-north outer flank alpha ${flankAlpha} > 4`);
        }
    }

    // 5. Unified 8-neighbor skirted cliff chains, zero overlap & overhang luminance check
    if (isSkirtedCliff) {
        const checkChain = (placements, junctions) => {
            const bufW = TILE * 3;
            const bufH = TILE * 3;
            const c = createCanvas(bufW, bufH);
            const ctx = c.getContext("2d");
            const acc = new Uint16Array(bufW * bufH);
            let maxAcc = 0;
            for (const [anim, f, tx, ty] of placements) {
                const total = config.animations[anim]?.frames ?? 1;
                const d = renderData(drawFn, CLIFF_SIZE, anim, f, total);
                const ox = tx * TILE - 8;
                const oy = ty * TILE - 8;
                maxAcc = Math.max(maxAcc, accumulateAlpha(acc, bufW, bufH, d, CLIFF_SIZE, ox, oy));
                drawOn(ctx, drawFn, CLIFF_SIZE, anim, f, total, ox, oy);
            }
            const img = ctx.getImageData(0, 0, bufW, bufH).data;
            let minSolid = 49;
            for (const [jx, jy] of junctions) {
                let solid = 0;
                for (let dy = -3; dy <= 3; dy++) {
                    for (let dx = -3; dx <= 3; dx++) {
                        if (img[((jy + dy) * bufW + (jx + dx)) * 4 + 3] >= 220) solid++;
                    }
                }
                if (solid < minSolid) minSolid = solid;
            }
            return { maxAcc, minSolid };
        };

        const nwse = checkChain([["c64", 0, 0, 0], ["c80", 0, 1, 1], ["c16", 0, 2, 2]], [[48, 48], [96, 96]]);
        const nesw = checkChain([["c128", 0, 2, 0], ["c160", 0, 1, 1], ["c32", 0, 0, 2]], [[96, 48], [48, 96]]);
        const southData = renderData(drawFn, CLIFF_SIZE, "south", 0, config.animations.south.frames);
        let lumSum = 0;
        let lumCount = 0;
        for (let i = 0; i < southData.length; i += 4) {
            if (southData[i + 3] > 200) {
                lumSum += lum(southData, i);
                lumCount++;
            }
        }
        const meanRockLum = lumCount > 0 ? lumSum / lumCount : 0;

        const rc = createCanvas(TILE * 2, TILE);
        const rCtx = rc.getContext("2d");
        rCtx.fillStyle = CLIMATE_BG[climateOf(spriteId)];
        rCtx.fillRect(0, 0, TILE * 2, TILE);
        drawOn(rCtx, drawFn, CLIFF_SIZE, "south", 0, config.animations.south.frames, -8, -8);
        drawOn(rCtx, drawFn, CLIFF_SIZE, "ramp-south", 0, config.animations["ramp-south"].frames, TILE - 8, -8);
        const southRampDiff = borderDiffH(rCtx.getImageData(0, 0, TILE * 2, TILE).data, TILE * 2, TILE, 14, 42);

        const checkSocketComposite = (label, placements, checkPoints, seamChecks = []) => {
            const maxX = Math.max(...placements.map((p) => p[2])) + 1;
            const maxY = Math.max(...placements.map((p) => p[3])) + 1;
            const bufW = maxX * TILE;
            const bufH = maxY * TILE;
            const c = createCanvas(bufW, bufH);
            const ctx = c.getContext("2d");
            const acc = new Uint16Array(bufW * bufH);
            let maxAcc = 0;
            for (const [anim, f, tx, ty] of placements) {
                const total = config.animations[anim]?.frames ?? 1;
                const d = renderData(drawFn, CLIFF_SIZE, anim, f, total);
                const ox = tx * TILE - 8;
                const oy = ty * TILE - 8;
                maxAcc = Math.max(maxAcc, accumulateAlpha(acc, bufW, bufH, d, CLIFF_SIZE, ox, oy));
                drawOn(ctx, drawFn, CLIFF_SIZE, anim, f, total, ox, oy);
            }
            const img = ctx.getImageData(0, 0, bufW, bufH).data;
            let minSolid = 49;
            for (const [jx, jy] of checkPoints) {
                let solid = 0;
                for (let dy = -3; dy <= 3; dy++) {
                    for (let dx = -3; dx <= 3; dx++) {
                        if (img[((jy + dy) * bufW + (jx + dx)) * 4 + 3] >= 220) solid++;
                    }
                }
                if (solid < minSolid) minSolid = solid;
            }
            const compatOk = seamChecks.every(([a, dir, b]) => areCliffTilesCompatible(a, dir, b, { strictTopology: false }));
            return { label, ok: compatOk && maxAcc <= 255 && (checkPoints.length === 0 || minSolid >= 45), compatOk, maxAcc, minSolid };
        };

        const socketJoins = [
            checkSocketComposite("ridge-ns+ridge-ew", [["c5", 0, 0, 0], ["c3", 0, 0, 1], ["c10", 0, 1, 1]], [[24, 48], [48, 72]], [
                ["c3", "north", "c5"], ["c3", "east", "c10"]
            ]),
            checkSocketComposite("rim-south", [["corner-sw", 0, 0, 0], ["south", 0, 1, 0], ["ramp-south", 0, 2, 0], ["corner-se", 0, 3, 0]], [], [
                ["corner-sw", "east", "south"], ["south", "east", "ramp-south"], ["ramp-south", "east", "corner-se"]
            ]),
            checkSocketComposite("rim-west", [["corner-nw", 0, 0, 0], ["west", 0, 0, 1], ["corner-sw", 0, 0, 2]], [], [
                ["corner-nw", "south", "west"], ["west", "south", "corner-sw"]
            ]),
            checkSocketComposite("plateau-ew", [["west", 0, 0, 0], ["east", 0, 1, 0]], [], [
                ["west", "east", "east"]
            ]),
            checkSocketComposite("concave-c127", [["south", 0, 0, 0], ["c127", 0, 1, 0], ["west", 0, 1, 1]], [], [
                ["south", "east", "c127"], ["c127", "south", "west"]
            ])
        ];
        const badSocketJoins = socketJoins.filter((j) => !j.ok);

        checks.cliffs = {
            nwse,
            nesw,
            meanRockLum: Number(meanRockLum.toFixed(1)),
            southRampDiff: Number(southRampDiff.toFixed(2)),
            socketJoins
        };
        if (nwse.minSolid < 45 || nesw.minSolid < 45) failures.push(`diagonal cliff miter gap (nwse=${nwse.minSolid}, nesw=${nesw.minSolid})`);
        if (nwse.maxAcc > 255 || nesw.maxAcc > 255) failures.push(`diagonal cliff double-alpha overlap (nwse=${nwse.maxAcc}, nesw=${nesw.maxAcc})`);
        if (meanRockLum < 18) failures.push(`south cliff crushed dark (meanRockLum=${meanRockLum.toFixed(1)} < 18)`);
        if (southRampDiff >= 8.5) failures.push(`south <-> ramp-south flank diff ${southRampDiff.toFixed(2)} >= 8.5`);
        if (badSocketJoins.length > 0) failures.push(`socket join failure(s): ${badSocketJoins.map((j) => `${j.label}(compat=${j.compatOk},maxAcc=${j.maxAcc},minSolid=${j.minSolid})`).join(", ")}`);
    }

    return {
        spriteId,
        ok: failures.length === 0,
        failures,
        checks
    };
}

function cliffAnimAt(solidSet, x, y) {
    const has = (nx, ny) => solidSet.has(`${nx},${ny}`);
    const n = has(x, y - 1);
    const e = has(x + 1, y);
    const s = has(x, y + 1);
    const w = has(x - 1, y);
    const cNW = (n === w) && has(x - 1, y - 1) ? 1 : 0;
    const cNE = (n === e) && has(x + 1, y - 1) ? 1 : 0;
    const cSE = (s === e) && has(x + 1, y + 1) ? 1 : 0;
    const cSW = (s === w) && has(x - 1, y + 1) ? 1 : 0;
    const code = (n ? 1 : 0) | (e ? 2 : 0) | (s ? 4 : 0) | (w ? 8 : 0)
        | (cNW ? 16 : 0) | (cNE ? 32 : 0) | (cSE ? 64 : 0) | (cSW ? 128 : 0);
    return code === 255 ? null : (CLASSIC_BY_CODE[code] || `c${code}`);
}

/**
 * Render a diagnostic 1x + nearest-neighbor 4x seam contact sheet combining
 * 8-neighbor cliff joins and 16-corner-mask quarry joins for one climate.
 */
export async function renderSeamContactSheet({ outPath, climate = "desert", root = DEFAULT_ROOT }) {
    if (!CLIMATES.includes(climate)) throw new Error(`Unknown climate "${climate}"`);
    const load = async (id) => {
        const { rawConfig, drawPath } = loadSpriteBundle(id, root);
        const mod = await import(pathToFileURL(drawPath).href);
        return { config: normalizeSpriteConfig(rawConfig).config, draw: mod.drawFrame };
    };
    const [terrain, cliffs, quarry] = await Promise.all([
        load(`terrain-${climate}`),
        load(`n-cliffs-${climate}`),
        load(`n-quarry-${climate}`)
    ]);

    const cols = 10;
    const rows = 8;
    const scene = createCanvas(cols * TILE, rows * TILE);
    const ctx = scene.getContext("2d");
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            drawOn(ctx, terrain.draw, TILE, "ground", (x * 3 + y * 5) & 15, terrain.config.animations.ground.frames, x * TILE, y * TILE);
        }
    }

    // Closed plateau with ramp-south, 1-tile spur, NW-SE diagonal & NE-SW diagonal
    const solid = new Set();
    for (let x = 0; x <= 4; x++) {
        solid.add(`${x},0`);
        solid.add(`${x},1`);
    }
    solid.add("5,0"); // 1-tile spur off plateau
    solid.add("7,0"); solid.add("8,1"); solid.add("9,2"); // NW-SE diagonal
    solid.add("9,4"); solid.add("8,5"); solid.add("7,6"); // NE-SW diagonal
    for (const k of solid) {
        const [x, y] = k.split(",").map(Number);
        const anim = (x === 2 && y === 1) ? "ramp-south" : cliffAnimAt(solid, x, y);
        if (anim && cliffs.config.animations[anim]) {
            drawOn(ctx, cliffs.draw, CLIFF_SIZE, anim, 0, cliffs.config.animations[anim].frames, x * TILE - 8, y * TILE - 8);
        }
    }

    // Organic 16-corner-mask quarry with concave bends, 3-stage ramp, tapered haul-track, and seams
    const depth = new Map();
    for (let y = 4; y <= 7; y++) {
        for (let x = 0; x <= 6; x++) {
            if ((x === 0 || x === 6) && (y === 4 || y === 7)) continue;
            depth.set(`${x},${y}`, (x >= 1 && x <= 5 && y >= 5 && y <= 6) ? 2 : 1);
        }
    }
    const dAt = (x, y) => depth.get(`${x},${y}`) || 0;
    const cornerOf = (cx, cy, minD) => (
        dAt(cx - 1, cy - 1) >= minD && dAt(cx, cy - 1) >= minD && dAt(cx - 1, cy) >= minD && dAt(cx, cy) >= minD
    ) ? 1 : 0;
    const maskAt = (x, y, minD) => (
        cornerOf(x, y, minD) | (cornerOf(x + 1, y, minD) << 1) | (cornerOf(x + 1, y + 1, minD) << 2) | (cornerOf(x, y + 1, minD) << 3)
    );
    for (let y = 3; y <= 7; y++) {
        for (let x = 0; x <= 6; x++) {
            const bm = maskAt(x, y, 1);
            const dm = maskAt(x, y, 2);
            const v4 = (x * 7 + y * 13) & 3;
            if (dm === 15) drawOn(ctx, quarry.draw, TILE, "deep-floor", v4, 4, x * TILE, y * TILE);
            else {
                if (bm === 15) drawOn(ctx, quarry.draw, TILE, "bench-flat", v4, 4, x * TILE, y * TILE);
                else if (bm > 0) drawOn(ctx, quarry.draw, TILE, `bench-m${bm}`, v4 & 1, 2, x * TILE, y * TILE);
                if (dm > 0) drawOn(ctx, quarry.draw, TILE, `deep-m${dm}`, v4 & 1, 2, x * TILE, y * TILE);
            }
        }
    }
    drawOn(ctx, quarry.draw, TILE, "haul-track", 0, 4, 3 * TILE, 6 * TILE);
    drawOn(ctx, quarry.draw, TILE, "haul-track", 0, 4, 4 * TILE, 6 * TILE);
    for (let lane = 0; lane < 4; lane++) {
        drawOn(ctx, quarry.draw, TILE, "ramp-north", lane, 12, (2 + lane) * TILE, 3 * TILE);
        drawOn(ctx, quarry.draw, TILE, "ramp-north", 4 + lane, 12, (2 + lane) * TILE, 4 * TILE);
        drawOn(ctx, quarry.draw, TILE, "ramp-north", 8 + lane, 12, (2 + lane) * TILE, 5 * TILE);
    }
    drawOn(ctx, quarry.draw, TILE, "seam-steel-wall", 0, 6, Math.round(1 * TILE + 0.14 * TILE), Math.round(4 * TILE + 0.27 * TILE));
    drawOn(ctx, quarry.draw, TILE, "seam-copper-floor", 0, 6, 2 * TILE, 6 * TILE);
    drawOn(ctx, quarry.draw, TILE, "seam-concrete-floor", 2, 6, 5 * TILE, 6 * TILE);

    // Compose 1x full scene alongside 4x close-ups of cliff diagonal miter and quarry bend/ramp/seam
    const pad = 16;
    const head = 24;
    const out = createCanvas(scene.width + pad * 3 + 3 * TILE * 4, Math.max(scene.height, 2.5 * TILE * 4 + head + 2.2 * TILE * 4) + head + pad * 2);
    const oCtx = out.getContext("2d");
    oCtx.fillStyle = "#11161d";
    oCtx.fillRect(0, 0, out.width, out.height);
    oCtx.fillStyle = "#e2e8f0";
    oCtx.font = "bold 14px sans-serif";
    oCtx.fillText(`${climate} — 1x contact sheet (cliffs & 16-mask quarry)`, pad, pad + 16);
    oCtx.drawImage(scene, pad, pad + head);

    const zx = scene.width + pad * 2;
    oCtx.imageSmoothingEnabled = false;
    oCtx.fillText("4x zoom: quarry concave corner, 3-stage ramp & embedded steel seam", zx, pad + 16);
    oCtx.drawImage(scene, 0.5 * TILE, 3.0 * TILE, 3 * TILE, 2.5 * TILE, zx, pad + head, 3 * TILE * 4, 2.5 * TILE * 4);

    const zy2 = pad + head + 2.5 * TILE * 4 + pad;
    oCtx.fillText("4x zoom: diagonal 8-neighbor cliff miters (NW-SE)", zx, zy2 + 16);
    oCtx.drawImage(scene, 6.8 * TILE, 0, 3 * TILE, 2.2 * TILE, zx, zy2 + head, 3 * TILE * 4, 2.2 * TILE * 4);

    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, out.toBuffer("image/png"));
    return { outPath: path.resolve(outPath), climate, width: out.width, height: out.height };
}

function loadPng(filePath) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = fs.readFileSync(filePath);
    });
}

/** Stitch one or more labeled side-by-side before/after comparison PNG rows. */
export async function stitchComparison({ outPath, pairs }) {
    if (!Array.isArray(pairs) || pairs.length === 0) throw new Error("At least one --pair is required");
    const cw = 800;
    const ch = 450;
    const pad = 14;
    const head = 26;
    const canvas = createCanvas(cw * 2 + pad * 3, (ch + head) * pairs.length + pad * (pairs.length + 1));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#11161d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "bold 15px sans-serif";

    for (let r = 0; r < pairs.length; r++) {
        const [leftLabel, leftPath, rightLabel, rightPath] = pairs[r];
        const [lImg, rImg] = await Promise.all([loadPng(leftPath), loadPng(rightPath)]);
        const y = pad + r * (ch + head + pad);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(leftLabel, pad, y + 18);
        ctx.fillText(rightLabel, pad * 2 + cw, y + 18);
        ctx.drawImage(lImg, pad, y + head, cw, ch);
        ctx.drawImage(rImg, pad * 2 + cw, y + head, cw, ch);
    }

    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, canvas.toBuffer("image/png"));
    return { outPath: path.resolve(outPath), rows: pairs.length, width: canvas.width, height: canvas.height };
}

/** Audit symmetry of all cliff, Wang mask, and quarry ramp socket tables plus showcase grid validation. */
export function auditSocketSystem() {
    const failures = [];
    const cliffIds = Object.keys(CLIFF_TILE_SOCKETS);
    let cliffPairsChecked = 0;
    for (const a of cliffIds) {
        for (const b of cliffIds) {
            for (const dir of ALL_DIRECTIONS) {
                const opp = OPPOSITE_DIRECTION[dir];
                cliffPairsChecked++;
                if (areCliffTilesCompatible(a, dir, b, { strictTopology: true }) !== areCliffTilesCompatible(b, opp, a, { strictTopology: true })) {
                    failures.push(`CLIFF strict symmetry mismatch: ${a} ${dir} ${b}`);
                    break;
                }
                if (areCliffTilesCompatible(a, dir, b, { strictTopology: false }) !== areCliffTilesCompatible(b, opp, a, { strictTopology: false })) {
                    failures.push(`CLIFF loose symmetry mismatch: ${a} ${dir} ${b}`);
                    break;
                }
            }
            if (failures.length >= 10) break;
        }
        if (failures.length >= 10) break;
    }

    let wangPairsChecked = 0;
    for (let a = 0; a < WANG_MASK_SOCKETS.length; a++) {
        for (let b = 0; b < WANG_MASK_SOCKETS.length; b++) {
            for (const dir of ALL_DIRECTIONS) {
                wangPairsChecked++;
                if (areWangMasksCompatible(a, dir, b) !== areWangMasksCompatible(b, OPPOSITE_DIRECTION[dir], a)) {
                    failures.push(`WANG symmetry mismatch: m${a} ${dir} m${b}`);
                    break;
                }
            }
        }
    }

    const quarryIds = Object.keys(QUARRY_RAMP_SOCKETS);
    let quarryPairsChecked = 0;
    for (const a of quarryIds) {
        for (const b of quarryIds) {
            for (const dir of CARDINAL_DIRECTIONS) {
                quarryPairsChecked++;
                if (areQuarryRampTilesCompatible(a, dir, b) !== areQuarryRampTilesCompatible(b, OPPOSITE_DIRECTION[dir], a)) {
                    failures.push(`QUARRY symmetry mismatch: ${a} ${dir} ${b}`);
                    break;
                }
            }
            if (failures.length >= 20) break;
        }
        if (failures.length >= 20) break;
    }

    const showcaseCheck = validateAutotileGridSockets(buildTransitionShowcaseMap());
    if (!showcaseCheck.ok) {
        failures.push(`showcase grid validation failed with ${showcaseCheck.mismatches.length} mismatch(es)`);
    }

    return {
        ok: failures.length === 0,
        failures,
        cliffEntries: cliffIds.length,
        cliffPairsChecked,
        wangEntries: WANG_MASK_SOCKETS.length,
        wangPairsChecked,
        quarryEntries: quarryIds.length,
        quarryPairsChecked,
        showcaseCheckedEdges: showcaseCheck.checkedEdges
    };
}

function parseNeighborSpec(spec) {
    const out = {};
    for (const part of String(spec).split(",")) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const eq = trimmed.indexOf("=");
        if (eq <= 0 || eq === trimmed.length - 1) {
            throw new Error(`Invalid neighbor constraint "${trimmed}" (expected dir=value)`);
        }
        const dir = trimmed.slice(0, eq).trim().toLowerCase();
        const val = trimmed.slice(eq + 1).trim();
        if (!ALL_DIRECTIONS.includes(dir)) {
            throw new Error(`Unknown direction "${dir}" (expected one of: ${ALL_DIRECTIONS.join(", ")})`);
        }
        out[dir] = val;
    }
    if (Object.keys(out).length === 0) {
        throw new Error("Neighbor spec must contain at least one dir=value pair");
    }
    return out;
}

async function main() {
    let parsed;
    try {
        parsed = parseArgs({
            allowPositionals: false,
            options: {
                sprite: { type: "string", multiple: true, default: [] },
                "all-terrain": { type: "boolean", default: false },
                "check-sockets": { type: "boolean", default: false },
                "match-cliff": { type: "string" },
                "match-wang": { type: "string" },
                out: { type: "string" },
                "contact-sheet": { type: "string" },
                climate: { type: "string", default: "desert" },
                stitch: { type: "string" },
                pair: { type: "string", multiple: true, default: [] },
                root: { type: "string" },
                help: { type: "boolean", default: false }
            }
        });
    } catch (err) {
        console.error(`${err.message}\n\n${HELP}`);
        process.exit(2);
    }

    const opts = parsed.values;
    if (opts.help) {
        console.log(HELP);
        return;
    }

    const root = path.resolve(opts.root ?? DEFAULT_ROOT);
    const hasAudit = opts["all-terrain"] || opts.sprite.length > 0;
    const hasSockets = Boolean(opts["check-sockets"] || opts["all-terrain"]);
    const hasMatchCliff = Boolean(opts["match-cliff"]);
    const hasMatchWang = Boolean(opts["match-wang"]);
    const hasSheet = Boolean(opts["contact-sheet"]);
    const hasStitch = Boolean(opts.stitch);
    if (!hasAudit && !hasSockets && !hasMatchCliff && !hasMatchWang && !hasSheet && !hasStitch) {
        console.error(`Choose --all-terrain, --sprite, --check-sockets, --match-cliff, --match-wang, --contact-sheet, or --stitch.\n\n${HELP}`);
        process.exit(2);
    }

    const summary = {};
    let exitCode = 0;

    try {
        if (hasMatchCliff) {
            const constraints = parseNeighborSpec(opts["match-cliff"]);
            const pick = selectConnectingCliffTile(constraints);
            if (!pick) {
                summary.matchCliff = { selected: null, constraints, candidates: [] };
                exitCode = 1;
            } else {
                summary.matchCliff = {
                    selected: pick.id,
                    code: pick.code,
                    animation: pick.animation,
                    sockets: pick.sockets,
                    candidates: pick.candidates
                };
            }
        }

        if (hasMatchWang) {
            const constraints = parseNeighborSpec(opts["match-wang"]);
            const pick = selectConnectingWangMask(constraints);
            if (!pick) {
                summary.matchWang = { selected: null, constraints, candidates: [] };
                exitCode = 1;
            } else {
                const animName = (layer, m) => (m === 0 ? null : m === 15 ? (layer === "deep" ? "deep-floor" : "bench-flat") : `${layer}-m${m}`);
                summary.matchWang = {
                    selected: pick.mask,
                    animationExamples: { bench: animName("bench", pick.mask), deep: animName("deep", pick.mask) },
                    sockets: pick.sockets,
                    candidates: pick.candidates
                };
            }
        }

        if (hasAudit) {
            const ids = opts["all-terrain"] ? ALL_TERRAIN_SPRITES : opts.sprite;
            const results = [];
            for (const id of ids) {
                results.push(await auditSpriteSeams({ spriteId: id, root }));
            }
            const ok = results.every((r) => r.ok);
            const report = { ok, audited: results.length, failed: results.filter((r) => !r.ok).length, results };
            if (hasSockets) {
                report.sockets = auditSocketSystem();
                if (!report.sockets.ok) report.ok = false;
            }
            if (opts.out) {
                fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
                fs.writeFileSync(opts.out, `${JSON.stringify(report, null, 2)}\n`);
                summary.report = path.resolve(opts.out);
            }
            summary.audit = { ok, audited: report.audited, failed: report.failed, failures: results.filter((r) => !r.ok).map((r) => ({ spriteId: r.spriteId, failures: r.failures })) };
            if (!ok) exitCode = 1;
            if (report.sockets) {
                summary.sockets = report.sockets;
                if (!report.sockets.ok) exitCode = 1;
            }
        } else if (hasSockets) {
            const sockets = auditSocketSystem();
            if (opts.out) {
                fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
                fs.writeFileSync(opts.out, `${JSON.stringify({ ok: sockets.ok, sockets }, null, 2)}\n`);
                summary.report = path.resolve(opts.out);
            }
            summary.sockets = sockets;
            if (!sockets.ok) exitCode = 1;
        }

        if (hasSheet) {
            summary.contactSheet = await renderSeamContactSheet({
                outPath: opts["contact-sheet"],
                climate: opts.climate,
                root
            });
        }

        if (hasStitch) {
            const pairs = opts.pair.map((spec) => {
                const parts = spec.split("::");
                if (parts.length !== 4) throw new Error(`Invalid --pair "${spec}" (expected "Left::/a.png::Right::/b.png")`);
                return parts;
            });
            summary.stitch = await stitchComparison({ outPath: opts.stitch, pairs });
        }
    } catch (err) {
        console.error(JSON.stringify({ result: "error", reason: err.message }));
        process.exit(2);
    }

    console.log(JSON.stringify({ result: exitCode === 0 ? "pass" : "fail", ...summary }, null, 2));
    process.exit(exitCode);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    main();
}
