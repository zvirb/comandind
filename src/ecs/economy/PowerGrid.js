/**
 * Faction power grid with dirty/clean energy split and low-power penalties
 * (EC05, Q16).
 *
 * - Produced power splits into dirty (boiler plants, generators) and clean
 *   (advanced power plants, captured substations).
 * - Clean surplus feeds dirty demand cleanly (substitution matches EC01/EC04).
 * - Buildings requiring clean energy (`requiresCleanEnergy: true`, or
 *   `energyType === "clean"` consumers, or `costs["clean-energy"] > 0` with
 *   `powerRequired > 0`) report a clear player-facing message when clean power
 *   is short, even if dirty power has surplus.
 * - Low power slows production (`max(0.25, totalProduced / totalConsumed)`) and
 *   disables powered defences (Q16).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { BuildingComponent, HealthComponent } from "../Component.js";
import { doesDefenceRequireBasePower, effectiveBuildingPowerRequired } from "../building/baseDefences.js";
import { getSmogTier } from "../../game/resources.js";

export const POWER_STATES = Object.freeze({
    NORMAL: "normal",
    LOW: "low",
    CRITICAL: "critical"
});

export const LOW_POWER_MIN_PRODUCTION_MULTIPLIER = 0.25;
export const CLEAN_POWER_REQUIRED_MESSAGE =
    "Requires Clean Energy (build an Advanced Power Plant or capture a Substation)";

/** A definition by building type, from a Map or a plain object. */
export function lookupBuildingDef(buildingDefs, buildingType) {
    if (!buildingDefs || !buildingType) return null;
    if (buildingDefs instanceof Map) return buildingDefs.get(buildingType) || null;
    return buildingDefs[buildingType] || null;
}

/** True iff a building definition requires clean energy to stay online. */
export function buildingRequiresCleanEnergy(def, buildingId = def?.id) {
    if (!def) return false;
    if (effectiveBuildingPowerRequired(def, buildingId) <= 0) return false;
    if (def.requiresCleanEnergy === true) return true;
    if (def.energyType === "clean") return true;
    return Number(def.costs?.["clean-energy"] || 0) > 0;
}

/** True iff a building definition is a powered defence disabled on low power (Q16 / B07). */
export function isPoweredDefence(def, buildingId = def?.id) {
    return doesDefenceRequireBasePower(def, buildingId);
}

/** True iff a building generates dirty power and stores a slow dirty-energy trickle while running (EC39). */
export function isDirtyPowerGenerator(def, building = null) {
    const energyType = def?.energyType ?? building?.energyType;
    const power = Math.max(0, Number(def?.power ?? building?.powerOutput) || 0);
    return energyType === "dirty" && power > 0;
}

/** True iff a building makes clean power, and so clean energy while it runs. */
export function isCleanPowerGenerator(def, building = null) {
    const power = Math.max(0, Number(def?.power ?? building?.powerOutput) || 0);
    return (def?.energyType ?? building?.energyType) === "clean" && power > 0;
}

/** True iff the building stands, works and is not on its way down. */
export function isPlantRunning(entity) {
    const building = entity?.getComponent(BuildingComponent);
    return Boolean(building && entity.active && !entity.destroyed && !building.constructing && !building.selling
        && building.active !== false && !entity.getComponent(HealthComponent)?.isDead);
}

/** Dirty and clean power that the running plants of a side make. */
export function runningPowerOf(entities, side, buildingDefs) {
    const made = { dirty: 0, clean: 0 };
    for (const entity of entities) {
        const building = entity?.getComponent(BuildingComponent);
        if (!building || (building.playerId ?? building.faction) !== side || !isPlantRunning(entity)) continue;
        const def = lookupBuildingDef(buildingDefs, building.buildingType);
        const power = Number(def?.power ?? building.powerOutput) || 0;
        if (isDirtyPowerGenerator(def, building)) made.dirty += power;
        else if (isCleanPowerGenerator(def, building)) made.clean += power;
    }
    return made;
}

/** How fast clean plants store clean energy: 1 without any dirty power, less by its share, never under `slowestShare`. */
export function cleanEnergySpeed({ dirty = 0, clean = 0 }, { slowestShare = 0 } = {}) {
    return clean > 0 ? Math.max(slowestShare, clean / (clean + dirty)) : 0;
}

/** Player-facing tooltip sentence describing a dirty power plant's steady dirty-energy trickle (EC39). */
export function dirtyPowerTrickleTooltip(def, rules = null) {
    if (!isDirtyPowerGenerator(def)) return "";
    const trickle = rules?.dirtyPowerTrickle;
    if (!trickle) return "";
    const seconds = Number(trickle.secondsPerDirtyEnergy);
    const amount = Math.max(1, Math.floor(Number(trickle.amount) || 1));
    if (!Number.isFinite(seconds) || seconds <= 0) return "";
    const unitLabel = amount === 1 ? "1 dirty energy" : `${amount} dirty energy`;
    const smogNote = Number(trickle.pollutionPerUnit ?? 0) > 0 ? " (makes smog)" : "";
    return `Stores ${unitLabel} every ${seconds}s while running${smogNote}.`;
}

/**
 * Production speed multiplier under current power supply (Q16).
 * Returns `1.0` when supply meets or exceeds demand; otherwise scales linearly
 * down to `LOW_POWER_MIN_PRODUCTION_MULTIPLIER` (`0.25`).
 */
export function computePowerProductionMultiplier(totalProduced, totalConsumed) {
    const produced = Math.max(0, Number(totalProduced) || 0);
    const consumed = Math.max(0, Number(totalConsumed) || 0);
    if (consumed <= 0 || produced >= consumed) return 1;
    return Math.max(LOW_POWER_MIN_PRODUCTION_MULTIPLIER, produced / consumed);
}

/**
 * Aggregate dirty and clean power produced/consumed across all active,
 * finished buildings owned by `faction`.
 */
export function computeFactionPowerGrid(worldOrEntities, faction, buildingDefs = null, { pollution = 0, darkPowerShare = 0.85 } = {}) {
    const entities = worldOrEntities?.entities ?? worldOrEntities ?? [];
    let dirtyProduced = 0;
    let cleanProduced = 0;
    let dirtyConsumed = 0;
    let cleanConsumed = 0;
    const clampedDarkShare = Math.max(0.1, Math.min(1, Number(darkPowerShare) || 0.85));

    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const b = entity.getComponent(BuildingComponent);
        if (!b || (b.playerId ?? b.faction) !== faction || b.constructing || b.active === false) continue;

        const def = lookupBuildingDef(buildingDefs, b.buildingType);
        const produced = Math.max(0, Number(def?.power ?? b.powerOutput) || 0);
        const rawConsumed = effectiveBuildingPowerRequired(def, b.buildingType, b.powerRequired);
        const consumed = (b.lightsOn === false && rawConsumed > 1)
            ? Math.max(1, Math.round(rawConsumed * clampedDarkShare))
            : rawConsumed;
        const isCleanProducer = def?.energyType === "clean" || b.energyType === "clean";

        if (produced > 0) {
            if (isCleanProducer) cleanProduced += produced;
            else dirtyProduced += produced;
        }
        if (consumed > 0) {
            if (buildingRequiresCleanEnergy(def, b.buildingType)) cleanConsumed += consumed;
            else dirtyConsumed += consumed;
        }
    }

    const rawDirtyProduced = dirtyProduced;
    const smogTier = getSmogTier(pollution);
    dirtyProduced = Math.floor(rawDirtyProduced * smogTier.dirtyPlantOutputMultiplier);

    const totalProduced = dirtyProduced + cleanProduced;
    const totalConsumed = dirtyConsumed + cleanConsumed;
    const cleanShortfall = Math.max(0, cleanConsumed - cleanProduced);
    const cleanSurplus = Math.max(0, cleanProduced - cleanConsumed);
    const totalAvailableForDirty = dirtyProduced + cleanSurplus;
    const dirtyShortfall = Math.max(0, dirtyConsumed - totalAvailableForDirty);
    const netPower = totalProduced - totalConsumed;
    const ratio = totalConsumed <= 0 ? 1 : Math.min(1, totalProduced / totalConsumed);
    const lowPower = totalProduced < totalConsumed || cleanShortfall > 0;

    let state = POWER_STATES.NORMAL;
    if (totalProduced <= 0 && totalConsumed > 0) {
        state = POWER_STATES.CRITICAL;
    } else if (lowPower) {
        state = POWER_STATES.LOW;
    }

    const productionSpeedMultiplier = lowPower
        ? (cleanShortfall > 0 && totalProduced >= totalConsumed
            ? Math.max(LOW_POWER_MIN_PRODUCTION_MULTIPLIER, cleanProduced / Math.max(1, cleanConsumed))
            : computePowerProductionMultiplier(totalProduced, totalConsumed))
        : 1;

    return {
        faction,
        rawDirtyProduced,
        dirtyProduced,
        cleanProduced,
        smogTierId: smogTier.id,
        totalProduced,
        dirtyConsumed,
        cleanConsumed,
        totalConsumed,
        cleanShortfall,
        cleanSurplus,
        dirtyShortfall,
        netPower,
        ratio,
        lowPower,
        state,
        productionSpeedMultiplier
    };
}

/**
 * Determine whether a building is online under `powerGrid`, explaining clearly
 * when clean energy is missing or low power disables a defence.
 */
export function isBuildingOnline(buildingDefOrEntity, powerGrid, buildingDefs = null) {
    if (!powerGrid) {
        return { online: true, reason: "ok", message: "" };
    }
    const buildingId = buildingDefOrEntity?.getComponent
        ? buildingDefOrEntity.getComponent(BuildingComponent)?.buildingType
        : buildingDefOrEntity?.id;
    const def = buildingDefOrEntity?.getComponent
        ? lookupBuildingDef(buildingDefs, buildingId)
        : buildingDefOrEntity;

    if (buildingRequiresCleanEnergy(def, buildingId) && powerGrid.cleanShortfall > 0) {
        return {
            online: false,
            reason: "clean-energy-required",
            message: CLEAN_POWER_REQUIRED_MESSAGE
        };
    }

    if (isPoweredDefence(def, buildingId) && powerGrid.lowPower) {
        return {
            online: false,
            reason: "low-power",
            message: "Offline: Low Power"
        };
    }

    return { online: true, reason: "ok", message: "" };
}

/**
 * Return all offline buildings for `faction` with their player-facing reasons.
 */
export function getDisabledBuildings(worldOrEntities, faction, buildingDefs = null, powerGrid = null) {
    const entities = worldOrEntities?.entities ?? worldOrEntities ?? [];
    const grid = powerGrid || computeFactionPowerGrid(entities, faction, buildingDefs);
    const disabled = [];

    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const b = entity.getComponent(BuildingComponent);
        if (!b || (b.playerId ?? b.faction) !== faction || b.constructing || b.active === false) continue;

        const status = isBuildingOnline(entity, grid, buildingDefs);
        if (!status.online) {
            disabled.push({
                entityId: entity.id,
                buildingType: b.buildingType,
                reason: status.reason,
                message: status.message
            });
        }
    }
    return disabled;
}
