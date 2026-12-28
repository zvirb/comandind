/**
 * Whole-knot traffic untangling for friendly units in narrow passes, crossings,
 * and crowded bases (U64).
 *
 * `Crowd` handles single-unit sliding, asking standing friends aside, and local
 * detours. When groups of moving friends lock up nose-to-nose or jam between
 * base buildings, `KnotResolver` detects the touching stalled chain as a whole:
 *  - In a pass or crossing: picks one direction to clear first (more units
 *    inside, or longer way out), keeps that lock until the winners clear the
 *    pass, backs out yielding streams in reverse/zipper order to staging spots
 *    beside the mouth, and promotes queued streams in turn at 3-way crossings.
 *  - Before entering a narrow pass: waits outside beside the mouth (or reroutes
 *    if an alternate way is faster than waiting) when oncoming friends already
 *    occupy the pass and two streams cannot pass abreast.
 *  - Inside a base: peels outer units away from the knot middle first until the
 *    inner units can move, and advertises active knot zones so factories and new
 *    routes stay out.
 *
 * Pure deterministic logic: zero PIXI, DOM, timers, or Math.random().
 */
import { CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { teamKeyOf } from "../ecs/combat/targeting.js";
import { DIR_X, DIR_Y } from "./NavMap.js";

export const KNOT_STALL_SECONDS = 3.0;
const HARDLY_MOVED_TILES = 0.65;
const CHAIN_TOUCH_SLACK_PX = 18;
const CHECK_INTERVAL_SECONDS = 0.25;
const PASS_CORRIDOR_MAX_TILES = 5;
const PASS_CLEAR_MARGIN_PX = 14;
const PASS_LOCK_TIMEOUT_SECONDS = 26;
const PASS_WAIT_MAX_SECONDS = 16;
const BASE_PEEL_HOLD_SECONDS = 1.6;
const BASE_PEEL_MAX_SECONDS = 8.0;
const HOLD_RETURN_TOLERANCE_PX = 12;
const KNOT_ZONE_TTL_MS = 4500;
const AVOID_ON_RESUME_MS = 6000;
const PROACTIVE_LOOKAHEAD_TILES = 6;
const STAGING_SEARCH_LIMIT = 900;
const NEW_UNIT_GRACE_MS = 1000;

function sq(ax, ay, bx, by) {
    return (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
}

function pointToSegmentSq(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return sq(px, py, ax, ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    return sq(px, py, ax + dx * t, ay + dy * t);
}

function teamKeyOfEntity(entity) {
    const key = teamKeyOf(entity);
    if (key) return key;
    const unit = entity?.getComponent?.(UnitComponent);
    const side = unit?.playerId ?? unit?.faction ?? null;
    return side ? `side:${side}` : null;
}

function snapshotCommand(entity) {
    const cmd = entity?.getComponent?.(CommandComponent);
    if (!cmd) return null;
    const target = cmd.commandTarget && typeof cmd.commandTarget === "object" ? cmd.commandTarget : null;
    return {
        currentCommand: cmd.currentCommand ?? null,
        x: target && Number.isFinite(target.x) ? target.x : null,
        y: target && Number.isFinite(target.y) ? target.y : null,
        targetId: target && target.targetId !== undefined && target.targetId !== null ? target.targetId : null
    };
}

function commandsEqual(a, b) {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return a.currentCommand === b.currentCommand
        && a.x === b.x
        && a.y === b.y
        && a.targetId === b.targetId;
}

function cloneCmdSnapshot(s) {
    return s ? { ...s } : null;
}

function packTile(tx, ty) {
    return ((ty & 0x3fff) << 14) | (tx & 0x3fff);
}

function samePoint(ax, ay, bx, by, eps = 1.5) {
    return Number.isFinite(ax) && Number.isFinite(ay)
        && Number.isFinite(bx) && Number.isFinite(by)
        && Math.abs(ax - bx) <= eps
        && Math.abs(ay - by) <= eps;
}

function isPointTakenByAssigned(x, y, r, assigned, bodies, excludeId = -1) {
    for (let i = 0; i < assigned.length; i++) {
        const s = assigned[i];
        const room = r + s.r + 4;
        if (sq(x, y, s.x, s.y) < room * room) return true;
    }
    for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (!b || b.air || b.id === excludeId) continue;
        // Moving units that are NOT yielding right now will vacate their tile; still avoid parked/enemies/yielding targets
        if (b.moving && !b.wasParked) continue;
        const room = r + b.r + 2;
        if (sq(x, y, b.x, b.y) < room * room) return true;
    }
    return false;
}

export class KnotResolver {
    constructor(pathfinding) {
        this.pathfinding = pathfinding;
        this.enabled = true;
        this.maneuvers = new Map(); // entityId -> maneuver record
        this.passLocks = new Map(); // lockId -> pass lock record
        this.knotZones = []; // [{ id, x, y, r, teamKey, untilMs }]
        this.winnerIds = new Set(); // entityIds currently holding right-of-way
        this.bypassCooldowns = new Map(); // entityId -> untilMs
        this.nextLockId = 1;
        this.nextKnotId = 1;
        this.checkTimer = 0;
        this.stats = {
            knotsDetected: 0,
            passLocksCreated: 0,
            basePeelsCreated: 0,
            proactiveWaits: 0,
            proactiveDetours: 0
        };
    }

    get nav() {
        return this.pathfinding?.nav ?? null;
    }

    get crowd() {
        return this.pathfinding?.crowd ?? null;
    }

    get world() {
        return this.pathfinding?.world ?? null;
    }

    get tileSize() {
        return this.pathfinding?.tileMap?.tileSize || this.nav?.map?.tileSize || 48;
    }

    simNowMs() {
        return this.world?.simTimeMs ?? 0;
    }

    /** True while an entity is running a temporary yield, wait, peel, or hold-return leg. */
    isUnderManeuver(entityId) {
        return this.maneuvers.has(entityId);
    }

    /** True while an entity holds PassLock right-of-way and must not yield back. */
    isWinner(entityId) {
        return this.winnerIds.has(entityId);
    }

    /** Lower values run earlier inside Crowd.update so rear/edge units vacate first. */
    priorityBiasOf(entityId) {
        const m = this.maneuvers.get(entityId);
        if (m) return m.priorityBias || 0;
        return 0;
    }

    /** Active knot zones for factory exit checks and RoutePlanner avoidance. */
    getActiveKnotZones(sideOrTeamKey = null) {
        const now = this.simNowMs();
        if (this.knotZones.length === 0) return [];
        const filterTeam = sideOrTeamKey
            ? (sideOrTeamKey.includes(":") ? sideOrTeamKey : `side:${sideOrTeamKey}`)
            : null;
        const out = [];
        for (let i = 0; i < this.knotZones.length; i++) {
            const z = this.knotZones[i];
            if (z.untilMs <= now) continue;
            if (filterTeam && z.teamKey && z.teamKey !== filterTeam && !z.teamKey.startsWith("team:")) continue;
            out.push({ id: z.id, x: z.x, y: z.y, r: z.r, teamKey: z.teamKey });
        }
        return out;
    }

    /** Active knot zones matching an entity's team key (allies share knot zones). */
    getAvoidZonesForEntity(entity) {
        const now = this.simNowMs();
        if (this.knotZones.length === 0) return [];
        const tk = teamKeyOfEntity(entity);
        const out = [];
        for (let i = 0; i < this.knotZones.length; i++) {
            const z = this.knotZones[i];
            if (z.untilMs <= now) continue;
            if (!tk || z.teamKey === tk) {
                out.push({ x: z.x, y: z.y, r: z.r });
            }
        }
        return out;
    }

    /** Keep maneuver, lock, and knot zone coordinates aligned when the map grows (LM02). */
    shiftPosition(shift) {
        if (!shift) return;
        const sx = shift.x || 0;
        const sy = shift.y || 0;
        for (const m of this.maneuvers.values()) {
            m.assignedX += sx;
            m.assignedY += sy;
            m.resumeX += sx;
            m.resumeY += sy;
            if (m.avoidOnResume) {
                m.avoidOnResume.x += sx;
                m.avoidOnResume.y += sy;
            }
            if (m.cmdSnapshot && m.cmdSnapshot.x !== null) {
                m.cmdSnapshot.x += sx;
                m.cmdSnapshot.y += sy;
            }
        }
        for (const lock of this.passLocks.values()) {
            lock.centerX += sx;
            lock.centerY += sy;
        }
        for (let i = 0; i < this.knotZones.length; i++) {
            this.knotZones[i].x += sx;
            this.knotZones[i].y += sy;
        }
    }

    /** Clear all state for an entity removed from the world. */
    remove(entityId) {
        this.maneuvers.delete(entityId);
        this.winnerIds.delete(entityId);
        this.bypassCooldowns.delete(entityId);
        for (const lock of this.passLocks.values()) {
            lock.winnerIds = lock.winnerIds.filter((id) => id !== entityId);
            if (Array.isArray(lock.queuedStreams)) {
                for (const q of lock.queuedStreams) {
                    q.ids = q.ids.filter((id) => id !== entityId);
                }
            }
        }
    }

    /** Called inside Crowd.collect to update priorityBias and stall tracking inputs. */
    applyBodyState(body) {
        if (body.anchorX === undefined) {
            body.anchorX = body.x;
            body.anchorY = body.y;
            body.stalledTime = 0;
        }
        body.priorityBias = this.priorityBiasOf(body.id);
    }

    /** Main per-tick update called inside PathfindingSystem.update before collectOrders. */
    update(deltaTime) {
        if (!this.enabled || !this.crowd || !this.world || deltaTime <= 0) return;
        const now = this.simNowMs();
        const ts = this.tileSize;
        const moveThresholdSq = (HARDLY_MOVED_TILES * ts) * (HARDLY_MOVED_TILES * ts);

        if (this.bypassCooldowns.size > 0) {
            for (const [eid, untilMs] of this.bypassCooldowns) {
                if (untilMs <= now) this.bypassCooldowns.delete(eid);
            }
        }

        // Prune expired knot zones in place.
        if (this.knotZones.length > 0) {
            let w = 0;
            for (let i = 0; i < this.knotZones.length; i++) {
                if (this.knotZones[i].untilMs > now) this.knotZones[w++] = this.knotZones[i];
            }
            this.knotZones.length = w;
        }

        // Fast path: advance active maneuvers and locks first.
        if (this.maneuvers.size > 0) {
            this._stepManeuvers(deltaTime, now);
        }
        if (this.passLocks.size > 0) {
            this._stepPassLocks(deltaTime);
        }

        // Update stall clocks on every living ground unit from Crowd's previous step.
        let anyStalled = false;
        const bodies = this.crowd.list;
        for (let i = 0; i < bodies.length; i++) {
            const body = bodies[i];
            const entity = body.entity;
            if (!entity || !entity.active || entity.destroyed || !body.free || body.air) {
                body.stalledTime = 0;
                continue;
            }
            const transform = entity.getComponent(TransformComponent);
            const movement = entity.getComponent(MovementComponent);
            if (!transform || !movement) continue;

            const man = this.maneuvers.get(body.id);
            if (man && (man.phase === "waiting" || man.phase === "hold_wait")) {
                body.anchorX = transform.x;
                body.anchorY = transform.y;
                body.stalledTime = 0;
                continue;
            }

            if (!movement.isMoving) {
                body.anchorX = transform.x;
                body.anchorY = transform.y;
                body.stalledTime = 0;
                if (body.holdHomeX !== null && body.holdHomeX !== undefined) {
                    this._tickHoldReturn(body, bodies, deltaTime, ts);
                }
                continue;
            }

            // Do not count a unit holding position to shoot at an active combat target.
            const combat = entity.getComponent("CombatComponent");
            if (combat?.target?.active && !man) {
                body.anchorX = transform.x;
                body.anchorY = transform.y;
                body.stalledTime = 0;
                continue;
            }

            if (body.anchorX === undefined || sq(transform.x, transform.y, body.anchorX, body.anchorY) > moveThresholdSq) {
                body.anchorX = transform.x;
                body.anchorY = transform.y;
                body.stalledTime = 0;
            } else {
                body.stalledTime = (body.stalledTime || 0) + deltaTime;
                if (body.stalledTime >= KNOT_STALL_SECONDS) anyStalled = true;
            }
        }

        this.checkTimer += deltaTime;
        const runProactive = this.nav && this.checkTimer >= CHECK_INTERVAL_SECONDS;
        if (runProactive) this.checkTimer = 0;

        if (!anyStalled && !runProactive) return;

        // Avoid injecting newly spawned units directly into an active friendly knot.
        if (this.knotZones.length > 0) {
            this._redirectNewUnitsFromKnots(now);
        }

        if (runProactive && this.nav) {
            this._checkProactivePassEntry(bodies, now);
        }

        if (anyStalled) {
            this._detectAndResolveKnots(bodies, now);
        }
    }

    _tickHoldReturn(body, bodies, deltaTime, ts) {
        const entity = body.entity;
        const cmd = entity.getComponent(CommandComponent);
        if (!cmd || cmd.stance !== "hold" || cmd.currentCommand) {
            body.holdHomeX = null;
            body.holdHomeY = null;
            body.holdClearTime = 0;
            return;
        }
        if ((body.yieldTime || 0) > 0 || this.maneuvers.has(body.id)) {
            body.holdClearTime = 0;
            return;
        }
        const homeX = body.holdHomeX;
        const homeY = body.holdHomeY;
        const nearSq = (2.8 * ts) * (2.8 * ts);
        let busy = false;
        for (let i = 0; i < bodies.length; i++) {
            const other = bodies[i];
            if (other === body || other.air || !other.moving || other.teamKey !== body.teamKey) continue;
            if (this.maneuvers.get(other.id)?.kind === "hold_return") continue;
            if (sq(other.x, other.y, body.x, body.y) <= nearSq || sq(other.x, other.y, homeX, homeY) <= nearSq) {
                busy = true;
                break;
            }
        }
        if (busy) {
            body.holdClearTime = 0;
            return;
        }
        body.holdClearTime = (body.holdClearTime || 0) + deltaTime;
        if (body.holdClearTime < 0.5) return;

        const dist = Math.hypot(body.x - homeX, body.y - homeY);
        body.holdHomeX = null;
        body.holdHomeY = null;
        body.holdClearTime = 0;
        if (dist <= HOLD_RETURN_TOLERANCE_PX) return;

        const movement = entity.getComponent(MovementComponent);
        if (!movement) return;
        movement.setTarget(homeX, homeY);
        this.maneuvers.set(body.id, {
            kind: "hold_return",
            phase: "returning",
            passId: null,
            assignedX: homeX,
            assignedY: homeY,
            resumeX: homeX,
            resumeY: homeY,
            wasIdle: true,
            wasHold: true,
            savedRank: 0,
            savedArrivalHeading: movement.arrivalHeading ?? null,
            savedGroupArrivalDistance: movement.groupArrivalDistance ?? 0,
            savedGroupId: null,
            savedSlot: null,
            cmdSnapshot: cloneCmdSnapshot(snapshotCommand(entity)),
            avoidOnResume: null,
            priorityBias: 0,
            arriveRadius: Math.max(HOLD_RETURN_TOLERANCE_PX, body.r * 0.65),
            probeX: null,
            probeY: null,
            probeUx: null,
            probeUy: null,
            clearTiles: null,
            elapsed: 0,
            waitTimer: 0
        });
    }

    _enterWaitingPhase(entity, movement, transform, m, phase) {
        m.phase = phase;
        m.waitTimer = 0;
        movement.stop();
    }

    // ------------------------------------------------------------ maneuver lifecycle
    _hasExternalOverride(entity, movement, m) {
        if (!commandsEqual(snapshotCommand(entity), m.cmdSnapshot)) return true;
        if (m.phase === "moving" || m.phase === "returning") {
            if (movement.isMoving && !samePoint(movement.targetX, movement.targetY, m.assignedX, m.assignedY, 3)) {
                return true;
            }
        } else if (m.phase === "waiting" || m.phase === "hold_wait") {
            if (movement.isMoving) return true;
        }
        return false;
    }

    _stepManeuvers(deltaTime, now) {
        const toRelease = [];
        for (const [id, m] of this.maneuvers) {
            const entity = this.world.getEntityById(id);
            const movement = entity?.getComponent(MovementComponent);
            const transform = entity?.getComponent(TransformComponent);
            if (!entity || !entity.active || entity.destroyed || !movement || !transform) {
                this.maneuvers.delete(id);
                continue;
            }
            if (this._hasExternalOverride(entity, movement, m)) {
                // Player or AI gave a new order: drop maneuver immediately and obey.
                this.maneuvers.delete(id);
                continue;
            }

            m.elapsed += deltaTime;
            const arriveDist = Math.max(HOLD_RETURN_TOLERANCE_PX, m.arriveRadius || 16);

            if (m.phase === "returning") {
                const dist = Math.hypot(transform.x - m.assignedX, transform.y - m.assignedY);
                if (dist <= arriveDist || !movement.isMoving || m.elapsed > BASE_PEEL_MAX_SECONDS) {
                    if (dist <= arriveDist) movement.stop();
                    this.maneuvers.delete(id);
                }
                continue;
            }

            if (m.phase === "moving") {
                const dist = Math.hypot(transform.x - m.assignedX, transform.y - m.assignedY);
                if (dist <= arriveDist || (!movement.isMoving && m.elapsed > 0.35)) {
                    this._enterWaitingPhase(
                        entity,
                        movement,
                        transform,
                        m,
                        m.kind === "base_peel" ? "hold_wait" : "waiting"
                    );
                    continue;
                }
                if (m.kind === "base_peel" && m.elapsed >= BASE_PEEL_MAX_SECONDS) {
                    toRelease.push(id);
                } else if (m.kind !== "base_peel" && !m.passId && m.elapsed >= PASS_WAIT_MAX_SECONDS) {
                    toRelease.push(id);
                } else if (m.passId && m.elapsed >= PASS_LOCK_TIMEOUT_SECONDS) {
                    toRelease.push(id);
                }
                continue;
            }

            // waiting / hold_wait
            m.waitTimer += deltaTime;
            if (m.kind === "base_peel") {
                if (m.waitTimer >= BASE_PEEL_HOLD_SECONDS || m.elapsed >= BASE_PEEL_MAX_SECONDS) {
                    toRelease.push(id);
                }
            } else {
                const lock = m.passId ? this.passLocks.get(m.passId) : null;
                if (!lock) {
                    if (m.kind === "proactive_wait") {
                        if (!this._isAheadPassBusyByOncoming(entity, m) || m.waitTimer >= PASS_WAIT_MAX_SECONDS) {
                            toRelease.push(id);
                        }
                    } else {
                        toRelease.push(id);
                    }
                } else if (m.waitTimer >= PASS_LOCK_TIMEOUT_SECONDS) {
                    toRelease.push(id);
                }
            }
        }

        for (let i = 0; i < toRelease.length; i++) {
            this._releaseManeuver(toRelease[i], now);
        }
    }

    _releaseManeuver(entityId, now = this.simNowMs()) {
        const m = this.maneuvers.get(entityId);
        if (!m) return;
        this.maneuvers.delete(entityId);
        const entity = this.world.getEntityById(entityId);
        const movement = entity?.getComponent(MovementComponent);
        if (!entity || !entity.active || entity.destroyed || !movement) return;

        if (m.avoidOnResume) {
            movement.avoid = (movement.avoid || []).filter(({ until }) => now < until);
            movement.avoid.push({
                x: m.avoidOnResume.x,
                y: m.avoidOnResume.y,
                r: m.avoidOnResume.r,
                until: now + AVOID_ON_RESUME_MS
            });
        }

        if (m.wasIdle) {
            if (m.wasHold) {
                const transform = entity.getComponent(TransformComponent);
                if (transform && Math.hypot(transform.x - m.resumeX, transform.y - m.resumeY) > HOLD_RETURN_TOLERANCE_PX) {
                    movement.setTarget(m.resumeX, m.resumeY);
                    this.pathfinding?.plans?.delete(entityId);
                    this.maneuvers.set(entityId, {
                        ...m,
                        kind: "hold_return",
                        phase: "returning",
                        assignedX: m.resumeX,
                        assignedY: m.resumeY,
                        elapsed: 0,
                        waitTimer: 0,
                        priorityBias: 0
                    });
                }
            }
            return;
        }

        // Restore real order without mutating CommandComponent.
        movement.setTarget(m.resumeX, m.resumeY);
        this.pathfinding?.plans?.delete(entityId);
        movement.arrivalHeading = m.savedArrivalHeading ?? null;
        movement.groupArrivalDistance = m.savedGroupArrivalDistance ?? 0;
        if (m.savedRank > 0) movement.planRank = m.savedRank;
        if (m.savedGroupId && this.pathfinding?.groups?.has(m.savedGroupId) && m.savedSlot) {
            const group = this.pathfinding.groups.get(m.savedGroupId);
            this.pathfinding.groupOrders.set(entityId, { group, slot: m.savedSlot });
        }
        const body = this.crowd?.bodies?.get(entityId);
        if (body) {
            body.slow = 0;
            body.tries = 0;
            body.circling = 0;
            body.closest = Infinity;
            body.stalledTime = 0;
            body.yieldTime = 0;
            body.anchorX = entity.getComponent(TransformComponent)?.x ?? body.x;
            body.anchorY = entity.getComponent(TransformComponent)?.y ?? body.y;
        }
    }

    _stepPassLocks(deltaTime) {
        const now = this.simNowMs();
        const completed = [];
        this.winnerIds.clear();

        for (const [lockId, lock] of this.passLocks) {
            lock.elapsed += deltaTime;
            const stillCrossing = [];
            for (let i = 0; i < lock.winnerIds.length; i++) {
                const id = lock.winnerIds[i];
                const entity = this.world.getEntityById(id);
                const transform = entity?.getComponent(TransformComponent);
                const movement = entity?.getComponent(MovementComponent);
                if (!entity || !entity.active || entity.destroyed || !transform || !movement) continue;
                if (!movement.isMoving && !this.maneuvers.has(id)) continue;
                if (lock.elapsed >= PASS_LOCK_TIMEOUT_SECONDS) continue;

                const proj = (transform.x - lock.centerX) * lock.winnerDirX
                    + (transform.y - lock.centerY) * lock.winnerDirY;
                if (proj > lock.exitDistPx) continue;

                // If player redirected winner backward away from the pass, drop it.
                const goalX = movement.targetX;
                const goalY = movement.targetY;
                if (Number.isFinite(goalX) && Number.isFinite(goalY)) {
                    const gProj = (goalX - lock.centerX) * lock.winnerDirX
                        + (goalY - lock.centerY) * lock.winnerDirY;
                    if (gProj < -this.tileSize && proj < 0) continue;
                }

                stillCrossing.push(id);
                this.winnerIds.add(id);
            }

            lock.winnerIds = stillCrossing;
            if (stillCrossing.length === 0) {
                // Promote next queued stream at a 3-way+ crossing before releasing remaining streams.
                let promoted = null;
                while (Array.isArray(lock.queuedStreams) && lock.queuedStreams.length > 0 && !promoted) {
                    const next = lock.queuedStreams.shift();
                    const aliveIds = [];
                    for (const id of next.ids) {
                        const entity = this.world.getEntityById(id);
                        if (entity && entity.active && !entity.destroyed) aliveIds.push(id);
                    }
                    if (aliveIds.length > 0) {
                        promoted = { ...next, ids: aliveIds };
                    }
                }
                if (promoted) {
                    lock.winnerDirX = promoted.dirX;
                    lock.winnerDirY = promoted.dirY;
                    lock.winnerIds = promoted.ids;
                    lock.exitDistPx = promoted.exitDistPx ?? lock.exitDistPx;
                    lock.elapsed = 0;
                    for (const m of this.maneuvers.values()) {
                        if (m.passId === lockId) {
                            m.waitTimer = 0;
                            m.elapsed = 0;
                        }
                    }
                    for (const id of promoted.ids) {
                        this.winnerIds.add(id);
                        this._releaseManeuver(id, now);
                    }
                } else {
                    completed.push(lockId);
                }
            }
        }

        for (let i = 0; i < completed.length; i++) {
            const lockId = completed[i];
            this.passLocks.delete(lockId);
            for (const [eid, m] of this.maneuvers) {
                if (m.passId === lockId) {
                    this._releaseManeuver(eid, now);
                }
            }
        }
    }

    _redirectNewUnitsFromKnots(now) {
        for (const entity of this.pathfinding.entities) {
            if (!entity.active || entity.destroyed) continue;
            if (now - (entity.creationTime ?? 0) > NEW_UNIT_GRACE_MS) continue;
            if (this.maneuvers.has(entity.id)) continue;
            const movement = entity.getComponent(MovementComponent);
            const transform = entity.getComponent(TransformComponent);
            if (!movement || !transform || !movement.isMoving || movement.movementClass === "air") continue;
            const zones = this.getAvoidZonesForEntity(entity);
            for (const z of zones) {
                const startIn = sq(transform.x, transform.y, z.x, z.y) < z.r * z.r;
                const goalIn = Number.isFinite(movement.targetX)
                    && sq(movement.targetX, movement.targetY, z.x, z.y) < z.r * z.r;
                if (!startIn && goalIn) {
                    const spot = this._findOutsideKnotSpot(entity, movement, transform, z);
                    if (spot) {
                        this._assignManeuver(entity, movement, transform, {
                            kind: "base_peel",
                            phase: "moving",
                            assignedX: spot.x,
                            assignedY: spot.y,
                            priorityBias: 0,
                            avoidOnResume: { x: z.x, y: z.y, r: z.r }
                        });
                    }
                    break;
                }
            }
        }
    }

    _findOutsideKnotSpot(entity, movement, transform, zone) {
        if (!this.nav) return null;
        const ts = this.tileSize;
        const size = Math.max(1, Math.ceil(movement.navWidth || 1));
        const layer = this.nav.layer(movement.movementClass || "tracked", size);
        const dx = transform.x - zone.x;
        const dy = transform.y - zone.y;
        const len = Math.hypot(dx, dy) || 1;
        const targetDist = zone.r + ts * 1.5;
        const gx = Math.round((zone.x + (dx / len) * targetDist) / ts - size / 2);
        const gy = Math.round((zone.y + (dy / len) * targetDist) / ts - size / 2);
        const tile = layer.nearestFit(gx, gy, layer.componentOf(layer.nearestFit(Math.round(transform.x / ts - size / 2), Math.round(transform.y / ts - size / 2))));
        if (tile < 0) return null;
        const tx = tile % layer.mapWidth;
        const ty = (tile - tx) / layer.mapWidth;
        return { x: (tx + size / 2) * ts, y: (ty + size / 2) * ts };
    }

    // ------------------------------------------------------------ proactive pass check
    _corridorProfile(movementClass, wx, wy, ux, uy, maxScan = 5) {
        const nav = this.nav;
        const ts = this.tileSize;
        if (!nav) return { freeLeft: maxScan, freeRight: maxScan, clearTiles: maxScan * 2 + 1 };
        const single = nav.layer(movementClass || "tracked", 1);
        const tx = Math.max(0, Math.min(single.mapWidth - 1, Math.floor(wx / ts)));
        const ty = Math.max(0, Math.min(single.mapHeight - 1, Math.floor(wy / ts)));
        const rx = -uy;
        const ry = ux;
        const scan = (sign) => {
            let count = 0;
            let px = tx;
            let py = ty;
            for (let step = 1; step <= maxScan; step++) {
                const sx = Math.round(tx + rx * sign * step);
                const sy = Math.round(ty + ry * sign * step);
                if (sx < 0 || sy < 0 || sx >= single.mapWidth || sy >= single.mapHeight) break;
                if (!single.fits(sx, sy)) break;
                if (single.edges && Math.abs(sx - px) + Math.abs(sy - py) === 1) {
                    const d = sx > px ? 1 : sx < px ? 3 : sy > py ? 2 : 0;
                    if (single.cliffBetween(px, py, d)) break;
                }
                count++;
                px = sx;
                py = sy;
            }
            return count;
        };
        const freeLeft = scan(-1);
        const freeRight = scan(1);
        return { tx, ty, freeLeft, freeRight, clearTiles: 1 + freeLeft + freeRight };
    }

    _minClearanceAllAxes(movementClass, wx, wy, maxScan = 5) {
        const a0 = this._corridorProfile(movementClass, wx, wy, 1, 0, maxScan).clearTiles;
        const a1 = this._corridorProfile(movementClass, wx, wy, 0, 1, maxScan).clearTiles;
        const d = 0.70710678;
        const a2 = this._corridorProfile(movementClass, wx, wy, d, d, maxScan).clearTiles;
        const a3 = this._corridorProfile(movementClass, wx, wy, d, -d, maxScan).clearTiles;
        return Math.min(a0, a1, a2, a3);
    }

    _aheadPoint(body, lookDistPx) {
        const m = body.movement;
        if (!m || !Array.isArray(m.path) || m.pathIndex >= m.path.length) return null;
        let left = lookDistPx;
        let x = body.x;
        let y = body.y;
        for (let i = m.pathIndex; i < m.path.length; i++) {
            const p = m.path[i];
            const seg = Math.hypot(p.x - x, p.y - y);
            if (seg >= left && seg > 1e-3) {
                const t = left / seg;
                return { x: x + (p.x - x) * t, y: y + (p.y - y) * t, ux: (p.x - x) / seg, uy: (p.y - y) / seg };
            }
            left -= seg;
            x = p.x;
            y = p.y;
        }
        return null;
    }

    _checkProactivePassEntry(bodies, now) {
        const ts = this.tileSize;
        for (let i = 0; i < bodies.length; i++) {
            const body = bodies[i];
            if (!body.moving || !body.free || body.air || !body.teamKey) continue;
            if (this.maneuvers.has(body.id) || this.winnerIds.has(body.id)) continue;

            const ahead = this._aheadPoint(body, 3.5 * ts);
            if (!ahead) continue;
            const curProfile = this._corridorProfile(body.movement.movementClass, body.x, body.y, ahead.ux, ahead.uy, 5);
            const aheadProfile = this._corridorProfile(body.movement.movementClass, ahead.x, ahead.y, ahead.ux, ahead.uy, 5);
            // Trigger only when approaching from open ground into a narrow bottleneck.
            if (curProfile.clearTiles < aheadProfile.clearTiles + 2 && curProfile.clearTiles <= PASS_CORRIDOR_MAX_TILES) continue;
            if (aheadProfile.clearTiles > PASS_CORRIDOR_MAX_TILES) continue;

            // Check if an active PassLock covers the bottleneck ahead with an opposing/crossing winner.
            let blockingLock = null;
            for (const lock of this.passLocks.values()) {
                if (lock.teamKey !== body.teamKey) continue;
                const d = Math.hypot(ahead.x - lock.centerX, ahead.y - lock.centerY);
                if (d <= lock.radiusPx + 2.5 * ts) {
                    const align = ahead.ux * lock.winnerDirX + ahead.uy * lock.winnerDirY;
                    if (align < 0.45) {
                        blockingLock = lock;
                        break;
                    }
                }
            }

            // Or check if oncoming friends are already inside the narrow bottleneck.
            let waitSeconds = 0;
            let passMidX = ahead.x;
            let passMidY = ahead.y;
            let passBusy = false;
            if (blockingLock) {
                passBusy = true;
                passMidX = blockingLock.centerX;
                passMidY = blockingLock.centerY;
                waitSeconds = 5;
            } else {
                const probe = this._aheadPoint(body, PROACTIVE_LOOKAHEAD_TILES * ts) || ahead;
                const maxRadius = 2.5 * ts;
                let maxOncomingR = 0;
                let furthestDist = 0;
                let oncomingSpeed = Math.max(40, body.speed);
                let oncomingCount = 0;
                for (let j = 0; j < bodies.length; j++) {
                    const other = bodies[j];
                    if (other === body || !other.moving || !other.free || other.air) continue;
                    if (other.teamKey !== body.teamKey) continue;
                    if (sq(other.x, other.y, ahead.x, ahead.y) > maxRadius * maxRadius
                        && sq(other.x, other.y, probe.x, probe.y) > maxRadius * maxRadius) continue;
                    const oDir = this._trueDirection(other);
                    if (!oDir.valid) continue;
                    const dot = ahead.ux * oDir.x + ahead.uy * oDir.y;
                    if (dot >= -0.35) continue;
                    // Oncoming unit must actually be approaching us (not already past us)
                    if ((body.x - other.x) * oDir.x + (body.y - other.y) * oDir.y <= 0) continue;
                    // Never yield proactively to a unit that is also still outside in open ground
                    const otherProfile = this._corridorProfile(other.movement.movementClass, other.x, other.y, oDir.x, oDir.y, PASS_CORRIDOR_MAX_TILES + 1);
                    if (otherProfile.clearTiles > PASS_CORRIDOR_MAX_TILES) continue;
                    // Can both streams pass abreast comfortably?
                    if (aheadProfile.clearTiles * ts >= 2 * body.r + 2 * other.r + PASS_CLEAR_MARGIN_PX) continue;
                    oncomingCount++;
                    maxOncomingR = Math.max(maxOncomingR, other.r);
                    const distToMouth = Math.hypot(other.x - body.x, other.y - body.y);
                    if (distToMouth > furthestDist) {
                        furthestDist = distToMouth;
                        oncomingSpeed = Math.max(40, other.speed);
                    }
                }
                if (oncomingCount > 0) {
                    const myPlan = this.pathfinding?.plans?.get(body.id);
                    let myGroupSize = myPlan?.group?.size ?? 1;
                    if (myGroupSize < 2 && oncomingCount < 2) {
                        const nearSq = (4.5 * ts) * (4.5 * ts);
                        for (let j = 0; j < bodies.length; j++) {
                            const mate = bodies[j];
                            if (mate === body || !mate.moving || !mate.free || mate.air) continue;
                            if (mate.teamKey !== body.teamKey) continue;
                            if (sq(mate.x, mate.y, body.x, body.y) > nearSq) continue;
                            const mDir = this._trueDirection(mate);
                            if (mDir.valid && ahead.ux * mDir.x + ahead.uy * mDir.y >= 0.45) {
                                myGroupSize++;
                                break;
                            }
                        }
                    }
                    // Exclude 1v1 single-vehicle nose-to-nose encounters (U45).
                    if (oncomingCount >= 2 || myGroupSize >= 2) {
                        passBusy = true;
                        waitSeconds = Math.max(2, furthestDist / oncomingSpeed);
                    }
                }
            }

            if (!passBusy) continue;

            const avoidRadius = Math.max(2.5, aheadProfile.clearTiles * 0.65) * ts;
            const onBypassCooldown = (this.bypassCooldowns.get(body.id) || 0) > now;
            if (onBypassCooldown) continue;
            // Compare faster bypass detour vs waiting outside the mouth.
            if (this._tryFasterBypass(body, passMidX, passMidY, avoidRadius, waitSeconds, now)) {
                this.stats.proactiveDetours++;
                continue;
            }

            const staging = this._findFlankSpotNearUnit(body, ahead.ux, ahead.uy, aheadProfile.clearTiles, bodies);
            if (staging) {
                this.stats.proactiveWaits++;
                this._assignManeuver(body.entity, body.movement, body.transform, {
                    kind: blockingLock ? "pass_backout" : "proactive_wait",
                    phase: Math.hypot(body.x - staging.x, body.y - staging.y) <= 18 ? "waiting" : "moving",
                    passId: blockingLock?.id ?? null,
                    assignedX: staging.x,
                    assignedY: staging.y,
                    priorityBias: -200,
                    arriveRadius: Math.max(16, body.r * 0.8),
                    probeX: ahead.x,
                    probeY: ahead.y,
                    probeUx: ahead.ux,
                    probeUy: ahead.uy,
                    clearTiles: aheadProfile.clearTiles
                });
            }
        }
    }

    _isAheadPassBusyByOncoming(entity, m) {
        if (!Number.isFinite(m.probeX) || !Number.isFinite(m.probeUx)) return false;
        const bodies = this.crowd?.list || [];
        const ts = this.tileSize;
        const myBody = this.crowd?.bodies?.get(entity.id);
        const myR = myBody?.r ?? 22;
        const myX = myBody?.x ?? entity.getComponent(TransformComponent)?.x ?? 0;
        const myY = myBody?.y ?? entity.getComponent(TransformComponent)?.y ?? 0;
        const tk = teamKeyOfEntity(entity);
        for (let i = 0; i < bodies.length; i++) {
            const other = bodies[i];
            if (!other.moving || !other.free || other.air || other.teamKey !== tk) continue;
            if (other.id === entity.id || this.maneuvers.has(other.id)) continue;
            if (sq(other.x, other.y, m.probeX, m.probeY) > (3.5 * ts) * (3.5 * ts)) continue;
            const oDir = this._trueDirection(other);
            if (!oDir.valid) continue;
            if (m.probeUx * oDir.x + m.probeUy * oDir.y >= -0.35) continue;
            if ((myX - other.x) * oDir.x + (myY - other.y) * oDir.y <= 0) continue;
            const otherProfile = this._corridorProfile(other.movement.movementClass, other.x, other.y, oDir.x, oDir.y, PASS_CORRIDOR_MAX_TILES + 1);
            if (otherProfile.clearTiles > PASS_CORRIDOR_MAX_TILES) continue;
            if ((m.clearTiles || 2) * ts < 2 * myR + 2 * other.r + PASS_CLEAR_MARGIN_PX) {
                return true;
            }
        }
        return false;
    }

    _tryFasterBypass(body, passX, passY, avoidRadius, waitSeconds, now) {
        const nav = this.nav;
        if (!nav || !Number.isFinite(body.goalX) || !Number.isFinite(body.goalY)) return false;
        const ts = this.tileSize;
        const size = Math.max(1, Math.ceil(body.movement.navWidth || 1));
        const layer = nav.layer(body.movement.movementClass || "tracked", size);
        const directDistPx = Math.max(body.left || 0, Math.hypot(body.goalX - body.x, body.goalY - body.y));
        // Probe perpendicular offsets around the bottleneck to detect a parallel bypass quickly without full A*.
        const dirX = body.goalX - body.x;
        const dirY = body.goalY - body.y;
        const len = Math.hypot(dirX, dirY) || 1;
        const ux = dirX / len;
        const uy = dirY / len;
        const rx = -uy;
        const ry = ux;
        const maxExtraPx = waitSeconds * Math.max(40, body.speed) * 0.9;
        const startAnchor = layer.nearestFit(Math.round(body.x / ts - size / 2), Math.round(body.y / ts - size / 2));
        const goalAnchor = layer.nearestFit(Math.round(body.goalX / ts - size / 2), Math.round(body.goalY / ts - size / 2));
        if (startAnchor < 0 || goalAnchor < 0 || layer.componentOf(startAnchor) !== layer.componentOf(goalAnchor)) return false;

        const minSegDistSq = (avoidRadius * 0.7) * (avoidRadius * 0.7);
        let foundBypass = false;
        for (const sign of [1, -1]) {
            for (let off = 2; off <= 8; off++) {
                const bx = passX + rx * sign * off * ts;
                const by = passY + ry * sign * off * ts;
                if (sq(bx, by, passX, passY) < minSegDistSq) continue;
                const tx = Math.round(bx / ts - size / 2);
                const ty = Math.round(by / ts - size / 2);
                if (!layer.fits(tx, ty)) continue;
                const tile = ty * layer.mapWidth + tx;
                if (layer.componentOf(tile) !== layer.componentOf(startAnchor)) continue;
                const wx = (tx + size / 2) * ts;
                const wy = (ty + size / 2) * ts;
                // Ensure both straight bypass legs stay well clear of the jammed pass center.
                if (pointToSegmentSq(passX, passY, body.x, body.y, wx, wy) < minSegDistSq) continue;
                if (pointToSegmentSq(passX, passY, wx, wy, body.goalX, body.goalY) < minSegDistSq) continue;
                const estDist = Math.hypot(wx - body.x, wy - body.y) + Math.hypot(body.goalX - wx, body.goalY - wy);
                if (estDist - directDistPx < maxExtraPx
                    && layer.lineCost(Math.round(body.x / ts - size / 2), Math.round(body.y / ts - size / 2), tx, ty) > 0
                    && layer.lineCost(tx, ty, Math.round(body.goalX / ts - size / 2), Math.round(body.goalY / ts - size / 2)) > 0) {
                    foundBypass = true;
                    break;
                }
            }
            if (foundBypass) break;
        }
        if (!foundBypass) return false;

        this.bypassCooldowns.set(body.id, now + 8000);
        body.movement.avoid = (body.movement.avoid || []).filter(({ until }) => now < until);
        body.movement.avoid.push({
            x: passX,
            y: passY,
            r: avoidRadius,
            until: now + Math.ceil(waitSeconds * 1000) + 4000
        });
        this.pathfinding.reroute(body.entity, null);
        return true;
    }

    _findFlankSpotNearUnit(body, ux, uy, corridorTiles, allBodies) {
        const nav = this.nav;
        if (!nav) return null;
        const ts = this.tileSize;
        const size = Math.max(1, Math.ceil(body.movement.navWidth || 1));
        const layer = nav.layer(body.movement.movementClass || "tracked", size);
        const rx = -uy;
        const ry = ux;
        const assigned = [];
        const bodiesSnapshot = allBodies.map((b) => ({
            id: b.id, x: b.x, y: b.y, r: b.r, air: b.air, moving: b.moving, wasParked: !b.moving
        }));
        const minLat = Math.max(1.5, corridorTiles * 0.5 + 0.8) * ts;
        for (const back of [0.5, 1.5, 2.5, 3.5]) {
            for (const side of [1, -1]) {
                for (let lat = minLat; lat <= minLat + 3 * ts; lat += ts) {
                    const px = body.x - ux * back * ts + rx * side * lat;
                    const py = body.y - uy * back * ts + ry * side * lat;
                    const tx = Math.round(px / ts - size / 2);
                    const ty = Math.round(py / ts - size / 2);
                    if (!layer.fits(tx, ty)) continue;
                    const sx = (tx + size / 2) * ts;
                    const sy = (ty + size / 2) * ts;
                    if (isPointTakenByAssigned(sx, sy, body.r, assigned, bodiesSnapshot, body.id)) continue;
                    assigned.push({ x: sx, y: sy, r: body.r });
                    return { x: sx, y: sy };
                }
            }
        }
        return null;
    }

    // ------------------------------------------------------------ whole-knot clustering & resolution
    _trueDirection(body) {
        const m = this.maneuvers.get(body.id);
        let gx = null;
        let gy = null;
        if (m && !m.wasIdle) {
            gx = m.resumeX;
            gy = m.resumeY;
        } else {
            const path = body.movement?.path;
            const idx = body.movement?.pathIndex ?? 0;
            const ts = this.tileSize;
            if (Array.isArray(path) && idx < path.length) {
                for (let i = idx; i < path.length; i++) {
                    if (sq(path[i].x, path[i].y, body.x, body.y) >= (2.2 * ts) ** 2 || i === path.length - 1) {
                        gx = path[i].x;
                        gy = path[i].y;
                        break;
                    }
                }
            }
            if (gx === null) {
                gx = body.goalX ?? body.movement?.targetX;
                gy = body.goalY ?? body.movement?.targetY;
            }
        }
        if (!Number.isFinite(gx) || !Number.isFinite(gy)) return { x: 0, y: 0, valid: false };
        const dx = gx - body.x;
        const dy = gy - body.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-3) return { x: 0, y: 0, valid: false };
        return { x: dx / len, y: dy / len, valid: true };
    }

    _detectAndResolveKnots(bodies, now) {
        // Group ground free bodies by teamKey for connected-component clustering.
        const eligible = [];
        for (let i = 0; i < bodies.length; i++) {
            const b = bodies[i];
            if (!b.free || b.air || !b.teamKey) continue;
            // Skip units already actively executing a pass maneuver.
            const man = this.maneuvers.get(b.id);
            if (man && (man.kind === "pass_backout" || man.kind === "proactive_wait" || man.kind === "base_peel")) continue;
            eligible.push(b);
        }
        if (eligible.length < 2) return;

        // Spatial buckets for O(N) adjacency checks.
        const BUCKET = 128;
        const grid = new Map();
        for (let i = 0; i < eligible.length; i++) {
            const b = eligible[i];
            const key = packTile(Math.floor(b.x / BUCKET) + 4096, Math.floor(b.y / BUCKET) + 4096);
            let list = grid.get(key);
            if (!list) {
                list = [];
                grid.set(key, list);
            }
            list.push(i);
        }

        const visited = new Uint8Array(eligible.length);
        for (let start = 0; start < eligible.length; start++) {
            if (visited[start]) continue;
            const comp = [];
            const stack = [start];
            visited[start] = 1;
            const teamKey = eligible[start].teamKey;
            let hasStalled = false;
            let stalledMoving = 0;
            let movingCount = 0;
            let idleCount = 0;

            while (stack.length > 0) {
                const idx = stack.pop();
                const b = eligible[idx];
                comp.push(b);
                if (b.moving) {
                    movingCount++;
                    if ((b.stalledTime || 0) >= KNOT_STALL_SECONDS) {
                        hasStalled = true;
                        stalledMoving++;
                    }
                } else {
                    idleCount++;
                }

                const bx = Math.floor(b.x / BUCKET) + 4096;
                const by = Math.floor(b.y / BUCKET) + 4096;
                for (let oy = -1; oy <= 1; oy++) {
                    for (let ox = -1; ox <= 1; ox++) {
                        const bucket = grid.get(packTile(bx + ox, by + oy));
                        if (!bucket) continue;
                        for (let k = 0; k < bucket.length; k++) {
                            const j = bucket[k];
                            if (visited[j]) continue;
                            const other = eligible[j];
                            if (other.teamKey !== teamKey) continue;
                            const touchDist = b.r + other.r + CHAIN_TOUCH_SLACK_PX;
                            if (sq(b.x, b.y, other.x, other.y) <= touchDist * touchDist) {
                                visited[j] = 1;
                                stack.push(j);
                            }
                        }
                    }
                }
            }

            if (!hasStalled || movingCount < 1 || comp.length < 3) continue;
            if (movingCount < 2 && idleCount < 1) continue;
            if (stalledMoving < 2 && !(idleCount >= 1 && movingCount >= 1)) continue;
            if (this._resolveKnot(comp, teamKey, bodies, now)) {
                this.stats.knotsDetected++;
            }
        }
    }

    _isNearOwnDestination(body) {
        const ts = this.tileSize;
        const plan = this.pathfinding?.plans?.get(body.id);
        if (Number.isFinite(body.goalX) && Number.isFinite(body.goalY)) {
            if (sq(body.x, body.y, body.goalX, body.goalY) <= (5.5 * ts) * (5.5 * ts)) return true;
        }
        if (plan?.group && Number.isFinite(plan.group.x) && Number.isFinite(plan.group.y)) {
            const r = (plan.group.arrivalRadius || 0) + 5.5 * ts;
            if (sq(body.x, body.y, plan.group.x, plan.group.y) <= r * r) return true;
        }
        return false;
    }

    _resolveKnot(members, teamKey, allBodies, now) {
        const ts = this.tileSize;
        const moving = [];
        const idleUnits = [];
        let idleCount = 0;
        let stalledMoving = 0;
        let transitStalledMoving = 0;
        const groupIds = new Set();
        for (let i = 0; i < members.length; i++) {
            if (members[i].moving) {
                moving.push(members[i]);
                if ((members[i].stalledTime || 0) >= KNOT_STALL_SECONDS) {
                    stalledMoving++;
                    if (!this._isNearOwnDestination(members[i])) transitStalledMoving++;
                }
                const p = this.pathfinding?.plans?.get(members[i].id);
                groupIds.add(p?.group ? `g:${p.group.id}` : `u:${members[i].id}`);
            } else {
                idleCount++;
                idleUnits.push(members[i]);
            }
        }

        // Cluster moving members into directional streams (dot >= 0.45) and distinct goal clusters.
        const streams = [];
        const goalClusters = [];
        for (let i = 0; i < moving.length; i++) {
            const b = moving[i];
            const dir = this._trueDirection(b);
            if (!dir.valid) continue;
            let placed = null;
            for (let s = 0; s < streams.length; s++) {
                const st = streams[s];
                if (dir.x * st.dirX + dir.y * st.dirY >= 0.45) {
                    placed = st;
                    break;
                }
            }
            if (!placed) {
                placed = { dirX: dir.x, dirY: dir.y, sumX: dir.x, sumY: dir.y, members: [], minRank: b.rank, minId: b.id };
                streams.push(placed);
            } else {
                placed.sumX += dir.x;
                placed.sumY += dir.y;
                const len = Math.hypot(placed.sumX, placed.sumY) || 1;
                placed.dirX = placed.sumX / len;
                placed.dirY = placed.sumY / len;
                if (b.rank < placed.minRank) placed.minRank = b.rank;
                if (b.id < placed.minId) placed.minId = b.id;
            }
            placed.members.push(b);

            const plan = this.pathfinding?.plans?.get(b.id);
            const gx = plan?.group ? plan.group.x : (b.goalX ?? b.movement?.targetX);
            const gy = plan?.group ? plan.group.y : (b.goalY ?? b.movement?.targetY);
            if (Number.isFinite(gx) && Number.isFinite(gy)) {
                const sameCluster = goalClusters.some((g) => sq(g.x, g.y, gx, gy) <= (4 * ts) * (4 * ts));
                if (!sameCluster) goalClusters.push({ x: gx, y: gy });
            }
        }

        // Single-direction convoys or a single march group with no idle blockers are not knots.
        if (streams.length < 2 && idleCount === 0) return false;
        if (groupIds.size === 1 && moving.length > 0 && this.pathfinding?.plans?.get(moving[0].id)?.group && idleCount === 0) {
            return false;
        }

        // Exclude units parking beside already-arrived groupmates near their own destination.
        if (streams.length < 2) {
            if (transitStalledMoving < 1 || idleCount === 0) return false;
            const hasBlockingIdleFarFromGoal = idleUnits.some((idle) => moving.some((m) => (
                (m.stalledTime || 0) >= KNOT_STALL_SECONDS
                && !this._isNearOwnDestination(m)
                && Number.isFinite(m.goalX)
                && Number.isFinite(m.goalY)
                && sq(idle.x, idle.y, m.goalX, m.goalY) > (5.5 * ts) * (5.5 * ts)
            )));
            if (!hasBlockingIdleFarFromGoal) return false;
        }

        // Compute centroid and narrowest clearance (including diagonals for + / T crossings).
        let cx = 0;
        let cy = 0;
        for (let i = 0; i < members.length; i++) {
            cx += members[i].x;
            cy += members[i].y;
        }
        cx /= members.length;
        cy /= members.length;

        let minClear = Infinity;
        if (this.nav) {
            for (let i = 0; i < Math.min(6, moving.length); i++) {
                const b = moving[i];
                const d = this._trueDirection(b);
                if (!d.valid) continue;
                const clear = this._minClearanceAllAxes(b.movement.movementClass, b.x, b.y, PASS_CORRIDOR_MAX_TILES + 1);
                if (clear < minClear) minClear = clear;
            }
        }

        // Moving unit(s) stalled in a narrow pass against idle/hold friend(s): push idle aside & let movers pass.
        if (streams.length === 1 && idleCount >= 1 && minClear <= PASS_CORRIDOR_MAX_TILES) {
            const idleStream = { dirX: -streams[0].dirX, dirY: -streams[0].dirY, members: idleUnits, minRank: Infinity, minId: Infinity };
            this._resolvePassKnot(members, [streams[0], idleStream], teamKey, cx, cy, minClear, allBodies, now);
            return true;
        }

        const isPassOrCrossing = streams.length >= 2 && minClear <= PASS_CORRIDOR_MAX_TILES;
        if (isPassOrCrossing) {
            this._resolvePassKnot(members, streams, teamKey, cx, cy, minClear, allBodies, now);
            return true;
        }

        // Only peel as a base knot when genuinely conflicting transit streams jam or idle friends block transit movers far from goal.
        const isTrueBaseKnot = (streams.length >= 2 && stalledMoving >= 2 && transitStalledMoving >= 1)
            || (transitStalledMoving >= 2 && idleCount >= 1);
        if (!isTrueBaseKnot) return false;

        this._resolveBaseKnot(members, teamKey, cx, cy, allBodies, now);
        return true;
    }

    _measureStreamWayOut(stream, corridorWidth) {
        const nav = this.nav;
        if (!nav || stream.members.length === 0) return 0;
        const ts = this.tileSize;
        // Deepest unit along the stream direction is the one with largest projection onto stream.dir.
        let deep = stream.members[0];
        let maxProj = -Infinity;
        for (const b of stream.members) {
            const p = b.x * stream.dirX + b.y * stream.dirY;
            if (p > maxProj) {
                maxProj = p;
                deep = b;
            }
        }
        const single = nav.layer(deep.movement.movementClass || "tracked", 1);
        const startX = Math.max(0, Math.min(single.mapWidth - 1, Math.floor(deep.x / ts)));
        const startY = Math.max(0, Math.min(single.mapHeight - 1, Math.floor(deep.y / ts)));
        const backX = -stream.dirX;
        const backY = -stream.dirY;
        const openThreshold = Math.max(5, corridorWidth + 2);
        for (let step = 1; step <= 24; step++) {
            const tx = Math.round(startX + backX * step);
            const ty = Math.round(startY + backY * step);
            if (tx < 0 || ty < 0 || tx >= single.mapWidth || ty >= single.mapHeight || !single.fits(tx, ty)) {
                return (step + 6) * ts;
            }
            const clear = this._minClearanceAllAxes(deep.movement.movementClass, (tx + 0.5) * ts, (ty + 0.5) * ts, openThreshold);
            if (clear >= openThreshold) return step * ts;
        }
        return 24 * ts;
    }

    _measureForwardExitPx(stream, cx, cy, openThreshold, defaultExitPx) {
        const nav = this.nav;
        if (!nav || stream.members.length === 0) return defaultExitPx;
        const ts = this.tileSize;
        const cls = stream.members[0].movement?.movementClass || "tracked";
        const single = nav.layer(cls, 1);
        for (let step = 2; step <= 13; step++) {
            const wx = cx + stream.dirX * step * ts;
            const wy = cy + stream.dirY * step * ts;
            const tx = Math.floor(wx / ts);
            const ty = Math.floor(wy / ts);
            if (tx < 0 || ty < 0 || tx >= single.mapWidth || ty >= single.mapHeight || !single.fits(tx, ty)) {
                return Math.max(4.5 * ts, Math.min(11.5 * ts, (step + 1) * ts));
            }
            if (this._minClearanceAllAxes(cls, wx, wy, openThreshold) >= openThreshold) {
                return Math.max(4.5 * ts, Math.min(11.5 * ts, (step + 1) * ts));
            }
        }
        return Math.max(4.5 * ts, Math.min(11.5 * ts, defaultExitPx));
    }

    _resolvePassKnot(allMembers, streams, teamKey, cx, cy, corridorWidth, allBodies, now) {
        const ts = this.tileSize;
        const openThreshold = Math.max(5, corridorWidth + 2);
        const memberSet = new Set(allMembers.map((b) => b.id));
        const bodiesSnapshot = allBodies.map((b) => ({
            id: b.id, x: b.x, y: b.y, r: b.r, air: b.air,
            moving: b.moving, wasParked: !b.moving
        }));

        // Reuse an active PassLock at the same crossing so 3-way+ intersections serialize cleanly.
        let existingLock = null;
        for (const lock of this.passLocks.values()) {
            if (lock.teamKey === teamKey && sq(lock.centerX, lock.centerY, cx, cy) <= (4.5 * ts) * (4.5 * ts)) {
                existingLock = lock;
                break;
            }
        }

        if (existingLock) {
            const assignedSpots = [];
            const winnerRays = [{ x: existingLock.centerX, y: existingLock.centerY, ux: existingLock.winnerDirX, uy: existingLock.winnerDirY }];
            let added = false;
            const existingWinnerSet = new Set(existingLock.winnerIds);
            const queuedIdSet = new Set();
            for (const q of existingLock.queuedStreams || []) {
                for (const id of q.ids) queuedIdSet.add(id);
            }
            for (let s = 0; s < streams.length; s++) {
                const st = streams[s];
                const align = st.dirX * existingLock.winnerDirX + st.dirY * existingLock.winnerDirY;
                if (align >= 0.45) {
                    for (const b of st.members) {
                        if (!existingWinnerSet.has(b.id)) {
                            existingLock.winnerIds.push(b.id);
                            existingWinnerSet.add(b.id);
                            this.winnerIds.add(b.id);
                            b.yieldTime = 0;
                            b.slow = 0;
                            b.stalledTime = 0;
                            added = true;
                        }
                    }
                    continue;
                }
                const fresh = st.members.filter((b) => !this.maneuvers.has(b.id) && !queuedIdSet.has(b.id));
                if (fresh.length === 0) continue;
                existingLock.queuedStreams = existingLock.queuedStreams || [];
                const exitDistPx = this._measureForwardExitPx(st, existingLock.centerX, existingLock.centerY, openThreshold, existingLock.exitDistPx);
                existingLock.queuedStreams.push({
                    dirX: st.dirX,
                    dirY: st.dirY,
                    ids: fresh.map((b) => b.id),
                    exitDistPx
                });
                const ordered = [...fresh].sort((a, b) => {
                    const pa = (a.x - existingLock.centerX) * st.dirX + (a.y - existingLock.centerY) * st.dirY;
                    const pb = (b.x - existingLock.centerX) * st.dirX + (b.y - existingLock.centerY) * st.dirY;
                    return pa - pb || a.id - b.id;
                });
                for (let i = 0; i < ordered.length; i++) {
                    const b = ordered[i];
                    const spot = this._findBackoutStagingSpot(
                        b, existingLock.centerX, existingLock.centerY, st.dirX, st.dirY,
                        corridorWidth, winnerRays, assignedSpots, bodiesSnapshot, memberSet
                    );
                    if (!spot) continue;
                    assignedSpots.push({ x: spot.x, y: spot.y, r: b.r });
                    this._assignManeuver(b.entity, b.movement, b.transform, {
                        kind: "pass_backout",
                        phase: "moving",
                        passId: existingLock.id,
                        assignedX: spot.x,
                        assignedY: spot.y,
                        priorityBias: -1000 + (existingLock.queuedStreams.length * 100) + i,
                        arriveRadius: Math.max(16, b.r * 0.85)
                    });
                    b.stalledTime = 0;
                    b.yieldTime = 0;
                    b.slow = 0;
                    b.tries = 0;
                    added = true;
                }
            }
            if (added) return;
            // All members are already tracked by existingLock; avoid spawning a duplicate lock.
            return;
        }

        // Score each stream: more units inside wins; ties / ±1 favor longer way out, then earlier rank/id.
        const scored = streams.map((st, index) => ({
            stream: st,
            index,
            insideCount: st.members.length,
            wayOutPx: this._measureStreamWayOut(st, corridorWidth)
        }));
        scored.sort((a, b) => {
            if (Math.abs(a.insideCount - b.insideCount) >= 2) return b.insideCount - a.insideCount;
            const scoreA = a.insideCount * 1.5 * ts + a.wayOutPx;
            const scoreB = b.insideCount * 1.5 * ts + b.wayOutPx;
            if (Math.abs(scoreA - scoreB) > 4) return scoreB - scoreA;
            return (a.stream.minRank - b.stream.minRank) || (a.stream.minId - b.stream.minId);
        });

        const winner = scored[0].stream;
        const losers = scored.slice(1).map((s) => s.stream);

        // Compute pass exit distance beyond the knot center along each stream's direction.
        let maxHalfSpan = 4 * ts;
        for (const b of allMembers) {
            const p = Math.abs((b.x - cx) * winner.dirX + (b.y - cy) * winner.dirY);
            if (p > maxHalfSpan) maxHalfSpan = p;
        }
        const defaultExitPx = Math.max(4.5 * ts, maxHalfSpan + 2.5 * ts);
        const exitDistPx = this._measureForwardExitPx(winner, cx, cy, openThreshold, defaultExitPx);
        const lockId = this.nextLockId++;
        const lock = {
            id: lockId,
            teamKey,
            centerX: cx,
            centerY: cy,
            radiusPx: maxHalfSpan + 1.5 * ts,
            winnerDirX: winner.dirX,
            winnerDirY: winner.dirY,
            winnerIds: winner.members.map((b) => b.id),
            exitDistPx,
            queuedStreams: losers.map((st) => ({
                dirX: st.dirX,
                dirY: st.dirY,
                ids: st.members.map((b) => b.id),
                exitDistPx: this._measureForwardExitPx(st, cx, cy, openThreshold, defaultExitPx)
            })),
            elapsed: 0
        };
        this.passLocks.set(lockId, lock);
        this.stats.passLocksCreated++;

        // Clear stale yields on winner stream so winners advance immediately.
        for (const b of winner.members) {
            this.winnerIds.add(b.id);
            b.yieldTime = 0;
            b.slow = 0;
            b.tries = 0;
            b.stalledTime = 0;
            b.sideTime = 0;
            b.anchorX = b.x;
            b.anchorY = b.y;
            if (b.movement?.path?.some((pt) => pt.around)) {
                this.pathfinding.reroute(b.entity, null);
            }
        }

        const assignedSpots = [];
        const winnerRays = [{ x: cx, y: cy, ux: winner.dirX, uy: winner.dirY }];

        // Include touching idle/hold units with the nearest yielding stream.
        const idleTouchers = allMembers.filter((b) => !b.moving);
        if (idleTouchers.length > 0 && losers.length > 0) {
            for (const idle of idleTouchers) losers[0].members.push(idle);
        }

        for (let s = 0; s < losers.length; s++) {
            const loser = losers[s];
            // Sort outermost (furthest back along -loser.dir) first so rear units vacate immediately!
            const ordered = [...loser.members].sort((a, b) => {
                const pa = (a.x - cx) * loser.dirX + (a.y - cy) * loser.dirY;
                const pb = (b.x - cx) * loser.dirX + (b.y - cy) * loser.dirY;
                return pa - pb || a.id - b.id;
            });

            for (let i = 0; i < ordered.length; i++) {
                const b = ordered[i];
                const spot = this._findBackoutStagingSpot(
                    b, cx, cy, loser.dirX, loser.dirY, corridorWidth, winnerRays,
                    assignedSpots, bodiesSnapshot, memberSet
                );
                if (!spot) continue;
                assignedSpots.push({ x: spot.x, y: spot.y, r: b.r });
                this._assignManeuver(b.entity, b.movement, b.transform, {
                    kind: "pass_backout",
                    phase: "moving",
                    passId: lockId,
                    assignedX: spot.x,
                    assignedY: spot.y,
                    priorityBias: -1000 + s * 100 + i,
                    arriveRadius: Math.max(16, b.r * 0.85)
                });
                b.stalledTime = 0;
                b.yieldTime = 0;
                b.slow = 0;
                b.tries = 0;
            }
        }

        // Also register knot zone briefly so factories avoid feeding straight into the locked pass.
        this.knotZones.push({
            id: this.nextKnotId++,
            x: cx,
            y: cy,
            r: Math.max(2 * ts, maxHalfSpan),
            teamKey,
            untilMs: now + KNOT_ZONE_TTL_MS
        });
    }

    _findBackoutStagingSpot(body, cx, cy, streamDirX, streamDirY, corridorWidth, winnerRays, assignedSpots, bodiesSnapshot, memberSet) {
        const nav = this.nav;
        const ts = this.tileSize;
        const size = Math.max(1, Math.ceil(body.movement.navWidth || 1));
        const layer = nav ? nav.layer(body.movement.movementClass || "tracked", size) : null;
        const backX = -streamDirX;
        const backY = -streamDirY;
        // Stream's right vector (keep right while staging).
        const rightX = -streamDirY;
        const rightY = streamDirX;
        const openThreshold = Math.max(5, corridorWidth + 2);
        const clearRayDist = Math.max(corridorWidth * 0.5, 1.5) * ts + body.r + 18;

        const isClearOfRays = (x, y) => winnerRays.every((ray) => {
            const dx = x - ray.x;
            const dy = y - ray.y;
            const lat = Math.abs(-ray.uy * dx + ray.ux * dy);
            return lat >= clearRayDist;
        });

        const isSpotValid = (sx, sy, checkRay) => {
            if (checkRay && !isClearOfRays(sx, sy)) return false;
            for (let i = 0; i < assignedSpots.length; i++) {
                const s = assignedSpots[i];
                const room = body.r + s.r + 4;
                if (sq(sx, sy, s.x, s.y) < room * room) return false;
            }
            for (let i = 0; i < bodiesSnapshot.length; i++) {
                const o = bodiesSnapshot[i];
                if (o.air || o.id === body.id || memberSet.has(o.id)) continue;
                const room = body.r + o.r + 4;
                if (sq(sx, sy, o.x, o.y) < room * room) return false;
            }
            return true;
        };

        if (!layer) {
            const sx = cx + backX * 4 * ts + rightX * 3 * ts;
            const sy = cy + backY * 4 * ts + rightY * 3 * ts;
            return { x: sx, y: sy };
        }

        // BFS backwards from unit's current anchor to find the nearest wide basin outside the lane mouth.
        const startX = Math.max(0, Math.min(layer.mapWidth - 1, Math.round(body.x / ts - size / 2)));
        const startY = Math.max(0, Math.min(layer.mapHeight - 1, Math.round(body.y / ts - size / 2)));
        const startFit = layer.nearestFit(startX, startY);
        if (startFit < 0) return null;
        const sx0 = startFit % layer.mapWidth;
        const sy0 = (startFit - sx0) / layer.mapWidth;

        const visited = new Set([startFit]);
        const queue = [[sx0, sy0, 0]];
        let best = null;
        let bestScore = Infinity;

        for (let head = 0; head < queue.length && visited.size < STAGING_SEARCH_LIMIT; head++) {
            const [tx, ty, dist] = queue[head];
            const wx = (tx + size / 2) * ts;
            const wy = (ty + size / 2) * ts;
            const alongBack = (wx - cx) * backX + (wy - cy) * backY;
            const clear = this._minClearanceAllAxes(body.movement.movementClass, wx, wy, openThreshold);

            if (dist >= 1 && clear >= openThreshold && alongBack >= ts && isSpotValid(wx, wy, true)) {
                const latRight = (wx - cx) * rightX + (wy - cy) * rightY;
                const rightPenalty = latRight >= 0 ? 0 : 0.6 * ts;
                const score = dist * ts + rightPenalty;
                if (score < bestScore) {
                    bestScore = score;
                    best = { x: wx, y: wy };
                    if (dist <= 6 && latRight >= 0) return best;
                }
            }

            // Expand preferring backward + lateral directions to reach the basin rapidly.
            for (let d = 0; d < 4; d++) {
                const nx = tx + DIR_X[d];
                const ny = ty + DIR_Y[d];
                const key = ny * layer.mapWidth + nx;
                if (visited.has(key) || !layer.canStep(tx, ty, d)) continue;
                const nBack = ((nx + size / 2) * ts - cx) * backX + ((ny + size / 2) * ts - cy) * backY;
                if (nBack < (body.x - cx) * backX + (body.y - cy) * backY - 1.5 * ts) continue;
                visited.add(key);
                queue.push([nx, ny, dist + 1]);
            }
        }
        if (best) return best;

        // Fallback: allow either flank slightly closer if tight map geometry leaves no wide basin.
        for (const [tx, ty] of [...visited].map((k) => [k % layer.mapWidth, Math.floor(k / layer.mapWidth)])) {
            const wx = (tx + size / 2) * ts;
            const wy = (ty + size / 2) * ts;
            const alongBack = (wx - cx) * backX + (wy - cy) * backY;
            if (alongBack >= 2 * ts && isSpotValid(wx, wy, false)) {
                return { x: wx, y: wy };
            }
        }
        return null;
    }

    _resolveBaseKnot(members, teamKey, cx, cy, allBodies, now) {
        const ts = this.tileSize;
        let maxDist = 0;
        for (let i = 0; i < members.length; i++) {
            const d = Math.hypot(members[i].x - cx, members[i].y - cy);
            if (d > maxDist) maxDist = d;
        }
        const knotRadius = Math.max(2 * ts, maxDist + ts);
        this.knotZones.push({
            id: this.nextKnotId++,
            x: cx,
            y: cy,
            r: knotRadius,
            teamKey,
            untilMs: now + KNOT_ZONE_TTL_MS
        });
        this.stats.basePeelsCreated++;

        // Edge units leave first, away from the knot's middle.
        const sorted = [...members].sort((a, b) => (
            sq(b.x, b.y, cx, cy) - sq(a.x, a.y, cx, cy) || a.id - b.id
        ));
        const peelCount = Math.max(1, Math.ceil(sorted.length * 0.55));
        const assignedSpots = [];
        const bodiesSnapshot = allBodies.map((b) => ({
            id: b.id, x: b.x, y: b.y, r: b.r, air: b.air,
            moving: b.moving, wasParked: !b.moving
        }));

        let peeled = 0;
        for (let i = 0; i < sorted.length && peeled < peelCount; i++) {
            const b = sorted[i];
            const spot = this._findOutwardPeelSpot(b, cx, cy, knotRadius, assignedSpots, bodiesSnapshot);
            if (!spot) continue;
            assignedSpots.push({ x: spot.x, y: spot.y, r: b.r });
            this._assignManeuver(b.entity, b.movement, b.transform, {
                kind: "base_peel",
                phase: "moving",
                passId: null,
                assignedX: spot.x,
                assignedY: spot.y,
                priorityBias: -500 + peeled,
                arriveRadius: Math.max(16, b.r * 0.85),
                avoidOnResume: { x: cx, y: cy, r: knotRadius }
            });
            b.stalledTime = 0;
            b.slow = 0;
            b.tries = 0;
            peeled++;
        }

        // Inner units keep their orders and get a brief reset so they flow out as space opens.
        for (let i = peelCount; i < sorted.length; i++) {
            sorted[i].stalledTime = Math.min(sorted[i].stalledTime || 0, KNOT_STALL_SECONDS * 0.5);
            sorted[i].slow = 0;
        }
    }

    _findOutwardPeelSpot(body, cx, cy, knotRadius, assignedSpots, bodiesSnapshot) {
        const ts = this.tileSize;
        const dx = body.x - cx;
        const dy = body.y - cy;
        const len = Math.hypot(dx, dy);
        const ux = len > 1 ? dx / len : Math.cos((body.id * 2.39996) % (Math.PI * 2));
        const uy = len > 1 ? dy / len : Math.sin((body.id * 2.39996) % (Math.PI * 2));
        const size = Math.max(1, Math.ceil(body.movement.navWidth || 1));
        const layer = this.nav ? this.nav.layer(body.movement.movementClass || "tracked", size) : null;
        const startFit = layer ? layer.nearestFit(Math.round(body.x / ts - size / 2), Math.round(body.y / ts - size / 2)) : -1;
        const comp = startFit >= 0 ? layer.componentOf(startFit) : -1;

        for (const distTiles of [3.0, 4.0, 5.0, 2.5, 6.0]) {
            for (const angleDeg of [0, 35, -35, 70, -70, 105, -105]) {
                const rad = (angleDeg * Math.PI) / 180;
                const c = Math.cos(rad);
                const s = Math.sin(rad);
                const ox = ux * c - uy * s;
                const oy = ux * s + uy * c;
                const targetX = body.x + ox * Math.max(distTiles * ts, knotRadius - len + ts);
                const targetY = body.y + oy * Math.max(distTiles * ts, knotRadius - len + ts);
                if (!layer) {
                    if (!isPointTakenByAssigned(targetX, targetY, body.r, assignedSpots, bodiesSnapshot, body.id)) {
                        return { x: targetX, y: targetY };
                    }
                    continue;
                }
                const tx = Math.round(targetX / ts - size / 2);
                const ty = Math.round(targetY / ts - size / 2);
                if (!layer.fits(tx, ty)) continue;
                if (comp >= 0 && layer.componentOf(ty * layer.mapWidth + tx) !== comp) continue;
                const sx = (tx + size / 2) * ts;
                const sy = (ty + size / 2) * ts;
                // Ensure outward movement away from centroid.
                if ((sx - body.x) * ux + (sy - body.y) * uy < 0.2 * ts) continue;
                if (isPointTakenByAssigned(sx, sy, body.r, assignedSpots, bodiesSnapshot, body.id)) continue;
                return { x: sx, y: sy };
            }
        }
        return null;
    }

    _assignManeuver(entity, movement, transform, spec) {
        const rawPlan = this.pathfinding?.plans?.get(entity.id);
        const prevPlan = rawPlan && rawPlan.path === movement.path ? rawPlan : null;
        const prevManeuver = this.maneuvers.get(entity.id) || null;
        const cmd = entity.getComponent(CommandComponent);
        const body = this.crowd?.bodies?.get(entity.id);
        const wasIdle = prevManeuver ? prevManeuver.wasIdle : !movement.isMoving;
        const wasHold = prevManeuver ? prevManeuver.wasHold : (wasIdle && cmd?.stance === "hold");
        let resumeX = prevManeuver
            ? prevManeuver.resumeX
            : (wasIdle ? transform.x : (prevPlan?.targetX ?? movement.targetX ?? transform.x));
        let resumeY = prevManeuver
            ? prevManeuver.resumeY
            : (wasIdle ? transform.y : (prevPlan?.targetY ?? movement.targetY ?? transform.y));
        if (!prevManeuver && wasHold && body && Number.isFinite(body.holdHomeX) && Number.isFinite(body.holdHomeY)) {
            resumeX = body.holdHomeX;
            resumeY = body.holdHomeY;
            body.holdHomeX = null;
            body.holdHomeY = null;
            body.holdClearTime = 0;
        }
        const maneuver = {
            kind: spec.kind,
            phase: spec.phase || "moving",
            passId: spec.passId ?? null,
            assignedX: spec.assignedX,
            assignedY: spec.assignedY,
            resumeX,
            resumeY,
            wasIdle,
            wasHold,
            savedRank: prevManeuver ? prevManeuver.savedRank : (prevPlan?.rank ?? movement.planRank ?? 0),
            savedArrivalHeading: prevManeuver ? prevManeuver.savedArrivalHeading : (movement.arrivalHeading ?? null),
            savedGroupArrivalDistance: prevManeuver ? prevManeuver.savedGroupArrivalDistance : (movement.groupArrivalDistance ?? 0),
            savedGroupId: prevManeuver ? prevManeuver.savedGroupId : (prevPlan?.group?.id ?? null),
            savedSlot: prevManeuver ? (prevManeuver.savedSlot ? { ...prevManeuver.savedSlot } : null) : (prevPlan?.slot ? { ...prevPlan.slot } : null),
            cmdSnapshot: prevManeuver ? cloneCmdSnapshot(prevManeuver.cmdSnapshot) : cloneCmdSnapshot(snapshotCommand(entity)),
            avoidOnResume: spec.avoidOnResume ?? null,
            priorityBias: spec.priorityBias ?? 0,
            arriveRadius: spec.arriveRadius ?? 18,
            probeX: spec.probeX ?? null,
            probeY: spec.probeY ?? null,
            probeUx: spec.probeUx ?? null,
            probeUy: spec.probeUy ?? null,
            clearTiles: spec.clearTiles ?? null,
            elapsed: 0,
            waitTimer: 0
        };
        this.maneuvers.set(entity.id, maneuver);
        if (maneuver.phase === "waiting" || maneuver.phase === "hold_wait") {
            this._enterWaitingPhase(entity, movement, transform, maneuver, maneuver.phase);
        } else {
            movement.setTarget(spec.assignedX, spec.assignedY);
        }
    }

    // ------------------------------------------------------------ save / load
    toJSON() {
        return {
            enabled: this.enabled,
            nextLockId: this.nextLockId,
            nextKnotId: this.nextKnotId,
            checkTimer: this.checkTimer,
            stats: { ...this.stats },
            maneuvers: [...this.maneuvers.entries()].map(([entityId, m]) => ({ entityId, ...m })),
            passLocks: [...this.passLocks.values()].map((l) => ({
                ...l,
                winnerIds: [...l.winnerIds],
                queuedStreams: (l.queuedStreams || []).map((q) => ({ ...q, ids: [...q.ids] }))
            })),
            knotZones: this.knotZones.map((z) => ({ ...z })),
            bypassCooldowns: [...this.bypassCooldowns.entries()].map(([entityId, untilMs]) => ({ entityId, untilMs }))
        };
    }

    restoreFromJSON(snapshot) {
        if (!snapshot || typeof snapshot !== "object") return;
        this.enabled = snapshot.enabled !== false;
        this.nextLockId = Number.isInteger(snapshot.nextLockId) ? snapshot.nextLockId : 1;
        this.nextKnotId = Number.isInteger(snapshot.nextKnotId) ? snapshot.nextKnotId : 1;
        this.checkTimer = Number.isFinite(snapshot.checkTimer) ? snapshot.checkTimer : 0;
        if (snapshot.stats && typeof snapshot.stats === "object") {
            this.stats = { ...this.stats, ...snapshot.stats };
        }
        this.maneuvers.clear();
        for (const entry of Array.isArray(snapshot.maneuvers) ? snapshot.maneuvers : []) {
            if (!Number.isInteger(entry?.entityId)) continue;
            const { entityId, ...m } = entry;
            this.maneuvers.set(entityId, {
                ...m,
                cmdSnapshot: cloneCmdSnapshot(m.cmdSnapshot),
                avoidOnResume: m.avoidOnResume ? { ...m.avoidOnResume } : null,
                savedSlot: m.savedSlot ? { ...m.savedSlot } : null
            });
        }
        this.passLocks.clear();
        this.winnerIds.clear();
        for (const lock of Array.isArray(snapshot.passLocks) ? snapshot.passLocks : []) {
            if (!Number.isInteger(lock?.id)) continue;
            const restored = {
                ...lock,
                winnerIds: Array.isArray(lock.winnerIds) ? [...lock.winnerIds] : [],
                queuedStreams: Array.isArray(lock.queuedStreams)
                    ? lock.queuedStreams.map((q) => ({ ...q, ids: Array.isArray(q.ids) ? [...q.ids] : [] }))
                    : []
            };
            this.passLocks.set(restored.id, restored);
            for (const id of restored.winnerIds) this.winnerIds.add(id);
        }
        this.knotZones = Array.isArray(snapshot.knotZones)
            ? snapshot.knotZones.map((z) => ({ ...z }))
            : [];
        this.bypassCooldowns.clear();
        for (const entry of Array.isArray(snapshot.bypassCooldowns) ? snapshot.bypassCooldowns : []) {
            if (Number.isInteger(entry?.entityId) && Number.isFinite(entry?.untilMs)) {
                this.bypassCooldowns.set(entry.entityId, entry.untilMs);
            }
        }
    }
}
