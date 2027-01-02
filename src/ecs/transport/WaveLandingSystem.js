/**
 * Wave landings: one command for a whole amphibious or river crossing (NV19).
 *
 * Pure deterministic simulation module (no DOM, PIXI, or wall-clock dependencies).
 * All operation state is plain JSON stored in `match.waveLandings` so saves,
 * replays, online lobbies and AI share identical state.
 */

import {
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import {
    TransportComponent,
    boardPassenger,
    cargoWeightOf,
    unloadPassengers
} from "./UnitTransportSystem.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

export const UNDER_FIRE_POLICIES = Object.freeze({
    LAND_ANYWAY: "land_anyway",
    SECOND_BEACH: "second_beach",
    TURN_BACK: "turn_back"
});

export const WAVE_PHASES = Object.freeze({
    BOARDING: "boarding",
    GATHERING: "gathering",
    SAILING: "sailing",
    BOMBARDING: "bombarding",
    LANDING: "landing",
    RETURNING: "returning",
    HELD_STORM: "held_storm",
    COMPLETE: "complete",
    CANCELLED: "cancelled"
});

export const WAVE_MODES = Object.freeze({
    LAND: "land",
    EVACUATE: "evacuate",
    CANCEL: "cancel"
});

export const DEFAULT_BOMBARD_SECONDS = 15;
export const MIN_BOMBARD_SECONDS = 0;
export const MAX_BOMBARD_SECONDS = 60;
export const TURN_BACK_LOSS_RATIO = 1 / 3;
export const DEFAULT_APPROACH_RADIUS_PX = 96;
export const DEFAULT_WRECK_CLEARANCE_PX = 96;
export const DEFAULT_INLAND_CLEAR_PX = 144;
export const DEFAULT_CRAFT_CAPACITY = 6;

const VALID_POLICY_SET = new Set(Object.values(UNDER_FIRE_POLICIES));

export function clampBombardSeconds(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return DEFAULT_BOMBARD_SECONDS;
    return Math.max(MIN_BOMBARD_SECONDS, Math.min(MAX_BOMBARD_SECONDS, n));
}

function normalizePoint(pt) {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
    return { x: Number(pt.x), y: Number(pt.y) };
}

function normalizeIdList(ids) {
    if (!Array.isArray(ids)) return [];
    const seen = new Set();
    for (const id of ids) {
        if (Number.isInteger(id) && id > 0) seen.add(id);
    }
    return Array.from(seen).sort((a, b) => a - b);
}

function cloneJson(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function isEntityAlive(entity) {
    if (!entity || entity.destroyed) return false;
    const health = entity.getComponent?.(HealthComponent);
    if (health?.isDead) return false;
    return true;
}

function isEntityActiveAlive(entity) {
    return Boolean(entity?.active && isEntityAlive(entity));
}

function isEmbarked(entity) {
    const unit = entity?.getComponent?.(UnitComponent);
    return unit?.embarkedInId !== null && unit?.embarkedInId !== undefined;
}

function classifyUnitWaveRole(entity, unitDefs = null) {
    const unit = entity?.getComponent?.(UnitComponent);
    const move = entity?.getComponent?.(MovementComponent);
    const id = String(unit?.unitType || "").toLowerCase();
    const def = unitDefs instanceof Map ? unitDefs.get(unit?.unitType) : unitDefs?.[unit?.unitType];
    const cls = def?.class || move?.movementClass || "";

    if (move?.movementClass === "air" || /heli|chopper|air-transport/.test(id)) {
        return "air_assault";
    }
    if (cls === "infantry" || /rifle|soldier|engineer|saboteur|sniper|trooper|guard/.test(id)) {
        return "assault";
    }
    if (def?.deploysTo || /builder|mcv|supply|truck|cargo|ammo|fuel/.test(id)) {
        return "logistics";
    }
    if (/artillery|howitzer|gun|mortar|repair|recovery|mechanic|aa-/.test(id)) {
        return "support";
    }
    return "armour";
}

const ROLE_ORDER = Object.freeze(["assault", "armour", "support", "logistics", "air_assault"]);

/**
 * Propose ordered landing waves from the selected army and landing craft:
 * 1) soldiers and engineers, 2) tanks, 3) guns and repair, 4) supplies and a builder,
 * plus an optional helicopter air-assault wave.
 */
export function proposeLandingWaves(world, unitIds = [], craftIds = [], {
    unitDefs = null,
    helicopterIds = []
} = {}) {
    const cleanUnits = normalizeIdList(unitIds);
    const cleanCraft = normalizeIdList(craftIds);
    const cleanHelis = normalizeIdList(helicopterIds);
    const buckets = new Map(ROLE_ORDER.map((r) => [r, []]));

    let totalWeight = 0;
    const weightByUnitId = new Map();

    for (const id of cleanUnits) {
        const entity = world?.getEntityById?.(id);
        if (!entity || !isEntityAlive(entity)) continue;
        const role = classifyUnitWaveRole(entity, unitDefs);
        buckets.get(role).push(id);
        if (role !== "air_assault") {
            const w = cargoWeightOf(entity, unitDefs);
            weightByUnitId.set(id, w);
            totalWeight += w;
        }
    }

    for (const id of cleanHelis) {
        if (!buckets.get("air_assault").includes(id)) {
            buckets.get("air_assault").push(id);
        }
    }

    let craftCapacity = 0;
    const capacityByCraft = [];
    for (const id of cleanCraft) {
        const entity = world?.getEntityById?.(id);
        if (!entity || !isEntityAlive(entity)) continue;
        const tc = entity.getComponent?.(TransportComponent);
        const cap = tc?.capacity ?? DEFAULT_CRAFT_CAPACITY;
        craftCapacity += cap;
        capacityByCraft.push(cap);
    }

    const perCraftAvg = capacityByCraft.length > 0
        ? craftCapacity / capacityByCraft.length
        : DEFAULT_CRAFT_CAPACITY;
    const craftNeeded = totalWeight > 0 ? Math.max(1, Math.ceil(totalWeight / perCraftAvg)) : 0;
    const craftAvailable = capacityByCraft.length;
    const missingCraft = Math.max(0, craftNeeded - craftAvailable);

    const waves = [];
    let waveIdx = 0;
    for (const role of ROLE_ORDER) {
        const ids = buckets.get(role);
        if (!ids || ids.length === 0) continue;
        waves.push({
            index: waveIdx++,
            role,
            isAir: role === "air_assault",
            unitIds: ids,
            status: "pending"
        });
    }

    // Report units that don't fit in a single lift of the currently available craft.
    const overflowUnitIds = [];
    if (craftCapacity > 0 && totalWeight > craftCapacity) {
        let used = 0;
        for (const wave of waves) {
            if (wave.isAir) continue;
            for (const id of wave.unitIds) {
                const w = weightByUnitId.get(id) ?? 1;
                if (used + w <= craftCapacity) {
                    used += w;
                } else {
                    overflowUnitIds.push(id);
                }
            }
        }
    } else if (craftCapacity === 0) {
        for (const wave of waves) {
            if (!wave.isAir) overflowUnitIds.push(...wave.unitIds);
        }
    }

    return {
        waves,
        overflowUnitIds,
        totalWeight,
        craftCapacity,
        craftNeeded,
        craftAvailable,
        missingCraft
    };
}

/** Whether storm/high-wave conditions currently hold back sea landings (M15). */
export function isStormActive(world, match = null) {
    return Boolean(
        world?.weather === "storm"
        || match?.weather === "storm"
        || match?.stormActive === true
        || match?.highWaves === true
    );
}

/**
 * Compute outer-screen escort positions relative to the transport column center
 * so warships guard the landing craft on the flank.
 */
export function computeFormationOffsets(craftIds = [], escortIds = [], spacingPx = 72) {
    const offsets = new Map();
    const cCount = craftIds.length;
    for (let i = 0; i < cCount; i++) {
        const lateral = (i - (cCount - 1) / 2) * spacingPx;
        offsets.set(craftIds[i], { dx: 0, dy: lateral, role: "transport" });
    }
    const eCount = escortIds.length;
    const outerRadius = Math.max(spacingPx * 1.5, ((cCount + 1) * spacingPx) * 0.65);
    for (let i = 0; i < eCount; i++) {
        const angle = (Math.PI * 2 * i) / Math.max(1, eCount);
        offsets.set(escortIds[i], {
            dx: Math.cos(angle) * outerRadius,
            dy: Math.sin(angle) * outerRadius,
            role: "escort"
        });
    }
    return offsets;
}

/**
 * Deflect a sailing destination laterally if the direct line passes close to a
 * known wreck site (NV14).
 */
export function avoidWreckPosition(from, target, wreckPositions = [], clearancePx = DEFAULT_WRECK_CLEARANCE_PX) {
    if (!from || !target || !Array.isArray(wreckPositions) || wreckPositions.length === 0) {
        return target;
    }
    const vx = target.x - from.x;
    const vy = target.y - from.y;
    const lenSq = vx * vx + vy * vy;
    if (lenSq < 1) return target;

    for (const wreck of wreckPositions) {
        if (!wreck || !Number.isFinite(wreck.x) || !Number.isFinite(wreck.y)) continue;
        const wx = wreck.x - from.x;
        const wy = wreck.y - from.y;
        const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
        const px = from.x + vx * t;
        const py = from.y + vy * t;
        const dist = Math.hypot(wreck.x - px, wreck.y - py);
        if (dist < clearancePx) {
            const len = Math.sqrt(lenSq);
            const nx = -vy / len;
            const ny = vx / len;
            const sideSign = (wx * nx + wy * ny) >= 0 ? -1 : 1;
            const push = clearancePx * 1.25;
            return { x: wreck.x + nx * sideSign * push, y: wreck.y + ny * sideSign * push };
        }
    }
    return target;
}

/** Canonical spatial bucket key for beach landing arbitration across allied ops. */
export function beachKey(beach, tileSize = DEFAULT_TILE_SIZE) {
    if (!beach || !Number.isFinite(beach.x) || !Number.isFinite(beach.y)) return "none";
    const bx = Math.round(beach.x / (tileSize * 4));
    const by = Math.round(beach.y / (tileSize * 4));
    return `${bx},${by}`;
}

/**
 * Create a plain JSON wave-landing or evacuation operation from a command payload.
 */
export function createWaveLandingOperation(payload = {}, {
    world = null,
    unitDefs = null,
    simTimeMs = 0,
    side = "factionA",
    id = null
} = {}) {
    const mode = payload.mode === WAVE_MODES.EVACUATE ? WAVE_MODES.EVACUATE : WAVE_MODES.LAND;
    const beach = normalizePoint(payload.beach);
    const backupBeach = normalizePoint(payload.backupBeach);
    const homeShore = normalizePoint(payload.homeShore);
    const inlandRally = normalizePoint(payload.inlandRally)
        || (beach ? { x: beach.x + DEFAULT_INLAND_CLEAR_PX, y: beach.y } : null);
    const unitIds = normalizeIdList(payload.unitIds);
    const craftIds = normalizeIdList(payload.craftIds);
    const escortIds = normalizeIdList(payload.escortIds);
    const helicopterIds = normalizeIdList(payload.helicopterIds);
    const policy = VALID_POLICY_SET.has(payload.underFirePolicy)
        ? payload.underFirePolicy
        : UNDER_FIRE_POLICIES.LAND_ANYWAY;

    let waves;
    if (Array.isArray(payload.waves) && payload.waves.length > 0) {
        waves = payload.waves.map((w, idx) => ({
            index: idx,
            role: typeof w.role === "string" && w.role.length > 0 ? w.role : `wave_${idx + 1}`,
            isAir: Boolean(w.isAir),
            unitIds: normalizeIdList(w.unitIds),
            status: "pending"
        })).filter((w) => w.unitIds.length > 0);
    } else {
        const proposal = proposeLandingWaves(world, unitIds, craftIds, { unitDefs, helicopterIds });
        waves = proposal.waves;
    }

    const opId = typeof id === "string" && id.length > 0
        ? id
        : (typeof payload.operationId === "string" && payload.operationId.length > 0
            ? payload.operationId
            : `wave_${side}_${Math.trunc(simTimeMs)}`);

    return {
        id: opId,
        side,
        mode,
        phase: WAVE_PHASES.BOARDING,
        resumePhase: null,
        beach,
        currentBeach: beach ? { ...beach } : null,
        backupBeach,
        homeShore,
        inlandRally,
        unitIds,
        craftIds,
        initialCraftCount: Math.max(1, craftIds.length),
        escortIds,
        helicopterIds,
        waves,
        activeWaveIndex: 0,
        pendingReturnUnitIds: [],
        supplies: payload.supplies === true, // the first craft brings goods for a dump (UI88)
        keepSupplied: payload.keepSupplied === true, // and the craft go on bringing more
        bombardSeconds: clampBombardSeconds(payload.bombardSeconds),
        bombardElapsedSeconds: 0,
        underFirePolicy: policy,
        underFire: false,
        stormWarningIssued: false,
        heldReason: null,
        usingBackupBeach: false,
        abortedTurnBack: false,
        wreckPositions: Array.isArray(payload.wreckPositions)
            ? payload.wreckPositions.map(normalizePoint).filter(Boolean)
            : [],
        inlandDisembarkedIds: [],
        lostUnitIds: [],
        lostCraftIds: [],
        cancelled: false,
        createdAtMs: Math.trunc(simTimeMs),
        updatedAtMs: Math.trunc(simTimeMs)
    };
}

/**
 * Cancel a wave landing operation. Refused once ramps have dropped (`LANDING`),
 * completed, or already cancelled.
 */
export function cancelWaveLandingOperation(op) {
    if (!op) return { ok: false, reason: "not_found" };
    if (op.phase === WAVE_PHASES.LANDING) return { ok: false, reason: "ramps_dropped" };
    if (op.phase === WAVE_PHASES.COMPLETE || op.phase === WAVE_PHASES.CANCELLED) {
        return { ok: false, reason: "already_finished" };
    }
    op.cancelled = true;
    op.phase = WAVE_PHASES.CANCELLED;
    op.heldReason = null;
    return { ok: true, reason: "cancelled" };
}

/** Plain-JSON serialization of `match.waveLandings` for SaveLoad. */
export function serializeWaveLandings(match) {
    if (!match || !Array.isArray(match.waveLandings) || match.waveLandings.length === 0) return undefined;
    return cloneJson(match.waveLandings);
}

/** Restore `match.waveLandings` from save JSON. */
export function restoreWaveLandings(match, saved) {
    if (!match) return [];
    if (Array.isArray(saved) && saved.length > 0) {
        match.waveLandings = cloneJson(saved);
        return match.waveLandings;
    }
    return [];
}

/**
 * Pure deterministic ECS system executing `match.waveLandings` operations.
 */
export class WaveLandingSystem extends System {
    constructor(world, {
        match = null,
        unitDefs = null,
        tileSize = DEFAULT_TILE_SIZE,
        getNav = null,
        approachRadiusPx = DEFAULT_APPROACH_RADIUS_PX,
        onWarning = null,
        onPhaseChange = null
    } = {}) {
        super(world);
        this.priority = 3.6;
        this.match = match;
        this.unitDefs = unitDefs;
        this.tileSize = tileSize;
        this.getNav = typeof getNav === "function" ? getNav : null;
        this.approachRadiusPx = approachRadiusPx;
        this.onWarning = typeof onWarning === "function" ? onWarning : null;
        this.onPhaseChange = typeof onPhaseChange === "function" ? onPhaseChange : null;
        if (this.match && !Array.isArray(this.match.waveLandings)) {
            this.match.waveLandings = [];
        }
    }

    get operations() {
        if (!this.match) return [];
        if (!Array.isArray(this.match.waveLandings)) this.match.waveLandings = [];
        return this.match.waveLandings;
    }

    addOperation(op) {
        if (!this.match || !op) return null;
        const ops = this.operations;
        const existingIdx = ops.findIndex((o) => o.id === op.id);
        if (existingIdx >= 0) ops[existingIdx] = op;
        else ops.push(op);
        return op;
    }

    cancelOperation(opId) {
        const op = this.operations.find((o) => o.id === opId);
        return cancelWaveLandingOperation(op);
    }

    setPhase(op, nextPhase) {
        if (op.phase === nextPhase) return;
        const prev = op.phase;
        op.phase = nextPhase;
        this.onPhaseChange?.({ op, from: prev, to: nextPhase });
    }

    update(deltaTime = 1 / 15) {
        if (this.destroyed || !this.world || !this.match) return;
        const ops = [...this.operations].sort((a, b) => String(a.id).localeCompare(String(b.id)));
        const nav = this.getNav ? this.getNav() : null;
        const storm = isStormActive(this.world, this.match);

        // Track which beach bucket is currently held by an operation in LANDING.
        const lockedBeaches = new Map();
        for (const op of ops) {
            if (op.phase === WAVE_PHASES.LANDING && op.currentBeach) {
                lockedBeaches.set(beachKey(op.currentBeach, this.tileSize), op.id);
            }
        }

        for (const op of ops) {
            if (op.phase === WAVE_PHASES.COMPLETE || op.phase === WAVE_PHASES.CANCELLED) continue;
            op.updatedAtMs = Math.trunc(this.world.simTimeMs ?? 0);

            this.pruneLosses(op);

            const liveCraft = op.craftIds
                .map((id) => this.world.getEntityById?.(id))
                .filter(isEntityActiveAlive);
            if (liveCraft.length === 0 && !op.waves[op.activeWaveIndex]?.isAir) {
                this.setPhase(op, WAVE_PHASES.CANCELLED);
                op.heldReason = "no_craft_left";
                continue;
            }

            // Storm holdback before sailing/landing begins (M15).
            if (storm && (
                op.phase === WAVE_PHASES.GATHERING
                || op.phase === WAVE_PHASES.SAILING
                || op.phase === WAVE_PHASES.BOMBARDING
            )) {
                op.resumePhase = op.phase;
                op.heldReason = "storm";
                if (!op.stormWarningIssued) {
                    op.stormWarningIssued = true;
                    this.onWarning?.({ op, kind: "storm", message: "High waves hold the landing back." });
                }
                this.setPhase(op, WAVE_PHASES.HELD_STORM);
                continue;
            }
            if (op.phase === WAVE_PHASES.HELD_STORM) {
                if (storm) continue;
                const resume = op.resumePhase || WAVE_PHASES.SAILING;
                op.resumePhase = null;
                op.heldReason = null;
                this.setPhase(op, resume);
            }

            // Evaluate under-fire policy before ramps drop.
            if (op.underFire && op.mode === WAVE_MODES.LAND && (
                op.phase === WAVE_PHASES.SAILING
                || op.phase === WAVE_PHASES.BOMBARDING
            )) {
                const lossRatio = op.lostCraftIds.length / Math.max(1, op.initialCraftCount);
                if (lossRatio > TURN_BACK_LOSS_RATIO) {
                    if (op.underFirePolicy === UNDER_FIRE_POLICIES.TURN_BACK) {
                        op.abortedTurnBack = true;
                        op.heldReason = "turn_back";
                        this.setPhase(op, WAVE_PHASES.RETURNING);
                        continue;
                    }
                    if (op.underFirePolicy === UNDER_FIRE_POLICIES.SECOND_BEACH && op.backupBeach && !op.usingBackupBeach) {
                        op.usingBackupBeach = true;
                        op.currentBeach = { ...op.backupBeach };
                        op.underFire = false;
                        op.heldReason = "diverted_second_beach";
                        this.setPhase(op, WAVE_PHASES.SAILING);
                        continue;
                    }
                }
            }

            switch (op.phase) {
            case WAVE_PHASES.BOARDING:
                this.stepBoarding(op, liveCraft);
                break;
            case WAVE_PHASES.GATHERING:
                this.stepGathering(op, liveCraft);
                break;
            case WAVE_PHASES.SAILING:
                this.stepSailing(op, liveCraft, deltaTime);
                break;
            case WAVE_PHASES.BOMBARDING:
                this.stepBombarding(op, liveCraft, deltaTime, lockedBeaches);
                break;
            case WAVE_PHASES.LANDING:
                this.stepLanding(op, liveCraft, nav, lockedBeaches);
                break;
            case WAVE_PHASES.RETURNING:
                this.stepReturning(op, liveCraft, nav);
                break;
            default:
                break;
            }
        }
    }

    pruneLosses(op) {
        for (const id of op.craftIds) {
            const entity = this.world.getEntityById?.(id);
            if (!isEntityAlive(entity) && !op.lostCraftIds.includes(id)) {
                op.lostCraftIds.push(id);
            }
        }
        for (const id of op.unitIds) {
            const entity = this.world.getEntityById?.(id);
            if (!isEntityAlive(entity) && !op.lostUnitIds.includes(id)) {
                op.lostUnitIds.push(id);
            }
        }
        for (const wave of op.waves) {
            wave.unitIds = wave.unitIds.filter((id) => {
                const entity = this.world.getEntityById?.(id);
                return isEntityAlive(entity);
            });
        }
    }

    stepBoarding(op, liveCraft) {
        // Advance past empty waves.
        while (op.activeWaveIndex < op.waves.length && op.waves[op.activeWaveIndex].unitIds.length === 0) {
            op.waves[op.activeWaveIndex].status = "complete";
            op.activeWaveIndex++;
        }
        if (op.activeWaveIndex >= op.waves.length) {
            this.setPhase(op, WAVE_PHASES.COMPLETE);
            return;
        }

        const wave = op.waves[op.activeWaveIndex];
        wave.status = "boarding";

        if (wave.isAir) {
            // Helicopters fly straight to the inland rally point as their own wave.
            const dest = op.mode === WAVE_MODES.EVACUATE ? (op.homeShore || op.currentBeach) : (op.inlandRally || op.currentBeach);
            if (dest) {
                for (const id of wave.unitIds) {
                    const heli = this.world.getEntityById?.(id);
                    if (isEntityActiveAlive(heli)) {
                        heli.getComponent?.(MovementComponent)?.setTarget(dest.x, dest.y);
                        heli.getComponent?.(CommandComponent)?.issueCommand("move", { x: dest.x, y: dest.y }, false);
                    }
                }
            }
            wave.status = "complete";
            op.activeWaveIndex++;
            return;
        }

        const loadOrigin = op.mode === WAVE_MODES.EVACUATE ? (op.currentBeach || op.homeShore) : (op.homeShore || op.currentBeach);
        const remainingForNextTrip = [];

        for (const unitId of wave.unitIds) {
            const unit = this.world.getEntityById?.(unitId);
            if (!isEntityAlive(unit)) continue;
            if (isEmbarked(unit)) continue;

            // Find an available craft with room.
            let boarded = false;
            for (const craft of liveCraft) {
                const res = boardPassenger(this.world, craft, unit, { unitDefs: this.unitDefs });
                if (res.ok) {
                    boarded = true;
                    break;
                }
            }
            if (!boarded) {
                remainingForNextTrip.push(unitId);
                if (loadOrigin) {
                    unit.getComponent?.(MovementComponent)?.setTarget(loadOrigin.x, loadOrigin.y);
                }
            }
        }

        const anyLoaded = liveCraft.some((c) => (c.getComponent?.(TransportComponent)?.passengerIds?.length ?? 0) > 0);
        if (anyLoaded) {
            op.pendingReturnUnitIds = remainingForNextTrip;
            this.setPhase(op, WAVE_PHASES.GATHERING);
        } else if (remainingForNextTrip.length === 0) {
            wave.status = "complete";
            op.activeWaveIndex++;
        }
    }

    stepGathering(op, liveCraft) {
        const liveEscorts = op.escortIds
            .map((id) => this.world.getEntityById?.(id))
            .filter(isEntityActiveAlive);
        const offsets = computeFormationOffsets(
            liveCraft.map((c) => c.id),
            liveEscorts.map((e) => e.id)
        );
        const gatherOrigin = op.mode === WAVE_MODES.EVACUATE ? op.currentBeach : op.homeShore;
        if (gatherOrigin) {
            for (const ship of [...liveCraft, ...liveEscorts]) {
                const off = offsets.get(ship.id) || { dx: 0, dy: 0 };
                ship.getComponent?.(MovementComponent)?.setTarget(gatherOrigin.x + off.dx, gatherOrigin.y + off.dy);
            }
        }
        this.setPhase(op, WAVE_PHASES.SAILING);
    }

    stepSailing(op, liveCraft, deltaTime) {
        const rawDest = op.mode === WAVE_MODES.EVACUATE ? op.homeShore : op.currentBeach;
        if (!rawDest) {
            this.setPhase(op, WAVE_PHASES.COMPLETE);
            return;
        }
        const liveEscorts = op.escortIds
            .map((id) => this.world.getEntityById?.(id))
            .filter(isEntityActiveAlive);
        const fleet = [...liveCraft, ...liveEscorts];

        // Slowest ship sets the fleet pace.
        let slowestSpeed = Infinity;
        for (const ship of fleet) {
            const sp = ship.getComponent?.(MovementComponent)?.speed;
            if (Number.isFinite(sp) && sp > 0 && sp < slowestSpeed) slowestSpeed = sp;
        }
        if (!Number.isFinite(slowestSpeed)) slowestSpeed = 60;

        const offsets = computeFormationOffsets(
            liveCraft.map((c) => c.id),
            liveEscorts.map((e) => e.id)
        );

        let allArrived = true;
        for (const ship of liveCraft) {
            const pos = ship.getComponent?.(TransformComponent);
            const move = ship.getComponent?.(MovementComponent);
            if (!pos) continue;
            const off = offsets.get(ship.id) || { dx: 0, dy: 0 };
            const desired = avoidWreckPosition(pos, { x: rawDest.x + off.dx, y: rawDest.y + off.dy }, op.wreckPositions);
            const dist = Math.hypot(rawDest.x - pos.x, rawDest.y - pos.y);
            if (dist > this.approachRadiusPx) {
                allArrived = false;
                if (move) move.setTarget(desired.x, desired.y);
                // Advance deterministically at fleet speed when no physics mover runs in headless unit tests.
                if (deltaTime > 0 && move && !move.velocityManaged) {
                    const step = Math.min(dist, slowestSpeed * deltaTime);
                    const dx = desired.x - pos.x;
                    const dy = desired.y - pos.y;
                    const dLen = Math.hypot(dx, dy);
                    if (dLen > 1e-3) {
                        pos.x += (dx / dLen) * step;
                        pos.y += (dy / dLen) * step;
                    }
                }
            }
        }
        for (const escort of liveEscorts) {
            const pos = escort.getComponent?.(TransformComponent);
            const move = escort.getComponent?.(MovementComponent);
            const off = offsets.get(escort.id) || { dx: 0, dy: 0 };
            if (move && pos) move.setTarget(rawDest.x + off.dx, rawDest.y + off.dy);
        }

        if (allArrived) {
            if (op.mode === WAVE_MODES.LAND && op.bombardSeconds > 0 && liveEscorts.length > 0 && op.bombardElapsedSeconds < op.bombardSeconds) {
                this.setPhase(op, WAVE_PHASES.BOMBARDING);
            } else {
                this.setPhase(op, WAVE_PHASES.LANDING);
            }
        }
    }

    stepBombarding(op, liveCraft, deltaTime, lockedBeaches) {
        op.bombardElapsedSeconds += Math.max(0, Number(deltaTime) || 0);
        // Hold transports off the beach while escorts shell shore defences.
        for (const craft of liveCraft) {
            craft.getComponent?.(MovementComponent)?.stop();
        }
        if (op.bombardElapsedSeconds < op.bombardSeconds) return;

        const key = beachKey(op.currentBeach, this.tileSize);
        const holder = lockedBeaches.get(key);
        if (holder && holder !== op.id) {
            op.heldReason = "beach_occupied_by_ally";
            return;
        }
        op.heldReason = null;
        lockedBeaches.set(key, op.id);
        this.setPhase(op, WAVE_PHASES.LANDING);
    }

    stepLanding(op, liveCraft, nav, lockedBeaches) {
        const dest = op.mode === WAVE_MODES.EVACUATE ? op.homeShore : op.currentBeach;
        if (!dest) {
            this.setPhase(op, WAVE_PHASES.COMPLETE);
            return;
        }

        const key = beachKey(dest, this.tileSize);
        const holder = lockedBeaches.get(key);
        if (holder && holder !== op.id) {
            op.heldReason = "beach_occupied_by_ally";
            return;
        }
        op.heldReason = null;
        lockedBeaches.set(key, op.id);

        const inlandTarget = op.mode === WAVE_MODES.EVACUATE ? op.homeShore : (op.inlandRally || { x: dest.x + DEFAULT_INLAND_CLEAR_PX, y: dest.y });
        let stillLoaded = false;

        for (const craft of liveCraft) {
            const tc = craft.getComponent?.(TransportComponent);
            if (!tc || tc.passengerIds.length === 0) continue;
            const res = unloadPassengers(this.world, craft, {
                targetX: dest.x,
                targetY: dest.y,
                nav,
                tileSize: this.tileSize,
                onUnload: ({ passenger }) => {
                    if (!op.inlandDisembarkedIds.includes(passenger.id)) {
                        op.inlandDisembarkedIds.push(passenger.id);
                    }
                    // Clear the ramp immediately and hold inland until the final wave arrives.
                    if (inlandTarget && op.mode === WAVE_MODES.LAND) {
                        passenger.getComponent?.(MovementComponent)?.setTarget(inlandTarget.x, inlandTarget.y);
                        passenger.getComponent?.(CommandComponent)?.issueCommand("move", { x: inlandTarget.x, y: inlandTarget.y }, false);
                    }
                }
            });
            if (res.remainingIds.length > 0) stillLoaded = true;
        }

        if (stillLoaded) {
            op.heldReason = "beach_full";
            return;
        }

        op.heldReason = null;
        lockedBeaches.delete(key);

        const wave = op.waves[op.activeWaveIndex];
        if (op.pendingReturnUnitIds.length > 0 && wave) {
            // Re-board the overflow units of the same wave on the return trip.
            wave.unitIds = [...op.pendingReturnUnitIds];
            op.pendingReturnUnitIds = [];
            this.setPhase(op, WAVE_PHASES.RETURNING);
            return;
        }

        if (wave) wave.status = "complete";
        op.activeWaveIndex++;
        if (op.activeWaveIndex < op.waves.length) {
            this.setPhase(op, WAVE_PHASES.RETURNING);
        } else {
            this.setPhase(op, WAVE_PHASES.COMPLETE);
        }
    }

    stepReturning(op, liveCraft) {
        if (op.abortedTurnBack) {
            if (op.homeShore) {
                for (const craft of liveCraft) {
                    craft.getComponent?.(MovementComponent)?.setTarget(op.homeShore.x, op.homeShore.y);
                }
            }
            this.setPhase(op, WAVE_PHASES.COMPLETE);
            return;
        }
        if (op.homeShore) {
            for (const craft of liveCraft) {
                craft.getComponent?.(MovementComponent)?.setTarget(op.homeShore.x, op.homeShore.y);
            }
        }
        this.setPhase(op, WAVE_PHASES.BOARDING);
    }
}
