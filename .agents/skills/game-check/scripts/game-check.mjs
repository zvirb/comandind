#!/usr/bin/env node
// Opens the built game in headless Chromium, waits until each page is really ready,
// collects errors and optionally saves screenshots. JSON goes to stdout, progress to stderr.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `game-check: open the built game in a headless browser, check for errors, take screenshots.

Usage: node .agents/skills/game-check/scripts/game-check.mjs [options] [page ...]

Pages (default: menu game). Add a query string for options, quoted in the shell:
  menu, credits, settings, campaign   add ?skin=factionB to simulate the last side played; campaign supports ?tab=front|geneva&demo=progress|unlocked&difficulty=easy|normal|hard|brutal&open-difficulty=1
  tutorial              opens the training skirmish from the main menu
  setup, game           clicks through the real menus; game waits for the sprites to load
  roster                unit viewer   "roster?faction=factionC&view=facings&team=2"
                        view: overview, facings, silhouette, buildings, animals; anim: idle, move, fire, death (animals: graze, idle, walk, run, death); team: 0-7
  ui                    design gallery "ui?section=hud"
  Example with sample units: "game?debug=sprites"

Options:
  --out <folder>        save one PNG per page here (without it, nothing is written)
  --overwrite           allow replacing PNGs that already exist
  --name <file>         PNG name without .png, once per page in order (default: from the page)
  --cheat <command>     run in the game page only, repeatable: "spawn <unit> <count> <a|b|c> [dx,dy]" or "herd <species> [count]"
                        (a wrong unit name fails and lists the right ones)
  --select <type>       select the player's first unit or building of this type in the game page, e.g. --select airfield
  --follow              centre the picture on the selected unit after --advance
  --setup <file.js>     run this script in the game page after the cheats; it sees the match as "scene"
  --advance <seconds>   fast-forward the game page by this many simulation seconds after cheats run
  --town <n>            centre the game page on neutral town n (1 = first) and print every town's tile
  --town-minutes <min>  grow neutral towns in the game page by this many minutes (15s steps) and frame a coastal town
  --click <selector>    click a DOM selector in the game page after cheats/advance, repeatable
  --clean-hud           hide ?debug=1 overlays (#navigation-controls, #performance-monitor, #security-notice) so HUD corners stay visible
  --native-gl           use the browser default graphics backend for performance checks
  --check-view-sync     run two online-mode clients with a loopback command relay
  --check-views         exercise battlefield windows and measure 500-unit frame rates
  --train <a|b|c>       inspect a selected train on a curve and loaded beside a platform, at 1x and 4x
  --check-ground        time how long ground stays unpainted after a jump, a zoom and while scrolling (also with a slow CPU)
  --check-scroll        test menu entry and scrolling on all four window edges in game
  --touch               emulate a touch mobile context (hasTouch + isMobile) and use real taps
  --check-phone-still   wait 10s after Start match and fail if the camera drifts from the base
  --wildlife <id>       reveal and centre a naturally spawned animal by sprite id or kind
  --look <x,y>          centre the game page on this tile of the map, e.g. --look 128,90
  --zoom <n>            set match camera zoom (0.25 to 4), e.g. --zoom 0.5
  --faction <a|b|c>     the side you play in game (default a)
  --players <n>         number of FFA sides in setup/game, 2 to 8 (default 2)
  --map <id>            skirmish pool map id for setup and game, e.g. four-corners, red-canyon (default random)
  --water <kind>        water skirmish mode: coast, two-shores, islands or great-river
  --seed <number>       map seed for setup and game, so pictures can be compared (default 1)
  --climate <name>      temperate, desert, winter or wetland, for setup and game (default temperate)
  --wait-text <text>    also wait for this text in the page's HTML (not text drawn in the canvas)
  --allow-error <text>  ignore errors containing this text, repeatable (favicon 404 always ignored)
  --full-page           capture the whole scrolling page
  --size <WxH>          window size (default 1280x720)
  --scale <n>           device scale factor (default 2)
  --timeout <seconds>   limit for each wait (default 60)
  --build               run "npm run build" first (writes dist/ and the sprite atlases)
  --allow-stale         check dist/ even if source files are newer
  --browser <path>      browser to use instead of searching for one
  --root <folder>       game checkout (default: the one this script is in)
  --help

Exit codes: 0 pass, 1 a page failed, 2 the check could not run.`;

const PAGES = ["boot", "credits", "settings", "menu", "campaign", "setup", "tutorial", "game", "roster", "ui"];
const GL_ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png",
    ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".ogg": "audio/ogg",
    ".webm": "video/webm", ".mp4": "video/mp4" };
const SOURCES = ["src", "public", "art", "scripts/art", "scripts/atlas", "scripts/docs-site", "docs/design-system", "index.html", "package.json", "vite.config.js"];

class CannotRun extends Error {}
const say = (text) => console.error(text);
const finish = (code, report) => { console.log(JSON.stringify(report, null, 2)); process.exitCode = code; };

function options() {
    const text = { type: "string" }, flag = { type: "boolean", default: false }, many = { type: "string", multiple: true, default: [] };
    let parsed;
    try {
        parsed = parseArgs({ allowPositionals: true, options: {
            out: text, overwrite: flag, name: many, cheat: many, select: text, click: many, "clean-hud": flag, follow: flag, setup: text, faction: text, advance: { type: "string", default: "0" }, "town-minutes": text, town: text, look: text, wildlife: text, zoom: text, players: { type: "string", default: "2" }, map: text, water: text, "wait-text": text, "allow-error": many, "full-page": flag, seed: { type: "string", default: "1" },
            climate: { type: "string", default: "temperate" },
            size: { type: "string", default: "1280x720" }, scale: { type: "string", default: "2" }, timeout: { type: "string", default: "60" },
            "native-gl": flag, "check-view-sync": flag, "check-views": flag, "check-scroll": flag, "check-ground": flag, touch: flag, "check-phone-still": flag, train: text, build: flag, "allow-stale": flag, browser: text, root: text, help: flag
        } });
    } catch (error) { throw new CannotRun(`${error.message}. See --help.`); }
    const o = parsed.values;
    const size = /^(\d+)x(\d+)$/.exec(o.size);
    if (!size) throw new CannotRun(`--size must look like 1280x720, got "${o.size}"`);
    for (const key of ["scale", "timeout"]) if (!(Number(o[key]) > 0)) throw new CannotRun(`--${key} must be a number above 0, got "${o[key]}"`);
    if (o.zoom !== undefined && !(Number(o.zoom) >= 0.25 && Number(o.zoom) <= 4)) throw new CannotRun(`--zoom must be a number from 0.25 to 4, got "${o.zoom}"`);
    if (!(Number(o.advance) >= 0)) throw new CannotRun(`--advance must be 0 or above, got "${o.advance}"`);
    if (o["town-minutes"] !== undefined && !(Number(o["town-minutes"]) > 0)) throw new CannotRun(`--town-minutes must be above 0, got "${o["town-minutes"]}"`);
    if (!/^\d{1,9}$/.test(o.seed)) throw new CannotRun(`--seed must be a whole number of up to 9 digits, got "${o.seed}"`);
    if (!/^[2-8]$/.test(o.players)) throw new CannotRun(`--players must be a whole number from 2 to 8, got "${o.players}"`);
    if (o.map !== undefined && !/^[a-z0-9-]+$/.test(o.map)) throw new CannotRun(`--map must be a map pool id like four-corners, got "${o.map}"`);
    if (o.water !== undefined && !["coast", "two-shores", "islands", "great-river"].includes(o.water)) throw new CannotRun(`--water must be coast, two-shores, islands or great-river, got "${o.water}"`);
    if (!["temperate", "desert", "winter", "wetland"].includes(o.climate)) throw new CannotRun(`--climate must be temperate, desert, winter or wetland, got "${o.climate}"`);
    if (o.train !== undefined && !/^[abc]$/.test(o.train)) throw new CannotRun("--train needs a, b or c");
    const pages = (parsed.positionals.length ? parsed.positionals : ["menu", "game"]).map((raw) => {
        const [page, query = ""] = raw.split(/\?(.*)/s);
        if (!PAGES.includes(page)) throw new CannotRun(`Unknown page "${page}". Pages: ${PAGES.join(", ")}`);
        const params = new URLSearchParams(query);
        if (page === "roster" || page === "ui") params.set("debug", page);
        else if (["roster", "ui"].includes(params.get("debug"))) throw new CannotRun(`Use the page "${params.get("debug")}" instead of "${raw}"`);
        if (page === "game" && (o.cheat.length || o.train)) params.set("debug", "1");
        return { page, raw, query: params.toString() };
    });
    if (o.look !== undefined && !/^\d{1,4},\d{1,4}$/.test(o.look)) throw new CannotRun(`--look must be a tile like 128,90, got "${o.look}"`);
    if (o.look && !pages.some((p) => p.page === "game")) throw new CannotRun("--look needs the game page");
    if (o.town !== undefined && !(Number.isInteger(Number(o.town)) && Number(o.town) >= 1)) throw new CannotRun(`--town must be a whole number from 1, got "${o.town}"`);
    if (o.town !== undefined && !pages.some((p) => p.page === "game")) throw new CannotRun("--town needs the game page");
    if (o["town-minutes"] !== undefined && !pages.some((p) => p.page === "game")) throw new CannotRun("--town-minutes needs the game page");
    if (o.train && !pages.some((p) => p.page === "game")) throw new CannotRun("--train needs the game page");
    if (o.zoom !== undefined && !pages.some((p) => p.page === "game")) throw new CannotRun("--zoom needs the game page");
    if (o.cheat.length && !pages.some((p) => p.page === "game")) throw new CannotRun("--cheat needs the game page");
    if (o.faction && !/^[abc]$/.test(o.faction)) throw new CannotRun(`--faction must be a, b or c, got "${o.faction}"`);
    if (o.follow && !o.select) throw new CannotRun("--follow needs --select");
    if (o.select && !pages.some((p) => p.page === "game")) throw new CannotRun("--select needs the game page");
    if (o["check-view-sync"] && o["check-views"]) throw new CannotRun("Run --check-view-sync separately from --check-views");
    if ((o["check-view-sync"] || o["check-views"]) && !pages.some(p => p.page === "game")) {
        throw new CannotRun("Battlefield window checks need the game page");
    }
    if (o["check-phone-still"] && !pages.some((p) => p.page === "game")) throw new CannotRun("--check-phone-still needs the game page");
    if (o.click.length && !pages.some((p) => p.page === "game")) throw new CannotRun("--click needs the game page");
    if (o.name.length && !o.out) throw new CannotRun("--name needs --out");
    if (o.name.length > pages.length) throw new CannotRun("More --name values than pages");
    pages.forEach((p, i) => { p.file = `${(o.name[i] ?? p.raw).replace(/\.png$/, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "")}.png`; });
    if (new Set(pages.map((p) => p.file)).size !== pages.length) throw new CannotRun("Two pages would save to the same PNG. Give each a --name");
    return { ...o, pages, width: Number(size[1]), height: Number(size[2]), scale: Number(o.scale), ms: Number(o.timeout) * 1000,
        root: resolve(o.root ?? join(dirname(fileURLToPath(import.meta.url)), "../../../..")) };
}

function newest(path) {
    if (!existsSync(path)) return { time: 0, path };
    const stat = statSync(path);
    if (!stat.isDirectory()) return { time: stat.mtimeMs, path };
    return readdirSync(path).filter((name) => name !== "atlases" && name !== "__tests__") // atlases are built, tests are not
        .map((name) => newest(join(path, name))).reduce((a, b) => (b.time > a.time ? b : a), { time: 0, path });
}

function prepareBuild({ root, build, "allow-stale": allowStale }) {
    if (!existsSync(join(root, "node_modules/playwright"))) throw new CannotRun(`Packages are not installed. Run "npm ci" in ${root}`);
    if (build) {
        say("Building...");
        try { execFileSync("npm run build", { cwd: root, shell: true, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }); }
        catch (error) { throw new CannotRun(`"npm run build" failed:\n${`${error.stdout}\n${error.stderr}`.trim().slice(-2000)}`); }
    }
    const index = join(root, "dist/index.html");
    if (!existsSync(index)) throw new CannotRun("There is no build in dist/. Add --build");
    const source = SOURCES.map((s) => newest(join(root, s))).reduce((a, b) => (b.time > a.time ? b : a));
    const stale = source.time > statSync(index).mtimeMs;
    if (stale && !allowStale) throw new CannotRun(`dist/ is older than ${source.path.slice(root.length + 1)}, so it would show old work. Add --build`);
    return stale ? "stale" : "current";
}

function serve(folder) {
    const server = createServer((request, response) => {
        let path;
        try { path = resolve(folder, `.${decodeURIComponent(new URL(request.url, "http://x").pathname)}`); } catch { path = ""; }
        if (path === folder || path.startsWith(folder + sep)) {
            if (existsSync(path) && statSync(path).isDirectory()) path = join(path, "index.html");
            if (existsSync(path)) {
                response.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream" });
                return response.end(readFileSync(path));
            }
        }
        response.writeHead(404).end();
    });
    return new Promise((done, fail) => server.once("error", fail).listen(0, "127.0.0.1", () => done(server)));
}

/** Places a browser may be, best first: the one Playwright wants, the cloud image's, any other Playwright download, installed Chrome. */
function browserPaths(chromium, chosen) {
    if (chosen) return [chosen];
    const home = homedir();
    const caches = [process.env.PLAYWRIGHT_BROWSERS_PATH, join(home, "AppData/Local/ms-playwright"), join(home, ".cache/ms-playwright"), join(home, "Library/Caches/ms-playwright")];
    const downloads = caches.filter((c) => c && existsSync(c)).flatMap((cache) => readdirSync(cache)
        .filter((name) => /^chromium-\d+$/.test(name)).sort((a, b) => b.split("-")[1] - a.split("-")[1])
        .flatMap((name) => ["chrome-win64/chrome.exe", "chrome-win/chrome.exe", "chrome-linux64/chrome", "chrome-linux/chrome",
            "chrome-mac/Chromium.app/Contents/MacOS/Chromium"].map((exe) => join(cache, name, exe))));
    let wanted = "";
    try { wanted = chromium.executablePath(); } catch { /* this Playwright has none for this system */ }
    return [wanted, "/opt/pw-browsers/chromium", ...downloads, "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium",
        "/usr/bin/chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter((p) => p && existsSync(p));
}

async function launch(chromium, chosen, nativeGL) {
    const tried = [];
    for (const executablePath of browserPaths(chromium, chosen)) {
        try { return { browser: await chromium.launch({ headless: true, executablePath, args: nativeGL ? [] : GL_ARGS }), executablePath }; }
        catch (error) { tried.push(`${executablePath}: ${error.message.split("\n")[0]}`); }
    }
    throw new CannotRun(tried.length ? `No browser would start:\n${tried.join("\n")}` : "No Chromium or Chrome found. Pass one with --browser <path>");
}

/** Waits for a scene, and stops at once if the game shows its own startup error. */
async function waitForScene(page, name, timeout) {
    const result = await page.waitForFunction((wanted) => {
        const text = document.getElementById("loading-text")?.textContent ?? "";
        if (text.startsWith("ERROR")) return text;
        const scenes = window.game?.isInitialized && window.game.sceneManager;
        return scenes && scenes.currentName === wanted && !scenes.transitioning ? "ready" : false;
    }, name, { timeout }).catch(async () => {
        const at = await page.evaluate(() => window.game?.sceneManager?.currentName ?? "startup").catch(() => "unknown");
        throw new Error(`Timed out waiting for the ${name} scene (stuck at: ${at})`);
    });
    const value = await result.jsonValue();
    if (value !== "ready") throw new Error(`The game failed to start: ${value}`);
}

/** Calls the menu in with a click or tap beside it, as a player does, and waits until its parts stand still. */
async function menuHasArrived(page, timeout, touch = false) {
    if (await page.locator('[data-arrival="waiting"]').count()) {
        if (touch) await page.touchscreen.tap(8, 8);
        else await page.mouse.click(8, 8);
    }
    await page.waitForFunction(() => !document.querySelector("[data-arrival]")
        && document.getAnimations().every((a) => a.playState !== "running" || a.effect.getTiming().iterations === Infinity), null, { timeout });
}

/** A real mouse click or touch tap on a menu button, found by the words on it. */
async function clickButton(page, label, touch = false) {
    const loc = page.getByRole("button", { name: label, exact: true });
    await (touch ? loc.tap() : loc.click())
        .catch((error) => { throw new Error(`The "${label}" button could not be clicked: ${error.message.split("\n")[0]}`); });
}

async function runCheats(page, commands) {
    for (const command of commands) {
        const result = await page.evaluate((line) => {
            const cheats = window.game.cheatConsole;
            cheats.input.value = line;
            cheats.submit();
            const last = cheats.output.lastChild;
            return { text: last.textContent, failed: Boolean(last.style.color) };
        }, command);
        if (result.failed) throw new Error(`Cheat "${command}" failed: ${result.text}`);
    }
}

/** Move the match's camera at once to the middle of a tile and refresh visible terrain chunks. */
async function lookAt(page, tile) {
    await page.evaluate(([x, y]) => {
        const scene = window.game.sceneManager.current;
        const { camera } = scene.services;
        const size = scene.tileMap.tileSize;
        camera.centerOn((x + 0.5) * size, (y + 0.5) * size);
        camera.setPosition(camera.targetX, camera.targetY);
        scene.terrainRenderer?.updateViewport?.({
            x: camera.x,
            y: camera.y,
            width: camera.screenWidth / camera.scale,
            height: camera.screenHeight / camera.scale
        });
    }, tile.split(",").map(Number));
}

async function setZoom(page, zoom) {
    await page.evaluate((z) => {
        const scene = window.game.sceneManager.current;
        const { camera } = scene.services;
        camera.zoom(z);
        scene.terrainRenderer?.updateViewport?.({
            x: camera.x,
            y: camera.y,
            width: camera.screenWidth / camera.scale,
            height: camera.screenHeight / camera.scale
        });
    }, Number(zoom));
}

async function openPage(page, target, o) {
    let phoneStill = null;
    let groundTimes = null;
    if (target.page === "boot") {
        await page.waitForSelector("#loading-screen:not(.hidden) #loading-progress[style]");
        await page.evaluate(() => document.fonts.ready);
        return;
    }
    if (target.page === "ui") {
        await page.waitForFunction(() => document.documentElement.dataset.galleryReady === "true", null, { timeout: o.ms })
            .catch(() => { throw new Error("Timed out waiting for the design gallery to be ready"); });
        await page.waitForFunction(() => {
            for (const [id, attr] of [["gv69-ore-signs", "gv69"], ["ra04-quarry-cliffs", "ra04"], ["gv26-wetland-jungle", "gv26"]]) {
                const el = document.getElementById(id);
                if (el && el.dataset[`${attr}Ready`] !== "true" && !el.dataset[`${attr}Error`]) return false;
            }
            return true;
        }, null, { timeout: o.ms }).catch(() => { throw new Error("Timed out waiting for gallery atlas preview to finish loading"); });
    } else if (target.page === "roster") {
        await page.waitForSelector(".rv-root canvas", { timeout: o.ms })
            .catch(() => { throw new Error("Timed out waiting for the unit roster to be ready"); });
    } else {
        await waitForScene(page, "menu", o.ms);
        await menuHasArrived(page, o.ms, o.touch);
        await page.evaluate(() => Promise.all(document.body.getAnimations().map(a => a.finished)));
        if (target.page === "credits" || target.page === "settings") {
            await clickButton(page, target.page === "credits" ? "Credits and licences" : "Settings", o.touch);
        } else if (target.page === "campaign") {
            await clickButton(page, "Campaign", o.touch);
            await waitForScene(page, "campaign", o.ms);
            const cParams = new URLSearchParams(target.query);
            const tab = cParams.get("tab");
            if (tab === "front" || tab === "geneva" || tab === "un") {
                await page.locator(`[data-campaign-tab="${tab}"]`).click();
            }
            const mission = cParams.get("mission");
            if (mission && /^[1-4]$/.test(mission)) {
                await page.locator(`[data-mission="${mission}"]`).click();
            }
            if (cParams.get("open-difficulty") === "1") {
                await page.locator("#campaign-difficulty-control button").click();
            }
        } else if (target.page === "tutorial") {
            await clickButton(page, "Tutorial", o.touch);
            await waitForScene(page, "game", o.ms);
            await page.locator(".field-training").waitFor();
        } else if (target.page !== "menu") {
            // The setup screen keeps a seed that is already chosen; without one it picks at random.
            await page.evaluate(([mapSeed, mapBiome]) => { Object.assign(window.game.sceneManager.current.services, { mapSeed, mapBiome }); }, [Number(o.seed), o.climate]);
            await clickButton(page, "Skirmish", o.touch);
            await waitForScene(page, "setup", o.ms);
            if (o.map) {
                const { MAP_POOL } = await import(new URL("../../../../src/map/mapPool.js", import.meta.url));
                const entry = MAP_POOL.find((m) => m.id === o.map);
                if (!entry) throw new Error(`Unknown --map "${o.map}". Known: ${MAP_POOL.map((m) => m.id).join(", ")}`);
                const label = entry.kind === "random" ? entry.name : `${entry.name} (${entry.maxPlayers}P)`;
                await page.locator('button[aria-label^="Map:"]').click();
                await page.locator('ul[aria-label="Map"] li[role="option"]', { hasText: label }).click();
            }
            if (o.water) {
                await page.evaluate((waterKind) => {
                    const setupScene = window.game.sceneManager.current;
                    const s = setupScene.services.skirmishSetup;
                    if (s) {
                        if (waterKind === "coast") {
                            s.skirmishMode = "standard";
                            s.waterMode = "coast";
                            s.acrossWaterKind = null;
                        } else {
                            s.skirmishMode = "across-the-water";
                            s.acrossWaterKind = waterKind;
                        }
                    }
                    setupScene.screen?.render?.();
                }, o.water);
            }
            if (o.faction || o.train) {
                await page.evaluate(prefix => {
                    const { slots } = window.game.sceneManager.current.services.skirmishSetup;
                    slots[0].faction = "faction" + prefix.toUpperCase();
                    slots[0].colorIndex = { a: 0, b: 2, c: 4 }[prefix];
                    if (prefix !== "a") slots[1].faction = "factionA";
                }, o.faction ?? o.train);
            }
            if (Number(o.players) > 2) {
                await page.evaluate((count) => {
                    const setupScene = window.game.sceneManager.current;
                    const factions = ["factionA", "factionB", "factionC"];
                    const s = setupScene.services.skirmishSetup;
                    if (!s?.slots) return;
                    for (let i = 0; i < s.slots.length; i++) {
                        if (i === 0) {
                            s.slots[i].type = "human";
                            s.slots[i].team = "1";
                        } else if (i < count) {
                            s.slots[i].type = "normal";
                            s.slots[i].faction = factions[i % factions.length];
                            s.slots[i].team = String(i + 1);
                            s.slots[i].colorIndex = i;
                        } else {
                            s.slots[i].type = "open";
                        }
                    }
                    setupScene.services.playerCount = count;
                    setupScene.screen?.render?.();
                }, Number(o.players));
            }
        }
        if (target.page === "game") {
            if (o["check-view-sync"]) {
                // Start both peers on the same tick. Only the test driver advances
                // the match after both clients have received each order.
                await page.evaluate(() => {
                    const game = window.game;
                    const manager = game.sceneManager;
                    const change = manager.change.bind(manager);
                    manager.change = (name, params) => change(name, name === "game" ? { ...params, online: true } : params);
                    manager.onChange(({ to }) => {
                        if (to === "game") game.gameLoop.stop();
                    });
                });
            }
            await clickButton(page, "Start match", o.touch);
            await waitForScene(page, "game", o.ms);
            if (!o.touch) await page.mouse.move(640, 360);
            if (o["check-phone-still"]) {
                const sample = () => page.evaluate(() => {
                    const c = window.game.sceneManager.current.services.camera;
                    return {
                        x: c.x,
                        y: c.y,
                        tx: c.targetX,
                        ty: c.targetY,
                        vx: c.velocity.x,
                        vy: c.velocity.y,
                        layout: document.documentElement.dataset.layout,
                        controls: document.documentElement.dataset.controls
                    };
                });
                const before = await sample();
                await page.waitForTimeout(10000);
                const after = await sample();
                phoneStill = { before, after };
                const drifted = Math.hypot(after.x - before.x, after.y - before.y);
                if (drifted >= 0.5 || after.vx !== 0 || after.vy !== 0) {
                    throw new Error(`Camera drifted after Start match: (${before.x.toFixed(1)},${before.y.toFixed(1)}) -> (${after.x.toFixed(1)},${after.y.toFixed(1)}) vel=(${after.vx},${after.vy})`);
                }
            }
            if (o["check-scroll"]) {
                await lookAt(page, "128,128");
                const { checkScroll } = await import("./check-scroll.mjs");
                await checkScroll(page);
            }
            if (o["check-ground"]) {
                const { checkGround } = await import("./check-ground.mjs");
                groundTimes = await checkGround(page);
            }
            if (o.zoom !== undefined) await setZoom(page, o.zoom);
            if (o.look) await lookAt(page, o.look);
            await runCheats(page, o.cheat);
            if (o.setup) await page.evaluate(`(async (scene) => { ${readFileSync(o.setup, "utf8")} })(window.game.sceneManager.current)`);
            if (o.select) {
                await page.evaluate((targetType) => {
                    const scene = window.game.sceneManager.current;
                    const aliases = targetType === "rail-station"
                        ? ["rail-station", "train-station"]
                        : targetType === "train-station"
                            ? ["train-station", "rail-station"]
                            : [targetType];
                    const entities = [...scene.world.entities].filter((e) => e?.active && !e.destroyed);
                    let match = entities.find((e) => {
                        const u = [...(e.components?.values?.() || [])].find((c) => c && typeof c.unitType === "string");
                        return u && aliases.includes(u.unitType) && (u.playerId ?? u.faction) === scene.playerId;
                    });
                    if (!match) {
                        match = entities.find((e) => {
                            const b = [...(e.components?.values?.() || [])].find((c) => c && typeof c.buildingType === "string");
                            if (!b || (b.playerId ?? b.faction) !== scene.playerId) return false;
                            return aliases.some((a) => b.buildingType === a || b.buildingType.endsWith(`-${a}`));
                        });
                    }
                    if (!match) throw new Error(`No player unit or building of type "${targetType}" found to select`);
                    scene.selectionSystem.clearSelection();
                    scene.selectionSystem.selectEntity(match);
                    scene.baseControls?.refresh?.();
                    scene.seepOverlay?.render?.(scene.world.simTimeMs ?? 0);
                }, o.select);
            }
            if (Number(o.advance) > 0) {
                await page.evaluate((seconds) => {
                    const scene = window.game.sceneManager.current;
                    const steps = Math.round(seconds * 15);
                    for (let i = 0; i < steps; i++) scene.update(1 / 15);
                    scene.render?.(0);
                }, Number(o.advance));
            }
            if (o.follow) {
                const tile = await page.evaluate(() => {
                    const scene = window.game.sceneManager.current;
                    const entity = [...scene.selectionSystem.selectedEntities].find((e) => e.active);
                    const t = entity && [...entity.components.values()].find((c) => c && "x" in c && "y" in c && "rotation" in c);
                    if (!t) throw new Error("--follow needs a unit that is selected and alive");
                    const size = scene.tileMap.tileSize;
                    return `${t.x / size - 0.5},${t.y / size - 0.5}`;
                });
                await lookAt(page, tile);
            }
            if (o["town-minutes"] !== undefined) {
                const tile = await page.evaluate((minutes) => {
                    const scene = window.game.sceneManager.current;
                    const towns = Array.isArray(scene.match?.neutralTowns) ? scene.match.neutralTowns : [];
                    for (const t of towns) {
                        if (!t) continue;
                        t.food = 100;
                        t.lit = true;
                        t.economy = { ...(t.economy || {}), stock: { concrete: 50000, coin: 50000 } };
                    }
                    const totalSec = Math.round(Number(minutes) * 60);
                    const stepSec = 15;
                    for (let elapsed = 0; elapsed < totalSec; elapsed += stepSec) {
                        if (scene.world) {
                            scene.world.simTimeMs = (scene.world.simTimeMs || 0) + stepSec * 1000;
                            scene.world.tick = (scene.world.tick || 0) + Math.round(stepSec * 15);
                        }
                        scene.afterWorldStep(stepSec);
                    }
                    scene.match.revealMap = true;
                    if (scene.dayNight) {
                        scene.dayNight.hour = 12;
                        scene.dayNight.refreshNow?.();
                    }
                    scene.update?.(1 / 15);
                    scene.update?.(1 / 15);

                    const tm = scene.tileMap;
                    let best = null;
                    if (tm) {
                        for (const t of towns) {
                            const sq = t.squarePos || { x: t.x, y: t.y };
                            let nearestWater = null;
                            let bestD = Infinity;
                            for (let r = 1; r <= 28 && !nearestWater; r++) {
                                for (let dy = -r; dy <= r; dy++) {
                                    for (let dx = -r; dx <= r; dx++) {
                                        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                                        const wx = Math.round(sq.x) + dx;
                                        const wy = Math.round(sq.y) + dy;
                                        if (tm.inBounds(wx, wy) && tm.getTerrain(wx, wy) === 0) {
                                            const d = Math.hypot(dx, dy);
                                            if (d < bestD) { bestD = d; nearestWater = { x: wx, y: wy }; }
                                        }
                                    }
                                }
                            }
                            const built = t.builderState?.builtCount || 0;
                            const score = (nearestWater ? 1000 - bestD * 20 : 0) + built * 5;
                            if (!best || score > best.score) best = { town: t, sq, nearestWater, score };
                        }
                    }
                    if (!best) return null;
                    const bldgs = Array.isArray(best.town.layout?.buildings) ? best.town.layout.buildings : [];
                    const cx = bldgs.length > 0
                        ? bldgs.reduce((sum, b) => sum + (Number(b.x) || 0) + (Number(b.w) || 2) * 0.5, 0) / bldgs.length
                        : best.sq.x;
                    const cy = bldgs.length > 0
                        ? bldgs.reduce((sum, b) => sum + (Number(b.y) || 0) + (Number(b.h) || 2) * 0.5, 0) / bldgs.length
                        : best.sq.y;
                    const fx = best.nearestWater ? Math.round(cx * 0.82 + best.nearestWater.x * 0.18) : Math.round(cx);
                    const fy = best.nearestWater ? Math.round(cy * 0.82 + best.nearestWater.y * 0.18) : Math.round(cy);
                    return `${fx},${fy}`;
                }, Number(o["town-minutes"]));
                if (tile && !o.look) await lookAt(page, tile);
                await page.evaluate(() => {
                    const scene = window.game.sceneManager.current;
                    scene.update?.(1 / 60);
                    scene.render?.(1);
                });
            }
            if (o.town !== undefined) {
                const found = await page.evaluate((n) => {
                    const scene = window.game.sceneManager.current;
                    const towns = Array.isArray(scene.match?.neutralTowns) ? scene.match.neutralTowns : [];
                    scene.match.revealMap = true;
                    return { all: towns.map((t) => `${t.id} ${t.x},${t.y}`), pick: towns[n - 1] ? `${towns[n - 1].x},${towns[n - 1].y}` : null };
                }, Number(o.town));
                console.error(`towns: ${found.all.join("; ") || "none"}`);
                if (!found.pick) throw new Error(`No town ${o.town}: the match has ${found.all.length}`);
                if (!o.look) await lookAt(page, found.pick);
                await page.evaluate(() => {
                    const scene = window.game.sceneManager.current;
                    scene.update?.(1 / 60);
                    scene.render?.(1);
                });
            }
            if (o.wildlife) {
                const tile = await page.evaluate((id) => {
                    const scene = window.game.sceneManager.current;
                    const animals = scene.match.wildlife?.animals ?? [];
                    const subject = animals.find((a) => a.sprite === id || a.kind === id);
                    if (!subject) throw new Error("No " + id + " among " + [...new Set(animals.map((a) => a.sprite))].join(", "));
                    scene.match.revealMap = true;
                    scene.render(1);
                    const look = scene.world.systems.find((s) => s.sprites?.get?.(subject));
                    if (!look?.sprites.get(subject)?.visible) throw new Error("Missing wildlife sprite " + subject.sprite);
                    return Math.floor(subject.x) + "," + Math.floor(subject.y);
                }, o.wildlife);
                await lookAt(page, tile);
            }
            if (o["clean-hud"]) {
                await page.addStyleTag({ content: "#navigation-controls, #performance-monitor, #security-notice { display: none !important; }" });
            }
            for (const selector of o.click) {
                const loc = page.locator(selector).first();
                await (o.touch ? loc.tap() : loc.click())
                    .catch((error) => { throw new Error(`Could not click "${selector}": ${error.message.split("\n")[0]}`); });
            }
        }
    }
    if (o["wait-text"]) {
        await page.waitForFunction((text) => document.body.innerText.includes(text), o["wait-text"], { timeout: o.ms })
            .catch(() => { throw new Error(`Timed out waiting for the text "${o["wait-text"]}"`); });
    }
    await page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))));
    await page.waitForTimeout(500);
    return { phoneStill, groundTimes };
}

/** Share of the picture taken by its commonest colour, from 0 to 1. */
async function mainColourShare(browser, png) {
    const page = await browser.newPage();
    try {
        return await page.evaluate(async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
            const context = canvas.getContext("2d");
            context.drawImage(image, 0, 0);
            const pixels = new Uint32Array(context.getImageData(0, 0, image.width, image.height).data.buffer);
            const counts = new Map();
            for (const pixel of pixels) counts.set(pixel, (counts.get(pixel) ?? 0) + 1);
            let largest = 0;
            for (const count of counts.values()) largest = Math.max(largest, count);
            return largest / pixels.length;
        }, png.toString("base64"));
    } finally { await page.close(); }
}

async function check(browser, target, base, o) {
    say(`Checking ${target.raw}...`);
    const url = `${base}/${target.query ? `?${target.query}` : ""}`;
    const errors = [], ignored = [], reasons = [], warnings = [];
    const note = (text) => (o["allow-error"].some((t) => text.includes(t)) ? ignored : errors).push(text.split("\n")[0].slice(0, 300));
    const context = await browser.newContext({
        viewport: { width: o.width, height: o.height },
        deviceScaleFactor: o.scale,
        ...(o.touch ? { hasTouch: true, isMobile: true } : {})
    });
    const result = { page: target.raw, ok: false, reasons, warnings, errors, ignored, screenshot: null };
    try {
        const page = await context.newPage();
        page.setDefaultTimeout(o.ms);
        // Failed loads are reported from the response, which names the file; the console line does not.
        page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) note(`console: ${m.text()}`); });
        page.on("pageerror", (e) => note(`page: ${e.message}`));
        page.on("requestfailed", (r) => note(`request: ${r.url().replace(base, "")} ${r.failure()?.errorText}`));
        page.on("response", (r) => {
            const path = r.url().replace(base, "");
            if (r.status() >= 400) path === "/favicon.ico" ? ignored.push("404 /favicon.ico") : note(`http: ${r.status()} ${path}`);
        });
        const urlParams = new URL(url).searchParams;
        const skin = urlParams.get("skin");
        if (o["check-ground"]) await page.addInitScript((await import("./check-ground.mjs")).SKIP_DRAWING);
        if (skin) await page.addInitScript(side => localStorage.setItem("lastFaction", side), skin);
        if (target.page === "campaign") {
            const demo = urlParams.get("demo");
            const diffParam = ["easy", "normal", "hard", "brutal"].includes(urlParams.get("difficulty"))
                ? urlParams.get("difficulty")
                : null;
            if (demo === "progress" || demo === "unlocked") {
                const payload = demo === "progress"
                    ? {
                        version: 1,
                        selectedCampaignId: "front",
                        campaigns: {
                            un: { unlocked: true, unlockedMission: 4, currentMission: 4, difficulty: "normal", completedMissions: [1, 2, 3, 4], wonDifficultyByMission: { 1: "normal", 2: "normal", 3: "hard", 4: "hard" }, completed: true, hasActiveSave: false, activeMission: null, savedStarts: { 1: { mapSize: 128, hasSavedMatch: true }, 2: { mapSize: 256, hasSavedMatch: true }, 3: { mapSize: 512, hasSavedMatch: true }, 4: { mapSize: 1024, hasSavedMatch: true } } },
                            front: { unlocked: true, unlockedMission: 2, currentMission: 2, difficulty: diffParam || "hard", completedMissions: [1], wonDifficultyByMission: { 1: "normal" }, completed: false, hasActiveSave: true, activeMission: 2, activePlayTimeMs: 425000, savedStarts: { 1: { mapSize: 128, hasSavedMatch: true }, 2: { mapSize: 256, hasSavedMatch: true } } },
                            geneva: { unlocked: false, unlockedMission: 0, currentMission: 1, difficulty: "normal", completedMissions: [], wonDifficultyByMission: {}, completed: false, hasActiveSave: false, activeMission: null, savedStarts: {} }
                        }
                    }
                    : {
                        version: 1,
                        selectedCampaignId: "geneva",
                        campaigns: {
                            un: { unlocked: true, unlockedMission: 4, currentMission: 4, difficulty: "normal", completedMissions: [1, 2, 3, 4], wonDifficultyByMission: { 1: "normal", 2: "normal", 3: "normal", 4: "normal" }, completed: true, hasActiveSave: false, activeMission: null, savedStarts: {} },
                            front: { unlocked: true, unlockedMission: 4, currentMission: 4, difficulty: "hard", completedMissions: [1, 2, 3, 4], wonDifficultyByMission: { 1: "normal", 2: "hard", 3: "hard", 4: "hard" }, completed: true, hasActiveSave: false, activeMission: null, savedStarts: {} },
                            geneva: { unlocked: true, unlockedMission: 3, currentMission: 3, difficulty: diffParam || "hard", completedMissions: [1, 2], wonDifficultyByMission: { 1: "normal", 2: "hard" }, completed: false, hasActiveSave: false, activeMission: null, savedStarts: { 1: { mapSize: 128, hasSavedMatch: true }, 2: { mapSize: 256, hasSavedMatch: true }, 3: { mapSize: 512, hasCarryOver: true } } }
                        }
                    };
                await page.addInitScript((data) => localStorage.setItem("cit.campaign.progress.v1", JSON.stringify(data)), payload);
            }
        }
        // Hold the first data request so even a fast boot can be inspected.
        if (target.page === "boot") await page.route("**/*.json*", () => {});
        await page.goto(url, { waitUntil: "load" });
        try {
            const openInfo = await openPage(page, target, o);
            if (openInfo?.phoneStill) result.phoneStill = openInfo.phoneStill;
            if (openInfo?.groundTimes) result.groundTimes = openInfo.groundTimes;
        } catch (error) { reasons.push(error.message.split("\n")[0]); }
        if (!reasons.length && o["check-view-sync"] && target.page === "game") {
            const { checkViewSync } = await import("./check-view-sync.mjs");
            result.sync = await checkViewSync(page, peer => openPage(peer, target, o), note);
        }
        if (!reasons.length && o["check-views"] && target.page === "game") {
            const { checkViews } = await import("./check-views.mjs");
            result.views = await checkViews(page, o.out, note);
        }
        if (!reasons.length && o.train && target.page === "game") {
            const { checkTrain } = await import("./check-train.mjs");
            result.train = await checkTrain(page, o.train, o.out && join(resolve(o.out), target.file), runCheats, lookAt);
        }
        const png = await page.screenshot({ fullPage: o["full-page"] });
        const share = await mainColourShare(browser, png);
        if (share === 1) reasons.push("The picture is one flat colour");
        else if (share > 0.99) warnings.push(`${(share * 100).toFixed(1)}% of the picture is one colour. Look at it: the scene may be empty`);
        if (o.out) {
            result.screenshot = join(resolve(o.out), target.file);
            writeFileSync(result.screenshot, png);
        }
    } catch (error) { reasons.push(error.message.split("\n")[0]); } finally { await context.close(); }
    if (errors.length) reasons.push(`${errors.length} error(s) in the browser`);
    if (errors.length > 10) errors.splice(10, errors.length, `...and ${errors.length - 10} more`);
    result.ok = reasons.length === 0;
    return result;
}

async function main() {
    if (process.argv.includes("--help")) return console.log(HELP);
    const o = options();
    if (o.out && !o.overwrite) {
        const taken = o.pages.map((p) => p.file).filter((f) => existsSync(join(o.out, f)));
        if (taken.length) throw new CannotRun(`Already in ${o.out}: ${taken.join(", ")}. Add --overwrite to replace`);
    }
    const build = prepareBuild(o);
    const { chromium } = createRequire(join(o.root, "package.json"))("playwright");
    const { browser, executablePath } = await launch(chromium, o.browser, o["native-gl"]);
    const server = await serve(join(o.root, "dist"));
    try {
        if (o.out) mkdirSync(o.out, { recursive: true });
        const pages = [];
        for (const target of o.pages) pages.push(await check(browser, target, `http://127.0.0.1:${server.address().port}`, o));
        const ok = pages.every((p) => p.ok);
        finish(ok ? 0 : 1, { result: ok ? "pass" : "fail", build, browser: `${basename(executablePath)} ${browser.version()}`, pages });
    } finally {
        await browser.close();
        server.closeAllConnections();
        server.close();
    }
}

main().catch((error) => finish(2, { result: "error", reason: error instanceof CannotRun ? error.message : error.stack }));
