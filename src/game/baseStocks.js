/**
 * Every base has its own stock (Markus, 27 Dec 2026: "A base spends only what
 * was delivered to it or what its pipeline or railway brings. Global shows all
 * bases added up.").
 *
 * `match.resources[faction]` stays the total of a faction. `match.bases[faction]`
 * says how it is spread: `{ id, depots: [{ id, x, y }], goods }` per base. A
 * depot is a building that takes deliveries (headquarters, refinery); depots
 * near each other are one base, named after its oldest depot. Before the first
 * depot stands there are no bases, and the goods wait in the total.
 *
 * Energy is not kept in any base: it is electricity, so no pipe or train has to
 * bring it, and every base spends from the total.
 *
 * Code that changes a stock does it through `atBase`, which keeps both in step.
 * Pure logic, no PIXI or DOM.
 */

import { recordGoodsIn } from "./setEnd.js";
import { FACTION_IDS, RESOURCE_IDS } from "../data/gameData.js";
import { addFactionResource, canFactionAfford, getFactionResources, spendFactionResources } from "./matchState.js";
import { attachUniqueFactionAliases, resolveSideId, sidesOfMatch } from "./players.js";
import { createResourcePool, getMissingResources, normalizeCost } from "./resources.js";

export const DEPOT_TYPES = Object.freeze(["hq", "refinery", "supply-dump"]);
export const SUPPLY_DUMP_CAPACITY = 60;
const ENERGY = Object.freeze(["dirty-energy", "clean-energy"]);
/** The materials that lie in a base. */
export const STORED_IDS = Object.freeze(RESOURCE_IDS.filter((id) => !ENERGY.includes(id)));
/** Depots this near each other are one base, and buildings this near a depot belong to it. */
export const BASE_REACH_TILES = 20;

/** The faction's bases, the oldest first. */
export function basesOf(match, faction) {
    const side = resolveSideId(match, faction);
    return match.bases?.[side] ?? [];
}

/** The base that a depot belongs to, or null. */
export function baseOfDepot(match, faction, depotId) {
    return basesOf(match, faction).find(({ depots }) => depots.some(({ id }) => id === depotId)) ?? null;
}

/** The base whose depot is nearest to a point in pixels, or null when none is within `reach`. */
export function baseAt(match, faction, x, y, reach = Infinity) {
    let best = null;
    let bestDistance = reach;
    for (const base of basesOf(match, faction)) {
        for (const depot of base.depots) {
            const distance = Math.hypot(depot.x - x, depot.y - y);
            if (distance <= bestDistance && !(best && distance === bestDistance)) {
                best = base;
                bestDistance = distance;
            }
        }
    }
    return best;
}

/**
 * Run something that reads or changes the faction's stock on one base only.
 * `change` gets a match whose resources for this faction are the base's own.
 * Without a base it gets the real match, so callers need no second path.
 */
export function atBase(match, faction, base, change) {
    if (!base) return change(match);
    const side = resolveSideId(match, faction);
    const total = match.resources[side];
    for (const id of ENERGY) base.goods[id] = total[id];
    const before = { ...base.goods };
    const view = Object.create(match, {
        resources: { value: { ...match.resources, [side]: base.goods }, enumerable: true }
    });
    if (match.players) attachUniqueFactionAliases(view.resources, match.players);
    const result = change(view);
    // The view keeps what is written to it, such as smog from burnt fuel, so hand that on
    for (const key of Object.keys(view)) {
        if (key !== "resources") match[key] = view[key];
    }
    for (const id of RESOURCE_IDS) total[id] += base.goods[id] - before[id];
    for (const id of ENERGY) base.goods[id] = 0;
    return result;
}

/** Total stored (non-energy) goods held in a single base. */
export function baseStoredTotal(base) {
    if (!base?.goods) return 0;
    let total = 0;
    for (const id of STORED_IDS) total += base.goods[id] || 0;
    return total;
}

/** True when every depot in a base is a supply dump (no HQ or refinery merged yet). */
export function isStandaloneSupplyDumpBase(base) {
    return Boolean(base?.depots?.length > 0 && base.depots.every((d) => d.buildingType === "supply-dump"));
}

/** Maximum stored goods allowed in `base` (`dumpCapacity` for standalone supply dumps). */
export function baseStorageCapacity(base, dumpCapacity = SUPPLY_DUMP_CAPACITY) {
    return isStandaloneSupplyDumpBase(base) ? dumpCapacity : Infinity;
}

/**
 * Deliver a map of stored (non-energy) goods to a specific base, enforcing
 * standalone supply-dump capacity. Returns `{ delivered, overflow }`.
 */
export function deliverToBase(match, faction, base, goodsMap, { dumpCapacity = SUPPLY_DUMP_CAPACITY } = {}) {
    const delivered = {};
    const overflow = {};
    if (!base || !goodsMap || typeof goodsMap !== "object") {
        return { delivered, overflow };
    }
    const capacity = baseStorageCapacity(base, dumpCapacity);
    let room = Number.isFinite(capacity) ? Math.max(0, capacity - baseStoredTotal(base)) : Infinity;

    atBase(match, faction, base, (stock) => {
        for (const id of STORED_IDS) {
            const raw = Number(goodsMap[id]);
            if (!Number.isFinite(raw) || raw <= 0) continue;
            const take = Number.isFinite(room) ? Math.min(raw, room) : raw;
            if (take > 0) {
                addFactionResource(stock, faction, id, take);
                delivered[id] = take;
                if (Number.isFinite(room)) room = Math.max(0, room - take);
            }
            const leftover = raw - take;
            if (leftover > 0) overflow[id] = leftover;
        }
    });
    return { delivered, overflow };
}

/** Something was brought to the depot nearest to a point. */
export function deliverAt(match, faction, x, y, type, amount) {
    recordGoodsIn(match, faction, amount);
    return atBase(match, faction, baseAt(match, faction, x, y), (stock) => addFactionResource(stock, faction, type, amount));
}

/**
 * Spend `costs` across a faction's bases in waterfall order (B38):
 * tries `preferredBases` first, then remaining bases in age order.
 * Energy spends once from the global pool (preserving clean-energy substitution).
 * Keeps `sum(bases.goods) === match.resources[side]` exact.
 *
 * @returns {{ok: boolean, missing?: object, byBase?: {baseId: number|null, id: string, amount: number}[]}}
 */
export function spendAcrossBases(match, faction, costs, preferredBases = []) {
    const normalized = normalizeCost(costs);
    const total = getFactionResources(match, faction);
    if (!canFactionAfford(match, faction, normalized)) {
        return { ok: false, missing: getMissingResources(total, normalized) };
    }

    const side = resolveSideId(match, faction);
    const allBases = basesOf(match, side);
    const seenIds = new Set();
    const orderedBases = [];
    for (const candidate of [...preferredBases, ...allBases]) {
        if (!candidate || seenIds.has(candidate.id)) continue;
        seenIds.add(candidate.id);
        orderedBases.push(candidate);
    }

    if (orderedBases.length === 0) {
        const before = { ...total };
        spendFactionResources(match, side, normalized);
        const byBase = [];
        for (const id of RESOURCE_IDS) {
            const delta = Math.max(0, (before[id] || 0) - (total[id] || 0));
            if (delta > 0) byBase.push({ baseId: null, id, amount: delta });
        }
        return { ok: true, byBase };
    }

    const byBase = [];
    const energyCost = createResourcePool();
    let hasEnergy = false;
    for (const id of ENERGY) {
        if (normalized[id] > 0) {
            energyCost[id] = normalized[id];
            hasEnergy = true;
        }
    }
    if (hasEnergy) {
        const beforeEnergy = Object.fromEntries(ENERGY.map((id) => [id, total[id] || 0]));
        atBase(match, side, orderedBases[0], (stock) => spendFactionResources(stock, side, energyCost));
        for (const id of ENERGY) {
            const delta = Math.max(0, beforeEnergy[id] - (total[id] || 0));
            if (delta > 0) byBase.push({ baseId: null, id, amount: delta });
        }
    }

    for (const id of STORED_IDS) {
        let remaining = normalized[id] || 0;
        if (remaining <= 0) continue;
        for (const base of orderedBases) {
            if (remaining <= 1e-9) break;
            const available = Math.max(0, base.goods[id] || 0);
            if (available <= 0) continue;
            const take = Math.min(remaining, available);
            atBase(match, side, base, (stock) => addFactionResource(stock, side, id, -take));
            byBase.push({ baseId: base.id, id, amount: take });
            remaining -= take;
        }
    }

    return { ok: true, byBase };
}

/**
 * Refund previously recorded `byBase` contributions back to their originating
 * bases (falling back to `fallbackBase` or the oldest standing base if one fell).
 */
export function refundAcrossBases(match, faction, byBase = [], fallbackBase = null) {
    const side = resolveSideId(match, faction);
    const allBases = basesOf(match, side);
    const byId = new Map(allBases.map((base) => [base.id, base]));
    const fallback = (fallbackBase && byId.get(fallbackBase.id)) || allBases[0] || null;
    const refunded = createResourcePool();
    for (const entry of byBase || []) {
        if (!entry || !(entry.amount > 0) || !entry.id) continue;
        const target = entry.baseId !== null && entry.baseId !== undefined
            ? (byId.get(entry.baseId) ?? fallback)
            : fallback;
        atBase(match, side, target, (stock) => addFactionResource(stock, side, entry.id, entry.amount));
        refunded[entry.id] = (refunded[entry.id] || 0) + entry.amount;
    }
    return refunded;
}

/** Depots in groups that hang together, each group and the list sorted by age. */
function groupDepots(depots, reach) {
    const left = [...depots].sort((a, b) => a.id - b.id);
    const groups = [];
    while (left.length > 0) {
        const group = [left.shift()];
        for (let i = 0; i < group.length; i++) {
            for (let j = left.length - 1; j >= 0; j--) {
                if (Math.hypot(left[j].x - group[i].x, left[j].y - group[i].y) <= reach) group.push(...left.splice(j, 1));
            }
        }
        groups.push(group.sort((a, b) => a.id - b.id));
    }
    return groups;
}

/**
 * Bring a faction's bases in line with the depots that stand.
 *
 * Bases that grow together share one stock. When a base falls apart, the part
 * with its oldest depot that still stands keeps the stock. A base that is shot
 * down loses its goods, unless it was the last one. One that was packed up
 * hands them to the oldest base left.
 *
 * @param {{id: number, x: number, y: number}[]} depots
 * @param {Set<number>} [destroyed] - ids of depots that were shot down
 */
export function updateBases(match, faction, depots, reach, destroyed = new Set()) {
    const side = resolveSideId(match, faction);
    if (!match.bases) {
        match.bases = Object.fromEntries(sidesOfMatch(match, FACTION_IDS).map((id) => [id, []]));
        if (match.players) attachUniqueFactionAliases(match.bases, match.players);
    }
    const total = match.resources[side];
    const old = basesOf(match, side);
    const bases = groupDepots(depots, reach).map((group) => ({ id: group[0].id, depots: group, goods: createResourcePool() }));
    const move = (goods, base) => {
        for (const id of STORED_IDS) base.goods[id] += goods[id] || 0;
    };
    const oldLights = match.baseLights?.[side]?.byBase;
    const nextLights = oldLights ? {} : null;
    for (const { id: oldId, depots: had, goods } of old) {
        const heir = had.map(({ id }) => bases.find((base) => base.depots.some((depot) => depot.id === id))).find(Boolean);
        if (heir) {
            move(goods, heir);
            if (nextLights && oldLights[String(oldId)] && !nextLights[String(heir.id)]) {
                nextLights[String(heir.id)] = { ...oldLights[String(oldId)] };
            }
        } else if (bases.length > 0 && had.every(({ id }) => destroyed.has(id))) {
            for (const id of STORED_IDS) total[id] = Math.max(0, total[id] - (goods[id] || 0));
        } else if (bases.length > 0) move(goods, bases[0]);
    }
    if (nextLights) {
        const sideState = match.baseLights[side];
        const aliveIds = new Set(bases.map((b) => String(b.id)));
        for (const [k, v] of Object.entries(oldLights)) {
            if (aliveIds.has(k) && !nextLights[k]) nextLights[k] = { ...v };
        }
        sideState.byBase = nextLights;
        for (const base of bases) {
            const entry = nextLights[String(base.id)];
            base.lightMode = entry?.mode ?? sideState.defaultMode ?? "on";
            base.lightsOn = entry ? Boolean(entry.lit) : (sideState.defaultLit !== false);
            base.goingDarkMs = entry ? Math.max(0, Math.round(entry.goingDarkMs || 0)) : Math.max(0, Math.round(sideState.defaultGoingDarkMs || 0));
        }
    }
    match.bases[side] = bases;
    if (bases.length === 0) return bases;

    // Whatever changed the total alone, such as goods from before the first base, lands in the oldest base
    for (const id of STORED_IDS) {
        let extra = total[id] - bases.reduce((sum, { goods }) => sum + goods[id], 0);
        for (const { goods } of bases) {
            if (Math.abs(extra) < 1e-9) break;
            const change = Math.max(extra, -goods[id]);
            goods[id] += change;
            extra -= change;
        }
    }
    return bases;
}
