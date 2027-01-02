#!/usr/bin/env node
/**
 * Generate instrumental gameplay soundtrack tracks using Gemini Lyria 4
 * (`lyria-4` via the v1beta Interactions API) into `public/assets/music/`,
 * then sync `src/audio/music/recordedTracks.js` via `import-tracks.mjs --sync-only`.
 *
 * Requires `GEMINI_API_KEY` in the environment (or in `.env.local` / `.env` at repo root).
 * On Windows after `setx GEMINI_API_KEY ...`, load it in the current PowerShell session:
 *   $env:GEMINI_API_KEY = [Environment]::GetEnvironmentVariable('GEMINI_API_KEY', 'User')
 *
 * Usage:
 *   node scripts/audio/generate-lyria-tracks.mjs [--only id1,id2] [--overwrite] [--concurrency 2] [--dry-run]
 *   node scripts/audio/generate-lyria-tracks.mjs --id my-track --title "My Track" --mood skirmish --prompt "..."
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";
const MODEL = "lyria-4";
const REQUEST_TIMEOUT_MS = 360_000;
const MIN_AUDIO_BYTES = 10_000;

const VALID_MOODS = new Set(["menu", "calm", "skirmish", "climax", "victory", "defeat"]);

const CATALOG = Object.freeze([
    {
        id: "iron-briefing",
        file: "iron_briefing.mp3",
        title: "Iron Briefing",
        mood: "menu",
        prompt: "A 2-minute atmospheric 1950s alternate-history military war-room industrial electronic menu theme at 88 BPM in D minor. Slow pulsing analog synth bass ostinato, distant metallic relay ticking, ominous warm low brass swells, subtle brushed military snare accents, and faint crystalline glass harmonics. Instrumental only, no vocals, clean mastered mix."
    },
    {
        id: "blueglass-horizon",
        file: "blueglass_horizon.mp3",
        title: "Blueglass Horizon",
        mood: "menu",
        prompt: "A 2-minute brooding mid-century retro-futuristic strategy briefing theme at 92 BPM in F# minor. Deep analog synthesizer pads, sparse tape-echo electric guitar arpeggios, methodical mechanical clockwork percussion, muted low French horns, and subtle laboratory shimmer. Instrumental only, no vocals, balanced spacious mix."
    },
    {
        id: "convoy-ambush",
        file: "convoy_ambush.mp3",
        title: "Convoy Ambush",
        mood: "skirmish",
        prompt: "A 2-minute 15-second driving 1990s-style industrial rock and desert funk tactical combat track at 118 BPM in E minor. Punchy tight breakbeat drums, syncopated hand percussion and darbuka accents, gritty palm-muted distorted electric guitar riffs, locked electric bass groove sitting cleanly under the drums, and sharp muted brass stabs. Instrumental only, no vocals."
    },
    {
        id: "armoured-column",
        file: "armoured_column.mp3",
        title: "Armoured Column",
        mood: "skirmish",
        prompt: "A 2-minute 15-second relentless heavy industrial military march-rock combat track at 114 BPM in D minor. Stomping mechanical kick drum, metallic anvil strikes, crisp marching snare rolls, heavy distorted electric guitar power-chord chugs, pulsing analog synth bass, and commanding low brass hits. Instrumental only, no vocals, clean balanced low end."
    },
    {
        id: "alpine-calibration",
        file: "alpine_calibration.mp3",
        title: "Alpine Calibration",
        mood: "skirmish",
        prompt: "A 2-minute 15-second taut Cold War precision electronic-industrial skirmish track at 122 BPM in C# minor. Crisp ticking clockwork hi-hats, driving 16th-note analog sequencer arpeggios, tight punchy drums with metallic percussion, jagged overdriven electric guitar stabs, and resonant analog synth leads. Instrumental only, no vocals."
    },
    {
        id: "cherenkov-overload",
        file: "cherenkov_overload.mp3",
        title: "Cherenkov Overload",
        mood: "climax",
        prompt: "A 2-minute 30-second high-intensity industrial metal and urgent electronic big-battle track at 130 BPM in C minor. Relentless pounding drums, aggressive distorted electric guitar riffs, urgent cinematic brass fanfares, rapid pulsing analog synthesizer arpeggios, and soaring dramatic string ostinatos. Instrumental only, no vocals, punchy mastered mix without clipping."
    },
    {
        id: "iron-curtain-breach",
        file: "iron_curtain_breach.mp3",
        title: "Iron Curtain Breach",
        mood: "climax",
        prompt: "A 2-minute 30-second ferocious all-out mechanized warfare industrial rock track at 128 BPM in G minor. Thunderous war toms and hard snapping snare, crunchy aggressive electric guitar riffs, dark heavy synth bassline, heroic dramatic brass swells, and metallic percussion crashes. Instrumental only, no vocals."
    },
    {
        id: "redline-barrage",
        file: "redline_barrage.mp3",
        title: "Redline Barrage",
        mood: "climax",
        prompt: "A 2-minute 30-second frantic late-game artillery siege industrial breakbeat track at 134 BPM in F minor. Blistering breakbeat drums and industrial steel clangs, syncopated heavy distorted guitar and bass riffs, urgent staccato strings, piercing brass stabs, building relentlessly to a massive climax. Instrumental only, no vocals."
    },
    {
        id: "banners-over-the-ridge",
        file: "banners_over_the_ridge.mp3",
        title: "Banners Over the Ridge",
        mood: "victory",
        once: true,
        prompt: "A 45-second triumphant military industrial victory cue at 112 BPM in D major. [0:00 - 0:08] Crisp marching snare roll and low brass swell. [0:08 - 0:34] Bold heroic brass fanfare, soaring strings, resonant timpani, and triumphant crash cymbals. [0:34 - 0:45] Strong resolved D major chord with natural hall decay. Instrumental only, no vocals."
    },
    {
        id: "ashes-of-the-command",
        file: "ashes_of_the_command.mp3",
        title: "Ashes of the Command",
        mood: "defeat",
        once: true,
        prompt: "A 45-second somber, dignified military defeat cue at 74 BPM in D minor. [0:00 - 0:10] Slow distant metallic toll and dark low string pad. [0:10 - 0:34] Mournful muted French horn melody over descending warm low brass chords. [0:34 - 0:45] Fading quietly into silence on a final low sustained D minor chord. Instrumental only, no vocals."
    }
]);

function printHelp() {
    console.log([
        "Usage:",
        "  node scripts/audio/generate-lyria-tracks.mjs [options]",
        "",
        "Options:",
        "  --only <id1,id2>     Generate only the specified catalog track IDs",
        "  --overwrite          Regenerate files that already exist",
        "  --concurrency <n>    Number of parallel API requests (default: 2)",
        "  --dry-run            Print planned tracks and prompts without calling the API",
        "  --id <id>            Ad-hoc track id (use with --mood and --prompt)",
        "  --title <title>      Ad-hoc track display title",
        "  --mood <mood>        Ad-hoc track mood (menu|calm|skirmish|climax|victory|defeat)",
        "  --prompt <prompt>    Ad-hoc generation prompt",
        "  --help, -h           Show this help"
    ].join("\n"));
}

function parseArgs(argv) {
    const opts = {
        only: null,
        overwrite: false,
        concurrency: 2,
        dryRun: false,
        id: null,
        title: null,
        mood: null,
        prompt: null
    };
    const readValue = (index, flag) => {
        const value = argv[index];
        if (value === undefined || value.startsWith("--")) {
            throw new Error(`${flag} requires a value`);
        }
        return value;
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--overwrite") {
            opts.overwrite = true;
        } else if (arg === "--dry-run") {
            opts.dryRun = true;
        } else if (arg === "--only") {
            opts.only = readValue(++i, "--only").split(",").map((s) => s.trim()).filter(Boolean);
        } else if (arg.startsWith("--only=")) {
            opts.only = arg.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean);
        } else if (arg === "--concurrency") {
            opts.concurrency = Number(readValue(++i, "--concurrency"));
        } else if (arg.startsWith("--concurrency=")) {
            opts.concurrency = Number(arg.slice("--concurrency=".length));
        } else if (arg === "--id") {
            opts.id = readValue(++i, "--id").trim();
        } else if (arg.startsWith("--id=")) {
            opts.id = arg.slice("--id=".length).trim();
        } else if (arg === "--title") {
            opts.title = readValue(++i, "--title").trim();
        } else if (arg.startsWith("--title=")) {
            opts.title = arg.slice("--title=".length).trim();
        } else if (arg === "--mood") {
            opts.mood = readValue(++i, "--mood").trim();
        } else if (arg.startsWith("--mood=")) {
            opts.mood = arg.slice("--mood=".length).trim();
        } else if (arg === "--prompt") {
            opts.prompt = readValue(++i, "--prompt").trim();
        } else if (arg.startsWith("--prompt=")) {
            opts.prompt = arg.slice("--prompt=".length).trim();
        } else if (arg === "--help" || arg === "-h") {
            printHelp();
            process.exit(0);
        } else {
            throw new Error(`Unknown option: ${arg}`);
        }
    }
    if (!Number.isInteger(opts.concurrency) || opts.concurrency < 1) {
        throw new Error("--concurrency must be a positive integer");
    }
    return opts;
}

function readEnvFileKey(filePath) {
    if (!fs.existsSync(filePath)) return null;
    const content = fs.readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const match = line.match(/^(?:export\s+)?GEMINI_API_KEY\s*=\s*(.+)$/);
        if (!match) continue;
        let value = match[1].trim();
        if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (value) return value;
    }
    return null;
}

function loadApiKey(repoRoot) {
    if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();
    for (const name of [".env.local", ".env"]) {
        const found = readEnvFileKey(path.join(repoRoot, name));
        if (found) return found;
    }
    throw new Error(
        "GEMINI_API_KEY is not set. Set it in your environment or in .env.local (do not commit keys)."
    );
}

function redactSecret(text, secret) {
    if (!text) return "";
    if (!secret) return text;
    return text.split(secret).join("[REDACTED]");
}

function extractAudioItem(data) {
    if (Array.isArray(data?.steps)) {
        for (const step of data.steps) {
            if (step?.type !== "model_output" || !Array.isArray(step.content)) continue;
            for (const item of step.content) {
                if (item?.type === "audio" && typeof item.data === "string" && item.data.length > 0) {
                    return item;
                }
            }
        }
    }
    if (Array.isArray(data?.outputs)) {
        for (const item of data.outputs) {
            if (item?.type === "audio" && typeof item.data === "string" && item.data.length > 0) {
                return item;
            }
        }
    }
    return null;
}

function isValidAudioBuffer(buffer) {
    if (buffer.length < MIN_AUDIO_BYTES) return { ok: false, reason: `too small (${buffer.length} bytes)` };
    const headerAscii = buffer.subarray(0, 4).toString("ascii");
    if (headerAscii.startsWith("ID3")) return { ok: true, format: "mp3-id3" };
    if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return { ok: true, format: "mp3-sync" };
    if (headerAscii === "RIFF") return { ok: true, format: "wav-riff" };
    return { ok: false, reason: `unrecognized audio header bytes: ${buffer.subarray(0, 8).toString("hex")}` };
}

function fileFromId(id) {
    return `${id.toLowerCase().replace(/[\s-]+/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "")}.mp3`;
}

function resolveTracks(opts) {
    const adHocSet = [opts.id, opts.title, opts.mood, opts.prompt].some((v) => v !== null);
    if (adHocSet) {
        if (!opts.id || !opts.mood || !opts.prompt) {
            throw new Error("Ad-hoc mode requires --id, --mood, and --prompt (optional: --title)");
        }
        if (!VALID_MOODS.has(opts.mood)) {
            throw new Error(`Invalid --mood "${opts.mood}". Expected one of: ${[...VALID_MOODS].join(", ")}`);
        }
        if (opts.only) {
            throw new Error("Cannot combine --only with ad-hoc mode (--id/--mood/--prompt)");
        }
        return [{
            id: opts.id,
            file: fileFromId(opts.id),
            title: opts.title ?? opts.id,
            mood: opts.mood,
            once: opts.mood === "victory" || opts.mood === "defeat",
            prompt: opts.prompt
        }];
    }

    if (!opts.only) return [...CATALOG];
    const byId = new Map(CATALOG.map((track) => [track.id, track]));
    return opts.only.map((id) => {
        const track = byId.get(id);
        if (!track) throw new Error(`Unknown track id in --only: "${id}". Valid IDs: ${[...byId.keys()].join(", ")}`);
        return track;
    });
}

async function generateTrack(track, apiKey, targetDir) {
    const destPath = path.join(targetDir, track.file);
    const response = await fetch(API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
            "Api-Revision": API_REVISION
        },
        body: JSON.stringify({
            model: MODEL,
            input: track.prompt
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });

    if (!response.ok) {
        const bodyText = redactSecret(await response.text().catch(() => ""), apiKey);
        throw new Error(`HTTP ${response.status} generating "${track.id}": ${bodyText}`);
    }

    const data = await response.json();
    if (data?.status === "failed" || data?.status === "cancelled") {
        const detail = redactSecret(JSON.stringify(data.error ?? data.status), apiKey);
        throw new Error(`Generation ${data.status} for "${track.id}": ${detail}`);
    }

    const audioItem = extractAudioItem(data);
    if (!audioItem) {
        const keys = Object.keys(data ?? {});
        const stepTypes = Array.isArray(data?.steps) ? data.steps.map((s) => s?.type) : [];
        throw new Error(
            `No audio payload returned for "${track.id}" (status=${data?.status ?? "unknown"}, keys=${keys.join(",")}, steps=${stepTypes.join(",")})`
        );
    }

    const buffer = Buffer.from(audioItem.data, "base64");
    const check = isValidAudioBuffer(buffer);
    if (!check.ok) {
        throw new Error(`Invalid audio output for "${track.id}": ${check.reason}`);
    }

    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(destPath, buffer);
    return { destPath, bytes: buffer.length, format: check.format, mimeType: audioItem.mime_type ?? "audio/mp3" };
}

async function runPool(items, concurrency, worker) {
    let nextIndex = 0;
    const errors = [];
    const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (nextIndex < items.length) {
            const index = nextIndex++;
            const item = items[index];
            try {
                await worker(item, index);
            } catch (error) {
                errors.push({ item, error });
            }
        }
    });
    await Promise.all(runners);
    return errors;
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    const scriptDir = path.dirname(fileURLToPath(import.meta.url));
    const repoRoot = path.resolve(scriptDir, "../..");
    const targetDir = path.join(repoRoot, "public", "assets", "music");
    const importerPath = path.join(scriptDir, "import-tracks.mjs");

    const tracks = resolveTracks(opts);
    const pending = [];
    const skipped = [];

    for (const track of tracks) {
        const destPath = path.join(targetDir, track.file);
        if (!opts.overwrite && fs.existsSync(destPath) && fs.statSync(destPath).size >= MIN_AUDIO_BYTES) {
            skipped.push(track);
        } else {
            pending.push(track);
        }
    }

    if (opts.dryRun) {
        console.log(`[dry-run] Model: ${MODEL} | Endpoint: ${API_URL}`);
        console.log(`[dry-run] Planned: ${pending.length} to generate, ${skipped.length} already present (skipped)`);
        for (const track of skipped) {
            console.log(`  [skip] ${track.id} -> public/assets/music/${track.file} (${track.mood})`);
        }
        for (const track of pending) {
            console.log(`  [gen]  ${track.id} -> public/assets/music/${track.file} (${track.mood}${track.once ? ", once" : ""})`);
            console.log(`         Title: ${track.title}`);
            console.log(`         Prompt: ${track.prompt}`);
        }
        return;
    }

    for (const track of skipped) {
        console.log(`skipped (already exists): ${track.id} -> public/assets/music/${track.file}`);
    }

    let generated = 0;
    let errors = [];

    if (pending.length > 0) {
        const apiKey = loadApiKey(repoRoot);
        console.log(`Generating ${pending.length} track(s) with ${MODEL} (concurrency=${opts.concurrency})...`);
        errors = await runPool(pending, opts.concurrency, async (track) => {
            const started = Date.now();
            console.log(`start: ${track.id} (${track.mood}) -> ${track.file}`);
            const result = await generateTrack(track, apiKey, targetDir);
            const secs = ((Date.now() - started) / 1000).toFixed(1);
            generated++;
            console.log(`done:  ${track.id} (${result.bytes} bytes, ${result.format}, ${result.mimeType}, ${secs}s)`);
        });
        for (const { item, error } of errors) {
            console.error(`failed: ${item.id}: ${error.message}`);
        }
    }

    if (generated > 0 || (pending.length === 0 && skipped.length > 0)) {
        console.log("Syncing src/audio/music/recordedTracks.js via import-tracks.mjs --sync-only...");
        execFileSync(process.execPath, [importerPath, "--sync-only"], { stdio: "inherit" });
    }

    console.log("");
    console.log(`Summary: generated=${generated}, skipped=${skipped.length}, failed=${errors.length}`);
    if (errors.length > 0) {
        process.exit(1);
    }
}

main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
});
