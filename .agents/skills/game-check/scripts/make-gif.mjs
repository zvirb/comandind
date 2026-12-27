#!/usr/bin/env node
// Encodes a sequence of PNG images into an animated GIF89a using only `canvas` (no ffmpeg/ImageMagick needed).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `make-gif: encode PNG frames into an animated GIF89a.

Usage: node .agents/skills/game-check/scripts/make-gif.mjs --out <file.gif> [options] <frame1.png frame2.png ...>

Options:
  --out <path>     output GIF file path (required)
  --delay <ms>     delay between frames in milliseconds (default: 120)
  --width <px>     optional output width; height scales proportionally
  --loop <n>       loop count, 0 for infinite (default: 0)
  --help

Uses the repo's \`canvas\` devDependency with median-cut 256-colour quantization and LZW compression.
Exit codes: 0 done, 2 invalid arguments or missing dependency.`;

const REPO_ROOT = resolve(join(dirname(fileURLToPath(import.meta.url)), "../../../.."));
const require = createRequire(join(REPO_ROOT, "package.json"));

function fail(message) {
    console.error(JSON.stringify({ status: "error", reason: message }));
    process.exit(2);
}

function parseCli() {
    let parsed;
    try {
        parsed = parseArgs({
            allowPositionals: true,
            options: {
                out: { type: "string" },
                delay: { type: "string", default: "120" },
                width: { type: "string" },
                loop: { type: "string", default: "0" },
                help: { type: "boolean", default: false }
            }
        });
    } catch (error) {
        fail(`${error.message}. See --help.`);
    }
    if (parsed.values.help) {
        console.log(HELP);
        process.exit(0);
    }
    const { values, positionals } = parsed;
    if (!values.out) fail("--out <file.gif> is required. See --help.");
    if (positionals.length === 0) fail("Provide at least one PNG frame. See --help.");
    for (const file of positionals) {
        if (!existsSync(file)) fail(`Frame not found: ${file}`);
    }
    const delayMs = Math.max(20, Math.round(Number(values.delay) || 120));
    const width = values.width ? Math.max(1, Math.round(Number(values.width))) : null;
    const loop = Math.max(0, Math.round(Number(values.loop) || 0));
    return { out: resolve(values.out), delayMs, width, loop, frames: positionals.map((f) => resolve(f)) };
}

function buildMedianCutPalette(frameDataList, maxColors = 256) {
    const samples = [];
    const totalPixels = frameDataList.reduce((sum, d) => sum + d.length / 4, 0);
    const stride = Math.max(1, Math.floor(totalPixels / 45000));
    for (const data of frameDataList) {
        for (let i = 0; i < data.length; i += 4 * stride) {
            samples.push([data[i], data[i + 1], data[i + 2]]);
        }
    }
    if (samples.length === 0) return [[0, 0, 0]];

    const boxes = [samples];
    while (boxes.length < maxColors) {
        let splitIdx = -1;
        let maxRange = 0;
        let splitChannel = 0;
        for (let b = 0; b < boxes.length; b++) {
            const box = boxes[b];
            if (box.length < 2) continue;
            let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
            for (const p of box) {
                if (p[0] < minR) minR = p[0]; if (p[0] > maxR) maxR = p[0];
                if (p[1] < minG) minG = p[1]; if (p[1] > maxG) maxG = p[1];
                if (p[2] < minB) minB = p[2]; if (p[2] > maxB) maxB = p[2];
            }
            const rRange = maxR - minR;
            const gRange = maxG - minG;
            const bRange = maxB - minB;
            const range = Math.max(rRange, gRange, bRange);
            if (range > maxRange) {
                maxRange = range;
                splitIdx = b;
                splitChannel = rRange >= gRange && rRange >= bRange ? 0 : (gRange >= bRange ? 1 : 2);
            }
        }
        if (splitIdx === -1 || maxRange === 0) break;
        const box = boxes.splice(splitIdx, 1)[0];
        box.sort((a, b) => a[splitChannel] - b[splitChannel]);
        const mid = box.length >> 1;
        boxes.push(box.slice(0, mid), box.slice(mid));
    }

    const palette = boxes.map((box) => {
        let r = 0, g = 0, b = 0;
        for (const p of box) {
            r += p[0]; g += p[1]; b += p[2];
        }
        const n = box.length || 1;
        return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    });
    while (palette.length < 256) palette.push([0, 0, 0]);
    return palette;
}

function quantizeFrame(rgba, palette, cache) {
    const out = new Uint8Array(rgba.length / 4);
    for (let i = 0, px = 0; i < rgba.length; i += 4, px++) {
        const r = rgba[i];
        const g = rgba[i + 1];
        const b = rgba[i + 2];
        const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        let idx = cache.get(key);
        if (idx === undefined) {
            let bestDist = Infinity;
            idx = 0;
            for (let p = 0; p < palette.length; p++) {
                const dr = r - palette[p][0];
                const dg = g - palette[p][1];
                const db = b - palette[p][2];
                const d = dr * dr * 2 + dg * dg * 4 + db * db;
                if (d < bestDist) {
                    bestDist = d;
                    idx = p;
                    if (d === 0) break;
                }
            }
            cache.set(key, idx);
        }
        out[px] = idx;
    }
    return out;
}

function lzwEncode(indices, minCodeSize = 8) {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    let dict = new Int32Array(4096 * 256).fill(-1);

    const bytes = [];
    let bitBuf = 0;
    let bitCount = 0;
    const emit = (code) => {
        bitBuf |= code << bitCount;
        bitCount += codeSize;
        while (bitCount >= 8) {
            bytes.push(bitBuf & 0xff);
            bitBuf >>= 8;
            bitCount -= 8;
        }
    };

    const resetDict = () => {
        dict.fill(-1);
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
    };

    emit(clearCode);
    if (indices.length > 0) {
        let prefix = indices[0];
        for (let i = 1; i < indices.length; i++) {
            const k = indices[i];
            const slot = (prefix << 8) | k;
            const hit = dict[slot];
            if (hit !== -1) {
                prefix = hit;
            } else {
                emit(prefix);
                if (nextCode < 4096) {
                    dict[slot] = nextCode;
                    if (nextCode === (1 << codeSize) && codeSize < 12) codeSize += 1;
                    nextCode += 1;
                } else {
                    emit(clearCode);
                    resetDict();
                }
                prefix = k;
            }
        }
        emit(prefix);
    }
    emit(eoiCode);
    if (bitCount > 0) bytes.push(bitBuf & 0xff);
    return bytes;
}

function pushU16(out, val) {
    out.push(val & 0xff, (val >> 8) & 0xff);
}

function writeSubBlocks(out, data) {
    for (let i = 0; i < data.length; i += 255) {
        const chunkLen = Math.min(255, data.length - i);
        out.push(chunkLen);
        for (let j = 0; j < chunkLen; j++) out.push(data[i + j]);
    }
    out.push(0);
}

async function main() {
    const opts = parseCli();
    let createCanvas, loadImage;
    try {
        ({ createCanvas, loadImage } = require("canvas"));
    } catch (error) {
        fail(`Could not load "canvas" from ${REPO_ROOT}: ${error.message}`);
    }

    const images = [];
    for (const file of opts.frames) {
        images.push(await loadImage(file));
    }
    const targetW = opts.width || images[0].width;
    const targetH = Math.max(1, Math.round((images[0].height / images[0].width) * targetW));
    const canvas = createCanvas(targetW, targetH);
    const ctx = canvas.getContext("2d");

    const frameRgba = [];
    for (const img of images) {
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        frameRgba.push(ctx.getImageData(0, 0, targetW, targetH).data);
    }

    const palette = buildMedianCutPalette(frameRgba, 256);
    const cache = new Map();
    const out = [];

    // Header: GIF89a
    out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
    // Logical Screen Descriptor
    pushU16(out, targetW);
    pushU16(out, targetH);
    out.push(0xf7, 0x00, 0x00); // Global Color Table flag + 256 colors (size=7)
    for (const [r, g, b] of palette) out.push(r, g, b);

    // NETSCAPE2.0 looping extension
    out.push(0x21, 0xff, 0x0b);
    for (const ch of "NETSCAPE2.0") out.push(ch.charCodeAt(0));
    out.push(0x03, 0x01);
    pushU16(out, opts.loop);
    out.push(0x00);

    const delayCs = Math.max(2, Math.round(opts.delayMs / 10));
    for (const rgba of frameRgba) {
        // Graphic Control Extension
        out.push(0x21, 0xf9, 0x04, 0x04);
        pushU16(out, delayCs);
        out.push(0x00, 0x00);

        // Image Descriptor
        out.push(0x2c);
        pushU16(out, 0);
        pushU16(out, 0);
        pushU16(out, targetW);
        pushU16(out, targetH);
        out.push(0x00);

        // LZW Image Data
        const indices = quantizeFrame(rgba, palette, cache);
        out.push(0x08); // min code size
        writeSubBlocks(out, lzwEncode(indices, 8));
    }

    out.push(0x3b); // Trailer
    mkdirSync(dirname(opts.out), { recursive: true });
    const buf = Buffer.from(out);
    writeFileSync(opts.out, buf);
    console.log(JSON.stringify({
        status: "ok",
        out: opts.out,
        width: targetW,
        height: targetH,
        frames: frameRgba.length,
        delayMs: delayCs * 10,
        bytes: buf.length
    }));
}

main().catch((error) => fail(error.message));
