/**
 * Core RTS unit commands (U24): Scatter dispersion, multi-leg looping Patrol,
 * and entity Escort/Guard tracking.
 *
 * Pure deterministic simulation module (no DOM, PIXI, or wall-clock dependencies).
 */

import {
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent
} from "../Component.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { pointToSegmentDistSq } from "../combat/infantryCrush.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

export const DEFAULT_SCATTER_RADIUS_TILES = 3;
export const DEFAULT_PATROL_ARRIVAL_PX = 28;
export const DEFAULT_ESCORT_RADIUS_PX = 96;
export const DEFAULT_ESCORT_REPATH_PX = 24;

function isTilePassableForUnit(tileMap, tx, ty, movementClass) {
    if (!tileMap || !tileMap.inBounds?.(tx, ty)) return false;
    if (tileMap.getBuildingAt?.(tx, ty) !== 0 && tileMap.getBuildingAt?.(tx, ty) !== undefined) {
        return false;
    }
    if (typeof tileMap.isPassable === "function") {
        return Boolean(tileMap.isPassable(tx, ty, movementClass));
    }
    return true;
}

/**
 * Compute distinct passable neighbouring tile destinations radiating outward
 * from the group centroid so units dodge crush, artillery and air runs (U24).
 */
export function computeScatterTargets(world, entities, tileMap = null, {
    maxRadiusTiles = DEFAULT_SCATTER_RADIUS_TILES,
    tileSize = tileMap?.tileSize || world?.tileMap?.tileSize || DEFAULT_TILE_SIZE
} = {}) {
    const map = tileMap || world?.tileMap || null;
    const list = (Array.isArray(entities) ? entities : [])
        .filter((e) => e && e.active && !e.destroyed && e.getComponent?.(TransformComponent))
        .slice()
        .sort((a, b) => a.id - b.id);

    const targets = new Map();
    if (list.length === 0) return targets;

    let sumX = 0;
    let sumY = 0;
    for (const entity of list) {
        const pos = entity.getComponent(TransformComponent);
        sumX += pos.x;
        sumY += pos.y;
    }
    const cx = sumX / list.length;
    const cy = sumY / list.length;

    const claimed = new Set();

    // Reserve non-scatterable entities' tiles as soft obstacles when known.
    const radius = Math.max(1, Math.trunc(Number(maxRadiusTiles) || DEFAULT_SCATTER_RADIUS_TILES));
    const GOLDEN_ANGLE = 2.399963229728653;

    for (let idx = 0; idx < list.length; idx++) {
        const entity = list[idx];
        const pos = entity.getComponent(TransformComponent);
        const move = entity.getComponent?.(MovementComponent);
        const movementClass = move?.movementClass || "ground";

        let dirX = pos.x - cx;
        let dirY = pos.y - cy;
        const len = Math.hypot(dirX, dirY);
        if (len > 1e-3) {
            dirX /= len;
            dirY /= len;
        } else {
            const angle = idx * GOLDEN_ANGLE;
            dirX = Math.cos(angle);
            dirY = Math.sin(angle);
        }

        if (!map) {
            const dist = tileSize * (1 + Math.floor(idx / 8) * 0.5);
            targets.set(entity.id, {
                x: pos.x + dirX * dist,
                y: pos.y + dirY * dist,
                tx: Math.floor((pos.x + dirX * dist) / tileSize),
                ty: Math.floor((pos.y + dirY * dist) / tileSize)
            });
            continue;
        }

        const startTx = Math.floor(pos.x / tileSize);
        const startTy = Math.floor(pos.y / tileSize);

        let best = null;
        let bestScore = Infinity;

        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                if (dx === 0 && dy === 0) continue;
                const tx = startTx + dx;
                const ty = startTy + dy;
                const key = `${tx},${ty}`;
                if (claimed.has(key)) continue;
                if (!isTilePassableForUnit(map, tx, ty, movementClass)) continue;

                const dist = Math.hypot(dx, dy);
                const ndx = dx / dist;
                const ndy = dy / dist;
                const alignment = ndx * dirX + ndy * dirY; // 1 = exact outward, -1 = inward
                // Prefer nearby distinct tiles aligned away from centroid.
                const score = dist * 0.9 - alignment * 1.4;
                if (score < bestScore) {
                    bestScore = score;
                    best = { tx, ty, key };
                }
            }
        }

        if (best) {
            claimed.add(best.key);
            targets.set(entity.id, {
                x: (best.tx + 0.5) * tileSize,
                y: (best.ty + 0.5) * tileSize,
                tx: best.tx,
                ty: best.ty
            });
        } else {
            const key = `${startTx},${startTy}`;
            claimed.add(key);
            targets.set(entity.id, {
                x: pos.x,
                y: pos.y,
                tx: startTx,
                ty: startTy
            });
        }
    }

    return targets;
}

/**
 * Build or extend a patrol leg list. A fresh order forms `A <-> B`.
 * Shift-queued orders append extra legs to form a multi-leg loop.
 */
export function buildPatrolLegs(startPos, destPos, existingLegs = null, queued = false) {
    const dest = { x: destPos.x, y: destPos.y };
    if (queued && Array.isArray(existingLegs) && existingLegs.length >= 1) {
        const legs = existingLegs.map((leg) => ({ x: leg.x, y: leg.y }));
        const last = legs[legs.length - 1];
        if (!last || Math.hypot(dest.x - last.x, dest.y - last.y) > 1) {
            legs.push(dest);
        }
        return legs;
    }
    return [
        { x: startPos.x, y: startPos.y },
        dest
    ];
}

/** How far a place is from the legs of a patrol, so that a scout that drives off doesn't lure it away (U84). */
export function distanceFromPatrol({ patrolLegs: legs, patrolIsOpen }, { x, y }) {
    const way = patrolIsOpen ? legs : [...legs, legs[0]];
    return Math.sqrt(Math.min(...way.slice(1).map((leg, i) => pointToSegmentDistSq(x, y, way[i].x, way[i].y, leg.x, leg.y))));
}

/**
 * Advance or resume a unit's looping patrol order (U24).
 * - 2 legs, or more with `patrolIsOpen`, ping-pong (`A -> B -> A -> ...`).
 * - 3+ legs loop cyclically (`A -> B -> C -> A -> ...`).
 * - While engaging an enemy in stance range, movement yields to combat and
 *   resumes the current patrol leg once combat clears.
 */
export function advancePatrolStep(entity, ai, orders, movement, combat, {
    arrivalRadiusPx = DEFAULT_PATROL_ARRIVAL_PX
} = {}) {
    if (!ai || ai.behaviorType !== "patrol") return { active: false };
    const legs = ai.patrolLegs;
    if (!Array.isArray(legs) || legs.length < 2) return { active: false };

    const pos = entity?.getComponent?.(TransformComponent);
    if (!pos) return { active: false };

    // Yield movement while fighting or repositioning for line of fire.
    const activeTarget = combat?.target;
    if ((activeTarget && activeTarget.active && !activeTarget.destroyed) || combat?.repositioning) {
        return { active: true, engaging: true };
    }

    const len = legs.length;
    let index = Number.isInteger(ai.patrolIndex) ? ai.patrolIndex : 1;
    if (index < 0 || index >= len) index = 0;
    let dir = ai.patrolDirection === -1 ? -1 : 1;

    let leg = legs[index];
    const dist = Math.hypot(leg.x - pos.x, leg.y - pos.y);
    const arrived = dist <= arrivalRadiusPx || (!movement?.isMoving && dist <= arrivalRadiusPx * 1.5);

    if (arrived) {
        if (len === 2 || ai.patrolIsOpen) {
            if (index === len - 1) dir = -1;
            else if (index === 0) dir = 1;
            index += dir;
        } else {
            index = (index + 1) % len;
            dir = 1;
        }
        ai.patrolIndex = index;
        ai.patrolDirection = dir;
        leg = legs[index];
        ai.setPost(leg);
        if (orders?.currentCommand === "patrol") {
            orders.commandTarget = { x: leg.x, y: leg.y };
        }
        movement?.setTarget(leg.x, leg.y);
        return { active: true, advanced: true, index, leg };
    }

    // Resume heading to the active patrol leg (e.g. after finishing a combat detour).
    if (movement && (!movement.isMoving
        || !Number.isFinite(movement.targetX)
        || Math.hypot(movement.targetX - leg.x, movement.targetY - leg.y) > 4)) {
        movement.setTarget(leg.x, leg.y);
        return { active: true, resumed: true, index, leg };
    }

    return { active: true, index, leg };
}

/**
 * Keep an escorting unit tethered to a moving friendly/allied entity (U24).
 * If the escorted entity dies or turns hostile, clear `escortTargetId` and
 * guard the last known position.
 */
export function updateEscortGuard(world, entity, ai, orders, movement, {
    escortRadiusPx = DEFAULT_ESCORT_RADIUS_PX,
    repathThresholdPx = DEFAULT_ESCORT_REPATH_PX
} = {}) {
    const targetId = ai?.escortTargetId;
    if (!Number.isInteger(targetId) || targetId <= 0) return { active: false };

    const target = world?.getEntityById?.(targetId);
    const targetHealth = target?.getComponent?.(HealthComponent);
    const mySide = sideOf(entity);
    const targetSide = target ? sideOf(target) : null;
    const isHostile = Boolean(mySide && targetSide && areSidesEnemies(mySide, targetSide, world));

    if (!target || !target.active || target.destroyed || targetHealth?.isDead || isHostile) {
        ai.escortTargetId = null;
        if (orders?.currentCommand === "guard" && orders.commandTarget?.targetId) {
            orders.commandTarget = { x: ai.spawnX, y: ai.spawnY };
        }
        return { active: false, lost: true };
    }

    const targetPos = target.getComponent?.(TransformComponent);
    const myPos = entity?.getComponent?.(TransformComponent);
    if (!targetPos || !myPos) return { active: false };

    // It has a place of its own around that unit (U47)
    if (world.escortSystem && !entity.hasComponent("AircraftComponent")) return { active: true, targetId, targetPos: { x: targetPos.x, y: targetPos.y } };
    ai.setPost(targetPos);

    const combat = entity?.getComponent?.(CombatComponent);
    const engaging = Boolean(combat?.target?.active && !combat.target.destroyed);
    if (!engaging && movement) {
        const dist = Math.hypot(targetPos.x - myPos.x, targetPos.y - myPos.y);
        if (dist > escortRadiusPx) {
            const needsTarget = !movement.isMoving
                || !Number.isFinite(movement.targetX)
                || Math.hypot(movement.targetX - targetPos.x, movement.targetY - targetPos.y) > repathThresholdPx;
            if (needsTarget) {
                movement.setTarget(targetPos.x, targetPos.y);
            }
        }
    }

    return { active: true, targetId, targetPos: { x: targetPos.x, y: targetPos.y } };
}
