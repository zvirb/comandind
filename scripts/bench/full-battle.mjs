/**
 * How long one simulation step takes in a full battle: a headless skirmish with every system running and
 * two armies fighting between the bases. `npm run bench` has only four systems, so its steps are much shorter.
 *
 *   npm run bench:battle [-- --units 300 --ticks 900 --scene fight --map 72]
 *
 * Scenes: `fight`, `march` (everybody drives across the map, out of each other's sight) and `stand` (the same
 * without orders). More than 300 units get a map of 256 tiles unless --map says otherwise, and the size and time
 * of a save are measured as well.
 *
 * The units are healed each step, so that their number stays the same. The hash of where everything ends up
 * tells whether a change made only for speed left the match as it was.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { SkirmishMatchAI } from "../../src/ai/SkirmishMatchAI.js";
import { runHeadlessMatch } from "../../src/ai/headless/HeadlessMatchRunner.js";
import { summarizeSamples } from "../../src/dev/benchmarkRunner.js";
import { COMMAND_TYPES, executeCommand } from "../../src/core/CommandSystem.js";
import { HealthComponent, TransformComponent, UnitComponent } from "../../src/ecs/Component.js";
import { EntityFactory } from "../../src/ecs/EntityFactory.js";
import { World } from "../../src/ecs/World.js";
import { captureFastCheckpoint, deserializeMatch, materializeCheckpoint } from "../../src/core/SaveLoad.js";
import { packSave } from "../../src/core/savePack.js";

const option = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    if (at < 0) return fallback;
    return typeof fallback === "number" ? Number(process.argv[at + 1]) : process.argv[at + 1];
};
const unitCount = option("units", 300);
const ticks = option("ticks", 900);
const scene = option("scene", "fight");
const mapTiles = option("map", unitCount > 300 ? 256 : 72);
const WARM_UP = 30;
const SAVE_AT = 600; // the step after which a save is made
const ARMIES = {
    factionA: ["containment-rifleman", "bazooka-soldier", "patrol-car", "line-tank", "breaching-tank", "siege-howitzer", "machine-gunner", "twin-flak-tank"],
    factionB: ["militia-fighter", "recoilless-gunner", "gun-jeep", "salvaged-tank", "mirage-raider", "rocket-truck", "lmg-gunner", "quad-gun-truck"]
};

// Bases that stand until the end, as the match would stop with them
const buildingDefs = JSON.parse(fs.readFileSync(new URL("../../public/assets/data/buildings.json", import.meta.url), "utf8"));
for (const def of Object.values(buildingDefs)) if (def?.health) def.health *= 1000;

let factory = null;
const createUnit = EntityFactory.prototype.createUnit;
EntityFactory.prototype.createUnit = function (...args) {
    factory = this;
    return createUnit.apply(this, args);
};

// Standing and marching are measured without computer players, who would send everybody into a battle
if (scene !== "fight") SkirmishMatchAI.prototype.update = () => {};

let checkpoint = null;
let captureMs = 0;
const samples = [];
const names = []; // of the systems, in the order in which they run
const perStep = []; // per step: ms of each system
const state = createHash("sha1");
const army = [];

function begin(world) {
    const middle = mapTiles / 2 * 48;
    const columns = unitCount > 300 ? Math.ceil(Math.sqrt(unitCount / 2)) : 10;
    const spacing = unitCount > 300 ? 76 : 40; // 40 is so close that vehicles stand on each other at first
    const rows = Math.ceil(unitCount / 2 / columns);
    const top = unitCount > 300 ? rows * (spacing + 10) / 2 : 400;
    const gap = scene === "fight" ? 300 : Math.max(300, mapTiles * 5); // otherwise too far apart to see each other
    for (let i = 0; i < unitCount; i++) {
        const faction = i % 2 ? "factionA" : "factionB";
        const row = i >> 1;
        const x = middle + (i % 2 ? -1 : 1) * (gap + (row % columns) * spacing);
        const y = middle - top + Math.floor(row / columns) * (spacing + 10);
        const unit = createUnit.call(factory, ARMIES[faction][row % ARMIES[faction].length], x, y, faction);
        if (unit) army.push(unit);
    }
    if (scene === "march") {
        for (const faction of Object.keys(ARMIES)) {
            const entityIds = army.filter((unit) => unit.getComponent(UnitComponent).faction === faction).map((unit) => unit.id);
            const x = middle + (faction === "factionA" ? -1 : 1) * (gap + columns * spacing / 2);
            executeCommand({ type: COMMAND_TYPES.MOVE, tick: 0, playerId: faction, seq: 0, payload: { entityIds, x, y: middle - mapTiles * 48 / 3 } },
                { world, pathfindingSystem: world.systems.find((system) => system.constructor.name === "PathfindingSystem") });
        }
    }
    for (const system of world.systems) {
        const { update } = system;
        const { name } = system.constructor;
        const place = names.push(name) - 1;
        system.update = function (deltaTime) {
            const start = performance.now();
            update.call(this, deltaTime);
            perStep[samples.length][place] = performance.now() - start;
        };
    }
}

const update = World.prototype.update;
World.prototype.update = function (deltaTime) {
    if (samples.length === 0) begin(this);
    for (const unit of army) {
        const health = unit.getComponent(HealthComponent);
        if (health && !health.isDead) health.currentHealth = health.maxHealth;
    }
    perStep.push(new Float64Array(names.length));
    const start = performance.now();
    update.call(this, deltaTime);
    samples.push(performance.now() - start);
    if (samples.length === SAVE_AT) {
        const { tileMap } = this.systems.find((system) => system.tileMap) ?? {};
        const saving = performance.now();
        checkpoint = captureFastCheckpoint({ world: this, match: this.match, tileMap });
        captureMs = performance.now() - saving;
    }
    if (samples.length % 50 !== 0) return;
    state.update(JSON.stringify([...this.entities].map((entity) => {
        const at = entity.getComponent(TransformComponent);
        return [entity.id, at?.x, at?.y, at?.rotation, entity.getComponent(HealthComponent)?.currentHealth];
    })));
};

runHeadlessMatch({ seed: 101, maxGameMinutes: ticks / 15 / 60, winCondition: "none", buildingDefs, mapTiles });

const { avg, p95, max } = summarizeSamples(samples.slice(WARM_UP));
console.log(`${army.length} units, ${samples.length} steps: ${avg.toFixed(2)} ms average, ${p95.toFixed(2)} ms p95, ${max.toFixed(2)} ms at most`);
console.log(`Hash of the match: ${state.digest("hex").slice(0, 10)}\n`);
const perSystem = new Map();
for (const step of perStep) step.forEach((ms, place) => perSystem.set(names[place], (perSystem.get(names[place]) ?? 0) + ms));
for (const [name, ms] of [...perSystem].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
    console.log(`${(ms / samples.length).toFixed(3).padStart(8)} ms  ${name}`);
}

console.log("\nThe longest steps");
const longest = samples.map((ms, step) => ({ ms, step })).slice(WARM_UP).sort((a, b) => b.ms - a.ms).slice(0, 8);
for (const { ms, step } of longest) {
    const parts = [...perStep[step]].map((part, place) => [names[place], part]).sort((a, b) => b[1] - a[1]).slice(0, 3);
    console.log(`${ms.toFixed(1).padStart(8)} ms  step ${step}: ${parts.map(([name, part]) => `${name} ${part.toFixed(1)}`).join(", ")}`);
}

// Only the copy above stops a match, the rest is the work of another thread (see packInBackground.js)
const timed = async (work) => {
    const start = performance.now();
    return [await work(), `${(performance.now() - start).toFixed(0)} ms`];
};
const [json, textMs] = await timed(() => materializeCheckpoint(checkpoint));
const [packed, packMs] = await timed(() => packSave(json));
const loaded = new World();
const [, loadMs] = await timed(() => deserializeMatch(json, { world: loaded }));
const megabytes = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;
console.log(`\nSave: ${captureMs.toFixed(0)} ms in the match, then ${textMs} + ${packMs} beside it; ${megabytes(json.length)}, packed ${megabytes(packed.length)}`);
console.log(`Loaded in ${loadMs}: ${loaded.entities.size} things of ${checkpoint.world.entities.length}`);
console.log(`Memory: ${megabytes(process.memoryUsage().heapUsed)}`);
