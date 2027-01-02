/**
 * Data-driven faction build orders and behaviour-tree executor (AI02).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 * Issues player-identical `COMMAND_TYPES.BUILD` commands through AI01's
 * `CommandSystem.enqueue()` bridge.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { createSeededRng } from "../../core/seededRandom.js";
import { coveredIdOf, resolveForFaction, roleOf } from "../../data/capabilities.js";
import { hasResearchedTier, tierBuildings } from "../../ecs/building/techTree.js";
import { NodeStatus, TreeNode } from "../behaviorTree/TreeNode.js";

export const DEFAULT_TIER2_TARGET_MS = 90000;
export const DEFAULT_TECH_TIERS = Object.freeze({
    2: Object.freeze(["refinery", "factory"]),
    3: Object.freeze(["radar"]),
    4: Object.freeze(["tech", "repair"])
});

/** Zero-I/O fallback mirroring `public/assets/data/buildOrders.json`. */
export const DEFAULT_BUILD_ORDERS = Object.freeze({
    factionA: Object.freeze({
        openings: Object.freeze([
            Object.freeze({
                id: "fortified-economy",
                name: "Fortified Economy",
                targetTier2TimeMs: DEFAULT_TIER2_TARGET_MS,
                steps: Object.freeze([
                    Object.freeze({ itemId: "power", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "refinery", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "barracks", "category": "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "factory", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "rifle", category: "unit", producer: "barracks", targetCount: 2 })
                ])
            }),
            Object.freeze({
                id: "early-barracks",
                name: "Early Barracks Defence",
                targetTier2TimeMs: DEFAULT_TIER2_TARGET_MS,
                steps: Object.freeze([
                    Object.freeze({ itemId: "power", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "barracks", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "refinery", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "factory", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "rifle", category: "unit", producer: "barracks", targetCount: 1 })
                ])
            })
        ])
    }),
    factionB: Object.freeze({
        openings: Object.freeze([
            Object.freeze({
                id: "fast-raider",
                name: "Fast Raider",
                targetTier2TimeMs: DEFAULT_TIER2_TARGET_MS,
                steps: Object.freeze([
                    Object.freeze({ itemId: "power", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "refinery", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "factory", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "scout", category: "unit", producer: "factory", targetCount: 1 })
                ])
            }),
            Object.freeze({
                id: "raider-infantry",
                name: "Raider Infantry",
                targetTier2TimeMs: DEFAULT_TIER2_TARGET_MS,
                steps: Object.freeze([
                    Object.freeze({ itemId: "power", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "barracks", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "refinery", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "rifle", category: "unit", producer: "barracks", targetCount: 2 }),
                    Object.freeze({ itemId: "factory", category: "building", producer: "hq", targetCount: 1 })
                ])
            })
        ])
    }),
    factionC: Object.freeze({
        openings: Object.freeze([
            Object.freeze({
                id: "dual-power-tech",
                name: "Dual-Power Tech",
                targetTier2TimeMs: DEFAULT_TIER2_TARGET_MS,
                steps: Object.freeze([
                    Object.freeze({ itemId: "power", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "refinery", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "factory", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "power", category: "building", producer: "hq", targetCount: 2 })
                ])
            }),
            Object.freeze({
                id: "steady-tech",
                name: "Steady Tech Ramp",
                targetTier2TimeMs: DEFAULT_TIER2_TARGET_MS,
                steps: Object.freeze([
                    Object.freeze({ itemId: "power", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "refinery", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "barracks", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "factory", category: "building", producer: "hq", targetCount: 1 }),
                    Object.freeze({ itemId: "power", category: "building", producer: "hq", targetCount: 2 })
                ])
            })
        ])
    })
});

function readCount(mapOrObj, key) {
    if (!mapOrObj) return 0;
    if (mapOrObj instanceof Map) return Math.max(0, Number(mapOrObj.get(key)) || 0);
    return Math.max(0, Number(mapOrObj[key]) || 0);
}

function ownedBuildingIds(completedBuildings) {
    if (!completedBuildings) return [];
    if (completedBuildings instanceof Set) return [...completedBuildings];
    if (Array.isArray(completedBuildings)) return completedBuildings;
    if (completedBuildings instanceof Map) {
        return [...completedBuildings.entries()].filter(([, qty]) => Number(qty) > 0).map(([key]) => key);
    }
    return Object.entries(completedBuildings).filter(([, qty]) => Number(qty) > 0).map(([key]) => key);
}

function hasCompleted(completedBuildings, id, buildingDefs = null, faction = null) {
    if (!completedBuildings) return false;
    if (completedBuildings instanceof Set && completedBuildings.has(id)) return true;
    if (Array.isArray(completedBuildings) && completedBuildings.includes(id)) return true;
    if (!(completedBuildings instanceof Set) && !Array.isArray(completedBuildings) && readCount(completedBuildings, id) > 0) {
        return true;
    }
    if (!buildingDefs) return false;
    const targetDef = lookupDef(buildingDefs, id);
    const targetNorm = targetDef && !targetDef.id ? { ...targetDef, id } : targetDef;
    const targetRole = roleOf(targetNorm ?? id, buildingDefs, faction, "buildings");
    return ownedBuildingIds(completedBuildings).some((ownedId) => {
        const rawDef = lookupDef(buildingDefs, ownedId);
        const def = rawDef && !rawDef.id ? { ...rawDef, id: ownedId } : rawDef;
        return roleOf(def ?? ownedId, buildingDefs, faction, "buildings") === targetRole
            || coveredIdOf(def ?? { id: ownedId }, faction, "buildings") === id;
    });
}

/** Validate and normalize a raw `buildOrders.json` payload into a Map keyed by faction id. */
export function normalizeBuildOrders(raw) {
    const out = new Map();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    for (const [factionId, entry] of Object.entries(raw)) {
        if (factionId.startsWith("_") || !entry || typeof entry !== "object") continue;
        const openings = Array.isArray(entry.openings) ? entry.openings : [];
        const normalized = [];
        for (const op of openings) {
            if (!op || !op.id || !Array.isArray(op.steps)) continue;
            const steps = op.steps
                .filter((s) => s && s.itemId && (s.category === "building" || s.category === "unit") && s.producer)
                .map((s) => ({
                    itemId: String(s.itemId),
                    category: s.category,
                    producer: String(s.producer),
                    targetCount: Math.max(1, Math.trunc(Number(s.targetCount) || 1))
                }));
            normalized.push({
                id: String(op.id),
                name: String(op.name || op.id),
                targetTier2TimeMs: Math.max(1, Number(op.targetTier2TimeMs) || DEFAULT_TIER2_TARGET_MS),
                steps
            });
        }
        out.set(factionId, normalized);
    }
    return out;
}

/**
 * Deterministically select an opening build order for `factionId`.
 * Uses `openingId` if provided and present; otherwise picks via `createSeededRng(seed)`.
 */
export function selectBuildOrder(factionId, {
    buildOrders = DEFAULT_BUILD_ORDERS,
    openingId = null,
    seed = 1
} = {}) {
    const normalized = buildOrders instanceof Map ? buildOrders : normalizeBuildOrders(buildOrders);
    const list = normalized.get(factionId) || normalized.get("factionA") || [];
    if (list.length === 0) return null;
    if (openingId) {
        const match = list.find((op) => op.id === openingId);
        if (match) return match;
    }
    const rng = createSeededRng(seed);
    return rng.pick(list);
}

/**
 * The same opening with a farm right after the refinery. Food runs out after the first two or three units otherwise, and
 * then nobody can be trained, however much steel lies there (AI53).
 */
export function withEarlyFarm(opening) {
    if (!opening || opening.steps.some(({ itemId }) => itemId === "farm")) return opening;
    const steps = [...opening.steps];
    steps.splice(steps.findIndex(({ itemId }) => itemId === "refinery") + 1, 0, {
        itemId: "farm", category: "building", producer: "hq", targetCount: 1
    });
    return { ...opening, steps };
}

/** Check whether `completedBuildings` satisfies all buildings required for `tier` (and optional `researchedTiers`). */
export function hasReachedTechTier(
    completedBuildings,
    tier = 2,
    techTiers = DEFAULT_TECH_TIERS,
    buildingDefs = null,
    faction = null,
    researchedTiers = null
) {
    const source = techTiers?.[String(tier)] !== undefined || techTiers?.[tier] !== undefined ? techTiers : DEFAULT_TECH_TIERS;
    const required = tierBuildings(source, tier);
    if (!Array.isArray(required) || required.length === 0) return false;
    if (researchedTiers !== null && !hasResearchedTier(researchedTiers, tier)) return false;
    return required.every((buildingId) => hasCompleted(completedBuildings, buildingId, buildingDefs, faction));
}

/** Lookup a definition in a Map or plain object. */
function lookupDef(defs, id) {
    if (!defs) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

/** Check whether all prerequisites AND tech-tier buildings (and optional `researchedTiers`) for `itemId` are met. */
export function arePrerequisitesMet(
    itemId,
    completedBuildings,
    buildingDefs = null,
    unitDefs = null,
    techTiers = DEFAULT_TECH_TIERS,
    faction = null,
    researchedTiers = null
) {
    const def = lookupDef(buildingDefs, itemId) || lookupDef(unitDefs, itemId);
    if (!def) return true;
    if (Array.isArray(def.prerequisites) && !def.prerequisites.every((req) => hasCompleted(completedBuildings, req, buildingDefs, faction))) {
        return false;
    }
    if (Number.isInteger(def.tier) && def.tier >= 2) {
        for (let t = 2; t <= def.tier; t++) {
            if (!hasReachedTechTier(completedBuildings, t, techTiers, buildingDefs, faction, researchedTiers)) return false;
        }
    }
    return true;
}

/**
 * Steps strictly through a faction's opening build order, waiting for
 * prerequisite buildings before issuing dependent steps.
 */
export class BuildOrderExecutor {
    constructor({
        faction = "factionA",
        opening = null,
        buildingDefs = null,
        unitDefs = null,
        techTiers = DEFAULT_TECH_TIERS,
        seed = 1
    } = {}) {
        this.faction = String(faction);
        this.opening = opening || selectBuildOrder(this.faction, { seed });
        this.buildingDefs = buildingDefs;
        this.unitDefs = unitDefs;
        this.techTiers = techTiers || DEFAULT_TECH_TIERS;
    }

    resolveStep(step) {
        if (!this.buildingDefs && !this.unitDefs) return step;
        const itemDefs = step.category === "building" ? this.buildingDefs : this.unitDefs;
        const itemKind = step.category === "building" ? "buildings" : "units";
        const itemId = itemDefs ? resolveForFaction(step.itemId, itemKind, this.faction, itemDefs) : step.itemId;
        const producer = this.buildingDefs ? resolveForFaction(step.producer, "buildings", this.faction, this.buildingDefs) : step.producer;
        if (!itemId || !producer) return null;
        if (itemId === step.itemId && producer === step.producer) return step;
        return { ...step, itemId, producer };
    }

    /**
     * Return the next build-order step ready to enqueue, or `null` when either
     * the opening is complete or the next step is waiting on its producer/prerequisites.
     */
    getNextStep({ ownedCounts = {}, queuedCounts = {}, completedBuildings = null } = {}) {
        if (!this.opening || !Array.isArray(this.opening.steps)) return null;
        const completed = completedBuildings || ownedCounts;

        for (const rawStep of this.opening.steps) {
            const step = this.resolveStep(rawStep);
            if (!step) continue;
            const total = readCount(ownedCounts, step.itemId) + readCount(queuedCounts, step.itemId);
            if (total >= step.targetCount) {
                continue;
            }
            if (!hasCompleted(completed, step.producer, this.buildingDefs, this.faction)) {
                return null;
            }
            if (!arePrerequisitesMet(step.itemId, completed, this.buildingDefs, this.unitDefs, this.techTiers, this.faction)) {
                return null;
            }
            return step;
        }
        return null;
    }

    /** True once every step in the opening meets its target owned count. */
    isComplete(ownedCounts = {}) {
        if (!this.opening || !Array.isArray(this.opening.steps)) return true;
        return this.opening.steps.every((rawStep) => {
            const step = this.resolveStep(rawStep);
            if (!step) return true;
            return readCount(ownedCounts, step.itemId) >= step.targetCount;
        });
    }

    /** True once all Tier 2 prerequisite buildings (`refinery`, `factory`) are complete. */
    hasReachedTier2(completedBuildings = {}) {
        return hasReachedTechTier(completedBuildings, 2, this.techTiers, this.buildingDefs, this.faction);
    }
}

/**
 * Behaviour-tree leaf node that reads base counts from the Blackboard and
 * emits the next build-order `COMMAND_TYPES.BUILD` command via AI01.
 */
export class BuildOrderActionNode extends TreeNode {
    constructor(executor, name = "BuildOrderAction") {
        super(name);
        this.executor = executor;
    }

    tick(_dtMs, context) {
        if (!context || !context.commandSystem || !context.blackboard || !this.executor) {
            return NodeStatus.FAILURE;
        }
        const ownedCounts = context.blackboard.get("ownedCounts", {});
        const queuedCounts = context.blackboard.get("queuedCounts", {});
        const completedBuildings = context.blackboard.get("completedBuildings", ownedCounts);
        const producerIds = context.blackboard.get("producerIds", null);
        const canEnqueue = context.blackboard.get("canEnqueue", null);

        const step = this.executor.getNextStep({ ownedCounts, queuedCounts, completedBuildings });
        if (!step) return NodeStatus.FAILURE;
        if (typeof canEnqueue === "function" && !canEnqueue(step.producer)) {
            return NodeStatus.FAILURE;
        }

        const buildingId = producerIds ? (producerIds[step.producer] ?? null) : null;
        const payload = {
            itemId: step.itemId,
            category: step.category
        };
        if (buildingId !== null && buildingId !== undefined) {
            payload.buildingId = buildingId;
        }
        const cmd = context.issueCommand(COMMAND_TYPES.BUILD, payload);
        return cmd ? NodeStatus.SUCCESS : NodeStatus.FAILURE;
    }
}

/** Convenience factory matching AI01's tree builder style. */
export function createBuildOrderNode(executor) {
    return new BuildOrderActionNode(executor);
}
