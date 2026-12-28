import { CombatComponent, CommandComponent } from "../Component.js";
import { areSidesEnemies, sideOf } from "./targeting.js";

/** Valid per-unit engagement stances controlling auto-targeting and chasing. */
export const STANCES = Object.freeze({
    AGGRESSIVE: "aggressive",
    GUARD: "guard",
    HOLD: "hold",
    RETURN_FIRE: "return_fire"
});

export const DEFAULT_STANCE = STANCES.GUARD;

export const STANCE_LIST = Object.freeze([
    STANCES.AGGRESSIVE,
    STANCES.GUARD,
    STANCES.HOLD,
    STANCES.RETURN_FIRE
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

/** Normalize stance strings (accepting `"return fire"` as `"return_fire"`). */
export function normalizeStance(value) {
    if (value === "return fire") return STANCES.RETURN_FIRE;
    return value;
}

/** Whether `value` is a supported stance id. */
export function isValidStance(value) {
    return STANCE_LIST.includes(normalizeStance(value));
}

/** Return the entity's effective stance, defaulting to `guard`. */
export function stanceOf(entity) {
    const raw = entity?.getComponent?.(CommandComponent)?.stance;
    const normalized = normalizeStance(raw);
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

    const combat = target.getComponent?.(CombatComponent);
    if (!combat) return false;

    const now = Math.trunc(simTimeMs);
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

/** Whether `attacker` may auto-acquire or keep `target` under its current stance. */
export function canAutoTargetInStance(attacker, target, simTimeMs = 0) {
    const stance = stanceOf(attacker);
    if (stance === "hold_fire") return false;
    if (stance === STANCES.RETURN_FIRE) {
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
