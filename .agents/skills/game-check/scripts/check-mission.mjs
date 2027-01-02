#!/usr/bin/env node
// Plays a campaign mission from start to end in a real headless browser with the
// orders of its player in tests/helpers, and takes pictures on the way.
// It runs Vite's own server, so that the player and the game share one set of modules.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const GL_ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const HELP = `Usage: node .agents/skills/game-check/scripts/check-mission.mjs --out <folder> [options]
  --campaign un|front|geneva   default un
  --mission 1..4               default 1
  --difficulty easy|normal|hard|brutal
  --player <module>            plays it, default /tests/helpers/play<Campaign><n>.js: playSteadily()
  --keep-base <file>           when it is won, write down what comes along into the next mission
  --base <file>                start with what such a file holds
  --idle                       nobody plays: shows how the mission is lost
  --shots 5,300,600            seconds of play at which to take a picture; the end is always taken
  --look 62,63 [--zoom 0.5]    tile in the middle of every picture, else the player's own view;
                               several places: 62,63;98,34
  --reload 400                 save at this second, open a new page and go on from the save
  --max 1500                   give up after so many seconds of play
  --reveal                     pictures without fog
  --size 1280x720  --touch`;

const { values: o } = parseArgs({
    options: {
        out: { type: "string" }, campaign: { type: "string", default: "un" }, mission: { type: "string", default: "1" },
        difficulty: { type: "string", default: "easy" }, player: { type: "string" }, base: { type: "string" }, "keep-base": { type: "string" }, idle: { type: "boolean" },
        shots: { type: "string", default: "5" }, look: { type: "string" }, zoom: { type: "string" }, reload: { type: "string" },
        max: { type: "string", default: "1500" }, size: { type: "string", default: "1280x720" }, touch: { type: "boolean" }, reveal: { type: "boolean" },
        help: { type: "boolean" }
    }
});
if (o.help || !o.out) {
    console.log(HELP);
    process.exit(o.help ? 0 : 2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const out = resolve(o.out);
mkdirSync(out, { recursive: true });
const require = createRequire(join(root, "package.json"));
const { chromium } = require("playwright");
const { createServer } = await import("vite");

process.chdir(root);
const hmrPort = 25000 + (process.pid % 20000); // two runs side by side must not share it
const server = await createServer({ root, logLevel: "error", server: { port: 0, strictPort: false, open: false, hmr: { port: hmrPort, clientPort: hmrPort }, watch: null } });
await server.listen();
const origin = `http://localhost:${server.httpServer.address().port}`;
const launchOptions = { headless: true, args: GL_ARGS };
const browser = await chromium.launch(launchOptions).catch(() => chromium.launch({ ...launchOptions, executablePath: "/opt/pw-browsers/chromium" }));
const [width, height] = o.size.split("x").map(Number);
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: Boolean(o.touch), isMobile: Boolean(o.touch) });
const errors = [];
const script = o.player ?? `/tests/helpers/play${o.campaign[0].toUpperCase()}${o.campaign.slice(1)}${o.mission}.js`;

async function open() {
    const page = await context.newPage();
    page.setDefaultTimeout(180_000);
    page.on("dialog", (dialog) => dialog.accept().catch(() => {}));
    page.on("pageerror", (error) => errors.push(`page: ${error.message}`));
    page.on("console", (message) => {
        if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) errors.push(`console: ${message.text().slice(0, 300)}`);
    });
    await page.goto(`${origin}/?debug=1`, { waitUntil: "load" });
    await waitForScene(page, "menu");
    await page.evaluate(() => {
        for (const node of document.querySelectorAll("body > *")) {
            if (/Navigation Settings|Secure Error Handling Active/.test(node.textContent) && node.textContent.length < 400) node.remove();
        }
    });
    await page.addStyleTag({ content: "#debug-performance, :has(> #debug-performance):not(body) { display: none !important; }" });
    return page;
}

const waitForScene = (page, name) => page.waitForFunction((wanted) => {
    const scenes = window.game?.isInitialized && window.game.sceneManager;
    return scenes && scenes.currentName === wanted && !scenes.transitioning;
}, name);

/** From here on the clock only runs when this script plays. */
async function takeOver(page, idle) {
    await page.evaluate(async ({ script: file, idle: nobody }) => {
        const { MissionHands } = await import("/tests/helpers/missionHands.js");
        const scene = window.game.sceneManager.current;
        const step = scene.update.bind(scene);
        window.hands = new MissionHands(scene, { watchEnd: true });
        window.hands.step = step;
        scene.update = () => {};
        scene.setPerformanceMonitorVisible?.(false);
        window.play = nobody ? null : (await import(file)).playSteadily();
    }, { script, idle });
}

/** Play until this second; true when the mission is over. */
async function playUntil(page, second) {
    for (;;) {
        const state = await page.evaluate((until) => {
            const { hands } = window;
            hands.scene.update = hands.step;
            const from = performance.now();
            while (hands.seconds < until && performance.now() - from < 4000) {
                if (hands.run(1, { play: window.play, until: (p) => p.runtime.awaitingFinishChoice })) break;
            }
            hands.scene.update = () => {};
            return { seconds: hands.seconds, over: hands.ended ?? (hands.runtime.awaitingFinishChoice ? { outcome: "won" } : null) };
        }, second);
        if (state.over || state.seconds >= second) return state;
    }
}

/** A picture of each place that --look names, or of what the player sees. */
async function shot(page, name) {
    const places = o.look ? o.look.split(";").map((place) => place.split(",").map(Number)) : [null];
    for (const [i, place] of places.entries()) {
        await page.evaluate(({ at, zoom, reveal }) => {
            const { scene } = window.hands;
            const { camera } = scene.services;
            scene.match.revealMap = reveal;
            if (zoom) camera.zoomToPoint(zoom, camera.screenWidth / 2, camera.screenHeight / 2);
            if (at) camera.centerOn((at[0] + 0.5) * 48, (at[1] + 0.5) * 48);
        }, { at: place, zoom: Number(o.zoom) || null, reveal: Boolean(o.reveal) });
        await page.waitForTimeout(1500);
        await page.screenshot({ path: join(out, `${name}${places.length > 1 ? `-${i + 1}` : ""}.png`) });
    }
}

let result = null;
try {
    let page = await open();
    await page.evaluate(({ campaignId, missionNumber, difficulty, carryOver }) => import("/src/campaign/campaignStore.js").then(({ buildCampaignLaunchParams }) => {
        const { game } = window;
        const rules = game.gameData?.rules ?? game.services?.gameData?.rules;
        return game.sceneManager.change("loading", buildCampaignLaunchParams({ campaignId, missionNumber, difficulty, carryOver, rules }));
    }), { campaignId: o.campaign, missionNumber: Number(o.mission), difficulty: o.difficulty, carryOver: o.base ? readFileSync(o.base, "utf8") : null });
    await waitForScene(page, "game");
    await takeOver(page, Boolean(o.idle));
    const name = `${o.campaign}${o.mission}-${o.difficulty}${o.idle ? "-idle" : ""}`;
    const stops = [...o.shots.split(",").map(Number).map((at) => ({ at, shoot: true })), ...(o.reload ? [{ at: Number(o.reload) }] : []), { at: Number(o.max) }].sort((a, b) => a.at - b.at);
    for (const { at, shoot } of stops) {
        result = await playUntil(page, at);
        console.error(`${result.seconds} s played`);
        if (result.over) break;
        if (shoot) await shot(page, `${name}-${String(at).padStart(4, "0")}`);
        else if (o.reload && at === Number(o.reload)) {
            await page.waitForFunction(() => !window.hands.scene.autosaveInFlight);
            const saved = await page.evaluate(async () => {
                const { scene, runtime } = window.hands;
                return (await scene.triggerAutosave("periodic")) ? runtime.elapsedSeconds : null;
            });
            if (saved === null) throw new Error("the match was not saved");
            await page.waitForTimeout(1500); // the campaign's own copy is written in the background
            await page.close();
            page = await open();
            console.error("saved, and opened the game again");
            await page.locator("#mainmenu-continue-btn").click();
            await waitForScene(page, "game");
            await takeOver(page, Boolean(o.idle));
            const loaded = await page.evaluate((seconds) => {
                window.hands.seconds = seconds;
                return window.hands.runtime.elapsedSeconds;
            }, at);
            if (Math.abs(loaded - saved) > 10) throw new Error(`saved at ${saved} s of the mission, but it goes on at ${loaded} s`);
            await shot(page, `${name}-${String(at).padStart(4, "0")}-loaded`);
        }
    }
    await shot(page, `${name}-end`);
    if (o["keep-base"] && result.over?.outcome === "won") {
        writeFileSync(o["keep-base"], await page.evaluate(() => import("/src/campaign/carryOver.js")
            .then(({ serializeCampaignCarryOver }) => serializeCampaignCarryOver(window.hands.scene.captureCarryOver()))));
    }
} catch (error) {
    errors.push(error.message);
}
await browser.close();
await server.close();
console.log(JSON.stringify({ verdict: errors.length ? "fail" : "pass", ...result, errors: [...new Set(errors)].slice(0, 12) }, null, 1));
process.exit(errors.length ? 1 : 0);
