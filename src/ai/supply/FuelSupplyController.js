/**
 * Deterministic fuel & supply logistics controller for computer players (AI30).
 *
 * Uses only player-identical commands (`REFUEL`, `MOVE`, `AIR_DROP`) and
 * fog-honest enemy snapshots:
 * 1. Escorts active attack waves with a loaded friendly supply truck (~7 tiles behind).
 * 2. Sends non-stranded combat vehicles back to base/nearby supply before they run empty.
 * 3. Rescues stranded empty vehicles by supply truck or air drop once no visible
 *    armed enemy is nearby.
 *
 * Pure deterministic module: no DOM, PIXI, Date.now(), performance.now(), or Math.random().
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { AircraftComponent } from "../../ecs/air/AirUnits.js";
import { distanceToEdge, halfSize, sideOf } from "../../ecs/combat/targeting.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { isUnitPanicking } from "../../ecs/emotion/panic.js";
import { FuelComponent, LOW_FUEL, REFUEL_COMMAND, SupplySourceComponent } from "../../ecs/supply/fuel.js";
import { atBase, basesOf } from "../../game/baseStocks.js";
import { canFactionAfford } from "../../game/matchState.js";
import { WAVE_STATES } from "../tactics/AttackWavePlanner.js";

const SERVE_COMMAND = "supply";
const DEFAULT_TILE_SIZE = 48;
const ESCORT_BEHIND_TILES = 7;
const ESCORT_REISSUE_MOVE_DIST_TILES = 6;
const ESCORT_ARRIVED_DIST_TILES = 4.5;
const ESCORT_MIN_WAVE_FROM_RALLY_TILES = 12;
const SERVE_LOW_WAIT_TILES = 12;
const SERVE_EMPTY_WAIT_TILES = 40;
const FIELD_SUPPLY_PREFER_TILES = 22;
const FIELD_SUPPLY_REFUEL_TILES = 18;
const FIELD_SUPPLY_REFUEL_LEVEL = 0.35;
/** An attacking wave turns to its truck later: the truck comes closer by itself meanwhile. */
const ATTACK_REFUEL_LEVEL = 0.15;
const RETURN_HOME_MAX_LEVEL = 0.65;
const RETURN_HOME_MIN_MARGIN = 1.05;
const RETURN_HOME_TRIGGER_MULT = 1.35;
const RETURN_HOME_TRIGGER_PAD = 12;
const TRUCK_RELOAD_STOCK_RATIO = 0.15;
const TRUCK_RELOAD_FUEL_LEVEL = 0.25;
const SAFE_ENEMY_MIN_TILES = 9;
const SAFE_ENEMY_RANGE_PAD_TILES = 2;
const RESCUE_COVER_RADIUS_TILES = 3;
const RESCUE_AIR_DROP_PREFER_TILES = 50;
const REFUEL_ORDER_COOLDOWN_MS = 2000;
const TRUCK_MOVE_COOLDOWN_MS = 2000;
const ESCORT_MOVE_COOLDOWN_MS = 2500;
const AIR_DROP_ORDER_COOLDOWN_MS = 2000;

function dist(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function isAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent(HealthComponent);
    return !hp || !hp.isDead;
}

function isArmedEnemySnapshot(enemy) {
    if (!enemy || enemy.canAttack === false) return false;
    return (Number(enemy.damage) || 0) > 0 || Boolean(enemy.combat);
}

/** Find `(x, y)` or the nearest passable tile centre within `maxRadiusTiles`. */
export function findPassableSpot(x, y, tileMap, movementClass = "wheeled", maxRadiusTiles = 3) {
    if (!tileMap || typeof tileMap.worldToTile !== "function" || typeof tileMap.isPassable !== "function") {
        return { x, y };
    }
    const { tx, ty } = tileMap.worldToTile(x, y);
    if (tileMap.inBounds(tx, ty) && tileMap.isPassable(tx, ty, movementClass)) {
        return { x, y };
    }
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    for (let r = 1; r <= maxRadiusTiles; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const cx = tx + dx;
                const cy = ty + dy;
                if (!tileMap.inBounds(cx, cy)) continue;
                if (tileMap.isPassable(cx, cy, movementClass)) {
                    return { x: (cx + 0.5) * tileSize, y: (cy + 0.5) * tileSize };
                }
            }
        }
    }
    return { x, y };
}

function canAffordAirDrop(match, faction, cost) {
    if (!cost || Object.keys(cost).length === 0) return true;
    if (!match) return false;
    const bases = basesOf(match, faction);
    return (bases.length > 0 ? bases : [null]).some((payer) => atBase(
        match,
        faction,
        payer,
        (stock) => canFactionAfford(stock, faction, cost)
    ));
}

function remainingRangeTiles(fuel) {
    return fuel.amount / Math.max(0.1, fuel.burnScale || 1);
}

/**
 * Coordinates AI supply truck escorting, early vehicle refuelling returns,
 * and safe stranded-vehicle rescues (truck or air drop).
 */
export class FuelSupplyController {
    constructor({ faction, playerId = faction }) {
        this.faction = playerId ?? faction;
        this.playerId = playerId ?? faction;
        this.lastRefuelOrderMs = new Map();
        this.lastTruckMoveMs = new Map();
        this.lastAirDropOrderMs = -Infinity;
    }

    update({
        world,
        match,
        supplySystem = null,
        tileMap = null,
        simTimeMs = 0,
        rallyPoint = null,
        waveState = null,
        waveIds = null,
        committedIds = null,
        enemyUnits = [],
        enemyTargets = []
    }) {
        const commands = [];
        const unavailableUnitIds = new Set();
        const tileSize = tileMap?.tileSize || DEFAULT_TILE_SIZE;

        const baseSources = [];
        const fieldSources = [];
        const airDropTargets = [];
        const supplyTrucks = [];
        const combatVehicles = [];
        const strandedVehicles = [];

        const entities = [...world.entities].filter(isAlive).sort((a, b) => a.id - b.id);
        for (const entity of entities) {
            const tr = entity.getComponent(TransformComponent);
            if (!tr) continue;

            const aircraft = entity.getComponent(AircraftComponent);
            if (aircraft && aircraft.faction === this.faction && aircraft.payload === "fuel"
                && Number.isFinite(aircraft.targetX) && Number.isFinite(aircraft.targetY)) {
                airDropTargets.push({ x: aircraft.targetX, y: aircraft.targetY });
                continue;
            }

            const supply = entity.getComponent(SupplySourceComponent);
            const building = entity.getComponent(BuildingComponent);
            const owner = sideOf(entity) ?? supply?.faction ?? null;

            if (supply && owner === this.faction) {
                const isCrate = supply.expiresAt !== null;
                if (supply.fromStockpile) {
                    if (!building?.constructing && building?.powered !== false && supply.hasFuel()) {
                        baseSources.push({
                            entity,
                            supply,
                            x: tr.x,
                            y: tr.y,
                            ...halfSize(entity),
                            reach: supply.radius * tileSize
                        });
                    }
                } else if (supply.hasFuel() && (!isCrate || simTimeMs < supply.expiresAt)) {
                    fieldSources.push({
                        entity,
                        supply,
                        x: tr.x,
                        y: tr.y,
                        ...halfSize(entity),
                        reach: supply.radius * tileSize,
                        isCrate
                    });
                    if (isCrate) airDropTargets.push({ x: tr.x, y: tr.y });
                }
            }

            const unit = entity.getComponent(UnitComponent);
            if (!unit || (unit.playerId ?? unit.faction) !== this.playerId) continue;
            const fuel = entity.getComponent(FuelComponent);
            if (!fuel || fuel.flight) continue; // aircraft go home by themselves (FU02)
            if (entity.getComponent(MobileMineComponent)?.unpacked) continue;

            if (supply) {
                supplyTrucks.push({ entity, tr, fuel, supply });
            } else {
                combatVehicles.push({ entity, tr, fuel });
            }
        }

        const armedEnemyMap = new Map();
        for (const enemy of [...enemyUnits, ...enemyTargets]) {
            if (!isArmedEnemySnapshot(enemy) || armedEnemyMap.has(enemy.id)) continue;
            armedEnemyMap.set(enemy.id, enemy);
        }
        const armedEnemies = [...armedEnemyMap.values()];

        const isSafeFromEnemies = (x, y) => {
            for (const enemy of armedEnemies) {
                const safeRadius = Math.max(
                    SAFE_ENEMY_MIN_TILES * tileSize,
                    (Number(enemy.range) || 0) + SAFE_ENEMY_RANGE_PAD_TILES * tileSize
                );
                if (dist(x, y, enemy.x, enemy.y) <= safeRadius) return false;
            }
            return true;
        };

        const nearestDistanceTiles = (x, y, list, accept = () => true) => {
            let best = Infinity;
            for (const src of list) {
                if (!accept(src)) continue;
                const d = Math.max(0, distanceToEdge(x, y, src) - src.reach) / tileSize;
                if (d < best) best = d;
            }
            return best;
        };

        const canIssueRefuel = (entityId) => simTimeMs - (this.lastRefuelOrderMs.get(entityId) ?? -Infinity) >= REFUEL_ORDER_COOLDOWN_MS;
        const canIssueTruckMove = (truckId, cooldownMs) => simTimeMs - (this.lastTruckMoveMs.get(truckId) ?? -Infinity) >= cooldownMs;

        // An attack is not called off at the enemy's gate with a tank that is still half full: the truck is behind it
        const isAttacking = (id) => Boolean(committedIds?.has(id)) || (waveState === WAVE_STATES.ATTACKING && Boolean(waveIds?.has(id)));

        // 2. Send non-stranded combat vehicles back for fuel before they run dry.
        for (const item of combatVehicles) {
            const { entity, tr, fuel } = item;
            const orders = entity.getComponent(CommandComponent);

            if (fuel.stranded) {
                unavailableUnitIds.add(entity.id);
                strandedVehicles.push(item);
                continue;
            }
            if (orders?.currentCommand === REFUEL_COMMAND) {
                unavailableUnitIds.add(entity.id);
                continue;
            }
            if (entity.hasComponent(HarvesterComponent) || entity.hasComponent(MetalTruckComponent)) continue;
            if (isUnitPanicking(entity, simTimeMs) || fuel.supplied) continue;

            const remainingTiles = remainingRangeTiles(fuel);
            const distBaseTiles = nearestDistanceTiles(tr.x, tr.y, baseSources);
            const distFieldTiles = nearestDistanceTiles(
                tr.x,
                tr.y,
                fieldSources,
                (src) => src.supply.stock >= 0.5
            );
            const level = fuel.level();

            const goField = distFieldTiles <= FIELD_SUPPLY_PREFER_TILES
                && distFieldTiles <= FIELD_SUPPLY_REFUEL_TILES
                && level <= (isAttacking(entity.id) ? ATTACK_REFUEL_LEVEL : FIELD_SUPPLY_REFUEL_LEVEL)
                && remainingTiles >= distFieldTiles * RETURN_HOME_MIN_MARGIN;

            const goHome = distFieldTiles > FIELD_SUPPLY_PREFER_TILES
                && Number.isFinite(distBaseTiles)
                && level <= RETURN_HOME_MAX_LEVEL
                && remainingTiles >= distBaseTiles * RETURN_HOME_MIN_MARGIN
                && ((!isAttacking(entity.id) && remainingTiles <= distBaseTiles * RETURN_HOME_TRIGGER_MULT + RETURN_HOME_TRIGGER_PAD) || level <= LOW_FUEL);

            if (goField || goHome) {
                unavailableUnitIds.add(entity.id);
                if (canIssueRefuel(entity.id)) {
                    this.lastRefuelOrderMs.set(entity.id, simTimeMs);
                    commands.push({ type: COMMAND_TYPES.REFUEL, payload: { entityIds: [entity.id] } });
                }
            }
        }

        // Reload empty/low supply trucks at base before dispatching them.
        const busyTruckIds = new Set();
        const servedTargetIds = new Set();
        for (const truck of supplyTrucks) {
            const orders = truck.entity.getComponent(CommandComponent);
            const current = orders?.currentCommand ?? null;
            if (current === SERVE_COMMAND && orders?.commandTarget?.targetId) {
                servedTargetIds.add(orders.commandTarget.targetId);
            }
            if (truck.fuel.stranded || isUnitPanicking(truck.entity, simTimeMs)
                || current === REFUEL_COMMAND || current === SERVE_COMMAND) {
                busyTruckIds.add(truck.entity.id);
                continue;
            }
            const lowStock = truck.supply.stock < truck.supply.capacity * TRUCK_RELOAD_STOCK_RATIO;
            const lowFuel = truck.fuel.level() < TRUCK_RELOAD_FUEL_LEVEL;
            if ((lowStock || lowFuel) && baseSources.length > 0) {
                busyTruckIds.add(truck.entity.id);
                if (canIssueRefuel(truck.entity.id)) {
                    this.lastRefuelOrderMs.set(truck.entity.id, simTimeMs);
                    commands.push({ type: COMMAND_TYPES.REFUEL, payload: { entityIds: [truck.entity.id] } });
                }
            }
        }

        // 3. Rescue safe stranded vehicles by supply truck or air drop.
        const airDropStatus = supplySystem?.airDropStatus?.(this.faction) ?? null;
        let airDropAvailable = Boolean(
            airDropStatus?.base
            && airDropStatus.waitMs === 0
            && simTimeMs - this.lastAirDropOrderMs >= AIR_DROP_ORDER_COOLDOWN_MS
            && canAffordAirDrop(match, this.faction, airDropStatus.cost)
        );
        const claimedDropSpots = [...airDropTargets];
        const coverRadiusPx = RESCUE_COVER_RADIUS_TILES * tileSize;

        const remainingRescues = strandedVehicles.filter(({ entity, tr, fuel }) => {
            if (fuel.supplied) return false;
            if (!isSafeFromEnemies(tr.x, tr.y)) return false;
            if (servedTargetIds.has(entity.id)) return false;
            if (claimedDropSpots.some((spot) => dist(spot.x, spot.y, tr.x, tr.y) <= coverRadiusPx)) return false;
            if (supplyTrucks.some((t) => t.supply.stock > 0 && dist(t.tr.x, t.tr.y, tr.x, tr.y) <= coverRadiusPx)) return false;
            return true;
        });

        // Match closest (truck, stranded) pairs first so a distant lower-id unit never steals a nearby truck.
        while (remainingRescues.length > 0) {
            let bestIdx = -1;
            let bestTruck = null;
            let bestTruckDistTiles = Infinity;
            for (let i = 0; i < remainingRescues.length; i++) {
                const candidate = remainingRescues[i];
                let candTruck = null;
                let candDist = Infinity;
                for (const truck of supplyTrucks) {
                    if (busyTruckIds.has(truck.entity.id) || truck.supply.stock < 1) continue;
                    const dTiles = dist(truck.tr.x, truck.tr.y, candidate.tr.x, candidate.tr.y) / tileSize;
                    if (remainingRangeTiles(truck.fuel) < dTiles * 1.25) continue;
                    if (dTiles < candDist || (dTiles === candDist && candTruck && truck.entity.id < candTruck.entity.id)) {
                        candTruck = truck;
                        candDist = dTiles;
                    }
                }
                const betterDist = candDist < bestTruckDistTiles;
                const tiedEarlierId = candDist === bestTruckDistTiles
                    && bestIdx >= 0
                    && candidate.entity.id < remainingRescues[bestIdx].entity.id;
                if (bestIdx < 0 || betterDist || tiedEarlierId) {
                    bestIdx = i;
                    bestTruck = candTruck;
                    bestTruckDistTiles = candDist;
                }
            }

            const [stranded] = remainingRescues.splice(bestIdx, 1);
            const { tr } = stranded;
            const spot = findPassableSpot(tr.x, tr.y, tileMap, "wheeled", 2);
            if (airDropAvailable && (!bestTruck || bestTruckDistTiles > RESCUE_AIR_DROP_PREFER_TILES)) {
                this.lastAirDropOrderMs = simTimeMs;
                airDropAvailable = false;
                claimedDropSpots.push(spot);
                for (let i = remainingRescues.length - 1; i >= 0; i--) {
                    const other = remainingRescues[i];
                    if (dist(spot.x, spot.y, other.tr.x, other.tr.y) <= coverRadiusPx) {
                        remainingRescues.splice(i, 1);
                    }
                }
                commands.push({ type: COMMAND_TYPES.AIR_DROP, payload: { x: spot.x, y: spot.y } });
                continue;
            }

            if (bestTruck) {
                busyTruckIds.add(bestTruck.entity.id);
                const move = bestTruck.entity.getComponent(MovementComponent);
                const dToSpot = dist(bestTruck.tr.x, bestTruck.tr.y, spot.x, spot.y);
                const headingThere = move?.isMoving && dist(move.targetX ?? -9999, move.targetY ?? -9999, spot.x, spot.y) <= 2.5 * tileSize;
                if (dToSpot > 2.5 * tileSize && !headingThere && canIssueTruckMove(bestTruck.entity.id, TRUCK_MOVE_COOLDOWN_MS)) {
                    this.lastTruckMoveMs.set(bestTruck.entity.id, simTimeMs);
                    commands.push({
                        type: COMMAND_TYPES.MOVE,
                        payload: { entityIds: [bestTruck.entity.id], x: spot.x, y: spot.y }
                    });
                }
            }
        }

        // 1. Escort active attack wave ~7 tiles behind centroid toward rally point.
        if (waveIds && waveIds.size > 0 && rallyPoint) {
            const waveUnits = combatVehicles.filter((v) => waveIds.has(v.entity.id) && !v.fuel.stranded);
            const activePhase = waveState === WAVE_STATES.ATTACKING || waveState === WAVE_STATES.RETREATING;
            if (waveUnits.length > 0) {
                let sumX = 0;
                let sumY = 0;
                for (const u of waveUnits) {
                    sumX += u.tr.x;
                    sumY += u.tr.y;
                }
                const wx = sumX / waveUnits.length;
                const wy = sumY / waveUnits.length;
                const distFromRally = dist(wx, wy, rallyPoint.x, rallyPoint.y);

                if (activePhase || distFromRally > ESCORT_MIN_WAVE_FROM_RALLY_TILES * tileSize) {
                    let escort = null;
                    let escortDist = Infinity;
                    for (const truck of supplyTrucks) {
                        if (busyTruckIds.has(truck.entity.id)) continue;
                        if (truck.supply.stock < truck.supply.capacity * TRUCK_RELOAD_STOCK_RATIO) continue;
                        const d = dist(truck.tr.x, truck.tr.y, wx, wy);
                        if (d < escortDist || (d === escortDist && escort && truck.entity.id < escort.entity.id)) {
                            escort = truck;
                            escortDist = d;
                        }
                    }

                    if (escort) {
                        const move = escort.entity.getComponent(MovementComponent);
                        // Let SupplySystem.findWork pick up nearby needy customers instead of driving away.
                        const hasNearbyCustomer = !move?.isMoving && combatVehicles.some((v) => {
                            if (v.fuel.supplied) return false;
                            const dTiles = dist(escort.tr.x, escort.tr.y, v.tr.x, v.tr.y) / tileSize;
                            if (v.fuel.stranded) {
                                return dTiles <= SERVE_EMPTY_WAIT_TILES && !servedTargetIds.has(v.entity.id) && isSafeFromEnemies(v.tr.x, v.tr.y);
                            }
                            return dTiles <= SERVE_LOW_WAIT_TILES && v.fuel.level() < 0.5;
                        });

                        if (!hasNearbyCustomer) {
                            let postX = wx;
                            let postY = wy;
                            if (distFromRally > ESCORT_BEHIND_TILES * tileSize) {
                                const back = (ESCORT_BEHIND_TILES * tileSize) / distFromRally;
                                postX = wx + (rallyPoint.x - wx) * back;
                                postY = wy + (rallyPoint.y - wy) * back;
                            } else {
                                postX = rallyPoint.x;
                                postY = rallyPoint.y;
                            }
                            const post = findPassableSpot(postX, postY, tileMap, "wheeled", 3);
                            const dToPost = dist(escort.tr.x, escort.tr.y, post.x, post.y);
                            const targetMoved = !move?.isMoving
                                || dist(move.targetX ?? -9999, move.targetY ?? -9999, post.x, post.y) > ESCORT_REISSUE_MOVE_DIST_TILES * tileSize;
                            if (dToPost > ESCORT_ARRIVED_DIST_TILES * tileSize && targetMoved
                                && canIssueTruckMove(escort.entity.id, ESCORT_MOVE_COOLDOWN_MS)) {
                                this.lastTruckMoveMs.set(escort.entity.id, simTimeMs);
                                commands.push({
                                    type: COMMAND_TYPES.MOVE,
                                    payload: { entityIds: [escort.entity.id], x: post.x, y: post.y }
                                });
                            }
                        }
                    }
                }
            }
        }

        return { commands, unavailableUnitIds };
    }

    reset() {
        this.lastRefuelOrderMs.clear();
        this.lastTruckMoveMs.clear();
        this.lastAirDropOrderMs = -Infinity;
    }
}
