/**
 * Plays the computer player levels against each other without a screen and counts who wins (AI53).
 *
 * Every seed is played twice with the sides swapped, so neither the map nor the faction favours a level.
 *
 *   node scripts/ai/level-ladder.mjs --pairs easy:normal,normal:hard,hard:brutal --seeds 1-12 --minutes 14
 *   options: --tiles 72, --factions factionA,factionB, --concurrency 4, --json <file with every match>
 *
 * "Lost alone" counts armed units that fell with fewer than two armed comrades within eight tiles (AI60).
 * Exits with 1 when a level wins fewer than `--times` (2) times as many matches as the one below it.
 */
import fs from "node:fs";
import { runHeadlessMatchesParallel } from "../../src/ai/headless/HeadlessMatchRunner.js";

const args = process.argv.slice(2);
const option = (name, fallback) => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1] : fallback;
};
const seeds = option("seeds", "1-12").split(",").flatMap((part) => {
    const [from, to = from] = part.split("-").map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
});
const pairs = option("pairs", "easy:normal,normal:hard,hard:brutal").split(",").map((pair) => pair.split(":"));
const factions = option("factions", "factionA,factionB").split(",");
const times = Number(option("times", 2));

const jobs = pairs.flatMap((pair) => seeds.flatMap((seed) => [pair, [...pair].reverse()].map((levels) => ({
    seed,
    factions,
    maxGameMinutes: Number(option("minutes", 14)),
    mapTiles: Number(option("tiles", 72)),
    difficulties: Object.fromEntries(factions.map((faction, i) => [faction, levels[i]]))
}))));
const started = Date.now();
const results = await runHeadlessMatchesParallel(jobs, { concurrency: Number(option("concurrency", 4)) });

const mean = (list) => (list.length ? list.reduce((sum, n) => sum + n, 0) / list.length : 0);
let isLadder = true;
console.log("| Lower : higher | Matches | Lower wins | Higher wins | No winner | Mean length | Lost alone, lower and higher |");
console.log("|---|---|---|---|---|---|---|");
for (const [lower, higher] of pairs) {
    const played = results.map((res, i) => ({ ...res, levels: jobs[i].difficulties }))
        .filter(({ levels }) => Object.values(levels).includes(lower) && Object.values(levels).includes(higher));
    const winsOf = (level) => played.filter(({ winner, levels }) => winner && levels[winner] === level).length;
    const [low, high] = [winsOf(lower), winsOf(higher)];
    const lostAlone = (level) => played.reduce((sum, { stats, levels }) => sum + stats[factions.find((f) => levels[f] === level)].unitsLostAlone, 0);
    if (high < low * times || high === 0) isLadder = false;
    console.log(`| ${lower} : ${higher} | ${played.length} | ${low} | ${high} | ${played.length - low - high} | ${(mean(played.map(({ durationMs }) => durationMs)) / 60000).toFixed(1)} min | ${lostAlone(lower)}, ${lostAlone(higher)} |`);
    for (const level of [lower, higher]) {
        const of = (key) => mean(played.map(({ stats, levels }) => stats[factions.find((f) => levels[f] === level)][key])).toFixed(0);
        console.log(`<!-- ${level}: ${["unitsBuilt", "unitsLost", "damageDealt", "buildingsBuilt", "buildingsLost", "resourcesGathered", "resourcesSpent"].map((key) => `${key} ${of(key)}`).join(", ")} -->`);
    }
}
console.log(`${results.length} matches in ${Math.round((Date.now() - started) / 1000)} s`);
const file = option("json", null);
if (file) fs.writeFileSync(file, JSON.stringify(results.map((res, i) => ({ ...res, levels: jobs[i].difficulties, warningsByFaction: undefined })), null, 1));
process.exit(isLadder ? 0 : 1);
