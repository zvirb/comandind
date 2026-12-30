/**
 * U30 — Shared work-vehicle decision rules (`docs/gameplay/work-vehicles.md`).
 *
 * One priority ladder used by harvesters, metal trucks, oil tankers, food
 * harvesters and supply trucks (and reusable by future recovery tanks, foam
 * tenders and wreck cutters):
 *   1. Player order (Stop parks until next order; click on work runs it)
 *   2. Automatic-work toggle (per vehicle or whole unit kind)
 *   3. Danger (shot at / enemy guns in reach -> flee to safety)
 *   4. Fuel & repair (low fuel or badly damaged)
 *   5. Current work
 *   6. Search for safe nearby work
 *   7. Wait with explicit reason
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 */

import {
    BuildingComponent,
    UnitComponent
} from "../Component.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { HarvesterComponent } from "../ResourceComponents.js";
import { WreckComponent } from "../combat/UnitDeathSystem.js";
import { sideOf } from "../combat/targeting.js";
import { MobileMineComponent } from "./MobileMineSystem.js";

export const WORK_DECISION_STEPS = Object.freeze({
    ORDER: "order",
    DANGER: "danger",
    FUEL_REPAIR: "fuel-repair",
    WORK: "work",
    SEARCH: "search",
    WAIT: "wait"
});

export const WORK_WAIT_REASONS = Object.freeze({
    PARKED: "parked",
    AUTO_OFF: "auto-off",
    NO_CRYSTAL: "no-crystal",
    NO_REFINERY: "no-refinery",
    NO_WAY: "no-way",
    NO_FUEL: "no-fuel",
    STORAGE_LOST: "storage-lost",
    TOO_DANGEROUS: "too-dangerous",
    NO_WORK: "no-work"
});

export const WORK_CLICK_ACTIONS = Object.freeze({
    HARVEST_CRYSTAL: "harvest-crystal",
    HARVEST_FOOD: "harvest-food",
    WORK_MINE: "work-mine",
    SALVAGE_WRECK: "salvage-wreck",
    UNLOAD_REFINERY: "unload-refinery"
});

export const DEFAULT_WORK_VEHICLE_RULES = Object.freeze({
    thinkIntervalSeconds: 1,
    fleeWaitSeconds: 20,
    avoidDangerSeconds: 180,
    stuckSeconds: 30,
    avoidBlockedSeconds: 120,
    dangerRadiusTiles: 10,
    lowHealthRepairRatio: 0.5,
    safeDetourMaxRatio: 2.0
});

/** Resolve work-vehicle timing/distance thresholds from `rules.json`. */
export function getWorkVehicleRules(rules = null) {
    const cfg = rules?.workVehicles;
    if (!cfg || typeof cfg !== "object") return DEFAULT_WORK_VEHICLE_RULES;
    return {
        thinkIntervalSeconds: Number.isFinite(cfg.thinkIntervalSeconds) ? cfg.thinkIntervalSeconds : DEFAULT_WORK_VEHICLE_RULES.thinkIntervalSeconds,
        fleeWaitSeconds: Number.isFinite(cfg.fleeWaitSeconds) ? cfg.fleeWaitSeconds : DEFAULT_WORK_VEHICLE_RULES.fleeWaitSeconds,
        avoidDangerSeconds: Number.isFinite(cfg.avoidDangerSeconds) ? cfg.avoidDangerSeconds : DEFAULT_WORK_VEHICLE_RULES.avoidDangerSeconds,
        stuckSeconds: Number.isFinite(cfg.stuckSeconds) ? cfg.stuckSeconds : DEFAULT_WORK_VEHICLE_RULES.stuckSeconds,
        avoidBlockedSeconds: Number.isFinite(cfg.avoidBlockedSeconds) ? cfg.avoidBlockedSeconds : DEFAULT_WORK_VEHICLE_RULES.avoidBlockedSeconds,
        dangerRadiusTiles: Number.isFinite(cfg.dangerRadiusTiles) ? cfg.dangerRadiusTiles : DEFAULT_WORK_VEHICLE_RULES.dangerRadiusTiles,
        lowHealthRepairRatio: Number.isFinite(cfg.lowHealthRepairRatio) ? cfg.lowHealthRepairRatio : DEFAULT_WORK_VEHICLE_RULES.lowHealthRepairRatio,
        safeDetourMaxRatio: Number.isFinite(cfg.safeDetourMaxRatio) ? cfg.safeDetourMaxRatio : DEFAULT_WORK_VEHICLE_RULES.safeDetourMaxRatio
    };
}

/**
 * Evaluate the canonical work-vehicle priority ladder:
 *   ORDER (or PARKED) > AUTO_OFF > DANGER > FUEL_REPAIR > WORK > SEARCH > WAIT.
 */
export function decideWorkVehicleStep(ctx = {}) {
    if (ctx.parked) {
        return { step: WORK_DECISION_STEPS.WAIT, action: "parked", reason: WORK_WAIT_REASONS.PARKED };
    }
    if (ctx.hasExplicitOrder) {
        return { step: WORK_DECISION_STEPS.ORDER, action: "execute-order", order: ctx.explicitOrder ?? null };
    }
    if (ctx.autoWorkEnabled === false) {
        return { step: WORK_DECISION_STEPS.WAIT, action: "idle", reason: WORK_WAIT_REASONS.AUTO_OFF };
    }
    if (ctx.underFire || ctx.enemyGunsInReach) {
        return { step: WORK_DECISION_STEPS.DANGER, action: "flee", reason: WORK_WAIT_REASONS.TOO_DANGEROUS };
    }
    if (ctx.lowFuel) {
        return { step: WORK_DECISION_STEPS.FUEL_REPAIR, action: "refuel", reason: WORK_WAIT_REASONS.NO_FUEL };
    }
    if (ctx.badlyDamaged) {
        return { step: WORK_DECISION_STEPS.FUEL_REPAIR, action: "repair", reason: null };
    }
    if (ctx.hasActiveWork) {
        return { step: WORK_DECISION_STEPS.WORK, action: "continue-work", reason: null };
    }
    if (ctx.hasNearbySafeWork) {
        return { step: WORK_DECISION_STEPS.SEARCH, action: "start-work", reason: null };
    }
    return { step: WORK_DECISION_STEPS.WAIT, action: "wait", reason: ctx.waitReason || WORK_WAIT_REASONS.NO_WORK };
}

/** True if automatic work is allowed for this entity (checking both unit and kind toggles). */
export function isAutoWorkEnabled(entity, match = null) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (unit && unit.autoWorkEnabled === false) return false;
    const faction = sideOf(entity);
    const kind = unit?.unitType;
    if (match?.autoWorkDisabledKinds && faction && kind && match.autoWorkDisabledKinds[faction]?.[kind]) {
        return false;
    }
    return true;
}

/** Mark or clear parked state across a work vehicle's unit/work components. */
export function setWorkVehicleParked(entity, parked) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (unit) {
        unit.parked = Boolean(parked);
        if (parked) {
            unit.waitReason = WORK_WAIT_REASONS.PARKED;
            unit.workOrder = null;
        } else if (unit.waitReason === WORK_WAIT_REASONS.PARKED) {
            unit.waitReason = null;
        }
    }
    const harv = entity?.getComponent?.(HarvesterComponent);
    if (harv) {
        if (parked) {
            harv.state = "idle";
            harv.parked = true;
            harv.waitReason = WORK_WAIT_REASONS.PARKED;
        } else {
            harv.parked = false;
            if (harv.waitReason === WORK_WAIT_REASONS.PARKED) harv.waitReason = null;
        }
    }
    const mt = entity?.getComponent?.("MetalTruckComponent");
    if (mt) {
        if (parked) {
            mt.state = "idle";
            mt.parked = true;
            mt.waitReason = WORK_WAIT_REASONS.PARKED;
        } else {
            mt.parked = false;
            if (mt.waitReason === WORK_WAIT_REASONS.PARKED) mt.waitReason = null;
        }
    }
}

export function clearWorkVehiclePark(entity) {
    setWorkVehicleParked(entity, false);
}

/** Toggle automatic work for a whole unit kind on one side in `match`. */
export function setKindAutoWork(match, faction, unitType, enabled) {
    if (!match || !faction || !unitType) return false;
    if (!match.autoWorkDisabledKinds || typeof match.autoWorkDisabledKinds !== "object") {
        match.autoWorkDisabledKinds = {};
    }
    if (!match.autoWorkDisabledKinds[faction]) {
        match.autoWorkDisabledKinds[faction] = {};
    }
    if (enabled) {
        delete match.autoWorkDisabledKinds[faction][unitType];
        if (Object.keys(match.autoWorkDisabledKinds[faction]).length === 0) {
            delete match.autoWorkDisabledKinds[faction];
        }
    } else {
        match.autoWorkDisabledKinds[faction][unitType] = true;
    }
    return true;
}

/** True iff `entity` is considered a work vehicle that accepts `harvest` right-clicks. */
export function isWorkVehicle(entity) {
    if (!entity || !entity.active) return false;
    if (entity.hasComponent?.(HarvesterComponent)) return true;
    if (entity.hasComponent?.("MetalTruckComponent")) return true;
    if (entity.hasComponent?.("FoodHarvesterComponent")) return true;
    const t = entity.getComponent?.(UnitComponent)?.unitType;
    return t === "harvester" || t === "mine-truck" || t === "oil-tanker" || t === "food-harvester" || t === "supply-truck";
}

/**
 * Determine right-click work order & cursor hint when work vehicles are selected.
 * Covers crystal nodes, wheat/food fields, unpacked mines/rigs, wrecks, and
 * friendly refineries (for immediate unload even while half-full!).
 */
export function resolveWorkClickAction(targetEntity, selectedUnits = []) {
    if (!targetEntity || !targetEntity.active || !Array.isArray(selectedUnits)) return null;
    const workers = selectedUnits.filter((e) => isWorkVehicle(e));
    if (workers.length === 0) return null;

    const workerSide = sideOf(workers[0]);
    const res = targetEntity.getComponent?.(ResourceNodeComponent);
    if (res && !res.depleted) {
        if (res.resourceType === "food" || res.resourceType === "wheat") {
            return {
                command: "harvest",
                mode: WORK_CLICK_ACTIONS.HARVEST_FOOD,
                cursor: "harvest",
                targetId: targetEntity.id
            };
        }
        return {
            command: "harvest",
            mode: WORK_CLICK_ACTIONS.HARVEST_CRYSTAL,
            cursor: "harvest",
            targetId: targetEntity.id
        };
    }

    if (targetEntity.hasComponent?.(MobileMineComponent)) {
        return {
            command: "harvest",
            mode: WORK_CLICK_ACTIONS.WORK_MINE,
            cursor: "harvest",
            targetId: targetEntity.id
        };
    }

    if (targetEntity.hasComponent?.(WreckComponent)) {
        return {
            command: "harvest",
            mode: WORK_CLICK_ACTIONS.SALVAGE_WRECK,
            cursor: "salvage",
            targetId: targetEntity.id
        };
    }

    const b = targetEntity.getComponent?.(BuildingComponent);
    if (b && !b.constructing && b.isDropoff && workerSide && sideOf(targetEntity) === workerSide) {
        return {
            command: "harvest",
            mode: WORK_CLICK_ACTIONS.UNLOAD_REFINERY,
            cursor: "unload",
            targetId: targetEntity.id
        };
    }

    return null;
}
