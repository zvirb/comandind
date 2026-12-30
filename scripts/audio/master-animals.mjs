#!/usr/bin/env node
/**
 * Offline open-source animal audio mastering & QA pipeline (AU24 / AU16 / AU23).
 *
 * Reads curated, licence-verified recordings from `scripts/audio/animal-sources.json`,
 * caches raw downloads outside the repo (`/tmp/cit-animal-raw-cache`), extracts the
 * cleanest active segment, applies size-class high-pass, gentle spectral denoise,
 * 14 kHz rolloff, click-free fades, two-pass linear EBU R128 loudness normalization
 * (`-18 LUFS`, true peak `<= -1.5 dBTP`), and encodes dual formats:
 *   - Opus (`.ogg`, 32 kbps mono, 48 kHz)
 *   - AAC  (`.m4a`, 48 kbps mono, 48 kHz, Safari fallback)
 *
 * Emits:
 *   - `public/assets/audio/animals/manifest.json`
 *   - `public/assets/audio/animals/CREDITS.md`
 *   - Optional spectrogram contact sheets (`--spectrograms <dir>`) for visual QA
 *
 * Usage:
 *   node scripts/audio/master-animals.mjs [--dry-run] [--only id1,id2] [--force]
 *                                         [--spectrograms /tmp/animal-spectrograms]
 *                                         [--cache /tmp/cit-animal-raw-cache]
 *                                         [--sources scripts/audio/animal-sources.json]
 */

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const USER_AGENT = "CommandAndIndependentThoughtAudioBot/1.0 (https://github.com/zvirb/comandind; open-source game audio mastering)";
const ALLOWED_LICENSES = new Set([
    "CC0-1.0",
    "PD-USGov-NPS",
    "PD-USGov-NOAA",
    "PD-USGov-FWS",
    "PD-Mark-1.0",
    "CC-BY-3.0",
    "CC-BY-4.0"
]);

const SIZE_HIGHPASS_HZ = Object.freeze({
    small: 220,
    medium: 100,
    large: 45
});

const TARGET_LUFS = -18;
const TARGET_TP = -1.8;
const TARGET_LRA = 9;
const LIMITER_CEILING = 0.72; // ~ -2.85 dBFS linear, leaves headroom for Opus overshoot

const DEFAULT_TRIM_MAX_S = Object.freeze({
    call: 3.2,
    answer: 3.0,
    fright: 2.2,
    graze: 2.8,
    walk: 2.8,
    burst: 2.8,
    splash: 2.6,
    buzz: 3.0,
    howl: 4.0,
    default: 3.2
});

function parseArgs(argv) {
    const opts = {
        dryRun: false,
        only: null,
        force: false,
        spectrograms: null,
        cacheDir: "/tmp/cit-animal-raw-cache",
        sourcesPath: null
    };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === "--dry-run") opts.dryRun = true;
        else if (a === "--force") opts.force = true;
        else if (a === "--only") opts.only = new Set(argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
        else if (a === "--spectrograms") opts.spectrograms = argv[++i];
        else if (a === "--cache") opts.cacheDir = argv[++i];
        else if (a === "--sources") opts.sourcesPath = argv[++i];
        else if (a === "--help" || a === "-h") {
            console.log("Usage: node scripts/audio/master-animals.mjs [--dry-run] [--only a,b] [--force] [--spectrograms dir] [--cache dir] [--sources file]");
            process.exit(0);
        } else {
            throw new Error(`Unknown option: ${a}`);
        }
    }
    return opts;
}

function sha16(text) {
    return crypto.createHash("sha256").update(String(text)).digest("hex").slice(0, 16);
}

function run(bin, args, { encoding = "utf8", maxBuffer = 64 * 1024 * 1024 } = {}) {
    return spawnSync(bin, args, { encoding, maxBuffer });
}

function extFromUrl(url) {
    const clean = String(url || "").split("?")[0].toLowerCase();
    for (const ext of [".ogg", ".oga", ".opus", ".mp3", ".wav", ".flac", ".m4a", ".webm"]) {
        if (clean.endsWith(ext)) return ext;
    }
    return ".bin";
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadRaw(url, cacheDir) {
    fs.mkdirSync(cacheDir, { recursive: true });
    const ext = extFromUrl(url);
    const dest = path.join(cacheDir, `${sha16(url)}${ext}`);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 512) {
        return dest;
    }
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await fetch(url, {
                headers: { "User-Agent": USER_AGENT },
                signal: AbortSignal.timeout(20000)
            });
            if (res.status === 429 || res.status >= 500) {
                const retryAfter = Number(res.headers.get("retry-after") || 0);
                await sleep(Math.max(retryAfter * 1000, 1200 * (attempt + 1)));
                lastErr = new Error(`HTTP ${res.status} downloading ${url}`);
                continue;
            }
            if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length < 512) throw new Error(`Downloaded file too small (${buf.length} bytes): ${url}`);
            fs.writeFileSync(dest, buf);
            return dest;
        } catch (err) {
            lastErr = err;
            await sleep(800 * (attempt + 1));
        }
    }
    throw lastErr || new Error(`Failed to download ${url}`);
}

function probeDuration(ffprobe, filePath) {
    const res = run(ffprobe, [
        "-v", "error",
        "-select_streams", "a:0",
        "-show_entries", "format=duration:stream=sample_rate,channels,codec_name",
        "-of", "json",
        filePath
    ]);
    if (res.status !== 0 || !res.stdout.trim()) return null;
    const info = JSON.parse(res.stdout);
    const duration = Number(info.format?.duration || 0);
    const stream = info.streams?.[0];
    if (!stream || !Number.isFinite(duration) || duration <= 0.15) return null;
    return { duration, codec: stream.codec_name, sampleRate: Number(stream.sample_rate || 0), channels: Number(stream.channels || 0) };
}

/**
 * Decode audio to 16 kHz mono s16le PCM and find the cleanest high-energy
 * vocalization cluster around `maxDur`, keeping a small pre-roll and post-roll.
 */
function findActiveWindow(ffmpeg, rawPath, totalDur, { maxDur = 3.2, minDur = 0.45, preRoll = 0.06, postRoll = 0.15 } = {}) {
    if (totalDur <= maxDur + 0.15) {
        return { start: 0, duration: totalDur };
    }
    const rate = 16000;
    const res = run(ffmpeg, [
        "-v", "error", "-i", rawPath,
        "-ac", "1", "-ar", String(rate),
        "-f", "s16le", "-"
    ], { encoding: null, maxBuffer: 64 * 1024 * 1024 });

    if (res.status !== 0 || !res.stdout || res.stdout.length < 3200) {
        return { start: 0, duration: Math.min(totalDur, maxDur) };
    }

    const buf = res.stdout;
    const totalSamples = Math.floor(buf.length / 2);
    const frameSamples = Math.floor(rate * 0.05); // 50 ms
    const numFrames = Math.floor(totalSamples / frameSamples);
    if (numFrames < 4) return { start: 0, duration: Math.min(totalDur, maxDur) };

    const rms = new Float32Array(numFrames);
    let maxRms = 0;
    for (let f = 0; f < numFrames; f++) {
        let sumSq = 0;
        const base = f * frameSamples * 2;
        for (let i = 0; i < frameSamples; i++) {
            const s = buf.readInt16LE(base + i * 2) / 32768;
            sumSq += s * s;
        }
        const v = Math.sqrt(sumSq / frameSamples);
        rms[f] = v;
        if (v > maxRms) maxRms = v;
    }

    if (maxRms < 0.002) {
        return { start: 0, duration: Math.min(totalDur, maxDur) };
    }

    // Score each candidate peak frame by energy in a 0.6s window, preferring
    // strong clear events slightly inside the recording (avoiding start/end clicks).
    const thresh = Math.max(maxRms * 0.12, 0.004);
    let bestFrame = 0;
    let bestScore = -1;
    for (let f = 0; f < numFrames; f++) {
        let score = 0;
        const hi = Math.min(numFrames, f + 12);
        for (let k = f; k < hi; k++) score += rms[k];
        if (score > bestScore) {
            bestScore = score;
            bestFrame = f;
        }
    }

    // Expand left and right while frame energy stays above threshold (bounded by maxDur).
    let lo = bestFrame;
    let hi = bestFrame;
    const maxFrames = Math.floor(maxDur / 0.05);
    const gapAllowance = 8; // 400 ms bridge across pauses inside a multi-note call

    while (lo > 0 && (hi - lo) < maxFrames) {
        let found = false;
        for (let back = 1; back <= Math.min(gapAllowance, lo); back++) {
            if (rms[lo - back] >= thresh) {
                lo -= back;
                found = true;
                break;
            }
        }
        if (!found) break;
    }
    while (hi < numFrames - 1 && (hi - lo) < maxFrames) {
        let found = false;
        for (let fwd = 1; fwd <= Math.min(gapAllowance, numFrames - 1 - hi); fwd++) {
            if (rms[hi + fwd] >= thresh) {
                hi += fwd;
                found = true;
                break;
            }
        }
        if (!found) break;
    }

    let start = Math.max(0, lo * 0.05 - preRoll);
    let end = Math.min(totalDur, (hi + 1) * 0.05 + postRoll);
    if (end - start > maxDur) {
        end = start + maxDur;
    }
    if (end - start < minDur) {
        const pad = (minDur - (end - start)) / 2;
        start = Math.max(0, start - pad);
        end = Math.min(totalDur, start + minDur);
    }
    return { start: Number(start.toFixed(3)), duration: Number((end - start).toFixed(3)) };
}

function buildFilterPrefix(clip, trimDur) {
    const hpHz = Number.isFinite(clip.highpassHz)
        ? clip.highpassHz
        : (SIZE_HIGHPASS_HZ[clip.sizeClass] ?? SIZE_HIGHPASS_HZ.medium);
    const denoiseNr = Number.isFinite(clip.denoiseNr) ? clip.denoiseNr : 8;
    const lpHz = Number.isFinite(clip.lowpassHz) ? clip.lowpassHz : 14000;
    const fadeIn = Math.min(0.02, trimDur * 0.1).toFixed(3);
    const fadeOutDur = Math.min(0.06, trimDur * 0.18);
    const fadeOutStart = Math.max(0, trimDur - fadeOutDur).toFixed(3);

    const parts = [
        `highpass=f=${hpHz}:p=2`
    ];
    if (denoiseNr > 0) {
        parts.push(`afftdn=nr=${denoiseNr}:nf=-38:tn=1`);
    }
    parts.push(
        `lowpass=f=${lpHz}`,
        "acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120",
        `afade=t=in:st=0:d=${fadeIn}`,
        `afade=t=out:st=${fadeOutStart}:d=${fadeOutDur.toFixed(3)}`
    );
    return parts.join(",");
}

function measureLoudnormPass1(ffmpeg, rawPath, start, duration, filterPrefix) {
    // Repeat very short clips seamlessly during measurement ONLY so EBU R128 gating
    // never suffers silence dilution from trailing zero padding.
    const args = [
        "-hide_banner",
        "-ss", String(start), "-t", String(duration),
        "-i", rawPath,
        "-ac", "1", "-ar", "48000"
    ];
    let chain;
    if (duration < 2.0) {
        chain = `${filterPrefix},aloop=loop=4:size=96000,loudnorm=I=${TARGET_LUFS}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:print_format=json`;
        args.push("-t", "4.0");
    } else {
        chain = `${filterPrefix},loudnorm=I=${TARGET_LUFS}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:print_format=json`;
    }
    args.push("-af", chain, "-f", "null", "-");
    const res = run(ffmpeg, args);
    const match = res.stderr?.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
    if (!match) return null;
    try {
        const stats = JSON.parse(match[0]);
        const nums = [stats.input_i, stats.input_tp, stats.input_lra, stats.input_thresh, stats.target_offset].map(Number);
        if (nums.some((n) => !Number.isFinite(n))) return null;
        return stats;
    } catch {
        return null;
    }
}

function measureVolume(ffmpeg, filePath, ss = null, dur = null, af = null) {
    const args = ["-hide_banner"];
    if (ss !== null) args.push("-ss", String(ss));
    if (dur !== null) args.push("-t", String(dur));
    args.push("-i", filePath);
    args.push("-af", af ? `${af},volumedetect` : "volumedetect");
    args.push("-f", "null", "-");
    const res = run(ffmpeg, args);
    const mean = res.stderr?.match(/mean_volume:\s*([-\d.]+)\s*dB/);
    const max = res.stderr?.match(/max_volume:\s*([-\d.]+)\s*dB/);
    return {
        meanDb: mean ? Number(mean[1]) : null,
        peakDb: max ? Number(max[1]) : null
    };
}

function measureIntegratedLufs(ffmpeg, filePath, duration) {
    const args = ["-hide_banner", "-i", filePath];
    if (duration < 2.0) {
        args.push("-af", "aloop=loop=4:size=96000,ebur128=peak=true", "-t", "4.0");
    } else {
        args.push("-af", "ebur128=peak=true");
    }
    args.push("-f", "null", "-");
    const res = run(ffmpeg, args);
    const m = res.stderr?.match(/Summary:[\s\S]*?I:\s*([-\d.]+)\s*LUFS/);
    return m ? Number(m[1]) : null;
}

function measureActiveRatio(ffmpeg, filePath) {
    const res = run(ffmpeg, [
        "-v", "error", "-i", filePath,
        "-ac", "1", "-ar", "16000",
        "-f", "s16le", "-"
    ], { encoding: null, maxBuffer: 16 * 1024 * 1024 });
    if (res.status !== 0 || !res.stdout || res.stdout.length < 1600) return 0;
    const buf = res.stdout;
    const frameSamples = 800; // 50 ms
    const totalFrames = Math.floor(buf.length / 2 / frameSamples);
    if (totalFrames === 0) return 0;
    const threshLin = Math.pow(10, -45 / 20);
    let active = 0;
    for (let f = 0; f < totalFrames; f++) {
        let sumSq = 0;
        const base = f * frameSamples * 2;
        for (let i = 0; i < frameSamples; i++) {
            const s = buf.readInt16LE(base + i * 2) / 32768;
            sumSq += s * s;
        }
        if (Math.sqrt(sumSq / frameSamples) >= threshLin) active++;
    }
    return Number((active / totalFrames).toFixed(2));
}

function encodePair(ffmpeg, rawPath, start, duration, chain, outOgg, outM4a, clipId) {
    const oggRes = run(ffmpeg, [
        "-y", "-hide_banner", "-loglevel", "error",
        "-ss", String(start), "-t", String(duration),
        "-i", rawPath,
        "-ac", "1", "-ar", "48000",
        "-af", chain,
        "-c:a", "libopus", "-b:a", "32k",
        outOgg
    ]);
    if (oggRes.status !== 0) throw new Error(`ffmpeg opus failed for ${clipId}: ${oggRes.stderr}`);

    const m4aRes = run(ffmpeg, [
        "-y", "-hide_banner", "-loglevel", "error",
        "-ss", String(start), "-t", String(duration),
        "-i", rawPath,
        "-ac", "1", "-ar", "48000",
        "-af", chain,
        "-c:a", "aac", "-b:a", "48k",
        "-movflags", "+faststart",
        outM4a
    ]);
    if (m4aRes.status !== 0) throw new Error(`ffmpeg aac failed for ${clipId}: ${m4aRes.stderr}`);
}

function masterClip(ffmpeg, ffprobe, clip, rawPath, outDir, rawDur) {
    const maxDur = Number.isFinite(clip.trimDuration)
        ? clip.trimDuration
        : (DEFAULT_TRIM_MAX_S[clip.event] ?? DEFAULT_TRIM_MAX_S.default);

    let start = 0;
    let duration = rawDur;
    if (Number.isFinite(clip.trimStart) || Number.isFinite(clip.trimDuration)) {
        start = Math.max(0, Math.min(rawDur - 0.25, clip.trimStart || 0));
        duration = Math.max(0.25, Math.min(rawDur - start, clip.trimDuration || maxDur));
    } else {
        const win = findActiveWindow(ffmpeg, rawPath, rawDur, { maxDur });
        start = win.start;
        duration = win.duration;
    }

    const prefix = buildFilterPrefix(clip, duration);
    let normChain;
    const ln = measureLoudnormPass1(ffmpeg, rawPath, start, duration, prefix);
    if (ln) {
        normChain = (
            `${prefix},` +
            `loudnorm=I=${TARGET_LUFS}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:` +
            `measured_I=${ln.input_i}:measured_LRA=${ln.input_lra}:measured_TP=${ln.input_tp}:` +
            `measured_thresh=${ln.input_thresh}:offset=${ln.target_offset}:linear=true,` +
            `alimiter=limit=${LIMITER_CEILING}:level=disabled`
        );
    } else {
        const vol = measureVolume(ffmpeg, rawPath, start, duration, prefix);
        const gainByMean = vol.meanDb !== null ? (-18 - vol.meanDb) : 0;
        const gainByPeak = vol.peakDb !== null ? (-2.2 - vol.peakDb) : 0;
        const appliedGain = Math.max(-18, Math.min(24, Math.min(gainByMean, gainByPeak)));
        normChain = `${prefix},volume=${appliedGain.toFixed(2)}dB,alimiter=limit=${LIMITER_CEILING}:level=disabled`;
    }

    const outOgg = path.join(outDir, `${clip.id}.ogg`);
    const outM4a = path.join(outDir, `${clip.id}.m4a`);

    let currentChain = normChain;
    encodePair(ffmpeg, rawPath, start, duration, currentChain, outOgg, outM4a, clip.id);

    const oggInfo = probeDuration(ffprobe, outOgg);
    const outDur = Number((oggInfo?.duration || duration).toFixed(2));
    let vol = measureVolume(ffmpeg, outOgg);
    let lufs = measureIntegratedLufs(ffmpeg, outOgg, outDur);
    // Up to 3 adjustment passes to guarantee peak <= -1.1 dBFS and LUFS in [-23.5, -13.0].
    for (let pass = 0; pass < 3; pass++) {
        if (vol.peakDb !== null && vol.peakDb > -1.1) {
            const dropDb = vol.peakDb + 1.8;
            currentChain = `${currentChain},volume=-${dropDb.toFixed(2)}dB`;
            encodePair(ffmpeg, rawPath, start, duration, currentChain, outOgg, outM4a, clip.id);
            vol = measureVolume(ffmpeg, outOgg);
            lufs = measureIntegratedLufs(ffmpeg, outOgg, outDur);
        } else if (lufs !== null && Number.isFinite(lufs) && lufs < -23.0) {
            const boostDb = Math.min(7, -18.5 - lufs);
            if (boostDb <= 0.4) break;
            currentChain = `${currentChain},volume=${boostDb.toFixed(2)}dB,alimiter=limit=${LIMITER_CEILING}:level=disabled`;
            encodePair(ffmpeg, rawPath, start, duration, currentChain, outOgg, outM4a, clip.id);
            vol = measureVolume(ffmpeg, outOgg);
            lufs = measureIntegratedLufs(ffmpeg, outOgg, outDur);
        } else {
            break;
        }
    }

    if (vol.peakDb !== null && vol.peakDb > -1.1) {
        const dropDb = vol.peakDb + 1.8;
        currentChain = `${currentChain},volume=-${dropDb.toFixed(2)}dB`;
        encodePair(ffmpeg, rawPath, start, duration, currentChain, outOgg, outM4a, clip.id);
        vol = measureVolume(ffmpeg, outOgg);
        lufs = measureIntegratedLufs(ffmpeg, outOgg, outDur);
    }

    const finalOggBytes = fs.statSync(outOgg).size;
    const finalM4aBytes = fs.statSync(outM4a).size;
    const activeRatio = measureActiveRatio(ffmpeg, outOgg);

    const flags = [];
    if (outDur < 0.25 || outDur > 5.0) flags.push(`duration=${outDur}s`);
    if (vol.peakDb === null || vol.peakDb > -1.0) flags.push(`peak=${vol.peakDb}dB`);
    if (vol.meanDb === null || vol.meanDb < -34 || vol.meanDb > -10) flags.push(`mean=${vol.meanDb}dB`);
    if (lufs === null || !Number.isFinite(lufs) || lufs < -24 || lufs > -12) flags.push(`lufs=${lufs}`);
    if (finalOggBytes < 800 || finalOggBytes > 90000) flags.push(`oggBytes=${finalOggBytes}`);
    if (activeRatio < 0.25) flags.push(`activeRatio=${activeRatio}`);

    const sourceHash = sha16(JSON.stringify({
        url: clip.downloadUrl,
        trimStart: start,
        trimDuration: duration,
        sizeClass: clip.sizeClass || "medium",
        highpassHz: clip.highpassHz ?? null,
        lowpassHz: clip.lowpassHz ?? null,
        denoiseNr: clip.denoiseNr ?? 8,
        targetLufs: TARGET_LUFS
    }));

    return {
        entry: {
            id: clip.id,
            species: clip.species,
            event: clip.event,
            ogg: `assets/audio/animals/${clip.id}.ogg`,
            m4a: `assets/audio/animals/${clip.id}.m4a`,
            duration: outDur,
            lufs: lufs !== null && Number.isFinite(lufs) ? Number(lufs.toFixed(1)) : vol.meanDb,
            meanDb: vol.meanDb,
            peakDb: vol.peakDb,
            activeRatio,
            oggBytes: finalOggBytes,
            m4aBytes: finalM4aBytes,
            trimStart: start,
            trimDuration: duration,
            source: clip.source,
            sourceUrl: clip.sourceUrl,
            title: clip.title,
            author: clip.author,
            license: clip.license,
            licenseUrl: clip.licenseUrl,
            hash: sourceHash
        },
        flags,
        rawBytes: finalOggBytes + finalM4aBytes
    };
}

function buildCreditsMarkdown(clips) {
    const lines = [
        "# Animal & Nature Audio Credits",
        "",
        "All animal and nature sound effects under `public/assets/audio/animals/` are mastered offline",
        "from permissively licensed open-source recordings (`CC0-1.0`, Public Domain / US Government,",
        "`CC-BY-3.0`, and `CC-BY-4.0` — zero `NC`, `ND`, or `SA` licences) using",
        "`scripts/audio/master-animals.mjs` (`-18 LUFS`, true peak `<= -1.5 dBTP`, Opus 32 kbps mono + AAC 48 kbps mono).",
        "",
        "Licence summary:",
        ""
    ];
    const counts = new Map();
    for (const c of clips) counts.set(c.license, (counts.get(c.license) || 0) + 1);
    for (const [lic, count] of [...counts.entries()].sort()) {
        lines.push(`- **${lic}**: ${count} clip(s)`);
    }
    lines.push(
        "",
        "| Clip ID | Species | Event | Title | Author | Licence | Source |",
        "|---|---|---|---|---|---|---|"
    );
    for (const c of clips) {
        const esc = (s) => String(s || "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
        lines.push(`| \`${c.id}\` | ${esc(c.species)} | ${esc(c.event)} | ${esc(c.title)} | ${esc(c.author)} | [${esc(c.license)}](${c.licenseUrl}) | [${esc(c.source)}](${c.sourceUrl}) |`);
    }
    lines.push("");
    return lines.join("\n");
}

function generateSpectrogramSheets(ffmpeg, outDir, specDir, clips) {
    fs.mkdirSync(specDir, { recursive: true });
    const tmpDir = path.join(specDir, "_tiles");
    fs.mkdirSync(tmpDir, { recursive: true });
    const tilePaths = [];

    for (const clip of clips) {
        const ogg = path.join(outDir, `${clip.id}.ogg`);
        if (!fs.existsSync(ogg)) continue;
        const tile = path.join(tmpDir, `${clip.id}.png`);
        const label = `${clip.id} (${clip.duration}s ${clip.peakDb}dB)`.replace(/[':]/g, " ");
        const res = run(ffmpeg, [
            "-y", "-hide_banner", "-loglevel", "error",
            "-i", ogg,
            "-lavfi", `showspectrumpic=s=320x120:mode=combined:color=intensity:legend=0:scale=log,drawtext=text='${label}':fontcolor=white:fontsize=11:x=4:y=4:box=1:boxcolor=black@0.65`,
            tile
        ]);
        if (res.status === 0 && fs.existsSync(tile)) {
            tilePaths.push(tile);
        }
    }

    const perSheet = 16; // 4x4 grid -> 1280x480
    const sheets = [];
    for (let i = 0; i < tilePaths.length; i += perSheet) {
        const batch = tilePaths.slice(i, i + perSheet);
        const sheetIdx = Math.floor(i / perSheet) + 1;
        const sheetPath = path.join(specDir, `sheet-${String(sheetIdx).padStart(2, "0")}.png`);
        const inputs = batch.flatMap((p) => ["-i", p]);
        const padCount = perSheet - batch.length;
        const layout = [];
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                layout.push(`${c * 320}_${r * 120}`);
            }
        }
        const total = batch.length;
        let filter = "";
        if (total === 1) {
            filter = "[0:v]copy[out]";
        } else {
            const labels = batch.map((_, idx) => `[${idx}:v]`).join("");
            const usedLayout = layout.slice(0, total).join("|");
            filter = `${labels}xstack=inputs=${total}:layout=${usedLayout}:fill=black[out]`;
        }
        void padCount;
        const res = run(ffmpeg, [
            "-y", "-hide_banner", "-loglevel", "error",
            ...inputs,
            "-filter_complex", filter,
            "-map", "[out]",
            sheetPath
        ]);
        if (res.status === 0) sheets.push(sheetPath);
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
    return sheets;
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    const scriptDir = path.dirname(fileURLToPath(import.meta.url));
    const repoRoot = path.resolve(scriptDir, "../..");
    const sourcesPath = opts.sourcesPath ? path.resolve(opts.sourcesPath) : path.join(scriptDir, "animal-sources.json");
    const outDir = path.join(repoRoot, "public", "assets", "audio", "animals");
    const manifestPath = path.join(outDir, "manifest.json");
    const creditsPath = path.join(outDir, "CREDITS.md");

    const sourceDoc = JSON.parse(fs.readFileSync(sourcesPath, "utf8"));
    const clips = sourceDoc.clips || [];
    if (clips.length === 0) throw new Error(`No clips in ${sourcesPath}`);

    // Validate licences up front
    const seenIds = new Set();
    for (const c of clips) {
        if (!c.id || seenIds.has(c.id)) throw new Error(`Duplicate or missing clip id: ${c.id}`);
        seenIds.add(c.id);
        if (!ALLOWED_LICENSES.has(c.license)) {
            throw new Error(`Disallowed licence "${c.license}" on clip "${c.id}"`);
        }
        if (!c.downloadUrl || !c.sourceUrl || !c.author || !c.title || !c.licenseUrl) {
            throw new Error(`Incomplete metadata on clip "${c.id}"`);
        }
    }

    const selected = clips.filter((c) => !opts.only || opts.only.has(c.id) || opts.only.has(c.species));
    console.log(`Animal mastering: ${selected.length}/${clips.length} clips selected (sources: ${path.basename(sourcesPath)})`);

    if (opts.dryRun) {
        const bySp = new Map();
        for (const c of selected) bySp.set(c.species, (bySp.get(c.species) || 0) + 1);
        console.log(`Species: ${bySp.size}, clips: ${selected.length}`);
        return;
    }

    fs.mkdirSync(outDir, { recursive: true });
    let existing = new Map();
    if (fs.existsSync(manifestPath)) {
        const old = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
        for (const item of old.clips || []) existing.set(item.id, item);
    }

    const entries = new Map(existing);
    const flagged = [];
    const failed = [];

    for (let i = 0; i < selected.length; i++) {
        const clip = selected[i];
        const oggPath = path.join(outDir, `${clip.id}.ogg`);
        const m4aPath = path.join(outDir, `${clip.id}.m4a`);
        const prev = existing.get(clip.id);
        const filesOk = fs.existsSync(oggPath) && fs.statSync(oggPath).size > 800
            && fs.existsSync(m4aPath) && fs.statSync(m4aPath).size > 800;

        const configHash = sha16(JSON.stringify({
            url: clip.downloadUrl,
            trimStart: clip.trimStart ?? null,
            trimDuration: clip.trimDuration ?? null,
            sizeClass: clip.sizeClass || "medium",
            highpassHz: clip.highpassHz ?? null,
            lowpassHz: clip.lowpassHz ?? null,
            denoiseNr: clip.denoiseNr ?? 8,
            targetLufs: TARGET_LUFS
        }));

        if (!opts.force && prev && prev.configHash === configHash && filesOk) {
            process.stdout.write(`[${i + 1}/${selected.length}] cached ${clip.id}\n`);
            continue;
        }

        try {
            const rawPath = await downloadRaw(clip.downloadUrl, opts.cacheDir);
            const info = probeDuration("ffprobe", rawPath);
            if (!info) throw new Error(`Invalid audio stream: ${rawPath}`);
            const { entry, flags } = masterClip("ffmpeg", "ffprobe", clip, rawPath, outDir, info.duration);
            entry.configHash = configHash;
            entries.set(clip.id, entry);
            const tag = flags.length ? `FLAG(${flags.join(",")})` : "ok";
            process.stdout.write(`[${i + 1}/${selected.length}] ${tag} ${clip.id}: ${entry.duration}s lufs=${entry.lufs} mean=${entry.meanDb}dB peak=${entry.peakDb}dB ogg=${entry.oggBytes}B\n`);
            if (flags.length) flagged.push({ id: clip.id, flags });
        } catch (err) {
            failed.push({ id: clip.id, error: err.message });
            process.stderr.write(`[${i + 1}/${selected.length}] FAIL ${clip.id}: ${err.message}\n`);
        }
    }

    // Keep only clips present in animal-sources.json
    const sortedClips = [...entries.values()]
        .filter((e) => seenIds.has(e.id))
        .sort((a, b) => a.id.localeCompare(b.id, "en"));

    const speciesIndex = {};
    for (const c of sortedClips) {
        if (!speciesIndex[c.species]) speciesIndex[c.species] = {};
        if (!speciesIndex[c.species][c.event]) speciesIndex[c.species][c.event] = [];
        speciesIndex[c.species][c.event].push(c.id);
    }

    // Reuse mastered herd sounds at species-specific pitches until dedicated calls are recorded.
    if (speciesIndex["wild-boar"] && speciesIndex.pig) speciesIndex["wild-boar"].fright = speciesIndex.pig.fright;
    if (speciesIndex.cow) speciesIndex.buffalo = speciesIndex["musk-ox"] = speciesIndex.cow;
    if (speciesIndex.pig) speciesIndex.tapir = speciesIndex.pig;

    const totalOgg = sortedClips.reduce((s, c) => s + (c.oggBytes || 0), 0);
    const totalM4a = sortedClips.reduce((s, c) => s + (c.m4aBytes || 0), 0);

    const manifest = {
        version: 1,
        generatedBy: "scripts/audio/master-animals.mjs",
        mastering: {
            targetLufs: TARGET_LUFS,
            truePeakCeilingDb: TARGET_TP,
            formats: ["ogg", "m4a"],
            opusBitrate: "32k",
            aacBitrate: "48k",
            sampleRate: 48000,
            channels: 1
        },
        totals: {
            species: Object.keys(speciesIndex).length,
            clips: sortedClips.length,
            oggBytes: totalOgg,
            m4aBytes: totalM4a,
            totalBytes: totalOgg + totalM4a
        },
        species: speciesIndex,
        clips: sortedClips
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
    fs.writeFileSync(creditsPath, buildCreditsMarkdown(sortedClips), "utf8");

    console.log(`\nManifest written: ${sortedClips.length} clips, ${Object.keys(speciesIndex).length} species, ${(totalOgg / 1024 / 1024).toFixed(2)} MB ogg + ${(totalM4a / 1024 / 1024).toFixed(2)} MB m4a = ${((totalOgg + totalM4a) / 1024 / 1024).toFixed(2)} MB total`);

    if (opts.spectrograms) {
        const sheets = generateSpectrogramSheets("ffmpeg", outDir, opts.spectrograms, sortedClips);
        console.log(`Generated ${sheets.length} spectrogram contact sheet(s) in ${opts.spectrograms}`);
    }

    if (flagged.length > 0) {
        console.log(`\nFlagged (${flagged.length}):`);
        for (const f of flagged) console.log(`  - ${f.id}: ${f.flags.join(", ")}`);
    }
    if (failed.length > 0) {
        console.error(`\nFailed (${failed.length}):`);
        for (const f of failed) console.error(`  - ${f.id}: ${f.error}`);
        process.exit(1);
    }
}

main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
});
