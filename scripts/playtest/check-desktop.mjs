#!/usr/bin/env node
/**
 * Plays the installed game (desktop/) the way a friend does.
 *   node scripts/playtest/check-desktop.mjs <the program> [--out <folder for pictures>]
 * Starts the program, starts a match, and starts the program again to see that settings are kept.
 * Exit code 1 when a file is missing, the game logs an error or a step fails.
 */
import fs from "fs";
import os from "os";
import path from "path";
import { parseArgs } from "util";
import { _electron } from "playwright";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: "string" } } });
const out = values.out || fs.mkdtempSync(path.join(os.tmpdir(), "desktop-"));
fs.mkdirSync(out, { recursive: true });
const problems = [];

/** Starts the program, runs the steps in its window and closes it. */
async function play(name, steps) {
    // Windows and Linux test computers have no graphics card; GitHub's Macs have one, and no software drawing to fall back on
    const args = process.platform === "darwin" ? [] : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
    if (process.env.DEBUG_MODE === "d3d-warp") args.length = 0; // DEBUG
    if (process.platform === "linux") args.push("--no-sandbox");
    const program = await _electron.launch({ executablePath: path.resolve(positionals[0]), args, timeout: 120000 });
    const page = await program.firstWindow({ timeout: 120000 });
    // What a stuck game was waiting for: files it asked for and never got, processes that died, memory in use
    const waiting = new Map();
    let received = 0;
    page.on("request", (request) => waiting.set(request, Date.now()));
    page.on("requestfinished", (request) => { waiting.delete(request); received++; });
    page.on("requestfailed", (request) => {
        waiting.delete(request);
        console.log(`${name}: gave up on ${request.url()}: ${request.failure()?.errorText}`);
    });
    await program.evaluate(({ app }) => {
        globalThis.gone = [];
        app.on("child-process-gone", (event, details) => globalThis.gone.push(details));
        app.on("render-process-gone", (event, contents, details) => globalThis.gone.push(details));
    });
    page.on("pageerror", (error) => problems.push(`${name}: ${error}`));
    page.on("console", (message) => { if (message.type() === "error" && !message.location().url.endsWith("/no-such-file.json")) problems.push(`${name}: ${message.text()}`); });
    try {
        await steps(page);
    } catch (error) {
        problems.push(`${name}: ${error.message.split("\n")[0]}`);
        const state = await program.evaluate(({ app }) => ({ gone: globalThis.gone, memory: app.getAppMetrics().map(({ type, memory }) => `${type} ${Math.round(memory.workingSetSize / 1024)} MB`), system: process.getSystemMemoryInfo() }));
        // DEBUG
        console.log(error.message);
        const limit = (promise) => Promise.race([promise, new Promise((r) => setTimeout(r, 15000, "no answer"))]).catch((e) => e.message);
        const cdp = await limit(page.context().newCDPSession(page));
        if (cdp.send) {
            await limit(cdp.send("Performance.enable"));
            const pick = async () => { const m = await limit(cdp.send("Performance.getMetrics")); return m.metrics ? JSON.stringify(Object.fromEntries(m.metrics.filter((x) => /Duration|Timestamp|Nodes|Heap|Process/.test(x.name)).map((x) => [x.name, x.value]))) : m; };
            console.log("metrics", await pick());
            const paused = new Promise((r) => cdp.once("Debugger.paused", r));
            await limit(cdp.send("Debugger.enable"));
            for (let k = 0; k < 3; k++) {
                const next = k === 0 ? paused : new Promise((r) => cdp.once("Debugger.paused", r));
                await limit(cdp.send("Debugger.pause"));
                const at = await limit(next);
                if (!at.callFrames) { console.log("stack", at); break; }
                for (const f of at.callFrames.slice(0, 14)) {
                    const src = await limit(cdp.send("Debugger.getScriptSource", { scriptId: f.location.scriptId }));
                    const line = (src.scriptSource ?? "").split("\n")[f.location.lineNumber] ?? "";
                    console.log("stack", k, f.functionName, f.url.split("/").pop(), f.location.lineNumber, f.location.columnNumber, line.slice(Math.max(0, f.location.columnNumber - 150), f.location.columnNumber + 150));
                }
                await limit(cdp.send("Debugger.resume"));
                await new Promise((r) => setTimeout(r, 1500));
            }
            await limit(cdp.send("Debugger.disable"));
            console.log("metrics", await pick());
        }
        console.log("frames", await limit(page.evaluate(() => new Promise((done) => {
            let n = 0;
            const count = () => { n++; requestAnimationFrame(count); };
            requestAnimationFrame(count);
            setTimeout(() => done(`${n} in 4 s, ${document.visibilityState}, focus ${document.hasFocus()}, screen ${innerWidth}x${innerHeight}`), 4000);
        }))));
        console.log("text", await limit(page.evaluate(() => document.body.innerText.slice(0, 1500))));
        console.log("fetch", await limit(page.evaluate(async () => { const t = performance.now(); const m = await (await fetch("assets/atlases/manifest.json")).json(); const b = await (await fetch("assets/atlases/" + m.pages[0].image)).blob(); const t2 = performance.now(); const i = await createImageBitmap(b); return `${m.pages[0].image} ${b.size} fetched ${t2 - t | 0} ms, decoded ${i.width} ${performance.now() - t2 | 0} ms`; })));
        console.log("open requests", JSON.stringify(await limit(program.evaluate(() => globalThis.openRequests))));
        console.log("workers", page.workers().length, JSON.stringify(await limit(Promise.all(page.workers().map((w) => limit(w.evaluate(() => performance.getEntriesByType("resource").length)))))));
        console.log("windows", JSON.stringify(await limit(program.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.isVisible(), w.isFocused(), w.isMinimized(), w.getBounds()])))));
        const shot = await limit(page.screenshot({ type: "jpeg", quality: 35, scale: "css" }));
        console.log("PICTURE", typeof shot === "string" ? shot : shot.toString("base64"));
        console.log(name, JSON.stringify(state), `${received} files received, waiting for`, [...waiting].map(([request, since]) => `${request.url()} (${Math.round((Date.now() - since) / 1000)} s)`));
    }
    await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 60000 }).catch((error) => problems.push(`${name}: no picture, ${error.message.split("\n")[0]}`));
    // Closes the window as a player does, and answers "Leave" when the game asks about the match
    page.on("dialog", () => {});
    const gone = new Promise((resolve) => program.once("close", resolve));
    const closed = await program.evaluate(({ BrowserWindow, dialog }) => {
        dialog.showMessageBoxSync = () => 0;
        setTimeout(() => BrowserWindow.getAllWindows()[0].close(), 100);
        return true;
    }).then(() => Promise.race([gone.then(() => true), new Promise((resolve) => setTimeout(resolve, 30000, false))]));
    if (!closed) {
        problems.push(`${name}: the window does not close`);
        program.process().kill();
    }
}

for (let round = 0; round < (process.env.DEBUG_ROUNDS ?? 1) && problems.length === 0; round++) await play("match", async (page) => {
    if (process.env.DEBUG_MODE === "low") await page.goto("app://game/?pictures=low"); // DEBUG
    // A menu slides in after the window has filled the screen; a click on a button that still moves goes past it
    const click = async (button) => {
        await page.getByRole("button", { name: button, exact: true }).waitFor({ timeout: 120000 });
        await page.waitForFunction(() => !document.querySelector("[data-arrival]")
            && document.getAnimations().every((animation) => animation.playState !== "running" || animation.effect.getComputedTiming().endTime === Infinity), null, { timeout: 30000 });
        await page.getByRole("button", { name: button, exact: true }).click({ timeout: 30000 });
    };
    await click("Skirmish");
    await click("Start match");
    await page.locator("#report-problem-btn").waitFor({ timeout: 240000 });
    await page.waitForTimeout(3000);
    const missing = await page.evaluate(async () => (await fetch("no-such-file.json")).status);
    if (missing !== 404) problems.push(`a missing file answers ${missing}`);
    const [version] = await page.evaluate(async () => [(await (await fetch("version.json")).json()).version, localStorage.setItem("desktop-check", "kept")]);
    console.log(`version ${version}`);
});
await play("menu", async (page) => {
    await page.getByRole("button", { name: "Skirmish", exact: true }).waitFor({ timeout: 120000 });
    if (await page.evaluate(() => localStorage.getItem("desktop-check")) !== "kept") problems.push("settings are lost when the program closes");
    await page.evaluate(() => localStorage.removeItem("desktop-check"));
});
problems.forEach((problem) => console.error(problem));
console.log(problems.length === 0 ? "PASS" : "FAIL", out);
process.exit(problems.length === 0 ? 0 : 1);
