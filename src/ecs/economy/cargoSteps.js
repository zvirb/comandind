/**
 * Filling and emptying in steps that picture and sound can follow (EC36).
 *
 * Pure deterministic simulation module: zero DOM, PIXI, wall-clock timers,
 * or Math.random(). Used by HarvesterAISystem, MetalTruckSystem, cargoOverlay,
 * and downstream audio (AU18) / effects (GV37).
 */

export const CARGO_STEPS = Object.freeze({
    ARRIVING: "arriving",
    BACKING_UP: "backing_up",
    FILLING: "filling",
    CLOSING: "closing",
    DRIVING_LOADED: "driving_loaded",
    DOCKING: "docking",
    EMPTYING: "emptying",
    LEAVING: "leaving"
});

export const TIP_PHASES = Object.freeze({
    CLOSED: "closed",
    TAILGATE_OPEN: "tailgate_open",
    RAISING: "raising",
    SLIDING: "sliding",
    LOWERING: "lowering"
});

export const FILL_LEVEL_COUNT = 5; // 0=empty, 1=quarter, 2=half, 3=three-quarters, 4=full
export const UNLOAD_PORTIONS = 4;

/** Calm DS03/DS15 cargo palette for the 4-step visible load layer. */
export const CARGO_LOAD_COLORS = Object.freeze({
    crystal: "#4CB8FF",
    steel: "#9E5A3C",
    copper: "#4F8F6B",
    concrete: "#C8C2B4",
    food: "#C9A858",
    livestock: "#9B7B58",
    diesel: "#2C2E32",
    helium: "#67E8F9",
    plastics: "#A085C8",
    scrap: "#7A6F64",
    crates: "#A6895B",
    ammo: "#6E7354",
    vehicles: "#5C6870",
    rock: "#5B554C"
});

/**
 * Every unit with a cargo hold from `docs/gameplay/refinery-and-food.md` (EC36 Do #5).
 * Each declares all 5 fill looks `[0, 1, 2, 3, 4]`, supported cargo kinds, tool layer,
 * and tipping behaviour.
 */
export const CARGO_HOLD_CATALOG = Object.freeze({
    harvester: Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["crystal"]),
        toolLayer: "scoop",
        tipsByFaction: Object.freeze({ factionA: true, factionB: true, factionC: false })
    }),
    "food-harvester": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["food", "livestock"]),
        toolLayer: "reaper",
        tipsByFaction: Object.freeze({ factionA: false, factionB: true, factionC: true }),
        nonTippingCargo: Object.freeze(["livestock"])
    }),
    "mine-truck": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["steel", "copper", "concrete"]),
        toolLayer: "tipper",
        tips: true
    }),
    "oil-tanker": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["diesel", "helium"]),
        toolLayer: "hose",
        tips: false
    }),
    "cargo-truck": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["food", "steel", "concrete", "copper", "plastics", "crates"]),
        toolLayer: "tailgate",
        tips: false
    }),
    "tanker-barge": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["diesel", "helium"]),
        toolLayer: "hose",
        tips: false
    }),
    "supply-truck": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["diesel", "ammo", "crates"]),
        toolLayer: "hose",
        tips: false
    }),
    train: Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["steel", "copper", "concrete", "crystal", "food", "diesel", "plastics"]),
        toolLayer: "crane",
        tips: false
    }),
    "landing-craft": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["crates", "vehicles"]),
        toolLayer: "ramp",
        tips: false
    }),
    "container-ship": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["steel", "copper", "concrete", "crystal", "food", "diesel", "plastics", "helium"]),
        toolLayer: "crane",
        tips: false
    }),
    "scrap-truck": Object.freeze({
        looks: Object.freeze([0, 1, 2, 3, 4]),
        cargoKinds: Object.freeze(["scrap", "steel"]),
        toolLayer: "tipper",
        tips: true
    })
});

const NEVER_TIP_CARGO = new Set([
    "diesel",
    "helium",
    "plastics",
    "crates",
    "drums",
    "livestock",
    "animals",
    "vehicles",
    "ammo"
]);

/** Discrete fill look in 0..4 (0=empty, 1=quarter, 2=half, 3=three-quarters, 4=full). */
export function computeFillLevel(currentLoad, maxCapacity) {
    const load = Number(currentLoad) || 0;
    const cap = Number(maxCapacity) || 0;
    if (load <= 0 || cap <= 0) return 0;
    const ratio = load / cap;
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.50) return 2;
    if (ratio <= 0.75) return 3;
    return 4;
}

/** Whether `unitType` carrying `cargoType` for `faction` tips its bed when unloading. */
export function canVehicleTip(unitType, cargoType = null, faction = "factionA") {
    if (cargoType && NEVER_TIP_CARGO.has(cargoType)) return false;
    const spec = CARGO_HOLD_CATALOG[unitType];
    if (!spec) return false;
    if (cargoType && Array.isArray(spec.nonTippingCargo) && spec.nonTippingCargo.includes(cargoType)) {
        return false;
    }
    if (spec.tipsByFaction) {
        return Boolean(spec.tipsByFaction[faction] ?? false);
    }
    return Boolean(spec.tips);
}

/**
 * Unload duration proportional to how full the vehicle is:
 * full load keeps exact `baseDurationMs`, half load finishes noticeably faster.
 */
export function scaleUnloadDurationMs(baseDurationMs, currentLoad, maxCapacity) {
    const base = Math.max(0, Number(baseDurationMs) || 0);
    const load = Math.max(0, Number(currentLoad) || 0);
    const cap = Math.max(0, Number(maxCapacity) || 0);
    if (base === 0 || cap === 0 || load >= cap) return base;
    const ratio = Math.max(0.25, Math.min(1, load / cap));
    return Math.max(Math.round(base * 0.35), Math.round(base * ratio));
}

/**
 * Tipping bed phase & normalized angle [0..1] across emptying progress [0..1].
 */
export function computeTipState(emptyingProgress, tipping, interrupted = false) {
    if (!tipping) return { tipPhase: TIP_PHASES.CLOSED, tipAngle: 0 };
    if (interrupted) return { tipPhase: TIP_PHASES.LOWERING, tipAngle: 0 };
    const p = Math.max(0, Math.min(1, Number(emptyingProgress) || 0));
    if (p >= 1) return { tipPhase: TIP_PHASES.CLOSED, tipAngle: 0 };
    if (p < 0.15) return { tipPhase: TIP_PHASES.TAILGATE_OPEN, tipAngle: 0 };
    if (p < 0.40) return { tipPhase: TIP_PHASES.RAISING, tipAngle: (p - 0.15) / 0.25 };
    if (p < 0.78) return { tipPhase: TIP_PHASES.SLIDING, tipAngle: 1 };
    return { tipPhase: TIP_PHASES.LOWERING, tipAngle: Math.max(0, 1 - (p - 0.78) / 0.22) };
}

/** Map full dock-cycle progress [0..1] onto the emptying window [0.20..0.85]. */
export function dockProgressToEmptying(progress) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    if (p <= 0.20) return 0;
    if (p >= 0.85) return 1;
    return (p - 0.20) / 0.65;
}

/**
 * Portion-by-portion unload release inside the dock cycle `[0.20..0.85]`.
 * Guarantees `sum(releaseAmount) === initialLoad` with zero rounding drift.
 */
export function computePortionRelease({
    initialLoad,
    deliveredSoFar = 0,
    portionsDelivered = 0,
    progress = 0,
    portions = UNLOAD_PORTIONS
} = {}) {
    const total = Math.max(0, Math.round(Number(initialLoad) || 0));
    const done = Math.max(0, Math.round(Number(deliveredSoFar) || 0));
    const count = Math.max(1, Math.trunc(Number(portions) || UNLOAD_PORTIONS));
    if (total === 0 || done >= total) {
        return {
            releaseAmount: 0,
            nextPortionsDelivered: Math.min(count, portionsDelivered),
            nextDeliveredSoFar: done
        };
    }
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const emptyingFrac = dockProgressToEmptying(p);
    const targetPortions = p >= 1
        ? count
        : Math.min(count, Math.floor(emptyingFrac * count + 1e-9));

    if (targetPortions <= portionsDelivered) {
        return {
            releaseAmount: 0,
            nextPortionsDelivered: portionsDelivered,
            nextDeliveredSoFar: done
        };
    }

    const targetCumulative = targetPortions >= count
        ? total
        : Math.round((total * targetPortions) / count);
    const releaseAmount = Math.max(0, Math.min(total - done, targetCumulative - done));
    return {
        releaseAmount,
        nextPortionsDelivered: targetPortions,
        nextDeliveredSoFar: done + releaseAmount
    };
}

const APPROACH_OFFSET = Object.freeze({
    north: { dx: 0, dy: -1 },
    south: { dx: 0, dy: 1 },
    east: { dx: 1, dy: 0 },
    west: { dx: -1, dy: 0 }
});

/**
 * Compute a staging point `1.2` tiles ahead of a dock so vehicles back in
 * instead of spinning on the spot. Returns `null` when out of bounds or blocked.
 */
export function computeBackUpApproachPoint(dockPoint, approachDir = "south", tileSize = 48, tileMap = null) {
    if (!dockPoint) return null;
    const vec = APPROACH_OFFSET[approachDir] ?? APPROACH_OFFSET.south;
    const dist = 1.2 * Math.max(1, tileSize);
    const pt = { x: dockPoint.x + vec.dx * dist, y: dockPoint.y + vec.dy * dist };
    if (tileMap && typeof tileMap.getMovementCost === "function") {
        const tx = Math.floor(pt.x / tileSize);
        const ty = Math.floor(pt.y / tileSize);
        if (!tileMap.inBounds?.(tx, ty)) return null;
        if (!Number.isFinite(tileMap.getMovementCost(tx, ty, "wheeled"))) return null;
    }
    return pt;
}

/** Initial plain serializable cargo-progress state stored on components (SaveLoad-safe). */
export function createCargoProgressState() {
    return {
        step: CARGO_STEPS.LEAVING,
        cargoType: null,
        fillLevel: 0,
        tipPhase: TIP_PHASES.CLOSED,
        tipAngle: 0,
        reversing: false,
        unloadInitialLoad: 0,
        unloadDelivered: 0,
        unloadPortionsDelivered: 0,
        unloadBonusHeliumInitial: 0,
        unloadBonusHeliumDelivered: 0,
        unloadBonusHeliumPortions: 0,
        unloadStockDelivered: 0,
        loweringBedUntilMs: 0
    };
}

/** Reset unload-portion accumulators cleanly (keeps current cargo fillLevel). */
export function resetUnloadProgress(cs, currentLoad = 0, maxCapacity = 1) {
    if (!cs) return;
    cs.unloadInitialLoad = 0;
    cs.unloadDelivered = 0;
    cs.unloadPortionsDelivered = 0;
    cs.unloadBonusHeliumInitial = 0;
    cs.unloadBonusHeliumDelivered = 0;
    cs.unloadStockDelivered = 0;
    cs.fillLevel = computeFillLevel(currentLoad, maxCapacity);
}

/**
 * Update `cs.step` and emit a `cargo-step` event only when the step actually changes.
 */
export function transitionCargoStep(system, entity, cs, nextStep, extra = {}) {
    if (!cs) return null;
    const fillLevel = extra.fillLevel !== undefined ? extra.fillLevel : cs.fillLevel;
    cs.fillLevel = fillLevel;
    if (extra.cargoType !== undefined) cs.cargoType = extra.cargoType;
    if (extra.reversing !== undefined) cs.reversing = Boolean(extra.reversing);
    if (cs.step === nextStep) return null;
    const prevStep = cs.step;
    cs.step = nextStep;
    const ev = {
        type: "cargo-step",
        entityId: entity?.id ?? null,
        prevStep,
        step: nextStep,
        cargoType: cs.cargoType,
        fillLevel: cs.fillLevel,
        tipPhase: cs.tipPhase,
        tipAngle: cs.tipAngle,
        reversing: cs.reversing,
        tick: system?.world?.tick ?? 0
    };
    if (Array.isArray(system?.cargoEvents)) system.cargoEvents.push(ev);
    if (typeof system?.onCargoEvent === "function") system.onCargoEvent(ev);
    if (typeof system?.world?.emit === "function") system.world.emit("cargo-event", ev);
    return ev;
}

/** Emit a `cargo-portion` event whenever a portion moves from vehicle to base stock. */
export function emitCargoPortion(system, entity, cs, { cargoType, amount, remainingLoad, fillLevel, portionIndex, portionsTotal = UNLOAD_PORTIONS }) {
    const ev = {
        type: "cargo-portion",
        entityId: entity?.id ?? null,
        cargoType,
        amount,
        remainingLoad,
        fillLevel,
        portionIndex,
        portionsTotal,
        tick: system?.world?.tick ?? 0
    };
    if (Array.isArray(system?.cargoEvents)) system.cargoEvents.push(ev);
    if (typeof system?.onCargoEvent === "function") system.onCargoEvent(ev);
    if (typeof system?.world?.emit === "function") system.world.emit("cargo-event", ev);
    return ev;
}
