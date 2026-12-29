/**
 * Simulation gate tests for AI04: Army composition and fog-honest counters.
 */

import fs from "node:fs";
import path from "node:path";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { AIOpponent, createArmyCounterNode } from "../../behaviorTree/index.js";
import {
    MAX_SCOUTS,
    ScoutIntel,
    chooseNextCounterUnit,
    classifyThreat,
    getProducerForUnit
} from "../ArmyComposer.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));

const UNITS = readJson("units.json");
const BUILDINGS = readJson("buildings.json");

/** Simulate N build decisions using AI01 + AI04 + CommandSystem. */
function runCompositionSim({ faction = "factionA", completedBuildings, intel, decisions = 12, simTimeMs = 10000 }) {
    const commandSystem = new CommandSystem({ defaultPlayerId: faction });
    const ai = new AIOpponent({
        playerId: faction,
        faction,
        root: createArmyCounterNode({ unitDefs: UNITS, buildingDefs: BUILDINGS }),
        decisionIntervalMs: 100
    });
    const ownedCounts = {};
    const built = [];

    for (let i = 0; i < decisions; i++) {
        ai.blackboard.set("seenEnemies", intel.getSeenCounts(simTimeMs));
        ai.blackboard.set("ownedCounts", { ...ownedCounts });
        ai.blackboard.set("queuedCounts", {});
        ai.blackboard.set("completedBuildings", new Set(completedBuildings));
        ai.update(100, { commandSystem, tick: i + 1 });

        for (const cmd of commandSystem.queue.drainForTick(i + 1)) {
            if (cmd.type === COMMAND_TYPES.BUILD) {
                const { itemId } = cmd.payload;
                ownedCounts[itemId] = (ownedCounts[itemId] || 0) + 1;
                built.push(itemId);
            }
        }
    }
    return { ownedCounts, built };
}

describe("ArmyComposer (AI04)", () => {
    test("classifies real units and fortifications into threat buckets", () => {
        const defs = { unitDefs: UNITS, buildingDefs: BUILDINGS };
        expect(classifyThreat("rifle", defs)).toBe("infantry");
        expect(classifyThreat("scout", defs)).toBe("light-armour");
        expect(classifyThreat("main-tank", defs)).toBe("heavy-armour");
        expect(classifyThreat("heavy-tank", defs)).toBe("heavy-armour");
        expect(classifyThreat("air", defs)).toBe("air");
        expect(classifyThreat("bomber", defs)).toBe("air");
    });

    test("builds anti-air counters when enemy air is scouted", () => {
        const intel = new ScoutIntel();
        for (let i = 1; i <= 5; i++) intel.recordSighting(`e-air-${i}`, "bomber", 10000);

        const { ownedCounts } = runCompositionSim({
            completedBuildings: ["hq", "power", "refinery", "barracks", "factory"],
            intel,
            decisions: 10
        });
        expect(((ownedCounts["twin-flak-tank"] || 0) + (ownedCounts.aa || 0)) / 10).toBeGreaterThanOrEqual(0.6);
    });

    test("builds anti-armour counters against scouted heavy tanks", () => {
        const intel = new ScoutIntel();
        for (let i = 1; i <= 6; i++) intel.recordSighting(`e-ht-${i}`, "heavy-tank", 10000);

        const { ownedCounts } = runCompositionSim({
            completedBuildings: ["hq", "power", "refinery", "barracks", "factory"],
            intel,
            decisions: 10
        });
        const antiArmour = (ownedCounts["heavy-gun-tank"] || 0) + (ownedCounts["heavy-tank"] || 0) + (ownedCounts["line-tank"] || 0) + (ownedCounts["main-tank"] || 0) + (ownedCounts["bazooka-soldier"] || 0) + (ownedCounts.rocket || 0);
        expect(antiArmour / 10).toBeGreaterThanOrEqual(0.7);
    });

    test("builds anti-infantry counters against scouted infantry swarms", () => {
        const intel = new ScoutIntel();
        for (let i = 1; i <= 8; i++) intel.recordSighting(`e-inf-${i}`, "rifle", 10000);

        const base = { faction: "factionB", completedBuildings: ["hq", "power", "refinery", "barracks", "factory"], intel };
        // Scouts at first, and the next best against infantry once there are enough of those (AI42)
        expect(runCompositionSim({ ...base, decisions: 3 }).ownedCounts["wedge-raider-car"]).toBeGreaterThanOrEqual(2);
        const { ownedCounts } = runCompositionSim({ ...base, decisions: 10 });
        expect(ownedCounts["wedge-raider-car"]).toBe(MAX_SCOUTS);
        expect((ownedCounts["wedge-raider-car"] + (ownedCounts["militia-fighter"] || 0)) / 10).toBeGreaterThanOrEqual(0.6);
    });

    test("scouts are the army until tanks are researched, and after that only when it can't save (AI42)", () => {
        const next = (researchedTiers, canAffordUnit = null) => chooseNextCounterUnit({
            faction: "factionB", seenEnemies: { rifle: 8 }, ownedUnits: { "wedge-raider-car": MAX_SCOUTS, "militia-fighter": 6 },
            completedBuildings: new Set(["hq", "power", "refinery", "barracks", "factory"]),
            unitDefs: UNITS, buildingDefs: BUILDINGS, researchedTiers, canAffordUnit
        }).itemId;
        expect(next([1])).toBe("wedge-raider-car");
        expect(next([1, 2])).not.toBe("wedge-raider-car");
        expect(next([1, 2], (id) => id === "wedge-raider-car" || id === "recoilless-gunner")).toBe("wedge-raider-car");
    });

    test("respects fog of war: ignores unseen air until reported to ScoutIntel", () => {
        const intel = new ScoutIntel();
        // Before sighting, AI follows faction fallback mix (no AA preemptively).
        const before = runCompositionSim({
            faction: "factionA",
            completedBuildings: ["hq", "power", "refinery", "barracks", "factory"],
            intel,
            decisions: 6
        });
        expect((before.ownedCounts["twin-flak-tank"] || 0) + (before.ownedCounts.aa || 0)).toBe(0);

        // Once enemy bombers are sighted, AI immediately pivots to AA counters.
        for (let i = 1; i <= 4; i++) intel.recordSighting(`e-bomber-${i}`, "bomber", 10000);
        const after = runCompositionSim({
            faction: "factionA",
            completedBuildings: ["hq", "power", "refinery", "barracks", "factory"],
            intel,
            decisions: 6
        });
        expect((after.ownedCounts["twin-flak-tank"] || 0) + (after.ownedCounts.aa || 0)).toBeGreaterThanOrEqual(4);
    });

    test("falls back to unlocked Tier 1 rocket infantry before factory exists", () => {
        const choice = chooseNextCounterUnit({
            faction: "factionA",
            seenEnemies: { "heavy-tank": 4 },
            ownedUnits: {},
            queuedUnits: {},
            completedBuildings: new Set(["hq", "power", "barracks"]),
            unitDefs: UNITS,
            buildingDefs: BUILDINGS
        });
        expect(choice).not.toBeNull();
        expect(choice.itemId).toBe("bazooka-soldier");
        expect(choice.producer).toBe(getProducerForUnit("bazooka-soldier", UNITS, BUILDINGS, "factionA"));
        expect(choice.reason).toBe("counter:heavy-armour");
    });

    test("blocks Tier 4 heavy tanks until radar, tech and repair buildings exist", () => {
        const tier2Only = chooseNextCounterUnit({
            faction: "factionA",
            seenEnemies: { "heavy-tank": 6 },
            ownedUnits: {},
            queuedUnits: {},
            completedBuildings: new Set(["hq", "power", "refinery", "barracks", "factory"]),
            unitDefs: UNITS,
            buildingDefs: BUILDINGS
        });
        expect(tier2Only.itemId).not.toBe("heavy-gun-tank");
        expect(["line-tank", "bazooka-soldier"]).toContain(tier2Only.itemId);

        const tier4Ready = chooseNextCounterUnit({
            faction: "factionA",
            seenEnemies: { "heavy-tank": 6 },
            ownedUnits: {},
            queuedUnits: {},
            completedBuildings: new Set(["hq", "power", "refinery", "barracks", "factory", "radar", "tech", "repair"]),
            unitDefs: UNITS,
            buildingDefs: BUILDINGS
        });
        expect(tier4Ready.itemId).toBe("heavy-gun-tank");
    });

    test("falls back to standalone faction roster units when canAffordUnit filters out role-mapped units", () => {
        const choice = chooseNextCounterUnit({
            faction: "factionB",
            seenEnemies: {},
            ownedUnits: {},
            queuedUnits: {},
            completedBuildings: new Set(["hq", "power", "refinery", "barracks", "factory"]),
            researchedTiers: [1, 2],
            unitDefs: UNITS,
            buildingDefs: BUILDINGS,
            canAffordUnit: (id) => (UNITS[id]?.costs?.["clean-energy"] || 0) > 0
        });
        expect(choice).not.toBeNull();
        expect(choice.itemId).toBe("mortar-gunner");
    });

    test("expires stale enemy sightings after maxAgeMs", () => {
        const intel = new ScoutIntel({ maxAgeMs: 5000 });
        intel.recordSighting("e-1", "air", 1000);
        expect(intel.getSeenCounts(4000)).toEqual({ air: 1 });
        expect(intel.getSeenCounts(7000)).toEqual({});
    });
});
