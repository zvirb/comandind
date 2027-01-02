/**
 * Real-match traffic monitor and headless runner (QA27).
 *
 * Runs full skirmish matches without DOM or PIXI using the real GameScene ECS
 * system stack, and counts:
 *  1. Stuck mobile ground units (moving < 0.5 tile in 10 s while wanting to
 *     move, excluding firing, loading/harvesting/unloading, unpacking,
 *     out-of-fuel, and waiting in line at a working dock).
 *  2. Units standing inside a blocking building where they don't belong (B34).
 *  3. Units that say they are moving and have no way to go on.
 *
 * Pure deterministic simulation time (`1 / DEFAULT_SIM_TICK_HZ`) — never
 * DOM, PIXI, Date.now(), performance.now(), or Math.random() for gameplay logic.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CommandSystem } from "../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import {
    FACTION_IDS,
    NEUTRAL_FACTION,
    movementClassOf,
    navWidthOf,
    normalizeDefinitions,
    parseColor,
    rosterForFaction,
    startingLoadoutForFaction
} from "../../data/gameData.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { DayNightSystem } from "../../ecs/DayNightSystem.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../ecs/System.js";
import { WindSystem } from "../../ecs/WindSystem.js";
import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { AircraftComponent } from "../../ecs/air/AirUnits.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { BuildingDamageSystem } from "../../ecs/combat/BuildingDamageSystem.js";
import { ProjectileSystem } from "../../ecs/combat/ProjectileSystem.js";
import { RepairSystem } from "../../ecs/combat/RepairSystem.js";
import { SpecialistAndHeroSystem } from "../../ecs/combat/SpecialistAndHeroSystem.js";
import { MineSystem } from "../../ecs/combat/MineSystem.js";
import { UnitDeathSystem } from "../../ecs/combat/UnitDeathSystem.js";
import { VeterancySystem } from "../../ecs/combat/veterancy.js";
import { resolveWarheads } from "../../ecs/combat/damage.js";
import { resolveWeapons } from "../../ecs/combat/weapons.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { FoodHarvesterComponent } from "../../ecs/economy/FoodHarvesterSystem.js";
import { MatchEconomy } from "../../ecs/economy/MatchEconomy.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { PollutionSystem } from "../../ecs/economy/PollutionSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { TrainCarComponent, TrainComponent, TransportSystem } from "../../ecs/economy/TransportSystem.js";
import { distanceToEdge } from "../../ecs/economy/haulage.js";
import { EmotionSystem } from "../../ecs/emotion/EmotionSystem.js";
import { SupplySystem } from "../../ecs/supply/SupplySystem.js";
import { hasPower } from "../../ecs/supply/fuel.js";
import { createMatchState, getStartingUnitSpecs } from "../../game/matchState.js";
import { normalizeMatchPlayers } from "../../game/players.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TILE_FLAGS, TileMap } from "../../map/TileMap.js";
import { createCompetitiveGenerator, getMapSizeForPlayers } from "../../mapgen/index.js";
import { bodyRadius, onTile } from "../../pathfinding/Crowd.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { SkirmishMatchAI } from "../SkirmishMatchAI.js";
import { navClassOf } from "../../pathfinding/NavMap.js";

const SIM_DT_SEC = 1 / DEFAULT_SIM_TICK_HZ;
const SAMPLE_INTERVAL_TICKS = DEFAULT_SIM_TICK_HZ; // 1.0 s deterministic sample step

export const STUCK_WINDOW_SEC = 10;
export const STUCK_DISTANCE_TILES = 0.5;
export const STUCK_LONG_SEC = 30;
const MIN_CONSECUTIVE_ANOMALY_SAMPLES = 2;
const DOCK_LINE_REACH_TILES = 8;
const DOCK_ACTIVE_PAUSE_MS = 10000;
const DEFAULT_FIRING_GRACE_MS = 2500;
const SNAPSHOT_MAX_SIDE = 128;

export const CANONICAL_TRAFFIC_MATCHES = Object.freeze([
    Object.freeze({ seed: 4, players: 4, minutes: 10 }),
    Object.freeze({ seed: 11, players: 4, minutes: 10 }),
    Object.freeze({ seed: 12, players: 4, minutes: 10 }),
    Object.freeze({ seed: 3, players: 2, minutes: 15 }),
    Object.freeze({ seed: 9, players: 2, minutes: 15 })
]);

// Short real-match regression gate spec and ratchet limits (28 Dec 2026 baseline with U64 on 2p seed 3, 6 min).
export const TRAFFIC_SHORT_MATCH_SPEC = Object.freeze({
    seed: 3,
    players: 2,
    minutes: 6,
    biome: "temperate",
    difficulty: "normal"
});

// Measured baseline for TRAFFIC_SHORT_MATCH_SPEC (~13s locally, safely < 60s on CI).
// Lower these limits in the same PR when traffic improves; never raise without explaining why.
// With U64 nothing is stuck in it. One short wait is allowed, because any change to the game plays another match.
export const TRAFFIC_SHORT_MATCH_LIMITS = Object.freeze({
    maxStuckEvents: 1,
    maxStuckOver30s: 0,
    maxLostUnitSec: 20,
    maxInsideBuildingEvents: 0,
    maxMovingNoWayEvents: 0
});

let cachedRawData = null;

function loadDefaultRawData() {
    if (cachedRawData) return cachedRawData;
    const dataDir = path.resolve(process.cwd(), "public/assets/data");
    const readJson = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));
    cachedRawData = {
        units: readJson("units.json"),
        buildings: readJson("buildings.json"),
        weapons: readJson("weapons.json"),
        warheads: readJson("warheads.json"),
        armour: readJson("armour.json"),
        factions: readJson("factions.json"),
        rules: readJson("rules.json"),
        emotions: readJson("emotions.json"),
        buildOrders: readJson("buildOrders.json")
    };
    return cachedRawData;
}

/**
 * Load game data with exact warhead -> weapon -> unit/building resolution order.
 */
export function createTrafficGameData(overrides = {}) {
    const defaults = loadDefaultRawData();
    const rawWarheads = overrides.warheads ?? defaults.warheads;
    const rawArmour = overrides.armour ?? defaults.armour;
    const rawWeapons = overrides.weapons ?? defaults.weapons;
    const rawFactions = overrides.factions ?? defaults.factions;
    const rawUnits = overrides.units ?? defaults.units;
    const rawBuildings = overrides.buildings ?? defaults.buildings;

    const warheads = normalizeDefinitions(rawWarheads);
    const armour = normalizeDefinitions(rawArmour);
    const weapons = resolveWarheads(normalizeDefinitions(rawWeapons), warheads);
    const factions = normalizeDefinitions(rawFactions);
    const units = resolveWeapons(normalizeDefinitions(rawUnits), weapons);
    const buildings = resolveWeapons(normalizeDefinitions(rawBuildings), weapons);
    const rules = overrides.rules || defaults.rules;
    const emotions = overrides.emotions || defaults.emotions;
    const buildOrders = overrides.buildOrders || defaults.buildOrders;
    const tileSize = Math.max(rules.tileSize || DEFAULT_TILE_SIZE, DEFAULT_TILE_SIZE);

    return {
        units,
        buildings,
        weapons,
        warheads,
        armour,
        factions,
        rules,
        emotions,
        buildOrders,
        getWeaponInfo: (id) => weapons.get(id) || null,
        getArmourInfo: (id) => armour.get(id) || null,
        getUnitInfo: (id) => units.get(id) || null,
        getBuildingInfo: (id) => buildings.get(id) || null,
        getResourceInfo: (id) => rules.resources?.[id] || { id: id || "crystal" },
        getAvailableUnits: () => [...units.values()],
        getAvailableBuildings: () => [...buildings.values()],
        getUnitsByFaction: (factionId) => rosterForFaction(units, factionId, "units"),
        getBuildingsByFaction: (factionId) => rosterForFaction(buildings, factionId, "buildings"),
        getFactionColor: (factionId) => parseColor((factions.get(factionId) || factions.get(NEUTRAL_FACTION))?.color),
        getTileSize: () => tileSize
    };
}

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const health = entity.getComponent(HealthComponent);
    return !health || (!health.isDead && health.currentHealth > 0);
}

function isMobileGroundUnit(entity) {
    if (!isEntityAlive(entity)) return false;
    const unit = entity.getComponent(UnitComponent);
    const move = entity.getComponent(MovementComponent);
    const pos = entity.getComponent(TransformComponent);
    if (!unit || !move || !pos) return false;
    if (unit.canMove === false || entity.deployed) return false;
    if (move.movementClass === "air" || entity.getComponent(AircraftComponent)) return false;
    if (entity.getComponent(TrainComponent) || entity.getComponent(TrainCarComponent)) return false;
    if (move.speed <= 0) return false;
    const mine = entity.getComponent(MobileMineComponent);
    if (mine?.unpacked) return false;
    return true;
}

function formatWho(unit, entityId, faction) {
    const type = unit?.unitType || "unit";
    const owner = faction || unit?.playerId || unit?.faction || "unknown";
    return `${type}#${entityId} (${owner})`;
}

/**
 * Stateful deterministic observer sampled once per simulation second.
 */
export class TrafficMonitor {
    constructor({
        world,
        tileMap,
        pathfindingSystem = null,
        harvesterSystem = null,
        repairSystem = null,
        buildingDefs = null
    }) {
        this.world = world;
        this.tileMap = tileMap;
        this.tileSize = tileMap?.tileSize || DEFAULT_TILE_SIZE;
        this.pathfindingSystem = pathfindingSystem;
        this.harvesterSystem = harvesterSystem;
        this.repairSystem = repairSystem;
        this.buildingDefs = buildingDefs;

        // Per-entity tracking maps
        this.history = new Map(); // entityId -> [{ tSec, x, y }]
        this.openStuck = new Map(); // entityId -> episode
        this.insideStreak = new Map(); // entityId -> number
        this.openInside = new Map(); // entityId -> episode
        this.noWayStreak = new Map(); // entityId -> number
        this.openNoWay = new Map(); // entityId -> episode
        this.lastDockActiveMs = new Map(); // refineryId -> last simTimeMs active != null

        // Completed incidents
        this.stuckIncidents = [];
        this.insideIncidents = [];
        this.noWayIncidents = [];
        this.sampleCount = 0;
        this.lastSampleSec = 0;
    }

    _updateDockActivity(nowMs) {
        const dockQueues = this.harvesterSystem?.dockQueues;
        if (!dockQueues) return;
        for (const [refineryId, queue] of dockQueues.entries()) {
            if (queue && queue.active !== null && queue.active !== undefined) {
                this.lastDockActiveMs.set(refineryId, nowMs);
            }
        }
    }

    _isHaulerBusyOrQueued(entity, pos, nowMs) {
        const crystal = entity.getComponent(HarvesterComponent);
        const food = entity.getComponent(FoodHarvesterComponent);
        const truck = entity.getComponent(MetalTruckComponent);
        const hauler = crystal || food || truck;
        if (!hauler) return { busy: false, dockingAtHome: false };

        const state = hauler.state;
        const isWorkingState = (
            state === "harvesting"
            || state === "reaping_wheat"
            || state === "collecting_animal"
            || state === "loading"
            || state === "unloading"
        );
        const refineryId = hauler.homeRefineryId;
        let waitingAtWorkingDock = false;
        let nearHomeRefinery = false;
        if (refineryId !== null && refineryId !== undefined) {
            const building = this.world.getEntityById(refineryId);
            if (building && isEntityAlive(building)) {
                const dist = distanceToEdge(pos, building);
                nearHomeRefinery = dist <= Math.max(this.tileSize * 2, hauler.dropoffRadius || this.tileSize * 2);
                const queue = this.harvesterSystem?.dockQueues?.get(refineryId);
                const lastActive = this.lastDockActiveMs.get(refineryId);
                const dockWorking = (queue?.active !== null && queue?.active !== undefined)
                    || (lastActive !== undefined && nowMs - lastActive < DOCK_ACTIVE_PAUSE_MS);
                if (dockWorking && dist <= DOCK_LINE_REACH_TILES * this.tileSize) {
                    waitingAtWorkingDock = state === "queued_for_dock" || state === "waiting_for_refinery" || state === "returning";
                }
            }
        }
        const dockingAtHome = nearHomeRefinery && (state === "unloading" || state === "queued_for_dock");
        return {
            busy: isWorkingState || waitingAtWorkingDock,
            dockingAtHome
        };
    }

    _isRecentlyFiring(entity, nowMs) {
        const combat = entity.getComponent(CombatComponent);
        if (!combat || !combat.lastAttackTime || combat.lastAttackTime <= 0) return false;
        const graceMs = Math.max(
            DEFAULT_FIRING_GRACE_MS,
            (1000 / Math.max(0.1, combat.attackSpeed || 1)) * 1.5
        );
        return (nowMs - combat.lastAttackTime) <= graceMs;
    }

    _isUnpacking(entity) {
        const cmd = entity.getComponent(CommandComponent);
        if (cmd?.currentCommand === "deploy") return true;
        const mine = entity.getComponent(MobileMineComponent);
        return Boolean(mine?.unpacked);
    }

    _isInsideBlockingBuilding(entity, pos, dockingAtHome) {
        if (!this.tileMap || dockingAtHome) return null;
        if (this.repairSystem?.states?.has(entity)) return null;
        const tx = Math.floor(pos.x / this.tileSize);
        const ty = Math.floor(pos.y / this.tileSize);
        const buildingId = this.tileMap.getBuildingAt(tx, ty);
        if (!buildingId || buildingId <= 0) return null;
        const buildingEntity = this.world.getEntityById(buildingId);
        const building = buildingEntity?.getComponent(BuildingComponent);
        if (building && building.blocksGround === false) return null;
        return {
            buildingId,
            buildingType: building?.buildingType || "building"
        };
    }

    _resolveMoveGoal(entity, pos, move) {
        if (move.isMoving && Number.isFinite(move.targetX) && Number.isFinite(move.targetY)) {
            return { x: move.targetX, y: move.targetY, cutOffOrder: false };
        }
        const cmd = entity.getComponent(CommandComponent);
        const target = cmd?.currentCommand === "move" ? cmd.commandTarget : null;
        if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return null;
        if (Math.hypot(target.x - pos.x, target.y - pos.y) <= 2 * this.tileSize) return null;
        const combat = entity.getComponent(CombatComponent);
        if (combat?.target && isEntityAlive(combat.target)) return null;

        const nav = this.pathfindingSystem?.nav;
        if (!nav || !this.tileMap) return null;
        const layer = nav.layer(navClassOf(move), move.navWidth);
        if (!layer) return null;

        const half = move.navWidth / 2;
        const ax = Math.round(onTile(pos.x / this.tileSize - half));
        const ay = Math.round(onTile(pos.y / this.tileSize - half));
        const gx = Math.round(onTile(target.x / this.tileSize - half));
        const gy = Math.round(onTile(target.y / this.tileSize - half));
        const hereFit = layer.nearestFit(ax, ay, -1, 2);
        const goalFit = layer.nearestFit(gx, gy, -1, 2);
        if (goalFit >= 0 && (hereFit < 0 || layer.componentOf(hereFit) !== layer.componentOf(goalFit))) {
            return { x: target.x, y: target.y, cutOffOrder: true };
        }
        return null;
    }

    _checkNoWay(entity, pos, move, moveGoal = null) {
        if (moveGoal?.cutOffOrder) return "disconnected-goal";
        const pathEmpty = !Array.isArray(move.path) || move.path.length === 0 || move.pathIndex >= move.path.length;
        if (pathEmpty) return "empty-path";

        const nav = this.pathfindingSystem?.nav;
        if (!nav || !this.tileMap) return null;
        const layer = nav.layer(navClassOf(move), move.navWidth);
        if (!layer) return null;

        const half = move.navWidth / 2;
        const targetX = moveGoal?.x ?? move.targetX;
        const targetY = moveGoal?.y ?? move.targetY;
        const ax = Math.round(onTile(pos.x / this.tileSize - half));
        const ay = Math.round(onTile(pos.y / this.tileSize - half));
        const gx = Math.round(onTile(targetX / this.tileSize - half));
        const gy = Math.round(onTile(targetY / this.tileSize - half));

        const hereFit = layer.nearestFit(ax, ay, -1, 2);
        if (hereFit < 0) return "no-fit-here";

        const goalFit = layer.nearestFit(gx, gy, -1, 2);
        if (goalFit >= 0 && layer.componentOf(hereFit) !== layer.componentOf(goalFit)) {
            return "disconnected-goal";
        }

        const nextWp = move.path[move.pathIndex];
        if (nextWp && !layer.fits(ax, ay)) {
            const nx = Math.round(onTile(nextWp.x / this.tileSize - half));
            const ny = Math.round(onTile(nextWp.y / this.tileSize - half));
            if (!layer.fits(nx, ny)) return "blocked-step-off-nav";
        }
        return null;
    }

    _describeBuilding(buildingId, fallbackPrefix = "building") {
        const entity = this.world.getEntityById(buildingId);
        const building = entity?.getComponent(BuildingComponent);
        const type = building?.buildingType || "building";
        const def = this.buildingDefs?.get?.(type);
        const isWall = Boolean(def?.isWall || type.includes("wall"));
        return `${isWall ? "wall" : fallbackPrefix} (${type}#${buildingId})`;
    }

    _classifyBlocker(entity, pos, move, noWayReason, moveGoal = null) {
        const crowdBody = this.pathfindingSystem?.crowd?.bodies?.get?.(entity.id);
        const blocker = crowdBody?.blocker;
        if (blocker && blocker.entity) {
            const otherUnit = blocker.unit || blocker.entity.getComponent(UnitComponent);
            if (otherUnit) {
                return formatWho(otherUnit, blocker.id ?? blocker.entity.id, otherUnit.playerId || otherUnit.faction);
            }
        }

        // Nearest living unit within radii + 12px
        const myRadius = bodyRadius(move, this.tileSize);
        let nearestUnit = null;
        let nearestDist = Infinity;
        for (const other of this.world.entities) {
            if (!other || other.id === entity.id || !isEntityAlive(other)) continue;
            const otherUnit = other.getComponent(UnitComponent);
            const otherPos = other.getComponent(TransformComponent);
            const otherMove = other.getComponent(MovementComponent);
            if (!otherUnit || !otherPos || !otherMove) continue;
            if (otherMove.movementClass === "air") continue;
            const reach = myRadius + bodyRadius(otherMove, this.tileSize) + 12;
            const d = Math.hypot(otherPos.x - pos.x, otherPos.y - pos.y);
            if (d <= reach && d < nearestDist) {
                nearestDist = d;
                nearestUnit = { entity: other, unit: otherUnit };
            }
        }
        if (nearestUnit) {
            return formatWho(
                nearestUnit.unit,
                nearestUnit.entity.id,
                nearestUnit.unit.playerId || nearestUnit.unit.faction
            );
        }

        // Check building on current tile or 1 tile ahead toward target
        if (this.tileMap) {
            const tx = Math.floor(pos.x / this.tileSize);
            const ty = Math.floor(pos.y / this.tileSize);
            const hereB = this.tileMap.getBuildingAt(tx, ty);
            if (hereB > 0) return this._describeBuilding(hereB);

            const dx = (moveGoal?.x ?? move.targetX ?? pos.x) - pos.x;
            const dy = (moveGoal?.y ?? move.targetY ?? pos.y) - pos.y;
            const dist = Math.hypot(dx, dy);
            const stepX = dist > 1 ? Math.round(dx / dist) : 0;
            const stepY = dist > 1 ? Math.round(dy / dist) : 0;
            const probeTiles = [];
            if (stepX !== 0 || stepY !== 0) {
                probeTiles.push([tx + stepX, ty + stepY]);
                if (stepX !== 0 && stepY !== 0) {
                    probeTiles.push([tx + stepX, ty], [tx, ty + stepY]);
                }
            } else {
                probeTiles.push([tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]);
            }
            for (const [px, py] of probeTiles) {
                if (px < 0 || py < 0 || px >= this.tileMap.width || py >= this.tileMap.height) continue;
                const bId = this.tileMap.getBuildingAt(px, py);
                if (bId > 0) return this._describeBuilding(bId);
            }
            for (const [px, py] of probeTiles) {
                if (px < 0 || py < 0 || px >= this.tileMap.width || py >= this.tileMap.height) continue;
                const idx = py * this.tileMap.width + px;
                const terrain = this.tileMap.terrain[idx];
                const flags = this.tileMap.flags[idx];
                if ((flags & TILE_FLAGS.IMPASSABLE) !== 0 || terrain === TERRAIN.WATER || terrain === TERRAIN.CLIFF) {
                    const label = terrain === TERRAIN.WATER ? "water" : (terrain === TERRAIN.CLIFF ? "cliff" : "impassable-terrain");
                    return `${label} (${px},${py})`;
                }
            }
        }

        if (noWayReason) return `no-route (${noWayReason})`;
        return "crowd";
    }

    _closeEpisode(openMap, list, entityId) {
        const ep = openMap.get(entityId);
        if (!ep) return;
        ep.durationSec = Number(Math.max(0, ep.endSec - ep.startSec).toFixed(1));
        list.push(ep);
        openMap.delete(entityId);
    }

    sample(simTimeMs = this.world.simTimeMs) {
        const tSec = simTimeMs / 1000;
        this.sampleCount++;
        this.lastSampleSec = tSec;
        this._updateDockActivity(simTimeMs);

        const seenIds = new Set();
        const thresholdPx = STUCK_DISTANCE_TILES * this.tileSize;

        for (const entity of this.world.entities) {
            if (!isMobileGroundUnit(entity)) continue;
            seenIds.add(entity.id);

            const unit = entity.getComponent(UnitComponent);
            const move = entity.getComponent(MovementComponent);
            const pos = entity.getComponent(TransformComponent);
            const faction = unit.playerId || unit.faction || "unknown";
            const who = formatWho(unit, entity.id, faction);
            const tx = Math.floor(pos.x / this.tileSize);
            const ty = Math.floor(pos.y / this.tileSize);

            const haulerInfo = this._isHaulerBusyOrQueued(entity, pos, simTimeMs);
            const unpacking = this._isUnpacking(entity);
            const firing = this._isRecentlyFiring(entity, simTimeMs);
            const powered = hasPower(entity);
            const moveGoal = powered ? this._resolveMoveGoal(entity, pos, move) : null;
            const wantsToMove = Boolean(moveGoal);

            // 1. Inside blocking building (B34)
            const insideInfo = this._isInsideBlockingBuilding(entity, pos, haulerInfo.dockingAtHome);
            if (insideInfo) {
                const streak = (this.insideStreak.get(entity.id) || 0) + 1;
                this.insideStreak.set(entity.id, streak);
                if (streak >= MIN_CONSECUTIVE_ANOMALY_SAMPLES) {
                    const existing = this.openInside.get(entity.id);
                    if (existing) {
                        existing.endSec = tSec;
                        existing.tx = tx;
                        existing.ty = ty;
                    } else {
                        this.openInside.set(entity.id, {
                            kind: "insideBuilding",
                            entityId: entity.id,
                            unitType: unit.unitType,
                            faction,
                            who,
                            tx,
                            ty,
                            startSec: Math.max(0, tSec - (streak - 1)),
                            endSec: tSec,
                            durationSec: streak - 1,
                            buildingType: insideInfo.buildingType,
                            buildingId: insideInfo.buildingId,
                            stoodAgainst: `${insideInfo.buildingType}#${insideInfo.buildingId}`
                        });
                    }
                }
            } else {
                this.insideStreak.delete(entity.id);
                this._closeEpisode(this.openInside, this.insideIncidents, entity.id);
            }

            // 2. Moving with no way to go on
            const eligibleForMoveCheck = wantsToMove && !haulerInfo.busy && !unpacking;
            const noWayReason = eligibleForMoveCheck ? this._checkNoWay(entity, pos, move, moveGoal) : null;
            if (noWayReason) {
                const streak = (this.noWayStreak.get(entity.id) || 0) + 1;
                this.noWayStreak.set(entity.id, streak);
                if (streak >= MIN_CONSECUTIVE_ANOMALY_SAMPLES) {
                    const existing = this.openNoWay.get(entity.id);
                    if (existing) {
                        existing.endSec = tSec;
                        existing.tx = tx;
                        existing.ty = ty;
                        existing.stoodAgainst = noWayReason;
                    } else {
                        this.openNoWay.set(entity.id, {
                            kind: "movingNoWay",
                            entityId: entity.id,
                            unitType: unit.unitType,
                            faction,
                            who,
                            tx,
                            ty,
                            startSec: Math.max(0, tSec - (streak - 1)),
                            endSec: tSec,
                            durationSec: streak - 1,
                            stoodAgainst: noWayReason
                        });
                    }
                }
            } else {
                this.noWayStreak.delete(entity.id);
                this._closeEpisode(this.openNoWay, this.noWayIncidents, entity.id);
            }

            // 3. Stuck (< 0.5 tile span in rolling 10 s window while eligible)
            const eligibleForStuck = eligibleForMoveCheck && !firing;
            if (!eligibleForStuck) {
                this.history.delete(entity.id);
                this._closeEpisode(this.openStuck, this.stuckIncidents, entity.id);
                continue;
            }

            let hist = this.history.get(entity.id);
            if (!hist) {
                hist = [];
                this.history.set(entity.id, hist);
            }
            hist.push({ tSec, x: pos.x, y: pos.y });
            // Samples are 1.0 s apart; allow small floating-point drift from 15 Hz dt accumulation.
            while (hist.length > 0 && (tSec - hist[0].tSec) > STUCK_WINDOW_SEC + 0.25) {
                hist.shift();
            }
            if (hist.length < 2 || (tSec - hist[0].tSec) < STUCK_WINDOW_SEC - 0.25) {
                continue;
            }

            let minX = Infinity;
            let maxX = -Infinity;
            let minY = Infinity;
            let maxY = -Infinity;
            for (const s of hist) {
                if (s.x < minX) minX = s.x;
                if (s.x > maxX) maxX = s.x;
                if (s.y < minY) minY = s.y;
                if (s.y > maxY) maxY = s.y;
            }
            const span = Math.hypot(maxX - minX, maxY - minY);
            if (span < thresholdPx) {
                const blocker = this._classifyBlocker(entity, pos, move, noWayReason, moveGoal);
                const existing = this.openStuck.get(entity.id);
                if (existing) {
                    existing.endSec = tSec;
                    existing.tx = tx;
                    existing.ty = ty;
                    if (existing.stoodAgainst === "crowd" && blocker !== "crowd") {
                        existing.stoodAgainst = blocker;
                    }
                } else {
                    this.openStuck.set(entity.id, {
                        kind: "stuck",
                        entityId: entity.id,
                        unitType: unit.unitType,
                        faction,
                        who,
                        tx,
                        ty,
                        startSec: hist[0].tSec,
                        endSec: tSec,
                        durationSec: Number((tSec - hist[0].tSec).toFixed(1)),
                        stoodAgainst: blocker
                    });
                }
            } else {
                this._closeEpisode(this.openStuck, this.stuckIncidents, entity.id);
            }
        }

        // Flush tracking for units that died, deployed, or were removed.
        for (const id of [...this.history.keys()]) {
            if (!seenIds.has(id)) {
                this.history.delete(id);
                this._closeEpisode(this.openStuck, this.stuckIncidents, id);
            }
        }
        for (const id of [...this.openInside.keys()]) {
            if (!seenIds.has(id)) {
                this.insideStreak.delete(id);
                this._closeEpisode(this.openInside, this.insideIncidents, id);
            }
        }
        for (const id of [...this.insideStreak.keys()]) {
            if (!seenIds.has(id)) this.insideStreak.delete(id);
        }
        for (const id of [...this.openNoWay.keys()]) {
            if (!seenIds.has(id)) {
                this.noWayStreak.delete(id);
                this._closeEpisode(this.openNoWay, this.noWayIncidents, id);
            }
        }
        for (const id of [...this.noWayStreak.keys()]) {
            if (!seenIds.has(id)) this.noWayStreak.delete(id);
        }
    }

    finalize() {
        for (const id of [...this.openStuck.keys()]) {
            this._closeEpisode(this.openStuck, this.stuckIncidents, id);
        }
        for (const id of [...this.openInside.keys()]) {
            this._closeEpisode(this.openInside, this.insideIncidents, id);
        }
        for (const id of [...this.openNoWay.keys()]) {
            this._closeEpisode(this.openNoWay, this.noWayIncidents, id);
        }

        const stuckSorted = [...this.stuckIncidents].sort((a, b) => b.durationSec - a.durationSec || a.startSec - b.startSec);
        const insideSorted = [...this.insideIncidents].sort((a, b) => b.durationSec - a.durationSec || a.startSec - b.startSec);
        const noWaySorted = [...this.noWayIncidents].sort((a, b) => b.durationSec - a.durationSec || a.startSec - b.startSec);

        const over30s = stuckSorted.filter((e) => e.durationSec >= STUCK_LONG_SEC).length;
        const lostUnitSec = Math.round(stuckSorted.reduce((sum, e) => sum + e.durationSec, 0));

        return {
            stuck: {
                events: stuckSorted.length,
                over30s,
                lostUnitSec,
                incidents: stuckSorted
            },
            insideBuilding: {
                events: insideSorted.length,
                incidents: insideSorted
            },
            movingNoWay: {
                events: noWaySorted.length,
                incidents: noWaySorted
            },
            sampleCount: this.sampleCount
        };
    }
}

function buildTerrainSnapshot(tileMap, mapData) {
    const scale = Math.max(1, Math.ceil(Math.max(tileMap.width, tileMap.height) / SNAPSHOT_MAX_SIDE));
    const width = Math.ceil(tileMap.width / scale);
    const height = Math.ceil(tileMap.height / scale);
    const cells = new Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const sx = Math.min(tileMap.width - 1, x * scale);
            const sy = Math.min(tileMap.height - 1, y * scale);
            cells[y * width + x] = tileMap.terrain[sy * tileMap.width + sx];
        }
    }
    const mines = (mapData.stripMines || []).map((site) => ({
        x: Math.round(site.x + (site.width || 0) / 2),
        y: Math.round(site.y + (site.height || 0) / 2)
    }));
    const starts = (mapData.startingPositions || []).map((pos) => ({
        x: Math.round(pos.x),
        y: Math.round(pos.y)
    }));
    return {
        mapWidth: tileMap.width,
        mapHeight: tileMap.height,
        scale,
        width,
        height,
        cells,
        mines,
        starts
    };
}

/**
 * Run a single deterministic real-match headless traffic check.
 */
export async function runTrafficMatch({
    seed = 4,
    players = 4,
    minutes = 10,
    biome = "temperate",
    difficulty = "normal",
    mapTiles = null,
    factions = null,
    verbose = false,
    setupHook = null
} = {}) {
    Entity.nextId = 1;
    const gameData = createTrafficGameData();
    const tileSize = gameData.getTileSize();
    const resolvedSize = Number.isInteger(mapTiles) && mapTiles >= 48
        ? { width: mapTiles, height: mapTiles }
        : getMapSizeForPlayers(players, gameData.rules.mapSizes);

    const origLog = console.log;
    const origInfo = console.info;
    const origWarn = console.warn;
    if (!verbose) {
        console.log = () => {};
        console.info = () => {};
        console.warn = () => {};
    }
    let mapData;
    try {
        mapData = await createCompetitiveGenerator(players, {
            seed,
            width: resolvedSize.width,
            height: resolvedSize.height,
            biome
        }).generateMap({ seed });
    } finally {
        if (!verbose) {
            console.log = origLog;
            console.info = origInfo;
            console.warn = origWarn;
        }
    }

    const tileGrid = mapDataToTileGrid(mapData, tileSize);
    tileGrid.stripMines = JSON.parse(JSON.stringify(tileGrid.stripMines || []));
    tileGrid.dieselSeeps = JSON.parse(JSON.stringify(tileGrid.dieselSeeps || []));
    const tileMap = TileMap.fromTileGrid(tileGrid);

    const rawPlayers = Array.from({ length: players }, (_, i) => ({
        faction: Array.isArray(factions) && factions[i] ? factions[i] : FACTION_IDS[i % FACTION_IDS.length],
        isHuman: false,
        aiDifficulty: difficulty,
        team: players > 2 ? String((i % 2) + 1) : "none"
    }));
    const { players: playerEntries } = normalizeMatchPlayers(rawPlayers, {
        playerFaction: rawPlayers[0].faction,
        playerId: null
    });
    const sideIds = playerEntries.map((p) => p.id);

    const world = new World();
    const match = createMatchState({
        startingCredits: gameData.rules.startingCredits,
        startingResources: gameData.rules.startingResources,
        factions: sideIds,
        players: playerEntries,
        timeOfDay: "cycle"
    });
    const commandSystem = new CommandSystem({ defaultPlayerId: sideIds[0] });
    const entityFactory = new EntityFactory(world, gameData, null, { headless: true });

    // Real GameScene.enter() system stack (zero rendering systems).
    world.addSystem(new DayNightSystem(world, {
        match,
        tileMap,
        rules: gameData.rules?.dayNight,
        towns: [],
        factions: sideIds
    }));
    world.addSystem(new WindSystem(world, {
        getSeed: () => mapData.metadata?.seed ?? seed,
        match,
        rules: gameData.rules?.wind
    }));
    world.addSystem(new GroundSystem(world, tileMap.ground));
    world.addSystem(new MovementSystem(world));
    const pathfindingSystem = new PathfindingSystem(world, tileMap);
    pathfindingSystem.prepare(gameData.getAvailableUnits().map((unit) => ({
        movementClass: movementClassOf(unit),
        navWidth: navWidthOf(unit)
    })));
    world.addSystem(pathfindingSystem);
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world, null, {
        tileMap,
        rimRangeBonusTiles: gameData.rules.bolideAnomaly?.rimRangeBonusTiles ?? 1
    }));
    world.addSystem(new ProjectileSystem(world, {
        tileSize,
        friendlyFire: gameData.rules.friendlyFire,
        tileMap,
        getCraters: () => tileGrid.bolideCraters || tileMap.bolideCraters || [],
        anomalyRules: gameData.rules.bolideAnomaly,
        veterancyRules: gameData.rules.veterancy
    }));
    world.addSystem(new UnitDeathSystem(world, { unitDefs: gameData.units }));
    world.addSystem(new BuildingDamageSystem(world));
    world.addSystem(new AISystem(world));
    world.addSystem(new VeterancySystem(world, { rules: gameData.rules.veterancy }));
    world.addSystem(new EmotionSystem(world, {
        rules: gameData.emotions,
        tileSize,
        tileMap,
        matchState: match
    }));

    const powerSystem = new PowerSystem(world, {
        buildingDefs: gameData.buildings,
        tileSize,
        match,
        rules: gameData.rules
    });
    world.addSystem(new BaseStockSystem(world, { match, tileSize, buildingDefs: gameData.buildings }));
    world.addSystem(powerSystem);
    world.addSystem(new PollutionSystem(world, {
        match,
        buildingDefs: gameData.buildings,
        rules: gameData.rules?.smog,
        getMap: () => tileMap
    }));
    const progressSystem = new BuildingProgressSystem(world, {
        match,
        tileSize,
        buildingDefs: gameData.buildings
    });
    world.addSystem(progressSystem);
    const repairSystem = new RepairSystem(world, { match, rules: gameData.rules.repair, tileSize });
    world.addSystem(repairSystem);
    world.addSystem(new SpecialistAndHeroSystem(world, { tileSize }));
    world.addSystem(new MineSystem(world, { tileMap, tileSize }));
    const baseSystem = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory,
        buildingDefs: gameData.buildings,
        unitDefs: gameData.units,
        rules: gameData.rules,
        power: powerSystem,
        progress: progressSystem,
        pathfinding: pathfindingSystem
    });
    world.addSystem(baseSystem);
    const transportSystem = new TransportSystem(world, {
        match,
        rules: gameData.rules,
        base: baseSystem,
        entityFactory,
        tileSize
    });
    world.addSystem(transportSystem);
    const economy = new MatchEconomy({
        world,
        match,
        tileMap,
        terrain: { grid: tileGrid, invalidateTile() {} },
        entityFactory,
        pathfinding: pathfindingSystem
    });
    baseSystem.onFarmUpgraded = (farm) => economy.herds.stock(farm);
    economy.populate(mapData.resources, biome);
    const supplySystem = new SupplySystem(world, {
        match,
        rules: gameData.rules.supply,
        upgrades: gameData.rules.upgrades,
        tileMap
    });
    world.addSystem(supplySystem);

    // Spawn starting units per player matching GameScene.spawnStartingUnits().
    const starts = mapData.startingPositions || [];
    for (let i = 0; i < Math.min(starts.length, playerEntries.length); i++) {
        const player = playerEntries[i];
        const loadout = startingLoadoutForFaction(gameData.units, player.faction);
        const specs = getStartingUnitSpecs({
            startPosition: starts[i],
            faction: player.faction,
            playerId: player.id,
            team: player.team,
            colorIndex: player.colorIndex,
            tileSize,
            loadout
        });
        for (const spec of specs) {
            entityFactory.createUnit(spec.unitId, spec.x, spec.y, player.id);
        }
    }

    const skirmishAI = new SkirmishMatchAI({
        world,
        match,
        commandSystem,
        baseSystem,
        powerSystem,
        transportSystem,
        supplySystem,
        tileMap,
        stripMines: tileGrid.stripMines,
        dieselSeeps: tileGrid.dieselSeeps,
        startingPositions: starts,
        players: playerEntries,
        humanPlayerId: null,
        humanPlayerFaction: null,
        seed: mapData.metadata?.seed ?? seed,
        buildOrders: gameData.buildOrders,
        applyStartingBonus: true
    });

    if (typeof setupHook === "function") {
        setupHook({
            world,
            match,
            tileMap,
            tileGrid,
            commandSystem,
            entityFactory,
            pathfindingSystem,
            economy,
            skirmishAI,
            gameData,
            playerEntries
        });
    }

    const monitor = new TrafficMonitor({
        world,
        tileMap,
        pathfindingSystem,
        harvesterSystem: economy.harvesterSystem,
        repairSystem,
        buildingDefs: gameData.buildings
    });

    const maxTicks = Math.max(1, Math.round(minutes * 60 * DEFAULT_SIM_TICK_HZ));
    for (let tick = 1; tick <= maxTicks; tick++) {
        skirmishAI.update(SIM_DT_SEC, { tick: world.tick });
        commandSystem.processTick(world.tick + 1, {
            world,
            match,
            buildingDefs: gameData.buildings,
            pathfindingSystem,
            supplySystem,
            sellBuilding: (entity) => progressSystem.sell(entity),
            onEvent: (event) => baseSystem.handleCommand(event)
        });
        world.update(SIM_DT_SEC);
        if (tick % SAMPLE_INTERVAL_TICKS === 0) {
            monitor.sample(world.simTimeMs);
        }
    }

    const report = monitor.finalize();
    let livingUnits = 0;
    for (const entity of world.entities) {
        if (isEntityAlive(entity) && entity.hasComponent(UnitComponent)) livingUnits++;
    }
    const mapSnapshot = buildTerrainSnapshot(tileMap, mapData);
    const durationSec = Number((world.simTimeMs / 1000).toFixed(1));
    const ticks = world.tick;

    skirmishAI.destroy();
    world.destroy();

    return {
        seed,
        players,
        minutes,
        biome,
        difficulty,
        mapTiles: tileMap.width,
        durationSec,
        ticks,
        livingUnits,
        ...report,
        mapSnapshot
    };
}

/**
 * Evaluate a completed traffic report against ratchet limits.
 * Failure messages explicitly name offending units, tiles, durations, and blockers.
 */
export function evaluateTrafficLimits(result, limits = TRAFFIC_SHORT_MATCH_LIMITS) {
    const reasons = [];
    const describe = (e) => `${e.who} at (${e.tx},${e.ty}) for ${e.durationSec}s stood against ${e.stoodAgainst}`;

    if (result.stuck.events > limits.maxStuckEvents) {
        const top = result.stuck.incidents.slice(0, 3).map(describe).join("; ");
        reasons.push(`stuck events ${result.stuck.events} > ${limits.maxStuckEvents}${top ? ` [${top}]` : ""}`);
    }
    if (result.stuck.over30s > limits.maxStuckOver30s) {
        const top = result.stuck.incidents.filter((e) => e.durationSec >= STUCK_LONG_SEC).slice(0, 3).map(describe).join("; ");
        reasons.push(`stuck >=30s ${result.stuck.over30s} > ${limits.maxStuckOver30s}${top ? ` [${top}]` : ""}`);
    }
    if (result.stuck.lostUnitSec > limits.maxLostUnitSec) {
        const top = result.stuck.incidents.slice(0, 3).map(describe).join("; ");
        reasons.push(`lost unit-seconds ${result.stuck.lostUnitSec} > ${limits.maxLostUnitSec}${top ? ` [${top}]` : ""}`);
    }
    if (result.insideBuilding.events > limits.maxInsideBuildingEvents) {
        const top = result.insideBuilding.incidents.slice(0, 3).map(describe).join("; ");
        reasons.push(`inside-building events ${result.insideBuilding.events} > ${limits.maxInsideBuildingEvents}${top ? ` [${top}]` : ""}`);
    }
    if (result.movingNoWay.events > limits.maxMovingNoWayEvents) {
        const top = result.movingNoWay.incidents.slice(0, 3).map(describe).join("; ");
        reasons.push(`moving-no-way events ${result.movingNoWay.events} > ${limits.maxMovingNoWayEvents}${top ? ` [${top}]` : ""}`);
    }

    return {
        passed: reasons.length === 0,
        reasons
    };
}

export function assertTrafficLimits(result, limits = TRAFFIC_SHORT_MATCH_LIMITS) {
    const check = evaluateTrafficLimits(result, limits);
    if (!check.passed) {
        throw new Error(
            `Traffic check failed (seed=${result.seed}, ${result.players}p, ${result.minutes}m): ${check.reasons.join(" | ")}`
        );
    }
    return check;
}

export function formatTrafficTable(results) {
    const header = "| Seed | Players | Min | Map | Living | Stuck | >=30s | Lost unit-s | Inside bldg | Moving no way |";
    const sep = "| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |";
    const rows = results.map((r) => (
        `| ${r.seed} | ${r.players} | ${r.minutes} | ${r.mapTiles}x${r.mapTiles} | ${r.livingUnits} | ${r.stuck.events} | ${r.stuck.over30s} | ${r.stuck.lostUnitSec} | ${r.insideBuilding.events} | ${r.movingNoWay.events} |`
    ));
    return [header, sep, ...rows].join("\n");
}

const TERRAIN_CHARS = {
    [TERRAIN.WATER]: "~",
    [TERRAIN.SHORE]: ",",
    [TERRAIN.GROUND]: ".",
    [TERRAIN.EARTH]: ":",
    [TERRAIN.ROAD]: "=",
    [TERRAIN.CLIFF]: "^",
    [TERRAIN.TREES]: "T",
    [TERRAIN.CRYSTAL]: "*",
    [TERRAIN.BRIDGE]: "#"
};

export function renderAsciiTrafficMap(result, { cols = 48, rows = 24 } = {}) {
    const snap = result.mapSnapshot;
    if (!snap) return "(no map snapshot)";
    const grid = Array.from({ length: rows }, (_, ry) => Array.from({ length: cols }, (_, cx) => {
        const sx = Math.min(snap.width - 1, Math.floor((cx / cols) * snap.width));
        const sy = Math.min(snap.height - 1, Math.floor((ry / rows) * snap.height));
        return TERRAIN_CHARS[snap.cells[sy * snap.width + sx]] || ".";
    }));
    const toCell = (tx, ty) => [
        Math.max(0, Math.min(cols - 1, Math.floor((tx / snap.mapWidth) * cols))),
        Math.max(0, Math.min(rows - 1, Math.floor((ty / snap.mapHeight) * rows)))
    ];
    for (const m of snap.mines || []) {
        const [cx, cy] = toCell(m.x, m.y);
        grid[cy][cx] = "M";
    }
    for (const s of snap.starts || []) {
        const [cx, cy] = toCell(s.x, s.y);
        grid[cy][cx] = "B";
    }
    for (const e of result.movingNoWay.incidents) {
        const [cx, cy] = toCell(e.tx, e.ty);
        grid[cy][cx] = "?";
    }
    for (const e of result.stuck.incidents) {
        const [cx, cy] = toCell(e.tx, e.ty);
        if (e.durationSec >= STUCK_LONG_SEC) grid[cy][cx] = "X";
        else if (grid[cy][cx] !== "X") grid[cy][cx] = "s";
    }
    for (const e of result.insideBuilding.incidents) {
        const [cx, cy] = toCell(e.tx, e.ty);
        grid[cy][cx] = "!";
    }
    return grid.map((line) => line.join("")).join("\n");
}

/**
 * Run traffic matches across a bounded pool of native Node ESM worker processes
 * to avoid `babel-jest` VM overhead while running the real game ECS stack.
 */
export async function runTrafficBatchParallel(jobs, { concurrency } = {}) {
    if (!Array.isArray(jobs) || jobs.length === 0) return [];
    const defaultWorkers = process.env.JEST_WORKER_ID ? 2 : Math.min(4, os.cpus()?.length || 2);
    const workerCount = Math.max(1, Math.min(jobs.length, Number(concurrency) || defaultWorkers));
    const workerPath = path.resolve(process.cwd(), "src/ai/headless/trafficWorker.js");

    return new Promise((resolve, reject) => {
        const results = new Array(jobs.length);
        const procs = [];
        let next = 0;
        let done = 0;
        let settled = false;

        const cleanup = () => {
            for (const p of procs) {
                if (!p.killed && p.exitCode === null) p.kill();
            }
        };
        const fail = (err) => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(err);
        };
        const dispatch = (proc) => {
            if (next < jobs.length) {
                const idx = next++;
                proc.stdin.write(`${JSON.stringify({ idx, opts: jobs[idx] })}\n`);
            } else {
                proc.stdin.end();
            }
        };

        for (let i = 0; i < workerCount; i++) {
            const proc = spawn(process.execPath, [workerPath], {
                cwd: process.cwd(),
                stdio: ["pipe", "pipe", "pipe"]
            });
            procs.push(proc);
            let buf = "";
            let stderr = "";

            proc.stderr.on("data", (chunk) => {
                stderr += chunk.toString();
            });
            proc.stdout.on("data", (chunk) => {
                if (settled) return;
                buf += chunk.toString();
                let nl;
                while ((nl = buf.indexOf("\n")) >= 0) {
                    const line = buf.slice(0, nl);
                    buf = buf.slice(nl + 1);
                    if (!line.trim()) continue;
                    let msg;
                    try {
                        msg = JSON.parse(line);
                    } catch (err) {
                        fail(new Error(`Invalid traffic worker output: ${err.message}\n${line}`));
                        return;
                    }
                    if (msg.error) {
                        fail(new Error(`Traffic worker error: ${msg.error}`));
                        return;
                    }
                    results[msg.idx] = msg.res;
                    done++;
                    if (done === jobs.length) {
                        settled = true;
                        cleanup();
                        resolve(results);
                        return;
                    }
                    dispatch(proc);
                }
            });
            proc.on("error", fail);
            proc.on("exit", (code) => {
                if (!settled && done < jobs.length && code !== 0) {
                    fail(new Error(`Traffic worker exited with code ${code}${stderr ? `: ${stderr.trim()}` : ""}`));
                }
            });
            dispatch(proc);
        }
    });
}
