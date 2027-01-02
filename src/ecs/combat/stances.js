import { AIComponent, CombatComponent, CommandComponent, TransformComponent } from "../Component.js";
import { areSidesEnemies, sideOf } from "./targeting.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

/** Valid per-unit engagement stances controlling auto-targeting and chasing. */
export const STANCES = Object.freeze({
    AGGRESSIVE: "aggressive",
    GUARD: "guard",
    HOLD: "hold",
    RETURN_FIRE: "return_fire",
    HOLD_FIRE: "hold_fire"
});

export const DEFAULT_STANCE = STANCES.GUARD;

export const STANCE_LIST = Object.freeze([
    STANCES.AGGRESSIVE,
    STANCES.GUARD,
    STANCES.HOLD,
    STANCES.RETURN_FIRE,
    STANCES.HOLD_FIRE
]);

/** Multiplier applied to `ai.alertRadius` while in `aggressive` stance. */
export const AGGRESSIVE_ALERT_MULTIPLIER = 2;

/** Multiplier applied to `ai.leashRadius` while in `return_fire` stance. */
export const RETURN_FIRE_LEASH_MULTIPLIER = 0.5;

/** How long a unit remembers an enemy attacker for `return_fire`, in sim ms. */
export const RETALIATION_MEMORY_MS = 15000;

/** Cap on tracked attackers per unit for `return_fire` memory. */
export const MAX_PROVOKED_ATTACKERS = 8;

/** Default guard alert and leash distances in tiles for armed units. */
export const DEFAULT_GUARD_ALERT_TILES = 8;
export const DEFAULT_GUARD_LEASH_TILES = 12;

/** How long after an enemy got out of sight a unit may still set out to where it was last seen, in sim ms. */
export const TRAIL_MEMORY_MS = 10000;

/** What makes a unit act by itself: its post, and how far it looks and goes from there. */
export function guardPost(x, y, tileSize = DEFAULT_TILE_SIZE) {
    const ai = new AIComponent("guard");
    ai.setPost({ x, y });
    ai.alertRadius = DEFAULT_GUARD_ALERT_TILES * tileSize;
    ai.leashRadius = DEFAULT_GUARD_LEASH_TILES * tileSize;
    return ai;
}

/** Give a unit its stance. Holding is a pause: `endHold` brings back the stance from before. */
export function setStance(orders, stance) {
    if (stance === STANCES.HOLD && orders.stance !== STANCES.HOLD) orders.stanceAfterHold = orders.stance;
    orders.stance = stance;
}

export function endHold(orders) {
    if (orders?.stance === STANCES.HOLD) orders.stance = orders.stanceAfterHold ?? DEFAULT_STANCE;
}

/** Remember where an enemy is, to look for it there when it gets out of sight. */
export function markTrail(ai, enemy, now) {
    const { x, y } = enemy.getComponent(TransformComponent);
    Object.assign(ai, { trailId: enemy.id, trailX: x, trailY: y, trailUntil: now + TRAIL_MEMORY_MS });
}

/** Normalize stance strings (accepting `"return fire"` and `"hold fire"`). */
export function normalizeStance(value) {
    if (value === "return fire") return STANCES.RETURN_FIRE;
    if (value === "hold fire") return STANCES.HOLD_FIRE;
    return value;
}

/** Whether `value` is a supported stance id. */
export function isValidStance(value) {
    return STANCE_LIST.includes(normalizeStance(value));
}

/** Return the entity's effective stance, defaulting to `guard`. */
export function stanceOf(entity) {
    const orders = entity?.getComponent?.(CommandComponent);
    const normalized = normalizeStance(orders?.stance);
    // Scouts look and don't fight, unless somebody shoots at them (U50)
    if (orders?.currentCommand === "scout" && normalized !== STANCES.HOLD_FIRE) return STANCES.RETURN_FIRE;
    return STANCE_LIST.includes(normalized) ? normalized : DEFAULT_STANCE;
}

/**
 * Record incoming enemy fire on `target` so `return_fire` stance knows which
 * attackers it is allowed to retaliate against. Friendly and allied fire is ignored.
 */
export function recordIncomingFire(target, attackerId, attackerSide, simTimeMs = 0) {
    if (!target?.active) return false;
    if (!Number.isInteger(attackerId) || attackerId <= 0) return false;
    const targetSide = sideOf(target);
    if (!targetSide || !attackerSide || !areSidesEnemies(attackerSide, targetSide, target.world)) return false;

    const now = Math.trunc(simTimeMs);
    target.getComponent?.("FlightComponent")?.hit(attackerId, now); // a work vehicle flees from it (U31)
    const combat = target.getComponent?.(CombatComponent);
    if (!combat) return false;

    const untilMs = now + RETALIATION_MEMORY_MS;
    combat.lastAttackerId = attackerId;
    combat.lastAttackedAtMs = now;

    const existing = Array.isArray(combat.provokedBy) ? combat.provokedBy : [];
    const next = existing.filter((entry) => entry && entry.id !== attackerId && entry.untilMs > now);
    next.push({ id: attackerId, untilMs });
    while (next.length > MAX_PROVOKED_ATTACKERS) {
        next.shift();
    }
    combat.provokedBy = next;
    return true;
}

/** Whether `enemyId` has recently hit this unit within `RETALIATION_MEMORY_MS`. */
export function isProvokedBy(combat, enemyId, simTimeMs = 0) {
    if (!combat || !Number.isInteger(enemyId) || enemyId <= 0) return false;
    const now = Math.trunc(simTimeMs);
    if (Array.isArray(combat.provokedBy) && combat.provokedBy.some((entry) => entry && entry.id === enemyId && entry.untilMs > now)) {
        return true;
    }
    return combat.lastAttackerId === enemyId && (now - (combat.lastAttackedAtMs || 0)) < RETALIATION_MEMORY_MS;
}

/** Whether the player sent it into a fight, at a target or towards a place: then it doesn't wait for the first shot. */
export function isOrderedToAttack(entity) {
    return entity?.getComponent?.(CommandComponent)?.currentCommand === "attack";
}

/** Whether `attacker` may auto-acquire or keep `target` under its current stance. */
export function canAutoTargetInStance(attacker, target, simTimeMs = 0) {
    const stance = stanceOf(attacker);
    if (stance === STANCES.HOLD_FIRE) {
        if (!isOrderedToAttack(attacker)) return false;
        const orderedId = attacker?.getComponent?.(CommandComponent)?.commandTarget?.targetId;
        return Number.isInteger(orderedId) && orderedId === target?.id;
    }
    if (stance === STANCES.RETURN_FIRE && !isOrderedToAttack(attacker)) {
        return isProvokedBy(attacker?.getComponent?.(CombatComponent), target?.id, simTimeMs);
    }
    return true;
}

/** Whether a unit in `stance` may autonomously move to pursue targets or return to post. */
export function canChaseInStance(stance) {
    const normalized = normalizeStance(stance);
    return normalized === STANCES.AGGRESSIVE
        || normalized === STANCES.GUARD
        || normalized === STANCES.RETURN_FIRE;
}

/** Effective autonomous alert radius (px) for `ai` under `stance`. */
export function stanceAlertRadiusPx(ai, stance) {
    const base = ai?.alertRadius ?? 0;
    const normalized = normalizeStance(stance);
    if (!canChaseInStance(normalized)) return 0;
    return normalized === STANCES.AGGRESSIVE ? base * AGGRESSIVE_ALERT_MULTIPLIER : base;
}

/** Effective leash distance (px) from `ai.spawnX/Y` under `stance`. */
export function stanceChaseLimitPx(ai, stance) {
    const leash = ai?.leashRadius ?? 0;
    const normalized = normalizeStance(stance);
    if (!canChaseInStance(normalized)) return 0;
    if (normalized === STANCES.AGGRESSIVE) return Infinity;
    if (normalized === STANCES.RETURN_FIRE) return Math.round(leash * RETURN_FIRE_LEASH_MULTIPLIER);
    return leash;
}
