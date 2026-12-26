/**
 * Per-faction stockpile management and step-by-step recipe spending (EC04).
 *
 * Deducts 10-resource recipe costs incrementally as units/buildings construct,
 * substituting spare `clean-energy` for `dirty-energy` (never vice versa).
 * When any required resource for the current step is missing, the build pauses
 * without losing progress or deducting a partial step, and names the missing
 * resource clearly for the player.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import {
    RESOURCE_IDS,
    canAfford,
    createResourcePool,
    getMissingResources,
    normalizeCost
} from "../../game/resources.js";
import {
    addFactionResource,
    getFactionResources,
    spendFactionResources
} from "../../game/matchState.js";

export const RESOURCE_DISPLAY_NAMES = Object.freeze({
    food: "Food",
    concrete: "Concrete",
    steel: "Steel",
    diesel: "Diesel",
    copper: "Copper",
    crystal: "Cherenkovite",
    plastics: "Plastics",
    helium: "Helium",
    "dirty-energy": "Dirty Energy",
    "clean-energy": "Clean Energy"
});

/** Human-readable name for a resource ID (e.g. `"clean-energy"` -> `"Clean Energy"`). */
export function getResourceDisplayName(resourceId) {
    return RESOURCE_DISPLAY_NAMES[resourceId] || String(resourceId);
}

/** Format a player-facing pause notice naming the missing resource(s). */
export function formatPausedBuildReason(missingResource) {
    if (!missingResource) return null;
    if (Array.isArray(missingResource)) {
        const names = missingResource.map(getResourceDisplayName).join(", ");
        return names ? `Paused: waiting for ${names}` : null;
    }
    return `Paused: waiting for ${getResourceDisplayName(missingResource)}`;
}

/**
 * Split a 10-resource integer recipe cost into `totalSteps` discrete payments
 * whose sum matches `normalizeCost(cost)` exactly with zero drift.
 */
export function buildPaymentSchedule(cost, totalSteps) {
    const steps = Math.max(1, Math.trunc(Number(totalSteps) || 1));
    const total = normalizeCost(cost);
    const schedule = Array.from({ length: steps }, () => createResourcePool());

    for (const id of RESOURCE_IDS) {
        const amount = total[id];
        if (amount <= 0) continue;
        let allocated = 0;
        for (let i = 0; i < steps; i++) {
            const target = Math.floor((amount * (i + 1)) / steps);
            const slice = target - allocated;
            schedule[i][id] = slice;
            allocated = target;
        }
    }
    return schedule;
}

/**
 * Create a JSON-serializable staged build state for a faction recipe.
 */
export function createStagedBuild({ id, faction, cost, totalSteps = 1 }) {
    const steps = Math.max(1, Math.trunc(Number(totalSteps) || 1));
    const normalizedCost = normalizeCost(cost);
    return {
        id: id || "build",
        faction,
        cost: normalizedCost,
        paid: createResourcePool(),
        totalSteps: steps,
        completedSteps: 0,
        schedule: buildPaymentSchedule(normalizedCost, steps),
        paused: false,
        missingResource: null,
        missingLabel: null,
        missingResources: null,
        completed: false
    };
}

/**
 * Advance a staged build by one step, deducting that step's recipe cost from
 * the faction's stockpile (allowing `clean-energy` to stand in for `dirty-energy`).
 * If any resource is short, pauses without deducting or advancing.
 */
export function advanceStagedBuild(match, build) {
    if (!build || build.completed) {
        return {
            status: "completed",
            progressed: false,
            stepCost: null,
            missingResource: null,
            missingLabel: null,
            missingResources: null,
            pausedMessage: null
        };
    }

    const pool = getFactionResources(match, build.faction);
    const stepCost = build.schedule[build.completedSteps] || createResourcePool();

    if (!canAfford(pool, stepCost)) {
        const shortfall = getMissingResources(pool, stepCost);
        const missingList = RESOURCE_IDS.filter((id) => shortfall[id] > 0);
        const primary = missingList[0] || null;
        const label = primary ? getResourceDisplayName(primary) : null;

        build.paused = true;
        build.missingResource = primary;
        build.missingLabel = label;
        build.missingResources = shortfall;

        return {
            status: "paused",
            progressed: false,
            stepCost,
            missingResource: primary,
            missingLabel: label,
            missingResources: shortfall,
            pausedMessage: formatPausedBuildReason(missingList)
        };
    }

    const before = { ...pool };
    spendFactionResources(match, build.faction, stepCost);
    for (const id of RESOURCE_IDS) {
        build.paid[id] += Math.max(0, (before[id] || 0) - (pool[id] || 0));
    }

    build.paused = false;
    build.missingResource = null;
    build.missingLabel = null;
    build.missingResources = null;
    build.completedSteps += 1;
    build.completed = build.completedSteps >= build.totalSteps;

    return {
        status: build.completed ? "completed" : "building",
        progressed: true,
        stepCost,
        missingResource: null,
        missingLabel: null,
        missingResources: null,
        pausedMessage: null
    };
}

/**
 * Cancel a staged build and refund all already-deducted resources back to its faction.
 */
export function cancelStagedBuild(match, build) {
    if (!build) return createResourcePool();
    const refunded = createResourcePool();
    for (const id of RESOURCE_IDS) {
        const amount = build.paid[id] || 0;
        if (amount > 0) {
            addFactionResource(match, build.faction, id, amount);
            refunded[id] = amount;
            build.paid[id] = 0;
        }
    }
    build.paused = false;
    build.missingResource = null;
    build.missingLabel = null;
    build.missingResources = null;
    return refunded;
}
