/**
 * Pure deterministic helpers for independent turret traverse, casemate hull
 * aiming, multi-turret mounts, stationary vs moving fire modifiers, and
 * directional flank/rear armour (C15, DS19 §3, Q52).
 *
 * No PIXI, DOM, wall-clock timers, or Math.random.
 */

import { fromFixed, toFixed } from "../../core/fixedPoint.js";
import {
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../Component.js";
import { getUnitCombatModifiers } from "./veterancy.js";
import { rangefinderCooldownMultiplier, rangefinderDispersionMultiplier } from "./rangefinderFireControl.js";

/** Vertical projection factor matching the 50° oblique HD render camera. */
export const ISO_TURRET_Z_SCALE = Math.sin((50 * Math.PI) / 180);

export const DEFAULT_COMBAT_RULES = Object.freeze({
    defaultCasemateArcDeg: 28,
    turretFireToleranceDeg: 8,
    movingSpeedThresholdPx: 2,
    flankArmour: Object.freeze({
        armourTypes: Object.freeze(["heavy"]),
        frontArcDeg: 120,
        sideArcDeg: 270,
        frontMultiplier: 1.0,
        sideMultiplier: 1.25,
        rearMultiplier: 1.5
    })
});

const PI = 3.141592653589793;
const TWO_PI = 6.283185307179586;

/** Wrap an angle in radians to `[-PI, PI]`. */
export function wrapAngleRad(rad) {
    if (!Number.isFinite(rad)) return 0;
    let a = rad % TWO_PI;
    if (a > PI) a -= TWO_PI;
    else if (a < -PI) a += TWO_PI;
    return a;
}

/** Cosine and sine by plain arithmetic, matching `src/pathfinding/Handling.js`. */
function smallAngle(a) {
    const q = a * a;
    return {
        cos: 1 - (q / 2) * (1 - (q / 12) * (1 - (q / 30) * (1 - (q / 56) * (1 - q / 90)))),
        sin: a * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - q / 110)))))
    };
}

function quantizeUnitVector(rad) {
    return {
        x: Math.round(Math.cos(rad) * 4096) / 4096,
        y: Math.round(Math.sin(rad) * 4096) / 4096
    };
}

/**
 * Step `currentRad` toward `targetRad` by at most `rateDegPerSec * deltaTime`
 * degrees using quantized unit vectors and polynomial trig for lockstep
 * determinism. A non-positive `rateDegPerSec` snaps instantly.
 */
export function stepAngleTowards(currentRad, targetRad, rateDegPerSec, deltaTime) {
    if (!(rateDegPerSec > 0)) {
        return fromFixed(toFixed(wrapAngleRad(targetRad)));
    }
    if (!(deltaTime > 0)) {
        return fromFixed(toFixed(wrapAngleRad(currentRad)));
    }
    const cur = quantizeUnitVector(currentRad);
    const tgt = quantizeUnitVector(targetRad);
    const curLen = Math.sqrt(cur.x * cur.x + cur.y * cur.y) || 1;
    const tgtLen = Math.sqrt(tgt.x * tgt.x + tgt.y * tgt.y) || 1;
    const cx = cur.x / curLen;
    const cy = cur.y / curLen;
    const tx = tgt.x / tgtLen;
    const ty = tgt.y / tgtLen;

    const maxStepRad = (rateDegPerSec * deltaTime * PI) / 180;
    if (maxStepRad >= 3.1) {
        return fromFixed(toFixed(Math.atan2(ty, tx)));
    }
    const { cos, sin } = smallAngle(maxStepRad);
    const ahead = cx * tx + cy * ty;
    const side = cx * ty - cy * tx;
    if (ahead >= cos) {
        return fromFixed(toFixed(Math.atan2(ty, tx)));
    }
    const s = side < 0 ? -sin : sin;
    const nx = cx * cos - cy * s;
    const ny = cy * cos + cx * s;
    const nLen = Math.sqrt(nx * nx + ny * ny) || 1;
    return fromFixed(toFixed(Math.atan2(ny / nLen, nx / nLen)));
}

/** Clamp `desiredRad` to within `±fireArcDeg / 2` around `centerRad`. */
export function clampAngleToArc(desiredRad, centerRad, fireArcDeg) {
    if (!(fireArcDeg > 0 && fireArcDeg < 360)) {
        return wrapAngleRad(desiredRad);
    }
    const halfArcRad = (fireArcDeg * 0.5 * PI) / 180;
    const off = wrapAngleRad(desiredRad - centerRad);
    if (off > halfArcRad) return wrapAngleRad(centerRad + halfArcRad);
    if (off < -halfArcRad) return wrapAngleRad(centerRad - halfArcRad);
    return wrapAngleRad(centerRad + off);
}

/** True iff `targetRad` lies within `±arcDeg / 2` of `headingRad`. */
export function isAngleWithinArc(targetRad, headingRad, arcDeg) {
    if (!(arcDeg > 0 && arcDeg < 360)) return true;
    const halfArcRad = (arcDeg * 0.5 * PI) / 180;
    return Math.abs(wrapAngleRad(targetRad - headingRad)) <= halfArcRad + 1e-6;
}

/**
 * Rotate a stationary vehicle's hull toward `desiredRad` using its `turnRate`,
 * syncing `MovementComponent`'s quantized vector fields so `PathfindingSystem`'s
 * `turnHull` does not overwrite or double-step the turn.
 */
export function turnStationaryHullToward(movement, transform, desiredRad, deltaTime) {
    const rate = movement?.turnRate > 0 ? movement.turnRate : 90;
    const nextRad = stepAngleTowards(transform.rotation, desiredRad, rate, deltaTime);
    transform.rotation = nextRad;
    if (movement) {
        const vec = quantizeUnitVector(transform.rotation);
        movement.hullX = vec.x;
        movement.hullY = vec.y;
        movement.hullRotation = transform.fRotation;
        movement.aimX = 0;
        movement.aimY = 0;
    }
    return transform.rotation;
}

/**
 * Rotate a hull-local turret pivot `[rightPx, backPx]` (measured on facing 0 =
 * North, `+rightPx` East, `+backPx` South) into screen offset pixels for the
 * given discrete clockwise `hullFacing`.
 */
export function turretScreenOffset(turretPivot, hullFacing, hullFacings = 16) {
    const rightPx = turretPivot?.[0] ?? 0;
    const backPx = turretPivot?.[1] ?? 0;
    if (rightPx === 0 && backPx === 0) return { x: 0, y: 0 };
    const angle = (hullFacing / Math.max(1, hullFacings)) * TWO_PI;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rx = rightPx * cos - backPx * sin;
    const rz = rightPx * sin + backPx * cos;
    return { x: rx, y: rz * ISO_TURRET_Z_SCALE };
}

/**
 * World pixel position of a multi-turret mount `{ offsetX, offsetY }` (tiles;
 * `+offsetX` forward along hull heading, `+offsetY` starboard `+90°` clockwise).
 */
export function turretWorldMount(transform, mount, tileSize = 48) {
    const vec = quantizeUnitVector(transform.rotation);
    const fwdPx = (mount?.offsetX || 0) * tileSize;
    const stbdPx = (mount?.offsetY || 0) * tileSize;
    return {
        x: transform.x + vec.x * fwdPx - vec.y * stbdPx,
        y: transform.y + vec.y * fwdPx + vec.x * stbdPx
    };
}

/** True when an entity is actively driving or rolling faster than `speedThresholdPx`. */
export function isEntityMoving(entity, speedThresholdPx = DEFAULT_COMBAT_RULES.movingSpeedThresholdPx) {
    if (!entity?.getComponent) return false;
    const movement = entity.getComponent(MovementComponent);
    const velocity = entity.getComponent(VelocityComponent);
    if (movement?.isMoving) return true;
    if (Math.abs(movement?.pace || 0) > speedThresholdPx) return true;
    if (velocity && (velocity.vx * velocity.vx + velocity.vy * velocity.vy) > speedThresholdPx * speedThresholdPx) {
        return true;
    }
    return false;
}

/** Effective weapon cooldown in ms accounting for stationary bonus / moving penalty and rangefinder/autoloader rules. */
export function effectiveCooldownMs(
    entity,
    combat,
    speedThresholdPx = DEFAULT_COMBAT_RULES.movingSpeedThresholdPx,
    context = null
) {
    const baseMs = 1000 / Math.max(0.001, combat?.attackSpeed || 1);
    const sf = combat?.stationaryFire;
    const { rofPermille } = getUnitCombatModifiers(entity, null);
    const rfMult = rangefinderCooldownMultiplier(
        entity,
        combat,
        context?.target ?? combat?.target ?? null,
        context || { world: entity?.world }
    );
    if (!sf && rofPermille === 1000 && rfMult === 1) return baseMs;
    const sfMult = !sf
        ? 1
        : (isEntityMoving(entity, speedThresholdPx)
            ? (sf.movingCooldownMultiplier ?? 1)
            : (sf.reloadMultiplier ?? 1));
    return Math.max(1, Math.round((baseMs * sfMult * rfMult * 1000) / Math.max(100, rofPermille)));
}

/** Extra weapon range in pixels granted to a stationary unit with rangefinder optics. */
export function stationaryRangeBonusPx(
    entity,
    tileSize = 48,
    speedThresholdPx = DEFAULT_COMBAT_RULES.movingSpeedThresholdPx
) {
    const combat = entity?.getComponent?.(CombatComponent);
    const bonusTiles = combat?.stationaryFire?.rangeBonusTiles ?? 0;
    if (!(bonusTiles > 0) || isEntityMoving(entity, speedThresholdPx)) return 0;
    return bonusTiles * tileSize;
}

function hash32(a, b = 0, c = 0, d = 0) {
    let h = 0x811c9dc5;
    for (const v of [a, b, c, d]) {
        const n = Math.trunc(Number(v) || 0) | 0;
        h ^= n;
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}

/**
 * Deterministic firing-on-the-move dispersion offset in world pixels.
 * Stationary units and units without `movingDispersionTiles` incur zero scatter.
 */
export function computeMovementDispersion({
    attacker = null,
    target = null,
    targetX = 0,
    targetY = 0,
    combat = null,
    tileMap = null,
    tileSize = 48,
    shotSeq = 0,
    speedThresholdPx = DEFAULT_COMBAT_RULES.movingSpeedThresholdPx
} = {}) {
    const maxTiles = combat?.stationaryFire?.movingDispersionTiles ?? 0;
    if (!(maxTiles > 0) || !isEntityMoving(attacker, speedThresholdPx)) {
        return { dx: 0, dy: 0, dispersed: false };
    }
    const attackerId = attacker?.id ?? 0;
    const rx = Math.round(targetX);
    const ry = Math.round(targetY);
    const angle = hash32(attackerId, shotSeq, rx, ry) * TWO_PI;
    const dispScale = rangefinderDispersionMultiplier(attacker, target, {
        world: attacker?.world,
        tileMap,
        tileSize
    });
    const mag = (0.35 + 0.65 * hash32(attackerId, shotSeq + 6151, ry, rx)) * maxTiles * tileSize * dispScale;
    return {
        dx: Math.cos(angle) * mag,
        dy: Math.sin(angle) * mag,
        dispersed: true
    };
}

/**
 * Directional armour multiplier computed against the target's hull heading
 * (`TransformComponent.rotation`, never `turretRotation`) so flanking a tank's
 * hull strikes thinner side/rear armour even after its turret slews around.
 */
export function directionalArmourMultiplier(shotOrOrigin, target, combatRules = null) {
    const cfg = flankArmourOf(target, combatRules);
    if (!cfg) return { zone: "front", multiplier: 1 };

    let ox = null;
    let oy = null;
    if (Number.isFinite(shotOrOrigin?.startX) && Number.isFinite(shotOrOrigin?.startY)) {
        ox = shotOrOrigin.startX;
        oy = shotOrOrigin.startY;
    } else {
        const attackerTr = shotOrOrigin?.attacker?.getComponent?.(TransformComponent);
        if (attackerTr) {
            ox = attackerTr.x;
            oy = attackerTr.y;
        }
    }
    const targetTr = target.getComponent?.(TransformComponent);
    if (ox === null || oy === null || !targetTr) {
        return { zone: "front", multiplier: 1 };
    }

    const incX = ox - targetTr.x;
    const incY = oy - targetTr.y;
    const dist = Math.hypot(incX, incY);
    if (dist < 1e-6) return { zone: "front", multiplier: 1 };

    const hull = quantizeUnitVector(targetTr.rotation);
    const hullLen = Math.sqrt(hull.x * hull.x + hull.y * hull.y) || 1;
    return armourZone(cfg, ((hull.x / hullLen) * incX + (hull.y / hullLen) * incY) / dist);
}

/** What a unit's front, sides and rear take of a hit, or null for one that is the same all round. */
export function flankArmourOf(target, combatRules = null) {
    const unit = target?.getComponent?.(UnitComponent);
    const health = target?.getComponent?.(HealthComponent);
    if (!unit || !health) return null;
    const base = { ...DEFAULT_COMBAT_RULES.flankArmour, ...(combatRules?.flankArmour || {}) };
    if (unit.flankArmour) return { ...base, ...unit.flankArmour };
    return base.armourTypes.includes(health.armorType) ? base : null;
}

/** The side that a shot hits, from the cosine between the hull and the way to the gun. */
export function armourZone(cfg, cosAngle) {
    const frontCos = Math.cos(((cfg.frontArcDeg ?? 120) * 0.5 * PI) / 180);
    const sideCos = Math.cos(((cfg.sideArcDeg ?? 270) * 0.5 * PI) / 180);
    if (cosAngle >= frontCos - 1e-9) {
        return { zone: "front", multiplier: cfg.frontMultiplier ?? 1 };
    }
    if (cosAngle >= sideCos - 1e-9) {
        return { zone: "side", multiplier: cfg.sideMultiplier ?? 1.25 };
    }
    return { zone: "rear", multiplier: cfg.rearMultiplier ?? 1.5 };
}
