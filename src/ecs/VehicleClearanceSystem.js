/**
 * Keeps docks, waiting lines, factory and repair doors, gates, ramps, bridges,
 * and mine loading places clear, coordinates yielding for ordered/guard/hold
 * units, reroutes jammed non-haulers, engages/turns back from enemies in the
 * way, calls supply trucks for stranded vehicles, and emits one-time notices
 * when a vehicle stays blocked with no way round for 15 seconds (U45).
 *
 * Deterministic: no DOM, PIXI, wall-clock timers, or Math.random().
 */

import { hasTurn, roundOfTurns } from "./takingTurns.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { bodyRadius } from "../pathfinding/Crowd.js";
import {
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "./Component.js";
import { HarvesterComponent } from "./ResourceComponents.js";
import { System } from "./System.js";
import { STANCES, stanceOf } from "./combat/stances.js";
import { areSidesEnemies, sideOf } from "./combat/targeting.js";
import { FoodHarvesterComponent } from "./economy/FoodHarvesterSystem.js";
import { MetalTruckComponent } from "./economy/MetalTruckSystem.js";
import { MobileMineComponent } from "./economy/MobileMineSystem.js";
import { UNMOVABLE_STUCK_MS, blockerReachPx, findUnmovableBlockerAhead } from "./economy/stuckHaulers.js";
import {
    collectKeepClearZones,
    findClearParkingSpot,
    isGroundVehicle,
    unitBelongsInZone,
    zoneAtWorldPoint
} from "./keepClearZones.js";
import { FuelComponent } from "./supply/fuel.js";
import { getWorldEntityPools } from "./worldPools.js";

/** Idle delay before a vehicle with no standing order leaves a keep-clear zone. */
export const KEEP_CLEAR_IDLE_MS = 3000;
/** How long a yielding ordered/guard unit waits before returning to its spot. */
export const YIELD_RETURN_MS = 1600;
/** General non-hauler reroute delay when jammed without an unmovable blocker. */
export const NON_HAULER_REROUTE_MS = 10000;
/** Time blocked before notifying the player once about what is in the way and where. */
export const BLOCKED_NOTICE_MS = 15000;

const CELL_PX = 128;
const APPROACH_TILES = 3.8;
const RETURN_SPOT_SLACK_TILES = 1.5;
const RETREAT_TILES = 4;
const AVOID_MS = 120000;
const NOTICE_COOLDOWN_MS = 90000;
const NOTICE_HISTORY_LIMIT = 50;
const NOTICE_BUCKET_TILES = 4;
const JAM_MOVE_RESET_TILES = 1.5;
const JAM_TARGET_RESET_TILES = 2;

function isHauler(entity) {
    return Boolean(
        entity.getComponent(HarvesterComponent)
        || entity.getComponent(MetalTruckComponent)
        || entity.getComponent(FoodHarvesterComponent)
    );
}

function isActivelyWorkingInPlace(entity, command) {
    const cur = command?.currentCommand;
    if (cur === "supply" || cur === "refuel") return true;
    const harvester = entity.getComponent(HarvesterComponent);
    if (harvester && (
        harvester.state === "harvesting"
        || harvester.state === "unloading"
        || harvester.state === "queued_for_dock"
    )) {
        return true;
    }
    const truck = entity.getComponent(MetalTruckComponent);
    if (truck && (
        truck.state === "loading"
        || truck.state === "unloading"
        || truck.state === "queued_for_dock"
    )) {
        return true;
    }
    const food = entity.getComponent(FoodHarvesterComponent);
    if (food && (
        food.state === "reaping_wheat"
        || food.state === "collecting_animal"
        || food.state === "unloading"
        || food.state === "queued_for_dock"
    )) {
        return true;
    }
    return false;
}

function isUnmovableUnit(entity) {
    const unit = entity.getComponent(UnitComponent);
    return Boolean(
        entity.deployed
        || entity.getComponent(MobileMineComponent)?.unpacked
        || entity.getComponent(FuelComponent)?.stranded
        || unit?.canMove === false
    );
}

function isArmedUnit(entity) {
    const unit = entity.getComponent(UnitComponent);
    const combat = entity.getComponent(CombatComponent);
    if (!unit?.canAttack || !combat) return false;
    return (combat.damage ?? 0) > 0
        || Boolean(combat.weapon)
        || (Array.isArray(combat.weapons) && combat.weapons.length > 0);
}

function describeBlocker(blocker, viewerSide, world) {
    if (!blocker) return { kind: "blocked", label: "a traffic jam" };
    const wreck = blocker.getComponent("WreckComponent");
    if (wreck && !wreck.isAir && !wreck.isNaval && !wreck.towedById) return { kind: "wreck", label: "a wreck" };
    if (blocker.getComponent(MobileMineComponent)?.unpacked) {
        return { kind: "unpacked-mine", label: "an unpacked mine" };
    }
    if (blocker.deployed) {
        return { kind: "unpacked-builder", label: "an unpacked builder" };
    }
    if (blocker.getComponent(FuelComponent)?.stranded) {
        return { kind: "no-fuel", label: "a vehicle without fuel" };
    }
    const otherSide = sideOf(blocker);
    if (otherSide !== null && viewerSide !== null && otherSide !== viewerSide) {
        if (areSidesEnemies(viewerSide, otherSide, world)) {
            return { kind: "enemy", label: "an enemy unit" };
        }
        return { kind: "other-player", label: "another player's unit" };
    }
    return { kind: "vehicle", label: "a stopped vehicle" };
}

function isExplicitStandingOrder(entity, command, tr, tileSize) {
    const cur = command?.currentCommand;
    if (cur === "guard" || cur === "stop") return true;
    if (stanceOf(entity) === STANCES.HOLD) return true;
    if (cur === "move" && command.commandTarget) {
        const tx = command.commandTarget.x;
        const ty = command.commandTarget.y;
        if (Number.isFinite(tx) && Number.isFinite(ty)) {
            const reach = RETURN_SPOT_SLACK_TILES * tileSize;
            const dx = tx - tr.x;
            const dy = ty - tr.y;
            if (dx * dx + dy * dy <= reach * reach) return true;
        }
    }
    return false;
}

function nearPoint(ax, ay, bx, by, distPx) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy <= distPx * distPx;
}

function addAvoidDisc(movement, x, y, r, now) {
    const existing = Array.isArray(movement.avoid)
        ? movement.avoid.filter((spot) => spot && now < spot.until)
        : [];
    const sameSq = (2 * r) * (2 * r);
    if (!existing.some((spot) => {
        const dx = spot.x - x;
        const dy = spot.y - y;
        return dx * dx + dy * dy <= sameSq;
    })) {
        existing.push({ x, y, r, until: now + AVOID_MS, times: 1 });
    }
    movement.avoid = existing;
}

/** Entities by square of the map, each with its place in `pool`. */
function sortIntoCells(pool) {
    const cells = new Map();
    let order = 0;
    for (const entity of pool) {
        const at = entity?.getComponent(TransformComponent);
        const entry = { entity, order: order++, x: at?.x, y: at?.y };
        if (!at) continue;
        const key = Math.floor(at.x / CELL_PX) * 65536 + Math.floor(at.y / CELL_PX);
        const cell = cells.get(key);
        if (cell) cell.push(entry);
        else cells.set(key, [entry]);
    }
    return cells;
}

/** All within `reach` of a point. */
function fromCells(cells, x, y, reach) {
    const found = [];
    const y1 = Math.floor((y + reach) / CELL_PX);
    for (let cx = Math.floor((x - reach) / CELL_PX); cx <= Math.floor((x + reach) / CELL_PX); cx++) {
        for (let cy = Math.floor((y - reach) / CELL_PX); cy <= y1; cy++) {
            const cell = cells.get(cx * 65536 + cy);
            if (!cell) continue;
            for (const entry of cell) {
                const dx = entry.x - x;
                const dy = entry.y - y;
                if (dx * dx + dy * dy <= reach * reach) found.push(entry);
            }
        }
    }
    return found;
}

export class VehicleClearanceSystem extends System {
    constructor(world, {
        tileMap = null,
        pathfinding = null,
        harvesterAISystem = null,
        supplySystem = null,
        repairSystem = null,
        onNotice = null,
        whereWords = () => ""
    } = {}) {
        super(world);
        this.priority = 4.3;
        this.tileMap = tileMap;
        this.pathfinding = pathfinding;
        this.harvesterAISystem = harvesterAISystem;
        this.supplySystem = supplySystem;
        this.repairSystem = repairSystem;
        this.onNotice = onNotice;
        this.whereWords = whereWords; // " near your refinery" for a side and a point
        this.notices = [];
        this.recentNoticeKeys = new Map();
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && isGroundVehicle(entity);
    }

    getSupplySystem() {
        if (this.supplySystem) return this.supplySystem;
        return this.world?.systems?.find((sys) => typeof sys?.callSupplyTruck === "function") ?? null;
    }

    getTileSize() {
        return this.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    shiftPosition(shift) {
        for (const notice of this.notices) {
            notice.tx += shift.dx;
            notice.ty += shift.dy;
        }
        this.recentNoticeKeys.clear();
    }

    update() {
        const world = this.world;
        if (!world) return;
        const now = world.simTimeMs || 0;
        const tileSize = this.getTileSize();
        const nav = this.pathfinding?.nav ?? null;
        let zones = null;
        const pools = getWorldEntityPools(world);
        const getZones = () => (zones ??= collectKeepClearZones({
            world,
            tileMap: this.tileMap,
            harvesterAISystem: this.harvesterAISystem,
            nav,
            entities: pools?.zoneOwners ?? world.entities
        }));

        const vehicles = [...this.entities]
            .filter((entity) => entity && entity.active && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead)
            .sort((a, b) => a.id - b.id);
        this._blockerPool = pools?.blockerCandidates ?? vehicles;
        this._blockerCells = null;
        this._vehicleCells = null;
        const places = { list: null }; // where everybody is, for all searches for a parking spot in this step

        const round = roundOfTurns(vehicles.length);
        for (const entity of vehicles) {
            if (!hasTurn(entity, world, round)) continue;
            const unit = entity.getComponent(UnitComponent);
            const tr = entity.getComponent(TransformComponent);
            const movement = entity.getComponent(MovementComponent);
            if (!unit || !tr || !movement) continue;
            const command = entity.getComponent(CommandComponent);
            const combat = entity.getComponent(CombatComponent);
            const fuel = entity.getComponent(FuelComponent);

            if (fuel?.stranded && !fuel.supplied) {
                this.getSupplySystem()?.callSupplyTruck(entity);
            }

            if (unit.resumeMoveAfterClear) {
                const targetDead = !combat?.target || !combat.target.active || combat.target.destroyed
                    || combat.target.getComponent(HealthComponent)?.isDead;
                if (targetDead) {
                    const resume = unit.resumeMoveAfterClear;
                    unit.resumeMoveAfterClear = null;
                    if (!movement.isMoving && (!command?.currentCommand || command.currentCommand === "move")) {
                        movement.setTarget(resume.x, resume.y);
                    }
                }
            }

            if (isUnmovableUnit(entity)) {
                unit.idleInKeepClearSinceMs = null;
                unit.jamCheck = null;
                continue;
            }

            this.clearStalePost(unit, movement, command, tileSize);

            if (this.stepYieldReturn(entity, unit, movement, vehicles, now, tileSize)) {
                this.stepJamAndEnemies(entity, unit, tr, movement, command, combat, now, tileSize);
                continue;
            }

            const hasJustBuilt = unit.justBuiltAtMs !== null && unit.justBuiltAtMs !== undefined;
            const standing = !movement.isMoving && !combat?.target?.active;
            if (!hasJustBuilt && !standing) {
                unit.idleInKeepClearSinceMs = null;
                this.stepJamAndEnemies(entity, unit, tr, movement, command, combat, now, tileSize);
                continue;
            }

            const activeZones = getZones();
            const bodyRad = bodyRadius(movement, tileSize);
            const zone = zoneAtWorldPoint(activeZones, this.tileMap, tr.x, tr.y, bodyRad);
            const belongs = zone ? unitBelongsInZone(entity, zone, { repairSystem: this.repairSystem }) : false;
            const workingInPlace = standing && isActivelyWorkingInPlace(entity, command);

            if (hasJustBuilt && this.stepJustBuilt(entity, unit, tr, movement, command, zone, activeZones, nav, now, places)) {
                continue;
            }

            if (standing && zone && !belongs && !workingInPlace) {
                const explicitHold = isExplicitStandingOrder(entity, command, tr, tileSize)
                    || Boolean(unit.assignedPost && nearPoint(tr.x, tr.y, unit.assignedPost.x, unit.assignedPost.y, RETURN_SPOT_SLACK_TILES * tileSize));

                if (explicitHold) {
                    unit.idleInKeepClearSinceMs = null;
                    if (!unit.assignedPost) unit.assignedPost = { x: tr.x, y: tr.y };
                    if (this.hasFriendlyNeedingPassage(entity, tr, zone, vehicles, tileSize)) {
                        const spot = findClearParkingSpot({
                            entity,
                            x: tr.x,
                            y: tr.y,
                            zones: activeZones,
                            tileMap: this.tileMap,
                            nav,
                            world,
                            places
                        });
                        if (spot) {
                            unit.yieldReturnPost = { x: unit.assignedPost.x, y: unit.assignedPost.y };
                            unit.yieldClearAtMs = now + YIELD_RETURN_MS;
                            movement.setTarget(spot.x, spot.y);
                        }
                    }
                } else {
                    const needsPassage = this.hasFriendlyNeedingPassage(entity, tr, zone, vehicles, tileSize);
                    if (needsPassage) {
                        const spot = findClearParkingSpot({
                            entity,
                            x: tr.x,
                            y: tr.y,
                            zones: activeZones,
                            tileMap: this.tileMap,
                            nav,
                            world,
                            places
                        });
                        if (spot) {
                            movement.setTarget(spot.x, spot.y);
                            unit.idleInKeepClearSinceMs = null;
                        }
                    } else if (unit.idleInKeepClearSinceMs === null) {
                        unit.idleInKeepClearSinceMs = now;
                    } else if (now - unit.idleInKeepClearSinceMs >= KEEP_CLEAR_IDLE_MS) {
                        const spot = findClearParkingSpot({
                            entity,
                            x: tr.x,
                            y: tr.y,
                            zones: activeZones,
                            tileMap: this.tileMap,
                            nav,
                            world,
                            places
                        });
                        if (spot) {
                            movement.setTarget(spot.x, spot.y);
                            unit.idleInKeepClearSinceMs = null;
                        }
                    }
                }
            } else {
                unit.idleInKeepClearSinceMs = null;
            }

            this.stepJamAndEnemies(entity, unit, tr, movement, command, combat, now, tileSize);
        }
    }

    clearStalePost(unit, movement, command, tileSize) {
        if (!unit.assignedPost && !unit.yieldReturnPost) return;
        const movingAwayFromPost = movement.isMoving
            && movement.targetX !== null && movement.targetY !== null
            && (!unit.yieldReturnPost || !nearPoint(movement.targetX, movement.targetY, unit.yieldReturnPost.x, unit.yieldReturnPost.y, tileSize))
            && (!unit.assignedPost || !nearPoint(movement.targetX, movement.targetY, unit.assignedPost.x, unit.assignedPost.y, RETURN_SPOT_SLACK_TILES * tileSize));
        if (movingAwayFromPost && command?.currentCommand && command.currentCommand !== "guard" && command.currentCommand !== "stop") {
            const cmdTarget = command.commandTarget;
            if (cmdTarget && Number.isFinite(cmdTarget.x) && Number.isFinite(cmdTarget.y)
                && unit.assignedPost
                && !nearPoint(cmdTarget.x, cmdTarget.y, unit.assignedPost.x, unit.assignedPost.y, RETURN_SPOT_SLACK_TILES * tileSize)) {
                unit.assignedPost = null;
                unit.yieldReturnPost = null;
            }
        }
    }

    stepJustBuilt(entity, unit, tr, movement, command, zone, zones, nav, now, places = null) {
        if (unit.justBuiltAtMs === null || unit.justBuiltAtMs === undefined) return false;
        if (movement.isMoving || command?.currentCommand) {
            unit.justBuiltAtMs = null;
            return false;
        }
        if (isHauler(entity) || entity.getComponent(MobileMineComponent)) {
            unit.justBuiltAtMs = null;
            return false;
        }
        if (zone && zone.kind === "factory-door") {
            const spot = findClearParkingSpot({
                entity,
                x: tr.x,
                y: tr.y,
                zones,
                tileMap: this.tileMap,
                nav,
                world: this.world,
                places,
                preferredDir: zone.dir ?? null
            });
            if (spot) {
                movement.setTarget(spot.x, spot.y);
                unit.justBuiltAtMs = null;
                unit.idleInKeepClearSinceMs = null;
                return true;
            }
            return false;
        }
        if (now - unit.justBuiltAtMs >= 1000) {
            unit.justBuiltAtMs = null;
        }
        return false;
    }

    stepYieldReturn(entity, unit, movement, vehicles, now, tileSize) {
        const post = unit.yieldReturnPost;
        if (!post) return false;
        const approachPx = APPROACH_TILES * tileSize;
        const mySide = sideOf(entity);
        const busy = this.vehiclesNear(post.x, post.y, approachPx, vehicles).some(({ entity: other }) => {
            if (other === entity) return false;
            const otherSide = sideOf(other);
            if (otherSide === null || mySide === null || areSidesEnemies(mySide, otherSide, this.world)) return false;
            const om = other.getComponent(MovementComponent);
            const ot = other.getComponent(TransformComponent);
            if (!om?.isMoving || !ot) return false;
            return nearPoint(ot.x, ot.y, post.x, post.y, approachPx);
        });
        if (busy) {
            unit.yieldClearAtMs = now + YIELD_RETURN_MS;
            return true;
        }
        if (now < (unit.yieldClearAtMs || 0) || movement.isMoving) {
            return true;
        }
        const postOccupied = this.vehiclesNear(post.x, post.y, approachPx, vehicles).some(({ entity: other }) => {
            if (other === entity) return false;
            const ot = other.getComponent(TransformComponent);
            return ot && nearPoint(ot.x, ot.y, post.x, post.y, 1.2 * tileSize);
        });
        if (!postOccupied) {
            unit.assignedPost = { x: post.x, y: post.y };
            unit.yieldReturnPost = null;
            movement.setTarget(post.x, post.y);
            return true;
        }
        return true;
    }

    hasFriendlyNeedingPassage(entity, tr, zone, vehicles, tileSize) {
        const mySide = sideOf(entity);
        if (mySide === null) return false;
        const reach = APPROACH_TILES * tileSize;
        for (const { entity: other } of this.vehiclesNear(tr.x, tr.y, reach, vehicles)) {
            if (other === entity) continue;
            const otherSide = sideOf(other);
            if (otherSide === null || areSidesEnemies(mySide, otherSide, this.world)) continue;
            const om = other.getComponent(MovementComponent);
            const ot = other.getComponent(TransformComponent);
            if (!om?.isMoving || !ot) continue;
            const dist = Math.hypot(ot.x - tr.x, ot.y - tr.y);
            if (dist > reach) continue;
            if (zone?.kind === "dock" || zone?.kind === "waiting-line") {
                const hauler = other.getComponent(HarvesterComponent)
                    ?? other.getComponent(MetalTruckComponent)
                    ?? other.getComponent(FoodHarvesterComponent);
                if (hauler && hauler.homeRefineryId === zone.ownerBuildingId) return true;
            }
            const nextPt = om.path?.[om.pathIndex]
                ?? (om.targetX !== null && om.targetY !== null ? { x: om.targetX, y: om.targetY } : null);
            if (!nextPt) continue;
            const vx = nextPt.x - ot.x;
            const vy = nextPt.y - ot.y;
            const vLen = Math.hypot(vx, vy);
            if (vLen < 1) continue;
            const toMeX = tr.x - ot.x;
            const toMeY = tr.y - ot.y;
            const dot = (vx * toMeX + vy * toMeY) / vLen;
            if (dot > 0) return true;
        }
        return false;
    }

    /** What could stand in the way of this vehicle, in the order of the pool. Nobody moves while this system runs. */
    blockersNear(tr, movement, tileSize) {
        if (!this._blockerCells) {
            this._blockerCells = sortIntoCells(this._blockerPool);
        }
        const reach = blockerReachPx(movement, tileSize);
        const found = fromCells(this._blockerCells, tr.x, tr.y, reach);
        return found.sort((a, b) => a.order - b.order).map(({ entity }) => entity);
    }

    /** The vehicles that may be within `reach` of a point, in no order. */
    vehiclesNear(x, y, reach, vehicles) {
        this._vehicleCells ??= sortIntoCells(vehicles);
        return fromCells(this._vehicleCells, x, y, reach);
    }

    stepJamAndEnemies(entity, unit, tr, movement, command, combat, now, tileSize) {
        if (!movement.isMoving || combat?.target?.active) {
            unit.jamCheck = null;
            return;
        }
        const tx = movement.targetX;
        const ty = movement.targetY;
        const hauler = isHauler(entity);
        const mySide = sideOf(entity);
        const ignoreId = (command?.currentCommand === "supply" || command?.currentCommand === "attack")
            ? (command.commandTarget?.targetId ?? null)
            : null;
        const blocker = findUnmovableBlockerAhead(entity, this.world, tileSize, ignoreId, this.blockersNear(tr, movement, tileSize));
        const blockerSide = blocker ? sideOf(blocker) : null;
        const enemyAhead = Boolean(
            blocker && mySide !== null && blockerSide !== null && areSidesEnemies(mySide, blockerSide, this.world)
        );

        if (enemyAhead && (!hauler || command?.currentCommand === "move")) {
            if (isArmedUnit(entity)) {
                if (!command?.currentCommand || command.currentCommand === "move") {
                    if (tx !== null && ty !== null) unit.resumeMoveAfterClear = { x: tx, y: ty };
                    combat.target = blocker;
                    unit.jamCheck = null;
                    return;
                }
            } else if (hauler) {
                const bt = blocker.getComponent(TransformComponent);
                const rx = tr.x - bt.x;
                const ry = tr.y - bt.y;
                const len = Math.hypot(rx, ry) || 1;
                const retreatDist = RETREAT_TILES * tileSize;
                const maxX = this.tileMap ? (this.tileMap.width - 1) * tileSize : Infinity;
                const maxY = this.tileMap ? (this.tileMap.height - 1) * tileSize : Infinity;
                const goalX = Math.max(tileSize, Math.min(maxX, tr.x + (rx / len) * retreatDist));
                const goalY = Math.max(tileSize, Math.min(maxY, tr.y + (ry / len) * retreatDist));
                addAvoidDisc(movement, bt.x, bt.y, ((movement.navWidth || 1) / 2 + 2) * tileSize, now);
                movement.setTarget(goalX, goalY);
                unit.jamCheck = null;
                return;
            }
        }

        const prev = unit.jamCheck;
        const targetMoved = !prev || tx === null || ty === null
            || prev.targetX === null || prev.targetY === null
            || !nearPoint(tx, ty, prev.targetX, prev.targetY, JAM_TARGET_RESET_TILES * tileSize);
        const unitMoved = !prev || !nearPoint(tr.x, tr.y, prev.x, prev.y, JAM_MOVE_RESET_TILES * tileSize);
        if (targetMoved || unitMoved) {
            unit.jamCheck = {
                x: tr.x,
                y: tr.y,
                sinceMs: now,
                targetX: tx,
                targetY: ty,
                rerouted: false,
                notified: false
            };
            return;
        }

        const elapsed = now - prev.sinceMs;
        if (!hauler && !prev.rerouted) {
            const threshold = blocker ? UNMOVABLE_STUCK_MS : NON_HAULER_REROUTE_MS;
            if (elapsed >= threshold) {
                const radius = ((movement.navWidth || 1) / 2 + 1.5) * tileSize;
                if (blocker) {
                    const bt = blocker.getComponent(TransformComponent);
                    addAvoidDisc(movement, bt.x, bt.y, radius, now);
                } else {
                    const next = movement.path?.[movement.pathIndex] ?? { x: tx, y: ty };
                    const dx = next.x - tr.x;
                    const dy = next.y - tr.y;
                    const len = Math.hypot(dx, dy) || 1;
                    addAvoidDisc(movement, tr.x + (dx / len) * radius, tr.y + (dy / len) * radius, radius, now);
                }
                this.pathfinding?.reroute?.(entity, null);
                prev.rerouted = true;
            }
        }

        if (!prev.notified && elapsed >= BLOCKED_NOTICE_MS) {
            this.emitBlockedNotice(mySide, blocker, tr, tileSize, now);
            prev.notified = true;
        }
    }

    emitBlockedNotice(side, blocker, unitTr, tileSize, now) {
        if (side === null) return;
        const { kind, label } = describeBlocker(blocker, side, this.world);
        const pos = blocker?.getComponent(TransformComponent) ?? unitTr;
        const tx = Math.floor(pos.x / tileSize);
        const ty = Math.floor(pos.y / tileSize);
        const key = `${side}:${kind}:${Math.floor(tx / NOTICE_BUCKET_TILES)}:${Math.floor(ty / NOTICE_BUCKET_TILES)}`;
        const lastAt = this.recentNoticeKeys.get(key);
        if (lastAt !== undefined && now - lastAt < NOTICE_COOLDOWN_MS) return;
        this.recentNoticeKeys.set(key, now);

        const message = `A vehicle${this.whereWords(side, pos.x, pos.y)} is held up by ${label}.`;
        const detail = { side, blockerKind: kind, label, tx, ty, x: pos.x, y: pos.y, message, atMs: now };
        this.notices.push(detail);
        if (this.notices.length > NOTICE_HISTORY_LIMIT) {
            this.notices.splice(0, this.notices.length - NOTICE_HISTORY_LIMIT);
        }
        this.onNotice?.(side, message, detail);
    }
}
