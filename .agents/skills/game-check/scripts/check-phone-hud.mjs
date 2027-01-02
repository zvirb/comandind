#!/usr/bin/env node
// Verifies UI62 / DS30 section 5 phone, tablet, and desktop match HUD geometry,
// hit-target minimums (48 px phone, 44 px tablet), overlap, screen coverage
// (<= 20% idle, <= 45% card open), text size (>= 13 px phone), drawer, actions
// menu, and 500 ms touch-hold hints inside the built game in headless Chromium.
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
    console.error("dist/index.html missing; run npm run build first.");
    process.exit(2);
}
const outDir = values.out ? resolve(values.out) : "";
if (outDir) mkdirSync(outDir, { recursive: true });

function loadPlaywright() {
    const req = createRequire(import.meta.url);
    for (const candidate of [join(repoRoot, "package.json"), import.meta.url]) {
        try { return createRequire(candidate)("playwright"); } catch { /* next */ }
    }
    try { return req("playwright"); } catch (err) {
        console.error("Playwright not found:", err.message);
        process.exit(2);
    }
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

function unionCoverage(rects, vw, vh) {
    const list = rects
        .filter((r) => r && r.width > 0 && r.height > 0)
        .map((r) => ({
            x0: Math.max(0, Math.min(vw, r.x)),
            y0: Math.max(0, Math.min(vh, r.y)),
            x1: Math.max(0, Math.min(vw, r.x + r.width)),
            y1: Math.max(0, Math.min(vh, r.y + r.height))
        }))
        .filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
    if (!list.length) return 0;
    const xs = [...new Set(list.flatMap((r) => [r.x0, r.x1]))].sort((a, b) => a - b);
    let area = 0;
    for (let i = 0; i < xs.length - 1; i++) {
        const x0 = xs[i];
        const x1 = xs[i + 1];
        if (x1 <= x0) continue;
        const ys = list.filter((r) => r.x0 <= x0 && r.x1 >= x1).map((r) => [r.y0, r.y1]).sort((a, b) => a[0] - b[0]);
        let curS = -1;
        let curE = -1;
        let ySum = 0;
        for (const [y0, y1] of ys) {
            if (y0 > curE) {
                if (curE > curS) ySum += curE - curS;
                curS = y0;
                curE = y1;
            } else if (y1 > curE) {
                curE = y1;
            }
        }
        if (curE > curS) ySum += curE - curS;
        area += (x1 - x0) * ySum;
    }
    return area / (vw * vh);
}

const VIEWPORTS = [
    { name: "863x360", width: 863, height: 360, touch: true, layout: "phone", minBtn: 48, interactive: true },
    { name: "740x360", width: 740, height: 360, touch: true, layout: "phone", minBtn: 48, interactive: false },
    { name: "412x839", width: 412, height: 839, touch: true, layout: "phone", minBtn: 48, interactive: false },
    { name: "360x640", width: 360, height: 640, touch: true, layout: "phone", minBtn: 48, interactive: false },
    { name: "1024x768-tablet", width: 1024, height: 768, touch: true, layout: "tablet", minBtn: 44, interactive: false },
    { name: "1280x720-computer", width: 1280, height: 720, touch: false, layout: "computer", minBtn: 0, interactive: false }
];

async function measureHud(page, { layout, minBtn }) {
    return page.evaluate(({ expectedLayout, minBtnPx }) => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const vis = (el) => {
            if (!el || el.hidden) return false;
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0.5 && r.height > 0.5;
        };
        const box = (el) => {
            const r = el.getBoundingClientRect();
            return { x: r.left, y: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
        };
        const rootSelectors = [
            ["resource-hud", "#resource-hud"],
            ["radar-panel", "#radar-panel"],
            ["alert-feed", "#alert-feed"],
            ["card-strip", "#card-strip"],
            ["base-panel", "#base-panel"]
        ];
        const rects = {};
        for (const [key, sel] of rootSelectors) {
            const el = document.querySelector(sel);
            if (vis(el)) rects[key] = box(el);
        }
        const overlaps = [];
        const entries = Object.entries(rects);
        for (let i = 0; i < entries.length; i++) {
            for (let j = i + 1; j < entries.length; j++) {
                const [aName, a] = entries[i];
                const [bName, b] = entries[j];
                if (a.x < b.right - 0.5 && a.right > b.x + 0.5 && a.y < b.bottom - 0.5 && a.bottom > b.y + 0.5) {
                    overlaps.push([aName, bName, a, b]);
                }
            }
        }
        const offscreen = [];
        const smallButtons = [];
        const smallText = [];
        const hudRoots = document.querySelectorAll("#resource-hud, #radar-panel, #alert-feed, #card-strip, #base-panel, #resource-drawer:not([hidden]), #phone-actions-menu:not([hidden])");
        for (const root of hudRoots) {
            if (!vis(root)) continue;
            const r = root.getBoundingClientRect();
            if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
                offscreen.push({ el: root.id || root.className, rect: box(root) });
            }
            const scrollerOf = (el) => {
                let p = el.parentElement;
                while (p && p !== root.parentElement) {
                    const cs = getComputedStyle(p);
                    if (/(auto|scroll)/.test(cs.overflowX) || /(auto|scroll)/.test(cs.overflowY)) return p;
                    p = p.parentElement;
                }
                return null;
            };
            for (const btn of root.querySelectorAll("button, select")) {
                if (!vis(btn)) continue;
                const br = btn.getBoundingClientRect();
                if (expectedLayout === "phone" || expectedLayout === "tablet") {
                    if (br.width < minBtnPx - 0.5 || br.height < minBtnPx - 0.5) {
                        smallButtons.push({ id: btn.id || btn.dataset.kind || btn.textContent?.trim()?.slice(0, 24), w: Math.round(br.width * 10) / 10, h: Math.round(br.height * 10) / 10 });
                    }
                }
                const sc = scrollerOf(btn);
                if (!sc && (br.left < -1 || br.top < -1 || br.right > vw + 1 || br.bottom > vh + 1)) {
                    offscreen.push({ el: btn.id || btn.className, rect: box(btn) });
                }
            }
            if (expectedLayout === "phone") {
                for (const txt of root.querySelectorAll(".resource-bar__num, .base-card__status, .base-card__head h2, .ui-cameo__name, .alert-toast__title")) {
                    if (!vis(txt)) continue;
                    const fs = parseFloat(getComputedStyle(txt).fontSize);
                    if (fs < 12.9) smallText.push({ cls: txt.className, fs });
                }
            }
        }
        return {
            layout: document.documentElement.dataset.layout,
            controls: document.documentElement.dataset.controls,
            rects,
            overlaps,
            offscreen,
            smallButtons,
            smallText,
            phoneActionsVisible: vis(document.getElementById("phone-actions-btn")),
            armyBtnVisible: vis(document.getElementById("strip-army-btn")),
            boxBtnVisible: vis(document.getElementById("strip-box-btn")),
            cardStripScrolls: (() => {
                const g = document.querySelector("#base-panel .base-panel__grid");
                return g ? g.scrollWidth > g.clientWidth + 1 : null;
            })()
        };
    }, { expectedLayout: layout, minBtnPx: minBtn });
}

async function runViewport(browser, url, vp) {
    const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.touch,
        isMobile: vp.touch,
        deviceScaleFactor: vp.touch ? 2 : 1
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
    await page.route("**/favicon.ico", (route) => route.fulfill({ status: 204, body: "" }));

    await page.goto(`${url}/?pictures=very-low`, { waitUntil: "domcontentloaded" });
    await waitForScene(page, "menu");
    await page.evaluate(() => window.game.sceneManager.current?.stopArrival?.());
    await page.locator("#main-menu-screen .ui-button--primary").click();
    await waitForScene(page, "setup");
    await page.evaluate(() => window.game.sceneManager.current?.stopArrival?.());
    await page.locator(".skirmish-footer .ui-button--primary").click();
    // Skip any phone large-match warning modal if present (P11)
    const warnBtn = page.locator("#skirmish-phone-start-confirm");
    if (await warnBtn.count()) await warnBtn.click();
    await waitForScene(page, "game");
    await page.waitForTimeout(1200);

    // Ensure radar is visible so every corner widget is measured simultaneously
    await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        if (scene?.minimap) {
            scene.minimap.isVisible = () => true;
            scene.minimap.update();
        }
        scene?.panelManager?.relayout?.();
        scene?.selectionSystem?.clearSelection?.();
        scene?.baseControls?.refresh?.();
    });
    await page.waitForTimeout(300);

    const idle = await measureHud(page, vp);
    const idleCoverage = unionCoverage(Object.values(idle.rects), vp.width, vp.height);
    if (outDir && vp.name === "863x360") {
        await page.screenshot({ path: join(outDir, "ui62-863x360-idle.png") });
    }

    // Open HQ building card (unpack starting MCV first if no yard exists yet)
    await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        if (!scene.base?.yardsOf(scene.playerId)?.length && scene.selectionSystem?.ownUnits) {
            const units = scene.selectionSystem.ownUnits();
            const mcv = units.find((u) => [...(u.components?.values?.() || [])].some((c) => /mcv|builder/i.test(c?.unitType || ""))) || units[0];
            if (mcv) {
                scene.selectionSystem.selectOnly([mcv]);
                scene.orderUnpack?.();
            }
        }
    });
    await page.waitForFunction(() => {
        const scene = window.game.sceneManager.current;
        return Boolean(scene?.base?.yardsOf(scene.playerId)?.length);
    }, { timeout: 5000 }).catch(() => {});
    const openedKind = await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        const yard = scene.base?.yardsOf(scene.playerId)?.[0] ?? null;
        if (yard) {
            scene.selectionSystem.selectOnly([yard]);
            scene.baseControls?.openKind?.("base");
            scene.baseControls?.refresh?.();
            return "yard";
        }
        const units = scene.selectionSystem?.ownUnits?.() || [];
        if (units[0]) {
            scene.selectionSystem.selectOnly([units[0]]);
            scene.baseControls?.refresh?.();
            return "unit";
        }
        return "none";
    });
    await page.waitForTimeout(300);
    const card = await measureHud(page, vp);
    const cardCoverage = unionCoverage(Object.values(card.rects), vp.width, vp.height);

    if (outDir) {
        const filename = vp.name.includes("-") ? `ui62-${vp.name}.png` : `ui62-${vp.name}-card.png`;
        await page.screenshot({ path: join(outDir, filename) });
    }

    const checks = {};
    if (vp.interactive) {
        // Test resource drawer opens with stocks & power
        await page.locator(".resource-bar__chip[data-phone-top=\"true\"]").first().tap();
        await page.waitForTimeout(200);
        checks.drawerOpen = await page.evaluate(() => {
            const d = document.getElementById("resource-drawer");
            const s = document.getElementById("phone-stocks-summary");
            return Boolean(d && !d.hidden && s?.textContent?.includes("Power:"));
        });
        await page.locator(".resource-drawer__close").tap();
        await page.waitForTimeout(150);

        // Test single actions popover (Pause, Report, Menu)
        await page.locator("#phone-actions-btn").tap();
        await page.waitForTimeout(200);
        checks.actionsOpen = await page.evaluate(() => {
            const m = document.getElementById("phone-actions-menu");
            return Boolean(m && !m.hidden && document.getElementById("phone-menu-pause-btn") && document.getElementById("phone-menu-open-btn"));
        });
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);

        // Test 500 ms touch hold hint (no hotkeys)
        const boxBtn = page.locator("#strip-box-btn");
        const b = await boxBtn.boundingBox();
        if (b) {
            await page.evaluate(({ x, y }) => {
                const el = document.getElementById("strip-box-btn");
                const ev = new Event("touchstart", { bubbles: true });
                Object.defineProperty(ev, "touches", { value: [{ identifier: 99, clientX: x, clientY: y }] });
                el.dispatchEvent(ev);
            }, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
            await page.waitForTimeout(650);
            checks.holdHint = await page.evaluate(() => {
                const t = document.getElementById("touch-hold-tip");
                return { visible: Boolean(t && !t.hidden), text: t?.textContent || "" };
            });
            await page.evaluate(() => {
                document.getElementById("strip-box-btn").dispatchEvent(new Event("touchend", { bubbles: true }));
            });
        }
    }

    await context.close();

    const failures = [];
    if (errors.length) failures.push(`errors: ${errors.join("; ")}`);
    if (idle.layout !== vp.layout) failures.push(`layout ${idle.layout} !== ${vp.layout}`);
    if (idle.overlaps.length) failures.push(`idle overlaps: ${JSON.stringify(idle.overlaps)}`);
    if (card.overlaps.length) failures.push(`card overlaps: ${JSON.stringify(card.overlaps)}`);
    if (idle.offscreen.length) failures.push(`idle offscreen: ${JSON.stringify(idle.offscreen)}`);
    if (card.offscreen.length) failures.push(`card offscreen: ${JSON.stringify(card.offscreen)}`);
    if (idle.smallButtons.length) failures.push(`idle smallButtons: ${JSON.stringify(idle.smallButtons)}`);
    if (card.smallButtons.length) failures.push(`card smallButtons: ${JSON.stringify(card.smallButtons)}`);
    if (vp.layout === "phone") {
        if (idle.smallText.length) failures.push(`idle smallText: ${JSON.stringify(idle.smallText)}`);
        if (card.smallText.length) failures.push(`card smallText: ${JSON.stringify(card.smallText)}`);
        if (idleCoverage > 0.20) failures.push(`idle coverage ${(idleCoverage * 100).toFixed(1)}% > 20%`);
        if (cardCoverage > 0.45) failures.push(`card coverage ${(cardCoverage * 100).toFixed(1)}% > 45%`);
        if (!idle.phoneActionsVisible) failures.push("phoneActionsBtn hidden on phone");
        if (!idle.armyBtnVisible || !idle.boxBtnVisible) failures.push("Army/Box strip buttons hidden on phone");
    } else if (vp.layout === "computer") {
        if (idle.phoneActionsVisible) failures.push("phoneActionsBtn visible on computer");
        if (idle.armyBtnVisible || idle.boxBtnVisible) failures.push("touch strip buttons visible on computer");
        if (idle.rects["resource-hud"]?.height > 40) failures.push(`computer resource-hud height ${idle.rects["resource-hud"]?.height} > 40`);
    }
    if (vp.interactive) {
        if (!checks.drawerOpen) failures.push("resource drawer did not open with stocks/power");
        if (!checks.actionsOpen) failures.push("phone actions menu did not open");
        if (!checks.holdHint?.visible) failures.push("500 ms touch hold hint did not show");
        if (/\([A-Z]\)/.test(checks.holdHint?.text || "")) failures.push(`key hint leaked: ${checks.holdHint.text}`);
    }

    if (!card.rects["base-panel"]) failures.push(`card did not open (openedKind=${openedKind})`);

    return {
        name: vp.name,
        layout: idle.layout,
        openedKind,
        idleCoverage: Number((idleCoverage * 100).toFixed(1)),
        cardCoverage: Number((cardCoverage * 100).toFixed(1)),
        cardStripScrolls: card.cardStripScrolls,
        checks,
        failures
    };
}

const server = await serve(distDir);
const port = server.address().port;
const url = `http://127.0.0.1:${port}`;
const { chromium } = loadPlaywright();
const tried = [];
let browser = null;
for (const executablePath of browserPaths(chromium)) {
    try {
        browser = await chromium.launch({ headless: true, executablePath, args: GL_ARGS });
        break;
    } catch (err) {
        tried.push(`${executablePath}: ${err.message.split("\n")[0]}`);
    }
}
if (!browser) {
    server.close();
    console.error(`No browser launched:\n${tried.join("\n")}`);
    process.exit(2);
}

const selected = values.only
    ? VIEWPORTS.filter((v) => values.only.split(",").includes(v.name))
    : VIEWPORTS;

const results = [];
try {
    for (const vp of selected) {
        results.push(await runViewport(browser, url, vp));
    }
} finally {
    await browser.close();
    server.close();
}

const failed = results.filter((r) => r.failures.length > 0);
console.log(JSON.stringify({ status: failed.length ? "fail" : "pass", results }, null, 2));
process.exit(failed.length ? 1 : 0);
