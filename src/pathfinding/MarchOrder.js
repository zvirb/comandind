/**
 * Deterministic combined-arms march coordinator (U36):
 * - Computes default max march length from unit footprints
 * - Detects roads, bridges, and narrow gaps vs open ground along routes
 * - Threads groups into 1- or 2-abreast columns through narrow corridors and
 *   fans them back out into echelons in open ground
 * - Regulates group pace to the slowest member (with echelon catch-up and hard
 *   max-length cohesion) until enemy contact or a double-right-click fast order
 *
 * Pure deterministic logic: zero PIXI, DOM, timers, or Math.random.
 */

import { CombatComponent, MovementComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { areEnemies } from "../ecs/combat/targeting.js";
import { isLandedInField } from "../ecs/air/fieldLanding.js";
import { FuelComponent } from "../ecs/supply/fuel.js";
import { TERRAIN } from "../map/TileMap.js";

/** Planes wait for the last of their group by flying this share of its pace, for they can't stop in the air. */
const SLOWEST_IN_THE_AIR = 0.5;
const DEFAULT_INFANTRY_FOOTPRINT = 0.55;
const DEFAULT_VEHICLE_FOOTPRINT = 1.05;
const GUIDE_INTERVAL_TILES = 5;
const END_MARGIN_TILES = 4.5;
const MIN_SHAPED_ROUTE_TILES = 7;
const ENEMY_CELL_PX = 256;

/** Default maximum front-to-back march length in pixels from unit footprints. */
export function defaultMaxMarchLengthPx(units = [], tileSize = 48) {
    let total = 0;
    for (const u of units) {
        const cls = u.movementClass || "tracked";
        if (cls === "infantry") {
            total += DEFAULT_INFANTRY_FOOTPRINT * tileSize;
        } else {
            total += Math.max(1, Math.floor(Number(u.navWidth) || 1)) * DEFAULT_VEHICLE_FOOTPRINT * tileSize;
        }
    }
    return Math.max(6 * tileSize, Math.ceil(total * 0.55) + 4 * tileSize);
}

/** Measure lateral passable clearance and road/bridge terrain at world point `(wx, wy)` along march dir `(ux, uy)`. */
export function corridorProfileAt(tileMap, wx, wy, ux, uy, movementClass = "tracked", maxScan = 5) {
    if (!tileMap || !tileMap.tileSize) {
        return { mode: "open", clearTiles: maxScan * 2 + 1, freeLeft: maxScan, freeRight: maxScan, onRoad: false, isBridge: false };
    }
    const ts = tileMap.tileSize;
    const tx = Math.max(0, Math.min(tileMap.width - 1, Math.floor(wx / ts)));
    const ty = Math.max(0, Math.min(tileMap.height - 1, Math.floor(wy / ts)));
    const cls = movementClass === "ground" ? "tracked" : (movementClass || "tracked");
    const terrain = typeof tileMap.getTerrain === "function"
        ? tileMap.getTerrain(tx, ty)
        : (tileMap.terrain ? tileMap.terrain[ty * tileMap.width + tx] : TERRAIN.GROUND);
    const onRoad = terrain === TERRAIN.ROAD;
    const isBridge = terrain === TERRAIN.BRIDGE;

    // Perpendicular right vector (-uy, ux)
    const rx = -uy;
    const ry = ux;
    const scanSide = (sign) => {
        let count = 0;
        for (let step = 1; step <= maxScan; step++) {
            const sx = Math.floor((wx + rx * sign * step * ts) / ts);
            const sy = Math.floor((wy + ry * sign * step * ts) / ts);
            if (sx < 0 || sy < 0 || sx >= tileMap.width || sy >= tileMap.height) break;
            if (typeof tileMap.isPassable === "function" && !tileMap.isPassable(sx, sy, cls)) break;
            count++;
        }
        return count;
    };

    const freeLeft = scanSide(-1);
    const freeRight = scanSide(1);
    const clearTiles = 1 + freeLeft + freeRight;
    const mode = (isBridge || onRoad || clearTiles <= 4) ? "column" : "open";
    return { mode, clearTiles, freeLeft, freeRight, onRoad, isBridge };
}

function isOnNarrowBridge(tileMap, x, y, movementClass = "tracked") {
    if (!tileMap || !tileMap.tileSize) return false;
    const ts = tileMap.tileSize;
    const tx = Math.max(0, Math.min(tileMap.width - 1, Math.floor(x / ts)));
    const ty = Math.max(0, Math.min(tileMap.height - 1, Math.floor(y / ts)));
    const terrain = typeof tileMap.getTerrain === "function"
        ? tileMap.getTerrain(tx, ty)
        : (tileMap.terrain ? tileMap.terrain[ty * tileMap.width + tx] : TERRAIN.GROUND);
    if (terrain !== TERRAIN.BRIDGE) return false;
    const profile = corridorProfileAt(tileMap, x, y, 1, 0, movementClass, 3);
    return profile.clearTiles <= 2;
}

/**
 * Shape a unit's routed spine into column/open guide waypoints so combined-arms
 * groups narrow on roads/bridges/gaps and fan out again in open terrain.
 */
export function shapeMarchRoute(spinePoints, slot, group, tileMap, canDriveFn) {
    if (
        !Array.isArray(spinePoints)
        || spinePoints.length === 0
        || !slot
        || !group
        || group.released
        || group.size < 4
        || !tileMap
        || !tileMap.tileSize
    ) {
        return spinePoints;
    }

    const ts = tileMap.tileSize;
    const movementClass = slot.movementClass || "tracked";
    const navWidth = Math.max(1, Math.floor(Number(slot.navWidth) || 1));
    if (movementClass === "air") return spinePoints;

    // Total spine length
    let totalLen = 0;
    for (let i = 1; i < spinePoints.length; i++) {
        totalLen += Math.hypot(spinePoints[i].x - spinePoints[i - 1].x, spinePoints[i].y - spinePoints[i - 1].y);
    }
    if (totalLen < MIN_SHAPED_ROUTE_TILES * ts) return spinePoints;

    const interval = GUIDE_INTERVAL_TILES * ts;
    const endStop = Math.max(interval, totalLen - END_MARGIN_TILES * ts);
    const out = [];
    let nextSample = interval;
    let walked = 0;
    let prevAccepted = spinePoints[0];

    for (let i = 0; i < spinePoints.length - 1; i++) {
        const a = spinePoints[i];
        const b = spinePoints[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const segLen = Math.hypot(dx, dy);
        out.push(a); // also the first: it is a corner to go round, not where the unit stands

        if (segLen > 1) {
            const ux = dx / segLen;
            const uy = dy / segLen;
            const rx = -uy;
            const ry = ux;

            while (nextSample <= walked + segLen && nextSample <= endStop) {
                const t = (nextSample - walked) / segLen;
                const sx = a.x + dx * t;
                const sy = a.y + dy * t;
                const profile = corridorProfileAt(tileMap, sx, sy, ux, uy, movementClass, 5);
                if (navWidth >= 2) {
                    const lookDist = Math.min(segLen - (nextSample - walked), interval);
                    const lx = sx + ux * Math.max(0, lookDist);
                    const ly = sy + uy * Math.max(0, lookDist);
                    const ahead = lookDist > 0 ? corridorProfileAt(tileMap, lx, ly, ux, uy, movementClass, 5) : profile;
                    if (
                        profile.mode === "column"
                        || profile.clearTiles <= navWidth + 2
                        || ahead.isBridge
                        || ahead.clearTiles <= navWidth + 2
                    ) {
                        nextSample += interval;
                        continue;
                    }
                }
                let latOffset = 0;
                const halfW = navWidth * 0.5;
                if (profile.mode === "column") {
                    if (profile.clearTiles > 2 && navWidth < 2) {
                        const side = (slot.columnIndex % 2 === 0) ? -1 : 1;
                        latOffset = side * Math.min(0.45 * ts, (profile.clearTiles - 1) * ts * 0.25);
                    }
                } else {
                    const maxLeft = Math.max(0, (profile.freeLeft - halfW) * ts * 0.8);
                    const maxRight = Math.max(0, (profile.freeRight - halfW) * ts * 0.8);
                    latOffset = Math.max(-maxLeft, Math.min(maxRight, Number(slot.localRight) || 0));
                }
                // Keep offset relative to corridor centerline
                const centerShift = ((profile.freeRight - profile.freeLeft) * 0.5) * ts;
                const clampedLat = profile.mode === "column"
                    ? centerShift + latOffset
                    : latOffset;
                const guide = { x: sx + rx * clampedLat, y: sy + ry * clampedLat, guide: true };
                if (
                    Math.hypot(guide.x - a.x, guide.y - a.y) > ts * 0.75
                    && Math.hypot(b.x - guide.x, b.y - guide.y) > ts * 0.75
                    && (typeof canDriveFn !== "function" || (canDriveFn(prevAccepted, guide) && canDriveFn(guide, b)))
                ) {
                    out.push(guide);
                    prevAccepted = guide;
                }
                nextSample += interval;
            }
        }
        walked += segLen;
        prevAccepted = b;
    }

    const finalPoint = spinePoints[spinePoints.length - 1];
    out.push(finalPoint);
    return out;
}

const ownerKey = (unit) => `${unit.playerId ?? unit.faction}|${unit.team ?? ""}`;
const cellKey = (cx, cy) => cx * 65536 + cy;

/** All units by owner and then by square of the map, for quick contact checks. */
function buildEnemyCells(world) {
    const sides = new Map();
    if (!world?.entities) return sides;
    for (const entity of world.entities) {
        if (!entity.active || entity.destroyed) continue;
        const unit = entity.getComponent(UnitComponent);
        if (!unit) continue;
        const transform = entity.getComponent(TransformComponent);
        if (!transform) continue;
        // Whoever has the same owner and team is an enemy of the same others
        const owner = ownerKey(unit);
        let side = sides.get(owner);
        if (!side) sides.set(owner, side = { anyone: entity, enemyOf: new Map(), cells: new Map() });
        const key = cellKey(Math.floor(transform.x / ENEMY_CELL_PX), Math.floor(transform.y / ENEMY_CELL_PX));
        const bucket = side.cells.get(key);
        if (bucket) bucket.push(transform);
        else side.cells.set(key, [transform]);
    }
    return sides;
}

function hasNearbyEnemy(entity, transform, combat, unit, sides, tileSize) {
    if (combat?.target?.active && areEnemies(entity, combat.target)) return true;
    if (!sides || sides.size === 0 || !unit?.faction) return false;
    const detectPx = Math.max(combat?.range || 0, (unit.sight || 6) * tileSize);
    if (detectPx <= 0) return false;
    const detectSq = detectPx * detectPx;
    const rCells = Math.ceil(detectPx / ENEMY_CELL_PX);
    const cx = Math.floor(transform.x / ENEMY_CELL_PX);
    const cy = Math.floor(transform.y / ENEMY_CELL_PX);
    const own = ownerKey(unit);
    for (const [owner, side] of sides) {
        if (owner === own) continue;
        let isEnemy = side.enemyOf.get(own);
        if (isEnemy === undefined) side.enemyOf.set(own, isEnemy = areEnemies(entity, side.anyone));
        if (!isEnemy) continue;
        for (let dy = -rCells; dy <= rCells; dy++) {
            for (let dx = -rCells; dx <= rCells; dx++) {
                const bucket = side.cells.get(cellKey(cx + dx, cy + dy));
                if (bucket?.some(({ x, y }) => (x - transform.x) ** 2 + (y - transform.y) ** 2 <= detectSq)) return true;
            }
        }
    }
    return false;
}

/** How far a unit still has to go along its way, in pixels. */
export function remainingDistance(movement, transform) {
    const { path, pathIndex } = movement;
    if (!Array.isArray(path) || pathIndex >= path.length) return 0;
    let rem = 0;
    let x = transform.x;
    let y = transform.y;
    for (let i = pathIndex; i < path.length; i++) {
        rem += Math.hypot(path[i].x - x, path[i].y - y);
        x = path[i].x;
        y = path[i].y;
    }
    return rem;
}

/** Seconds for which a group doesn't stop for its last ones after one of them got stuck behind its leaders. */
const LOOSE_TIME = 8;
/** Its leaders drive on at least at this share of the group's pace meanwhile. */
const LOOSE_PACE = 0.7;
/** Tiles from someone in a knot at which the leaders no longer have to make room for it. */
const FAR_AHEAD = 16;
/** Seconds after which it goes on without someone who is stuck. That one follows when it can. */
const LEAVE_BEHIND = 30;

/**
 * Per-tick march pace, echelon spacing, enemy contact release, and max-length
 * cohesion controller. Zero cost when `groups.size === 0`.
 */
export function updateMarchGroups(groups, plans, world, tileMap, knots = null) {
    if (!groups || groups.size === 0 || !world) return;
    const ts = tileMap?.tileSize || 48;
    const hasSpeedMult = typeof world.getSpeedMultiplier === "function";

    let enemyCells = null;
    for (const [groupId, group] of groups) {
        const activeMembers = [];
        let movingCount = 0;
        let hasLivePlan = false;

        for (let i = 0; i < group.memberIds.length; i++) {
            const id = group.memberIds[i];
            const plan = plans.get(id);
            if (!plan || plan.group?.id !== groupId) continue;
            hasLivePlan = true;
            const entity = world.getEntityById(id);
            if (!entity || !entity.active || entity.destroyed) continue;
            const movement = entity.getComponent(MovementComponent);
            const transform = entity.getComponent(TransformComponent);
            if (!movement || !transform) continue;
            if (!movement.isMoving) continue;
            movingCount++;
            const isOnAirfield = entity.getComponent(FuelComponent)?.flight?.isHeld === true || isLandedInField(entity); // it waits for the runway, or for its rotors
            if (movement.teamHold || movement.teamFree || plan.pass || isOnAirfield) { // nobody waits for those who stand, nor they for the others
                plan.speedCap = null;
                continue;
            }
            const ownSpeed = hasSpeedMult
                ? movement.speed * world.getSpeedMultiplier(entity, movement, transform)
                : movement.speed;
            if (ownSpeed <= 0) continue;
            activeMembers.push({ entity, plan, movement, transform, ownSpeed });
        }

        if (!hasLivePlan || movingCount === 0) {
            groups.delete(groupId);
            continue;
        }

        if (group.released) {
            for (const m of activeMembers) m.plan.speedCap = null;
            continue;
        }

        // Release cohesion immediately when any member detects or engages an enemy
        if (activeMembers.length > 0 && world.entities) {
            if (!enemyCells) enemyCells = buildEnemyCells(world);
            for (const m of activeMembers) {
                const combat = m.entity.getComponent(CombatComponent);
                const unit = m.entity.getComponent(UnitComponent);
                if (hasNearbyEnemy(m.entity, m.transform, combat, unit, enemyCells, ts)) {
                    group.released = true;
                    break;
                }
            }
        }
        if (group.released) {
            for (const m of activeMembers) m.plan.speedCap = null;
            continue;
        }

        // A leader must not wait for the ones behind while it is in their way itself
        const waits = (m) => m.plan.speedCap !== null && m.plan.speedCap < m.ownSpeed * 0.5;
        const inKnot = knots ? activeMembers.filter((m) => knots.has(m.entity.id)) : [];
        if (knots) {
            const isInKnot = inKnot.length > 0;
            if (isInKnot || activeMembers.some((m) => {
                const blocker = knots.blockerOf(m.entity.id);
                return blocker !== null && !waits(m) && activeMembers.some((other) => other.entity.id === blocker && waits(other));
            })) {
                group.looseUntil = knots.clock + LOOSE_TIME;
                group.loosePace = isInKnot ? 1 : LOOSE_PACE; // others wait for a knot to clear
            }
        }
        const together = knots
            ? activeMembers.filter((m) => waits(m) || knots.stuckFor(m.entity.id) < LEAVE_BEHIND)
            : activeMembers;
        if (together.length < activeMembers.length || together.length <= 1) {
            for (const m of activeMembers) m.plan.speedCap = null;
        }
        if (together.length <= 1) continue;

        let paceSpeed = Infinity;
        let maxRem = 0;
        let sumRem = 0;
        let minProj = Infinity;
        let maxProj = -Infinity;

        for (const m of together) {
            if (m.ownSpeed < paceSpeed) paceSpeed = m.ownSpeed;
            const rem = remainingDistance(m.movement, m.transform);
            const proj = (m.transform.x - group.originX) * group.marchDirX
                + (m.transform.y - group.originY) * group.marchDirY;
            m.rem = rem;
            m.proj = proj;
            if (rem > maxRem) maxRem = rem;
            sumRem += rem;
            if (proj < minProj) minProj = proj;
            if (proj > maxProj) maxProj = proj;
        }
        const meanRem = sumRem / together.length;
        const maxLengthPx = group.maxLengthPx || Infinity;
        const hardSpan = Math.max(2 * ts, maxLengthPx - 1.5 * ts);
        const softSpan = hardSpan * 0.65;
        // Loose, but not so loose that the group gets longer than it may, unless a knot has to clear
        const isLoose = knots !== null && knots.clock < group.looseUntil && (inKnot.length > 0
            || maxProj - minProj < Math.max(hardSpan, FAR_AHEAD * ts));
        const loosePace = isLoose ? paceSpeed * group.loosePace : 0;

        for (const m of together) {
            let cap = paceSpeed;
            if ((group.hasEchelons || m.movement.teamBack !== null) && m.plan.slot) {
                const leadScale = Math.min(1, meanRem / (6 * ts));
                const desiredLead = (-Number(m.movement.teamBack ?? m.plan.slot.localBack) || 0) * leadScale;
                const currentLead = meanRem - m.rem;
                const error = currentLead - desiredLead;
                if (error < -0.5 * ts) {
                    // Behind assigned echelon: accelerate up to 1.45x paceSpeed (bounded by own max speed)
                    cap = Math.min(m.ownSpeed, paceSpeed * Math.min(1.45, 1 + (-error) / (4 * ts)));
                } else if (error > 0.5 * ts) {
                    // Ahead of assigned echelon: slow toward 0.45x paceSpeed
                    cap = Math.max(paceSpeed * 0.45, paceSpeed * Math.max(0.45, 1 - error / (5 * ts)));
                }
            }

            if (Number.isFinite(maxLengthPx)) {
                const ahead = Math.max(maxRem - m.rem, m.proj - minProj);
                if (ahead > softSpan) {
                    const ratio = Math.min(1, (ahead - softSpan) / Math.max(1, hardSpan - softSpan));
                    const spanCap = paceSpeed * (1 - ratio);
                    const onTightBridge = isOnNarrowBridge(tileMap, m.transform.x, m.transform.y, m.movement.movementClass);
                    if (onTightBridge && ahead < maxLengthPx - 0.6 * ts) {
                        cap = Math.min(cap, Math.max(spanCap, paceSpeed * 0.25));
                    } else {
                        cap = Math.min(cap, spanCap);
                    }
                }
            }
            // Once the group is as long as it may be, whoever is far ahead of the last one in a knot waits for it
            const isFarAhead = maxProj - minProj >= hardSpan
                && inKnot.some((k) => Math.hypot(k.transform.x - m.transform.x, k.transform.y - m.transform.y) > FAR_AHEAD * ts);
            const slowest = m.movement.movementClass === "air" ? paceSpeed * SLOWEST_IN_THE_AIR : isFarAhead ? 0 : loosePace;
            // The one with the longest way to go never waits. Where the way bends, it can be in front of the
            // others as the crow flies, and then each of them would wait for another one for good
            const isLast = m.rem === maxRem;
            m.plan.speedCap = Math.min(m.ownSpeed, isLast ? Math.max(paceSpeed, cap) : Math.max(slowest, cap));
        }
    }
}
