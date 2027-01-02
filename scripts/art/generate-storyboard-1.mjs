#!/usr/bin/env node
/**
 * Reproducible generator for Storyboard I (The First Cherenkovite War, 1947-1956).
 * Emits 28 canonical 16:9 SVG plates + animated theater-map/newsreel overlay SVGs + manifest.json
 * into both art/story/storyboard-1/ (canonical source) and public/assets/story/storyboard-1/ (runtime assets).
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { MOTIF_LABELS, PANELS, STORYBOARD_META } from "./storyboard-1-data.mjs";
import { buildOverlays } from "./storyboard-1-overlays.mjs";
import { SCENES_A } from "./storyboard-1-scenes-a.mjs";
import { SCENES_B } from "./storyboard-1-scenes-b.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const OUT_DIRS = [
    path.join(ROOT, "art/story/storyboard-1"),
    path.join(ROOT, "public/assets/story/storyboard-1")
];

const RENDERERS = { ...SCENES_A, ...SCENES_B };

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
}

function main() {
    if (PANELS.length !== 28) {
        throw new Error(`Expected 28 canonical panels, got ${PANELS.length}`);
    }
    const overlays = buildOverlays();
    const files = new Map();

    for (const panel of PANELS) {
        const render = RENDERERS[panel.id];
        if (typeof render !== "function") {
            throw new Error(`Missing SVG scene renderer for panel ${panel.id}`);
        }
        const svg = render(panel);
        files.set(`${panel.slug}.svg`, svg);
    }

    for (const [name, svg] of Object.entries(overlays)) {
        files.set(name, svg);
    }

    const manifest = {
        ...STORYBOARD_META,
        overlays: Object.keys(overlays),
        motifs: MOTIF_LABELS,
        panels: PANELS.map((p) => ({
            ...p,
            file: `${p.slug}.svg`
        }))
    };
    files.set("manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);

    let totalBytes = 0;
    for (const dir of OUT_DIRS) {
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        let dirBytes = 0;
        for (const [filename, contents] of files) {
            const buf = Buffer.from(contents, "utf8");
            fs.writeFileSync(path.join(dir, filename), buf);
            dirBytes += buf.length;
        }
        totalBytes = dirBytes;
        console.log(`Wrote ${files.size} files to ${path.relative(ROOT, dir)} (${formatBytes(dirBytes)})`);
    }

    console.log(`Storyboard I ready: ${PANELS.length} panels + ${Object.keys(overlays).length} animated overlays (${formatBytes(totalBytes)} per tree).`);
}

main();
