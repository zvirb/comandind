#!/usr/bin/env node
// Verifies UI20 named save slots, autosave, page reload, Main Menu Load/Continue,
// and state restoration in a real headless Chromium browser.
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
        console.log("Usage: node .agents/skills/game-check/scripts/check-save-load.mjs --out <folder>");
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
    const errors = [];
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
        const page = await context.newPage();
        page.on("dialog", (d) => d.accept().catch(() => {}));
        page.on("pageerror", (e) => errors.push(`page: ${e.message}`));
        page.on("console", (m) => {
            if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(`console: ${m.text()}`);
        });
        page.on("response", (r) => {
            const p = r.url().replace(`http://127.0.0.1:${server.address().port}`, "");
            if (r.status() >= 400 && p !== "/favicon.ico") errors.push(`http: ${r.status()} ${p}`);
        });

        await page.goto(`http://127.0.0.1:${server.address().port}/?debug=1`, { waitUntil: "load" });
        await waitForScene(page, "menu");
        await page.getByRole("button", { name: "Skirmish", exact: true }).click();
        await waitForScene(page, "setup");
        await page.getByRole("button", { name: "Start match", exact: true }).click();
        await waitForScene(page, "game");

        // Advance simulation and create one periodic autosave before opening Save dialog
        await page.evaluate(async () => {
            const scene = window.game.sceneManager.current;
            const cheats = window.game.cheatConsole;
            for (const line of ["build hq a 100 -3,-2 force", "spawn main-tank 2 a 2,1"]) {
                cheats.input.value = line;
                cheats.submit();
            }
            for (let i = 0; i < 15 * 15; i++) scene.update(1 / 15);
            await scene.triggerAutosave("periodic");
        });

        await hideDebugOverlays(page);
        await page.locator("#menu-btn").click();
        const beforeState = await page.evaluate(() => {
            const scene = window.game.sceneManager.current;
            return {
                simTimeMs: Math.round(scene.world.simTimeMs),
                tick: scene.world.tick,
                entityCount: scene.world.entities.size
            };
        });
        await page.locator("#ingame-menu-save").click();
        await page.locator("#save-slot-name-input").waitFor({ state: "visible" });
        await page.waitForSelector(".save-slot-row");
        await page.locator("#save-slot-name-input").fill("Northern Front — Sitting 1");
        const saveShot = join(outDir, "ui20-save-dialog.png");
        await page.screenshot({ path: saveShot });

        await page.locator("#save-slot-confirm-btn").click();
        await page.locator("#save-game-dialog").waitFor({ state: "detached" });
        const menuStatus = await page.locator("#ingame-menu-dialog .ui-dialog__status").textContent();

        // Reload the whole browser page (exercises page-close autosave + IndexedDB persistence)
        await page.reload({ waitUntil: "load" });
        await waitForScene(page, "menu");
        await hideDebugOverlays(page);
        await page.locator("#mainmenu-continue-btn").waitFor({ state: "visible" });
        const continueText = await page.locator("#mainmenu-continue-btn").textContent();

        await page.locator("#mainmenu-load-btn").click();
        await page.locator("#load-game-dialog").waitFor({ state: "visible" });
        await page.waitForSelector(".save-slot-row");
        const slotsListed = await page.evaluate(() => [...document.querySelectorAll(".save-slot-row")].map((row) => ({
            id: row.getAttribute("data-slot-id"),
            kind: row.getAttribute("data-slot-kind"),
            text: row.textContent.trim()
        })));
        const loadShot = join(outDir, "ui20-mainmenu-load.png");
        await page.screenshot({ path: loadShot });

        // Load the named save and continue playing
        await page.locator(".save-slot-row").filter({ hasText: "Northern Front — Sitting 1" }).locator("[data-action='load']").click();
        await waitForScene(page, "game");
        const afterState = await page.evaluate(() => {
            const scene = window.game.sceneManager.current;
            const restoredTimeMs = Math.round(scene.world.simTimeMs);
            const restoredTick = scene.world.tick;
            const restoredEntities = scene.world.entities.size;
            for (let i = 0; i < 5 * 15; i++) scene.update(1 / 15);
            return {
                restoredTimeMs,
                restoredTick,
                restoredEntities,
                afterContinueTimeMs: Math.round(scene.world.simTimeMs)
            };
        });

        const ok = errors.length === 0
            && afterState.restoredTick >= beforeState.tick
            && afterState.restoredTick <= beforeState.tick + 30
            && Math.abs(afterState.restoredEntities - beforeState.entityCount) <= 10
            && afterState.afterContinueTimeMs >= afterState.restoredTimeMs + 4500
            && slotsListed.some((s) => s.text.includes("Northern Front — Sitting 1"))
            && slotsListed.some((s) => s.kind === "autosave");

        console.log(JSON.stringify({
            ok,
            beforeState,
            afterState,
            menuStatus,
            continueText,
            slotsListed,
            screenshots: [saveShot, loadShot],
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
