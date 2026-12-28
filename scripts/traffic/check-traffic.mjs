#!/usr/bin/env node
/**
 * Plays long matches between computer players without drawing and counts the
 * units that get stuck (QA27). Prints a table, and writes the figures and a
 * picture of each map with the places into a folder.
 *
 *   npm run check:traffic                        the five matches of the docs
 *   npm run check:traffic -- 4:11:10 2:3:15      players:seed:minutes
 *   npm run check:traffic -- --out <folder>      default: traffic-report
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const at = args.indexOf("--out");
const out = path.resolve(at < 0 ? "traffic-report" : args.splice(at, 2)[1]);
const matches = args.length > 0 ? args : ["4:4:10", "4:11:10", "4:12:10", "2:3:15", "2:9:15"];
fs.mkdirSync(out, { recursive: true });

const play = (match) => new Promise((resolve) => {
    const child = spawn(process.execPath, ["--max-old-space-size=3500", "node_modules/jest/bin/jest.js", "--runInBand", "GameSceneTraffic"], {
        env: { ...process.env, TRAFFIC: match, TRAFFIC_OUT: out }, stdio: ["ignore", "ignore", "pipe"]
    });
    let log = "";
    child.stderr.on("data", (chunk) => { log += chunk; });
    child.on("close", (code) => {
        const [players, seed] = match.split(":");
        const file = path.join(out, `match-${players}-players-seed-${seed}.json`);
        if (code === 0) resolve(JSON.parse(fs.readFileSync(file, "utf8")));
        else {
            console.error(`Match ${match} failed:\n${log}`);
            process.exitCode = 1;
            resolve(null);
        }
    });
});

const waiting = [...matches];
const reports = new Map();
await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length)) }, async () => {
    while (waiting.length > 0) {
        const match = waiting.shift();
        reports.set(match, await play(match));
    }
}));

const played = matches.map((match) => reports.get(match)).filter(Boolean);
console.log("| Players | Seed | Minutes | Times stuck | 30 s or longer | Longest | Unit-seconds lost | In a building | No way on | Gave up |");
console.log("|---|---|---|---|---|---|---|---|---|---|");
for (const { players, seed, minutes, times, long, lost, stuck, inBuilding, noWay, gaveUp } of played) {
    console.log(`| ${[players, seed, minutes, times, long, `${stuck[0]?.seconds ?? 0} s`, lost, inBuilding.length, noWay.length, gaveUp.length].join(" | ")} |`);
}
for (const { players, seed, stuck, inBuilding, gaveUp } of played) {
    for (const [what, list] of [["stuck", stuck], ["in a building", inBuilding], ["gave up", gaveUp]]) {
        for (const one of list.filter(({ seconds }) => seconds >= 30).slice(0, 12)) {
            console.log(`${players} players, seed ${seed}: ${what}: ${one.type} ${one.id} of ${one.side} at ${one.tx},${one.ty}, `
                + `${one.seconds} s from ${one.from} s, order ${one.order}, beside ${one.beside.join(", ") || "nobody"}`);
        }
    }
}
console.log(`\nPictures and figures: ${out}`);
