#!/usr/bin/env node
/**
 * Hybrid voice generator for Command & Independent Thought (VO05, DS18, Q38).
 *
 * Uses Google Gemini 3.8 TTS (`gemini-3.8-flash-tts`, falling back to
 * `gemini-3.8-flash-lite-tts` on 429) for featured voices, HQ announcer, and
 * multi-speaker 1950s radio broadcasts, plus local Kokoro-82M ONNX for bulk
 * soldiers, tank crews, engineers, and townspeople.
 *
 * Outputs trimmed, loudness-leveled, DS18-filtered Opus (`.ogg`) and AAC
 * (`.m4a` for Safari) files into `public/assets/audio/voices/` along with
 * `manifest.json`. The game plays these static files only — it never calls
 * Gemini at runtime.
 *
 * API key comes strictly from `process.env.GEMINI_API_KEY`. It is never written
 * to any file, log, commit, or PR.
 *
 * Usage:
 *   node scripts/audio/voices.mjs [--dry-run] [--engine hybrid|gemini|kokoro]
 *                                 [--only id1,id2] [--force] [--fallback-kokoro]
 *                                 [--input path/to/file.json]
 */

import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";
const GEMINI_PRIMARY_MODEL = "gemini-3.8-flash-tts";
const GEMINI_FALLBACK_MODEL = "gemini-3.8-flash-lite-tts";
const GEMINI_DELAY_MS = 6500;
const GEMINI_TIMEOUT_MS = 180_000;

const SILENCE_TRIM = (
    "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB," +
    "areverse," +
    "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB," +
    "areverse"
);

// All chains cap true/sample peak safely below DS18's -1.0 dBFS ceiling.
// Note: `level=disabled` prevents ffmpeg's alimiter from auto-raising gain back to 0 dBFS.
const DS18_FILTERS = Object.freeze({
    uncc_radio: (
        "highpass=f=300,lowpass=f=3000," +
        "acompressor=threshold=-18dB:ratio=4:attack=5:release=60," +
        "loudnorm=I=-16:TP=-1.5:LRA=7," +
        "alimiter=limit=0.80:level=disabled"
    ),
    nalf_headset: (
        "highpass=f=400,lowpass=f=3600," +
        "acompressor=threshold=-20dB:ratio=5:attack=3:release=40," +
        "loudnorm=I=-16:TP=-1.5:LRA=7," +
        "alimiter=limit=0.80:level=disabled"
    ),
    gec_intercom: (
        "highpass=f=350,lowpass=f=3800," +
        "aecho=0.8:0.7:18:0.18," +
        "acompressor=threshold=-18dB:ratio=3," +
        "loudnorm=I=-16:TP=-1.5:LRA=7," +
        "alimiter=limit=0.80:level=disabled"
    ),
    announcer_booth: (
        "highpass=f=120,lowpass=f=6500," +
        "acompressor=threshold=-18dB:ratio=3:attack=5:release=60," +
        "loudnorm=I=-16:TP=-1.5:LRA=6," +
        "alimiter=limit=0.80:level=disabled"
    ),
    clean_voice: (
        "highpass=f=80," +
        "loudnorm=I=-16:TP=-1.5:LRA=7," +
        "alimiter=limit=0.80:level=disabled"
    ),
    digital_telemetry_2050: (
        "highpass=f=180,lowpass=f=5200," +
        "acompressor=threshold=-19dB:ratio=3.5:attack=3:release=45," +
        "loudnorm=I=-16:TP=-1.5:LRA=6," +
        "alimiter=limit=0.80:level=disabled"
    )
});

function printHelp() {
    console.log([
        "Usage: node scripts/audio/voices.mjs [options]",
        "",
        "Options:",
        "  --dry-run            Print summary and estimated cost without synthesizing",
        "  --engine <mode>      hybrid (default), gemini, or kokoro",
        "  --only <a,b>         Filter to specific line IDs or role IDs",
        "  --force              Re-synthesize lines even if cached hash matches",
        "  --fallback-kokoro    Fall back to role's Kokoro voice if Gemini hits 429 quota",
        "  --input <file>       Read a single locale script JSON instead of all voices-*.json",
        "  --help, -h           Show this help"
    ].join("\n"));
}

function parseArgs(argv) {
    const opts = {
        dryRun: false,
        engine: "hybrid",
        only: null,
        force: false,
        fallbackKokoro: false,
        input: null
    };
    const readVal = (idx, flag) => {
        const val = argv[idx];
        if (!val || val.startsWith("--")) throw new Error(`${flag} requires a value`);
        return val;
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--dry-run") opts.dryRun = true;
        else if (arg === "--force") opts.force = true;
        else if (arg === "--fallback-kokoro") opts.fallbackKokoro = true;
        else if (arg === "--engine") opts.engine = readVal(++i, "--engine");
        else if (arg.startsWith("--engine=")) opts.engine = arg.slice("--engine=".length);
        else if (arg === "--only") opts.only = new Set(readVal(++i, "--only").split(",").map((s) => s.trim()).filter(Boolean));
        else if (arg.startsWith("--only=")) opts.only = new Set(arg.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean));
        else if (arg === "--input") opts.input = readVal(++i, "--input");
        else if (arg.startsWith("--input=")) opts.input = arg.slice("--input=".length);
        else if (arg === "--help" || arg === "-h") {
            printHelp();
            process.exit(0);
        } else {
            throw new Error(`Unknown option: ${arg}`);
        }
    }
    if (!["hybrid", "gemini", "kokoro"].includes(opts.engine)) {
        throw new Error(`Invalid --engine "${opts.engine}". Expected hybrid, gemini, or kokoro.`);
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

function findPython() {
    const envPy = process.env.VOICE_TTS_PYTHON?.trim();
    if (envPy && fs.existsSync(envPy)) return envPy;
    if (process.platform === "win32") {
        const venvPy = path.join(os.homedir(), ".venvs", "voice-tts", "Scripts", "python.exe");
        if (fs.existsSync(venvPy)) return venvPy;
    } else {
        const venvPy = path.join(os.homedir(), ".venvs", "voice-tts", "bin", "python");
        if (fs.existsSync(venvPy)) return venvPy;
    }
    return "python";
}

function redact(text, secret) {
    if (!text) return "";
    if (!secret) return text;
    return String(text).split(secret).join("[REDACTED]");
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function spokenTextOf(line) {
    if (Array.isArray(line.turns) && line.turns.length > 0) {
        return line.turns.map((t) => t.text).join(" ");
    }
    return line.text || "";
}

function lineHash(line, role, engine) {
    const voiceConfig = engine === "gemini"
        ? (Array.isArray(line.turns) ? line.turns.map((t) => [t.speaker, t.voice, t.style || ""]) : role.geminiVoice)
        : { voice: role.kokoroVoice, lang: role.kokoroLang, speed: role.kokoroSpeed };
    const payload = {
        id: line.id,
        role: role.id,
        engine,
        voiceConfig,
        filter: role.filter,
        style: line.style || "",
        text: line.text || "",
        turns: line.turns || null
    };
    const hasLineOverrides = Boolean(
        line.filter
        || line.kokoroVoice
        || line.kokoroLang
        || line.kokoroSpeed !== undefined
        || line.geminiVoice
        || (Array.isArray(line.turns) && line.turns.some((t) => t.kokoroVoice || t.kokoroLang || t.kokoroSpeed !== undefined))
    );
    if (hasLineOverrides) {
        payload.lineOverrides = {
            filter: line.filter || null,
            kokoroVoice: line.kokoroVoice || null,
            kokoroLang: line.kokoroLang || null,
            kokoroSpeed: line.kokoroSpeed ?? null,
            geminiVoice: line.geminiVoice || null
        };
    }
    return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 16);
}

function readJson(filePath) {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function loadLocaleLines(localesDir, inputOverride) {
    const files = inputOverride
        ? [path.resolve(inputOverride)]
        : fs.readdirSync(localesDir)
            .filter((name) => /^voices-.+\.json$/.test(name))
            .sort((a, b) => a.localeCompare(b, "en"))
            .map((name) => path.join(localesDir, name));

    const lines = [];
    const seen = new Set();
    for (const filePath of files) {
        const doc = readJson(filePath);
        for (const line of doc.lines ?? []) {
            if (seen.has(line.id)) throw new Error(`Duplicate line id "${line.id}" in ${filePath}`);
            seen.add(line.id);
            lines.push({ ...line, _source: path.basename(filePath) });
        }
    }
    return { files, lines };
}

function loadManifest(manifestPath) {
    if (!fs.existsSync(manifestPath)) return { version: 1, entries: new Map() };
    const doc = readJson(manifestPath);
    const entries = new Map();
    for (const item of doc.lines ?? []) {
        if (item?.id) entries.set(item.id, item);
    }
    return { version: doc.version ?? 1, entries };
}

function saveManifest(manifestPath, cast, entriesMap) {
    const lines = [...entriesMap.values()].sort((a, b) => a.id.localeCompare(b.id, "en"));
    const doc = {
        version: 1,
        generatedBy: "scripts/audio/voices.mjs",
        filters: cast.filters,
        roles: cast.roles.map(({ id, name, group, accent, age, style, filter, engine, geminiVoice, kokoroVoice }) => ({
            id, name, group, accent, age, style, filter, engine, geminiVoice, kokoroVoice
        })),
        lines
    };
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, JSON.stringify(doc, null, 2) + "\n", "utf8");
}

function estimateGeminiCost(charCount) {
    // Promo rates through 31 Dec 2026: $0.50/1M text input tokens, $9.00/1M audio output tokens.
    // Standard rates from 1 Jan 2027: $1.00/1M text input tokens, $18.00/1M audio output tokens.
    const estInputTokens = Math.ceil(charCount / 4);
    const estSeconds = charCount / 14;
    const estAudioTokens = Math.ceil(estSeconds * 25);
    const promo = (estInputTokens / 1e6) * 0.50 + (estAudioTokens / 1e6) * 9.00;
    const standard = (estInputTokens / 1e6) * 1.00 + (estAudioTokens / 1e6) * 18.00;
    return { estInputTokens, estAudioTokens, promo, standard };
}

function extractAudioFromInteraction(data) {
    if (Array.isArray(data?.steps)) {
        for (const step of data.steps) {
            if (step?.type !== "model_output" || !Array.isArray(step.content)) continue;
            for (const item of step.content) {
                if (item?.type === "audio" && typeof item.data === "string" && item.data.length > 0) {
                    return item.data;
                }
            }
        }
    }
    if (Array.isArray(data?.outputs)) {
        for (const item of data.outputs) {
            if (item?.type === "audio" && typeof item.data === "string" && item.data.length > 0) {
                return item.data;
            }
        }
    }
    return null;
}

async function callGeminiTts(line, role, model, apiKey) {
    const isMulti = Array.isArray(line.turns) && line.turns.length > 0;
    const speechConfig = [];
    let content;

    if (isMulti) {
        const seenSpeakers = new Map();
        for (const turn of line.turns) {
            if (!seenSpeakers.has(turn.speaker)) {
                seenSpeakers.set(turn.speaker, turn.voice);
                speechConfig.push({ speaker: turn.speaker, voice: turn.voice });
            }
        }
        content = line.turns.map((turn) => ({
            type: "text",
            text: turn.text,
            annotations: [{ type: "speech_metadata", speaker: turn.speaker, style: turn.style || line.style || role.style }]
        }));
    } else {
        speechConfig.push({ voice: role.geminiVoice });
        content = [{
            type: "text",
            text: line.text,
            annotations: [{ type: "speech_metadata", style: line.style || role.style }]
        }];
    }

    const response = await fetch(API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
            "Api-Revision": API_REVISION
        },
        body: JSON.stringify({
            model,
            response_format: { type: "audio" },
            generation_config: { speech_config: speechConfig },
            input: [{ type: "user_input", content }]
        }),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS)
    });

    if (!response.ok) {
        const bodyText = redact(await response.text().catch(() => ""), apiKey);
        const retryAfter = Number(response.headers.get("retry-after") || 0);
        const err = new Error(`HTTP ${response.status} (${model}): ${bodyText}`);
        err.status = response.status;
        err.retryAfter = Number.isFinite(retryAfter) ? retryAfter : 0;
        throw err;
    }

    const data = await response.json();
    const audioB64 = extractAudioFromInteraction(data);
    if (!audioB64) {
        throw new Error(`No audio data returned by ${model} for "${line.id}"`);
    }
    return Buffer.from(audioB64, "base64");
}

function isQuotaError(err) {
    if (!err) return false;
    if (err.status === 429) return true;
    const msg = String(err.message || "").toLowerCase();
    return msg.includes("429") || msg.includes("too_many_requests") || msg.includes("resource_exhausted") || msg.includes("quota");
}

function isDailyQuotaError(err) {
    const msg = String(err?.message || "").toLowerCase();
    return msg.includes("per day") || msg.includes("perday") || msg.includes("daily") || msg.includes("rpd");
}

async function synthesizeGeminiWithRetry(line, role, apiKey, state) {
    const models = state.primaryExhausted
        ? [GEMINI_FALLBACK_MODEL]
        : [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL];

    let lastErr = null;
    for (const model of models) {
        if (model === GEMINI_FALLBACK_MODEL && state.fallbackExhausted) continue;
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                const wavBuffer = await callGeminiTts(line, role, model, apiKey);
                return { wavBuffer, model };
            } catch (err) {
                lastErr = err;
                if (!isQuotaError(err)) throw err;
                if (isDailyQuotaError(err)) {
                    if (model === GEMINI_PRIMARY_MODEL) state.primaryExhausted = true;
                    else state.fallbackExhausted = true;
                    break;
                }
                if (attempt === 1) {
                    const waitMs = Math.max(10_000, (err.retryAfter || 15) * 1000);
                    console.log(`  [gemini] rate limit on ${model} for ${line.id}, waiting ${(waitMs / 1000).toFixed(0)}s...`);
                    await sleep(waitMs);
                } else if (model === GEMINI_PRIMARY_MODEL) {
                    console.log(`  [gemini] switching ${line.id} to ${GEMINI_FALLBACK_MODEL} after 429...`);
                }
            }
        }
    }
    throw lastErr || new Error(`Gemini TTS failed for "${line.id}"`);
}

function measureAudio(ffmpeg, ffprobe, filePath) {
    const probe = spawnSync(ffprobe, [
        "-v", "error",
        "-show_entries", "format=duration,size",
        "-of", "json",
        filePath
    ], { encoding: "utf8" });
    let duration = 0;
    let bytes = fs.statSync(filePath).size;
    if (probe.status === 0 && probe.stdout.trim()) {
        const info = JSON.parse(probe.stdout);
        duration = Number(info.format?.duration || 0);
        bytes = Number(info.format?.size || bytes);
    }
    const vol = spawnSync(ffmpeg, ["-i", filePath, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
    const meanMatch = vol.stderr?.match(/mean_volume:\s*([-\d.]+)\s*dB/);
    const maxMatch = vol.stderr?.match(/max_volume:\s*([-\d.]+)\s*dB/);
    return {
        duration: Number(duration.toFixed(2)),
        bytes,
        meanDb: meanMatch ? Number(meanMatch[1]) : null,
        peakDb: maxMatch ? Number(maxMatch[1]) : null
    };
}

function encodeWithFilter(ffmpeg, rawWav, filterKey, outOgg, outM4a, useTrim) {
    const trimPrefix = useTrim ? `${SILENCE_TRIM},` : "";
    const runEncode = (outFile, codecArgs) => {
        if (filterKey === "am_radio") {
            const fc = (
                `[0:a]${trimPrefix}highpass=f=280,lowpass=f=3200,` +
                "acompressor=threshold=-18dB:ratio=4," +
                "loudnorm=I=-16:TP=-1.5:LRA=7[voice];" +
                "anoisesrc=color=pink:amplitude=0.005:sample_rate=24000," +
                "highpass=f=500,lowpass=f=3000[static];" +
                "[voice][static]amix=inputs=2:duration=first:normalize=0:dropout_transition=0," +
                "alimiter=limit=0.80:level=disabled[out]"
            );
            const res = spawnSync(ffmpeg, [
                "-y", "-hide_banner", "-loglevel", "error",
                "-i", rawWav,
                "-filter_complex", fc,
                "-map", "[out]",
                ...codecArgs,
                outFile
            ], { encoding: "utf8" });
            if (res.status !== 0) throw new Error(`ffmpeg am_radio failed: ${res.stderr}`);
        } else if (filterKey === "magnetic_tape_1956") {
            const fc = (
                `[0:a]${trimPrefix}highpass=f=240,lowpass=f=3100,` +
                "vibrato=f=3.2:d=0.04," +
                "acompressor=threshold=-18dB:ratio=4," +
                "loudnorm=I=-16:TP=-1.5:LRA=7[voice];" +
                "anoisesrc=color=pink:amplitude=0.004:sample_rate=24000," +
                "highpass=f=400,lowpass=f=2900[hiss];" +
                "[voice][hiss]amix=inputs=2:duration=first:normalize=0:dropout_transition=0," +
                "alimiter=limit=0.80:level=disabled[out]"
            );
            const res = spawnSync(ffmpeg, [
                "-y", "-hide_banner", "-loglevel", "error",
                "-i", rawWav,
                "-filter_complex", fc,
                "-map", "[out]",
                ...codecArgs,
                outFile
            ], { encoding: "utf8" });
            if (res.status !== 0) throw new Error(`ffmpeg magnetic_tape_1956 failed: ${res.stderr}`);
        } else {
            const chain = `${trimPrefix}${DS18_FILTERS[filterKey] ?? DS18_FILTERS.clean_voice}`;
            const res = spawnSync(ffmpeg, [
                "-y", "-hide_banner", "-loglevel", "error",
                "-i", rawWav,
                "-af", chain,
                ...codecArgs,
                outFile
            ], { encoding: "utf8" });
            if (res.status !== 0) throw new Error(`ffmpeg (${filterKey}) failed: ${res.stderr}`);
        }
    };

    runEncode(outOgg, ["-c:a", "libopus", "-b:a", "32k", "-ac", "1", "-ar", "48000"]);
    runEncode(outM4a, ["-c:a", "aac", "-b:a", "48k", "-ac", "1", "-ar", "48000", "-movflags", "+faststart"]);
}

function postProcessLine(ffmpeg, ffprobe, rawWav, filterKey, outDir, lineId) {
    const outOgg = path.join(outDir, `${lineId}.ogg`);
    const outM4a = path.join(outDir, `${lineId}.m4a`);
    encodeWithFilter(ffmpeg, rawWav, filterKey, outOgg, outM4a, true);
    let metrics = measureAudio(ffmpeg, ffprobe, outOgg);
    if (metrics.duration < 0.5) {
        // Fallback without aggressive silence trimming on very quiet/short clips
        encodeWithFilter(ffmpeg, rawWav, filterKey, outOgg, outM4a, false);
        metrics = measureAudio(ffmpeg, ffprobe, outOgg);
    }
    const m4aBytes = fs.statSync(outM4a).size;
    return {
        ogg: `/assets/audio/voices/${lineId}.ogg`,
        m4a: `/assets/audio/voices/${lineId}.m4a`,
        duration: metrics.duration,
        meanDb: metrics.meanDb,
        peakDb: metrics.peakDb,
        oggBytes: metrics.bytes,
        m4aBytes
    };
}

function runKokoroBatch(pythonBin, synthScript, jobs) {
    if (jobs.length === 0) return;
    const tmpBatch = path.join(os.tmpdir(), `kokoro-batch-${process.pid}-${Date.now()}.json`);
    fs.writeFileSync(tmpBatch, JSON.stringify(jobs, null, 2), "utf8");
    try {
        execFileSync(pythonBin, [synthScript, "--batch", tmpBatch], { stdio: "inherit" });
    } finally {
        if (fs.existsSync(tmpBatch)) fs.unlinkSync(tmpBatch);
    }
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    const scriptDir = path.dirname(fileURLToPath(import.meta.url));
    const repoRoot = path.resolve(scriptDir, "../..");
    const castPath = path.join(scriptDir, "voice-cast.json");
    const synthScript = path.join(scriptDir, "kokoro_synth.py");
    const localesDir = path.join(repoRoot, "public", "locales", "en");
    const outDir = path.join(repoRoot, "public", "assets", "audio", "voices");
    const manifestPath = path.join(outDir, "manifest.json");

    const cast = readJson(castPath);
    const rolesById = new Map(cast.roles.map((r) => [r.id, r]));
    const { files: localeFiles, lines: allLines } = loadLocaleLines(localesDir, opts.input);
    const manifest = loadManifest(manifestPath);

    const selected = allLines.filter((line) => {
        if (!opts.only) return true;
        return opts.only.has(line.id) || opts.only.has(line.role);
    });

    const cached = [];
    const pendingGemini = [];
    const pendingKokoro = [];

    for (const line of selected) {
        const role = rolesById.get(line.role);
        if (!role) throw new Error(`Line "${line.id}" references unknown role "${line.role}"`);
        const targetEngine = opts.engine === "hybrid" ? role.engine : opts.engine;
        const hash = lineHash(line, role, targetEngine);
        const existing = manifest.entries.get(line.id);
        const oggPath = path.join(outDir, `${line.id}.ogg`);
        const m4aPath = path.join(outDir, `${line.id}.m4a`);
        const filesExist = fs.existsSync(oggPath) && fs.statSync(oggPath).size > 0
            && fs.existsSync(m4aPath) && fs.statSync(m4aPath).size > 0;

        if (!opts.force && existing?.hash === hash && filesExist) {
            cached.push({ line, role, targetEngine, hash });
        } else if (targetEngine === "gemini") {
            pendingGemini.push({ line, role, targetEngine, hash });
        } else {
            pendingKokoro.push({ line, role, targetEngine, hash });
        }
    }

    const geminiChars = pendingGemini.reduce((sum, item) => sum + spokenTextOf(item.line).length, 0);
    const kokoroChars = pendingKokoro.reduce((sum, item) => sum + spokenTextOf(item.line).length, 0);
    const cost = estimateGeminiCost(geminiChars);

    console.log("Voice generation summary");
    console.log(`  Locale files:    ${localeFiles.map((f) => path.basename(f)).join(", ")}`);
    console.log(`  Engine mode:     ${opts.engine}`);
    console.log(`  Selected lines:  ${selected.length}`);
    console.log(`  Cached/skipped:  ${cached.length}`);
    console.log(`  To Gemini TTS:   ${pendingGemini.length} line(s), ${geminiChars} chars`);
    console.log(`  Est. Gemini $:   ~$${cost.promo.toFixed(4)} promo (through 31 Dec 2026) / ~$${cost.standard.toFixed(4)} standard (from 1 Jan 2027) — $0 within Free Tier quota`);
    console.log(`  To Kokoro-82M:   ${pendingKokoro.length} line(s), ${kokoroChars} chars ($0 local)`);

    if (opts.dryRun) {
        console.log("\n[dry-run] No audio generated and no files modified.");
        return;
    }

    if (pendingGemini.length === 0 && pendingKokoro.length === 0) {
        console.log("\nEverything is up to date; nothing to generate.");
        return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
    if (pendingGemini.length > 0 && !apiKey) {
        throw new Error(
            "GEMINI_API_KEY is not set in the environment, and Gemini TTS lines are pending. " +
            "Set GEMINI_API_KEY (or pass --engine kokoro) and re-run."
        );
    }

    const ffmpeg = findBinary("ffmpeg");
    const ffprobe = findBinary("ffprobe");
    const pythonBin = findPython();
    fs.mkdirSync(outDir, { recursive: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cit-voices-"));

    const effectiveVoice = (item, actualEngine) => {
        if (actualEngine === "gemini") return item.line.geminiVoice || item.role.geminiVoice;
        if (Array.isArray(item.line.turns) && item.line.turns.length > 0) {
            const turnVoices = [...new Set(item.line.turns.map((t) => t.kokoroVoice || item.line.kokoroVoice || item.role.kokoroVoice))];
            return turnVoices.join(",");
        }
        return item.line.kokoroVoice || item.role.kokoroVoice;
    };
    const buildEntry = (item, actualEngine, modelName, processed) => ({
        id: item.line.id,
        role: item.role.id,
        group: item.role.group,
        category: item.line.category || "misc",
        topic: item.line.topic || "general",
        mood: item.line.mood || "neutral",
        text: item.line.text,
        filter: item.line.filter || item.role.filter,
        engine: actualEngine,
        engineRequested: item.targetEngine,
        model: modelName,
        voice: effectiveVoice(item, actualEngine),
        hash: item.hash,
        ...processed
    });

    const quotaState = { primaryExhausted: false, fallbackExhausted: false };
    const fallbackKokoroItems = [];
    let geminiDone = 0;
    let kokoroDone = 0;

    try {
        // 1. Gemini TTS lines (paced to stay inside Free Tier RPM)
        for (let i = 0; i < pendingGemini.length; i++) {
            const item = pendingGemini[i];
            if (i > 0 && !(quotaState.primaryExhausted && quotaState.fallbackExhausted)) {
                await sleep(GEMINI_DELAY_MS);
            }
            if (quotaState.primaryExhausted && quotaState.fallbackExhausted) {
                if (opts.fallbackKokoro) {
                    console.log(`  [fallback] ${item.line.id} -> Kokoro (${item.role.kokoroVoice})`);
                    fallbackKokoroItems.push(item);
                    continue;
                }
                throw new Error("Gemini daily quota exhausted. Re-run tomorrow or pass --fallback-kokoro.");
            }
            try {
                console.log(`[gemini ${i + 1}/${pendingGemini.length}] ${item.line.id} (${item.role.geminiVoice})...`);
                const { wavBuffer, model } = await synthesizeGeminiWithRetry(item.line, item.role, apiKey, quotaState);
                const rawWav = path.join(tmpDir, `${item.line.id}.wav`);
                fs.writeFileSync(rawWav, wavBuffer);
                const filterKey = item.line.filter || item.role.filter;
                const processed = postProcessLine(ffmpeg, ffprobe, rawWav, filterKey, outDir, item.line.id);
                manifest.entries.set(item.line.id, buildEntry(item, "gemini", model, processed));
                saveManifest(manifestPath, cast, manifest.entries);
                geminiDone++;
                console.log(`  ok ${item.line.id}: ${model}, ${processed.duration}s, mean=${processed.meanDb}dB, peak=${processed.peakDb}dB`);
            } catch (err) {
                if (isQuotaError(err) && opts.fallbackKokoro) {
                    console.log(`  [fallback] Gemini quota hit on ${item.line.id}; queueing Kokoro (${item.role.kokoroVoice})`);
                    fallbackKokoroItems.push(item);
                    continue;
                }
                throw new Error(redact(err.message, apiKey));
            }
        }

        // 2. Local Kokoro-82M batch (planned Kokoro lines + any Gemini quota fallbacks)
        const allKokoro = [...pendingKokoro, ...fallbackKokoroItems];
        if (allKokoro.length > 0) {
            console.log(`\n[kokoro] Synthesizing ${allKokoro.length} line(s) locally...`);
            const batchJobs = allKokoro.map((item) => {
                const baseVoice = item.line.kokoroVoice || item.role.kokoroVoice;
                const baseLang = item.line.kokoroLang || item.role.kokoroLang;
                const baseSpeed = item.line.kokoroSpeed ?? item.role.kokoroSpeed ?? 1.0;
                const hasTurns = Array.isArray(item.line.turns) && item.line.turns.length > 0;
                return {
                    id: item.line.id,
                    wav: path.join(tmpDir, `${item.line.id}.wav`),
                    text: spokenTextOf(item.line),
                    voice: baseVoice,
                    lang: baseLang,
                    speed: baseSpeed,
                    turns: hasTurns ? item.line.turns.map((t) => ({
                        text: t.text,
                        voice: t.kokoroVoice || baseVoice,
                        lang: t.kokoroLang || baseLang,
                        speed: t.kokoroSpeed ?? baseSpeed,
                        pauseSec: t.pauseSec ?? 0.26
                    })) : undefined
                };
            });
            runKokoroBatch(pythonBin, synthScript, batchJobs);
            for (const item of allKokoro) {
                const rawWav = path.join(tmpDir, `${item.line.id}.wav`);
                const filterKey = item.line.filter || item.role.filter;
                const processed = postProcessLine(ffmpeg, ffprobe, rawWav, filterKey, outDir, item.line.id);
                const entry = buildEntry(item, "kokoro", "kokoro-v1.0-onnx", processed);
                manifest.entries.set(item.line.id, entry);
                saveManifest(manifestPath, cast, manifest.entries);
                kokoroDone++;
                console.log(`  ok ${item.line.id}: kokoro(${entry.voice}, ${filterKey}), ${processed.duration}s, mean=${processed.meanDb}dB, peak=${processed.peakDb}dB`);
            }
        }
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    saveManifest(manifestPath, cast, manifest.entries);
    console.log(`\nDone: gemini=${geminiDone}, kokoro=${kokoroDone}, cached=${cached.length}, total=${manifest.entries.size}`);
}

main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
});
