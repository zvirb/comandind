#!/usr/bin/env node
// Real-browser gate for E12: advances a match past 1 minute (creating the
// automatic in-memory recovery copy), mutates state after the copy, throws a
// synthetic step exception, captures the crash box screenshot, clicks
// "Go on from the last save", verifies state rolled back to the clean copy,
// and plays another full minute cleanly.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const GL_ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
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

async function hideDebugOverlays(page) {
    await page.evaluate(() => {
        const matches = ["Draw Calls:", "Navigation Settings", "Secure Error Handling Active"];
        for (const el of document.querySelectorAll("div, aside, section")) {
            const pos = getComputedStyle(el).position;
            if ((pos === "fixed" || pos === "absolute") && matches.some((m) => el.textContent?.includes(m)) && el.textContent.length < 400) {
                el.style.display = "none";
            }
        }
        const perf = document.getElementById("debug-performance");
        if (perf) perf.style.display = "none";
        if (perf?.parentElement && perf.parentElement !== document.body) perf.parentElement.style.display = "none";
    });
}

async function main() {
    const parsed = parseArgs({
        options: {
            out: { type: "string" },
            root: { type: "string" },
            help: { type: "boolean", default: false }
        }
    });
    if (parsed.values.help) {
        console.log("Usage: node .agents/skills/game-check/scripts/check-crash-recovery.mjs --out <folder>");
        return;
    }
    if (!parsed.values.out) throw new Error("--out <folder> is required");
    const outDir = resolve(parsed.values.out);
    mkdirSync(outDir, { recursive: true });
    const root = resolve(parsed.values.root ?? join(dirname(fileURLToPath(import.meta.url)), "../../../.."));
    const dist = join(root, "dist");
    if (!existsSync(join(dist, "index.html"))) throw new Error("dist/ missing; run npm run build first");

    const { chromium } = createRequire(join(root, "package.json"))("playwright");
    const browser = await launch(chromium);
    const server = await serve(dist);
    const unexpectedErrors = [];
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
        const page = await context.newPage();
        page.on("pageerror", (e) => unexpectedErrors.push(`page: ${e.message}`));
        page.on("console", (m) => {
            if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) {
                if (!m.text().includes("Synthetic step fault")) {
                    unexpectedErrors.push(`console: ${m.text()}`);
                }
            }
        });
        page.on("response", (r) => {
            const p = r.url().replace(`http://127.0.0.1:${server.address().port}`, "");
            if (r.status() >= 400 && p !== "/favicon.ico") unexpectedErrors.push(`http: ${r.status()} ${p}`);
        });

        await page.goto(`http://127.0.0.1:${server.address().port}/?debug=1`, { waitUntil: "load" });
        await waitForScene(page, "menu");
        await page.getByRole("button", { name: "Skirmish", exact: true }).click();
        await waitForScene(page, "setup");
        await page.getByRole("button", { name: "Start match", exact: true }).click();
        await waitForScene(page, "game");

        // Advance to 60s so automatic 1-minute in-memory checkpoint fires, then add post-copy decoy tanks and crash
        const setup = await page.evaluate(() => {
            const scene = window.game.sceneManager.current;
            const cheats = window.game.cheatConsole;
            for (const line of ["build hq a 100 -3,-2 force", "spawn main-tank 3 a 2,1"]) {
                cheats.input.value = line;
                cheats.submit();
            }
            scene.world.simTimeMs = 60000;
            scene.update(1 / 15);
            const saved = window.game.crashRecovery.memoryCheckpoints[0];
            // Add 5 decoy units after the checkpoint to prove rollback ignores post-checkpoint state
            cheats.input.value = "spawn main-tank 5 a 4,2";
            cheats.submit();
            scene.world.simTimeMs = 65000;
            const preCrashEntities = scene.world.entities.size;
            cheats.input.value = "fault step once Synthetic step fault";
            cheats.submit();
            return {
                savedTick: saved?.tick ?? null,
                savedSimTimeMs: saved?.playTimeMs ?? null,
                savedEntities: saved?.checkpoint?.world?.entities?.length ?? null,
                preCrashEntities
            };
        });

        await page.locator("#match-crash-dialog").waitFor({ state: "visible", timeout: 15000 });
        await hideDebugOverlays(page);
        const loopStopped = await page.evaluate(() => window.game.gameLoop.isRunning === false);
        const sentence = await page.locator("#crash-dialog-sentence").textContent();
        const statusText = await page.locator("#crash-dialog-status").textContent();
        const shotPath = join(outDir, "e12-crash-dialog.png");
        await page.screenshot({ path: shotPath });

        // Click "Go on from the last save" and play another full minute (60s)
        await page.locator("#crash-go-on-btn").click();
        await page.locator("#match-crash-dialog").waitFor({ state: "detached", timeout: 15000 });
        await waitForScene(page, "game");

        const after = await page.evaluate(() => {
            const scene = window.game.sceneManager.current;
            const restoredTick = scene.world.tick;
            const restoredSimTimeMs = Math.round(scene.world.simTimeMs);
            const restoredEntities = scene.world.entities.size;
            // Play another full minute (900 ticks @ 15 Hz)
            for (let i = 0; i < 60 * 15; i++) scene.update(1 / 15);
            return {
                loopRunning: window.game.gameLoop.isRunning,
                restoredTick,
                restoredSimTimeMs,
                restoredEntities,
                afterMinuteSimTimeMs: Math.round(scene.world.simTimeMs),
                afterMinuteTick: scene.world.tick
            };
        });

        const ok = unexpectedErrors.length === 0
            && loopStopped
            && after.loopRunning
            && setup.savedEntities !== null
            && after.restoredEntities < setup.preCrashEntities
            && Math.abs(after.restoredTick - setup.savedTick) <= 30
            && after.afterMinuteSimTimeMs >= after.restoredSimTimeMs + 59000;

        console.log(JSON.stringify({
            ok,
            loopStopped,
            sentence,
            statusText,
            setup,
            after,
            screenshot: shotPath,
            unexpectedErrors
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
