import {
    COMMODITY_IDS,
    MINEABLE_RESOURCE_IDS,
    ENERGY_IDS,
    RESOURCE_IDS
} from "../data/gameData.js";

/**
 * 1950s Dieselpunk multi-resource economy + Catan: New Energies helpers
 * (Clean Energy, Dirty Energy, Pollution/Smog, On-Site Mines, Farms & Hunting).
 *
 * Pure logic with no PIXI or DOM access so it can be unit tested in Node.
 */

export { COMMODITY_IDS, MINEABLE_RESOURCE_IDS, ENERGY_IDS, RESOURCE_IDS };

export const DEFAULT_TRADE_RATIO = 4;
export const REFINERY_TRADE_RATIO = 3;
export const DEPOT_TRADE_RATIO = 2;
export const DEFAULT_MINE_RADIUS_TILES = 3;
export const MAX_POLLUTION = 100;
export const CLEAN_GRID_BONUS_THRESHOLD = 0.75;

const RESOURCE_LABELS = Object.freeze({
    food: "Food",
    concrete: "Concrete",
    steel: "Steel",
    diesel: "Diesel",
    copper: "Copper",
    crystal: "Crystal",
    plastics: "Plastics",
    helium: "Helium",
    "dirty-energy": "Dirty Energy",
    "clean-energy": "Clean Energy"
});

export const SMOG_TIERS = Object.freeze([
    Object.freeze({
        id: "clean-skies",
        label: "Clean Skies",
        min: 0,
        max: 29,
        sightPenalty: 0,
        regrowthMultiplier: 1.0,
        harvestMultiplier: 1.0,
        farmMultiplier: 1.0,
        dirtyPlantOutputMultiplier: 1.0,
        corrosionPerTick: 0
    }),
    Object.freeze({
        id: "industrial-haze",
        label: "Industrial Haze",
        min: 30,
        max: 59,
        sightPenalty: 1,
        regrowthMultiplier: 0.75,
        harvestMultiplier: 1.0,
        farmMultiplier: 0.9,
        dirtyPlantOutputMultiplier: 1.0,
        corrosionPerTick: 0
    }),
    Object.freeze({
        id: "acid-smog",
        label: "Acid Smog",
        min: 60,
        max: 84,
        sightPenalty: 1,
        regrowthMultiplier: 0.5,
        harvestMultiplier: 0.85,
        farmMultiplier: 0.7,
        dirtyPlantOutputMultiplier: 1.0,
        corrosionPerTick: 1
    }),
    Object.freeze({
        id: "blackout-crisis",
        label: "Blackout Crisis",
        min: 85,
        max: 100,
        sightPenalty: 2,
        regrowthMultiplier: 0.25,
        harvestMultiplier: 0.75,
        farmMultiplier: 0.5,
        dirtyPlantOutputMultiplier: 0.6,
        corrosionPerTick: 2
    })
]);

export const FARM_TIERS = Object.freeze({
    1: Object.freeze({
        tier: 1,
        id: "grain",
        name: "Grain Fields",
        fieldType: "grain-field",
        livestock: Object.freeze([]),
        foodPerCycle: 4,
        fieldRadiusTiles: 2,
        upgradeCost: null
    }),
    2: Object.freeze({
        tier: 2,
        id: "pasture",
        name: "Green Pastures & Livestock",
        fieldType: "green-pasture",
        livestock: Object.freeze(["sheep", "pigs", "poultry"]),
        foodPerCycle: 7,
        fieldRadiusTiles: 2,
        upgradeCost: Object.freeze({ food: 4, concrete: 2, steel: 1, "clean-energy": 1 })
    }),
    3: Object.freeze({
        tier: 3,
        id: "ranch",
        name: "Cattle Ranch & Grazing Herds",
        fieldType: "cattle-pasture",
        livestock: Object.freeze(["cattle", "sheep", "horses"]),
        foodPerCycle: 11,
        fieldRadiusTiles: 3,
        upgradeCost: Object.freeze({ food: 6, concrete: 3, steel: 2, copper: 1, "clean-energy": 2 })
    })
});

function assertResourceType(resourceType) {
    if (!RESOURCE_IDS.includes(resourceType)) {
        throw new Error(`Unknown resource type: ${resourceType}`);
    }
}

function toNonNegativeInt(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.floor(num);
}

/**
 * Create a resource pool containing all 10 resources initialized to
 * non-negative integers (default 0).
 */
export function createResourcePool(initial = {}) {
    const pool = {};
    for (const id of RESOURCE_IDS) {
        pool[id] = toNonNegativeInt(initial && initial[id]);
    }
    return pool;
}

/**
 * Normalize a cost specification to all 10 resource keys.
 * Accepts a partial cost object or a legacy numeric cost (mapped to `crystal`).
 */
export function normalizeCost(cost) {
    if (typeof cost === "number") {
        const pool = createResourcePool();
        pool.crystal = toNonNegativeInt(cost);
        return pool;
    }
    return createResourcePool(cost || {});
}

/**
 * Return true iff `pool` can pay `cost`.
 * Spare `clean-energy` can substitute for `dirty-energy`, but `dirty-energy`
 * can never substitute for `clean-energy`.
 */
export function canAfford(pool, cost) {
    const need = normalizeCost(cost);
    for (const id of COMMODITY_IDS) {
        if ((pool?.[id] || 0) < need[id]) return false;
    }
    const haveClean = pool?.["clean-energy"] || 0;
    const haveDirty = pool?.["dirty-energy"] || 0;
    if (haveClean < need["clean-energy"]) return false;
    const spareClean = haveClean - need["clean-energy"];
    return (haveDirty + spareClean) >= need["dirty-energy"];
}

/**
 * Return shortfalls for all 10 resources (`Math.max(0, need - available)`),
 * taking clean-for-dirty energy substitution into account.
 */
export function getMissingResources(pool, cost) {
    const need = normalizeCost(cost);
    const missing = createResourcePool();
    for (const id of COMMODITY_IDS) {
        missing[id] = Math.max(0, need[id] - (pool?.[id] || 0));
    }
    const haveClean = pool?.["clean-energy"] || 0;
    const haveDirty = pool?.["dirty-energy"] || 0;
    missing["clean-energy"] = Math.max(0, need["clean-energy"] - haveClean);
    const spareClean = Math.max(0, haveClean - need["clean-energy"]);
    missing["dirty-energy"] = Math.max(0, need["dirty-energy"] - (haveDirty + spareClean));
    return missing;
}

/**
 * Deduct `cost` from `pool` if affordable, substituting spare `clean-energy`
 * for `dirty-energy` shortfalls. Mutates `pool` only on success.
 */
export function spendResourcesDetailed(pool, cost) {
    if (!canAfford(pool, cost)) {
        return { ok: false, dirtySpent: 0, cleanSpent: 0 };
    }
    const need = normalizeCost(cost);
    for (const id of COMMODITY_IDS) {
        pool[id] = (pool[id] || 0) - need[id];
    }
    const cleanRequired = need["clean-energy"];
    const dirtyRequired = need["dirty-energy"];
    const dirtyFromDirty = Math.min(pool["dirty-energy"] || 0, dirtyRequired);
    const dirtyCoveredByClean = dirtyRequired - dirtyFromDirty;

    pool["dirty-energy"] = (pool["dirty-energy"] || 0) - dirtyFromDirty;
    pool["clean-energy"] = (pool["clean-energy"] || 0) - (cleanRequired + dirtyCoveredByClean);

    return {
        ok: true,
        dirtySpent: dirtyFromDirty,
        cleanSpent: cleanRequired + dirtyCoveredByClean
    };
}

/** Deduct `cost` from `pool` if affordable. Returns true on success. */
export function spendResources(pool, cost) {
    return spendResourcesDetailed(pool, cost).ok;
}

/**
 * Add (or with a negative amount, remove) a single resource on `pool`.
 * Clamps at 0. Throws if `resourceType` is unknown.
 */
export function addResource(pool, resourceType, amount) {
    assertResourceType(resourceType);
    const next = Math.max(0, (pool[resourceType] || 0) + Number(amount || 0));
    pool[resourceType] = next;
    return next;
}

/** Apply a map of `{ resourceType: delta }` adjustments via `addResource`. */
export function addResources(pool, delta = {}) {
    if (!delta || typeof delta !== "object") return pool;
    for (const [id, amount] of Object.entries(delta)) {
        addResource(pool, id, amount);
    }
    return pool;
}

/** Determine the active Catan-style depot trade ratio. */
export function getTradeRatio({ hasRefinery = false, hasTradeDepot = false } = {}) {
    if (hasTradeDepot) return DEPOT_TRADE_RATIO;
    if (hasRefinery) return REFINERY_TRADE_RATIO;
    return DEFAULT_TRADE_RATIO;
}

/**
 * Catan-style bank trade: give `ratio` of `giveType` to receive `1` of `receiveType`.
 * Validates both resource types are known and distinct. Returns true if the trade
 * succeeded, false if `pool[giveType] < ratio`.
 */
export function tradeResources(pool, giveType, receiveType, ratio = DEFAULT_TRADE_RATIO) {
    assertResourceType(giveType);
    assertResourceType(receiveType);
    if (giveType === receiveType) {
        throw new Error(`Cannot trade ${giveType} for itself`);
    }
    if (!Number.isInteger(ratio) || ratio < 1) {
        throw new Error(`Trade ratio must be a positive integer, got ${ratio}`);
    }
    if ((pool[giveType] || 0) < ratio) return false;
    pool[giveType] -= ratio;
    pool[receiveType] = (pool[receiveType] || 0) + 1;
    return true;
}

/** Burn diesel to produce dirty-energy at the cost of increased pollution. */
export function burnDieselForDirtyEnergy(pool, { dieselCost = 2, dirtyYield = 3 } = {}) {
    if ((pool?.diesel || 0) < dieselCost) {
        return { ok: false, pollutionDelta: 0 };
    }
    pool.diesel -= dieselCost;
    pool["dirty-energy"] = (pool["dirty-energy"] || 0) + dirtyYield;
    return { ok: true, pollutionDelta: dirtyYield };
}

/** Synthesize clean-energy from copper and crystal, scrubbing pollution. */
export function synthesizeCleanEnergy(pool, { copperCost = 1, crystalCost = 1, cleanYield = 3 } = {}) {
    if ((pool?.copper || 0) < copperCost || (pool?.crystal || 0) < crystalCost) {
        return { ok: false, pollutionDelta: 0 };
    }
    pool.copper -= copperCost;
    pool.crystal -= crystalCost;
    pool["clean-energy"] = (pool["clean-energy"] || 0) + cleanYield;
    return { ok: true, pollutionDelta: -2 };
}

/** Clamp pollution to `[0, MAX_POLLUTION]`. */
export function clampPollution(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.min(MAX_POLLUTION, num));
}

/** Return the active smog tier definition for a pollution level (`0..100`). */
export function getSmogTier(pollution = 0) {
    const clamped = clampPollution(pollution);
    for (const tier of SMOG_TIERS) {
        if (clamped >= tier.min && clamped <= tier.max) return tier;
    }
    return SMOG_TIERS[SMOG_TIERS.length - 1];
}

/**
 * Evaluate the live Clean vs Dirty power grid status under the current smog level.
 */
export function calculateGridStatus({
    dirtySupply = 0,
    cleanSupply = 0,
    demand = 0,
    cleanDemand = 0,
    pollution = 0
} = {}) {
    const tier = getSmogTier(pollution);
    const effectiveDirtySupply = Math.floor(Math.max(0, dirtySupply) * tier.dirtyPlantOutputMultiplier);
    const safeCleanSupply = Math.max(0, cleanSupply);
    const totalSupply = effectiveDirtySupply + safeCleanSupply;
    const safeDemand = Math.max(0, demand);
    const safeCleanDemand = Math.max(0, cleanDemand);

    const cleanShare = totalSupply > 0 ? safeCleanSupply / totalSupply : 1;
    const cleanRequirementMet = safeCleanSupply >= safeCleanDemand;
    const powerRatio = safeDemand > 0 ? totalSupply / safeDemand : 1;
    const lowPower = totalSupply < safeDemand || !cleanRequirementMet;
    const cleanGridBonus = totalSupply > 0 && !lowPower && cleanShare >= CLEAN_GRID_BONUS_THRESHOLD;

    let productionSpeedMultiplier = 1;
    if (lowPower) {
        productionSpeedMultiplier = Math.max(0.5, Math.min(1, powerRatio));
    } else if (cleanGridBonus) {
        productionSpeedMultiplier = 1.1;
    }

    return {
        tier,
        effectiveDirtySupply,
        cleanSupply: safeCleanSupply,
        totalSupply,
        demand: safeDemand,
        cleanDemand: safeCleanDemand,
        cleanShare,
        cleanRequirementMet,
        powerRatio,
        lowPower,
        cleanGridBonus,
        productionSpeedMultiplier
    };
}

// ---------------------------------------------------------------- On-Site Mining
/** Return true iff extracting `resourceType` requires a built Mine nearby. */
export function requiresMineForResource(resourceType) {
    return MINEABLE_RESOURCE_IDS.includes(resourceType);
}

/** Euclidean proximity check between a deposit and a mine position (in pixels). */
export function isDepositWithinMineRange(depositPos, minePos, maxDistancePx) {
    if (!depositPos || !minePos) return false;
    return Math.hypot(depositPos.x - minePos.x, depositPos.y - minePos.y) <= maxDistancePx;
}

/**
 * Return true iff a Mine can be placed at `candidatePos` — there must be at
 * least one non-depleted mineable deposit within `maxRadiusTiles * tileSize`.
 */
export function canPlaceMineAt(
    candidatePos,
    deposits = [],
    { tileSize = 24, maxRadiusTiles = DEFAULT_MINE_RADIUS_TILES } = {}
) {
    const maxDistancePx = maxRadiusTiles * tileSize;
    for (const deposit of deposits) {
        if (!deposit || deposit.depleted) continue;
        if (!requiresMineForResource(deposit.resourceType)) continue;
        if (isDepositWithinMineRange(deposit, candidatePos, maxDistancePx)) {
            return true;
        }
    }
    return false;
}

/**
 * Return true iff `deposit` has an operational Mine within range (optionally
 * filtered to a specific `faction`).
 */
export function hasOperationalMineNear(
    deposit,
    mines = [],
    { faction = null, tileSize = 24, maxRadiusTiles = DEFAULT_MINE_RADIUS_TILES } = {}
) {
    if (!deposit) return false;
    const maxDistancePx = maxRadiusTiles * tileSize;
    for (const mine of mines) {
        if (!mine || mine.operational === false) continue;
        if (faction && mine.faction && mine.faction !== faction) continue;
        const radiusPx = mine.miningRadiusTiles ? mine.miningRadiusTiles * tileSize : maxDistancePx;
        if (isDepositWithinMineRange(deposit, mine, radiusPx)) {
            return true;
        }
    }
    return false;
}

// ---------------------------------------------------------------- Farming & Hunting
/** Return metadata for a farm tier (clamped to valid keys 1..3). */
export function getFarmTierInfo(tier = 1) {
    const key = Math.max(1, Math.min(3, Math.floor(Number(tier) || 1)));
    return FARM_TIERS[key];
}

/** Food produced per harvest cycle for a farm tier under the active smog tier. */
export function calculateFarmFoodYield(tier = 1, pollution = 0) {
    const info = getFarmTierInfo(tier);
    const smog = getSmogTier(pollution);
    return Math.max(1, Math.round(info.foodPerCycle * smog.farmMultiplier));
}

/**
 * Generate the surrounding agricultural field ring outside a farm's footprint.
 * - Tier 1: grain fields
 * - Tier 2: inner green pastures populated with sheep/pigs/poultry + outer grain
 * - Tier 3: expanded cattle pastures with grazing cattle & farm animals + outer grain
 */
export function generateFarmFieldRing(
    farmTileX = 0,
    farmTileY = 0,
    tier = 1,
    footprintWidth = 3,
    footprintHeight = 3
) {
    const info = getFarmTierInfo(tier);
    const radius = info.fieldRadiusTiles;
    const fields = [];
    let animalIdx = 0;

    for (let dy = -radius; dy < footprintHeight + radius; dy++) {
        for (let dx = -radius; dx < footprintWidth + radius; dx++) {
            const insideFootprint = dx >= 0 && dx < footprintWidth && dy >= 0 && dy < footprintHeight;
            if (insideFootprint) continue;

            const distX = dx < 0 ? -dx : dx >= footprintWidth ? dx - (footprintWidth - 1) : 0;
            const distY = dy < 0 ? -dy : dy >= footprintHeight ? dy - (footprintHeight - 1) : 0;
            const ring = Math.max(distX, distY);

            let fieldType = "grain-field";
            let animalType = null;

            if (info.tier === 2 && ring === 1) {
                fieldType = "green-pasture";
                animalType = info.livestock[animalIdx % info.livestock.length];
                animalIdx++;
            } else if (info.tier >= 3 && ring <= 2) {
                fieldType = "cattle-pasture";
                animalType = info.livestock[animalIdx % info.livestock.length];
                animalIdx++;
            }

            fields.push({
                x: farmTileX + dx,
                y: farmTileY + dy,
                ring,
                fieldType,
                animalType
            });
        }
    }

    return fields;
}

/** Create initial Tier 1 Farmstead state with surrounding grain fields. */
export function createFarmState(tileX = 0, tileY = 0, footprintWidth = 3, footprintHeight = 3) {
    const info = FARM_TIERS[1];
    return {
        tier: 1,
        tileX,
        tileY,
        footprintWidth,
        footprintHeight,
        fieldType: info.fieldType,
        livestock: [],
        fields: generateFarmFieldRing(tileX, tileY, 1, footprintWidth, footprintHeight)
    };
}

/**
 * Upgrade a farm to the next tier (1 -> 2 -> 3), spending resources from `pool`.
 * Updates `fieldType`, `livestock`, and regenerates surrounding `fields`.
 */
export function upgradeFarmState(farmState, pool) {
    if (!farmState || farmState.tier >= 3) {
        return { ok: false, reason: "max-tier" };
    }
    const nextInfo = FARM_TIERS[farmState.tier + 1];
    if (!spendResources(pool, nextInfo.upgradeCost)) {
        return { ok: false, reason: "insufficient-resources" };
    }
    farmState.tier = nextInfo.tier;
    farmState.fieldType = nextInfo.fieldType;
    farmState.livestock = [...nextInfo.livestock];
    farmState.fields = generateFarmFieldRing(
        farmState.tileX,
        farmState.tileY,
        nextInfo.tier,
        farmState.footprintWidth || 3,
        farmState.footprintHeight || 3
    );
    return {
        ok: true,
        tier: farmState.tier,
        fields: farmState.fields,
        livestock: farmState.livestock
    };
}

/**
 * Harvest immediate food by hunting wild game fauna.
 * Mutates `herd.amount` and marks `herd.depleted` when exhausted.
 */
export function huntWildGame(herd, { hunterPower = 1, maxTake = 5 } = {}) {
    if (!herd || herd.depleted || (herd.amount || 0) <= 0) {
        return 0;
    }
    const desired = Math.max(0, Math.floor(maxTake * hunterPower));
    const taken = Math.min(desired, Math.floor(herd.amount));
    herd.amount -= taken;
    if (herd.amount <= 0) {
        herd.amount = 0;
        herd.depleted = true;
    }
    return taken;
}

/** Format a cost as a readable string of non-zero entries, or `"Free"`. */
export function formatCost(cost) {
    const need = normalizeCost(cost);
    const parts = [];
    for (const id of RESOURCE_IDS) {
        if (need[id] > 0) parts.push(`${need[id]} ${RESOURCE_LABELS[id]}`);
    }
    return parts.length > 0 ? parts.join(", ") : "Free";
}
