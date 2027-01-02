/**
 * Pure deterministic panic helpers for EM04 (`docs/gameplay/unit-emotions.md`,
 * section 3). No DOM, PIXI, wall-clock timers, Math.random, or Math.pow.
 */
import {
    AIComponent,
    BuildingComponent,
    CommandComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { HarvesterComponent } from "../ResourceComponents.js";
import { AircraftComponent } from "../air/AirUnits.js";
import { sideOf } from "../combat/targeting.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { DEFAULT_EMOTION_RULES } from "./emotionDefaults.js";
import { EmotionComponent } from "./EmotionComponent.js";

const ORDER_TYPES_DEFERRED_IN_PANIC = new Set([
    "move",
    "attack",
    "stop",
    "guard",
    "patrol",
    "harvest",
    "refuel",
    "deploy"
]);

const FALLBACK_DIST_TILES = Object.freeze([6, 4, 2, 1]);
const FALLBACK_ANGLES = Object.freeze([0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35]);

function getEmotion(entity) {
    return entity?.getComponent?.(EmotionComponent) ?? entity?.getComponent?.("EmotionComponent") ?? null;
}

/** True while `entity` is currently in panic at `simTimeMs`. */
export function isUnitPanicking(entity, simTimeMs = 0) {
    const em = getEmotion(entity);
    return Boolean(em && em.panickingUntilMs > Math.trunc(Number(simTimeMs) || 0));
}

/** True while `entity` is actively fleeing (panicking and not cornered). */
export function isUnitFleeingInPanic(entity, simTimeMs = 0) {
    const em = getEmotion(entity);
    return Boolean(em && em.panickingUntilMs > Math.trunc(Number(simTimeMs) || 0) && !em.cornered);
}

/** True if `commandType` is a movement/action order deferred while panicking. */
export function isOrderDeferredInPanic(commandType) {
    return ORDER_TYPES_DEFERRED_IN_PANIC.has(commandType);
}

/** Build a canonical single-entity saved order to execute upon panic recovery. */
export function buildSavedUnitOrder(type, payload = {}, entityId) {
    const p = payload && typeof payload === "object" ? payload : {};
    const ids = [entityId];
    switch (type) {
    case "move":
        return {
            type: "move",
            payload: {
                entityIds: ids,
                x: p.x,
                y: p.y,
                queued: false,
                ...(p.formation ? { formation: p.formation } : {})
            }
        };
    case "attack": {
        const out = { entityIds: ids, queued: false };
        if (p.targetId !== undefined && p.targetId !== null) out.targetId = p.targetId;
        if (p.x !== undefined) out.x = p.x;
        if (p.y !== undefined) out.y = p.y;
        if (p.hunt) out.hunt = true;
        if (p.places) out.places = p.places;
        return { type: "attack", payload: out };
    }
    case "stop":
    case "refuel":
        return { type, payload: { entityIds: ids } };
    case "guard": {
        const out = { entityIds: ids, queued: false };
        if (p.x !== undefined) out.x = p.x;
        if (p.y !== undefined) out.y = p.y;
        if (p.places) out.places = p.places;
        return { type: "guard", payload: out };
    }
    case "convoy":
    case "scout":
        return p.groupId ? { type, payload: { entityIds: ids, groupId: p.groupId } } : null;
    case "patrol":
        return {
            type: "patrol",
            payload: { entityIds: ids, x: p.x, y: p.y, queued: false, ...(p.places ? { places: p.places } : {}) }
        };
    case "harvest": {
        const out = { entityIds: ids, queued: false };
        if (p.targetId !== undefined && p.targetId !== null) out.targetId = p.targetId;
        if (p.x !== undefined) out.x = p.x;
        if (p.y !== undefined) out.y = p.y;
        return { type: "harvest", payload: out };
    }
    case "deploy":
        return {
            type: "deploy",
            payload: {
                entityIds: ids,
                deployed: p.deployed === undefined ? true : Boolean(p.deployed)
            }
        };
    default:
        return null;
    }
}

/** All places of a patrol with three or more, as they were laid: a round ends on its first one (U84). */
function laidPatrol(entity) {
    const ai = entity.getComponent(AIComponent);
    if (!(ai?.patrolLegs?.length > 2)) return undefined;
    return (ai.patrolIsOpen ? ai.patrolLegs : [...ai.patrolLegs, ai.patrolLegs[0]]).map(({ x, y }) => ({ x, y }));
}

/** Snapshot a unit's current `CommandComponent` order before entering panic. */
export function snapshotCurrentOrder(entity) {
    const cmd = entity?.getComponent?.(CommandComponent);
    if (!cmd || !cmd.currentCommand) return null;
    const t = cmd.commandTarget && typeof cmd.commandTarget === "object" ? cmd.commandTarget : {};
    switch (cmd.currentCommand) {
    case "move":
        if (!Number.isFinite(t.x) || !Number.isFinite(t.y)) return null;
        return buildSavedUnitOrder("move", { x: t.x, y: t.y }, entity.id);
    case "attack":
        if (t.targetId === undefined && !(Number.isFinite(t.x) && Number.isFinite(t.y))) return null;
        return buildSavedUnitOrder("attack", t, entity.id);
    case "guard":
        return buildSavedUnitOrder("guard", t, entity.id);
    case "patrol":
        if (!Number.isFinite(t.x) || !Number.isFinite(t.y)) return null;
        return buildSavedUnitOrder("patrol", { x: t.x, y: t.y, places: laidPatrol(entity) }, entity.id);
    case "harvest":
        if (t.targetId === undefined && !(Number.isFinite(t.x) && Number.isFinite(t.y))) return null;
        return buildSavedUnitOrder("harvest", t, entity.id);
    case "convoy":
    case "scout":
        return buildSavedUnitOrder(cmd.currentCommand, t, entity.id);
    case "refuel":
        return buildSavedUnitOrder("refuel", {}, entity.id);
    case "deploy":
        return buildSavedUnitOrder("deploy", { deployed: t.deployed }, entity.id);
    default:
        return null;
    }
}

/** Human-readable panic status line for the selection panel and debug readout. */
export function formatUnitPanicStatus(entity, simTimeMs = 0) {
    if (!isUnitPanicking(entity, simTimeMs)) return null;
    const em = getEmotion(entity);
    const base = em.cornered
        ? "Panicking (cornered — fighting back)"
        : "Panicking — running for cover";
    if (em.savedOrder?.type) {
        return `${base}, will carry out ${em.savedOrder.type} order when steady`;
    }
    return base;
}

function isPassableAtWorld(wx, wy, tileMap, tileSize, movementClass) {
    if (!tileMap || typeof tileMap.isPassable !== "function") return true;
    const tx = Math.floor(wx / tileSize);
    const ty = Math.floor(wy / tileSize);
    if (!tileMap.inBounds(tx, ty)) return false;
    return tileMap.isPassable(tx, ty, movementClass, { ignoreOccupancy: true });
}

function nearestPassableAroundBuilding(buildingEntity, unitPos, enemyPos, curEnemyDist, tileMap, tileSize, movementClass, requireAway) {
    const bt = buildingEntity.getComponent(TransformComponent);
    const b = buildingEntity.getComponent(BuildingComponent);
    if (!bt || !b) return null;
    const halfW = Math.max(tileSize * 0.5, (b.footprintWidth || tileSize) * 0.5);
    const halfH = Math.max(tileSize * 0.5, (b.footprintHeight || tileSize) * 0.5);
    const minTx = Math.floor((bt.x - halfW) / tileSize) - 1;
    const maxTx = Math.floor((bt.x + halfW - 1) / tileSize) + 1;
    const minTy = Math.floor((bt.y - halfH) / tileSize) - 1;
    const maxTy = Math.floor((bt.y + halfH - 1) / tileSize) + 1;

    let best = null;
    let bestDist = Infinity;

    const consider = (px, py) => {
        if (!isPassableAtWorld(px, py, tileMap, tileSize, movementClass)) return;
        if (requireAway && enemyPos) {
            const dEnemy = Math.hypot(px - enemyPos.x, py - enemyPos.y);
            if (dEnemy <= curEnemyDist + 4) return;
        }
        const dUnit = Math.hypot(px - unitPos.x, py - unitPos.y);
        if (dUnit < bestDist) {
            bestDist = dUnit;
            best = { x: px, y: py };
        }
    };

    if (!tileMap) {
        if (requireAway && enemyPos && Math.hypot(bt.x - enemyPos.x, bt.y - enemyPos.y) <= curEnemyDist + 4) {
            return null;
        }
        return { x: bt.x, y: bt.y };
    }

    for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
            const isRing = tx === minTx || tx === maxTx || ty === minTy || ty === maxTy;
            if (!isRing) continue;
            consider((tx + 0.5) * tileSize, (ty + 0.5) * tileSize);
        }
    }
    return best;
}

function findNearestEnemyPosition(entity, side, tr, world, grid, tileSize) {
    const searchPx = 24 * tileSize;
    if (grid) {
        const found = grid.bestEnemy(side, tr.x, tr.y, searchPx);
        if (found) {
            const et = found.getComponent(TransformComponent);
            if (et) return { x: et.x, y: et.y };
        }
    }
    let bestPos = null;
    let bestDist = Infinity;
    for (const other of world?.entities || []) {
        if (!other || !other.active || other.destroyed || other.id === entity.id) continue;
        const otherSide = sideOf(other);
        if (otherSide === null || otherSide === side) continue;
        const et = other.getComponent(TransformComponent);
        if (!et) continue;
        const d = Math.hypot(et.x - tr.x, et.y - tr.y);
        if (d < bestDist || (d === bestDist && other.id < (bestPos?.id ?? Infinity))) {
            bestDist = d;
            bestPos = { id: other.id, x: et.x, y: et.y };
        }
    }
    return bestPos ? { x: bestPos.x, y: bestPos.y } : null;
}

function findHarvesterSystem(world) {
    for (const sys of world?.systems || []) {
        if (sys && typeof sys.dropWork === "function" && typeof sys.findNearestRefinery === "function") {
            return sys;
        }
    }
    return null;
}

function findNearestFriendlyRefinery(entity, side, tr, world, harvesterSys) {
    if (harvesterSys) {
        const found = harvesterSys.findNearestRefinery(entity);
        if (found) return found;
    }
    let best = null;
    let bestDist = Infinity;
    for (const other of world?.entities || []) {
        if (!other || !other.active || other.destroyed) continue;
        const b = other.getComponent(BuildingComponent);
        const bt = other.getComponent(TransformComponent);
        if (!b || !bt || b.constructing || (b.playerId ?? b.faction) !== side) continue;
        if (!b.isDropoff && b.buildingType !== "refinery" && b.buildingType !== "hq") continue;
        const d = Math.hypot(bt.x - tr.x, bt.y - tr.y);
        if (d < bestDist || (d === bestDist && (!best || other.id < best.id))) {
            bestDist = d;
            best = other;
        }
    }
    return best;
}

/**
 * Resolve where a panicking unit should flee (section 3 of unit-emotions.md):
 * - Aircraft (except off-map support passes) return to their pad.
 * - Harvesters release their dock queue slot and flee to the nearest refinery.
 * - Ground/naval units flee to the nearest friendly building or group of 4 calm
 *   friends within 12 tiles that is farther from the nearest enemy, else step
 *   straight away from the enemy. If no passable tile increases distance from
 *   the enemy, the unit is cornered and fights back.
 */
export function choosePanicDestination(entity, {
    world,
    grid = null,
    tileMap = null,
    rules = DEFAULT_EMOTION_RULES,
    tileSize = DEFAULT_TILE_SIZE,
    simNow = 0
} = {}) {
    const ac = entity.getComponent(AircraftComponent);
    if (ac) {
        if (ac.kind === "support-pass") return { ignore: true };
        return { aircraft: true, cornered: false };
    }

    const tr = entity.getComponent(TransformComponent);
    const movement = entity.getComponent(MovementComponent);
    const unit = entity.getComponent(UnitComponent);
    const side = sideOf(entity);
    if (!tr || side === null) return { x: tr?.x ?? 0, y: tr?.y ?? 0, cornered: true };

    const ts = tileSize || tileMap?.tileSize || DEFAULT_TILE_SIZE;
    const movementClass = movement?.movementClass || "infantry";
    const enemyPos = findNearestEnemyPosition(entity, side, tr, world, grid, ts);
    const curEnemyDist = enemyPos ? Math.hypot(tr.x - enemyPos.x, tr.y - enemyPos.y) : 0;

    // Harvesters give up dock/field reservations and flee to their friendly refinery.
    const harvester = entity.getComponent(HarvesterComponent);
    if (harvester) {
        const harvesterSys = findHarvesterSystem(world);
        if (harvesterSys) {
            harvesterSys.dropWork(entity, harvester);
        } else {
            harvester.targetResourceNode?.release?.(entity.id);
            harvester.targetResourceNode = null;
            harvester.isAtResource = false;
            harvester.dockQueueSlot = -1;
            harvester.unloadProgress = 0;
            harvester.unloadPhase = null;
            harvester.state = harvester.isFull?.() ? "returning" : "seeking";
        }

        const refinery = findNearestFriendlyRefinery(entity, side, tr, world, harvesterSys);
        if (refinery && movement && unit?.canMove !== false) {
            const dockPoint = harvesterSys?.getDockQueue?.(refinery.id)?.geometry?.dockPoint ?? null;
            if (dockPoint && isPassableAtWorld(dockPoint.x, dockPoint.y, tileMap, ts, movementClass)) {
                return { x: dockPoint.x, y: dockPoint.y, cornered: false, refineryId: refinery.id };
            }
            const refSpot = nearestPassableAroundBuilding(refinery, tr, enemyPos, curEnemyDist, tileMap, ts, movementClass, false);
            if (refSpot) {
                return { x: refSpot.x, y: refSpot.y, cornered: false, refineryId: refinery.id };
            }
        }
    }

    if (!movement || unit?.canMove === false) {
        return { x: tr.x, y: tr.y, cornered: true };
    }

    const r = rules && rules.panic ? rules : DEFAULT_EMOTION_RULES;
    const coverPx = r.panic.coverSearchTiles * ts;
    const calmCountNeeded = Math.max(2, r.panic.calmFriendGroupCount ?? 4);
    const calmRadiusPx = r.step.calmFriendsRadiusTiles * ts;
    const shakenFear = r.thresholds.shakenFear;

    let bestCover = null;
    const considerCover = (x, y, anchorId) => {
        const dist = Math.hypot(x - tr.x, y - tr.y);
        if (
            !bestCover ||
            dist < bestCover.dist - 1e-9 ||
            (Math.abs(dist - bestCover.dist) <= 1e-9 && anchorId < bestCover.anchorId)
        ) {
            bestCover = { x, y, dist, anchorId };
        }
    };

    // 1. Friendly non-constructing buildings within 12 tiles, farther from the enemy.
    for (const other of world?.entities || []) {
        if (!other || !other.active || other.destroyed) continue;
        const b = other.getComponent(BuildingComponent);
        const bt = other.getComponent(TransformComponent);
        if (!b || !bt || b.constructing || b.buried || b.buildingType === "wall" || (b.playerId ?? b.faction) !== side) continue;
        const buildingDist = Math.hypot(bt.x - tr.x, bt.y - tr.y);
        if (buildingDist > coverPx + Math.max(b.footprintWidth || 0, b.footprintHeight || 0)) continue;
        const spot = nearestPassableAroundBuilding(other, tr, enemyPos, curEnemyDist, tileMap, ts, movementClass, Boolean(enemyPos));
        if (spot && Math.hypot(spot.x - tr.x, spot.y - tr.y) <= coverPx) {
            considerCover(spot.x, spot.y, other.id);
        }
    }

    // 2. Groups of 4+ calm friends within 12 tiles, farther from the enemy.
    if (grid) {
        const calmFriends = [];
        grid.forEachFriend(side, tr.x, tr.y, coverPx, (target) => {
            const other = target.entity;
            if (!other || other.id === entity.id || !other.active || other.destroyed) return;
            const oe = getEmotion(other);
            const ot = other.getComponent(TransformComponent);
            if (!oe || !ot || oe.inTransport || oe.panickingUntilMs > simNow || oe.fear >= shakenFear) return;
            calmFriends.push({ id: other.id, x: ot.x, y: ot.y });
        });
        if (calmFriends.length >= calmCountNeeded) {
            for (let i = 0; i < calmFriends.length; i++) {
                const anchor = calmFriends[i];
                if (enemyPos && Math.hypot(anchor.x - enemyPos.x, anchor.y - enemyPos.y) <= curEnemyDist + 4) {
                    continue;
                }
                if (!isPassableAtWorld(anchor.x, anchor.y, tileMap, ts, movementClass)) continue;
                let nearby = 1;
                for (let j = 0; j < calmFriends.length; j++) {
                    if (i === j) continue;
                    if (Math.hypot(calmFriends[j].x - anchor.x, calmFriends[j].y - anchor.y) <= calmRadiusPx) {
                        nearby++;
                        if (nearby >= calmCountNeeded) break;
                    }
                }
                if (nearby >= calmCountNeeded) {
                    considerCover(anchor.x, anchor.y, anchor.id);
                }
            }
        }
    }

    if (bestCover) {
        return { x: bestCover.x, y: bestCover.y, cornered: false };
    }

    // 3. Fallback: step straight away from the nearest enemy.
    if (enemyPos) {
        const dx = tr.x - enemyPos.x;
        const dy = tr.y - enemyPos.y;
        const baseAngle = dx === 0 && dy === 0 ? 0 : Math.atan2(dy, dx);
        for (const tiles of FALLBACK_DIST_TILES) {
            const stepPx = tiles * ts;
            for (const offset of FALLBACK_ANGLES) {
                const angle = baseAngle + offset;
                const cx = tr.x + Math.cos(angle) * stepPx;
                const cy = tr.y + Math.sin(angle) * stepPx;
                if (!isPassableAtWorld(cx, cy, tileMap, ts, movementClass)) continue;
                if (Math.hypot(cx - enemyPos.x, cy - enemyPos.y) <= curEnemyDist + ts * 0.4) continue;
                return { x: cx, y: cy, cornered: false };
            }
        }
    }

    // 4. Cornered: cannot get farther from the enemy, so stay and shoot back.
    return { x: tr.x, y: tr.y, cornered: true };
}
