/** Diagnose EC59 failures without replaying unrelated Jest suites. */
import { parseArgs } from "node:util";
import { evaluateBalanceGate, runBalanceSimulation, runBalanceSuiteParallel } from "../../../../src/ecs/economy/balanceHarness.js";

const { values: { seed, faction, trace } } = parseArgs({
    options: { seed: { type: "string" }, faction: { type: "string" }, trace: { type: "boolean" } }
});
const factions = ["factionA", "factionB", "factionC"];
if (seed !== undefined && !Number.isInteger(Number(seed))) throw new Error("Use an integer seed");
if (faction !== undefined && !factions.includes(faction)) throw new Error("Use factionA, factionB or factionC");
if (trace && (!seed || !faction)) throw new Error("--trace needs --seed and --faction");

const seen = new Set();
function onSample({ world, tileMap, economy, pathfindingSystem, tier }) {
    const seconds = Math.round(world.simTimeMs / 1000);
    if (seconds % 300 !== 0) return;
    const ts = tileMap.tileSize;
    const units = [];
    for (const entity of world.entities) {
        if (!entity.active || entity.destroyed) continue;
        const building = entity.getComponent("BuildingComponent");
        const mine = entity.getComponent("MobileMineComponent");
        const truck = entity.getComponent("MetalTruckComponent");
        if (!building && !mine && !truck) continue;
        const { x, y } = entity.getComponent("TransformComponent");
        const position = `${(x / ts).toFixed(1)},${(y / ts).toFixed(1)}`;
        if (building) {
            if (!seen.has(entity.id)) units.push(`+${building.buildingType}@${position}`);
            seen.add(entity.id);
            continue;
        }
        const { movementClass, navWidth } = entity.getComponent("MovementComponent");
        const layer = pathfindingSystem.nav.layer(movementClass, navWidth);
        const fit = layer.nearestFit(Math.round(x / ts - navWidth / 2), Math.round(y / ts - navWidth / 2));
        const state = mine ? mine.resourceType ?? mine.state : `${truck.state}->${truck.targetExtractorId ?? "-"}`;
        units.push(`#${entity.id} ${state}@${position} group=${fit < 0 ? "-" : layer.componentOf(fit)}`);
    }
    console.log(`${seconds / 60}m T${tier}`, economy.truckSystem.stats.deliveredByType, units.join(" | "));
}

const jobs = (seed === undefined ? [101, 202, 303] : [Number(seed)])
    .flatMap(s => (faction ? [faction] : factions).map(f => ({ seed: s, faction: f })));
const results = trace ? [runBalanceSimulation({ ...jobs[0], onSample })] : await runBalanceSuiteParallel(jobs);
const gate = evaluateBalanceGate(results);
console.log(JSON.stringify(gate, null, 2));
if (!gate.passed) process.exitCode = 1;
