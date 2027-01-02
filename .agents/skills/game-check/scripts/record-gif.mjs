#!/usr/bin/env node
// Records a short animated GIF from the built game in headless Chromium.
// Captures PNG frames into <out>/frames/ and assembles them with Python Pillow.
import { playTraining } from "./play-training.js";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `record-gif: capture an animated GIF of a live match in headless Chromium.

Usage: node .agents/skills/game-check/scripts/record-gif.mjs --out <file.gif> [options]

Options:
  --out <file.gif>      output GIF path (outside the repo, e.g. /tmp/clip.gif)
  --frames <n>          number of frames to capture (default 18)
  --step-ms <ms>        real delay between frames in ms (default 300)
  --duration-ms <ms>    frame duration inside output GIF in ms (default 180)
  --max-width <px>      resize frames down to this max width for compact GIFs (default 800)
  --tutorial            play all training objectives from the menu through victory
  --setup <js-file>     optional JS file exporting an async fn body evaluated on the game page
  --look <x,y>          centre the camera on tile x,y
  --zoom <n>            camera zoom (0.25 to 4)
  --climate <name>      temperate, desert, winter, or wetland (default temperate)
  --clean-hud           hide ?debug=1 overlays (#navigation-controls, #performance-monitor, #security-notice)
  --cheat <cmd>         repeatable cheat command run before setup/capture
  --seed <number>       map seed (default 1)
  --size <WxH>          viewport size (default 1280x720)
  --touch               emulate a touch mobile browser context (hasTouch, isMobile)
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
            frames: { type: "string", default: "18" },
            "step-ms": { type: "string", default: "300" },
            "duration-ms": { type: "string", default: "180" },
            "max-width": { type: "string", default: "800" },
            tutorial: { type: "boolean" },
            setup: { type: "string" },
            look: { type: "string" },
            zoom: { type: "string" },
            climate: { type: "string", default: "temperate" },
            "clean-hud": { type: "boolean", default: false },
            cheat: { type: "string", multiple: true, default: [] },
            seed: { type: "string", default: "1" },
            size: { type: "string", default: "1280x720" },
            touch: { type: "boolean", default: false },
            root: { type: "string" },
            help: { type: "boolean", default: false }
        }
    });
    const o = parsed.values;
    if (!o.out) throw new Error("--out <file.gif> is required");
    if (!["temperate", "desert", "winter", "wetland"].includes(o.climate)) {
        throw new Error(`--climate must be temperate, desert, winter or wetland, got "${o.climate}"`);
    }
    if (o.zoom !== undefined && !(Number(o.zoom) >= 0.25 && Number(o.zoom) <= 4)) {
        throw new Error(`--zoom must be 0.25 to 4, got "${o.zoom}"`);
    }
    const root = resolve(o.root ?? join(dirname(fileURLToPath(import.meta.url)), "../../../.."));
    const dist = join(root, "dist");
    if (!existsSync(join(dist, "index.html"))) throw new Error("dist/ is missing; run npm run build first");

    const outPath = resolve(o.out);
    const outDir = dirname(outPath);
    const framesDir = join(outDir, "frames");
    rmSync(framesDir, { recursive: true, force: true });
    mkdirSync(framesDir, { recursive: true });

    const [, widthStr, heightStr] = /^(\d+)x(\d+)$/.exec(o.size) || [];
    const width = Number(widthStr || 1280);
    const height = Number(heightStr || 720);
    const frameCount = o.tutorial ? 15 : Math.max(2, Number(o.frames) || 18);
    const stepMs = Math.max(0, Number(o["step-ms"]) || 300);
    const durationMs = Math.max(40, Number(o["duration-ms"]) || 180);
    const maxWidth = Math.max(160, Number(o["max-width"]) || 800);

    const { chromium } = createRequire(join(root, "package.json"))("playwright");
    const browser = await launch(chromium);
    const server = await serve(dist);
    const errors = [];
    try {
        const context = await browser.newContext({
            viewport: { width, height },
            deviceScaleFactor: 1,
            hasTouch: Boolean(o.touch),
            isMobile: Boolean(o.touch)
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

        const url = `http://127.0.0.1:${server.address().port}/${o.tutorial ? "" : "?debug=1"}`;
        await page.goto(url, { waitUntil: "load" });
        await waitForScene(page, "menu");
        await page.evaluate(([mapSeed, mapBiome]) => {
            Object.assign(window.game.sceneManager.current.services, { mapSeed, mapBiome });
        }, [Number(o.seed), o.climate]);
        const press = async (locator) => (o.touch ? locator.tap() : locator.click());
        if (o.tutorial) {
            await press(page.getByRole("button", { name: "Tutorial", exact: true }));
        } else {
            await press(page.getByRole("button", { name: "Skirmish", exact: true }));
            await waitForScene(page, "setup");
            await press(page.getByRole("button", { name: "Start match", exact: true }));
        }
        await waitForScene(page, "game");

        if (o["clean-hud"]) {
            await page.addStyleTag({ content: "#navigation-controls, #performance-monitor, #security-notice { display: none !important; }" });
        }

        if (o.zoom !== undefined) {
            await page.evaluate((z) => {
                const scene = window.game.sceneManager.current;
                const cam = scene.services?.camera;
                if (cam?.zoom) cam.zoom(z);
                else cam?.setScale?.(z);
                cam?.updateStagePosition?.();
            }, Number(o.zoom));
        }

        if (o.look) {
            const [tx, ty] = o.look.split(",").map(Number);
            await page.evaluate(([x, y]) => {
                const scene = window.game.sceneManager.current;
                const { camera } = scene.services;
                const ts = scene.tileMap.tileSize;
                camera.centerOn((x + 0.5) * ts, (y + 0.5) * ts);
                camera.setPosition(camera.targetX, camera.targetY);
                if (camera.bounds) camera.applyBounds();
                camera.updateStagePosition();
            }, [tx, ty]);
        }

        for (const cmd of o.cheat) {
            await page.evaluate((line) => {
                const cheats = window.game.cheatConsole;
                cheats.input.value = line;
                cheats.submit();
            }, cmd);
        }

        const setupCode = o.setup ? readFileSync(resolve(o.setup), "utf8") : "";
        let setupResult = null;
        if (setupCode) {
            setupResult = await page.evaluate(new Function("return (async () => {\n" + setupCode + "\n})();"));
        }

        if (o.tutorial) {
            await page.evaluate(new Function("window.__gifStepHook = (" + playTraining.toString() + ")(window.game.sceneManager.current)"));
        }
        const framePaths = [];
        for (let i = 0; i < frameCount; i++) {
            await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
            const framePath = join(framesDir, `frame-${String(i).padStart(3, "0")}.png`);
            await page.screenshot({ path: framePath });
            framePaths.push(framePath);
            if (i < frameCount - 1 && stepMs > 0) {
                await page.evaluate((step) => {
                    window.__gifStepHook?.(step);
                }, i);
                if (o.tutorial && i === 13) await waitForScene(page, "results");
                await page.waitForTimeout(stepMs);
            }
        }

        const pyCode = [
            "import sys",
            "from PIL import Image",
            "out_path, duration_ms, max_width, *paths = sys.argv[1:]",
            "duration = int(duration_ms)",
            "max_w = int(max_width)",
            "imgs = []",
            "for p in paths:",
            "    im = Image.open(p).convert('RGB')",
            "    if im.width > max_w:",
            "        h = max(1, int(round(im.height * (max_w / im.width))))",
            "        im = im.resize((max_w, h), Image.Resampling.LANCZOS)",
            "    imgs.append(im.convert('P', palette=Image.Palette.ADAPTIVE, colors=128))",
            "imgs[0].save(out_path, save_all=True, append_images=imgs[1:], duration=duration, loop=0, optimize=True)"
        ].join("\n");
        execFileSync("python3", ["-c", pyCode, outPath, String(durationMs), String(maxWidth), ...framePaths], { stdio: "inherit" });

        console.log(JSON.stringify({
            result: errors.length === 0 ? "pass" : "fail",
            gif: outPath,
            frames: framePaths.length,
            bytes: statSync(outPath).size,
            setupResult,
            errors
        }, null, 2));
        process.exitCode = errors.length === 0 ? 0 : 1;
    } finally {
        await browser.close();
        server.closeAllConnections();
        server.close();
    }
}

main().catch((err) => {
    console.error(err.stack || String(err));
    process.exit(2);
});
