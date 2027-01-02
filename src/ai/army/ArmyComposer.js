/**
 * Deterministic army composition and fog-honest enemy counter logic (AI04).
 *
 * Tracks ONLY seen enemy entities via `ScoutIntel`, classifies them into threat
 * buckets from `units.json`/`buildings.json`, computes target counter ratios
 * respecting faction availability and tech prerequisites, and emits
 * player-identical `COMMAND_TYPES.BUILD` commands through AI01.
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { findBuildingForFaction, resolveForFaction, roleOf, rosterForFaction } from "../../data/capabilities.js";
import { NodeStatus, TreeNode } from "../behaviorTree/TreeNode.js";
import { arePrerequisitesMet } from "../buildOrders/buildOrders.js";

export const THREAT_BUCKETS = Object.freeze([
    "infantry",
    "light-armour",
    "heavy-armour",
    "air",
    "fortification"
]);

/** Ordered counter preference per enemy threat bucket using real unit ids. */
export const COUNTER_PRIORITY = Object.freeze({
    infantry: Object.freeze(["scout", "apc", "rifle"]),
    "light-armour": Object.freeze(["light-tank", "main-tank", "rocket"]),
    "heavy-armour": Object.freeze(["heavy-tank", "main-tank", "rocket"]),
    air: Object.freeze(["aa", "air", "rocket"]),
    fortification: Object.freeze(["artillery", "bomber", "heavy-tank", "main-tank"])
});

/**
 * Once tanks can be built, an army has eyes enough with this many of the scout role, and saves for the next tank
 * instead (AI42). Before that, scouts are the best vehicle there is.
 */
export const MAX_SCOUTS = 3;
const TANKS = Object.freeze(["light-tank", "main-tank"]);

/** Default faction-flavored army composition before any enemy is scouted. */
export const FACTION_FALLBACK_MIX = Object.freeze({
    factionA: Object.freeze({ "main-tank": 0.4, "light-tank": 0.2, rifle: 0.25, rocket: 0.15 }),
    factionB: Object.freeze({ scout: 0.35, "light-tank": 0.3, rocket: 0.2, rifle: 0.15 }),
    factionC: Object.freeze({ "main-tank": 0.35, "light-tank": 0.2, rocket: 0.25, scout: 0.2 })
});

const DEFAULT_BASELINE_BLEND = 0.2;
/** This share of an army goes against kinds of enemy that are only expected. What was seen decides the rest. */
const EXPECTED_SHARE = 0.25;
const DEFAULT_MAX_INTEL_AGE_MS = 60000;

function lookupDef(defs, id) {
    if (!defs) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

function readCount(mapOrObj, key) {
    if (!mapOrObj) return 0;
    if (mapOrObj instanceof Map) return Math.max(0, Number(mapOrObj.get(key)) || 0);
    return Math.max(0, Number(mapOrObj[key]) || 0);
}

function isAvailableToFaction(def, faction) {
    if (!def) return false;
    if (!Array.isArray(def.factions)) return true;
    return def.factions.includes(faction);
}

/** Determine the producing building type for a unit id. */
export function getProducerForUnit(unitId, unitDefs = null, buildingDefs = null, faction = null) {
    const def = lookupDef(unitDefs, unitId);
    const capability = def?.class === "infantry"
        ? "build-infantry"
        : def?.class === "air"
            ? "build-air"
            : "build-vehicles";
    if (buildingDefs && faction) {
        const found = findBuildingForFaction(buildingDefs, faction, capability);
        if (found) return found.id;
    }
    if (capability === "build-infantry") return "barracks";
    if (capability === "build-air") return "airfield";
    return "factory";
}

/**
 * Classify a seen enemy unit or building into one of `THREAT_BUCKETS`.
 * Returns `null` for non-combat/unknown items (e.g., unarmed harvesters or HQ).
 */
export function classifyThreat(itemId, { unitDefs = null, buildingDefs = null } = {}) {
    const uDef = lookupDef(unitDefs, itemId);
    if (uDef) {
        if (uDef.class === "air" || uDef.armour === "aircraft") return "air";
        if (uDef.class === "infantry" || uDef.armour === "none") return "infantry";
        if (uDef.armour === "heavy") return "heavy-armour";
        if (uDef.armour === "light") return "light-armour";
        return "light-armour";
    }
    const bDef = lookupDef(buildingDefs, itemId);
    if (bDef) {
        if (bDef.armour === "concrete" || bDef.weapon) return "fortification";
    }
    return null;
}

/** Build a normalized count map `{ infantry, "light-armour", ... }` from seen enemy counts. */
export function buildThreatProfile(seenEnemies, defs = {}) {
    const profile = Object.fromEntries(THREAT_BUCKETS.map((b) => [b, 0]));
    if (!seenEnemies) return profile;

    const entries = seenEnemies instanceof Map
        ? seenEnemies.entries()
        : Object.entries(seenEnemies);
    for (const [itemId, count] of entries) {
        const qty = Math.max(0, Number(count) || 0);
        if (qty <= 0) continue;
        const bucket = classifyThreat(itemId, defs);
        if (bucket) profile[bucket] += qty;
    }
    return profile;
}

/**
 * Fog-of-war honest enemy sighting tracker.
 * Only enemies explicitly reported via `recordSighting()` influence AI counters.
 */
export class ScoutIntel {
    constructor({ maxAgeMs = DEFAULT_MAX_INTEL_AGE_MS } = {}) {
        this.maxAgeMs = Math.max(1000, Number(maxAgeMs) || DEFAULT_MAX_INTEL_AGE_MS);
        this.sightings = new Map(); // entityId -> { itemId, lastSeenMs }
    }

    /** Record or refresh a sighting of an enemy entity at simulation time `simTimeMs`. */
    recordSighting(entityId, itemId, simTimeMs = 0) {
        if (entityId === undefined || entityId === null || !itemId) return;
        this.sightings.set(entityId, {
            itemId: String(itemId),
            lastSeenMs: Number(simTimeMs) || 0
        });
    }

    /** Forget an entity (e.g., confirmed destroyed). */
    removeEntity(entityId) {
        this.sightings.delete(entityId);
    }

    /** Drop sightings older than `maxAgeMs`. */
    pruneStale(simTimeMs = 0, maxAgeMs = this.maxAgeMs) {
        const cutoff = (Number(simTimeMs) || 0) - maxAgeMs;
        for (const [entityId, entry] of this.sightings.entries()) {
            if (entry.lastSeenMs < cutoff) {
                this.sightings.delete(entityId);
            }
        }
    }

    /** Return `{ [itemId]: count }` of currently remembered seen enemy entities. */
    getSeenCounts(simTimeMs = null) {
        if (simTimeMs !== null) {
            this.pruneStale(simTimeMs);
        }
        const counts = {};
        for (const entry of this.sightings.values()) {
            counts[entry.itemId] = (counts[entry.itemId] || 0) + 1;
        }
        return counts;
    }

    /** Return threat bucket counts from currently remembered sightings. */
    getThreatProfile(simTimeMs = null, defs = {}) {
        return buildThreatProfile(this.getSeenCounts(simTimeMs), defs);
    }

    clear() {
        this.sightings.clear();
    }
}

/**
 * Compute desired unit composition ratios summing to 1, blending faction
 * defaults with strong direct counters to the seen enemy threat profile.
 */
export function computeDesiredComposition({
    faction = "factionA",
    threatProfile = null,
    completedBuildings = null,
    researchedTiers = null,
    unitDefs = null,
    buildingDefs = null,
    techTiers = undefined,
    baselineBlend = DEFAULT_BASELINE_BLEND,
    enoughOf = null,
    expected = []
} = {}) {
    const resolveUnit = (id) => (unitDefs ? resolveForFaction(id, "units", faction, unitDefs) : id);
    const factionRosterIds = unitDefs ? new Set(rosterForFaction(unitDefs, faction, "units").map((d) => d.id)) : null;
    const hasProducerBuilding = (producer) => {
        if (!completedBuildings) return true;
        const direct = completedBuildings instanceof Set
            ? completedBuildings.has(producer)
            : (Array.isArray(completedBuildings) ? completedBuildings.includes(producer) : readCount(completedBuildings, producer) > 0);
        if (direct) return true;
        if (!buildingDefs) return false;
        const ids = completedBuildings instanceof Set
            ? [...completedBuildings]
            : Array.isArray(completedBuildings)
                ? completedBuildings
                : Object.entries(completedBuildings).filter(([, qty]) => Number(qty) > 0).map(([k]) => k);
        return ids.some((ownedId) => roleOf(ownedId, buildingDefs, faction, "buildings") === roleOf(producer, buildingDefs, faction, "buildings"));
    };

    const canBuild = (unitId) => {
        if (!unitId || enoughOf?.has(unitId)) return false;
        const def = lookupDef(unitDefs, unitId);
        if (unitDefs && !def) return false;
        if (def && !isAvailableToFaction(def, faction)) return false;
        if (def && !def.weapon) return false;
        if (factionRosterIds && !factionRosterIds.has(unitId)) return false;
        const producer = getProducerForUnit(unitId, unitDefs, buildingDefs, faction);
        if (completedBuildings) {
            if (!hasProducerBuilding(producer)) return false;
            if (!arePrerequisitesMet(unitId, completedBuildings, buildingDefs, unitDefs, techTiers, faction, researchedTiers)) return false;
        }
        return true;
    };

    const weights = {};
    const addWeight = (unitId, w) => {
        if (!unitId || w <= 0 || !canBuild(unitId)) return;
        weights[unitId] = (weights[unitId] || 0) + w;
    };

    const fallback = FACTION_FALLBACK_MIX[faction] || FACTION_FALLBACK_MIX.factionA;
    const totalThreat = threatProfile
        ? THREAT_BUCKETS.reduce((sum, b) => sum + Math.max(0, Number(threatProfile[b]) || 0), 0)
        : 0;

    if (totalThreat <= 0) {
        for (const [unitId, share] of Object.entries(fallback)) {
            addWeight(resolveUnit(unitId), share);
        }
        // Blend unlocked Tier 3/4 elite & air units once tech/airfield/repair stand.
        const highTierExtras = [
            ["artillery", 0.14],
            ["special-1", 0.18],
            ["special-2", 0.16],
            ["air", 0.16],
            ["heavy-tank", 0.22],
            ["bomber", 0.14]
        ];
        for (const [unitId, share] of highTierExtras) {
            addWeight(resolveUnit(unitId), share);
        }
    } else {
        const counterWeight = 1 - Math.max(0, Math.min(1, baselineBlend));
        for (const bucket of THREAT_BUCKETS) {
            const count = Math.max(0, Number(threatProfile[bucket]) || 0);
            if (count <= 0) continue;
            const bucketShare = (count / totalThreat) * counterWeight;
            const candidates = (COUNTER_PRIORITY[bucket] || []).map(resolveUnit).filter(Boolean);
            const chosen = candidates.find((id) => canBuild(id));
            if (chosen) {
                addWeight(chosen, bucketShare);
            }
        }
        for (const [unitId, share] of Object.entries(fallback)) {
            addWeight(resolveUnit(unitId), share * (1 - counterWeight));
        }
    }

    // If prerequisites filtered out every preferred unit, fall back to any unlocked combat unit.
    if (Object.keys(weights).length === 0) {
        const fallbackCandidates = [
            ...["rocket", "rifle", "scout", "light-tank", "main-tank"].map(resolveUnit).filter(Boolean),
            ...(unitDefs ? rosterForFaction(unitDefs, faction, "units").filter((d) => d.weapon).map((d) => d.id) : [])
        ];
        for (const fallbackId of fallbackCandidates) {
            if (canBuild(fallbackId)) {
                weights[fallbackId] = 1;
                break;
            }
        }
    }

    const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
    if (totalWeight <= 0) return {};

    const counters = expected.map((kind) => (COUNTER_PRIORITY[kind] ?? []).map(resolveUnit).find((id) => canBuild(id))).filter(Boolean);
    const shares = {};
    const add = (id, share) => {
        shares[id] = (shares[id] || 0) + share;
    };
    const seenShare = counters.length > 0 ? 1 - EXPECTED_SHARE : 1;
    for (const [id, weight] of Object.entries(weights)) add(id, (weight / totalWeight) * seenShare);
    for (const id of counters) add(id, EXPECTED_SHARE / counters.length);
    return Object.fromEntries(Object.keys(shares).sort().map((id) => [id, shares[id]]));
}

/**
 * Choose the next combat unit to build to best counter `seenEnemies` while
 * closing the largest deficit relative to `(ownedUnits + queuedUnits)`.
 */
export function chooseNextCounterUnit({
    faction = "factionA",
    seenEnemies = null,
    ownedUnits = {},
    queuedUnits = {},
    completedBuildings = null,
    researchedTiers = null,
    unitDefs = null,
    buildingDefs = null,
    techTiers = undefined,
    canAffordUnit = null,
    expected = []
} = {}) {
    const threatProfile = buildThreatProfile(seenEnemies, { unitDefs, buildingDefs });
    const scoutId = unitDefs ? resolveForFaction("scout", "units", faction, unitDefs) : "scout";
    const scouts = readCount(ownedUnits, scoutId) + readCount(queuedUnits, scoutId);
    const hasTanks = !completedBuildings || TANKS.map((id) => (unitDefs ? resolveForFaction(id, "units", faction, unitDefs) : id))
        .some((id) => id && arePrerequisitesMet(id, completedBuildings, buildingDefs, unitDefs, techTiers, faction, researchedTiers));
    // Asked for something it can pay for right now, a scout is still better than nothing
    const isSaving = hasTanks && typeof canAffordUnit !== "function";
    const desired = computeDesiredComposition({
        faction,
        threatProfile,
        completedBuildings,
        researchedTiers,
        unitDefs,
        buildingDefs,
        techTiers,
        enoughOf: isSaving && scouts >= MAX_SCOUTS ? new Set([scoutId]) : null,
        expected
    });
    const desiredIds = Object.keys(desired);
    if (desiredIds.length === 0) return null;

    // Total current army size counts combat units already owned or queued.
    const countIds = new Set(desiredIds);
    for (const key of Object.keys(ownedUnits || {})) {
        if (lookupDef(unitDefs, key)?.weapon) countIds.add(key);
    }
    for (const key of Object.keys(queuedUnits || {})) {
        if (lookupDef(unitDefs, key)?.weapon) countIds.add(key);
    }
    let totalArmy = 0;
    for (const id of countIds) {
        totalArmy += readCount(ownedUnits, id) + readCount(queuedUnits, id);
    }

    let best = null;
    for (const unitId of desiredIds) {
        if (typeof canAffordUnit === "function" && !canAffordUnit(unitId)) continue;
        const currentCount = readCount(ownedUnits, unitId) + readCount(queuedUnits, unitId);
        const currentShare = totalArmy > 0 ? currentCount / totalArmy : 0;
        const targetShare = desired[unitId];
        const deficit = targetShare - currentShare;

        if (
            !best ||
            deficit > best.deficit + 1e-9 ||
            (Math.abs(deficit - best.deficit) <= 1e-9 && targetShare > best.targetShare + 1e-9) ||
            (Math.abs(deficit - best.deficit) <= 1e-9 && Math.abs(targetShare - best.targetShare) <= 1e-9 && unitId < best.itemId)
        ) {
            best = {
                itemId: unitId,
                producer: getProducerForUnit(unitId, unitDefs, buildingDefs, faction),
                targetShare,
                currentShare,
                deficit
            };
        }
    }

    if (!best && typeof canAffordUnit === "function" && unitDefs) {
        const enoughSet = isSaving && scouts >= MAX_SCOUTS ? new Set([scoutId]) : null;
        for (const def of rosterForFaction(unitDefs, faction, "units")) {
            const unitId = def?.id;
            if (!unitId || !def.weapon || enoughSet?.has(unitId)) continue;
            if (
                completedBuildings
                && !arePrerequisitesMet(unitId, completedBuildings, buildingDefs, unitDefs, techTiers, faction, researchedTiers)
            ) {
                continue;
            }
            if (!canAffordUnit(unitId)) continue;
            const currentCount = readCount(ownedUnits, unitId) + readCount(queuedUnits, unitId);
            const currentShare = totalArmy > 0 ? currentCount / totalArmy : 0;
            const deficit = -currentShare;
            if (
                !best
                || deficit > best.deficit + 1e-9
                || (Math.abs(deficit - best.deficit) <= 1e-9 && unitId < best.itemId)
            ) {
                best = {
                    itemId: unitId,
                    producer: getProducerForUnit(unitId, unitDefs, buildingDefs, faction),
                    targetShare: 0,
                    currentShare,
                    deficit
                };
            }
        }
    }

    if (!best) return null;

    const dominantBucket = THREAT_BUCKETS.reduce((top, b) => (
        threatProfile[b] > (top ? threatProfile[top] : 0) ? b : top
    ), null);
    return {
        itemId: best.itemId,
        producer: best.producer,
        reason: dominantBucket ? `counter:${dominantBucket}` : "default-mix",
        targetShare: best.targetShare,
        currentShare: best.currentShare
    };
}

/**
 * Behaviour-tree action node that selects a fog-honest counter unit from
 * blackboard intel and issues a player-identical `COMMAND_TYPES.BUILD` command.
 */
export class ArmyCounterActionNode extends TreeNode {
    constructor({ unitDefs = null, buildingDefs = null, canAffordUnit = null } = {}, name = "ArmyCounterAction") {
        super(name);
        this.unitDefs = unitDefs;
        this.buildingDefs = buildingDefs;
        this.canAffordUnit = canAffordUnit;
    }

    tick(_dtMs, context) {
        if (!context || !context.commandSystem || !context.blackboard) {
            return NodeStatus.FAILURE;
        }
        const bb = context.blackboard;
        const seenEnemies = bb.get("seenEnemies", null);
        const ownedUnits = bb.get("ownedCounts", {});
        const queuedUnits = bb.get("queuedCounts", {});
        const completedBuildings = bb.get("completedBuildings", ownedUnits);
        const producerIds = bb.get("producerIds", null);
        const canEnqueue = bb.get("canEnqueue", null);

        const choice = chooseNextCounterUnit({
            faction: context.faction,
            seenEnemies,
            ownedUnits,
            queuedUnits,
            completedBuildings,
            unitDefs: this.unitDefs,
            buildingDefs: this.buildingDefs,
            canAffordUnit: this.canAffordUnit
        });
        if (!choice) return NodeStatus.FAILURE;
        if (typeof canEnqueue === "function" && !canEnqueue(choice.producer)) {
            return NodeStatus.FAILURE;
        }

        const buildingId = producerIds ? (producerIds[choice.producer] ?? null) : null;
        const payload = { itemId: choice.itemId, category: "unit" };
        if (buildingId !== null && buildingId !== undefined) {
            payload.buildingId = buildingId;
        }
        const cmd = context.issueCommand(COMMAND_TYPES.BUILD, payload);
        return cmd ? NodeStatus.SUCCESS : NodeStatus.FAILURE;
    }
}

/** Convenience factory matching AI01/AI02 style. */
export function createArmyCounterNode(options) {
    return new ArmyCounterActionNode(options);
}
