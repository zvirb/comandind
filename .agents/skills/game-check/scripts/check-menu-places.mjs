#!/usr/bin/env node
// Goes through the menus in a real browser and reports each one that loses the
// player's place: scroll position, tab, selection, focus or view of the map.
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

const SIZE = { width: 1024, height: 600 }; // small enough for most menus to scroll

/** Put the mouse wheel's result in place: as far down as `top`, and let the page see it. */
async function scrollTo(page, selector, top) {
    return page.evaluate(async ([sel, y]) => {
        const box = document.querySelector(sel);
        box.scrollTop = y;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return box.scrollTop;
    }, [selector, top]);
}

const scrollOf = (page, selector) => page.evaluate((sel) => document.querySelector(sel)?.scrollTop ?? null, selector);
const focusOf = (page) => page.evaluate(() => {
    const at = document.activeElement;
    return at?.closest("[data-action]")?.dataset.action ?? (at?.id || at?.getAttribute("aria-label") || at?.textContent?.trim().slice(0, 40) || "nothing");
});
const press = (page, label, within = "body") => page.locator(within).getByRole("button", { name: label, exact: true }).first().click();
const settle = (page) => page.evaluate(() => new Promise((done) => setTimeout(done, 400)));

async function main() {
    const { values } = parseArgs({
        options: { out: { type: "string" }, dist: { type: "string" }, only: { type: "string" }, root: { type: "string" }, help: { type: "boolean", default: false } }
    });
    if (values.help) {
        console.log("Usage: node .agents/skills/game-check/scripts/check-menu-places.mjs [--out <folder>] [--dist <built game>] [--only menus|match|load]\nGoes through the menus of a built game and reports each that loses the player's place.");
        return;
    }
    if (values.only && !["menus", "match", "load"].includes(values.only)) throw new Error("--only takes menus, match or load");
    const runs = (name) => !values.only || values.only === name;
    const root = resolve(values.root ?? join(dirname(fileURLToPath(import.meta.url)), "../../../.."));
    const { chromium } = createRequire(join(root, "package.json"))("playwright");
    const server = await serve(resolve(values.dist ?? join(root, "dist")));
    const browser = await launch(chromium);
    const page = await browser.newPage({ viewport: SIZE });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const results = [];
    const near = (a, b) => Math.abs(a - b) <= 2;
    const check = (name, before, after) => {
        const isSame = typeof before === "number" ? typeof after === "number" && near(before, after) : before === after;
        const ok = isSame && before !== 0;
        results.push({ name, before, after, ok });
        console.error(`${ok ? "ok  " : "LOST"} ${name}: ${before} -> ${after}`);
    };
    const shot = async (name) => {
        if (!values.out) return;
        mkdirSync(resolve(values.out), { recursive: true });
        // The menu may still be coming in
        await page.waitForFunction(() => !document.querySelector("[data-arrival]")
            && document.getAnimations().every((one) => one.playState !== "running" || one.effect.getComputedTiming().endTime === Infinity));
        await page.screenshot({ path: join(resolve(values.out), `${name}.png`) });
    };
    const part = async (name, run) => {
        try { await run(); } catch (error) {
            results.push({ name, ok: false, error: error.message.split("\n")[0] });
            console.error(`FAIL ${name}: ${error.message}`);
        }
    };

    try {
        await page.goto(`http://127.0.0.1:${server.address().port}/?debug=1`);
        await waitForScene(page, "menu");
        await page.addStyleTag({ content: "#navigation-controls, #performance-monitor, #security-notice { display: none !important; }" });

        if (runs("menus")) await part("settings", async () => {
            await press(page, "Settings");
            await page.getByRole("tab", { name: "Hotkeys" }).click();
            const at = await scrollTo(page, ".settings-body", 300);
            const row = page.locator(".settings-hotkey-row").nth(10);
            await row.getByRole("button").click();
            check("Settings: click a key to change it", at, await scrollOf(page, ".settings-body"));
            check("Settings: the key you clicked keeps the focus", await row.getAttribute("data-action"), await focusOf(page));
            await page.keyboard.press("Escape");
            const now = await scrollTo(page, ".settings-body", 300);
            await page.getByRole("tab", { name: "Sound" }).click();
            await page.getByRole("tab", { name: "Hotkeys" }).click();
            check("Settings: look at another tab and back", now, await scrollOf(page, ".settings-body"));
            await press(page, "Done", "#settings-screen");
            check("Main menu: the button you came from", "Settings", await focusOf(page));
            await press(page, "Settings");
            check("Settings: open again on the same tab", "Hotkeys", await page.locator("#settings-screen [role=tab][aria-selected=true]").textContent());
            check("Settings: open again at the same place", now, await scrollOf(page, ".settings-body"));
            await shot("settings-again");
            await press(page, "Done", "#settings-screen");
        });

        if (runs("menus")) await part("campaign", async () => {
            await press(page, "Campaign");
            await waitForScene(page, "campaign");
            const scroller = await page.evaluate(() => {
                const box = [...document.querySelectorAll("#campaign-screen *")].find((node) => node.scrollHeight > node.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(node).overflowY));
                return box ? `.${box.classList[0]}` : null;
            });
            console.error(`campaign scrolls in ${scroller}`);
            await page.locator("[data-campaign-tab=geneva]").click();
            const at = await scrollTo(page, scroller, 120);
            await page.evaluate(() => document.querySelector("[data-mission=\"3\"]").click());
            check("Campaign: pick a mission", at, await scrollOf(page, scroller));
            const there = await scrollTo(page, scroller, 120);
            await page.locator("#campaign-back-btn").click();
            await waitForScene(page, "menu");
            check("Main menu: back from the campaign", "Campaign", await focusOf(page));
            await press(page, "Campaign");
            await waitForScene(page, "campaign");
            check("Campaign: open again on the same campaign", "geneva", await page.locator("[data-campaign-tab][aria-selected=true]").getAttribute("data-campaign-tab"));
            check("Campaign: open again on the same mission", "3", await page.locator("[data-mission][aria-pressed=true]").getAttribute("data-mission"));
            check("Campaign: open again at the same place", there, await scrollOf(page, scroller));
            await shot("campaign-again");
            await page.locator("#campaign-back-btn").click();
            await waitForScene(page, "menu");
        });

        if (runs("menus")) await part("editor", async () => {
            await press(page, "Map editor");
            await waitForScene(page, "editor");
            await page.locator(".maped-tool-btn").nth(4).click();
            const tool = await page.locator(".maped-tool-btn.active").textContent();
            await page.keyboard.press("Escape");
            await waitForScene(page, "menu");
            await press(page, "Map editor");
            await waitForScene(page, "editor");
            check("Map editor: open again with the same tool", tool, await page.locator(".maped-tool-btn.active").textContent());
            await page.keyboard.press("Escape");
            await waitForScene(page, "menu");
        });

        if (runs("menus")) await part("skirmish setup", async () => {
            await page.evaluate(() => { Object.assign(window.game.sceneManager.current.services, { mapSeed: 1, mapBiome: "temperate" }); });
            await press(page, "Skirmish");
            await waitForScene(page, "setup");
            const at = await scrollTo(page, ".skirmish-rules", 160);
            await page.evaluate(() => document.querySelector(".skirmish-rules button[aria-label^='Map size']").click());
            await page.evaluate(() => document.querySelector("ul[aria-label='Map size'] li:nth-child(2)").click());
            check("Skirmish setup: pick a map size", at, await scrollOf(page, ".skirmish-rules"));
            await page.locator("tr[data-slot='2'] button[aria-label^='Slot 3 player']").click();
            await page.locator("ul[aria-label='Slot 3 player'] li").nth(2).click();
            const colour = page.locator("tr[data-slot='1'] .skirmish-color-btn");
            await colour.focus();
            await page.keyboard.press("Enter");
            check("Skirmish setup: change a colour with the keyboard", "1", await page.evaluate(() => document.activeElement.closest("tr")?.dataset.slot ?? "nothing"));
            await page.locator("tr[data-slot='2'] td").first().click({ position: { x: 2, y: 2 } });
            const there = await scrollTo(page, ".skirmish-rules", 160);
            await press(page, "Back", "#skirmish-setup-screen");
            await waitForScene(page, "menu");
            await press(page, "Skirmish");
            await waitForScene(page, "setup");
            check("Skirmish setup: open again at the same place", there, await scrollOf(page, ".skirmish-rules"));
            check("Skirmish setup: open again on the same player", "2", await page.locator("tr.is-selected-slot").getAttribute("data-slot"));
        });

        if (runs("match") || runs("load")) await part("match", async () => {
            if (!runs("menus")) {
                await press(page, "Skirmish");
                await waitForScene(page, "setup");
            }
            await press(page, "Start match");
            await waitForScene(page, "game", 120000);
            await settle(page);
            // A headquarters, so that there is plenty to build
            await page.evaluate(() => {
                const scene = window.game.sceneManager.current;
                scene.selectionSystem.clearSelection();
                const cheats = window.game.cheatConsole;
                cheats.input.value = "build hq a 100 -3,-2 force";
                cheats.submit();
                for (let i = 0; i < 15 * 5; i++) scene.update(1 / 15);
            });
            await settle(page);
            if (runs("match")) await part("build card", async () => {
                await page.evaluate(() => window.game.sceneManager.current.baseControls.openKind("base"));
                await settle(page);
                const body = ".base-card__body";
                const at = await scrollTo(page, body, 120);
                await page.evaluate(() => {
                    const scene = window.game.sceneManager.current;
                    for (let i = 0; i < 15 * 10; i++) scene.update(1 / 15);
                });
                await settle(page);
                check("Build card: while the stock changes", at, await scrollOf(page, body));
                await shot("build-card");
                const tile = page.locator("#build-list [data-building]:not([disabled])").nth(1);
                const type = await tile.getAttribute("data-building");
                await tile.focus();
                await page.evaluate(() => { const b = window.game.sceneManager.current.baseControls; b.listKey = ""; b.refresh(); });
                check("Build card: a tile keeps the focus while the stock changes", type, await page.evaluate(() => document.activeElement.dataset.building ?? "nothing"));
                const here = await scrollTo(page, body, 120);
                await page.evaluate(() => window.game.sceneManager.current.baseControls.closeCard());
                await settle(page);
                await page.evaluate(() => window.game.sceneManager.current.baseControls.openKind("base"));
                await settle(page);
                check("Build card: close it and open it again", here, await scrollOf(page, body));
                const again = await scrollTo(page, body, 120);
                await page.locator("#card-pages [role=tab]").nth(1).click();
                await settle(page);
                await page.locator("#card-pages [role=tab]").nth(0).click();
                await settle(page);
                check("Build card: look at another tab and back", again, await scrollOf(page, body));
            });
            const view = () => page.evaluate(() => { const { camera } = window.game.sceneManager.current.services; return [camera.x, camera.y, camera.scale].map((n) => Math.round(n * 10) / 10).join(" "); });
            if (runs("match")) await part("pause menu and big map", async () => {
                await page.evaluate(() => { const { camera } = window.game.sceneManager.current.services; camera.zoom(0.6); camera.centerOn(2400, 2200); camera.setPosition(camera.targetX, camera.targetY); });
                await page.mouse.move(500, 300);
                await settle(page);
                const looked = await view();
                await page.evaluate(() => window.game.sceneManager.current.openInGameMenu());
                await page.mouse.move(SIZE.width - 1, 300);
                await settle(page);
                await page.mouse.move(500, 300);
                check("Pause menu: the map stays still behind it", looked, await view());
                await page.locator("#ingame-menu-settings").click();
                await press(page, "Done", "#settings-screen");
                check("Pause menu: back from the settings", "ingame-menu-settings", await focusOf(page));
                await page.evaluate(() => window.game.sceneManager.current.closeInGameMenu());

                const big = await page.evaluate(() => {
                    const map = window.game.sceneManager.current.bigMap;
                    map.isRadarAvailable = () => true;
                    map.show();
                    map.view = { zoom: 3, panX: 200, panY: 150 };
                    map.render();
                    map.close();
                    map.show();
                    const { zoom } = map.view;
                    map.close();
                    return zoom;
                });
                check("Big map: open again at the same zoom", 3, big);
            });
            if (!runs("load")) return;

            await page.evaluate(() => { const { camera } = window.game.sceneManager.current.services; camera.zoom(0.6); camera.centerOn(2400, 2200); camera.setPosition(camera.targetX, camera.targetY); });
            await settle(page);
            const saved = await view();
            const payload = await page.evaluate(() => {
                const scene = window.game.sceneManager.current;
                const text = scene.saveMatch();
                window.leftWorld = scene.world;
                scene.manager.change("loading", { savedMatch: text, biome: scene.mapBiome, playerFaction: scene.playerFaction });
                return text.length;
            });
            console.error(`saved match: ${payload} characters`);
            await page.waitForFunction(() => window.game.sceneManager.current?.world !== window.leftWorld, null, { timeout: 60000 });
            await waitForScene(page, "game", 120000);
            await settle(page);
            check("Load a saved match: the same view of the map", saved, await view());
        });
    } finally {
        await browser.close();
        server.close();
    }
    const lost = results.filter(({ ok }) => !ok);
    console.log(JSON.stringify({ status: lost.length || errors.length ? "fail" : "pass", lost, checked: results.length, errors }, null, 2));
    process.exitCode = lost.length || errors.length ? 1 : 0;
}

main().catch((error) => { console.error(error); process.exitCode = 2; });
