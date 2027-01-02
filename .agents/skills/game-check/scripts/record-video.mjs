#!/usr/bin/env node
// Records a short WebM video with real WebAudio sound from the built game in headless Chromium.
// Composites full-viewport screenshots (WebGL canvas + DOM HUD) onto a MediaRecorder canvas
// alongside the live WebAudio master bus tapped through MediaStreamAudioDestinationNode.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `record-video: capture a WebM video with live WebAudio sound from a match.

Usage: node .agents/skills/game-check/scripts/record-video.mjs --out <file.webm> [options]

Options:
  --out <file.webm>     output WebM path (outside the repo)
  --shot <file.png>     optional clean PNG frame saved once toast is visible
  --seconds <n>         recording length in seconds (default 6)
  --fps <n>             composite frame rate (default 6)
  --look <x,y>          centre the camera on tile x,y
  --cheat <cmd>         repeatable cheat run before recording starts
  --mid-cheat <cmd>     repeatable cheat run ~1.2s into recording
  --mid-click <sel>     optional DOM selector clicked ~3.2s into recording
  --seed <number>       map seed (default 1)
  --size <WxH>          viewport size (default 1280x720)
  --root <folder>       game checkout (default: repo root)
  --help`;

const GL_ARGS = [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--autoplay-policy=no-user-gesture-required"
];
const TYPES = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4"
};

function browserPaths(chromium) {
    const home = homedir();
    const caches = [
        process.env.PLAYWRIGHT_BROWSERS_PATH,
        join(home, "AppData/Local/ms-playwright"),
        join(home, ".cache/ms-playwright"),
        join(home, "Library/Caches/ms-playwright")
    ];
    const downloads = caches.filter((c) => c && existsSync(c)).flatMap((cache) => readdirSync(cache)
        .filter((name) => /^chromium-\d+$/.test(name))
        .sort((a, b) => b.split("-")[1] - a.split("-")[1])
        .flatMap((name) => [
            "chrome-win64/chrome.exe",
            "chrome-win/chrome.exe",
            "chrome-linux64/chrome",
            "chrome-linux/chrome",
            "chrome-mac/Chromium.app/Contents/MacOS/Chromium"
        ].map((exe) => join(cache, name, exe))));
    let wanted = "";
    try { wanted = chromium.executablePath(); } catch { /* ignore */ }
    return [
        wanted,
        "/opt/pw-browsers/chromium",
        ...downloads,
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser"
    ].filter((p) => p && existsSync(p));
}

function serve(folder) {
    const server = createServer((req, res) => {
        let p;
        try { p = resolve(folder, `.${decodeURIComponent(new URL(req.url, "http://x").pathname)}`); } catch { p = ""; }
        if (p === folder || p.startsWith(folder + sep)) {
            if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
            if (existsSync(p)) {
                res.writeHead(200, { "Content-Type": TYPES[extname(p)] ?? "application/octet-stream" });
                return res.end(readFileSync(p));
            }
        }
        res.writeHead(404).end();
    });
    return new Promise((done, fail) => server.once("error", fail).listen(0, "127.0.0.1", () => done(server)));
}

async function launch(chromium) {
    const tried = [];
    for (const executablePath of browserPaths(chromium)) {
        try { return await chromium.launch({ headless: true, executablePath, args: GL_ARGS }); }
        catch (err) { tried.push(`${executablePath}: ${err.message.split("\n")[0]}`); }
    }
    throw new Error(`No browser started:\n${tried.join("\n")}`);
}

async function waitForScene(page, name, timeout = 60000) {
    await page.waitForFunction((wanted) => {
        const text = document.getElementById("loading-text")?.textContent ?? "";
        if (text.startsWith("ERROR")) throw new Error(text);
        const scenes = window.game?.isInitialized && window.game.sceneManager;
        return scenes && scenes.currentName === wanted && !scenes.transitioning;
    }, name, { timeout });
}

async function main() {
    if (process.argv.includes("--help")) {
        console.log(HELP);
        return;
    }
    const parsed = parseArgs({
        options: {
            out: { type: "string" },
            shot: { type: "string" },
            seconds: { type: "string", default: "6" },
            fps: { type: "string", default: "6" },
            look: { type: "string" },
            cheat: { type: "string", multiple: true, default: [] },
            "mid-cheat": { type: "string", multiple: true, default: [] },
            "mid-click": { type: "string" },
            seed: { type: "string", default: "1" },
            size: { type: "string", default: "1280x720" },
            root: { type: "string" },
            help: { type: "boolean", default: false }
        }
    });
    const o = parsed.values;
    if (!o.out) throw new Error("--out <file.webm> is required");
    const root = resolve(o.root ?? join(dirname(fileURLToPath(import.meta.url)), "../../../.."));
    const dist = join(root, "dist");
    if (!existsSync(join(dist, "index.html"))) throw new Error("dist/ is missing; run npm run build first");

    const outPath = resolve(o.out);
    mkdirSync(dirname(outPath), { recursive: true });
    const [, widthStr, heightStr] = /^(\d+)x(\d+)$/.exec(o.size) || [];
    const width = Number(widthStr || 1280);
    const height = Number(heightStr || 720);
    const seconds = Math.max(2, Number(o.seconds) || 6);
    const fps = Math.max(2, Math.min(24, Number(o.fps) || 6));

    const { chromium } = createRequire(join(root, "package.json"))("playwright");
    const browser = await launch(chromium);
    const server = await serve(dist);
    const errors = [];
    try {
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
        const page = await context.newPage();
        page.on("pageerror", (e) => errors.push(`page: ${e.message}`));
        page.on("console", (m) => {
            if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) {
                errors.push(`console: ${m.text()}`);
            }
        });
        page.on("response", (r) => {
            const p = r.url().replace(`http://127.0.0.1:${server.address().port}`, "");
            if (r.status() >= 400 && p !== "/favicon.ico") errors.push(`http: ${r.status()} ${p}`);
        });

        await page.goto(`http://127.0.0.1:${server.address().port}/?debug=1`, { waitUntil: "load" });
        await waitForScene(page, "menu");
        await page.evaluate((mapSeed) => {
            Object.assign(window.game.sceneManager.current.services, { mapSeed, mapBiome: "temperate" });
        }, Number(o.seed));
        await page.getByRole("button", { name: "Skirmish", exact: true }).click();
        await waitForScene(page, "setup");
        await page.getByRole("button", { name: "Start match", exact: true }).click();
        await waitForScene(page, "game");

        if (o.look) {
            const [tx, ty] = o.look.split(",").map(Number);
            await page.evaluate(([x, y]) => {
                const scene = window.game.sceneManager.current;
                const { camera } = scene.services;
                const ts = scene.tileMap.tileSize;
                camera.centerOn((x + 0.5) * ts, (y + 0.5) * ts);
                camera.setPosition(camera.targetX, camera.targetY);
            }, [tx, ty]);
        }

        const runCheats = async (list) => {
            for (const cmd of list) {
                await page.evaluate((line) => {
                    const cheats = window.game.cheatConsole;
                    cheats.input.value = line;
                    cheats.submit();
                }, cmd);
            }
        };
        await runCheats(o.cheat);

        // Hide ?debug=1 developer overlays so captured media shows the unobstructed player HUD.
        await page.evaluate(() => {
            const matches = ["Draw Calls:", "Navigation Settings", "Secure Error Handling Active"];
            for (const el of document.querySelectorAll("div, aside, section")) {
                if (el.id === "alert-feed" || el.id === "resource-bar" || el.closest("#alert-feed, #resource-bar")) continue;
                const pos = getComputedStyle(el).position;
                if ((pos === "fixed" || pos === "absolute") && matches.some((m) => el.textContent?.includes(m)) && el.textContent.length < 400) {
                    el.style.display = "none";
                }
            }
            const perf = document.getElementById("debug-performance");
            if (perf) perf.style.display = "none";
            if (perf?.parentElement && perf.parentElement !== document.body) perf.parentElement.style.display = "none";
        });

        // Unlock audio and start MediaRecorder combining composite canvas + live WebAudio bus
        await page.evaluate(async ({ w, h, frameRate }) => {
            const audio = window.game.audio || window.game.sceneManager.current?.services?.audio;
            if (!audio?.context || !audio?.output) {
                throw new Error("GameAudio context/output is missing");
            }
            audio.engine.unlock();
            if (audio.context.state !== "running") await audio.context.resume();

            const recCanvas = document.createElement("canvas");
            recCanvas.width = w;
            recCanvas.height = h;
            const ctx = recCanvas.getContext("2d");
            ctx.fillStyle = "#0b0d10";
            ctx.fillRect(0, 0, w, h);

            const dest = audio.context.createMediaStreamDestination();
            const analyser = audio.context.createAnalyser();
            analyser.fftSize = 1024;
            audio.output.connect(dest);
            audio.output.connect(analyser);

            const stream = new MediaStream([
                ...recCanvas.captureStream(frameRate).getVideoTracks(),
                ...dest.stream.getAudioTracks()
            ]);
            const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
                ? "video/webm;codecs=vp8,opus"
                : "video/webm";
            const chunks = [];
            const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_500_000, audioBitsPerSecond: 96_000 });
            recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

            const sampleBuf = new Float32Array(analyser.fftSize);
            let peakRms = 0;
            const pollAudio = () => {
                if (recorder.state !== "recording") return;
                analyser.getFloatTimeDomainData(sampleBuf);
                let sum = 0;
                for (let i = 0; i < sampleBuf.length; i++) sum += sampleBuf[i] * sampleBuf[i];
                const rms = Math.sqrt(sum / sampleBuf.length);
                if (rms > peakRms) peakRms = rms;
                requestAnimationFrame(pollAudio);
            };

            recorder.start(250);
            requestAnimationFrame(pollAudio);

            window.__ecRec = {
                recCanvas,
                ctx,
                recorder,
                chunks,
                mimeType,
                getPeakRms: () => peakRms,
                async drawPng(b64) {
                    const img = new Image();
                    await new Promise((res, rej) => {
                        img.onload = res;
                        img.onerror = rej;
                        img.src = `data:image/png;base64,${b64}`;
                    });
                    ctx.drawImage(img, 0, 0, w, h);
                },
                async stop() {
                    await new Promise((res) => {
                        recorder.onstop = res;
                        recorder.stop();
                    });
                    const blob = new Blob(chunks, { type: mimeType });
                    const buf = new Uint8Array(await blob.arrayBuffer());
                    let bin = "";
                    const step = 0x8000;
                    for (let i = 0; i < buf.length; i += step) {
                        bin += String.fromCharCode(...buf.subarray(i, i + step));
                    }
                    return { b64: btoa(bin), mimeType, bytes: buf.length, peakAudioRms: Number(peakRms.toFixed(5)) };
                }
            };
        }, { w: width, h: height, frameRate: fps });

        const startWall = Date.now();
        const intervalMs = Math.round(1000 / fps);
        let midCheatDone = false;
        let midClickDone = false;
        let shotSaved = false;
        let frames = 0;
        while (Date.now() - startWall < seconds * 1000) {
            const elapsed = Date.now() - startWall;
            if (!midCheatDone && o["mid-cheat"].length > 0 && elapsed >= 600) {
                midCheatDone = true;
                await runCheats(o["mid-cheat"]);
            }
            if (!midClickDone && o["mid-click"] && elapsed >= Math.max(3000, seconds * 500)) {
                midClickDone = true;
                const el = page.locator(o["mid-click"]).first();
                if (await el.count()) await el.click({ force: true }).catch(() => {});
            }
            const png = await page.screenshot({ type: "png", animations: "allow" });
            if (!shotSaved && o.shot) {
                const hasToast = await page.evaluate(() => document.querySelectorAll(".alert-toast").length > 0);
                if (hasToast) {
                    shotSaved = true;
                    const shotPath = resolve(o.shot);
                    mkdirSync(dirname(shotPath), { recursive: true });
                    writeFileSync(shotPath, png);
                }
            }
            await page.evaluate((b64) => window.__ecRec.drawPng(b64), png.toString("base64"));
            frames++;
            const spent = Date.now() - (startWall + elapsed);
            if (spent < intervalMs) await page.waitForTimeout(intervalMs - spent);
        }

        const warningsShown = await page.evaluate(() => (
            [...document.querySelectorAll(".alert-toast")].map((el) => el.textContent.trim())
        ));
        const result = await page.evaluate(() => window.__ecRec.stop());
        const videoBuf = Buffer.from(result.b64, "base64");
        writeFileSync(outPath, videoBuf);
        const durationMs = Date.now() - startWall;
        const ok = errors.length === 0 && videoBuf.length > 0 && result.peakAudioRms > 0;
        console.log(JSON.stringify({
            ok,
            out: outPath,
            bytes: videoBuf.length,
            mimeType: result.mimeType,
            durationMs,
            frames,
            peakAudioRms: result.peakAudioRms,
            warningsShown,
            errors
        }, null, 2));
        if (!ok) process.exitCode = 1;
    } finally {
        await browser.close();
        server.close();
    }
}

main().catch((err) => {
    console.error(JSON.stringify({ ok: false, error: err.message }));
    process.exitCode = 2;
});
