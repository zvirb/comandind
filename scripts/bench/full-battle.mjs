/**
 * How long one simulation step takes in a full battle: a headless skirmish with every system running and
 * two armies fighting between the bases. `npm run bench` has only four systems, so its steps are much shorter.
 *
 *   npm run bench:battle [-- --units 300 --ticks 900]
 *
 * The units are healed each step, so that their number stays the same. The hash of where everything ends up
 * tells whether a change made only for speed left the match as it was.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { runHeadlessMatch } from "../../src/ai/headless/HeadlessMatchRunner.js";
import { summarizeSamples } from "../../src/dev/benchmarkRunner.js";
import { HealthComponent, TransformComponent } from "../../src/ecs/Component.js";
import { EntityFactory } from "../../src/ecs/EntityFactory.js";
import { World } from "../../src/ecs/World.js";

const option = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at > 0 ? Number(process.argv[at + 1]) : fallback;
};
const unitCount = option("units", 300);
const ticks = option("ticks", 900);
const WARM_UP = 30;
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

const samples = [];
const perSystem = new Map();
const state = createHash("sha1");
const army = [];

function begin(world) {
    const middle = 36 * 48; // of the 72-tile map
    for (let i = 0; i < unitCount; i++) {
        const faction = i % 2 ? "factionA" : "factionB";
        const row = i >> 1;
        const x = middle + (i % 2 ? -1 : 1) * (300 + (row % 10) * 40);
        const y = middle - 400 + Math.floor(row / 10) * 50;
        const unit = createUnit.call(factory, ARMIES[faction][row % ARMIES[faction].length], x, y, faction);
        if (unit) army.push(unit);
    }
    for (const system of world.systems) {
        const { update } = system;
        const { name } = system.constructor;
        system.update = function (deltaTime) {
            const start = performance.now();
            update.call(this, deltaTime);
            perSystem.set(name, (perSystem.get(name) ?? 0) + performance.now() - start);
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
    const start = performance.now();
    update.call(this, deltaTime);
    samples.push(performance.now() - start);
    if (samples.length % 50 !== 0) return;
    state.update(JSON.stringify([...this.entities].map((entity) => {
        const at = entity.getComponent(TransformComponent);
        return [entity.id, at?.x, at?.y, at?.rotation, entity.getComponent(HealthComponent)?.currentHealth];
    })));
};

runHeadlessMatch({ seed: 101, maxGameMinutes: ticks / 15 / 60, winCondition: "none", buildingDefs });

const { avg, p95, max } = summarizeSamples(samples.slice(WARM_UP));
console.log(`${army.length} units, ${samples.length} steps: ${avg.toFixed(2)} ms average, ${p95.toFixed(2)} ms p95, ${max.toFixed(2)} ms at most`);
console.log(`Hash of the match: ${state.digest("hex").slice(0, 10)}\n`);
for (const [name, ms] of [...perSystem].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
    console.log(`${(ms / samples.length).toFixed(3).padStart(8)} ms  ${name}`);
}
