/**
 * Pure simulation-time animation driver for vehicles, ships, aircraft, and trains (U34).
 *
 * Mirrors `infantryMotion.js`: zero PIXI/DOM, paused matches stand completely
 * still, tread/wheel cycles pace with travel speed, missing animations fall
 * back cleanly to the nearest available picture, and `C15` split-turret hulls
 * leave `fire` playback to their independent turret child sprite.
 */

export const VEHICLE_EXTRA_LAYERS = Object.freeze(["load", "tool", "hose"]);
export const VEHICLE_FIRE_MS = 180;
export const VEHICLE_DEPLOY_MS = 500;
export const VEHICLE_DEATH_MS = 420;
export const VEHICLE_DEATH_FADE_MS = 120;
export const VEHICLE_STOP_MS = 75;
export const DEFAULT_TREAD_CYCLE_PX = 14;

/** Camera pitch matches HD sprite rendering (`50 deg`), foreshortening vertical travel. */
const DEPTH = Math.sin((50 * Math.PI) / 180);
const MOVING_PX_S = 6;
const TURN = Math.PI * 2;
const RESUME_SNAP_MS = 250;
const AIR_IDLE_CYCLES_PER_SEC = 4;
const AIR_MOVE_CYCLES_PER_SEC = 6;

const wrap = (angle) => angle - TURN * Math.round(angle / TURN);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const clampRange = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const pick = (share, count) => Math.min(count - 1, Math.floor(Math.max(0, share % 1) * count));

/**
 * Compute world-space visible bounds around `camera`, padded by `marginPx`.
 * Returns `null` when no camera is attached so callers render everything.
 */
export function cameraViewBounds(camera, marginPx = 192) {
    if (!camera) return null;
    const scale = Math.max(0.01, Number(camera.scale || camera.zoom || 1));
    const width = (Number(camera.screenWidth) || 0) / scale;
    const height = (Number(camera.screenHeight) || 0) / scale;
    const x = Number(camera.x) || 0;
    const y = Number(camera.y) || 0;
    return {
        left: x - marginPx,
        top: y - marginPx,
        right: x + width + marginPx,
        bottom: y + height + marginPx
    };
}

/** True iff world point `(x, y)` lies inside `view` (padded by `pad`). */
export function isPointInView(view, x, y, pad = 0) {
    if (!view) return true;
    return x >= view.left - pad && x <= view.right + pad && y >= view.top - pad && y <= view.bottom + pad;
}

/**
 * Pick the nearest animation present on a vehicle sheet for `desired`.
 * Returns `{ animation, exact }`.
 */
export function resolveVehicleAnimation(desired, countFn, { isMoving = false } = {}) {
    let chain;
    switch (desired) {
    case "death":
        chain = ["death", "idle", "move"];
        break;
    case "deploy":
        chain = ["deploy", "harvest", "active", "idle", "move"];
        break;
    case "harvest":
        chain = ["harvest", "active", "deploy", "idle", "move"];
        break;
    case "fire":
        chain = isMoving ? ["fire", "move", "idle"] : ["fire", "idle", "move"];
        break;
    case "move":
        chain = ["move", "idle", "harvest", "fire"];
        break;
    case "idle":
    default:
        chain = ["idle", "move", "harvest", "fire"];
        break;
    }

    for (const candidate of chain) {
        if (countFn(candidate) > 0) {
            return { animation: candidate, exact: candidate === desired };
        }
    }
    return { animation: "idle", exact: desired === "idle" };
}

/** Create initial visual motion state for a vehicle/ship/aircraft/train. */
export function startVehicleMotion({ x = 0, y = 0, heading = 0, now = 0, seed = 0 } = {}) {
    const offset = Math.abs((seed * 0.618034) % 1);
    return {
        x,
        y,
        heading,
        now,
        phase: offset,
        offset,
        movedAt: -Infinity,
        shotAt: -Infinity,
        deployStartAt: -Infinity,
        deployProgress: null,
        harvesting: false,
        deploying: false,
        isAir: false,
        parkedAir: false,
        moving: false,
        hasSplitTurret: false,
        loadShare: 0,
        cargoType: null,
        workStep: "idle"
    };
}

/**
 * Advance `motion` to match time `now` without mutating simulation state.
 * When `now === motion.now` (paused match), `phase` and timers hold completely still.
 */
export function advanceVehicleMotion(motion, state = {}) {
    const now = Number.isFinite(state.now) ? state.now : motion.now;
    const x = Number.isFinite(state.x) ? state.x : motion.x;
    const y = Number.isFinite(state.y) ? state.y : motion.y;
    const heading = Number.isFinite(state.heading) ? state.heading : motion.heading;

    // Entity re-entering view after off-screen culling: snap baseline without a distance spike
    if (now - motion.now > RESUME_SNAP_MS) {
        motion.x = x;
        motion.y = y;
        motion.heading = heading;
        motion.now = now;
    }

    const ms = Math.max(0, now - motion.now);
    const dx = x - motion.x;
    const dy = y - motion.y;
    const dRot = wrap(heading - motion.heading);

    motion.x = x;
    motion.y = y;
    motion.heading = heading;
    motion.now = now;

    const isAir = Boolean(state.isAir);
    const parkedAir = Boolean(state.parkedAir);
    const explicitStopped = Boolean(state.explicitStopped);
    const explicitMoving = Boolean(state.explicitMoving);
    const wasDeploying = motion.deploying;
    const deploying = Boolean(state.deploying);

    motion.isAir = isAir;
    motion.parkedAir = parkedAir;
    motion.harvesting = Boolean(state.harvesting);
    motion.deploying = deploying;
    motion.deployProgress = Number.isFinite(state.deployProgress) ? clamp01(state.deployProgress) : null;
    motion.hasSplitTurret = Boolean(state.hasSplitTurret);
    motion.loadShare = Number.isFinite(state.loadShare) ? clamp01(state.loadShare) : 0;
    motion.cargoType = state.cargoType ?? null;
    motion.workStep = state.workStep || "idle";

    if (Number.isFinite(state.shotAt) && state.shotAt > motion.shotAt) {
        motion.shotAt = state.shotAt;
    }
    if (deploying && !wasDeploying) {
        motion.deployStartAt = now;
    } else if (!deploying) {
        motion.deployStartAt = -Infinity;
    }

    if (ms === 0) {
        return motion;
    }

    const linDist = Math.hypot(dx, dy / DEPTH);
    const rotDist = isAir ? 0 : Math.abs(dRot) * (10 * Math.max(1, Number(state.navWidth) || 1));
    const travelDist = Math.max(linDist, rotDist);
    const instSpeed = (travelDist / ms) * 1000;
    const pacePxS = Math.abs(Number(state.currentPacePxS) || 0);
    const effectiveSpeed = travelDist > 0
        ? instSpeed
        : (explicitMoving && pacePxS >= MOVING_PX_S ? pacePxS : 0);
    const stepDist = travelDist > 0 ? travelDist : effectiveSpeed * (ms / 1000);

    if (effectiveSpeed >= MOVING_PX_S && !explicitStopped) {
        motion.movedAt = now;
        if (isAir) {
            const refSpeed = Math.max(40, Number(state.refSpeedPxS) || 150);
            const speedScale = clampRange(effectiveSpeed / refSpeed, 0.6, 1.8);
            motion.phase = (motion.phase + (ms / 1000) * (AIR_MOVE_CYCLES_PER_SEC * speedScale)) % 1;
        } else {
            const cyclePx = DEFAULT_TREAD_CYCLE_PX + 2 * Math.max(0, (Number(state.navWidth) || 1) - 1);
            motion.phase = (motion.phase + stepDist / cyclePx) % 1;
        }
    } else if (isAir && !parkedAir) {
        motion.phase = (motion.phase + (ms / 1000) * AIR_IDLE_CYCLES_PER_SEC) % 1;
    }

    motion.moving = !explicitStopped && (now - motion.movedAt < VEHICLE_STOP_MS);
    return motion;
}

/**
 * Select `{ desired, animation, frame }` for the vehicle's current visual state.
 * @param {object} motion state from `startVehicleMotion` / `advanceVehicleMotion`
 * @param {(name: string) => number} countFn frame count for an animation name on the sprite sheet
 * @param {(name: string) => number} [fpsOf] configured fps for looping match-time animations
 */
export function vehicleMotionPicture(motion, countFn, fpsOf = () => 8) {
    const safeCount = (name) => Math.max(0, Number(countFn(name)) || 0);
    const safeFps = (name) => Math.max(1, Number(fpsOf(name)) || 8);

    // 1. Deploy / unpack (MCV or mobile mine)
    if (motion.deploying) {
        const { animation, exact } = resolveVehicleAnimation("deploy", safeCount, { isMoving: motion.moving });
        const count = Math.max(1, safeCount(animation));
        if (exact) {
            const rawShare = motion.deployProgress !== null
                ? motion.deployProgress
                : ((motion.now - motion.deployStartAt) / VEHICLE_DEPLOY_MS);
            const share = clamp01(Number.isFinite(rawShare) ? rawShare : 0);
            const frame = Math.min(count - 1, Math.floor(share * count));
            return { desired: "deploy", animation, frame };
        }
        if ((animation === "harvest" || animation === "active") && count > 1) {
            const share = ((motion.now * safeFps(animation) / 1000 / count) + motion.offset) % 1;
            return { desired: "deploy", animation, frame: pick(share, count) };
        }
        return { desired: "deploy", animation, frame: 0 };
    }

    // 2. Fire (skip hull fire when C15 split turret sprite plays its own recoil/flash)
    if (!motion.hasSplitTurret && motion.shotAt > 0 && motion.now >= motion.shotAt && (motion.now - motion.shotAt) < VEHICLE_FIRE_MS) {
        const { animation, exact } = resolveVehicleAnimation("fire", safeCount, { isMoving: motion.moving });
        const count = Math.max(1, safeCount(animation));
        if (exact) {
            const share = clamp01((motion.now - motion.shotAt) / VEHICLE_FIRE_MS);
            return { desired: "fire", animation, frame: Math.min(count - 1, Math.floor(share * count)) };
        }
        if (animation === "move" && motion.moving) {
            return { desired: "fire", animation, frame: pick(motion.phase, count) };
        }
        return { desired: "fire", animation, frame: 0 };
    }

    // 3. Harvest / dig while parked at resource or seam
    if (motion.harvesting && !motion.moving) {
        const { animation, exact } = resolveVehicleAnimation("harvest", safeCount, { isMoving: false });
        const count = Math.max(1, safeCount(animation));
        if ((exact || animation === "active") && count > 1) {
            const share = ((motion.now * safeFps(animation) / 1000 / count) + motion.offset) % 1;
            return { desired: "harvest", animation, frame: pick(share, count) };
        }
        return { desired: "harvest", animation, frame: 0 };
    }

    // Loaded freight keeps the wheel phase in motion and holds still at a platform.
    if (motion.workStep === "loaded" && safeCount("loaded") > 0) {
        return { desired: "loaded", animation: "loaded", frame: pick(motion.phase, safeCount("loaded")) };
    }

    // 4. Move (treads/wheels/wakes/rotors paced to speed)
    if (motion.moving) {
        const { animation } = resolveVehicleAnimation("move", safeCount, { isMoving: true });
        const count = Math.max(1, safeCount(animation));
        return { desired: "move", animation, frame: pick(motion.phase, count) };
    }

    // 5. Idle (treads/parked rotors completely still; hovering aircraft idle rotors keep spinning)
    const { animation, exact } = resolveVehicleAnimation("idle", safeCount, { isMoving: false });
    const count = Math.max(1, safeCount(animation));
    if (!exact || motion.parkedAir || count <= 1) {
        return { desired: "idle", animation, frame: 0 };
    }
    const share = ((motion.now * safeFps(animation) / 1000 / count) + motion.offset) % 1;
    return { desired: "idle", animation, frame: pick(share, count) };
}
