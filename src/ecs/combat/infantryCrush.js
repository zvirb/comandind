/**
 * Tracked-vehicle infantry crushing (U11, Q15).
 *
 * Pure helper module imported by `System.js`, `Crowd.js`, and `SelectionSystem.js`.
 * Must NOT import `System.js` or `InfantrySuppressionSystem.js` to avoid circular imports.
 */

import {
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { areEnemies, sideOf } from "./targeting.js";

const MIN_MOVE_DIST_SQ = 0.0025; // (0.05 px)^2: stationary vehicles never crush

/** True if `entity` is an active, mobile, non-air tracked vehicle able to crush infantry. */
export function isTrackedCrusher(entity) {
    if (!entity || !entity.active || entity.destroyed || entity.deployed) return false;
    if (entity.getComponent?.(HealthComponent)?.isDead) return false;
    const u = entity.getComponent?.(UnitComponent);
    const mv = entity.getComponent?.(MovementComponent);
    if (!u || !mv) return false;
    if (u.canMove === false || u.inTunnel) return false;
    if (u.embarkedInId !== null && u.embarkedInId !== undefined) return false;
    if (u.carriedById !== null && u.carriedById !== undefined) return false;
    if (u.unitClass === "infantry" || u.unitClass === "air") return false;
    return mv.movementClass === "tracked";
}

/** True if `entity` is exposed, living infantry that can be crushed by tracked vehicles. */
export function isCrushableInfantry(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    if (!hp || hp.isDead) return false;
    const u = entity.getComponent?.(UnitComponent);
    if (!u || u.inTunnel) return false;
    if (u.embarkedInId !== null && u.embarkedInId !== undefined) return false;
    if (u.garrisonedInId !== null && u.garrisonedInId !== undefined) return false;
    const mv = entity.getComponent?.(MovementComponent);
    if (u.unitClass === "air" || mv?.movementClass === "air" || mv?.movementClass === "naval") return false;
    return u.unitClass === "infantry" || mv?.movementClass === "infantry";
}

/** True if `crusher` is legally allowed to drive over and crush `target`. */
export function canCrushInfantry(crusher, target, world = null) {
    if (!crusher || !target || crusher === target) return false;
    return isTrackedCrusher(crusher)
        && isCrushableInfantry(target)
        && areEnemies(crusher, target, world);
}

/**
 * Contact radius in pixels for a tracked vehicle crushing infantry.
 * Tight enough (~22.1 px for a 1-tile tank) never to crush soldiers in an adjacent 48 px lane.
 */
export function crushContactRadiusPx(movement, tileSize = DEFAULT_TILE_SIZE) {
    const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    const navW = Math.max(1, Number(movement?.navWidth) || 1);
    const hullRadius = movement?.bodyRadius || ((navW * ts) / 2 - 2);
    return Math.max(14, hullRadius * 0.8 + 4.5);
}

/** Squared distance from point `(px, py)` to segment `(ax, ay)-(bx, by)`. */
export function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 0) {
        const ex = px - ax;
        const ey = py - ay;
        return ex * ex + ey * ey;
    }
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    const ex = px - (ax + dx * t);
    const ey = py - (ay + dy * t);
    return ex * ex + ey * ey;
}

const CELL_PX = 192;
const cellKey = (cx, cy) => cx * 65536 + cy;

/** The soldiers of all cells that the box touches, by id. */
function soldiersIn(cells, minX, minY, maxX, maxY) {
    const found = [];
    for (let cx = Math.floor(minX / CELL_PX); cx <= Math.floor(maxX / CELL_PX); cx++) {
        for (let cy = Math.floor(minY / CELL_PX); cy <= Math.floor(maxY / CELL_PX); cy++) {
            const cell = cells.get(cellKey(cx, cy));
            if (cell) found.push(...cell);
        }
    }
    return found.length > 1 ? found.sort((a, b) => a.id - b.id) : found;
}

/**
 * Deterministically resolve swept crushing collisions between moving tracked
 * vehicles and exposed enemy infantry. Returns the number of infantry crushed.
 */
export function resolveTrackedInfantryCrushes(world, entities, { tileSize } = {}) {
    if (!entities) return 0;
    const ts = tileSize ?? world?.tileSize ?? world?.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    const crushers = [];
    const infantry = [];

    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        if (isTrackedCrusher(entity)) {
            const tr = entity.getComponent?.(TransformComponent);
            if (!tr) continue;
            const prevX = Number.isFinite(tr.prevX) ? tr.prevX : tr.x;
            const prevY = Number.isFinite(tr.prevY) ? tr.prevY : tr.y;
            const dx = tr.x - prevX;
            const dy = tr.y - prevY;
            if (dx * dx + dy * dy > MIN_MOVE_DIST_SQ) {
                crushers.push(entity);
            }
            continue;
        }
        if (isCrushableInfantry(entity)) {
            infantry.push(entity);
        }
    }

    if (crushers.length === 0 || infantry.length === 0) return 0;
    if (crushers.length > 1) crushers.sort((a, b) => a.id - b.id);
    if (infantry.length > 1) infantry.sort((a, b) => a.id - b.id);

    // Soldiers by place, so that each vehicle only looks at those beside it. Lists keep the order by id.
    const cells = new Map();
    for (const target of infantry) {
        const at = target.getComponent(TransformComponent);
        if (!at) continue;
        const key = cellKey(Math.floor(at.x / CELL_PX), Math.floor(at.y / CELL_PX));
        const cell = cells.get(key);
        if (cell) cell.push(target);
        else cells.set(key, [target]);
    }

    let crushed = 0;
    for (const crusher of crushers) {
        const cPos = crusher.getComponent(TransformComponent);
        const cMov = crusher.getComponent(MovementComponent);
        const radius = crushContactRadiusPx(cMov, ts);
        const rSq = radius * radius;
        const ax = Number.isFinite(cPos.prevX) ? cPos.prevX : cPos.x;
        const ay = Number.isFinite(cPos.prevY) ? cPos.prevY : cPos.y;
        const bx = cPos.x;
        const by = cPos.y;
        const minX = Math.min(ax, bx) - radius;
        const maxX = Math.max(ax, bx) + radius;
        const minY = Math.min(ay, by) - radius;
        const maxY = Math.max(ay, by) + radius;
        const attackerSide = sideOf(crusher);

        for (const target of soldiersIn(cells, minX, minY, maxX, maxY)) {
            if (!target.active || target.destroyed) continue;
            const hp = target.getComponent(HealthComponent);
            if (!hp || hp.isDead) continue;
            const tPos = target.getComponent(TransformComponent);
            if (!tPos) continue;
            if (tPos.x < minX || tPos.x > maxX || tPos.y < minY || tPos.y > maxY) continue;
            if (!areEnemies(crusher, target, world)) continue;
            if (pointToSegmentDistSq(tPos.x, tPos.y, ax, ay, bx, by) > rSq) continue;

            // `"crush"` damageType bypasses prone reduction (matching InfantrySuppressionSystem).
            const dealt = hp.takeDamage(hp.maxHealth, "crush") ?? 0;
            const tu = target.getComponent(UnitComponent);
            if (tu) {
                tu.deathCause = "crush";
                tu.crushedByEntityId = crusher.id;
            }
            world?.onCombatDamage?.({
                attacker: crusher,
                attackerSide,
                target,
                damage: dealt,
                maxHealth: hp.maxHealth,
                killed: hp.isDead,
                damageType: "crush"
            });
            world?.veterancySystem?.recordDamage?.({
                attackerId: crusher.id,
                attackerSide,
                target,
                damage: dealt,
                maxHealth: hp.maxHealth,
                killed: hp.isDead
            });
            crushed++;
        }
    }
    return crushed;
}
