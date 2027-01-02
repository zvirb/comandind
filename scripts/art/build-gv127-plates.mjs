#!/usr/bin/env node
/**
 * Reproducible plate builder for GV127 (Storyboard I painted oil-matte plates).
 *
 * Converts all 28 16:9 painted source images into high-quality WebP plates under
 * art/story/storyboard-1/plates/ and mirrors them byte-identically to
 * public/assets/story/storyboard-1/plates/. Also updates manifest.json in both
 * trees with `"plate": "plates/<slug>.webp"` while preserving GV10 `"file"` and
 * `"overlay"` references intact so CM08 and vector fallbacks keep working.
 *
 * Usage:
 *   node scripts/art/build-gv127-plates.mjs --source-dir <folder-with-28-jpgs> [--quality 92] [--size native|1920x1080]
 */

import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const BRIEFS_PATH = path.join(__dirname, "gv127-briefs.json");
const ART_DIR = path.join(ROOT, "art/story/storyboard-1");
const PUBLIC_DIR = path.join(ROOT, "public/assets/story/storyboard-1");

function parseArgs(argv) {
    const opts = { sourceDir: null, quality: 92, size: "native", method: 6 };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--source-dir") opts.sourceDir = argv[++i];
        else if (arg === "--quality") opts.quality = Number(argv[++i]);
        else if (arg === "--size") opts.size = argv[++i];
        else if (arg === "--method") opts.method = Number(argv[++i]);
        else if (arg === "--help" || arg === "-h") {
            console.log("Usage: node scripts/art/build-gv127-plates.mjs --source-dir <dir> [--quality 92] [--size native|1920x1080]");
            process.exit(0);
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    if (!opts.sourceDir) throw new Error("Missing required --source-dir <folder-with-28-jpgs>");
    if (!Number.isFinite(opts.quality) || opts.quality < 1 || opts.quality > 100) {
        throw new Error(`Invalid --quality: ${opts.quality}`);
    }
    return opts;
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
}

function updateManifest(dir, plateById) {
    const manifestPath = path.join(dir, "manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    for (const panel of manifest.panels) {
        const plate = plateById.get(panel.id);
        if (!plate) throw new Error(`Missing plate mapping for panel ${panel.id}`);
        panel.plate = plate;
    }
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

function main() {
    const opts = parseArgs(process.argv.slice(2));
    const briefs = JSON.parse(fs.readFileSync(BRIEFS_PATH, "utf8"));
    if (briefs.panels.length !== 28) {
        throw new Error(`Expected 28 panels in gv127-briefs.json, got ${briefs.panels.length}`);
    }

    const targetSize = opts.size === "native" ? null : opts.size.split("x").map(Number);
    if (targetSize && (targetSize.length !== 2 || targetSize.some((n) => !Number.isInteger(n) || n <= 0))) {
        throw new Error(`Invalid --size: ${opts.size}`);
    }

    const artPlatesDir = path.join(ART_DIR, "plates");
    const pubPlatesDir = path.join(PUBLIC_DIR, "plates");
    fs.mkdirSync(artPlatesDir, { recursive: true });
    fs.mkdirSync(pubPlatesDir, { recursive: true });

    const jobs = briefs.panels.map((panel) => {
        const src = path.join(opts.sourceDir, panel.sourceFile);
        if (!fs.existsSync(src)) {
            throw new Error(`Missing painted source for panel ${panel.id}: ${src}`);
        }
        const outName = path.basename(panel.plate);
        return {
            id: panel.id,
            src,
            artOut: path.join(artPlatesDir, outName),
            pubOut: path.join(pubPlatesDir, outName),
            plate: panel.plate
        };
    });

    const pyScript = `
import json, os, sys
from PIL import Image

payload = json.loads(sys.stdin.read())
target = payload["targetSize"]
quality = payload["quality"]
method = payload["method"]
results = []

for job in payload["jobs"]:
    with Image.open(job["src"]) as im:
        im = im.convert("RGB")
        w, h = im.size
        desired_ratio = 16.0 / 9.0
        cur_ratio = w / float(h)
        # Clean center-crop if slightly off 16:9; never stretch.
        if abs(cur_ratio - desired_ratio) > 0.002:
            if cur_ratio > desired_ratio:
                new_w = int(round(h * desired_ratio))
                left = (w - new_w) // 2
                im = im.crop((left, 0, left + new_w, h))
            else:
                new_h = int(round(w / desired_ratio))
                top = (h - new_h) // 2
                im = im.crop((0, top, w, top + new_h))
        if target:
            im = im.resize((target[0], target[1]), Image.Resampling.LANCZOS)
        out_w, out_h = im.size
        im.save(job["artOut"], format="WEBP", quality=quality, method=method)
    size = os.path.getsize(job["artOut"])
    results.append({"id": job["id"], "width": out_w, "height": out_h, "bytes": size})

print(json.dumps(results))
`;

    const stdout = execFileSync("python", ["-c", pyScript], {
        input: JSON.stringify({ targetSize, quality: opts.quality, method: opts.method, jobs }),
        encoding: "utf8",
        maxBuffer: 10 * 1024 * 1024
    });
    const results = JSON.parse(stdout);
    const plateById = new Map();
    let totalBytes = 0;

    for (let i = 0; i < jobs.length; i += 1) {
        const job = jobs[i];
        const info = results[i];
        fs.copyFileSync(job.artOut, job.pubOut);
        plateById.set(job.id, job.plate);
        totalBytes += info.bytes;
        console.log(`  ${job.id.padEnd(4)} -> ${job.plate.padEnd(24)} ${info.width}x${info.height}  ${formatBytes(info.bytes)}`);
    }

    updateManifest(ART_DIR, plateById);
    updateManifest(PUBLIC_DIR, plateById);

    console.log(`GV127 complete: ${jobs.length} WebP plates mirrored to art/ and public/ (${formatBytes(totalBytes)} total, q=${opts.quality}, size=${opts.size}).`);
}

main();
