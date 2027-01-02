// DEBUG, removed before merging: does the page stand still, with and without Playwright watching?
import fs from "fs";
import { spawn } from "child_process";
import { _electron } from "playwright";
const [exe, ...extra] = process.argv.slice(2);
const args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...extra];
for (const how of ["alone", "playwright", "alone", "playwright", "alone", "playwright"]) {
    const file = `${process.cwd()}/beats.json`;
    fs.rmSync(file, { force: true });
    const env = { ...process.env, BEAT: file };
    const closed = how === "alone"
        ? new Promise((r) => spawn(exe, args, { env, stdio: "ignore" }).once("exit", r))
        : _electron.launch({ executablePath: exe, args, env }).then(async (p) => { const end = new Promise((r) => p.once("close", r)); await p.firstWindow(); return end; }).catch((e) => console.log(e.message.split("\n")[0]));
    await Promise.race([closed, new Promise((r) => setTimeout(r, 75000))]);
    if (!fs.existsSync(file)) { console.log("BEATS", how, "no file"); continue; }
    const all = JSON.parse(fs.readFileSync(file) + "") ?? [];
    const beats = all.filter(([, u]) => u.startsWith("/beat") || u.startsWith("beat"));
    const gaps = beats.slice(1).map(([t], i) => [beats[i][0], t - beats[i][0]]).filter(([, g]) => g > 2500);
    console.log("BEATS", how, beats.length, "first", beats[0], "last", beats.at(-1), "gaps (at, ms)", JSON.stringify(gaps), "frames", all.filter(([, u]) => u.includes("frames")).map(([, u]) => u.split("?")[1]).join(" "));
    await new Promise((r) => setTimeout(r, 2000));
}
process.exit(0);
