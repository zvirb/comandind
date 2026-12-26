#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Thin CLI runner for AI08 headless AI vs AI skirmish matches.
 * Usage: node scripts/ai/run-headless.mjs [seed1 seed2 ...]
 */

import fs from "node:fs";
import path from "node:path";
import { runHeadlessBatch } from "../../src/ai/headless/index.js";

const dataDir = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));

const seeds = process.argv.slice(2).map(Number).filter(Number.isFinite);
const chosenSeeds = seeds.length > 0 ? seeds : [101, 202, 303];

const summary = runHeadlessBatch(chosenSeeds, {
    buildOrders: readJson("buildOrders.json"),
    buildingDefs: readJson("buildings.json"),
    unitDefs: readJson("units.json"),
    rules: readJson("rules.json")
});

for (const match of summary.matches) {
    console.log(
        `Seed ${match.seed}: ${match.outcome} (winner=${match.winner || "none"}, ${match.durationSeconds}s, ${match.ticks} ticks)`
    );
}
console.log(JSON.stringify({
    completedCount: summary.completedCount,
    allFinishedInTime: summary.allFinishedInTime,
    winsByFaction: summary.winsByFaction,
    averageSeconds: Number((summary.averageDurationMs / 1000).toFixed(1)),
    maxSeconds: Number((summary.maxDurationMs / 1000).toFixed(1))
}, null, 2));
