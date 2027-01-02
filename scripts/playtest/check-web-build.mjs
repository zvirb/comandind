#!/usr/bin/env node
/**
 * Plays dist-web/ (`npm run build:web`) the way a friend gets it: from a folder of a web server.
 *   node scripts/playtest/check-web-build.mjs [--out <folder for pictures>] [--browser <path>]
 * Refuses a few files the first time, as a busy web server does, and resizes the window while the game loads; opens the menu, starts a match, saves a problem report and reads it back,
 * then starts the first campaign mission.
 * Exit code 1 when a file is missing, the game logs an error or a step fails.
 */
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { parseArgs } from "util";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, "../../dist-web");
const { values } = parseArgs({ options: { out: { type: "string" }, browser: { type: "string" } } });
const out = values.out || fs.mkdtempSync(path.join(os.tmpdir(), "web-build-"));
fs.mkdirSync(out, { recursive: true });
const FOLDER = "/some/folder/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".css": "text/css", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".webm": "video/webm", ".mp4": "video/mp4", ".woff2": "font/woff2" };
const TEXT = "Test report: </script> the tank stopped at the bridge.";

if (!fs.existsSync(path.join(site, "index.html"))) {
    console.error("There is no dist-web/. Run: npm run build:web");
    process.exit(2);
}
const problems = [];
const refuse = [/\/atlases\/manifest\.json$/, /\/atlases\/units-a-[^/]+\.webp$/, /\/data\/units\.json$/]; // each once
const server = http.createServer((request, response) => {
    const asked = decodeURIComponent(new URL(request.url, "http://x").pathname);
    const file = path.join(site, asked.slice(FOLDER.length) || "index.html");
    if (asked.startsWith(FOLDER) && file.startsWith(site) && fs.existsSync(file)) {
        const busy = refuse.findIndex((pattern) => pattern.test(asked));
        if (busy >= 0) {
            refuse.splice(busy, 1);
            response.writeHead(503).end();
            return;
        }
        response.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }).end(fs.readFileSync(file));
        return;
    }
    if (asked !== "/favicon.ico") problems.push(`missing file: ${asked}`);
    response.writeHead(404).end();
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));

const browser = await chromium.launch({
    ...(values.browser ? { executablePath: values.browser } : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
});
const WINDOW = { width: 1280, height: 720 };
const page = await browser.newPage({ viewport: { width: 640, height: 700 }, acceptDownloads: true });
let resized = null;
await page.route("**/assets/data/**", async (route) => {
    resized ||= page.setViewportSize(WINDOW); // the canvas exists by now, the menu doesn't
    await resized;
    await route.continue();
});
page.on("pageerror", (error) => problems.push(`error: ${error}`));
page.on("console", (message) => {
    // A missing file is already noted by the server, with its name
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) problems.push(`error: ${message.text()}`);
});
const click = (name) => page.getByRole("button", { name, exact: true }).click({ timeout: 60000 });
const picture = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });
try {
    const address = `http://127.0.0.1:${server.address().port}${FOLDER}?seed=1`;
    await page.goto(address);
    await page.getByRole("button", { name: "Skirmish", exact: true }).waitFor({ timeout: 60000 });
    await picture("menu");
    await click("Skirmish");
    await click("Start match");
    await page.locator("#report-problem-btn").waitFor({ timeout: 120000 });
    await page.waitForTimeout(3000);
    await picture("match");
    if (refuse.length) problems.push(`never asked for: ${refuse.join(", ")}`);
    const canvas = await page.locator("#game-container > canvas").first().boundingBox();
    if (canvas.width !== WINDOW.width || canvas.height !== WINDOW.height) problems.push(`the game fills ${canvas.width} x ${canvas.height} of a ${WINDOW.width} x ${WINDOW.height} window`);
    await click("Report a problem");
    await page.locator("#problem-report textarea").fill(TEXT);
    await picture("report");
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), click("Save report")]);
    const file = path.join(out, "report.html");
    await download.saveAs(file);
    await click("Close");
    const report = JSON.parse(execFileSync(process.execPath, [path.join(here, "read-report.mjs"), file, path.join(out, "report")], { encoding: "utf8", maxBuffer: 1 << 26 }));
    const { version } = JSON.parse(fs.readFileSync(path.join(site, "version.json"), "utf8"));
    if (report.text !== TEXT || report.version !== version || report.scene !== "game") problems.push("the report does not hold what was written");
    for (const name of ["picture-1.jpg", "match.json"]) if (!report.files.some((f) => f.endsWith(name))) problems.push(`the report has no ${name}`);
    await page.goto(address);
    await click("Campaign");
    await click("Start campaign");
    // The opening, and the scene before the first mission
    const story = page.locator(".cutscene");
    for (const title of ["The night it fell", "The red ring"]) {
        await story.filter({ hasText: title }).waitFor({ timeout: 30000 });
        await page.keyboard.press("Escape");
    }
    await page.locator("#report-problem-btn").waitFor({ timeout: 120000 });
    await page.waitForTimeout(3000);
    await picture("campaign");
    console.log(JSON.stringify({ version, reportKB: Math.round(fs.statSync(file).size / 1024), pictures: out }));
} catch (error) {
    problems.push(`failed: ${error.message.split("\n")[0]}`);
    await picture("failed").catch(() => {});
}
await browser.close();
server.close();
problems.forEach((problem) => console.error(problem));
console.log(problems.length === 0 ? "PASS" : "FAIL");
process.exitCode = problems.length === 0 ? 0 : 1;
