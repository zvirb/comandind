#!/usr/bin/env node
/**
 * Master recorded gameplay music tracks in `public/assets/music/` using a
 * two-pass FFmpeg DS18 mastering chain (`docs/design-system/audio-language.md`
 * Section 6):
 *   1. Subsonic high-pass at 30 Hz
 *   2. Low-mid cleanup (-2.0 dB @ 270 Hz) and presence/air (+1.0 dB @ 3.2 kHz, +2.0 dB @ 6 kHz)
 *   3. Mid/Side mono-bass split centering everything below 130 Hz while preserving stereo width >= 130 Hz
 *   4. Gentle bus glue compression (2.2:1)
 *   5. Two-pass EBU R128 loudness normalization (`loudnorm`) to mood targets:
 *        - menu & calm:              -16.0 LUFS (-1.5 dBTP)
 *        - skirmish:                 -15.0 LUFS (-1.5 dBTP)
 *        - climax, victory, defeat:  -14.5 LUFS (-1.5 dBTP)
 *      followed by a safety peak ceiling (`alimiter=limit=0.84:level=disabled`).
 *
 * Usage:
 *   node scripts/audio/master-music-tracks.mjs [--only id1,id2] [--dry-run]
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MOOD_LUFS = Object.freeze({
    menu: -16.0,
    calm: -16.0,
    skirmish: -15.0,
    climax: -14.5,
    victory: -14.5,
    defeat: -14.5
});

const PRE_CHAIN = [
    "[0:a]highpass=f=30,equalizer=f=270:t=q:w=0.8:g=-2.0,equalizer=f=3200:t=q:w=0.7:g=1.0,treble=g=2.0:f=6000,asplit=2[a][b]",
    "[a]pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1[mid]",
    "[b]pan=stereo|c0=0.5*c0-0.5*c1|c1=-0.5*c0+0.5*c1,highpass=f=130[side]",
    "[mid][side]amix=inputs=2:duration=first:normalize=0,acompressor=threshold=-16dB:ratio=2.2:attack=15:release=180:makeup=1"
].join(";");

function parseArgs(argv) {
    const opts = { only: null, dryRun: false };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--dry-run") {
            opts.dryRun = true;
        } else if (arg === "--only") {
            const val = argv[++i];
            if (!val) throw new Error("--only requires comma-separated track IDs");
            opts.only = new Set(val.split(",").map((s) => s.trim()).filter(Boolean));
        } else if (arg.startsWith("--only=")) {
            opts.only = new Set(arg.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean));
        } else if (arg === "--help" || arg === "-h") {
            console.log("Usage: node scripts/audio/master-music-tracks.mjs [--only id1,id2] [--dry-run]");
            process.exit(0);
        } else {
            throw new Error(`Unknown option: ${arg}`);
        }
    }
    return opts;
}

function findBinary(name) {
    const whichCmd = process.platform === "win32" ? "where.exe" : "which";
    const found = spawnSync(whichCmd, [name], { encoding: "utf8" });
    if (found.status === 0 && found.stdout.trim()) {
        return found.stdout.trim().split(/\r?\n/)[0];
    }
    if (process.platform === "win32") {
        const localApp = process.env.LOCALAPPDATA || "";
        const linkPath = path.join(localApp, "Microsoft", "WinGet", "Links", `${name}.exe`);
        if (fs.existsSync(linkPath)) return linkPath;
        const pkgRoot = path.join(localApp, "Microsoft", "WinGet", "Packages");
        if (fs.existsSync(pkgRoot)) {
            for (const dir of fs.readdirSync(pkgRoot)) {
                if (!dir.startsWith("Gyan.FFmpeg")) continue;
                const stack = [path.join(pkgRoot, dir)];
                while (stack.length > 0) {
                    const current = stack.pop();
                    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
                        const full = path.join(current, entry.name);
                        if (entry.isDirectory()) stack.push(full);
                        else if (entry.name.toLowerCase() === `${name}.exe`) return full;
                    }
                }
            }
        }
    }
    throw new Error(`Could not find "${name}". Install FFmpeg (e.g. winget install Gyan.FFmpeg).`);
}

function parseManifest(manifestPath) {
    const text = fs.readFileSync(manifestPath, "utf8");
    const tracks = [];
    for (const block of text.match(/\{[^{}]*\}/g) ?? []) {
        const id = block.match(/\bid:\s*"([^"]+)"/)?.[1];
        const title = block.match(/\btitle:\s*"([^"]+)"/)?.[1];
        const mood = block.match(/\bmood:\s*"([^"]+)"/)?.[1];
        const src = block.match(/\bsrc:\s*(?:BASE_URL\s*\+\s*)?"([^"]+)"/)?.[1];
        if (id && mood && src) {
            tracks.push({ id, title: title ?? id, mood, relPath: src.replace(/^\/+/, "") });
        }
    }
    return tracks;
}

function extractLoudnormJson(stderr) {
    const matches = stderr.match(/\{\s*"input_i"[\s\S]*?\}/g);
    if (!matches || matches.length === 0) {
        throw new Error(`Could not find loudnorm JSON in ffmpeg output:\n${stderr.slice(-600)}`);
    }
    return JSON.parse(matches[matches.length - 1]);
}

function measureTrack(ffmpeg, ffprobe, filePath, targetI) {
    const probe = spawnSync(ffprobe, [
        "-v", "error",
        "-show_entries", "format=duration,size",
        "-of", "json",
        filePath
    ], { encoding: "utf8" });
    const info = probe.status === 0 && probe.stdout.trim() ? JSON.parse(probe.stdout) : {};
    const duration = Number(Number(info.format?.duration || 0).toFixed(2));
    const bytes = Number(info.format?.size || fs.statSync(filePath).size);

    const ln = spawnSync(ffmpeg, [
        "-hide_banner", "-i", filePath,
        "-af", `loudnorm=I=${targetI}:TP=-1.5:LRA=11:print_format=json,volumedetect`,
        "-f", "null", "-"
    ], { encoding: "utf8" });
    const stats = extractLoudnormJson(ln.stderr || "");
    const peakMatch = (ln.stderr || "").match(/max_volume:\s*([-\d.]+)\s*dB/);
    return {
        duration,
        bytes,
        lufs: Number(stats.input_i),
        truePeak: Number(stats.input_tp),
        samplePeak: peakMatch ? Number(peakMatch[1]) : null
    };
}

function masterOne(ffmpeg, ffprobe, filePath, targetI) {
    // Pass 1: measure pre-shaped audio loudness
    const pass1Filter = `${PRE_CHAIN},loudnorm=I=${targetI}:TP=-1.5:LRA=11:print_format=json[out]`;
    const pass1 = spawnSync(ffmpeg, [
        "-hide_banner", "-i", filePath,
        "-filter_complex", pass1Filter,
        "-map", "[out]",
        "-f", "null", "-"
    ], { encoding: "utf8" });
    if (pass1.status !== 0) {
        throw new Error(`Pass 1 failed for ${path.basename(filePath)}:\n${(pass1.stderr || "").slice(-600)}`);
    }
    const m = extractLoudnormJson(pass1.stderr || "");

    // Pass 2: apply exact linear loudnorm + safety ceiling limiter and encode 48 kHz 192 kbps stereo MP3
    const tmpOut = path.join(os.tmpdir(), `cit-master-${process.pid}-${Date.now()}-${path.basename(filePath)}`);
    const pass2Filter = [
        PRE_CHAIN + ",",
        `loudnorm=I=${targetI}:TP=-1.5:LRA=11:`,
        `measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:`,
        `measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,`,
        "alimiter=limit=0.84:level=disabled[out]"
    ].join("");

    try {
        const pass2 = spawnSync(ffmpeg, [
            "-y", "-hide_banner", "-loglevel", "error",
            "-i", filePath,
            "-filter_complex", pass2Filter,
            "-map", "[out]",
            "-ar", "48000", "-ac", "2",
            "-c:a", "libmp3lame", "-b:a", "192k",
            tmpOut
        ], { encoding: "utf8" });
        if (pass2.status !== 0) {
            throw new Error(`Pass 2 failed for ${path.basename(filePath)}:\n${pass2.stderr}`);
        }
        const after = measureTrack(ffmpeg, ffprobe, tmpOut, targetI);
        if (after.duration < 10) {
            throw new Error(`Mastered output unexpectedly short (${after.duration}s) for ${path.basename(filePath)}`);
        }
        fs.copyFileSync(tmpOut, filePath);
        return { beforeLufs: Number(m.input_i), ...after };
    } finally {
        if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    }
}

function main() {
    const opts = parseArgs(process.argv.slice(2));
    const scriptDir = path.dirname(fileURLToPath(import.meta.url));
    const repoRoot = path.resolve(scriptDir, "../..");
    const manifestPath = path.join(repoRoot, "src", "audio", "music", "recordedTracks.js");

    const allTracks = parseManifest(manifestPath);
    const selected = opts.only
        ? allTracks.filter((t) => opts.only.has(t.id))
        : allTracks;

    if (opts.only && selected.length !== opts.only.size) {
        const found = new Set(selected.map((t) => t.id));
        const missing = [...opts.only].filter((id) => !found.has(id));
        throw new Error(`Unknown track ID(s) in --only: ${missing.join(", ")}`);
    }

    console.log(`Mastering ${selected.length} track(s)${opts.dryRun ? " (dry-run)" : ""}...`);
    for (const track of selected) {
        const targetI = MOOD_LUFS[track.mood] ?? -16.0;
        if (opts.dryRun) {
            console.log(`  [dry-run] ${track.id} (${track.mood}) -> target ${targetI} LUFS (${track.relPath})`);
        }
    }
    if (opts.dryRun) return;

    const ffmpeg = findBinary("ffmpeg");
    const ffprobe = findBinary("ffprobe");

    for (let i = 0; i < selected.length; i++) {
        const track = selected[i];
        const targetI = MOOD_LUFS[track.mood] ?? -16.0;
        const fullPath = path.join(repoRoot, "public", track.relPath);
        if (!fs.existsSync(fullPath)) {
            throw new Error(`Track file missing: ${fullPath}`);
        }
        const t0 = Date.now();
        const res = masterOne(ffmpeg, ffprobe, fullPath, targetI);
        const secs = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(
            `  [${i + 1}/${selected.length}] ${track.id} (${track.mood}, target ${targetI} LUFS): ` +
            `${res.beforeLufs.toFixed(1)} -> ${res.lufs.toFixed(1)} LUFS, TP=${res.truePeak.toFixed(1)} dBTP, ` +
            `peak=${res.samplePeak} dB, dur=${res.duration}s, ${(res.bytes / 1024 / 1024).toFixed(2)} MB (${secs}s)`
        );
    }
    console.log("Mastering complete.");
}

main();
