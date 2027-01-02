#!/usr/bin/env node
// Verifies UI16 / DS30 §3 phone touch gestures and orders with real CDP touch events at 863x360:
// 1-finger drag + flick, 2-finger smooth pinch-pan, off-center pick 1 + empty-ground move,
// hold-333ms-and-drag pick 10 (plus Army/Box buttons when UI62 is present), attack, harvest,
// Attack-move via card + UI79 bar (2 Jan 2027 bug check), Stop, and minimap tap/drag.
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
    ".ogg": "audio/ogg"
};

const { values } = parseArgs({
    options: {
        out: { type: "string", default: "" },
        root: { type: "string", default: "" },
        seed: { type: "string", default: "1" },
        size: { type: "string", default: "863x360" }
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
const [, wStr, hStr] = /^(\d+)x(\d+)$/.exec(values.size) || [];
const vw = Number(wStr || 863);
const vh = Number(hStr || 360);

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

const pt = (x, y, id = 1) => ({ x: Math.round(x), y: Math.round(y), id, radiusX: 2, radiusY: 2, force: 1 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function touchTap(cdp, page, x, y, holdMs = 30) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt(x, y, 1)] });
    await sleep(holdMs);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(140);
}

async function touchDrag(cdp, page, x0, y0, x1, y1, { steps = 6, stepMs = 14, holdBeforeMs = 0 } = {}) {
    if (holdBeforeMs > 0) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt(x0, y0, 1)] });
        await sleep(holdBeforeMs);
        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            await sleep(stepMs);
            await cdp.send("Input.dispatchTouchEvent", {
                type: "touchMove",
                touchPoints: [pt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1)]
            });
        }
        await sleep(stepMs);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        return;
    }
    const baseSec = Date.now() / 1000;
    const pending = [cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt(x0, y0, 1)], timestamp: baseSec })];
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        pending.push(cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [pt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1)],
            timestamp: baseSec + (i * stepMs) / 1000
        }));
    }
    pending.push(cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
        timestamp: baseSec + ((steps + 1) * stepMs) / 1000
    }));
    await Promise.all(pending);
}

async function touchPinch(cdp, page, cx, cy, startHalf, endHalf, steps = 6) {
    await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [pt(cx - startHalf, cy, 1), pt(cx + startHalf, cy, 2)]
    });
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const half = startHalf + (endHalf - startHalf) * t;
        await sleep(20);
        await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [pt(cx - half, cy, 1), pt(cx + half, cy, 2)]
        });
    }
    await sleep(20);
    await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [pt(cx + endHalf, cy, 2)]
    });
    await sleep(20);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(140);
}

const server = await serve(distDir);
const url = `http://127.0.0.1:${server.address().port}/?debug=1`;
const { chromium } = loadPlaywright();
let browser = null;
for (const executablePath of browserPaths(chromium)) {
    try {
        browser = await chromium.launch({ headless: true, executablePath, args: GL_ARGS });
        break;
    } catch { /* next */ }
}
if (!browser) throw new Error("No Chromium binary found");

const errors = [];
const checks = {};
const failures = [];

try {
    const context = await browser.newContext({
        viewport: { width: vw, height: vh },
        deviceScaleFactor: 1,
        hasTouch: true,
        isMobile: true
    });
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

    await page.goto(url, { waitUntil: "load" });
    await waitForScene(page, "menu");
    await page.evaluate((mapSeed) => {
        Object.assign(window.game.sceneManager.current.services, { mapSeed, mapBiome: "temperate" });
    }, Number(values.seed));
    await page.getByRole("button", { name: "Skirmish", exact: true }).tap();
    await waitForScene(page, "setup");
    await page.getByRole("button", { name: "Start match", exact: true }).tap();
    await waitForScene(page, "game");
    await page.addStyleTag({ content: "#navigation-controls, #performance-monitor, #security-notice { display: none !important; }" });
    await page.waitForTimeout(400);

    // Track ONLY the local player's unit commands deterministically from CommandSystem
    await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        const cs = scene.commandSystem;
        window.__ui16Cmds = [];
        const orig = cs.enqueue.bind(cs);
        cs.enqueue = (type, payload, meta) => {
            const actor = meta?.playerId ?? scene.playerId;
            if (actor === scene.playerId && ["move", "attack", "harvest", "stop", "capture", "load_transport", "clear_mine"].includes(type)) {
                window.__ui16Cmds.push({ type, payload: JSON.parse(JSON.stringify(payload || {})), playerId: actor });
            }
            return orig(type, payload, meta);
        };
        if (window.game.cheatConsole) {
            window.game.cheatConsole.input.value = "reveal on";
            window.game.cheatConsole.submit();
        } else if (scene.match) {
            scene.match.revealMap = true;
        }
        const cam = scene.services.camera;
        cam.zoom(1);
        cam.updateStagePosition();
        scene.minimap?.update?.(0.016);
        window.__ui16Gestures = [];
        scene.services.inputHandler.on("touchgesture", (a) => window.__ui16Gestures.push({
            type: a.type,
            dx: a.dx,
            vx: a.vx,
            scaleFactor: a.scaleFactor,
            t: Math.round(performance.now())
        }));
    });

    // Wait a few animation frames so initial terrain chunk paint settles before dragFlick
    await page.evaluate(() => new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }));
    await page.waitForTimeout(300);

    const cdp = await context.newCDPSession(page);
    const getCam = () => page.evaluate(() => {
        const c = window.game.sceneManager.current.services.camera;
        return { x: c.x, y: c.y, scale: c.scale, fx: c.flickVelocity?.x || 0, fy: c.flickVelocity?.y || 0 };
    });

    // 1. 1-finger drag + flick
    const cam0 = await getCam();
    const dragT0 = await page.evaluate(() => Math.round(performance.now()));
    await touchDrag(cdp, page, 500, 175, 340, 175, { steps: 5, stepMs: 12 });
    const camAfterDrag = await getCam();
    await page.waitForTimeout(260);
    const camAfterFlick = await getCam();
    checks.dragFlick = {
        dragDeltaX: Number((camAfterDrag.x - cam0.x).toFixed(1)),
        flickExtraX: Number((camAfterFlick.x - camAfterDrag.x).toFixed(1)),
        gestures: await page.evaluate((t0) => window.__ui16Gestures.map((g) => ({ ...g, dt: g.t - t0 })), dragT0),
        cmdsIssued: await page.evaluate(() => window.__ui16Cmds.length)
    };
    if (!(checks.dragFlick.dragDeltaX > 60)) failures.push(`1-finger drag did not pan camera 1:1 (${checks.dragFlick.dragDeltaX})`);
    if (!(checks.dragFlick.flickExtraX > 5)) failures.push(`flick did not glide after release (${checks.dragFlick.flickExtraX})`);
    if (checks.dragFlick.cmdsIssued !== 0) failures.push(`drag/flick issued ${checks.dragFlick.cmdsIssued} commands`);

    // 2. 2-finger smooth pinch-pan
    const beforePinch = await getCam();
    await page.evaluate(() => { window.__ui16Gestures.length = 0; window.__ui16Cmds.length = 0; });
    await touchPinch(cdp, page, 430, 180, 60, 130, 6);
    const afterPinch = await getCam();
    const pinchCmds = await page.evaluate(() => window.__ui16Cmds.length);
    checks.pinch = {
        beforeScale: Number(beforePinch.scale.toFixed(4)),
        afterScale: Number(afterPinch.scale.toFixed(4)),
        cmdsIssued: pinchCmds
    };
    if (!(afterPinch.scale > beforePinch.scale * 1.15)) {
        failures.push(`pinch did not zoom smoothly (${beforePinch.scale} -> ${afterPinch.scale})`);
    }
    if (pinchCmds !== 0) failures.push(`pinch issued ${pinchCmds} unit commands`);
    if (outDir) await page.screenshot({ path: join(outDir, "ui16-after-pinch.png") });

    // Locate an open passable block near the player's base for steps 3-6 (no setTerrain mutation!)
    const arena = await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        const cam = scene.services.camera;
        cam.zoom(1);
        cam.stopFlick();
        const ts = scene.tileMap.tileSize || 48;
        const getComp = (entity, name) => [...entity.components.values()].find((c) => c.constructor?.name === name) || null;
        let baseTx = Math.floor(scene.tileMap.width / 2);
        let baseTy = Math.floor(scene.tileMap.height / 2);
        for (const e of scene.world.entities) {
            if (!e.active) continue;
            const b = getComp(e, "BuildingComponent");
            const t = getComp(e, "TransformComponent");
            if (b && t && (b.playerId === scene.playerId || b.faction === scene.playerId)) {
                baseTx = Math.floor(t.x / ts);
                baseTy = Math.floor(t.y / ts);
                break;
            }
        }
        let originTx = baseTx;
        let originTy = baseTy;
        outer: for (let r = 0; r < 18; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
                    const tx = baseTx + dx;
                    const ty = baseTy + dy;
                    if (tx < 6 || ty < 6 || tx + 10 >= scene.tileMap.width - 6 || ty + 8 >= scene.tileMap.height - 6) continue;
                    let ok = true;
                    for (let oy = 0; oy < 7 && ok; oy++) {
                        for (let ox = 0; ox < 10 && ok; ox++) {
                            if (!scene.tileMap.isPassable(tx + ox, ty + oy, "tracked", { ignoreOccupancy: true })) ok = false;
                            if (scene.tileMap.getTerrain?.(tx + ox, ty + oy) === "crystal") ok = false;
                        }
                    }
                    if (ok) { originTx = tx; originTy = ty; break outer; }
                }
            }
        }
        const ax = (originTx + 5) * ts;
        const ay = (originTy + 3.5) * ts;
        cam.centerOn(ax, ay);
        cam.setPosition(cam.targetX, cam.targetY);
        cam.updateStagePosition();
        scene.selectionSystem.clearSelection();
        scene.baseControls?.closeCard?.();
        scene.baseControls?.refresh?.();

        const own = scene.playerId;
        const enemySide = scene.match?.players?.find((p) => p.id !== own)?.id ?? (own === "factionA" ? "factionB" : "factionA");
        const fighter = scene.entityFactory.createUnit("main-tank", ax - 90, ay - 20, own);
        const toScreen = (wx, wy) => ({ x: (wx - cam.x) * cam.scale, y: (wy - cam.y) * cam.scale });
        const fPos = getComp(fighter, "TransformComponent");
        window.__ui16Cmds.length = 0;
        window.__ui16Gestures.length = 0;
        return {
            originTx, originTy, ax, ay, ts, own, enemySide,
            fighterId: fighter.id,
            fighter: toScreen(fPos.x, fPos.y),
            ground: toScreen(ax - 10, ay + 25),
            attackGround: toScreen(ax + 15, ay + 30)
        };
    });

    // 3. Pick 1 (off-center by +14 px, inside 44 px padded target) + move on empty ground (keeps selection)
    await touchTap(cdp, page, arena.fighter.x + 14, arena.fighter.y);
    const pickedOne = await page.evaluate((id) => ({
        ids: [...window.game.sceneManager.current.selectionSystem.selectedEntities].map((e) => e.id),
        target: id,
        gestures: window.__ui16Gestures.slice()
    }), arena.fighterId);
    checks.pickOne = pickedOne;
    if (!pickedOne.ids.includes(arena.fighterId)) failures.push(`off-center tap failed to pick fighter ${arena.fighterId}: ${JSON.stringify(pickedOne.ids)}`);

    await page.evaluate(() => { window.__ui16Cmds.length = 0; });
    await touchTap(cdp, page, arena.ground.x, arena.ground.y);
    const afterMove = await page.evaluate(() => ({
        selected: [...window.game.sceneManager.current.selectionSystem.selectedEntities].map((e) => e.id),
        lastCmd: window.__ui16Cmds.at(-1) || null
    }));
    checks.move = afterMove;
    if (afterMove.lastCmd?.type !== "move") failures.push(`empty-ground tap did not enqueue move: ${JSON.stringify(afterMove.lastCmd)}`);
    if (!afterMove.selected.includes(arena.fighterId)) failures.push("empty-ground tap deselected fighter");

    // 4. Attack (spawn an unarmed enemy harvester 150 px right, tap +18 px off-center)
    const enemyInfo = await page.evaluate(({ ax, ay, enemySide }) => {
        const scene = window.game.sceneManager.current;
        const cam = scene.services.camera;
        const getComp = (e, name) => [...e.components.values()].find((c) => c.constructor?.name === name) || null;
        const enemy = scene.entityFactory.createUnit("harvester", ax + 60, ay - 20, enemySide);
        const ePos = getComp(enemy, "TransformComponent");
        window.__ui16Cmds.length = 0;
        return { id: enemy.id, x: (ePos.x - cam.x) * cam.scale, y: (ePos.y - cam.y) * cam.scale };
    }, arena);
    await touchTap(cdp, page, enemyInfo.x + 18, enemyInfo.y);
    const afterAttack = await page.evaluate(() => ({
        lastCmd: window.__ui16Cmds.at(-1) || null,
        selected: [...window.game.sceneManager.current.selectionSystem.selectedEntities].map((e) => e.id)
    }));
    checks.attack = afterAttack;
    if (afterAttack.lastCmd?.type !== "attack" || afterAttack.lastCmd?.payload?.targetId !== enemyInfo.id) {
        failures.push(`off-center enemy tap did not enqueue attack on ${enemyInfo.id}: ${JSON.stringify(afterAttack.lastCmd)}`);
    }

    // 5. Attack-move via card + UI79 bar (2 Jan 2027 bug check + zero overlap with #base-panel)
    await page.locator("#order-attack-move-btn").tap();
    await page.waitForTimeout(150);
    const barDuringAttackMove = await page.evaluate(() => {
        const bar = document.getElementById("match-task-bar");
        const panel = document.getElementById("base-panel");
        const br = bar && !bar.hidden ? bar.getBoundingClientRect() : null;
        const pr = panel && !panel.hidden ? panel.getBoundingClientRect() : null;
        return {
            barVisible: Boolean(br),
            barRect: br ? { left: Math.round(br.left), right: Math.round(br.right), top: Math.round(br.top), bottom: Math.round(br.bottom) } : null,
            panelRect: pr ? { left: Math.round(pr.left), right: Math.round(pr.right), top: Math.round(pr.top), bottom: Math.round(pr.bottom) } : null,
            selected: [...window.game.sceneManager.current.selectionSystem.selectedEntities].map((e) => e.id)
        };
    });
    if (outDir) await page.screenshot({ path: join(outDir, "ui16-attack-move.png") });
    await page.evaluate(() => { window.__ui16Cmds.length = 0; });
    await touchTap(cdp, page, arena.attackGround.x, arena.attackGround.y);
    const afterAttackMove = await page.evaluate(() => ({
        lastCmd: window.__ui16Cmds.at(-1) || null,
        selected: [...window.game.sceneManager.current.selectionSystem.selectedEntities].map((e) => e.id)
    }));
    checks.attackMove = { barDuringAttackMove, afterAttackMove };
    if (!barDuringAttackMove.selected.includes(arena.fighterId)) failures.push("Attack button dropped selected fighter");
    if (!barDuringAttackMove.barVisible) failures.push("#match-task-bar not visible during attack-move");
    if (barDuringAttackMove.barRect && barDuringAttackMove.panelRect && barDuringAttackMove.barRect.right > barDuringAttackMove.panelRect.left + 1) {
        failures.push(`#match-task-bar overlaps #base-panel: bar.right=${barDuringAttackMove.barRect.right} > panel.left=${barDuringAttackMove.panelRect.left}`);
    }
    if (afterAttackMove.lastCmd?.type !== "attack" || !Number.isFinite(afterAttackMove.lastCmd?.payload?.x) || afterAttackMove.lastCmd?.payload?.targetId) {
        failures.push(`Attack-move tap did not enqueue ground attack command: ${JSON.stringify(afterAttackMove.lastCmd)}`);
    }
    if (!afterAttackMove.selected.includes(arena.fighterId)) failures.push("Attack-move tap deselected fighter");

    // 6. Stop
    await page.evaluate(() => { window.__ui16Cmds.length = 0; });
    await page.locator("#order-stop-btn").tap();
    await page.waitForTimeout(120);
    const afterStop = await page.evaluate(() => window.__ui16Cmds.at(-1) || null);
    checks.stop = afterStop;
    if (afterStop?.type !== "stop") failures.push(`Stop button did not enqueue stop: ${JSON.stringify(afterStop)}`);

    // 7. Harvest (reuse a real crystal tile from economy.crystalNodesByTile)
    const harvSetup = await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        const cam = scene.services.camera;
        const ts = scene.tileMap.tileSize || 48;
        const w = scene.tileMap.width;
        let cTx = -1;
        let cTy = -1;
        if (scene.economy?.crystalNodesByTile) {
            for (const [key, node] of scene.economy.crystalNodesByTile.entries()) {
                if (node?.canHarvest?.() !== false) {
                    const tx = key % w;
                    const ty = Math.floor(key / w);
                    if (tx > 5 && ty > 5 && tx < w - 5 && ty < scene.tileMap.height - 5) {
                        cTx = tx;
                        cTy = ty;
                        break;
                    }
                }
            }
        }
        if (cTx < 0) return { missingCrystal: true };
        let hTx = cTx - 1;
        let hTy = cTy;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [0, 2]]) {
            if (scene.tileMap.isPassable(cTx + dx, cTy + dy, "wheeled", { ignoreOccupancy: true })) {
                hTx = cTx + dx;
                hTy = cTy + dy;
                break;
            }
        }
        const cx = (cTx + 0.5) * ts;
        const cy = (cTy + 0.5) * ts;
        cam.zoom(1);
        cam.stopFlick();
        cam.centerOn(cx, cy);
        cam.setPosition(cam.targetX, cam.targetY);
        cam.updateStagePosition();
        const harv = scene.entityFactory.createUnit("harvester", (hTx + 0.5) * ts, (hTy + 0.5) * ts, scene.playerId);
        scene.selectionSystem.selectOnly([harv]);
        scene.baseControls?.refresh?.();
        window.__ui16Cmds.length = 0;
        return {
            harvId: harv.id,
            crystal: { x: (cx - cam.x) * cam.scale, y: (cy - cam.y) * cam.scale }
        };
    });
    if (harvSetup.missingCrystal) {
        failures.push("No crystal tile found in economy.crystalNodesByTile");
    } else {
        await touchTap(cdp, page, harvSetup.crystal.x, harvSetup.crystal.y);
        const afterHarvest = await page.evaluate(() => window.__ui16Cmds.at(-1) || null);
        checks.harvest = afterHarvest;
        if (afterHarvest?.type !== "harvest") {
            failures.push(`tapping crystal with harvester did not enqueue harvest: ${JSON.stringify(afterHarvest)}`);
        } else if (afterHarvest?.payload?.targetId === harvSetup.harvId) {
            failures.push(`harvest command targeted harvester itself (${harvSetup.harvId})`);
        }
    }

    // 8. Pick 10 via hold 450 ms + drag box, plus Army & Box buttons (fresh cluster in clear viewport)
    const packIds = await page.evaluate(({ ax, ay, own }) => {
        const scene = window.game.sceneManager.current;
        const cam = scene.services.camera;
        cam.zoom(1);
        cam.stopFlick();
        cam.centerOn(ax, ay);
        cam.setPosition(cam.targetX, cam.targetY);
        cam.updateStagePosition();
        scene.selectionSystem.clearSelection();
        scene.baseControls?.closeCard?.();
        scene.baseControls?.refresh?.();
        const ids = [];
        for (let i = 0; i < 10; i++) {
            const col = i % 5;
            const row = Math.floor(i / 5);
            const u = scene.entityFactory.createUnit("main-tank", ax - 110 + col * 48, ay - 35 + row * 48, own);
            if (u) {
                const cmd = [...u.components.values()].find((c) => c.constructor?.name === "CommandComponent");
                if (cmd) cmd.stance = "hold";
                ids.push(u.id);
            }
        }
        return ids;
    }, arena);
    const livePackBox = () => page.evaluate((ids) => {
        const scene = window.game.sceneManager.current;
        const cam = scene.services.camera;
        const getComp = (e, name) => [...e.components.values()].find((c) => c.constructor?.name === name) || null;
        const pts = ids.map((id) => scene.world.getEntityById(id)).filter(Boolean).map((e) => {
            const tr = getComp(e, "TransformComponent");
            return { x: (tr.x - cam.x) * cam.scale, y: (tr.y - cam.y) * cam.scale };
        });
        return {
            x0: Math.max(8, Math.min(...pts.map((p) => p.x)) - 52),
            y0: Math.max(54, Math.min(...pts.map((p) => p.y)) - 52),
            x1: Math.min(840, Math.max(...pts.map((p) => p.x)) + 52),
            y1: Math.min(300, Math.max(...pts.map((p) => p.y)) + 52)
        };
    }, packIds);

    const holdBox = await livePackBox();
    await touchDrag(cdp, page, holdBox.x0, holdBox.y0, holdBox.x1, holdBox.y1, {
        steps: 6,
        stepMs: 20,
        holdBeforeMs: 450
    });
    await page.waitForTimeout(150);
    const boxCount = await page.evaluate(() => window.game.sceneManager.current.selectionSystem.selectedEntities.size);
    checks.holdBoxSelected = { selected: boxCount, target: packIds.length, box: holdBox };
    if (outDir) await page.screenshot({ path: join(outDir, "ui16-after-box10.png") });
    if (boxCount < 10) failures.push(`hold-box selected only ${boxCount} units (expected >= 10)`);

    checks.errorOverlay = await page.evaluate(() => document.getElementById("secure-error-overlay")?.textContent?.trim() || null);
    if (checks.errorOverlay) failures.push(`secure-error-overlay visible: ${checks.errorOverlay}`);

    const hasStripButtons = await page.evaluate(() => Boolean(document.getElementById("strip-army-btn") && document.getElementById("strip-box-btn")));
    if (!hasStripButtons) {
        failures.push("#strip-army-btn or #strip-box-btn missing");
    } else if (!checks.errorOverlay) {
        await page.locator("#strip-army-btn").tap({ timeout: 5000 });
        await page.waitForTimeout(120);
        checks.armyBtnCount = await page.evaluate(() => window.game.sceneManager.current.selectionSystem.selectedEntities.size);
        if (!(checks.armyBtnCount >= 10)) failures.push(`Army button selected only ${checks.armyBtnCount}`);

        await page.evaluate(() => {
            window.game.sceneManager.current.selectionSystem.clearSelection();
            window.game.sceneManager.current.baseControls?.closeCard?.();
            window.game.sceneManager.current.baseControls?.refresh?.();
            window.__ui16Gestures.length = 0;
        });
        const armedBox = await livePackBox();
        await page.locator("#strip-box-btn").tap({ timeout: 5000 });
        await page.waitForTimeout(80);
        await touchDrag(cdp, page, armedBox.x0, armedBox.y0, armedBox.x1, armedBox.y1, { steps: 5, stepMs: 14 });
        await page.waitForTimeout(120);
        checks.boxBtn = await page.evaluate(() => ({
            count: window.game.sceneManager.current.selectionSystem.selectedEntities.size,
            gestures: window.__ui16Gestures.slice()
        }));
        if (!(checks.boxBtn.count >= 10)) failures.push(`Box button drag selected only ${checks.boxBtn.count}`);
    }

    // 9. Minimap (#game-minimap) touch tap + drag clear of bottom-right 48x48 #radar-expand-btn
    const mmCount = await page.locator("#game-minimap").count();
    const mmBox = mmCount > 0 ? await page.locator("#game-minimap").boundingBox() : null;
    if (mmBox) {
        const cmdBefore = await page.evaluate(() => window.__ui16Cmds.length);
        const camBefore = await getCam();
        await touchTap(cdp, page, mmBox.x + mmBox.width * 0.2, mmBox.y + mmBox.height * 0.2);
        await touchDrag(cdp, page, mmBox.x + mmBox.width * 0.2, mmBox.y + mmBox.height * 0.2, mmBox.x + mmBox.width * 0.45, mmBox.y + mmBox.height * 0.45, { steps: 4, stepMs: 20 });
        await page.waitForTimeout(150);
        const camAfter = await getCam();
        const cmdAfter = await page.evaluate(() => window.__ui16Cmds.length);
        checks.minimap = {
            movedDist: Number(Math.hypot(camAfter.x - camBefore.x, camAfter.y - camBefore.y).toFixed(1)),
            cmdsIssued: cmdAfter - cmdBefore
        };
        if (!(checks.minimap.movedDist > 20)) failures.push(`minimap touch did not pan camera (${checks.minimap.movedDist})`);
        if (checks.minimap.cmdsIssued !== 0) failures.push(`minimap touch issued ${checks.minimap.cmdsIssued} unit commands`);
    } else {
        failures.push("#game-minimap not visible after reveal on");
    }

    await context.close();
} finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
}

if (errors.length) failures.push(`runtime errors: ${errors.join("; ")}`);
const ok = failures.length === 0;
console.log(JSON.stringify({ result: ok ? "pass" : "fail", viewport: `${vw}x${vh}`, checks, failures }, null, 2));
process.exitCode = ok ? 0 : 1;
