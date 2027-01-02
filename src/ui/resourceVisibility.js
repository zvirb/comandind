/**
 * Pure visibility, income-tracking, smog-step and formatting helpers for UI01
 * (and reused by UI30 overview of all bases, tooltips, alerts and the trade drawer).
 *
 * No DOM or PixiJS imports so every rule is unit-tested cleanly in Node.
 */

import { COMMODITY_IDS, RESOURCE_IDS } from "../data/gameData.js";
import { BuildingComponent, UnitComponent } from "../ecs/Component.js";
import { FarmComponent, HarvesterComponent, MineComponent } from "../ecs/ResourceComponents.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { getSmogTier, SMOG_TIERS } from "../game/resources.js";
import { formatCount } from "../theme/typography.js";

export const EMPTY_LINGER_MS = 30000;
const ROUNDING_EPS = 1e-6;
const INCOME_WINDOW_MS = 60000;

/** The tier from which a resource shows and can be traded: some are of use before the first thing that costs them. */
export function tradeTierOf(def) {
    return Math.min(def?.tier ?? 1, def?.tradeTier ?? Infinity);
}

/**
 * Evaluate which resources stand in the top bar (UI01 / DS28).
 *
 * Rule (Markus, 27 Dec 2026):
 * - A resource shows only when the player's tech tier can use it (Q59) AND
 *   either it comes in from somewhere (income > 0 or active source) or some
 *   stock remains in a base.
 * - Stock without income still shows (starting materials can be spent).
 * - Locked resources are always hidden, even with stock or income.
 * - A previously visible unlocked resource that runs out with no income stays
 *   visible as `state: "empty"` for `lingerMs` (30 s) and then disappears.
 * - Order always matches `resourceIds`.
 */
export function evaluateResourceVisibility({
    resourceIds = RESOURCE_IDS,
    resources = {},
    techTier = 1,
    stocks = {},
    incomePerMin = {},
    activeSources = {},
    seenVisible = new Set(),
    emptySinceMs = {},
    nowMs = 0,
    lingerMs = EMPTY_LINGER_MS
} = {}) {
    const items = [];
    for (const id of resourceIds) {
        const tier = tradeTierOf(resources?.[id]);
        const unlocked = tier <= techTier;
        const stock = Math.max(0, Math.floor((Number(stocks?.[id]) || 0) + ROUNDING_EPS));
        const income = Math.max(0, Number(incomePerMin?.[id]) || 0);
        const hasSource = income > 0 || Boolean(activeSources?.[id]);

        let visible = false;
        let state = "hidden";

        if (!unlocked) {
            visible = false;
            state = "locked";
            delete emptySinceMs[id];
        } else if (stock > 0 || hasSource) {
            visible = true;
            state = "active";
            seenVisible.add(id);
            delete emptySinceMs[id];
        } else if (seenVisible.has(id)) {
            if (emptySinceMs[id] === undefined) {
                emptySinceMs[id] = nowMs;
            }
            if (nowMs - emptySinceMs[id] < lingerMs) {
                visible = true;
                state = "empty";
            } else {
                visible = false;
                state = "expired";
            }
        } else {
            visible = false;
            state = "hidden";
        }

        items.push({ id, visible, state, unlocked, stock, incomePerMin: income });
    }
    return { items, emptySinceMs, seenVisible };
}

/**
 * Commodities available in the trade drawer at `techTier` (UI01 item 3).
 * Includes unlocked resources that are currently hidden from the top bar so
 * the player can always buy the first of a kind.
 */
export function tradeableResources(resources = {}, techTier = 1) {
    return COMMODITY_IDS.filter((id) => tradeTierOf(resources?.[id]) <= techTier);
}

/** Short tabular formatting for resource amounts (e.g. `12400 -> "12.4k"`). */
export function formatResourceAmount(value) {
    const clean = Math.floor(Math.max(0, Number(value) || 0) + ROUNDING_EPS);
    return formatCount(clean, { compact: true });
}

/**
 * Map match pollution (0..100) to a 4-step smog reading (`step: 1..4`) paired
 * with the authoritative smog tier label from `getSmogTier`.
 */
export function smogStep(pollution = 0) {
    const value = Math.max(0, Math.min(100, Math.round(Number(pollution) || 0)));
    const tier = getSmogTier(value);
    const index = SMOG_TIERS.findIndex((t) => t.id === tier.id);
    return {
        value,
        step: index >= 0 ? index + 1 : 1,
        tierId: tier.id,
        label: tier.label
    };
}

/** Count active units belonging to `playerId` (no cap or upkeep, Q18). */
export function countPlayerArmy(world, playerId) {
    if (!world?.entities || !playerId) return 0;
    let count = 0;
    for (const entity of world.entities) {
        if (!entity?.active) continue;
        const unit = entity.getComponent?.(UnitComponent);
        if (!unit) continue;
        const owner = unit.playerId ?? unit.faction;
        if (owner === playerId) count += 1;
    }
    return count;
}

/**
 * Rolling 60-second tracker of positive resource stock inflows per minute.
 * Negative deltas (spending/trading out) are ignored so tooltips show income.
 */
export class ResourceIncomeTracker {
    constructor(windowMs = INCOME_WINDOW_MS) {
        this.windowMs = windowMs;
        this.lastStocks = null;
        this.samples = Object.fromEntries(RESOURCE_IDS.map((id) => [id, []]));
    }

    reset() {
        this.lastStocks = null;
        for (const id of RESOURCE_IDS) {
            this.samples[id] = [];
        }
    }

    sample(stocks = {}, nowMs = 0) {
        const time = Number.isFinite(nowMs) ? nowMs : 0;
        if (this.lastStocks) {
            for (const id of RESOURCE_IDS) {
                const prev = Number(this.lastStocks[id]) || 0;
                const curr = Number(stocks?.[id]) || 0;
                const delta = curr - prev;
                if (delta > ROUNDING_EPS) {
                    this.samples[id].push({ time, amount: delta });
                }
            }
        }
        this.lastStocks = {};
        for (const id of RESOURCE_IDS) {
            this.lastStocks[id] = Number(stocks?.[id]) || 0;
        }
        this._prune(time);
    }

    _prune(nowMs) {
        const cutoff = nowMs - this.windowMs;
        for (const id of RESOURCE_IDS) {
            const list = this.samples[id];
            while (list.length > 0 && list[0].time < cutoff) {
                list.shift();
            }
        }
    }

    incomePerMin(nowMs = 0) {
        const time = Number.isFinite(nowMs) ? nowMs : 0;
        this._prune(time);
        const out = {};
        for (const id of RESOURCE_IDS) {
            const total = this.samples[id].reduce((sum, entry) => sum + entry.amount, 0);
            out[id] = total * (60000 / this.windowMs);
        }
        return out;
    }
}

/**
 * Inspect active player buildings, harvesters, rigs and transport flows to
 * determine which resources currently have an active income source.
 */
export function detectActiveIncomeSources({ world, playerId, transport = null } = {}) {
    const sources = {};
    const mark = (id) => {
        if (id && RESOURCE_IDS.includes(id)) sources[id] = true;
    };

    if (world?.entities && playerId) {
        for (const entity of world.entities) {
            if (!entity?.active) continue;
            const building = entity.getComponent?.(BuildingComponent);
            const unit = entity.getComponent?.(UnitComponent);
            const owner = building ? (building.playerId ?? building.faction) : (unit?.playerId ?? unit?.faction);
            if (owner !== playerId) continue;

            if (building && !building.constructing) {
                if (entity.getComponent?.(FarmComponent) || building.buildingType === "farm") {
                    mark("food");
                }
                const mine = entity.getComponent?.(MineComponent);
                if (mine && mine.operational) {
                    if (mine.resourceType) mark(mine.resourceType);
                    else if (building.buildingType === "oil-rig" || building.buildingType === "offshore-oil-rig") {
                        mark("diesel");
                        if (mine.hasHeliumSeparator || mine.extractsHelium) mark("helium");
                    } else if (building.buildingType === "mine") {
                        mark("concrete");
                        mark("steel");
                    }
                }
                if (building.buildingType === "petrochem") mark("plastics");
                if (building.buildingType === "power" || building.buildingType === "dirty-power" || building.buildingType === "coal-power-station" || building.buildingType === "crystal-power-station") mark("dirty-energy");
                if (building.buildingType === "power-adv" || building.buildingType === "clean-power" || building.buildingType === "solar" || building.buildingType === "wind" || building.buildingType === "hydro") {
                    mark("clean-energy");
                }
            }

            if (unit) {
                const harvester = entity.getComponent?.(HarvesterComponent);
                if (harvester && harvester.state !== "idle") {
                    if (harvester.carriedResourceType) mark(harvester.carriedResourceType);
                    else if (harvester.lastDeliveredType) mark(harvester.lastDeliveredType);
                    else if (Array.isArray(harvester.resourceTypes) && harvester.resourceTypes.length === 1) {
                        mark(harvester.resourceTypes[0]);
                    }
                }
                const mine = entity.getComponent?.(MobileMineComponent);
                if (mine?.unpacked) mark(mine.resourceType);
            }
        }
    }

    if (transport?.flows && typeof transport.flows.values === "function") {
        for (const flow of transport.flows.values()) {
            if (!flow) continue;
            if (flow.owner && flow.owner !== playerId) continue;
            if (flow.resourceType && (flow.rate > 0 || flow.amount > 0)) {
                mark(flow.resourceType);
            }
        }
    }

    return sources;
}

export const PHONE_RESOURCE_PRIORITY = Object.freeze([
    "concrete",
    "steel",
    "diesel",
    "crystal",
    "food",
    "copper",
    "dirty-energy",
    "clean-energy",
    "plastics",
    "helium"
]);

/**
 * Pick up to `maxCount` (4) resources that matter most right now on a phone:
 * active shortages first, then active/newly entered resources with income or
 * stock, ordered by core build priority (`PHONE_RESOURCE_PRIORITY`).
 */
export function selectPhoneTopResources({
    items = [],
    pool = {},
    shortageSet = new Set(),
    activeSources = {},
    incomePerMin = {},
    enteringIds = new Set(),
    maxCount = 4
} = {}) {
    const limit = Math.max(1, Math.trunc(Number(maxCount) || 4));
    const shortages = shortageSet instanceof Set
        ? shortageSet
        : new Set(Array.isArray(shortageSet) ? shortageSet : []);
    const entering = enteringIds instanceof Set
        ? enteringIds
        : new Set(Array.isArray(enteringIds) ? enteringIds : []);
    const order = (id) => {
        const idx = PHONE_RESOURCE_PRIORITY.indexOf(id);
        return idx >= 0 ? idx : PHONE_RESOURCE_PRIORITY.length;
    };

    const visibleItems = items.filter((item) => item && (item.visible || shortages.has(item.id)));
    const scored = visibleItems.map((item) => {
        const id = item.id;
        const isShortage = shortages.has(id);
        const isEntering = entering.has(id);
        const hasFlow = (Number(incomePerMin?.[id]) || 0) > 0 || Boolean(activeSources?.[id]);
        const stock = Math.max(0, Number(pool?.[id] ?? item.stock) || 0);
        const rank = isShortage ? 0 : isEntering ? 1 : (stock > 0 || hasFlow) ? 2 : 3;
        return { id, rank, pri: order(id) };
    });

    scored.sort((a, b) => a.rank - b.rank || a.pri - b.pri);
    const picked = scored.slice(0, limit).map((entry) => entry.id);

    // Ensure phone bar stays useful even if no resources are unlocked/stocked yet
    if (picked.length < limit) {
        const fallbackPool = items.filter((item) => item && item.unlocked !== false).map((item) => item.id);
        const candidates = [...fallbackPool, ...PHONE_RESOURCE_PRIORITY];
        for (const id of candidates) {
            if (picked.length >= limit) break;
            if (!picked.includes(id)) picked.push(id);
        }
    }
    return picked;
}

