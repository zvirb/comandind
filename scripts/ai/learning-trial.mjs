/* eslint-disable no-console -- a tool for the command line */
/**
 * Twenty matches against a scripted player who always flies (LC10): do opponents that learn prepare, and win more?
 *
 *   node scripts/ai/learning-trial.mjs --seeds 1-20 --minutes 28 --concurrency 4
 *   options: --tiles 128, --level normal, --player easy, --planes 2, --from 12 (minute of the first raid), --every 2
 *
 * The scripted player has the base and army of an easy computer player, and every few minutes some strike planes take
 * off from it. Both sides begin with three technology tiers, since planes would come too late to matter otherwise. The
 * opponent plays every seed twice: once as it is, and once with what it has learned from all earlier matches. Nothing
 * carries over from one seed to the next but the numbers of `habits.js`.
 */
import { spawn } from "node:child_process";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { runHeadlessMatch } from "../../src/ai/headless/HeadlessMatchRunner.js";
import { HabitWatch, planFromHabits, traitsOf, withMatch } from "../../src/ai/rivals/habits.js";
import { setPlan } from "../../src/ai/rivals/rivalPlan.js";
import { COMMAND_TYPES } from "../../src/core/CommandSystem.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../src/ecs/Component.js";
import { roleOf } from "../../src/data/capabilities.js";

const FLYER = "factionA";
const LEARNER = "factionB";
const PLANE = "ground-attack-plane";

function play({ seed, player, minutes, tiles, level, planes, from, every, plan }) {
    let watch = null;
    let nextMs = from * 60000;
    const guns = new Map(); // id -> minute it was first seen
    const shotDown = new Set();
    const flown = new Set();
    const isDead = (entity) => !entity.active || entity.getComponent(HealthComponent)?.isDead;
    const result = runHeadlessMatch({
        seed, factions: [FLYER, LEARNER], maxGameMinutes: minutes, mapTiles: tiles, difficulties: { [FLYER]: player, [LEARNER]: level },
        onStep: ({ world, match, commandSystem, entityFactory, gameData }) => {
            if (!watch) {
                watch = new HabitWatch({ side: FLYER, tileSize: gameData.getTileSize(), unitDefs: gameData.units });
                for (const side of [FLYER, LEARNER]) match.researchedTiers[side] = [1, 2, 3];
                if (plan) setPlan(match, LEARNER, plan);
            }
            watch.look(world);
            if (world.tick % 75 === 0) {
                // Whoever falls leaves the world
                const alive = new Set([...world.entities].filter((entity) => !isDead(entity)).map(({ id }) => id));
                for (const id of flown) if (!alive.has(id)) shotDown.add(id);
                for (const entity of world.entities) {
                    const building = entity.getComponent(BuildingComponent);
                    const type = building?.buildingType ?? entity.getComponent(UnitComponent)?.unitType;
                    const side = building?.faction ?? entity.getComponent(UnitComponent)?.faction;
                    const role = building ? roleOf(type, gameData.buildings, side, "buildings") : roleOf(type, gameData.units, side, "units");
                    if (side === LEARNER && (role === "aa-site" || role === "aa" || type === "aa-gunner")) {
                        if (!guns.has(entity.id)) guns.set(entity.id, world.simTimeMs / 60000);
                    }
                }
            }
            if (world.simTimeMs < nextMs) return;
            nextMs += every * 60000;
            const places = (side) => [...world.entities].filter((entity) => !isDead(entity) && entity.getComponent(BuildingComponent)?.faction === side).sort((a, b) => a.id - b.id);
            const home = places(FLYER)[0]?.getComponent(TransformComponent);
            const [target] = places(LEARNER);
            if (!home || !target) return;
            const ids = [];
            for (let i = 0; i < planes; i++) {
                const entity = entityFactory.createUnit(PLANE, home.x + i * 60, home.y, FLYER);
                if (!entity) continue;
                ids.push(entity.id);
                flown.add(entity.id);
            }
            if (ids.length > 0) commandSystem.enqueue(COMMAND_TYPES.ATTACK, { entityIds: ids, targetId: target.id }, { tick: world.tick + 1, playerId: FLYER });
        }
    });
    return { winner: result.winner, minutes: result.durationMs / 60000, guns: guns.size, firstGun: Math.min(99, ...guns.values()), planes: flown.size, shotDown: shotDown.size, lost: result.stats[LEARNER].buildingsLost, seen: watch.summary() };
}

const args = process.argv.slice(2);
if (args[0] === "--worker") {
    for await (const line of readline.createInterface({ input: process.stdin })) {
        const { idx, job } = JSON.parse(line);
        process.stdout.write(`${JSON.stringify({ idx, result: play(job) })}\n`);
    }
    process.exit(0);
}

const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const [first, last = first] = option("seeds", "1-20").split("-").map(Number);
const base = {
    minutes: Number(option("minutes", 28)), tiles: Number(option("tiles", 128)), level: option("level", "normal"), player: option("player", "easy"),
    planes: Number(option("planes", 2)), from: Number(option("from", 12)), every: Number(option("every", 2))
};
const workers = Array.from({ length: Number(option("concurrency", 4)) }, () => {
    const proc = spawn(process.execPath, [fileURLToPath(import.meta.url), "--worker"], { stdio: ["pipe", "pipe", "inherit"] });
    const waiting = new Map();
    readline.createInterface({ input: proc.stdout }).on("line", (line) => {
        if (!line.startsWith("{\"idx\"")) return;
        const { idx, result } = JSON.parse(line);
        waiting.get(idx)(result);
    });
    return { proc, run: (idx, job) => new Promise((resolve) => {
        waiting.set(idx, resolve);
        proc.stdin.write(`${JSON.stringify({ idx, job })}\n`);
    }) };
});
/** Run jobs side by side, in any order; results come in the order of the jobs. */
async function runAll(jobs) {
    const results = [];
    let next = 0;
    await Promise.all(workers.map(async ({ run }) => {
        while (next < jobs.length) {
            const idx = next++;
            results[idx] = await run(idx, jobs[idx]);
        }
    }));
    return results;
}

const seeds = Array.from({ length: last - first + 1 }, (_, i) => first + i);
// Without learning first. What the player does there is what a match shows, so the learner knows the same numbers
const plain = await runAll(seeds.map((seed) => ({ ...base, seed, plan: null })));
let habits = null;
const plans = plain.map(({ seen }) => {
    const plan = planFromHabits(habits, base.level);
    const known = traitsOf(habits).join(", ");
    habits = withMatch(habits, seen);
    return { plan, known };
});
const again = seeds.map((seed, i) => ({ ...base, seed, plan: plans[i].plan, i })).filter(({ plan }) => plan);
const learnedResults = await runAll(again);
const learned = [...plain];
again.forEach(({ i }, at) => {
    learned[i] = learnedResults[at];
});

const text = ({ winner, minutes, guns, firstGun, planes, shotDown, lost }) => `${winner === LEARNER ? "won" : winner ? "lost" : "no winner"}, ${minutes.toFixed(0)} min | ${guns}${guns > 0 ? ` from min ${firstGun.toFixed(0)}` : ""} | ${shotDown} of ${planes} | ${lost}`;
console.log("| Match | Knows | As it is | AA guns | Shot down | Buildings lost | After learning | AA guns | Shot down | Buildings lost |\n|---|---|---|---|---|---|---|---|---|---|");
seeds.forEach((seed, i) => console.log(`| ${i + 1} (seed ${seed}) | ${plans[i].known || "nothing yet"} | ${text(plain[i])} | ${text(learned[i])} |`));
const sum = (list, of) => list.reduce((total, entry) => total + of(entry), 0);
for (const [name, list] of [["As it is", plain], ["After learning", learned]]) {
    const late = list.filter((_, i) => plans[i].plan);
    console.log(`${name}, the ${late.length} matches with a plan: ${sum(late, ({ winner }) => Number(winner === LEARNER))} won, ${sum(late, ({ winner }) => Number(winner === FLYER))} lost, ${(sum(late, ({ guns }) => guns) / late.length).toFixed(1)} AA guns, ${sum(late, ({ shotDown }) => shotDown)} of ${sum(late, ({ planes }) => planes)} planes shot down, ${(sum(late, ({ lost }) => lost) / late.length).toFixed(1)} buildings lost`);
}
for (const { proc } of workers) proc.stdin.end();
