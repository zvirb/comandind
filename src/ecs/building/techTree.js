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
 * The highest open tier. Tiers open in order: tier 3 needs everything tier 2 needs.
 *
 * @param {Object<string, string[]>} techTiers - `rules.techTiers`
 * @param {Set<string>} owned - building ids
 */
export function currentTier(techTiers, owned) {
    let open = 1;
    for (const tier of TIERS.slice(1)) {
        if (!techTiers[tier].every((id) => owned.has(id))) break;
        open = tier;
    }
    return open;
}

/** Buildings still needed before an item can be built, in the order the tiers ask for them. */
export function missingBuildings(def, techTiers, owned) {
    const needed = TIERS.slice(1).filter((tier) => tier <= def.tier).flatMap((tier) => techTiers[tier]);
    return [...new Set([...needed, ...(def.prerequisites || [])])].filter((id) => !owned.has(id));
}

/**
 * Every item with whether it can be built now and what is missing if not.
 *
 * @param {Iterable<object>} defs - unit or building definitions
 * @returns {{id: string, tier: number, unlocked: boolean, missing: string[]}[]}
 */
export function buildOptions(defs, techTiers, owned) {
    return [...defs].map((def) => {
        const missing = missingBuildings(def, techTiers, owned);
        return { id: def.id, tier: def.tier, unlocked: missing.length === 0, missing };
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
