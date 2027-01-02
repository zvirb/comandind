/**
 * Reactions when a unit is hit from out of reach (U63).
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 * Works for lone units and alerts same-side units within 6 tiles so squads
 * react together without waiting for someone else to die first.
 *
 * Rules honoured:
 * - Fog-of-war honesty: unseen shooters only expose the hit point and incoming
 *   shot travel direction, never the shooter's position or weapon range.
 * - Explicit orders always win, and walking or retreating units are not turned around.
 * - Anti-bait: GUARD and RETURN_FIRE keep their original post and never ratchet
 *   forward more than 8 tiles from it.
 */

import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { isUnitPanicking } from "../emotion/panic.js";
import { isStepping } from "../teams/teamSteps.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { getWorldObstacleLookup, traceDirectFireObstacle } from "./lineOfFire.js";
import {
    STANCES,
    recordIncomingFire,
    stanceOf
} from "./stances.js";
import {
    areSidesEnemies,
    distanceToEdge,
    halfSize,
    hasDirectLineOfFire,
    hitOn,
    isInRange,
    sideOf
} from "./targeting.js";
import { TRAJECTORIES, weaponTrajectory } from "./weapons.js";

/** Same-side units within this distance (tiles) share an out-of-reach hit event. */
export const OUT_OF_REACH_ALLY_TILES = 6;
/** Maximum close-in distance (tiles) from original post for `guard` and `return_fire`. */
export const GUARD_CLOSE_IN_TILES = 8;
/** How long the overhead Hold sign remains visible (sim ms). */
export const HOLD_SIGN_DURATION_MS = 4500;
/** Timeout before an active close-in reaction gives up and returns / clears (sim ms). */
export const REACTION_TIMEOUT_MS = 14000;
/** Timeout before an active backoff finishes / clears (sim ms). */
export const BACKOFF_TIMEOUT_MS = 8000;
/** Timeout for returning to original post after a guard/return_fire reaction (sim ms). */
export const RETURN_POST_TIMEOUT_MS = 20000;
/** Minimum ground distance (tiles) before unarmed/0-damage hits count as out-of-reach fire: just beyond a tank's gun. */
export const MIN_UNARMED_OUT_OF_REACH_TILES = 8.3;

const INFANTRY_OUTRANGED_GAP_TILES = 1.5;
const BACKOFF_MARGIN_TILES = 1.5;
const UNSEEN_ESCAPE_MIN_TILES = 6;
const UNSEEN_ESCAPE_MAX_TILES = 8;
const MAX_SAMPLE_RADIUS_TILES = 12;

const fallbackNavCache = new WeakMap();

function isAliveUnit(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    if (!entity.hasComponent?.(UnitComponent) || !entity.hasComponent?.(TransformComponent)) return false;
    const hp = entity.getComponent(HealthComponent);
    return !hp || !hp.isDead;
}

function tileSizeOf(world, tileMap) {
    return tileMap?.tileSize || world?.tileMap?.tileSize || DEFAULT_TILE_SIZE;
}

function resolveTileMap(world, tileMap) {
    if (tileMap) return tileMap;
    if (world?.tileMap) return world.tileMap;
    const systems = world?.systems;
    if (!systems) return null;
    for (let i = 0; i < systems.length; i++) {
        if (systems[i]?.tileMap) return systems[i].tileMap;
    }
    return null;
}

function resolveNavMap(world, tileMap) {
    if (!tileMap) return null;
    const systems = world?.systems;
    if (systems) {
        for (let i = 0; i < systems.length; i++) {
            const s = systems[i];
            if (s?.nav && s.tileMap === tileMap) return s.nav;
            if (s?.planner?.nav && s.tileMap === tileMap) return s.planner.nav;
        }
    }
    let nav = fallbackNavCache.get(tileMap);
    if (!nav) {
        nav = new NavMap(tileMap);
        fallbackNavCache.set(tileMap, nav);
    }
    return nav;
}

function getNavComponent(layer, x, y, tileSize, maxSearch = 2) {
    if (!layer) return -1;
    const ax = Math.round(x / tileSize - layer.width / 2);
    const ay = Math.round(y / tileSize - layer.width / 2);
    const anchor = layer.nearestFit(ax, ay, -1, maxSearch);
    return anchor >= 0 ? layer.componentOf(anchor) : -1;
}

function isTileUsableForUnit(tileMap, layer, unitComp, tx, ty, movementClass) {
    if (!tileMap.inBounds(tx, ty)) return false;
    if (!tileMap.isPassable(tx, ty, movementClass)) return false;
    if (typeof tileMap.getBuildingAt === "function" && tileMap.getBuildingAt(tx, ty) !== 0) return false;
    if (layer && unitComp >= 0) {
        const lx = Math.round(tx + 0.5 - layer.width / 2);
        const ly = Math.round(ty + 0.5 - layer.width / 2);
        if (!layer.fits(lx, ly) || layer.componentOf(ly * tileMap.width + lx) !== unitComp) return false;
    }
    return true;
}

function isUnarmed(entity) {
    return !entity.hasComponent?.(CombatComponent);
}

function isExplicitlyBusy(entity) {
    if (entity.ledBy) return true; // a landing or a sea route says where it goes (UI88)
    const cmd = entity.getComponent(CommandComponent);
    const ai = entity.getComponent(AIComponent);
    const move = entity.getComponent(MovementComponent);
    if (ai?.isOnOrders && move?.isMoving) return true;
    const cur = cmd?.currentCommand;
    if (cur === "move" && move?.isMoving) return true;
    if (cur === "attack") return true;
    if (cur === "patrol" && move?.isMoving) return true;
    if (cur === "deploy" || cur === "refuel" || cur === "capture") return true;
    if (cur === "harvest" && move?.isMoving) return true;
    return false;
}

function hasActiveAISystem(world) {
    const systems = world?.systems;
    if (!systems) return false;
    for (let i = 0; i < systems.length; i++) {
        const s = systems[i];
        if (s && !s.destroyed && (s.constructor?.name === "AISystem" || typeof s.handleLeashedBehavior === "function")) {
            return true;
        }
    }
    return false;
}

function hasOtherVisibleEnemyInFight(entity, combat, ai, pos, postX, postY, maxLeashPx, world, excludeId) {
    if (!world?.entities || !combat) return false;
    const side = sideOf(entity);
    const tileSize = tileSizeOf(world, null);
    const alertRadius = ai?.alertRadius ?? 8 * tileSize;
    const postCap = Math.min(maxLeashPx + combat.range, alertRadius + combat.range);
    const canSeeFn = typeof world.canSeeEntity === "function" ? world.canSeeEntity.bind(world) : null;

    for (const other of world.entities) {
        if (!other || !other.active || other.destroyed || other.id === excludeId) continue;
        if (!areSidesEnemies(side, sideOf(other), world)) continue;
        const hp = other.getComponent(HealthComponent);
        if (!hp || hp.isDead) continue;
        const oPos = other.getComponent(TransformComponent);
        if (!oPos) continue;
        if (canSeeFn && !canSeeFn(side, other)) continue;
        if (hitOn(combat, other) <= 0) continue;
        const dUnit = distanceToEdge(pos.x, pos.y, { x: oPos.x, y: oPos.y, ...halfSize(other) });
        if (dUnit > alertRadius) continue;
        if (Number.isFinite(postCap)) {
            const dPost = distanceToEdge(postX, postY, { x: oPos.x, y: oPos.y, ...halfSize(other) });
            if (dPost > postCap) continue;
        }
        return true;
    }
    return false;
}

function isBusyWithOrderOrRetreat(entity, simTimeMs) {
    if (isUnitPanicking(entity, simTimeMs)) return true;
    if (entity.getComponent("MobileMineComponent")?.unpacked) return true;
    const move = entity.getComponent(MovementComponent);
    if (move?.makingWay) return true;
    if (isExplicitlyBusy(entity)) return true;
    const combat = entity.getComponent(CombatComponent);
    if (combat?.target?.active) return true;
    if (isUnarmed(entity) && move?.isMoving) return true;
    const unitComp = entity.getComponent(UnitComponent);
    const r = unitComp?.outOfReachReaction;
    if (r?.mode === "backoff" && simTimeMs < (r.untilMs ?? 0) && move?.isMoving) return true;
    return false;
}

function trackUnarmedUnit(world, entity) {
    if (!world || entity.hasComponent(AIComponent)) return;
    if (!world._outOfReachUnarmedIds) world._outOfReachUnarmedIds = new Set();
    world._outOfReachUnarmedIds.add(entity.id);
}

/** True while `entity` should show the overhead Hold sign (U63). */
export function hasHoldSign(entity, simTimeMs = 0) {
    const until = entity?.getComponent?.(UnitComponent)?.holdSignUntilMs ?? 0;
    return until > simTimeMs;
}

/** Clear active reaction (and optionally the Hold sign) on `entity`. */
export function clearOutOfReachReaction(entity, { clearHoldSign = false } = {}) {
    const unitComp = entity?.getComponent?.(UnitComponent);
    if (!unitComp) return;
    unitComp.outOfReachReaction = null;
    if (clearHoldSign) unitComp.holdSignUntilMs = 0;
}

/**
 * Determine whether `unit` can reach any passable tile in range of `attacker`
 * with line of fire inside its own `NavLayer` connected component.
 */
export function hasReachableFiringPosition(unit, attacker, { tileMap, world, nav = null } = {}) {
    const move = unit.getComponent(MovementComponent);
    const combat = unit.getComponent(CombatComponent);
    const uPos = unit.getComponent(TransformComponent);
    const aPos = attacker.getComponent(TransformComponent);
    if (!move || !combat || !uPos || !aPos) return false;
    if (!tileMap || move.movementClass === "air") return true;

    const tileSize = tileSizeOf(world, tileMap);
    const navMap = nav || resolveNavMap(world, tileMap);
    const layer = navMap?.layer(move.movementClass || "tracked", move.navWidth || 1) ?? null;
    const unitComp = getNavComponent(layer, uPos.x, uPos.y, tileSize, 2);
    if (!layer || unitComp < 0) return true;

    const aBounds = { x: aPos.x, y: aPos.y, ...halfSize(attacker) };
    const unitType = unit.getComponent(UnitComponent)?.unitType ?? null;
    const indirect = weaponTrajectory(combat.weapon, unitType) === TRAJECTORIES.BALLISTIC;
    const obsLookup = indirect ? null : getWorldObstacleLookup(world, tileMap, tileSize);

    const aTx = Math.floor(aPos.x / tileSize);
    const aTy = Math.floor(aPos.y / tileSize);
    const maxR = Math.min(
        MAX_SAMPLE_RADIUS_TILES,
        Math.ceil((combat.range + Math.max(aBounds.halfW, aBounds.halfH)) / tileSize)
    );
    const minRange = Math.max(0, combat.minRange || 0);

    for (let dy = -maxR; dy <= maxR; dy++) {
        for (let dx = -maxR; dx <= maxR; dx++) {
            const tx = aTx + dx;
            const ty = aTy + dy;
            if (!isTileUsableForUnit(tileMap, layer, unitComp, tx, ty, move.movementClass || "tracked")) continue;
            const cx = (tx + 0.5) * tileSize;
            const cy = (ty + 0.5) * tileSize;
            const edgeDist = distanceToEdge(cx, cy, aBounds);
            if (edgeDist > combat.range || edgeDist < minRange) continue;
            if (!indirect) {
                const blocked = traceDirectFireObstacle({
                    startX: cx,
                    startY: cy,
                    endX: aPos.x,
                    endY: aPos.y,
                    attacker: unit,
                    target: attacker,
                    tileMap,
                    world,
                    obstacleLookup: obsLookup,
                    checkWoods: false,
                    tileSize
                });
                if (blocked !== null) continue;
            }
            return true;
        }
    }
    return false;
}

function findFriendlyAnchor(world, side, fallbackX, fallbackY) {
    if (!world?.entities) return null;
    let best = null;
    let bestDist = Infinity;
    for (const entity of world.entities) {
        if (!entity?.active || entity.destroyed) continue;
        if (!entity.hasComponent?.(BuildingComponent)) continue;
        if (sideOf(entity) !== side) continue;
        const t = entity.getComponent(TransformComponent);
        if (!t) continue;
        const d = Math.hypot(t.x - fallbackX, t.y - fallbackY);
        if (d < bestDist || (d === bestDist && entity.id < (best?.id ?? Infinity))) {
            bestDist = d;
            best = t;
        }
    }
    return best ? { x: best.x, y: best.y } : null;
}

function chooseUnseenEscapePoint(unit, { hitX, hitY, shotDirX, shotDirY, tileMap, world, nav }) {
    const move = unit.getComponent(MovementComponent);
    const uPos = unit.getComponent(TransformComponent);
    if (!move || !uPos) return null;
    const tileSize = tileSizeOf(world, tileMap);
    const side = sideOf(unit);
    const home = findFriendlyAnchor(world, side, uPos.x, uPos.y);

    // Base escape direction: along the incoming shot vector (away from the unseen shooter's side),
    // never toward -shotDir. If shotDir is missing, head toward nearest friendly building or away from hitX/Y.
    let dirX = shotDirX;
    let dirY = shotDirY;
    if (!(Math.hypot(dirX, dirY) > 0.01)) {
        if (home && Math.hypot(home.x - uPos.x, home.y - uPos.y) > tileSize) {
            const hl = Math.hypot(home.x - uPos.x, home.y - uPos.y);
            dirX = (home.x - uPos.x) / hl;
            dirY = (home.y - uPos.y) / hl;
        } else {
            const dl = Math.hypot(uPos.x - hitX, uPos.y - hitY) || 1;
            dirX = uPos.x === hitX && uPos.y === hitY ? 1 : (uPos.x - hitX) / dl;
            dirY = uPos.x === hitX && uPos.y === hitY ? 0 : (uPos.y - hitY) / dl;
        }
    }
    const baseAngle = Math.atan2(dirY, dirX);
    const hasShotDir = Math.hypot(shotDirX, shotDirY) > 0.01;

    if (!tileMap || move.movementClass === "air") {
        return {
            x: uPos.x + Math.cos(baseAngle) * UNSEEN_ESCAPE_MIN_TILES * tileSize,
            y: uPos.y + Math.sin(baseAngle) * UNSEEN_ESCAPE_MIN_TILES * tileSize
        };
    }

    const layer = nav?.layer(move.movementClass || "tracked", move.navWidth || 1) ?? null;
    const unitComp = getNavComponent(layer, uPos.x, uPos.y, tileSize, 2);
    const turnAngles = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.35, -1.35];
    const radii = [UNSEEN_ESCAPE_MIN_TILES, 7, UNSEEN_ESCAPE_MAX_TILES, 5];

    let best = null;
    let bestScore = Infinity;
    for (const r of radii) {
        for (const turn of turnAngles) {
            const angle = baseAngle + turn;
            const cx = uPos.x + Math.cos(angle) * r * tileSize;
            const cy = uPos.y + Math.sin(angle) * r * tileSize;
            const tx = Math.floor(cx / tileSize);
            const ty = Math.floor(cy / tileSize);
            if (!isTileUsableForUnit(tileMap, layer, unitComp, tx, ty, move.movementClass || "tracked")) continue;
            const wx = (tx + 0.5) * tileSize;
            const wy = (ty + 0.5) * tileSize;
            // Never step back into the half-plane toward where the unseen shot came from.
            if (hasShotDir && ((wx - hitX) * shotDirX + (wy - hitY) * shotDirY) < -tileSize * 0.25) continue;
            const awayFromHit = Math.hypot(wx - hitX, wy - hitY) / tileSize;
            let score = Math.abs(turn) * 10 + Math.abs(r - UNSEEN_ESCAPE_MIN_TILES) * 1.5;
            if (awayFromHit < 5) score += (5 - awayFromHit) * 20;
            if (home) {
                score += Math.hypot(wx - home.x, wy - home.y) / (tileSize * 12);
            }
            if (score < bestScore) {
                bestScore = score;
                best = { x: wx, y: wy };
            }
        }
    }
    return best;
}

function chooseVisibleBackoffPoint(unit, attacker, { tileMap, world, nav }) {
    const move = unit.getComponent(MovementComponent);
    const uPos = unit.getComponent(TransformComponent);
    const aPos = attacker.getComponent(TransformComponent);
    if (!move || !uPos || !aPos) return null;

    const tileSize = tileSizeOf(world, tileMap);
    const aCombat = attacker.getComponent(CombatComponent);
    const aBounds = { x: aPos.x, y: aPos.y, ...halfSize(attacker) };
    const attackerRange = aCombat?.range ?? 8 * tileSize;
    const safeRange = attackerRange + BACKOFF_MARGIN_TILES * tileSize;

    const awayDx = uPos.x - aPos.x;
    const awayDy = uPos.y - aPos.y;
    const awayLen = Math.hypot(awayDx, awayDy) || 1;
    const baseAngle = Math.atan2(awayDy / awayLen, awayDx / awayLen);

    if (!tileMap || move.movementClass === "air") {
        const currentDist = distanceToEdge(uPos.x, uPos.y, aBounds);
        const step = Math.max(3 * tileSize, safeRange - currentDist + tileSize);
        return {
            x: uPos.x + Math.cos(baseAngle) * step,
            y: uPos.y + Math.sin(baseAngle) * step
        };
    }

    const layer = nav?.layer(move.movementClass || "tracked", move.navWidth || 1) ?? null;
    const unitComp = getNavComponent(layer, uPos.x, uPos.y, tileSize, 2);
    const aUnitType = attacker.getComponent(UnitComponent)?.unitType ?? null;
    const attackerIsDirect = weaponTrajectory(aCombat?.weapon, aUnitType) !== TRAJECTORIES.BALLISTIC
        && move.movementClass !== "air"
        && attacker.getComponent(MovementComponent)?.movementClass !== "air";
    const obsLookup = attackerIsDirect ? getWorldObstacleLookup(world, tileMap, tileSize) : null;

    const currentDist = distanceToEdge(uPos.x, uPos.y, aBounds);
    const neededTiles = Math.max(3, Math.ceil((safeRange - currentDist) / tileSize) + 1);
    const radii = [...new Set([
        Math.min(10, Math.max(2, neededTiles)),
        Math.min(10, Math.max(3, neededTiles + 1)),
        Math.min(12, Math.max(4, neededTiles + 2)),
        3,
        5,
        7,
        9
    ])];
    const turns = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4];

    let bestCover = null;
    let bestCoverDist = Infinity;
    let bestSafe = null;
    let bestSafeDist = Infinity;
    let bestFallback = null;
    let bestFallbackDist = -Infinity;

    for (const r of radii) {
        for (const turn of turns) {
            const angle = baseAngle + turn;
            const cx = uPos.x + Math.cos(angle) * r * tileSize;
            const cy = uPos.y + Math.sin(angle) * r * tileSize;
            const tx = Math.floor(cx / tileSize);
            const ty = Math.floor(cy / tileSize);
            if (!isTileUsableForUnit(tileMap, layer, unitComp, tx, ty, move.movementClass || "tracked")) continue;
            const wx = (tx + 0.5) * tileSize;
            const wy = (ty + 0.5) * tileSize;
            const travel = Math.hypot(wx - uPos.x, wy - uPos.y);
            const dEnemy = distanceToEdge(wx, wy, aBounds);

            if (attackerIsDirect && obsLookup && dEnemy > currentDist) {
                const blocked = traceDirectFireObstacle({
                    startX: aPos.x,
                    startY: aPos.y,
                    endX: wx,
                    endY: wy,
                    attacker,
                    target: unit,
                    tileMap,
                    world,
                    obstacleLookup: obsLookup,
                    checkWoods: false,
                    tileSize
                });
                if (blocked !== null && travel < bestCoverDist) {
                    bestCoverDist = travel;
                    bestCover = { x: wx, y: wy };
                }
            }
            if (dEnemy >= safeRange && travel < bestSafeDist) {
                bestSafeDist = travel;
                bestSafe = { x: wx, y: wy };
            }
            if (dEnemy > bestFallbackDist) {
                bestFallbackDist = dEnemy;
                bestFallback = { x: wx, y: wy };
            }
        }
    }

    return bestCover ?? bestSafe ?? bestFallback;
}

function clampToPostLeash(targetX, targetY, postX, postY, maxLeashPx) {
    if (!Number.isFinite(maxLeashPx)) return { x: targetX, y: targetY };
    const dx = targetX - postX;
    const dy = targetY - postY;
    const d = Math.hypot(dx, dy);
    if (d <= maxLeashPx || d <= 0.001) return { x: targetX, y: targetY };
    return {
        x: postX + (dx / d) * maxLeashPx,
        y: postY + (dy / d) * maxLeashPx
    };
}

function originalPostOf(entity) {
    const unitComp = entity.getComponent(UnitComponent);
    const r = unitComp?.outOfReachReaction;
    if (r && Number.isFinite(r.postX) && Number.isFinite(r.postY)) {
        return { postX: r.postX, postY: r.postY };
    }
    const ai = entity.getComponent(AIComponent);
    if (ai && Number.isFinite(ai.spawnX) && Number.isFinite(ai.spawnY)) {
        return { postX: ai.spawnX, postY: ai.spawnY };
    }
    const t = entity.getComponent(TransformComponent);
    return { postX: t?.x ?? 0, postY: t?.y ?? 0 };
}

function clearProvocation(entity, attackerId) {
    const combat = entity.getComponent(CombatComponent);
    if (!combat) return;
    if (attackerId !== null && attackerId !== undefined) {
        if (combat.lastAttackerId === attackerId) {
            combat.lastAttackerId = null;
            combat.lastAttackedAtMs = 0;
        }
        if (Array.isArray(combat.provokedBy)) {
            combat.provokedBy = combat.provokedBy.filter((e) => e && e.id !== attackerId);
        }
    } else {
        combat.lastAttackerId = null;
        combat.lastAttackedAtMs = 0;
        combat.provokedBy = [];
    }
    if (combat.target && (attackerId === null || attackerId === undefined || combat.target.id === attackerId)) {
        combat.target = null;
    }
}

function startBackoff(world, entity, goal, simTimeMs, { keepPost = false, forgetAttackerId = null } = {}) {
    if (!goal) return false;
    const move = entity.getComponent(MovementComponent);
    const unitComp = entity.getComponent(UnitComponent);
    const ai = entity.getComponent(AIComponent);
    if (!move || !unitComp) return false;

    const prevPost = keepPost && unitComp.outOfReachReaction && Number.isFinite(unitComp.outOfReachReaction.postX)
        ? { postX: unitComp.outOfReachReaction.postX, postY: unitComp.outOfReachReaction.postY }
        : (keepPost && ai ? { postX: ai.spawnX, postY: ai.spawnY } : null);

    unitComp.outOfReachReaction = {
        mode: "backoff",
        goalX: goal.x,
        goalY: goal.y,
        ...(prevPost ? { postX: prevPost.postX, postY: prevPost.postY } : {}),
        startedAtMs: Math.trunc(simTimeMs),
        untilMs: Math.trunc(simTimeMs) + BACKOFF_TIMEOUT_MS
    };
    move.setTarget(goal.x, goal.y);
    if (ai) {
        ai.trailId = null;
        if (ai.behaviorType === "attack") ai.behaviorType = "guard";
        if (!keepPost) ai.setPost({ x: goal.x, y: goal.y });
    }
    if (!keepPost) clearProvocation(entity, forgetAttackerId);
    trackUnarmedUnit(world, entity);
    return true;
}

function reactUnitToOutOfReachFire(unit, {
    world,
    tileMap,
    nav,
    attacker,
    attackerId,
    attackerSide,
    canSee,
    hitX,
    hitY,
    shotDirX,
    shotDirY,
    simTimeMs
}) {
    if (!isAliveUnit(unit)) return false;
    if (isBusyWithOrderOrRetreat(unit, simTimeMs)) return false;

    const unitComp = unit.getComponent(UnitComponent);
    const move = unit.getComponent(MovementComponent);
    const combat = unit.getComponent(CombatComponent);
    const ai = unit.getComponent(AIComponent);
    const uPos = unit.getComponent(TransformComponent);
    const tileSize = tileSizeOf(world, tileMap);
    const stance = stanceOf(unit);

    // Hold: stay put and raise the Hold sign.
    if (stance === STANCES.HOLD) {
        if (move?.isMoving && !ai?.isOnOrders) move.stop();
        unitComp.holdSignUntilMs = Math.trunc(simTimeMs) + HOLD_SIGN_DURATION_MS;
        return true;
    }

    if (!move || !uPos) return false;

    // Called to help against this shooter (WorkDangerSystem), it goes on towards it
    if (ai && ai.helpsAgainst === attackerId && ai.trailId === attackerId) return false;

    // Unseen shooter: move away from the hit location without peeking at the shooter.
    if (!canSee) {
        const goal = chooseUnseenEscapePoint(unit, { hitX, hitY, shotDirX, shotDirY, tileMap, world, nav });
        return startBackoff(world, unit, goal, simTimeMs);
    }

    // Visible shooter: decide between backing off and closing in.
    const aPos = attacker.getComponent(TransformComponent);
    if (!aPos) return false;
    const aCombat = attacker.getComponent(CombatComponent);
    const aBounds = { x: aPos.x, y: aPos.y, ...halfSize(attacker) };
    const attackerRange = aCombat?.range ?? 8 * tileSize;
    const distEdge = distanceToEdge(uPos.x, uPos.y, aBounds);

    // Unarmed, cannot damage target (e.g. tank vs aircraft), or no reachable firing spot (cliff/river).
    const cannotHurt = !combat || hitOn(combat, attacker) <= 0;
    const cannotReach = !cannotHurt && !hasReachableFiringPosition(unit, attacker, { tileMap, world, nav });
    const infantryOutrangedFar = !cannotHurt
        && move.movementClass === "infantry"
        && attackerRange > combat.range + tileSize
        && distEdge > combat.range + INFANTRY_OUTRANGED_GAP_TILES * tileSize;

    if (cannotHurt || cannotReach || infantryOutrangedFar) {
        const goal = chooseVisibleBackoffPoint(unit, attacker, { tileMap, world, nav });
        return startBackoff(world, unit, goal, simTimeMs, { forgetAttackerId: attackerId });
    }

    // Already able to return fire from here.
    if (isInRange(unit, attacker, tileMap) && hasDirectLineOfFire(unit, attacker, { tileMap, world })) {
        recordIncomingFire(unit, attackerId, attackerSide, simTimeMs);
        return true;
    }

    const { postX, postY } = originalPostOf(unit);
    const returnAfter = stance !== STANCES.AGGRESSIVE;
    const maxLeashPx = returnAfter ? GUARD_CLOSE_IN_TILES * tileSize : Infinity;

    // Anti-bait check for GUARD and RETURN_FIRE: if closing 8 tiles from the original post
    // still cannot reach the shooter, do not get lured away (even if AISystem started chasing).
    if (returnAfter) {
        const postDistEdge = distanceToEdge(postX, postY, aBounds);
        if (postDistEdge > maxLeashPx + combat.range) {
            if (distEdge <= attackerRange + tileSize) {
                const goal = chooseVisibleBackoffPoint(unit, attacker, { tileMap, world, nav });
                return startBackoff(world, unit, goal, simTimeMs, { keepPost: true });
            }
            const distFromPost = Math.hypot(uPos.x - postX, uPos.y - postY);
            if (distFromPost > Math.max(16, move.arrivalDistance || 5)) {
                unitComp.outOfReachReaction = {
                    mode: "return_post",
                    postX,
                    postY,
                    startedAtMs: Math.trunc(simTimeMs),
                    untilMs: Math.trunc(simTimeMs) + RETURN_POST_TIMEOUT_MS
                };
                if (ai) ai.setPost({ x: postX, y: postY });
                move.setTarget(postX, postY);
            }
            return true;
        }
    }

    // Do not hijack a unit that AISystem already sent into an attack on an in-leash enemy it can hurt/reach.
    if (ai?.behaviorType === "attack" && move.isMoving) {
        recordIncomingFire(unit, attackerId, attackerSide, simTimeMs);
        return true;
    }

    // Authorized close-in reaction (also provokes RETURN_FIRE allies within 6 tiles).
    recordIncomingFire(unit, attackerId, attackerSide, simTimeMs);
    const approach = clampToPostLeash(aPos.x, aPos.y, postX, postY, maxLeashPx);
    unitComp.outOfReachReaction = {
        mode: "close_in",
        attackerId: attacker.id,
        postX,
        postY,
        maxLeashPx,
        returnAfter,
        startedAtMs: Math.trunc(simTimeMs),
        untilMs: Math.trunc(simTimeMs) + REACTION_TIMEOUT_MS
    };
    if (ai) {
        ai.behaviorType = "attack";
        ai.setPost({ x: postX, y: postY });
    }
    move.setTarget(approach.x, approach.y);
    return true;
}

/**
 * Notify a hit unit and same-side units within 6 tiles when struck from out of reach.
 */
export function notifyOutOfReachHit({
    world,
    tileMap = null,
    target,
    attacker = null,
    attackerId = null,
    attackerSide = null,
    hitX = null,
    hitY = null,
    shotVx = null,
    shotVy = null,
    simTimeMs = world?.simTimeMs ?? 0
} = {}) {
    if (!world || !hasActiveAISystem(world) || !isAliveUnit(target)) return false;
    if (isStepping(target)) return false; // its team has found it a place against this enemy (U53)
    const targetSide = sideOf(target);
    if (!targetSide || !attackerSide || !areSidesEnemies(attackerSide, targetSide, world)) return false;

    const resolvedAttacker = attacker?.active && !attacker.destroyed
        ? attacker
        : (Number.isInteger(attackerId) ? world.getEntityById?.(attackerId) : null);
    // Ignore post-mortem in-flight shells from an attacker that is already dead (live hidden shooters stay active).
    if (!resolvedAttacker || !resolvedAttacker.active || resolvedAttacker.destroyed || resolvedAttacker.getComponent(HealthComponent)?.isDead) {
        return false;
    }
    const resolvedAttackerId = resolvedAttacker.id;
    const resolvedTileMap = resolveTileMap(world, tileMap);
    const tileSize = tileSizeOf(world, resolvedTileMap);

    const canSee = typeof world.canSeeEntity === "function"
        ? world.canSeeEntity(targetSide, resolvedAttacker)
        : true;

    const tPos = target.getComponent(TransformComponent);
    const targetCombat = target.getComponent(CombatComponent);
    // If the unit can see the shooter and already shoot back from where it stands, this is a normal fight.
    if (
        targetCombat
        && canSee
        && hitOn(targetCombat, resolvedAttacker) > 0
        && isInRange(target, resolvedAttacker, resolvedTileMap)
        && hasDirectLineOfFire(target, resolvedAttacker, { tileMap: resolvedTileMap, world })
    ) {
        return false;
    }

    // Close-quarters ground fire on unarmed/0-damage units is a normal fight, not out-of-reach shelling.
    if (canSee && (!targetCombat || (targetCombat.damage ?? 0) <= 0 || hitOn(targetCombat, resolvedAttacker) <= 0)) {
        const attackerIsAir = resolvedAttacker.getComponent(MovementComponent)?.movementClass === "air";
        const aPos = resolvedAttacker.getComponent(TransformComponent);
        if (!attackerIsAir && aPos) {
            const shotDistPx = distanceToEdge(tPos.x, tPos.y, { x: aPos.x, y: aPos.y, ...halfSize(resolvedAttacker) });
            if (shotDistPx <= MIN_UNARMED_OUT_OF_REACH_TILES * tileSize) {
                return false;
            }
        }
    }

    const impactX = Number.isFinite(hitX) ? hitX : tPos.x;
    const impactY = Number.isFinite(hitY) ? hitY : tPos.y;
    let shotDirX = 0;
    let shotDirY = 0;
    if (Number.isFinite(shotVx) && Number.isFinite(shotVy)) {
        const len = Math.hypot(shotVx, shotVy);
        if (len > 0.001) {
            shotDirX = shotVx / len;
            shotDirY = shotVy / len;
        }
    }

    const nav = resolveNavMap(world, resolvedTileMap);
    const radiusPx = OUT_OF_REACH_ALLY_TILES * tileSize;
    const reactors = [];
    for (const entity of world.entities || []) {
        // How far away it is comes first: that rules out nearly everybody
        const ePos = entity?.getComponent?.(TransformComponent);
        if (!ePos || Math.abs(ePos.x - tPos.x) > radiusPx || Math.abs(ePos.y - tPos.y) > radiusPx) continue;
        if (!isAliveUnit(entity) || sideOf(entity) !== targetSide || isStepping(entity)) continue;
        if (entity === target || Math.hypot(ePos.x - tPos.x, ePos.y - tPos.y) <= radiusPx) reactors.push(entity);
    }
    reactors.sort((a, b) => a.id - b.id);

    let reactedAny = false;
    for (const unit of reactors) {
        if (reactUnitToOutOfReachFire(unit, {
            world,
            tileMap: resolvedTileMap,
            nav,
            attacker: resolvedAttacker,
            attackerId: resolvedAttackerId,
            attackerSide,
            canSee,
            hitX: impactX,
            hitY: impactY,
            shotDirX,
            shotDirY,
            simTimeMs
        })) {
            reactedAny = true;
        }
    }

    if (typeof world.onOutOfReachFire === "function") {
        world.onOutOfReachFire({
            side: targetSide,
            target,
            x: tPos.x,
            y: tPos.y,
            unseen: !canSee,
            attackerId: canSee ? resolvedAttackerId : null,
            simTimeMs: Math.trunc(simTimeMs)
        });
    }

    return reactedAny;
}

/**
 * Advance one unit's active out-of-reach reaction for one AI step.
 * Returns `true` when this reaction owns the unit's movement this step.
 */
export function stepOutOfReachReaction(entity, world) {
    const unitComp = entity?.getComponent?.(UnitComponent);
    const r = unitComp?.outOfReachReaction;
    if (!r) return false;
    if (!entity.active || entity.destroyed) {
        unitComp.outOfReachReaction = null;
        return false;
    }

    const simTimeMs = Math.trunc(world?.simTimeMs ?? 0);
    if (isExplicitlyBusy(entity) || isUnitPanicking(entity, simTimeMs)) {
        unitComp.outOfReachReaction = null;
        return false;
    }

    const move = entity.getComponent(MovementComponent);
    const pos = entity.getComponent(TransformComponent);
    const ai = entity.getComponent(AIComponent);
    const tileMap = resolveTileMap(world, null);
    const tileSize = tileSizeOf(world, tileMap);
    if (!move || !pos) {
        unitComp.outOfReachReaction = null;
        return false;
    }

    if (r.mode === "backoff") {
        const distGoal = Math.hypot(r.goalX - pos.x, r.goalY - pos.y);
        const arrived = distGoal <= tileSize * 0.6;
        const stalled = !move.isMoving && simTimeMs - (r.startedAtMs ?? 0) > 400;
        if (arrived || stalled || simTimeMs >= (r.untilMs ?? 0)) {
            unitComp.outOfReachReaction = null;
            return false;
        }
        return true;
    }

    if (r.mode === "return_post") {
        const distPost = Math.hypot(r.postX - pos.x, r.postY - pos.y);
        if (distPost <= Math.max(16, move.arrivalDistance || 5) || simTimeMs >= (r.untilMs ?? 0)) {
            if (move.isMoving) move.stop();
            if (ai) {
                ai.setPost({ x: r.postX, y: r.postY });
                ai.behaviorType = "guard";
            }
            unitComp.outOfReachReaction = null;
            return false;
        }
        if (!move.isMoving || move.targetX !== r.postX || move.targetY !== r.postY) {
            move.setTarget(r.postX, r.postY);
        }
        return true;
    }

    if (r.mode === "close_in") {
        const combat = entity.getComponent(CombatComponent);
        const side = sideOf(entity);
        const attacker = world?.getEntityById?.(r.attackerId);
        const aliveAttacker = attacker?.active && !attacker.destroyed && !attacker.getComponent(HealthComponent)?.isDead;
        const canSee = Boolean(aliveAttacker)
            && (typeof world?.canSeeEntity === "function" ? world.canSeeEntity(side, attacker) : true);
        let gone = !aliveAttacker || !canSee || !combat || hitOn(combat, attacker) <= 0 || simTimeMs >= (r.untilMs ?? 0);
        if (!gone && r.returnAfter) {
            const aPos = attacker.getComponent(TransformComponent);
            const aBounds = { x: aPos.x, y: aPos.y, ...halfSize(attacker) };
            if (distanceToEdge(r.postX, r.postY, aBounds) > r.maxLeashPx + combat.range) {
                gone = true;
            }
        }
        if (gone) {
            if (
                r.returnAfter
                && hasOtherVisibleEnemyInFight(entity, combat, ai, pos, r.postX, r.postY, r.maxLeashPx, world, r.attackerId)
            ) {
                if (ai) ai.setPost({ x: r.postX, y: r.postY });
                unitComp.outOfReachReaction = null;
                return false;
            }
            if (r.returnAfter) {
                unitComp.outOfReachReaction = {
                    mode: "return_post",
                    postX: r.postX,
                    postY: r.postY,
                    startedAtMs: simTimeMs,
                    untilMs: simTimeMs + RETURN_POST_TIMEOUT_MS
                };
                if (ai) {
                    ai.setPost({ x: r.postX, y: r.postY });
                    ai.behaviorType = "guard";
                }
                move.setTarget(r.postX, r.postY);
                return true;
            }
            if (ai) {
                ai.setPost(pos);
                ai.behaviorType = "guard";
            }
            unitComp.outOfReachReaction = null;
            return false;
        }

        if (isInRange(entity, attacker, tileMap) && hasDirectLineOfFire(entity, attacker, { tileMap, world })) {
            if (move.isMoving) move.stop();
        } else if (!combat.repositioning) {
            const aPos = attacker.getComponent(TransformComponent);
            const approach = clampToPostLeash(aPos.x, aPos.y, r.postX, r.postY, r.maxLeashPx);
            if (!move.isMoving || Math.hypot((move.targetX ?? 0) - approach.x, (move.targetY ?? 0) - approach.y) > tileSize * 0.5) {
                move.setTarget(approach.x, approach.y);
            }
        }
        return true;
    }

    unitComp.outOfReachReaction = null;
    return false;
}

/** Step active reactions for unarmed units (which lack `AIComponent`). */
export function stepUnarmedOutOfReachReactions(world) {
    const ids = world?._outOfReachUnarmedIds;
    if (!ids || ids.size === 0) return;
    for (const id of [...ids]) {
        const entity = world.getEntityById?.(id);
        if (!entity || !entity.active || entity.destroyed || !stepOutOfReachReaction(entity, world)) {
            ids.delete(id);
        }
    }
}
