#!/usr/bin/env node
// Verifies UI63 / DS30 phone menus, setup (3 pages + preset), settings
// (bottom-sheet 48px rows + thumb-safe slider without scrolling), loading,
// trade, talks (town panel), in-game menu, saves, confirm dialog, results,
// and map editor larger-screen notice at 863x360 and 412x839 with real touch.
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
    ".webmanifest": "application/manifest+json",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4"
};

const { values } = parseArgs({
    options: {
        out: { type: "string", default: "" },
        root: { type: "string", default: "" },
        only: { type: "string", default: "" }
    }
});

const repoRoot = values.root ? resolve(values.root) : resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const distDir = join(repoRoot, "dist");
if (!existsSync(join(distDir, "index.html"))) {
    console.error("dist/index.html missing; run npx vite build first.");
    process.exit(2);
}
const outDir = values.out ? resolve(values.out) : "";
if (outDir) mkdirSync(outDir, { recursive: true });

function loadPlaywright() {
    for (const candidate of [join(repoRoot, "package.json"), import.meta.url]) {
        try { return createRequire(candidate)("playwright"); } catch { /* next */ }
    }
    throw new Error("Playwright not found");
}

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

async function waitForScene(page, name, timeout = 90000) {
    await page.waitForFunction((wanted) => {
        const text = document.getElementById("loading-text")?.textContent ?? "";
        if (text.startsWith("ERROR")) throw new Error(text);
        const scenes = window.game?.isInitialized && window.game.sceneManager;
        return scenes && scenes.currentName === wanted && !scenes.transitioning;
    }, name, { timeout });
}

async function cdpTouchDrag(cdp, x0, y0, x1, y1, steps = 8) {
    const nowSec = () => Date.now() / 1000;
    await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: Math.round(x0), y: Math.round(y0), id: 1 }],
        timestamp: nowSec()
    });
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: Math.round(x0 + (x1 - x0) * t), y: Math.round(y0 + (y1 - y0) * t), id: 1 }],
            timestamp: nowSec()
        });
        await new Promise((r) => setTimeout(r, 20));
    }
    await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
        timestamp: nowSec()
    });
}

async function assertPhoneScreen(page, label, rootSelector, { mainButtonSelector = null, allowHorizontalScrollSelector = null } = {}) {
    const info = await page.evaluate(({ rootSel, mainSel, hScrollSel }) => {
        const root = document.querySelector(rootSel);
        if (!root) return { missingRoot: true };
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const vis = (el) => {
            if (!el || el.hidden) return false;
            if (el.closest("[hidden]")) return false;
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0.5 && r.height > 0.5;
        };
        const smallButtons = [];
        const smallInputs = [];
        const clipped = [];
        const scrollers = [];

        const isInHScroll = (el) => hScrollSel && Boolean(el.closest(hScrollSel));
        for (const el of root.querySelectorAll("button, [role='tab'], [role='switch'], select, input:not([type='hidden'])")) {
            if (!vis(el)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 47.5 || r.height < 47.5) {
                smallButtons.push({
                    tag: el.tagName,
                    id: el.id || el.getAttribute("aria-label") || el.textContent?.trim()?.slice(0, 28) || el.className,
                    w: Math.round(r.width * 10) / 10,
                    h: Math.round(r.height * 10) / 10
                });
            }
            if ((el.tagName === "SELECT" || (el.tagName === "INPUT" && el.type !== "range" && el.type !== "checkbox" && el.type !== "radio"))) {
                const fs = parseFloat(getComputedStyle(el).fontSize);
                if (fs < 15.9) smallInputs.push({ id: el.id || el.getAttribute("aria-label") || el.className, fs });
            }
            if (!isInHScroll(el) && (r.left < -1.5 || r.right > vw + 1.5)) {
                clipped.push({
                    id: el.id || el.getAttribute("aria-label") || el.textContent?.trim()?.slice(0, 28) || el.className,
                    left: Math.round(r.left),
                    right: Math.round(r.right),
                    vw
                });
            }
        }
        const candidates = [root, ...root.querySelectorAll("*")];
        for (const el of candidates) {
            if (!vis(el)) continue;
            const cs = getComputedStyle(el);
            if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) {
                scrollers.push(el.id || el.className || el.tagName);
            }
        }
        let mainBtn = null;
        if (mainSel) {
            const btn = document.querySelector(mainSel);
            if (!btn || !vis(btn)) {
                mainBtn = { visible: false };
            } else {
                const r = btn.getBoundingClientRect();
                mainBtn = {
                    visible: true,
                    inView: r.top >= -1 && r.bottom <= vh + 1 && r.left >= -1 && r.right <= vw + 1,
                    rect: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) },
                    vw,
                    vh
                };
            }
        }
        return {
            layout: document.documentElement.dataset.layout,
            missingRoot: false,
            smallButtons,
            smallInputs,
            clipped,
            scrollers,
            mainBtn
        };
    }, { rootSel: rootSelector, mainSel: mainButtonSelector, hScrollSel: allowHorizontalScrollSelector });

    const issues = [];
    if (info.missingRoot) issues.push(`${label}: missing root ${rootSelector}`);
    else {
        if (info.layout !== "phone") issues.push(`${label}: layout=${info.layout}`);
        if (info.smallButtons.length) issues.push(`${label}: smallButtons=${JSON.stringify(info.smallButtons)}`);
        if (info.smallInputs.length) issues.push(`${label}: smallInputs=${JSON.stringify(info.smallInputs)}`);
        if (info.clipped.length) issues.push(`${label}: clipped=${JSON.stringify(info.clipped)}`);
        if (info.scrollers.length > 1) issues.push(`${label}: multipleYScrollers=${JSON.stringify(info.scrollers)}`);
        if (mainButtonSelector && (!info.mainBtn?.visible || !info.mainBtn?.inView)) {
            issues.push(`${label}: mainBtn out of view ${JSON.stringify(info.mainBtn)}`);
        }
    }
    return { label, issues, info };
}

async function runSize(browser, url, size) {
    const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const errors = [];
    const results = [];
    const failures = [];
    const record = (res) => {
        results.push(res);
        if (res.issues.length) failures.push(...res.issues);
    };
    const shot = async (name) => {
        if (!outDir) return;
        await page.screenshot({ path: join(outDir, `ui63-${name}-${size.name}.png`) });
    };

    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
    await page.route("**/favicon.ico", (route) => route.fulfill({ status: 204, body: "" }));

    await page.goto(`${url}/?pictures=very-low`, { waitUntil: "domcontentloaded" });
    await waitForScene(page, "menu");
    await page.evaluate(() => window.game.sceneManager.current?.stopArrival?.());
    await page.waitForTimeout(250);

    // 1. Main menu (verify Skirmish stays visible even when scrolled)
    record(await assertPhoneScreen(page, `${size.name}:main-menu`, "#main-menu-screen", { mainButtonSelector: "#main-menu-screen .ui-button--primary" }));
    await shot("main-menu");
    await page.evaluate(() => {
        const s = document.querySelector(".mainmenu-stack");
        if (s) s.scrollTop = s.scrollHeight;
    });
    await page.waitForTimeout(150);
    record(await assertPhoneScreen(page, `${size.name}:main-menu-scrolled`, "#main-menu-screen", { mainButtonSelector: "#main-menu-screen .ui-button--primary" }));
    await page.evaluate(() => {
        const s = document.querySelector(".mainmenu-stack");
        if (s) s.scrollTop = 0;
    });

    // 2. Map editor larger-screen notice
    await page.getByRole("button", { name: "Map editor", exact: true }).tap();
    await waitForScene(page, "editor");
    await page.waitForTimeout(200);
    const editorText = await page.locator(".maped-phone-notice").textContent();
    if (!/larger screen/i.test(editorText || "")) failures.push(`${size.name}: editor missing larger-screen notice`);
    record(await assertPhoneScreen(page, `${size.name}:map-editor`, "#map-editor-screen", { mainButtonSelector: "#editor-phone-back-btn" }));
    await shot("map-editor");
    await page.locator("#editor-phone-back-btn").tap();
    await waitForScene(page, "menu");
    await page.evaluate(() => window.game.sceneManager.current?.stopArrival?.());

    // 3. Settings (bottom sheet + thumb-safe volume slider)
    await page.getByRole("button", { name: "Settings", exact: true }).tap();
    await page.locator("#settings-screen").waitFor({ state: "visible" });
    await page.waitForTimeout(200);
    record(await assertPhoneScreen(page, `${size.name}:settings-controls`, "#settings-screen", {
        mainButtonSelector: "#settings-screen .settings-footer .ui-button--primary",
        allowHorizontalScrollSelector: ".settings-panel > .ui-tabs"
    }));
    await page.locator("#settings-screen [role='tab']", { hasText: "Sound" }).tap();
    await page.waitForTimeout(200);

    // Scroll Master volume slider into view so both the screenshot and touch drag hit cleanly.
    const sliderCheck = await page.evaluate(() => {
        const body = document.querySelector(".settings-body");
        const input = document.querySelector("#settings-screen input[aria-label='Master volume']");
        if (!input) return null;
        input.scrollIntoView({ block: "center" });
        const r = input.getBoundingClientRect();
        return { beforeVal: Number(input.value), beforeScroll: body?.scrollTop ?? 0, x0: r.left + r.width * 0.8, y: r.top + r.height / 2, x1: r.left + r.width * 0.25 };
    });
    await page.waitForTimeout(150);
    await shot("settings");
    if (sliderCheck) {
        await cdpTouchDrag(cdp, sliderCheck.x0, sliderCheck.y, sliderCheck.x1, sliderCheck.y, 6);
        await page.waitForTimeout(150);
        const after = await page.evaluate(() => ({
            afterVal: Number(document.querySelector("#settings-screen input[aria-label='Master volume']")?.value),
            afterScroll: document.querySelector(".settings-body")?.scrollTop ?? 0
        }));
        if (after.afterVal === sliderCheck.beforeVal) {
            failures.push(`${size.name}: volume slider did not change via touch drag (${sliderCheck.beforeVal})`);
        }
        if (Math.abs(after.afterScroll - sliderCheck.beforeScroll) > 2) {
            failures.push(`${size.name}: settings scrolled during slider drag (${sliderCheck.beforeScroll} -> ${after.afterScroll})`);
        }
    } else {
        failures.push(`${size.name}: Master volume slider missing`);
    }
    // Check bottom-sheet dropdown row height in Settings
    await page.locator("#settings-screen button[aria-label^='Shortage warnings']").tap();
    await page.waitForTimeout(150);
    const sheetRowH = await page.evaluate(() => {
        const li = document.querySelector("#settings-screen .ui-dropdown__list:not([hidden]) li");
        return li ? li.getBoundingClientRect().height : 0;
    });
    if (sheetRowH < 47.5) failures.push(`${size.name}: settings sheet option height ${sheetRowH} < 48`);
    await page.locator("#settings-screen .ui-dropdown__list:not([hidden]) li").nth(1).tap();
    await page.waitForTimeout(100);
    await page.locator("#settings-screen .settings-footer .ui-button--primary").tap();
    await page.waitForTimeout(150);

    // 4. Campaign
    await page.getByRole("button", { name: "Campaign", exact: true }).tap();
    await waitForScene(page, "campaign");
    await page.evaluate(() => window.game.sceneManager.current?.stopArrival?.());
    await page.waitForTimeout(200);
    record(await assertPhoneScreen(page, `${size.name}:campaign`, "#campaign-screen", {
        mainButtonSelector: "#campaign-back-btn",
        allowHorizontalScrollSelector: ".campaign-tabs"
    }));
    await shot("campaign");
    await page.locator("#campaign-back-btn").tap();
    await waitForScene(page, "menu");
    await page.evaluate(() => window.game.sceneManager.current?.stopArrival?.());

    // 5. Skirmish Setup (Players, Map, Rules + Preset & Start match on every page)
    await page.getByRole("button", { name: "Skirmish", exact: true }).tap();
    await waitForScene(page, "setup");
    await page.evaluate(() => window.game.sceneManager.current?.stopArrival?.());
    await page.waitForTimeout(200);

    record(await assertPhoneScreen(page, `${size.name}:setup-players`, "#skirmish-setup-screen", {
        mainButtonSelector: ".skirmish-footer .ui-button--primary"
    }));
    await shot("setup-players");

    // Change a side (Slot 1 faction) and an AI level (Slot 2 player) via bottom sheets
    await page.locator("tr[data-slot='0'] button[aria-label^='Slot 1 faction']").tap();
    await page.waitForTimeout(180);
    const factionOptH = await page.evaluate(() => {
        const li = document.querySelector("#skirmish-setup-screen .ui-dropdown__list:not([hidden]) li");
        return li ? li.getBoundingClientRect().height : 0;
    });
    if (factionOptH < 47.5) failures.push(`${size.name}: setup faction sheet option height ${factionOptH} < 48`);
    await shot("bottom-sheet");
    await page.locator("#skirmish-setup-screen .ui-dropdown__list:not([hidden]) li", { hasText: "Non-Aligned Liberation Front" }).tap();
    await page.waitForTimeout(120);
    await page.locator("tr[data-slot='1'] button[aria-label^='Slot 2 player']").tap();
    await page.waitForTimeout(150);
    await page.locator("#skirmish-setup-screen .ui-dropdown__list:not([hidden]) li", { hasText: "Hard AI" }).tap();
    await page.waitForTimeout(120);
    const slotCheck = await page.evaluate(() => ({
        faction: document.querySelector("tr[data-slot='0'] button[aria-label^='Slot 1 faction']")?.textContent?.trim(),
        ai: document.querySelector("tr[data-slot='1'] button[aria-label^='Slot 2 player']")?.textContent?.trim()
    }));
    if (!/Non-Aligned/i.test(slotCheck.faction || "")) failures.push(`${size.name}: side did not change (${slotCheck.faction})`);
    if (!/Hard AI/i.test(slotCheck.ai || "")) failures.push(`${size.name}: AI level did not change (${slotCheck.ai})`);

    // Switch to Map page and change Map size to 128 x 128 (fast, fits phone memory)
    await page.locator(".skirmish-phone-tabs [role='tab']", { hasText: "Map" }).tap();
    await page.waitForTimeout(200);
    record(await assertPhoneScreen(page, `${size.name}:setup-map`, "#skirmish-setup-screen", {
        mainButtonSelector: ".skirmish-footer .ui-button--primary"
    }));
    await shot("setup-map");
    await page.locator(".skirmish-rules button[aria-label^='Map size']").tap();
    await page.waitForTimeout(150);
    const smallMapOpt = page.locator("#skirmish-setup-screen .ui-dropdown__list:not([hidden]) li", { hasText: /128 × 128/ }).first();
    if (await smallMapOpt.count()) await smallMapOpt.tap();
    else await page.locator("#skirmish-setup-screen .ui-dropdown__list:not([hidden]) li").nth(1).tap();
    await page.waitForTimeout(120);

    // Switch to Rules page
    await page.locator(".skirmish-phone-tabs [role='tab']", { hasText: "Rules" }).tap();
    await page.waitForTimeout(200);
    record(await assertPhoneScreen(page, `${size.name}:setup-rules`, "#skirmish-setup-screen", {
        mainButtonSelector: ".skirmish-footer .ui-button--primary"
    }));
    await shot("setup-rules");

    // Start match and capture Loading screen
    await page.locator(".skirmish-footer .ui-button--primary").tap();
    await page.waitForTimeout(100);
    const warnConfirm = page.locator("#skirmish-phone-start-warning .ui-button--primary");
    if (await warnConfirm.count()) await warnConfirm.tap();
    const loadingVis = await page.locator("#loading-screen").isVisible().catch(() => false);
    if (loadingVis) {
        record(await assertPhoneScreen(page, `${size.name}:loading`, "#loading-screen"));
        await shot("loading");
    }
    await waitForScene(page, "game", 120000);
    await page.waitForTimeout(1200);

    // 6. Trade drawer
    await page.locator(".resource-bar__chip[data-phone-top='true']").first().tap();
    await page.waitForTimeout(200);
    record(await assertPhoneScreen(page, `${size.name}:trade`, "#resource-drawer", { mainButtonSelector: "#trade-btn" }));
    await shot("trade");
    await page.locator(".resource-drawer__close").tap();
    await page.waitForTimeout(150);

    // 7. Talks / Town panel (open first neutral town if present)
    const townOpened = await page.evaluate(() => {
        const scene = window.game?.sceneManager?.current;
        const towns = scene?.match?.neutralTowns ?? [];
        if (scene && towns.length > 0 && typeof scene.createTownPanel === "function") {
            scene.townPanel ??= scene.createTownPanel();
            scene.townPanel.open(towns[0], towns);
            return true;
        }
        return false;
    });
    if (townOpened) {
        await page.waitForTimeout(200);
        record(await assertPhoneScreen(page, `${size.name}:talks`, "#town-panel"));
        await shot("talks");
        await page.evaluate(() => window.game?.sceneManager?.current?.townPanel?.close?.());
    }

    // 8. In-game menu (verify Resume stays visible even when scrolled to bottom)
    await page.locator("#phone-actions-btn").tap();
    await page.waitForTimeout(150);
    await page.locator("#phone-menu-open-btn").tap();
    await page.locator("#ingame-menu-dialog").waitFor({ state: "visible" });
    await page.waitForTimeout(200);
    record(await assertPhoneScreen(page, `${size.name}:ingame-menu`, "#ingame-menu-dialog", { mainButtonSelector: "#ingame-menu-resume" }));
    await shot("ingame-menu");

    // 9. Saves dialog (close button is #save-dialog-close-btn labelled "Back")
    await page.locator("#ingame-menu-save").tap();
    await page.locator("#save-game-dialog").waitFor({ state: "visible" });
    await page.waitForTimeout(200);
    record(await assertPhoneScreen(page, `${size.name}:saves`, "#save-game-dialog", { mainButtonSelector: "#save-game-dialog .ui-button--primary" }));
    await shot("saves");
    await page.locator("#save-dialog-close-btn").tap();
    await page.waitForTimeout(150);

    // Scroll in-game menu body to bottom and confirm Resume stays in sight before tapping Surrender
    await page.evaluate(() => {
        const body = document.querySelector("#ingame-menu-dialog .ui-dialog__body");
        if (body) body.scrollTop = body.scrollHeight;
    });
    await page.waitForTimeout(150);
    record(await assertPhoneScreen(page, `${size.name}:ingame-menu-scrolled`, "#ingame-menu-dialog", { mainButtonSelector: "#ingame-menu-resume" }));

    // 10. Confirm dialog (Surrender) -> Results -> Main menu
    await page.locator("#surrender-btn").tap();
    await page.locator("#surrender-confirm-dialog").waitFor({ state: "visible" });
    await page.waitForTimeout(200);
    record(await assertPhoneScreen(page, `${size.name}:dialog`, "#surrender-confirm-dialog", { mainButtonSelector: "#surrender-confirm-btn" }));
    await shot("dialog");
    await page.locator("#surrender-confirm-btn").tap();

    await waitForScene(page, "results", 30000);
    await page.evaluate(() => window.game.sceneManager.current?.stopArrival?.());
    await page.waitForTimeout(300);
    record(await assertPhoneScreen(page, `${size.name}:results`, "#results-screen", {
        mainButtonSelector: "#results-screen .results-footer .ui-button--primary",
        allowHorizontalScrollSelector: ".results-body"
    }));
    await shot("results");

    await page.locator("#results-screen .results-footer__left button", { hasText: "Main menu" }).tap();
    await waitForScene(page, "menu", 30000);

    await context.close();
    if (errors.length) failures.push(`${size.name}: runtimeErrors=${errors.join("; ")}`);
    return { size: size.name, pass: failures.length === 0, failures, checks: results.length, errors };
}

async function main() {
    const { chromium } = loadPlaywright();
    const exe = browserPaths(chromium)[0];
    if (!exe) throw new Error("No Chromium binary found");
    const server = await serve(distDir);
    const browser = await chromium.launch({ headless: true, executablePath: exe, args: GL_ARGS });
    const sizes = [
        { name: "863x360", width: 863, height: 360 },
        { name: "412x839", width: 412, height: 839 }
    ].filter((s) => !values.only || s.name === values.only);

    try {
        const url = `http://127.0.0.1:${server.address().port}`;
        const reports = [];
        for (const s of sizes) reports.push(await runSize(browser, url, s));
        const pass = reports.every((r) => r.pass);
        console.log(JSON.stringify({ result: pass ? "pass" : "fail", reports }, null, 2));
        process.exitCode = pass ? 0 : 1;
    } finally {
        await browser.close();
        server.close();
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(2);
});
