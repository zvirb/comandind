#!/usr/bin/env node
/* eslint-disable no-console -- a tool for the command line */
/**
 * Asks a real model what the player's words mean (LC07): ten ways to say each of the 24 commands. A model is good
 * enough for the game when it gets 9 of 10 right, and answers half of them within 3 seconds.
 *
 *   node scripts/ai/bench-commander.mjs --service ollama --model qwen3.5:9b
 *   MODEL_KEY=... node scripts/ai/bench-commander.mjs --service anthropic --model claude-opus-5-6
 *   node scripts/ai/bench-commander.mjs --service words        the game's own list of words, without a model
 *
 * --per 2 asks only two of the ten, --at-once 4 asks side by side, --endpoint names another Ollama, --wait 180 is
 * patient with a slow computer, --json for all answers. A key comes from MODEL_KEY only, and is never printed. Online services charge for every answer.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { questionFor, readAnswer } from "../../src/ai/commander/answer.js";
import { commandFromWords } from "../../src/ai/commander/keywords.js";
import { askModel, MODEL_SERVICES } from "../../src/ai/commander/modelServices.js";

const text = { type: "string" };
const { values: o } = parseArgs({ options: { service: { ...text, default: "ollama" }, model: text, endpoint: text, per: { ...text, default: "10" }, "at-once": { ...text, default: "1" }, wait: text, json: { type: "boolean", default: false } } });
const WORDINGS = JSON.parse(readFileSync(new URL("./commander-wordings.json", import.meta.url), "utf8"));
/** A commander may fairly read these the other way too. */
const ALSO = { harass_base: ["hit_and_run"], take_ground: ["hold_place"], clear_way: ["take_ground"] };
const TILE = 48;
const report = {
    size: { width: 64, height: 64 }, tileSize: TILE, targets: new Set([77, 78, 80, 81]), wards: new Set([41, 42]),
    text: `Map: 64 by 64 tiles. Time: 12 min.
Your group: 4 line-tank, 2 howitzer, 2 engineer, 2 flak-truck (tank, infantry, artillery, engineers, anti-aircraft guns), health 92%, at 16,48 (south-west).
Own base: 2 power-plant, 1 hq, 1 refinery, around 10,50 (south-west).
Other own units: #41 mine-truck 20,44 100%; #42 line-tank 24,40 35%.
Enemy units in sight (1 tank, 1 artillery): #77 heavy-tank (tank) 34,28; #78 howitzer (artillery) 40,22.
Enemy buildings seen so far: 2, around 50,8 (north-east): #80 gun-turret (shoots) 48,10; #81 refinery 52,7.`
};

const asks = Object.entries(WORDINGS).flatMap(([task, all]) => all.slice(0, Number(o.per)).map((words) => ({ task, words })));
const choice = { service: o.service, endpoint: o.endpoint, model: o.model || MODEL_SERVICES[o.service]?.defaultModel, key: process.env.MODEL_KEY ?? "" };
const results = [];
async function work() {
    for (let next = asks.shift(); next; next = asks.shift()) {
        const from = performance.now();
        let got = null;
        let problem = null;
        try {
            const answer = o.service === "words" ? commandFromWords(next.words, report) : readAnswer(await askModel(choice, questionFor(next.words, report), { timeoutMs: o.wait && Number(o.wait) * 1000 }), report);
            got = answer.order?.task ?? null;
            problem = answer.problem;
        } catch (error) {
            problem = error.reason ?? error.message;
            if (["key", "no_model", "address", "no_answer"].includes(problem)) {
                console.error(`Stopped: ${problem}`);
                process.exit(2);
            }
        }
        const isRight = got === next.task || Boolean(ALSO[next.task]?.includes(got));
        results.push({ ...next, got, problem, isRight, ms: Math.round(performance.now() - from) });
        if (!isRight && !o.json) console.log(`✗ "${next.words}": ${got ?? problem}, not ${next.task}`);
    }
}
await Promise.all(Array.from({ length: Number(o["at-once"]) }, work));

const times = results.map(({ ms }) => ms).sort((a, b) => a - b);
const right = results.filter(({ isRight }) => isRight).length;
const half = times[Math.floor(times.length / 2)];
if (o.json) console.log(JSON.stringify(results, null, 2));
else {
    console.log(`${o.service === "words" ? "known words" : choice.model}: ${right} of ${results.length} right (${Math.round(100 * right / results.length)}%), half within ${(half / 1000).toFixed(1)} s, slowest ${(times.at(-1) / 1000).toFixed(1)} s`);
}
process.exitCode = right >= results.length * 0.9 && (o.service === "words" || half <= 3000) ? 0 : 1;
