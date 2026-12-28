/**
 * Tech tree: what a faction can build, from the buildings it owns.
 *
 * Every unit, building and resource has a `tier` (1 to 4). `rules.json` lists
 * the buildings that open each tier in `techTiers`, and an item can also name
 * its own `prerequisites`. Losing a building closes what it opened.
 *
 * Plain logic with no PIXI or DOM access.
 */

export const TIERS = Object.freeze([1, 2, 3, 4]);

import { coveredIdOf, roleOf } from "../../data/capabilities.js";
import { sideOf } from "../combat/targeting.js";

/** Ids (and covered role ids, when provided) of the finished buildings a side owns. */
export function ownedBuildings(entities, faction, buildingDefs = null) {
    const owned = new Set();
    for (const entity of entities) {
        if (!entity.active) continue;
        const building = entity.getComponent("BuildingComponent");
        if (!building || sideOf(entity) !== faction || building.constructing) continue;
        const id = building.buildingType;
        owned.add(id);
        const def = buildingDefs instanceof Map ? buildingDefs.get(id) : buildingDefs?.[id];
        const role = roleOf(def ?? id, buildingDefs, building.faction, "buildings");
        if (role) owned.add(role);
        const covers = coveredIdOf(def, building.faction, "buildings");
        if (covers) owned.add(covers);
    }
    return owned;
}

/**
 * Normalized research specification for a tier (`{ tier, buildings, seconds, costs }`).
 * Accepts either the structured B10 object or legacy building-id array format.
 */
export function tierSpec(techTiers, tier) {
    const numTier = Number(tier);
    const entry = techTiers?.[String(tier)] ?? techTiers?.[tier];
    if (Array.isArray(entry)) {
        return { tier: numTier, buildings: entry, seconds: 0, costs: {} };
    }
    if (entry && typeof entry === "object") {
        return {
            tier: numTier,
            buildings: Array.isArray(entry.buildings) ? entry.buildings : [],
            seconds: Math.max(0, Number(entry.seconds) || 0),
            costs: entry.costs && typeof entry.costs === "object" ? entry.costs : {}
        };
    }
    return { tier: numTier, buildings: [], seconds: 0, costs: {} };
}

/** Required prerequisite building ids to open or start researching `tier`. */
export function tierBuildings(techTiers, tier) {
    return tierSpec(techTiers, tier).buildings;
}

/** Whether `tier` has been researched (tier 1 is always open). */
export function hasResearchedTier(researched, tier) {
    const numTier = Number(tier);
    if (numTier <= 1) return true;
    if (researched instanceof Set) return researched.has(numTier);
    if (Array.isArray(researched)) return researched.includes(numTier);
    return Boolean(researched?.[numTier]);
}

/**
 * The highest open tier. Tiers open in order: tier 3 needs everything tier 2
 * needs, and no tier >= 2 opens until it has been researched (B10 / Q74).
 *
 * @param {Object<string, object|string[]>} techTiers - `rules.techTiers`
 * @param {Set<string>} owned - building ids
 * @param {Set<number>|number[]|Object<string, boolean>} [researched] - completed research tiers
 */
export function currentTier(techTiers, owned, researched = new Set([1])) {
    let open = 1;
    for (const tier of TIERS.slice(1)) {
        const req = tierBuildings(techTiers, tier);
        if (!hasResearchedTier(researched, tier) || !req.every((id) => owned.has(id))) break;
        open = tier;
    }
    return open;
}

/** Buildings still needed before an item can be built, in the order the tiers ask for them. */
export function missingBuildings(def, techTiers, owned) {
    const needed = TIERS.slice(1).filter((tier) => tier <= def.tier).flatMap((tier) => tierBuildings(techTiers, tier));
    return [...new Set([...needed, ...(def.prerequisites || [])])].filter((id) => !owned.has(id));
}

/** Lowest tier (`2..def.tier`) that still needs to be researched before `def` unlocks, or `null`. */
export function missingResearchTier(def, researched = new Set([1])) {
    const targetTier = def?.tier || 1;
    for (const tier of TIERS.slice(1)) {
        if (tier > targetTier) break;
        if (!hasResearchedTier(researched, tier)) return tier;
    }
    return null;
}

/**
 * Information on the next unresearched tier (`2`, `3`, or `4`), or `null` when
 * Tier 4 is already researched.
 */
export function nextTierResearch(techTiers, owned, researched = new Set([1])) {
    const tier = TIERS.slice(1).find((t) => !hasResearchedTier(researched, t));
    if (!tier) return null;
    const buildings = [...new Set(TIERS.slice(1).filter((t) => t <= tier).flatMap((t) => tierBuildings(techTiers, t)))];
    const missing = buildings.filter((id) => !owned.has(id));
    const spec = tierSpec(techTiers, tier);
    return {
        tier,
        buildings,
        missingBuildings: missing,
        canStart: missing.length === 0,
        seconds: spec.seconds,
        costs: spec.costs
    };
}

/**
 * Every item with whether it can be built now and what is missing if not.
 *
 * @param {Iterable<object>} defs - unit or building definitions
 * @returns {{id: string, tier: number, unlocked: boolean, missing: string[], missingTier: number|null}[]}
 */
export function buildOptions(defs, techTiers, owned, researched = new Set([1])) {
    return [...defs].map((def) => {
        const missing = missingBuildings(def, techTiers, owned);
        const missingTier = missingResearchTier(def, researched);
        return {
            id: def.id,
            tier: def.tier,
            unlocked: missing.length === 0 && missingTier === null,
            missing,
            missingTier
        };
    });
}

/** Ids of the resources that are in play at a tier. */
export function unlockedResources(resources, tier) {
    return Object.values(resources).filter((resource) => resource.tier <= tier).map(({ id }) => id);
}

/**
 * Costs that use a resource from a later tier than the item itself.
 *
 * @returns {{path: string, message: string}[]} empty when valid
 */
export function lockedCostErrors(def, resources) {
    return Object.entries(def?.costs || {})
        .filter(([id, amount]) => amount > 0 && resources?.[id]?.tier > def.tier)
        .map(([id]) => ({
            path: `costs.${id}`,
            message: `uses a resource from tier ${resources[id].tier}, but the item is tier ${def.tier}`
        }));
}

/**
 * Tier research costs that use a resource not yet unlocked before that tier opens (Q59).
 * Researching tier `T` may only spend resources with `resource.tier < T`.
 *
 * @returns {{path: string, message: string}[]} empty when valid
 */
export function lockedTierResearchErrors(techTiers, resources) {
    const out = [];
    for (const tierKey of Object.keys(techTiers || {})) {
        if (tierKey.startsWith("_")) continue;
        const targetTier = Number(tierKey);
        const maxResourceTier = targetTier - 1;
        const costs = tierSpec(techTiers, targetTier).costs;
        for (const [resId, amount] of Object.entries(costs)) {
            if (amount > 0 && resources?.[resId]?.tier > maxResourceTier) {
                out.push({
                    path: `techTiers.${tierKey}.costs.${resId}`,
                    message: `uses a resource from tier ${resources[resId].tier}, but researching tier ${targetTier} can only spend resources from tier ${maxResourceTier} or lower`
                });
            }
        }
    }
    return out;
}
