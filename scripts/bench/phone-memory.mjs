/**
 * P11 real-browser benchmark and WebGL context-loss recovery check.
 *
 * Serves built `dist/` via `vite preview` and opens a 2-side temperate skirmish
 * at 863x360 (deviceScaleFactor 3) in Playwright Chromium (SwiftShader WebGL)
 * under three profiles:
 *   - before:      pre-P11 phone behavior (Ultra set, DPR 3, AA on, 80 chunks, TF on, uncapped FPS)
 *   - after-phone: phone >4 GB (Low set, DPR 2, AA off, 18 chunks, TF off, 30 FPS cap)
 *   - after-weak:  phone <=4 GB (Very low set, DPR 1.5, AA off, 12 chunks, TF off, 30 FPS cap)
 *
 * Usage:
 *   node scripts/bench/phone-memory.mjs [--shot-dir /tmp/p11-shots]
 */
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const GL_ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const FALLBACK_CHROME = "/opt/ms-playwright/chromium-1255/chrome-linux64/chrome";

function getArg(name) {
    const idx = process.argv.indexOf(`--${name}`);
    return idx >= 0 ? process.argv[idx + 1] ?? null : null;
}

function findFreePort() {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.listen(0, "127.0.0.1", () => {
            const addr = srv.address();
            srv.close(() => resolve(addr.port));
        });
        srv.on("error", reject);
    });
}

function waitForServer(url, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    return new Promise((resolve, reject) => {
        const attempt = async () => {
            try {
                const res = await fetch(url);
                if (res.ok) return resolve();
            } catch {
                // Keep waiting.
            }
            if (Date.now() > deadline) return reject(new Error(`Timed out waiting for ${url}`));
            setTimeout(attempt, 200);
        };
        attempt();
    });
}

function pickChromeExecutable() {
    try {
        const p = chromium.executablePath();
        if (p && fs.existsSync(p)) return p;
    } catch {
        // Fall through to system Playwright cache.
    }
    return fs.existsSync(FALLBACK_CHROME) ? FALLBACK_CHROME : undefined;
}

function startPreviewServer(port) {
    const proc = spawn("npx", ["vite", "preview", "--port", String(port), "--host", "127.0.0.1", "--strictPort"], {
        stdio: ["ignore", "pipe", "pipe"],
        detached: process.platform !== "win32"
    });
    const stop = () => {
        try {
            if (process.platform !== "win32") process.kill(-proc.pid, "SIGTERM");
            else proc.kill("SIGTERM");
        } catch {
            // Already stopped.
        }
    };
    return { proc, stop };
}

async function runScenario(browser, baseUrl, scenario, shotDir) {
    const errors = [];
    const context = await browser.newContext({
        viewport: { width: 863, height: 360 },
        deviceScaleFactor: 3,
        isMobile: scenario.isPhone,
        hasTouch: scenario.isPhone
    });
    const page = await context.newPage();
    await page.route("**/favicon.ico", (route) => route.fulfill({ status: 204, body: "" }));
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });

    await page.addInitScript(({ isPhone, deviceMemory, pictureSet }) => {
        if (typeof deviceMemory === "number") {
            Object.defineProperty(navigator, "deviceMemory", { configurable: true, get: () => deviceMemory });
        }
        const origMM = window.matchMedia.bind(window);
        window.matchMedia = (query) => {
            if (query.includes("pointer: coarse")) {
                return { matches: isPhone, media: query, addEventListener() {}, removeEventListener() {}, onchange: null };
            }
            if (query.includes("pointer: fine")) {
                return { matches: !isPhone, media: query, addEventListener() {}, removeEventListener() {}, onchange: null };
            }
            return origMM(query);
        };
        localStorage.setItem("cit.settings.v1", JSON.stringify({
            controls: { mode: isPhone ? "touch" : "mouse" },
            display: { pictureSet, showFps: true }
        }));
    }, {
        isPhone: scenario.isPhone,
        deviceMemory: scenario.deviceMemory,
        pictureSet: scenario.settingPictureSet
    });

    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Performance.enable");

    let downloadBytes = 0;
    const tfChunks = [];
    cdp.on("Network.loadingFinished", (ev) => {
        downloadBytes += ev.encodedDataLength || 0;
    });
    const notFoundUrls = [];
    cdp.on("Network.responseReceived", (ev) => {
        const url = ev.response?.url || "";
        if (ev.response?.status >= 400) notFoundUrls.push(`${ev.response.status} ${url}`);
        if (/TensorFlow|tfjs|vendor-ml|MLMapQualityEvaluator/i.test(url)) tfChunks.push(url);
    });

    const url = scenario.query ? `${baseUrl}/${scenario.query}` : `${baseUrl}/`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => Boolean(window.game?.isInitialized && window.game?.sceneManager), null, { timeout: 60000 });

    // Optional Skirmish Setup warning screenshot on Phone scenario.
    if (shotDir && scenario.id === "after-phone") {
        await page.evaluate(async () => {
            await window.game.sceneManager.change("setup");
            window.game.sceneManager.current?.stopArrival?.();
            const setup = window.game.sceneManager.current?.screen?.setup;
            if (setup) {
                setup.mapTiles = 384;
                window.game.sceneManager.current.screen.refreshDynamic();
            }
        });
        await page.waitForTimeout(350);
        const startCheck = await page.evaluate(() => {
            const btn = document.querySelector(".skirmish-footer .ui-button--primary");
            btn?.click();
            return {
                foundBtn: Boolean(btn),
                disabled: Boolean(btn?.disabled),
                warning: window.game.sceneManager.current?.screen?.getPhoneSizeWarning?.() ?? null,
                modalExists: Boolean(document.getElementById("skirmish-phone-start-warning"))
            };
        });
        await page.waitForTimeout(250);
        if (!startCheck.modalExists) console.warn("Warning: #skirmish-phone-start-warning did not open:", JSON.stringify(startCheck));
        await page.screenshot({ path: path.join(shotDir, "p11-phone-setup-warning.png") });
        await page.evaluate(() => {
            document.querySelector("#skirmish-phone-start-warning button")?.click();
        });
    }

    // Enter a real 2-side temperate land skirmish through LoadingScene -> GameScene.
    await page.evaluate(async () => {
        await window.game.sceneManager.change("loading", {
            seed: 42,
            biome: "temperate",
            playerCount: 2,
            playerFaction: "factionA",
            players: [
                { id: "factionA", faction: "factionA", team: "1", isAI: false },
                { id: "factionB", faction: "factionB", team: "2", isAI: true, difficulty: "easy" }
            ],
            mapSize: { width: 128, height: 128 }
        });
    });

    await page.waitForFunction(
        () => window.game.sceneManager.currentName === "game" && Boolean(window.game.sceneManager.current?.world),
        null,
        { timeout: 120000 }
    );
    await page.waitForTimeout(1500);

    const picStats = await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        const ai = scene.world.systems.find((s) => typeof s.enableLearning === "boolean");
        return { ...scene.getPictureMemoryStats(), aiEnableLearning: ai?.enableLearning ?? null };
    });

    const perfMetrics = await cdp.send("Performance.getMetrics");
    const metricMap = Object.fromEntries(perfMetrics.metrics.map((m) => [m.name, m.value]));
    const jsHeapMB = Number(((metricMap.JSHeapUsedSize || 0) / 1e6).toFixed(1));
    const totalPageMB = Number((jsHeapMB + picStats.totalMB).toFixed(1));

    if (shotDir && scenario.id === "after-phone") {
        await page.screenshot({ path: path.join(shotDir, "p11-phone-low-863x360.png") });
    }

    // Enable 4x CPU throttling and measure FPS at 50 and 200 units.
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    const measureUnitsFps = async (targetTotal) => {
        await page.evaluate((target) => {
            const scene = window.game.sceneManager.current;
            const cam = scene.services.camera;
            const cx = cam.x + (cam.screenWidth / cam.scale) * 0.5;
            const cy = cam.y + (cam.screenHeight / cam.scale) * 0.5;
            const allUnits = [...scene.world.entities].filter((e) => {
                for (const c of e.components?.values?.() || []) if (c?.unitType) return true;
                return false;
            });
            const needed = Math.max(0, target - allUnits.length);
            const aTypes = ["line-tank", "patrol-car", "containment-rifleman"];
            const bTypes = ["salvaged-tank", "gun-jeep", "militia-fighter"];
            for (let i = 0; i < needed; i++) {
                const isA = i % 2 === 0;
                const side = isA ? "factionA" : "factionB";
                const types = isA ? aTypes : bTypes;
                const col = i % 10;
                const row = Math.floor(i / 10);
                const x = cx + (isA ? -220 : 60) + col * 22;
                const y = cy - 120 + row * 22;
                try {
                    scene.entityFactory.createPlayerUnit(types[i % types.length], x, y, side);
                } catch {
                    // Skip unavailable unit id if any.
                }
            }
        }, targetTotal);

        // Wait 600ms settle then measure actual GameLoop rendered frames over 4s.
        await page.waitForTimeout(600);
        const start = await page.evaluate(() => ({
            frames: window.game.gameLoop.getFrameCount(),
            t: performance.now(),
            units: [...window.game.sceneManager.current.world.entities].filter((e) => {
                for (const c of e.components?.values?.() || []) if (c?.unitType) return true;
                return false;
            }).length
        }));
        await page.waitForTimeout(4000);
        const end = await page.evaluate(() => ({
            frames: window.game.gameLoop.getFrameCount(),
            t: performance.now()
        }));
        const elapsedSec = Math.max(0.001, (end.t - start.t) / 1000);
        return { fps: Number(((end.frames - start.frames) / elapsedSec).toFixed(1)), units: start.units };
    };

    const fps50 = await measureUnitsFps(50);
    const fps200 = await measureUnitsFps(200);

    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

    // Real-match WebGL context-loss recovery test on after-phone.
    let contextRecovery = "skipped";
    if (scenario.testContextLoss) {
        const res = await page.evaluate(async () => {
            const scene = window.game.sceneManager.current;
            const canvas = window.game.application.view;
            const gl = window.game.application.renderer.gl;
            const ext = gl?.getExtension?.("WEBGL_lose_context");
            if (!ext) return { ok: false, reason: "WEBGL_lose_context unavailable" };
            const tickBefore = scene.world.tick;
            const entitiesBefore = scene.world.entities.size;
            ext.loseContext();
            const lossDeadline = Date.now() + 2000;
            while (!(scene.contextLost && scene.match.paused) && Date.now() < lossDeadline) {
                await new Promise((r) => setTimeout(r, 50));
            }
            const pausedOnLoss = Boolean(scene.contextLost && scene.match.paused);
            await new Promise((r) => setTimeout(r, 150));
            ext.restoreContext();
            const deadline = Date.now() + 10000;
            while (scene.contextLost && Date.now() < deadline) {
                await new Promise((r) => setTimeout(r, 100));
            }
            const restored = !scene.contextLost && !scene.match.paused;
            await new Promise((r) => setTimeout(r, 600));
            return {
                ok: pausedOnLoss && restored && scene.world.tick > tickBefore && scene.world.entities.size >= entitiesBefore,
                pausedOnLoss,
                restored,
                tickBefore,
                tickAfter: scene.world.tick,
                entitiesBefore,
                entitiesAfter: scene.world.entities.size,
                canvasW: canvas.width
            };
        });
        contextRecovery = res.ok ? `PASS (tick ${res.tickBefore}->${res.tickAfter}, ${res.entitiesAfter} entities)` : `FAIL (${JSON.stringify(res)})`;
    }

    await context.close();
    return {
        id: scenario.id,
        label: scenario.label,
        pictureSet: picStats.pictureSet,
        dpr: picStats.dpr,
        pagesLoaded: picStats.pagesLoaded,
        downloadMB: Number((downloadBytes / 1e6).toFixed(1)),
        atlasMB: picStats.atlasMB,
        terrainMB: picStats.terrainMB,
        pictureTotalMB: picStats.totalMB,
        jsHeapMB,
        totalPageMB,
        aiEnableLearning: picStats.aiEnableLearning,
        tfLoaded: tfChunks.length > 0,
        tfChunks,
        fps50: fps50.fps,
        fps200: fps200.fps,
        contextRecovery,
        notFoundUrls,
        errors
    };
}

async function main() {
    const shotDir = getArg("shot-dir");
    if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
    const port = await findFreePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const server = startPreviewServer(port);
    let browser = null;
    try {
        await waitForServer(baseUrl);
        const executablePath = pickChromeExecutable();
        browser = await chromium.launch({ headless: true, executablePath, args: GL_ARGS });

        const scenarios = [
            { id: "before", label: "Before (Ultra, DPR 3, AA on, 80 chunks, TF on)", isPhone: false, deviceMemory: 8, settingPictureSet: "ultra", query: "?pictures=ultra" },
            { id: "after-phone", label: "After — Phone >4 GB (Low, DPR 2, AA off, 18 chunks, TF off)", isPhone: true, deviceMemory: 8, settingPictureSet: "auto", query: "", testContextLoss: true },
            { id: "after-weak", label: "After — Weak phone <=4 GB (Very low, DPR 1.5, AA off, 12 chunks, TF off)", isPhone: true, deviceMemory: 4, settingPictureSet: "auto", query: "" }
        ];

        const results = [];
        for (const scenario of scenarios) {
            console.log(`Running scenario: ${scenario.id}...`);
            results.push(await runScenario(browser, baseUrl, scenario, shotDir));
        }

        console.log("\n| Profile | Set | DPR | Pages | Download | Picture mem | JS heap | Page total (heap+pic) | TF loaded | FPS @ 50 (4× CPU) | FPS @ 200 (4× CPU) | Context recovery | Errors |");
        console.log("|---|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---|---:|");
        for (const r of results) {
            console.log(`| ${r.label} | \`${r.pictureSet}\` | ${r.dpr} | ${r.pagesLoaded} | ${r.downloadMB} MB | ${r.pictureTotalMB} MB (${r.atlasMB} atlas + ${r.terrainMB} terrain) | ${r.jsHeapMB} MB | ${r.totalPageMB} MB | ${r.tfLoaded ? "yes" : "no"} | ${r.fps50} | ${r.fps200} | ${r.contextRecovery} | ${r.errors.length} |`);
        }
        console.log("\nJSON:", JSON.stringify(results, null, 2));

        const bad = results.filter((r) => r.errors.length > 0 || (r.contextRecovery !== "skipped" && !r.contextRecovery.startsWith("PASS")));
        if (bad.length > 0) {
            process.exitCode = 1;
        }
    } finally {
        await browser?.close?.().catch(() => {});
        server.stop();
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
