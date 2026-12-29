#!/usr/bin/env node
// Fast-forwards a live match in headless Chromium and captures PNG snapshots
// of the computer player's base at chosen simulation timestamps (e.g. 5m, 10m, 20m).
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `match-snapshots: capture PNG snapshots of a computer player's base over a simulated match.

Usage: node .agents/skills/game-check/scripts/match-snapshots.mjs --out <folder> [options]

Options:
  --out <folder>        folder for output PNGs (required, outside the repo)
  --prefix <name>       PNG filename prefix (default: snap)
  --at <seconds,...>    comma-separated sim times in seconds (default: 300,600,1200)
  --seed <number>       map seed (default: 5)
  --ai-faction <id>     AI faction id: factionA, factionB, factionC (default: auto from seed)
  --human-faction <id>  human faction id (default: auto from seed)
  --difficulty <id>     AI difficulty: easy, normal, hard, brutal (default: normal)
  --zoom <n>            camera zoom when framing the AI base (default: 0.6)
  --climate <name>      temperate, desert or winter (default: temperate)
  --size <WxH>          window size (default: 1280x720)
  --scale <n>           device scale factor (default: 2)
  --timeout <seconds>   wait limit (default: 120)
  --root <folder>       game checkout containing dist/ (default: repo root)
  --browser <path>      browser binary path
  --help`;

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
    ".ogg": "audio/ogg"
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

async function launch(chromium, explicitBrowser) {
    const list = explicitBrowser ? [explicitBrowser] : browserPaths(chromium);
    const tried = [];
    for (const executablePath of list) {
        try { return await chromium.launch({ headless: true, executablePath, args: GL_ARGS }); }
        catch (err) { tried.push(`${executablePath}: ${err.message.split("\n")[0]}`); }
    }
    throw new Error(`No browser started:\n${tried.join("\n")}`);
}

async function waitForScene(page, name, timeout) {
    const result = await page.waitForFunction((wanted) => {
        const text = document.getElementById("loading-text")?.textContent ?? "";
        if (text.startsWith("ERROR")) return text;
        const scenes = window.game?.isInitialized && window.game.sceneManager;
        return scenes && scenes.currentName === wanted && !scenes.transitioning ? "ready" : false;
    }, name, { timeout });
    if ((await result.jsonValue()) !== "ready") throw new Error(`Failed loading ${name}: ${await result.jsonValue()}`);
}

function formatTimeLabel(seconds) {
    if (seconds % 60 === 0) return `${seconds / 60}m`;
    return `${seconds}s`;
}

async function main() {
    let parsed;
    try {
        parsed = parseArgs({
            options: {
                out: { type: "string" },
                prefix: { type: "string", default: "snap" },
                at: { type: "string", default: "300,600,1200" },
                seed: { type: "string", default: "5" },
                "ai-faction": { type: "string" },
                "human-faction": { type: "string" },
                difficulty: { type: "string", default: "normal" },
                zoom: { type: "string", default: "0.6" },
                climate: { type: "string", default: "temperate" },
                size: { type: "string", default: "1280x720" },
                scale: { type: "string", default: "2" },
                timeout: { type: "string", default: "120" },
                root: { type: "string" },
                browser: { type: "string" },
                help: { type: "boolean", default: false }
            }
        });
    } catch (err) {
        console.error(err.message);
        process.exit(2);
    }
    const o = parsed.values;
    if (o.help) {
        console.log(HELP);
        return;
    }
    if (!o.out) {
        console.error("--out is required");
        process.exit(2);
    }
    const sizeMatch = /^(\d+)x(\d+)$/.exec(o.size);
    if (!sizeMatch) {
        console.error(`Invalid --size: ${o.size}`);
        process.exit(2);
    }
    const width = Number(sizeMatch[1]);
    const height = Number(sizeMatch[2]);
    const scale = Number(o.scale);
    const timeout = Number(o.timeout) * 1000;
    const seed = Number(o.seed);
    const zoom = Number(o.zoom);
    const timestamps = o.at.split(",").map((s) => Math.max(0, Math.round(Number(s.trim())))).filter(Number.isFinite).sort((a, b) => a - b);
    const root = resolve(o.root ?? join(dirname(fileURLToPath(import.meta.url)), "../../../.."));
    const dist = join(root, "dist");
    if (!existsSync(join(dist, "index.html"))) {
        console.error(`No dist/index.html in ${root}. Run npm run build first.`);
        process.exit(2);
    }
    const factions = ["factionA", "factionB", "factionC"];
    const aiFaction = o["ai-faction"] || factions[(seed + 2) % 3];
    const humanFaction = o["human-faction"] || factions[(seed + 3) % 3];
    const outDir = resolve(o.out);
    mkdirSync(outDir, { recursive: true });

    const { chromium } = createRequire(join(root, "package.json"))("playwright");
    const server = await serve(dist);
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await launch(chromium, o.browser);
    const errors = [];
    const ignored = [];
    const snapshots = [];

    try {
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
        const page = await context.newPage();
        page.setDefaultTimeout(timeout);
        page.on("console", (m) => {
            if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) {
                errors.push(`console: ${m.text().slice(0, 300)}`);
            }
        });
        page.on("pageerror", (e) => errors.push(`page: ${e.message.slice(0, 300)}`));
        page.on("response", (r) => {
            const p = r.url().replace(base, "");
            if (r.status() >= 400) {
                if (p === "/favicon.ico") ignored.push("404 /favicon.ico");
                else errors.push(`http: ${r.status()} ${p}`);
            }
        });

        await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
        await waitForScene(page, "menu", timeout);
        await page.evaluate(() => Promise.all(document.body.getAnimations().map((a) => a.finished)));

        await page.evaluate(([mapSeed, mapBiome, human, ai, diff]) => {
            const svc = window.game.sceneManager.current.services;
            Object.assign(svc, { mapSeed, mapBiome, playerFaction: human });
            window._aiSnapConfig = { human, ai, diff };
        }, [seed, o.climate, humanFaction, aiFaction, o.difficulty]);
        await page.getByRole("button", { name: "Skirmish", exact: true }).click();

        await waitForScene(page, "setup", timeout);
        await page.evaluate(() => {
            const setupScene = window.game.sceneManager.current;
            const cfg = window._aiSnapConfig;
            const s = setupScene.services.skirmishSetup;
            if (s?.slots) {
                s.slots[0].type = "human";
                s.slots[0].faction = cfg.human;
                s.slots[1].type = cfg.diff;
                s.slots[1].faction = cfg.ai;
                for (let i = 2; i < s.slots.length; i++) s.slots[i].type = "open";
            }
            setupScene.services.playerCount = 2;
            setupScene.screen?.render?.();
        });

        await page.getByRole("button", { name: "Start match", exact: true }).click();
        await waitForScene(page, "game", timeout);
        await page.evaluate(() => {
            const g = window.game;
            if (g.gameLoop) g.gameLoop.stop();
            const scene = g.sceneManager.current;
            scene.endMatch = () => {};
            if (scene.match) scene.match.paused = false;
        });

        let currentSec = 0;
        for (const targetSec of timestamps) {
            const deltaSec = Math.max(0, targetSec - currentSec);
            console.error(`Advancing to ${targetSec}s (+${deltaSec}s)...`);
            const stats = await page.evaluate(([steps, z, target]) => {
                const scene = window.game.sceneManager.current;
                const ctrl = scene.skirmishAI?.controllers?.[0];
                const aiId = ctrl?.playerId;
                const dt = 1 / 15;
                const stepTimes = [];
                for (let i = 0; i < steps; i++) {
                    const t0 = performance.now();
                    scene.update(dt);
                    stepTimes.push(performance.now() - t0);
                }
                stepTimes.sort((a, b) => a - b);
                const meanMs = stepTimes.length ? stepTimes.reduce((a, b) => a + b, 0) / stepTimes.length : 0;
                const p95Ms = stepTimes.length ? stepTimes[Math.floor(stepTimes.length * 0.95)] : 0;

                // Collect live stats without relying on unminified component class names.
                const findBuilding = (e) => {
                    for (const c of e.components?.values?.() ?? []) {
                        if (c && typeof c.buildingType === "string") return c;
                    }
                    return null;
                };
                const findUnit = (e) => {
                    for (const c of e.components?.values?.() ?? []) {
                        if (c && typeof c.unitType === "string" && !("buildingType" in c) && !("pocketId" in c)) return c;
                    }
                    return null;
                };
                const findMine = (e) => {
                    for (const c of e.components?.values?.() ?? []) {
                        if (c && "unpacked" in c && "pocketId" in c) return c;
                    }
                    return null;
                };
                const findTransform = (e) => {
                    for (const c of e.components?.values?.() ?? []) {
                        if (c && typeof c.x === "number" && typeof c.y === "number" && !("vx" in c) && !("targetX" in c)) return c;
                    }
                    return null;
                };
                const findHealth = (e) => {
                    for (const c of e.components?.values?.() ?? []) {
                        if (c && typeof c.isDead === "boolean") return c;
                    }
                    return null;
                };

                const LINE_POSTS = new Set(["pipe", "pylon", "rail", "sea-cable", "sea-pipe"]);
                const standing = {};
                let guns = 0;
                let mines = 0;
                let yards = 0;
                let hqPos = null;
                let sumX = 0;
                let sumY = 0;
                let bCount = 0;

                for (const e of scene.world.entities) {
                    if (!e.active || e.destroyed || findHealth(e)?.isDead) continue;
                    const b = findBuilding(e);
                    const tr = findTransform(e);
                    if (b && (b.playerId ?? b.faction) === aiId && !LINE_POSTS.has(b.buildingType)) {
                        standing[b.buildingType] = (standing[b.buildingType] || 0) + 1;
                        if (b.buildingType === "turret" || b.buildingType === "aa-site") guns++;
                        if (b.buildingType === "hq") {
                            yards++;
                            if (!hqPos && tr) hqPos = { x: tr.x, y: tr.y };
                        }
                        if (tr) { sumX += tr.x; sumY += tr.y; bCount++; }
                    }
                    const u = findUnit(e);
                    if (u && (u.playerId ?? u.faction) === aiId) {
                        const m = findMine(e);
                        if (m && m.unitType !== "oil-rig") mines++;
                    }
                }

                // Frame the AI base immediately (centerOn is smooth/lazy and does not snap when the loop is stopped).
                const focus = hqPos || (bCount > 0 ? { x: sumX / bCount, y: sumY / bCount } : null);
                const cam = scene.services.camera;
                if (focus && cam) {
                    cam.zoom(z);
                    const playableW = Math.max(0, cam.screenWidth - (cam.sidebarWidthPx || 0));
                    cam.setPosition(focus.x - (playableW / 2) / cam.scale, focus.y - (cam.screenHeight / 2) / cam.scale);
                }
                const savedNightAlpha = scene.nightLook?.container?.alpha;
                const savedNightVis = scene.nightLook?.container?.visible;
                if (scene.nightLook?.container) scene.nightLook.container.visible = false;
                const savedFogVis = scene.fogOverlay?.visible ?? scene.fogRenderer?.container?.visible;
                if (scene.fogOverlay) scene.fogOverlay.visible = false;
                if (scene.fogRenderer?.container) scene.fogRenderer.container.visible = false;
                const origGetTileLight = scene.dayNight?.getTileLight;
                if (scene.dayNight && origGetTileLight) scene.dayNight.getTileLight = () => 1;

                scene.services.camera?.updateStagePosition?.();
                scene.render?.(0);
                const app = window.game.application ?? scene.services.application;
                app?.renderer?.render?.(app.stage);

                // Restore visual overlays after capture is requested below.
                window._restoreSnapOverlays = () => {
                    if (scene.nightLook?.container) {
                        if (savedNightAlpha !== undefined) scene.nightLook.container.alpha = savedNightAlpha;
                        if (savedNightVis !== undefined) scene.nightLook.container.visible = savedNightVis;
                    }
                    if (scene.fogOverlay && savedFogVis !== undefined) scene.fogOverlay.visible = savedFogVis;
                    if (scene.fogRenderer?.container && savedFogVis !== undefined) scene.fogRenderer.container.visible = savedFogVis;
                    if (scene.dayNight && origGetTileLight) scene.dayNight.getTileLight = origGetTileLight;
                };

                const bases = scene.match?.bases?.[aiId]?.length ?? 0;
                const tier = scene.base?.currentTierOf?.(aiId) ?? 1;
                const trState = scene.base?.researchOf?.(aiId);
                const stock = scene.match?.resources?.[aiId] ?? {};
                return {
                    simSec: target,
                    aiId,
                    tier,
                    research: trState ? { tier: trState.tier, pct: Math.round((trState.progressMs / trState.buildTimeMs) * 100), paused: trState.paused, missing: trState.missingResource } : null,
                    meanMs: Number(meanMs.toFixed(3)),
                    p95Ms: Number(p95Ms.toFixed(3)),
                    bases,
                    yards,
                    guns,
                    mines,
                    kindCount: Object.keys(standing).length,
                    standing,
                    stock: {
                        food: Math.round(stock.food || 0),
                        concrete: Math.round(stock.concrete || 0),
                        steel: Math.round(stock.steel || 0),
                        diesel: Math.round(stock.diesel || 0),
                        copper: Math.round(stock.copper || 0),
                        crystal: Math.round(stock.crystal || 0),
                        "dirty-energy": Math.round(stock["dirty-energy"] || 0),
                        "clean-energy": Math.round(stock["clean-energy"] || 0)
                    },
                    focus
                };
            }, [Math.round(deltaSec * 15), zoom, targetSec]);

            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
            // Re-render one explicit frame right before screenshot so camera/terrain/lighting match cleanly.
            await page.evaluate(() => {
                const scene = window.game.sceneManager.current;
                scene.services.camera?.updateStagePosition?.();
                scene.render?.(0);
                const app = window.game.application ?? scene.services.application;
                app?.renderer?.render?.(app.stage);
            });
            const file = join(outDir, `${o.prefix}-${formatTimeLabel(targetSec)}.png`);
            await page.screenshot({ path: file });
            await page.evaluate(() => window._restoreSnapOverlays?.());

            snapshots.push({ file, ...stats });
            currentSec = targetSec;
        }

        const report = { ok: errors.length === 0, seed, aiFaction, humanFaction, difficulty: o.difficulty, snapshots, errors, ignored };
        console.log(JSON.stringify(report, null, 2));
        process.exitCode = errors.length === 0 ? 0 : 1;
    } finally {
        await browser.close();
        server.close();
    }
}

main().catch((err) => {
    console.error(JSON.stringify({ ok: false, error: err.message }));
    process.exit(2);
});
