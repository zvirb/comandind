#!/usr/bin/env node
/**
 * Import downloaded gameplay music tracks into `public/assets/music/`,
 * regenerate `src/audio/music/recordedTracks.js`, and remove duplicates or
 * tracks already imported from the source folder.
 *
 * Usage:
 *   node scripts/audio/import-tracks.mjs [--from <dir>] [--sync-only] [--dry-run]
 */

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SUPPORTED_EXTENSIONS = new Set([".mp3", ".ogg", ".wav", ".m4a", ".flac", ".webm"]);
const SMALL_WORDS = new Set(["a", "an", "and", "at", "by", "for", "from", "in", "into", "of", "on", "or", "the", "to", "with"]);

const DEFAULT_MOODS = Object.freeze({
    // Menu / Briefing
    "iron-briefing": "menu",
    "blueglass-horizon": "menu",
    "latitude-zero": "menu",
    "sector-nine-briefing": "menu",
    // Calm / Building up
    "beyond-the-glass": "calm",
    "concrete-protocol": "calm",
    "diesel-yard-groove": "calm",
    "heavy-treads": "calm",
    "iron-under-the-noon": "calm",
    "mission-on-repeat": "calm",
    "sandline-patrol": "calm",
    "sector-five-operations": "calm",
    "strike-the-killing-belt": "calm",
    "switchboard-pulse": "calm",
    "the-dawn-offensive": "calm",
    "the-engine-stands-still": "calm",
    "the-sorting-desk": "calm",
    "what-do-we-become": "calm",
    "where-the-world-begins": "calm",
    // Skirmish / Fighting
    "alpine-calibration": "skirmish",
    "alpine-protocol": "skirmish",
    "armoured-column": "skirmish",
    "convoy-ambush": "skirmish",
    "gearbox-lockdown": "skirmish",
    "hardline-assembly": "skirmish",
    "heavy-ordnance": "skirmish",
    "metal-bleeds-into-sand": "skirmish",
    "orders-complete": "skirmish",
    "perfect-advance": "skirmish",
    "rivet-runner": "skirmish",
    "steel-tread-funk": "skirmish",
    "unstoppable-tread": "skirmish",
    // Climax / Great battle
    "cherenkov-overload": "climax",
    "final-siege": "climax",
    "iron-curtain-breach": "climax",
    "operational-crisis": "climax",
    "redline-barrage": "climax",
    "steel-on-impact": "climax",
    "steel-underfoot": "climax",
    "we-are-the-storm": "climax",
    // Endings (one-shot)
    "after-the-last-order": "victory",
    "banners-over-the-ridge": "victory",
    "ashes-of-the-command": "defeat",
    "sunset-at-the-outpost": "defeat"
});

const DEFAULT_LEVEL = 0.85;
const COPY_SUFFIX_RE = /\s+\(\d+\)$/;

function parseArgs(argv) {
    let fromDir = path.join(os.homedir(), "Downloads");
    let dryRun = false;
    let syncOnly = false;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--dry-run") {
            dryRun = true;
        } else if (arg === "--sync-only") {
            syncOnly = true;
        } else if (arg === "--from") {
            const value = argv[++i];
            if (!value) throw new Error("--from requires a directory path");
            fromDir = value;
        } else if (arg.startsWith("--from=")) {
            fromDir = arg.slice("--from=".length);
        } else if (arg === "--help" || arg === "-h") {
            console.log("Usage: node scripts/audio/import-tracks.mjs [--from <dir>] [--sync-only] [--dry-run]");
            process.exit(0);
        } else {
            throw new Error(`Unknown option: ${arg}`);
        }
    }
    return { fromDir: path.resolve(fromDir), dryRun, syncOnly };
}

function sha256(filePath) {
    const hash = crypto.createHash("sha256");
    hash.update(fs.readFileSync(filePath));
    return hash.digest("hex");
}

function canonicalFilename(fileName) {
    const ext = path.extname(fileName).toLowerCase();
    const base = path.basename(fileName, path.extname(fileName))
        .trim()
        .replace(COPY_SUFFIX_RE, "")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_+|_+$/g, "");
    return `${base}${ext}`;
}

function hasCopySuffix(fileName) {
    const base = path.basename(fileName, path.extname(fileName)).trim();
    return COPY_SUFFIX_RE.test(base);
}

function idFromFilename(fileName) {
    return path.basename(fileName, path.extname(fileName))
        .toLowerCase()
        .replace(/[_\s]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function titleFromId(id) {
    const words = id.split("-").filter(Boolean);
    return words.map((word, index) => {
        if (index > 0 && SMALL_WORDS.has(word)) return word;
        return word[0].toUpperCase() + word.slice(1);
    }).join(" ");
}

function readExistingManifest(manifestPath) {
    const existing = new Map();
    if (!fs.existsSync(manifestPath)) return existing;
    const text = fs.readFileSync(manifestPath, "utf8");
    const entryRe = /\{[^{}]*\}/g;
    for (const block of text.match(entryRe) ?? []) {
        const idMatch = block.match(/\bid:\s*"([^"]+)"/);
        const moodMatch = block.match(/\bmood:\s*"([^"]+)"/);
        const levelMatch = block.match(/\blevel:\s*([0-9.]+)/);
        const titleMatch = block.match(/\btitle:\s*"([^"]+)"/);
        const onceMatch = block.match(/\bonce:\s*(true|false)\b/);
        if (!idMatch) continue;
        existing.set(idMatch[1], {
            title: titleMatch?.[1],
            mood: moodMatch?.[1],
            level: levelMatch ? Number(levelMatch[1]) : undefined,
            once: onceMatch ? onceMatch[1] === "true" : undefined
        });
    }
    return existing;
}

function formatManifest(tracks) {
    const lines = tracks.map((track) => {
        const oncePart = track.once === true ? ", once: true" : "";
        return `    { id: ${JSON.stringify(track.id)}, title: ${JSON.stringify(track.title)}, mood: ${JSON.stringify(track.mood)}, src: BASE_URL + ${JSON.stringify(track.src)}, level: ${track.level}${oncePart} }`;
    });
    return [
        "/**",
        " * Recorded gameplay music tracks imported by `scripts/audio/import-tracks.mjs`.",
        " * Re-run that script after downloading more tracks to add them and clean up",
        " * duplicates from Downloads.",
        " */",
        "import { BASE_URL } from \"../../utils/buildInfo.js\";",
        "",
        "export const RECORDED_TRACKS = Object.freeze([",
        lines.join(",\n"),
        "]);",
        ""
    ].join("\n");
}

function main() {
    const { fromDir, dryRun, syncOnly } = parseArgs(process.argv.slice(2));
    const scriptDir = path.dirname(fileURLToPath(import.meta.url));
    const repoRoot = path.resolve(scriptDir, "../..");
    const targetDir = path.join(repoRoot, "public", "assets", "music");
    const manifestPath = path.join(repoRoot, "src", "audio", "music", "recordedTracks.js");

    if (!syncOnly && !fs.existsSync(fromDir)) {
        throw new Error(`Source directory does not exist: ${fromDir}`);
    }
    if (!dryRun) fs.mkdirSync(targetDir, { recursive: true });

    const added = [];
    const deletedAlreadyAdded = [];
    const deletedDuplicate = [];

    if (!syncOnly) {
        const existingHashes = new Set();
        const existingNames = new Set();
        if (fs.existsSync(targetDir)) {
            for (const entry of fs.readdirSync(targetDir, { withFileTypes: true })) {
                if (!entry.isFile()) continue;
                const ext = path.extname(entry.name).toLowerCase();
                if (!SUPPORTED_EXTENSIONS.has(ext)) continue;
                const fullPath = path.join(targetDir, entry.name);
                existingHashes.add(sha256(fullPath));
                existingNames.add(canonicalFilename(entry.name));
            }
        }

        const candidates = fs.readdirSync(fromDir, { withFileTypes: true })
            .filter((entry) => entry.isFile() && SUPPORTED_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
            .map((entry) => entry.name)
            .sort((a, b) => {
                const copyDiff = Number(hasCopySuffix(a)) - Number(hasCopySuffix(b));
                if (copyDiff !== 0) return copyDiff;
                return a.localeCompare(b, "en");
            });

        const seenHashes = new Set();
        const seenNames = new Set();

        for (const fileName of candidates) {
            const sourcePath = path.join(fromDir, fileName);
            const size = fs.statSync(sourcePath).size;
            if (size === 0) {
                throw new Error(`Refusing to import empty audio file: ${sourcePath}`);
            }
            const hash = sha256(sourcePath);
            const canonName = canonicalFilename(fileName);

            if (existingHashes.has(hash) || existingNames.has(canonName)) {
                if (!dryRun) fs.unlinkSync(sourcePath);
                deletedAlreadyAdded.push({ fileName, reason: existingHashes.has(hash) ? "matching content" : "matching name" });
                console.log(`${dryRun ? "[dry-run] " : ""}deleted (already added): ${fileName}`);
                continue;
            }

            if (seenHashes.has(hash) || seenNames.has(canonName)) {
                if (!dryRun) fs.unlinkSync(sourcePath);
                deletedDuplicate.push({ fileName, reason: seenHashes.has(hash) ? "duplicate content" : "duplicate name" });
                console.log(`${dryRun ? "[dry-run] " : ""}deleted (duplicate): ${fileName}`);
                continue;
            }

            const destPath = path.join(targetDir, canonName);
            if (!dryRun) fs.copyFileSync(sourcePath, destPath);
            seenHashes.add(hash);
            seenNames.add(canonName);
            added.push({ fileName, canonName, size });
            console.log(`${dryRun ? "[dry-run] " : ""}added: ${fileName} -> public/assets/music/${canonName}`);
        }
    }

    const existingManifest = readExistingManifest(manifestPath);
    const musicFiles = dryRun
        ? [...new Set([
            ...(fs.existsSync(targetDir) ? fs.readdirSync(targetDir) : [])
                .filter((name) => SUPPORTED_EXTENSIONS.has(path.extname(name).toLowerCase())),
            ...added.map((item) => item.canonName)
        ])].sort((a, b) => a.localeCompare(b, "en"))
        : fs.readdirSync(targetDir)
            .filter((name) => SUPPORTED_EXTENSIONS.has(path.extname(name).toLowerCase()))
            .sort((a, b) => a.localeCompare(b, "en"));

    const tracks = musicFiles.map((fileName) => {
        const id = idFromFilename(fileName);
        const prev = existingManifest.get(id);
        const mood = prev?.mood ?? DEFAULT_MOODS[id] ?? "calm";
        const once = prev?.once ?? (mood === "victory" || mood === "defeat");
        const entry = {
            id,
            title: prev?.title ?? titleFromId(id),
            mood,
            src: `assets/music/${fileName}`,
            level: Number.isFinite(prev?.level) ? prev.level : DEFAULT_LEVEL
        };
        if (once === true) entry.once = true;
        return entry;
    });

    if (!dryRun) {
        fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
        fs.writeFileSync(manifestPath, formatManifest(tracks), "utf8");
    }

    console.log("");
    console.log(`Summary${dryRun ? " (dry-run)" : ""}:`);
    console.log(`  Added: ${added.length}`);
    console.log(`  Deleted (already added): ${deletedAlreadyAdded.length}`);
    console.log(`  Deleted (duplicate): ${deletedDuplicate.length}`);
    console.log(`  Total recorded tracks: ${tracks.length}`);
}

main();
