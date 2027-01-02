/**
 * Gate tests for AI02: Data-driven faction build orders reaching Tier 2 on time.
 */

import fs from "node:fs";
import path from "node:path";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
const SIM_TICK_MS = 1000 / DEFAULT_SIM_TICK_HZ;
import { FACTION_IDS, headquartersIdForFaction, resolveForFaction } from "../../../data/gameData.js";
import { ProductionQueue } from "../../../ecs/building/ProductionQueue.js";
import { createMatchState, addFactionResource } from "../../../game/matchState.js";
import { AIOpponent, createBuildOrderNode } from "../../behaviorTree/index.js";
import {
    BuildOrderExecutor,
    normalizeBuildOrders,
    selectBuildOrder,
    withEarlyFarm
} from "../buildOrders.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));

const BUILD_ORDERS_RAW = readJson("buildOrders.json");
const BUILDINGS = readJson("buildings.json");
const UNITS = readJson("units.json");
const RULES = readJson("rules.json");

const BUILD_TIMES_MS = {
    power: 8000,
    refinery: 12000,
    barracks: 8000,
    factory: 14000,
    rifle: 5000,
    scout: 6000
};

/** Simulate a 15 Hz match opening driven strictly by AI01 + AI02 + B04 + EC04. */
function simulateOpening(factionId, opening, { startingResources = RULES.startingResources, maxMs = 120000, onTick = null } = {}) {
    const match = createMatchState({
        startingCredits: RULES.startingCredits,
        startingResources
    });
    const commandSystem = new CommandSystem({ defaultPlayerId: factionId });
    const executor = new BuildOrderExecutor({
        faction: factionId,
        opening,
        buildingDefs: BUILDINGS,
        unitDefs: UNITS,
        techTiers: RULES.techTiers
    });
    const ai = new AIOpponent({
        playerId: factionId,
        faction: factionId,
        root: createBuildOrderNode(executor),
        decisionIntervalMs: 250
    });

    const hqId = headquartersIdForFaction(BUILDINGS, factionId);
    const barracksId = resolveForFaction("barracks", "buildings", factionId, BUILDINGS) || "barracks";
    const factoryId = resolveForFaction("factory", "buildings", factionId, BUILDINGS) || "factory";
    const queues = {
        [hqId]: new ProductionQueue({ faction: factionId, producerType: hqId }),
        [barracksId]: new ProductionQueue({ faction: factionId, producerType: barracksId }),
        [factoryId]: new ProductionQueue({ faction: factionId, producerType: factoryId })
    };
    const ownedCounts = { [hqId]: 1 };
    const queuedCounts = {};
    const completedBuildings = new Set([hqId]);

    let elapsedMs = 0;
    let tick = 0;
    let tier2AtMs = null;
    let sawPause = false;

    const syncBlackboard = () => {
        ai.blackboard.set("ownedCounts", { ...ownedCounts });
        ai.blackboard.set("queuedCounts", { ...queuedCounts });
        ai.blackboard.set("completedBuildings", new Set(completedBuildings));
        ai.blackboard.set("canEnqueue", (producer) => queues[producer] && queues[producer].freeProducer([1]) !== null);
    };

    while (elapsedMs < maxMs) {
        elapsedMs += SIM_TICK_MS;
        tick++;
        if (onTick) onTick({ elapsedMs, tick, match, sawPause });

        syncBlackboard();
        ai.update(SIM_TICK_MS, { match, commandSystem, tick });

        const commands = commandSystem.queue.drainForTick(tick);
        for (const cmd of commands) {
            if (cmd.type !== COMMAND_TYPES.BUILD) continue;
            const { itemId, category } = cmd.payload;
            const def = category === "building" ? BUILDINGS[itemId] : UNITS[itemId];
            if (!def) continue;
            const producer = category === "building"
                ? hqId
                : (def.class === "infantry" ? barracksId : factoryId);
            const queue = queues[producer];
            if (!queue) continue;
            const res = queue.enqueue({
                payer: 1,
                itemId,
                category,
                costs: def.costs,
                buildTimeMs: BUILD_TIMES_MS[itemId] || 8000
            });
            if (res.ok) {
                queuedCounts[itemId] = (queuedCounts[itemId] || 0) + 1;
            }
        }

        for (const [producer, queue] of Object.entries(queues)) {
            if (!completedBuildings.has(producer)) continue;
            const update = queue.update(SIM_TICK_MS, match, [1]);
            if (queue.items[0]?.paused) sawPause = true;
            for (const done of update.completed) {
                queuedCounts[done.itemId] = Math.max(0, (queuedCounts[done.itemId] || 1) - 1);
                ownedCounts[done.itemId] = (ownedCounts[done.itemId] || 0) + 1;
                if (done.category === "building") {
                    completedBuildings.add(done.itemId);
                }
            }
        }

        if (tier2AtMs === null && executor.hasReachedTier2(completedBuildings)) {
            tier2AtMs = elapsedMs;
        }
        if (executor.isComplete(ownedCounts) && tier2AtMs !== null) {
            break;
        }
    }

    return { elapsedMs, tier2AtMs, ownedCounts, completedBuildings, sawPause, complete: executor.isComplete(ownedCounts) };
}

describe("AI02 faction build orders", () => {
    test("defines distinct valid openings for all three factions", () => {
        const map = normalizeBuildOrders(BUILD_ORDERS_RAW);
        const primarySignatures = new Set();

        for (const factionId of FACTION_IDS) {
            const openings = map.get(factionId);
            expect(Array.isArray(openings)).toBe(true);
            expect(openings.length).toBeGreaterThanOrEqual(2);

            const sig = openings[0].steps.map((s) => `${s.itemId}:${s.targetCount}`).join(">");
            primarySignatures.add(sig);

            for (const opening of openings) {
                for (const step of opening.steps) {
                    const def = step.category === "building" ? BUILDINGS[step.itemId] : UNITS[step.itemId];
                    expect(def).toBeDefined();
                    expect(def.factions).toContain(factionId);
                    expect(BUILDINGS[step.producer]).toBeDefined();
                }
            }
        }
        expect(primarySignatures.size).toBe(FACTION_IDS.length);
    });

    test("selects openings deterministically from seed", () => {
        const map = normalizeBuildOrders(BUILD_ORDERS_RAW);
        const a = selectBuildOrder("factionB", { buildOrders: map, seed: 42 });
        const b = selectBuildOrder("factionB", { buildOrders: map, seed: 42 });
        expect(a).toEqual(b);

        const explicit = selectBuildOrder("factionC", { buildOrders: map, openingId: "steady-tech" });
        expect(explicit.id).toBe("steady-tech");
    });

    test.each(FACTION_IDS)("reaches Tier 2 within target time for %s", (factionId) => {
        const map = normalizeBuildOrders(BUILD_ORDERS_RAW);
        const opening = selectBuildOrder(factionId, {
            buildOrders: map,
            openingId: map.get(factionId)[0].id
        });
        const result = simulateOpening(factionId, opening);
        expect(result.tier2AtMs).not.toBeNull();
        expect(result.tier2AtMs).toBeLessThanOrEqual(opening.targetTier2TimeMs);
        expect(result.complete).toBe(true);
    });

    test.each(FACTION_IDS)("an early farm stands right behind the refinery in every opening of %s (AI53)", (factionId) => {
        for (const opening of normalizeBuildOrders(BUILD_ORDERS_RAW).get(factionId)) {
            const farming = withEarlyFarm(opening);
            const ids = farming.steps.map(({ itemId }) => itemId);
            expect(ids.indexOf("farm")).toBe(ids.indexOf("refinery") + 1);
            expect(ids.filter((id) => id !== "farm")).toEqual(opening.steps.map(({ itemId }) => itemId));
            expect(withEarlyFarm(farming)).toBe(farming);

            const executor = new BuildOrderExecutor({ faction: factionId, opening: farming, buildingDefs: BUILDINGS, unitDefs: UNITS, techTiers: RULES.techTiers });
            const own = (role) => resolveForFaction(role, "buildings", factionId, BUILDINGS);
            const standing = [headquartersIdForFaction(BUILDINGS, factionId), own("power"), own("barracks"), own("refinery")];
            const next = executor.getNextStep({
                ownedCounts: Object.fromEntries(standing.map((id) => [id, 1])), completedBuildings: new Set(standing)
            });
            expect(next.itemId).toBe(own("farm"));
        }
    });

    test("pauses on steel shortage and resumes to Tier 2 once delivered", () => {
        const map = normalizeBuildOrders(BUILD_ORDERS_RAW);
        const opening = selectBuildOrder("factionA", {
            buildOrders: map,
            openingId: "fortified-economy"
        });
        let granted = false;
        const result = simulateOpening("factionA", opening, {
            startingResources: { ...RULES.startingResources, steel: 10 },
            maxMs: 120000,
            onTick: ({ elapsedMs, match }) => {
                if (!granted && elapsedMs >= 25000) {
                    addFactionResource(match, "factionA", "steel", 65);
                    granted = true;
                }
            }
        });
        expect(result.sawPause).toBe(true);
        expect(result.tier2AtMs).not.toBeNull();
        expect(result.tier2AtMs).toBeLessThanOrEqual(120000);
        expect(result.complete).toBe(true);
    });
});
