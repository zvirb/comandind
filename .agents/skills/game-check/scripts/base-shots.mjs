#!/usr/bin/env node
// Steps a live skirmish match in headless Chromium and saves clear daylight
// screenshots of the computer player's base at chosen minutes (e.g. 5,10,20).
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `base-shots: capture AI base progression screenshots at chosen match minutes.

Usage: node .agents/skills/game-check/scripts/base-shots.mjs --out <folder> [options]

Options:
  --out <folder>        output folder for base-<m>m.png files (required)
  --seed <number>       map seed (default 5)
  --minutes <csv>       comma-separated match minutes to capture (default 5,10,20)
  --zoom <number>       camera zoom scale (default 0.7)
  --size <WxH>          viewport size (default 1280x720)
  --scale <number>      device scale factor (default 2)
  --root <folder>       game checkout (default: repo root)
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
            seed: { type: "string", default: "5" },
            minutes: { type: "string", default: "5,10,20" },
            zoom: { type: "string", default: "0.7" },
            size: { type: "string", default: "1280x720" },
            scale: { type: "string", default: "2" },
            root: { type: "string" },
            help: { type: "boolean", default: false }
        }
    });
    const o = parsed.values;
    if (!o.out) throw new Error("--out <folder> is required");
    const minutes = o.minutes.split(",").map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    if (minutes.length === 0) throw new Error("--minutes must list positive numbers, e.g. 5,10,20");
    const zoomScale = Number(o.zoom);
    if (!(zoomScale > 0)) throw new Error("--zoom must be > 0");
    const scaleFactor = Number(o.scale);
    if (!(scaleFactor > 0)) throw new Error("--scale must be > 0");
    const [, widthStr, heightStr] = /^(\d+)x(\d+)$/.exec(o.size) || [];
    const width = Number(widthStr || 1280);
    const height = Number(heightStr || 720);

    const root = resolve(o.root ?? join(dirname(fileURLToPath(import.meta.url)), "../../../.."));
    const dist = join(root, "dist");
    if (!existsSync(join(dist, "index.html"))) throw new Error("dist/ is missing; run npm run build first");

    const outDir = resolve(o.out);
    mkdirSync(outDir, { recursive: true });

    const { chromium } = createRequire(join(root, "package.json"))("playwright");
    const browser = await launch(chromium);
    const server = await serve(dist);
    const errors = [];
    const shots = [];

    try {
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scaleFactor });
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

        const url = `http://127.0.0.1:${server.address().port}/?debug=1`;
        await page.goto(url, { waitUntil: "load" });
        await waitForScene(page, "menu");
        await page.evaluate((mapSeed) => {
            Object.assign(window.game.sceneManager.current.services, { mapSeed, mapBiome: "temperate" });
        }, Number(o.seed));
        await page.getByRole("button", { name: "Skirmish", exact: true }).click();
        await waitForScene(page, "setup");
        await page.getByRole("button", { name: "Start match", exact: true }).click();
        await waitForScene(page, "game");

        // Keep simulation running across full duration without auto-ending on idle human defeat.
        await page.evaluate(() => {
            const scene = window.game.sceneManager.current;
            scene.endMatch = () => {
                scene.checkMatchOutcome = () => null;
            };
            if (scene.match) {
                scene.match.paused = true;
                scene.match.stepCarry = 0;
            }
        });

        let curTick = 0;
        const CHUNK_TICKS = 450;
        for (const minute of minutes) {
            const targetTick = Math.round(minute * 60 * 15);
            while (curTick < targetTick) {
                const count = Math.min(CHUNK_TICKS, targetTick - curTick);
                curTick = await page.evaluate((steps) => {
                    const scene = window.game.sceneManager.current;
                    const match = scene.match;
                    const savedSpeed = match ? match.speed : 0;
                    if (match) match.speed = 1;
                    for (let i = 0; i < steps && scene.world && !scene.ending; i++) {
                        if (scene.skirmishAI) scene.skirmishAI.update(1 / 15, { tick: scene.world.tick });
                        if (scene.commandSystem) {
                            scene.commandSystem.processTick(scene.world.tick + 1, {
                                world: scene.world,
                                match: scene.match,
                                buildingDefs: scene.services.gameData?.buildings,
                                unitDefs: scene.services.gameData?.units,
                                pathfindingSystem: scene.pathfindingSystem,
                                supplySystem: scene.supply,
                                sellBuilding: scene.progress && ((entity) => scene.progress.sell(entity)),
                                onVisualChange: (entity) => scene.entityFactory?.refreshEntityOwnerVisual(entity),
                                onEvent: (event) => scene.base?.handleCommand(event)
                            });
                        }
                        scene.world.update(1 / 15);
                    }
                    if (match) match.speed = savedSpeed;
                    return scene.world?.tick ?? 0;
                }, count);
            }
            curTick = await page.evaluate(() => {
                const scene = window.game.sceneManager.current;
                if (scene.match) {
                    scene.match.paused = false;
                    scene.match.speed = 1;
                    scene.match.stepCarry = 0;
                }
                scene.update(1 / 15);
                if (scene.match) {
                    scene.match.paused = true;
                    scene.match.stepCarry = 0;
                }
                return scene.world?.tick ?? 0;
            });

            const info = await page.evaluate((z) => {
                const scene = window.game.sceneManager.current;
                const aiCtrl = scene.skirmishAI?.controllers?.[0];
                const aiId = aiCtrl?.playerId ?? null;
                const tileSize = scene.tileMap?.tileSize || 48;
                const savedReveal = Boolean(scene.match?.revealMap);
                const savedTime = scene.match?.timeOfDay || "cycle";
                if (scene.match) {
                    scene.match.revealMap = true;
                    scene.match.timeOfDay = "day";
                }
                scene.dayNight?.refreshNow?.();
                scene.contacts?.look?.();

                const yards = aiId ? (scene.base?.yardsOf(aiId) || []) : [];
                const getPos = (e) => {
                    for (const comp of e.components?.values?.() || []) {
                        if (typeof comp?.x === "number" && typeof comp?.y === "number" && !("buildingType" in comp) && !("unitType" in comp)) {
                            return comp;
                        }
                    }
                    return null;
                };
                const getComp = (e, field) => {
                    for (const comp of e.components?.values?.() || []) {
                        if (comp && field in comp) return comp;
                    }
                    return null;
                };

                const buildings = [];
                const units = [];
                for (const ent of scene.world?.entities || []) {
                    if (!ent?.active || ent.destroyed) continue;
                    const pos = getPos(ent);
                    if (!pos) continue;
                    const b = getComp(ent, "buildingType");
                    if (b && (b.playerId ?? b.faction) === aiId) {
                        buildings.push({ type: b.buildingType, x: pos.x, y: pos.y });
                        continue;
                    }
                    const u = getComp(ent, "unitType");
                    if (u && (u.playerId ?? u.faction) === aiId) {
                        units.push({ type: u.unitType, x: pos.x, y: pos.y });
                    }
                }
                const anchor = (yards[0] && getPos(yards[0])) || buildings[0] || units[0] || { x: (scene.tileMap.width * tileSize) / 2, y: (scene.tileMap.height * tileSize) / 2 };
                const homeBuildings = buildings.filter((b) => Math.hypot(b.x - anchor.x, b.y - anchor.y) <= 22 * tileSize);
                const focus = homeBuildings.length > 0 ? homeBuildings : buildings;
                let cx = anchor.x;
                let cy = anchor.y;
                if (focus.length > 0) {
                    const xs = focus.map((b) => b.x);
                    const ys = focus.map((b) => b.y);
                    cx = (Math.min(...xs) + Math.max(...xs)) / 2;
                    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
                }
                const { camera } = scene.services;
                camera.zoom(z);
                camera.centerOn(cx, cy);
                camera.setPosition(camera.targetX, camera.targetY);
                const counts = {};
                for (const b of buildings) counts[b.type] = (counts[b.type] || 0) + 1;
                return {
                    aiId,
                    savedReveal,
                    savedTime,
                    simSeconds: Math.round((scene.world?.simTimeMs || 0) / 1000),
                    tick: scene.world?.tick ?? 0,
                    centerTile: [Math.round(cx / tileSize), Math.round(cy / tileSize)],
                    buildingCount: buildings.length,
                    buildingKinds: Object.keys(counts).sort(),
                    counts,
                    hqs: yards.length,
                    mines: units.filter((u) => u.type === "mobile-mine").length
                };
            }, zoomScale);

            await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
            await page.waitForTimeout(250);
            const file = join(outDir, `base-${minute}m.png`);
            await page.screenshot({ path: file });
            shots.push({ minute, file, ...info });

            await page.evaluate(({ savedReveal, savedTime }) => {
                const scene = window.game.sceneManager.current;
                if (scene.match) {
                    scene.match.revealMap = savedReveal;
                    scene.match.timeOfDay = savedTime;
                }
                scene.dayNight?.refreshNow?.();
                scene.contacts?.look?.();
            }, { savedReveal: info.savedReveal, savedTime: info.savedTime });
        }
    } finally {
        await browser.close();
        server.closeAllConnections();
        server.close();
    }

    const result = { status: errors.length ? "fail" : "pass", seed: Number(o.seed), shots, errors };
    console.log(JSON.stringify(result, null, 2));
    if (errors.length) process.exitCode = 1;
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 2;
});
