/**
 * Attack-move (A-click) and force-fire (Ctrl-click on ground or ally/wall)
 * helpers (U08).
 *
 * Pure deterministic module: no DOM or PixiJS imports.
 */

import {
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent
} from "../Component.js";
import {
    areEnemies,
    distanceToEdge,
    halfSize,
    canAffect,
    hitOn,
    isInRange,
    targetCost
} from "./targeting.js";

export const ATTACK_MOVE_COMMAND = "attack-move";
export const FORCE_FIRE_COMMAND = "force-fire";

/**
 * Issue an attack-move order toward `destination` (`{ x, y }`).
 */
export function issueAttackMove(entity, destination, { queued = false } = {}) {
    const cmd = entity?.getComponent?.(CommandComponent);
    if (!cmd || !destination || !Number.isFinite(destination.x) || !Number.isFinite(destination.y)) {
        return { ok: false };
    }
    const target = { x: destination.x, y: destination.y };
    const hadActive = Boolean(cmd.currentCommand);
    cmd.issueCommand(ATTACK_MOVE_COMMAND, target, Boolean(queued));
    if (!queued || !hadActive) {
        entity.getComponent(MovementComponent)?.setTarget(target.x, target.y);
    }
    return { ok: true, target };
}

/**
 * Step an entity executing `attack-move`: stop to engage the best reachable
 * enemy in weapon range, or resume marching toward its destination once clear.
 */
export function stepAttackMove(entity, candidates = [], { tileMap = null, arrivalRadiusPx = 12 } = {}) {
    const cmd = entity?.getComponent?.(CommandComponent);
    const movement = entity?.getComponent?.(MovementComponent);
    const combat = entity?.getComponent?.(CombatComponent);
    const pos = entity?.getComponent?.(TransformComponent);
    if (!cmd || cmd.currentCommand !== ATTACK_MOVE_COMMAND || !cmd.commandTarget || !pos) {
        return { engaging: false, target: null, resumed: false, arrived: false };
    }

    const dest = cmd.commandTarget;
    let bestTarget = null;
    let bestCost = Infinity;

    if (combat && Array.isArray(candidates)) {
        for (const candidate of candidates) {
            if (!candidate?.active || candidate === entity) continue;
            if (!areEnemies(entity, candidate)) continue;
            const health = candidate.getComponent?.(HealthComponent);
            if (!health || health.isDead) continue;
            if (!isInRange(entity, candidate, tileMap)) continue;
            if (hitOn(combat, candidate) <= 0) continue;
            const tPos = candidate.getComponent?.(TransformComponent);
            if (!tPos) continue;
            const dist = Math.hypot(tPos.x - pos.x, tPos.y - pos.y);
            const cost = targetCost(entity, candidate, dist);
            if (cost < bestCost) {
                bestCost = cost;
                bestTarget = candidate;
            }
        }
    }

    if (bestTarget) {
        movement?.stop();
        return { engaging: true, target: bestTarget, resumed: false, arrived: false };
    }

    if (Math.hypot(dest.x - pos.x, dest.y - pos.y) <= arrivalRadiusPx) {
        cmd.currentCommand = null;
        cmd.commandTarget = null;
        movement?.stop();
        return { engaging: false, target: null, resumed: false, arrived: true };
    }

    const wasStopped = !movement?.isMoving;
    if (wasStopped) {
        movement?.setTarget(dest.x, dest.y);
    }
    return { engaging: false, target: null, resumed: wasStopped, arrived: false };
}

/**
 * Issue a force-fire order on ground coordinates `{ x, y }` or on any entity
 * (`{ entity }` / `{ entityId }`, including allies, neutrals, and walls).
 */
export function issueForceFire(entity, target, { queued = false } = {}) {
    const cmd = entity?.getComponent?.(CommandComponent);
    if (!cmd || !target || typeof target !== "object") {
        return { ok: false };
    }
    const isGround = Number.isFinite(target.x) && Number.isFinite(target.y);
    const isEntity = Boolean(target.entity || Number.isInteger(target.entityId));
    if (!isGround && !isEntity) return { ok: false };

    cmd.issueCommand(FORCE_FIRE_COMMAND, target, Boolean(queued));
    return { ok: true, mode: isEntity ? "entity" : "ground", target };
}

/**
 * Resolve a force-fire shot on either ground coordinates or any entity
 * (bypassing `areEnemies` so Ctrl-click can hit allies, neutrals, and walls,
 * while still enforcing weapon range and air/ground layer rules).
 */
export function resolveForceFireShot(attacker, target) {
    const combat = attacker?.getComponent?.(CombatComponent);
    const aPos = attacker?.getComponent?.(TransformComponent);
    if (!combat || !aPos || (combat.damage <= 0 && !combat.weapon)) {
        return { ok: false, reason: "no_weapon" };
    }
    if (!target || typeof target !== "object") {
        return { ok: false, reason: "cannot_hit" };
    }

    if (target.entity && typeof target.entity.getComponent === "function") {
        const tEntity = target.entity;
        const tPos = tEntity.getComponent(TransformComponent);
        const tHealth = tEntity.getComponent(HealthComponent);
        if (!tEntity.active || !tPos || !tHealth || tHealth.isDead) {
            return { ok: false, reason: "cannot_hit" };
        }
        const dist = distanceToEdge(aPos.x, aPos.y, { x: tPos.x, y: tPos.y, ...halfSize(tEntity) });
        if (dist > combat.range || dist < combat.minRange) {
            return { ok: false, reason: "out_of_range" };
        }
        const damage = hitOn(combat, tEntity, 1, attacker);
        if (damage <= 0 && !canAffect(combat, tEntity, attacker)) {
            return { ok: false, reason: "cannot_hit" };
        }
        return { ok: true, mode: "entity", target: tEntity, damage };
    }

    if (Number.isFinite(target.x) && Number.isFinite(target.y)) {
        const dist = Math.hypot(target.x - aPos.x, target.y - aPos.y);
        if (dist > combat.range || dist < combat.minRange) {
            return { ok: false, reason: "out_of_range" };
        }
        const damage = combat.weapon?.damage ?? combat.damage;
        return {
            ok: true,
            mode: "ground",
            x: target.x,
            y: target.y,
            damage,
            weapon: combat.weapon ?? null
        };
    }

    return { ok: false, reason: "cannot_hit" };
}
