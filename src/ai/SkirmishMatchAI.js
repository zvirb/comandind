/**
 * Live Skirmish AI orchestrator wired into `GameScene` (AI02, AI04, AI05, AI06, AI07, AI09, AI10, AI18).
 *
 * Activates exclusively for non-human AI slots in `matchPlayers`, leaving human
 * player units untouched. Submits every mutating order through the exact same
 * `CommandSystem.enqueue()` path as a human player.
 *
 * Pure deterministic simulation module: zero DOM, PIXI, Date.now(),
 * performance.now(), or Math.random().
 */

import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { producerCapabilityForUnit, resolveForFaction, roleOf } from "../data/capabilities.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { canDeployMcv, isMcvEntity } from "../ecs/deploy/McvDeploySystem.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import {
    MobileMineComponent,
    SOLID_SEAM_RESOURCES,
    isMobileMineEntity,
    isSeamPocketOccupied
} from "../ecs/economy/MobileMineSystem.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { VisibilityGrid } from "../fog/VisibilityGrid.js";
import { sightOf } from "../fog/RadarContacts.js";
import { atBase, baseAt, basesOf } from "../game/baseStocks.js";
import { addFactionResource, canFactionAfford, getFactionResources } from "../game/matchState.js";
import { getMissingResources } from "../game/resources.js";
import { ScoutIntel, chooseNextCounterUnit } from "./army/ArmyComposer.js";
import { BuildOrderExecutor, selectBuildOrder } from "./buildOrders/buildOrders.js";
import { applyDifficultyStartingBonus, getDifficultyProfile } from "./difficulty/AIDifficulty.js";
import { LineNetworkController, findBuildingPlacementNearBase } from "./logistics/LineNetworkController.js";
import { AttackWavePlanner } from "./tactics/AttackWavePlanner.js";
import { BaseDefenceResponder } from "./tactics/BaseDefenceResponder.js";
import { createMicroControllerForDifficulty, extractMicroSnapshot } from "./tactics/UnitMicroController.js";

const MACRO_COOLDOWN_MS = Object.freeze({
    easy: 4500,
    normal: 2800,
    hard: 250,
    brutal: 120
});

const REMEMBERED_UNIT_TTL_MS = 90000;
const TRADE_COOLDOWN_MS = 1000;
const SCOUT_REISSUE_MS = 6000;
const WAVE_SEARCH_REISSUE_MS = 6000;
const SURPLUS_RESERVE_FOR_TRADE = 24;
const SURPLUS_RESERVE_POST_OPENING = 32;

function dist(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function isAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent(HealthComponent);
    return !hp || !hp.isDead;
}

function findNearestPassablePoint(tileMap, wx, wy, maxRadius = 10) {
    if (!tileMap || typeof tileMap.inBounds !== "function") return { x: wx, y: wy };
    const { tileSize } = tileMap;
    const cx = Math.max(0, Math.min(tileMap.width - 1, Math.floor(wx / tileSize)));
    const cy = Math.max(0, Math.min(tileMap.height - 1, Math.floor(wy / tileSize)));
    const canWalk = (tx, ty) => (
        tileMap.inBounds(tx, ty)
        && (typeof tileMap.isPassable !== "function" || tileMap.isPassable(tx, ty, "tracked", { ignoreOccupancy: true }))
    );
    if (canWalk(cx, cy)) return { x: (cx + 0.5) * tileSize, y: (cy + 0.5) * tileSize };
    for (let r = 1; r <= maxRadius; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const tx = cx + dx;
                const ty = cy + dy;
                if (canWalk(tx, ty)) return { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize };
            }
        }
    }
    return { x: (cx + 0.5) * tileSize, y: (cy + 0.5) * tileSize };
}

function findNearestValidMcvSpot(entity, tileMap) {
    const t = entity.getComponent(TransformComponent);
    if (!t || !tileMap) return null;
    const { tileSize } = tileMap;
    const startTx = Math.floor(t.x / tileSize);
    const startTy = Math.floor(t.y / tileSize);
    const fakeTransform = { x: t.x, y: t.y };
    const fakeEntity = {
        id: entity.id,
        destroyed: false,
        getComponent: (Comp) => {
            if (Comp === TransformComponent) return fakeTransform;
            return entity.getComponent(Comp);
        }
    };

    for (let r = 1; r <= 12; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const cx = startTx + dx;
                const cy = startTy + dy;
                if (!tileMap.inBounds(cx, cy)) continue;
                fakeTransform.x = (cx + 0.5) * tileSize;
                fakeTransform.y = (cy + 0.5) * tileSize;
                const check = canDeployMcv({ entity: fakeEntity, tileMap, tileSize });
                if (check.valid || check.reason === "occupied-unit") {
                    return { x: fakeTransform.x, y: fakeTransform.y };
                }
            }
        }
    }
    return null;
}

function findBestFreeSeamTile(world, stripMines, fromX, fromY, tileSize, {
    preferredResource = null,
    excludeEntityId = null,
    reservedPockets = null
} = {}) {
    if (!Array.isArray(stripMines) || stripMines.length === 0) return null;

    const search = (resourceFilter) => {
        let best = null;
        let bestDist = Infinity;
        for (const site of stripMines) {
            if (!site || !Array.isArray(site.seamTiles)) continue;
            const siteResource = site.resourceType || null;
            for (const seam of site.seamTiles) {
                if (!seam || seam.depleted) continue;
                const resType = seam.resourceType || siteResource;
                if (resType && !SOLID_SEAM_RESOURCES.includes(resType)) continue;
                if (resourceFilter && resType !== resourceFilter) continue;
                const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
                const pocketKey = `${site.id}:${pocketId}`;
                if (isSeamPocketOccupied(world, site.id, pocketId, excludeEntityId)) continue;
                if (reservedPockets && reservedPockets.has(pocketKey)) continue;
                const px = (seam.x + 0.5) * tileSize;
                const py = (seam.y + 0.5) * tileSize;
                const d = dist(fromX, fromY, px, py);
                if (d < bestDist) {
                    bestDist = d;
                    best = {
                        x: px,
                        y: py,
                        tx: seam.x,
                        ty: seam.y,
                        siteId: site.id,
                        pocketId,
                        pocketKey,
                        resourceType: resType
                    };
                }
            }
        }
        return best;
    };

    if (preferredResource) {
        const match = search(preferredResource);
        if (match) return match;
    }
    return search(null);
}

function resolveAiSlots(players, humanPlayerFaction) {
    if (!Array.isArray(players) || players.length === 0) return [];
    const hasHuman = players.some((p) => p && p.isHuman === true);
    const seenFactions = new Set();
    const out = [];
    for (const p of players) {
        if (!p || !p.faction) continue;
        const isComputer = Boolean(p.aiDifficulty || p.isHuman === false);
        if (!isComputer) continue;
        if (hasHuman && p.faction === humanPlayerFaction) continue;
        if (seenFactions.has(p.faction)) continue;
        seenFactions.add(p.faction);
        out.push(p);
    }
    return out;
}

function hasCompletedBuilding(completedBuildings, buildingId, buildingDefs, faction) {
    if (!completedBuildings || !buildingId) return false;
    if (completedBuildings.has(buildingId)) return true;
    const resolved = buildingDefs ? resolveForFaction(buildingId, "buildings", faction, buildingDefs) : null;
    if (resolved && completedBuildings.has(resolved)) return true;
    const targetRole = buildingDefs ? roleOf(buildingId, buildingDefs, faction, "buildings") : buildingId;
    if (targetRole && completedBuildings.has(targetRole)) return true;
    return false;
}

function getBasePoolSnapshot(match, faction, base) {
    return atBase(match, faction, base, (stock) => ({ ...getFactionResources(stock, faction) }));
}

function buildSearchWaypoints(tileMap, hqPos) {
    const worldW = (tileMap?.width || 64) * (tileMap?.tileSize || 48);
    const worldH = (tileMap?.height || 64) * (tileMap?.tileSize || 48);
    const raw = [
        { x: worldW - hqPos.x, y: worldH - hqPos.y },
        { x: worldW - hqPos.x, y: hqPos.y },
        { x: hqPos.x, y: worldH - hqPos.y },
        { x: worldW * 0.5, y: worldH * 0.5 },
        { x: worldW * 0.25, y: worldH * 0.25 },
        { x: worldW * 0.75, y: worldH * 0.25 },
        { x: worldW * 0.25, y: worldH * 0.75 },
        { x: worldW * 0.75, y: worldH * 0.75 }
    ];
    return raw.map((pt) => findNearestPassablePoint(tileMap, pt.x, pt.y, 14));
}

/**
 * Coordinates all computer AI players inside a live `GameScene` match.
 */
export class SkirmishMatchAI {
    constructor({
        world,
        match,
        commandSystem,
        baseSystem,
        powerSystem = null,
        transportSystem = null,
        tileMap,
        stripMines = [],
        players = [],
        humanPlayerFaction = null,
        seed = 1,
        buildOrders = null,
        openingIds = null,
        attackThreshold = null
    }) {
        this.world = world;
        this.match = match;
        this.commandSystem = commandSystem;
        this.baseSystem = baseSystem;
        this.powerSystem = powerSystem;
        this.transportSystem = transportSystem;
        this.tileMap = tileMap;
        this.stripMines = stripMines;
        this.controllers = [];

        const aiSlots = resolveAiSlots(players, humanPlayerFaction);
        aiSlots.forEach((slot, idx) => {
            const faction = slot.faction;
            const difficulty = getDifficultyProfile(slot.aiDifficulty || "normal");
            applyDifficultyStartingBonus(match, faction, difficulty.id);

            const openingOpts = {
                seed: Math.trunc(Number(seed) || 1) + idx * 31,
                ...(buildOrders ? { buildOrders } : {}),
                ...(openingIds?.[faction] ? { openingId: openingIds[faction] } : {})
            };
            const opening = selectBuildOrder(faction, openingOpts);
            const executor = new BuildOrderExecutor({
                faction,
                opening,
                buildingDefs: baseSystem?.buildingDefs || null,
                unitDefs: baseSystem?.unitDefs || null,
                techTiers: baseSystem?.rules?.techTiers
            });
            const minWaveSize = Number.isInteger(attackThreshold) && attackThreshold > 0
                ? attackThreshold
                : difficulty.attackThreshold;

            this.controllers.push({
                faction,
                difficulty,
                macroCooldownMs: MACRO_COOLDOWN_MS[difficulty.id] ?? 1000,
                executor,
                scoutIntel: new ScoutIntel(),
                visibilityGrid: null,
                knownEnemies: new Map(),
                logistics: new LineNetworkController({ faction, playerId: faction }),
                defence: new BaseDefenceResponder(),
                waves: new AttackWavePlanner({ minWaveSize }),
                micro: createMicroControllerForDifficulty(difficulty.id),
                elapsedMs: difficulty.decisionIntervalMs,
                lastDeployOrderMs: new Map(),
                mineTargetPockets: new Map(),
                pendingBuilds: [],
                lastBuildOrderMs: -Infinity,
                lastUnitOrderMs: -Infinity,
                lastPlaceOrderMs: -Infinity,
                lastTradeMs: -Infinity,
                scoutUnitId: null,
                searchWaypoints: null,
                searchWaypointIdx: 0,
                lastScoutOrderMs: -Infinity,
                lastWaveSearchMs: -Infinity,
                commandsIssued: 0,
                attacksLaunched: 0
            });
        });
    }

    get activeCount() {
        return this.controllers.length;
    }

    setStripMines(stripMines) {
        this.stripMines = Array.isArray(stripMines) ? stripMines : [];
    }

    _enqueue(ctrl, type, payload, tick) {
        ctrl.commandsIssued += 1;
        this.commandSystem.enqueue(type, payload, {
            tick: tick + 1,
            playerId: ctrl.faction
        });
    }

    _syncIntel(ctrl, simTimeMs) {
        const { width, height, tileSize } = this.tileMap;
        if (!ctrl.visibilityGrid || ctrl.visibilityGrid.width !== width || ctrl.visibilityGrid.height !== height) {
            ctrl.visibilityGrid = new VisibilityGrid(width, height);
        }
        const own = [];
        const candidates = [];
        for (const entity of this.world.entities) {
            if (!isAlive(entity) || !entity.hasComponent(TransformComponent)) continue;
            const owner = sideOf(entity);
            if (owner === ctrl.faction) own.push(entity);
            else if (owner !== null) candidates.push(entity);
        }
        ctrl.visibilityGrid.syncEntities(own, {
            tileSize,
            getSightRadius: (entity) => sightOf(entity, tileSize)
        });

        const visibleEnemyIds = new Set();
        for (const entity of candidates) {
            const b = entity.getComponent(BuildingComponent);
            if (b?.buried) continue;
            const t = entity.getComponent(TransformComponent);
            const tx = Math.floor(t.x / tileSize);
            const ty = Math.floor(t.y / tileSize);
            if (!ctrl.visibilityGrid.isTileVisible(ctrl.faction, tx, ty)) continue;
            visibleEnemyIds.add(entity.id);
            const u = entity.getComponent(UnitComponent);
            const itemId = u?.unitType || b?.buildingType;
            if (itemId) ctrl.scoutIntel.recordSighting(entity.id, itemId, simTimeMs);
            const hp = entity.getComponent(HealthComponent);
            ctrl.knownEnemies.set(entity.id, {
                id: entity.id,
                itemId: itemId || (b ? "building" : "unit"),
                type: itemId || (b ? "building" : "unit"),
                isBuilding: Boolean(b),
                x: t.x,
                y: t.y,
                tx,
                ty,
                health: hp ? hp.currentHealth : 100,
                maxHealth: hp ? hp.maxHealth : 100,
                lastSeenMs: simTimeMs
            });
        }

        // Forget remembered enemies if we currently see their last tile and they are gone,
        // or if a mobile unit sighting expired.
        for (const [id, mem] of ctrl.knownEnemies.entries()) {
            if (visibleEnemyIds.has(id)) continue;
            const tileVisible = ctrl.visibilityGrid.isTileVisible(ctrl.faction, mem.tx, mem.ty);
            if (tileVisible) {
                ctrl.knownEnemies.delete(id);
                ctrl.scoutIntel.removeEntity(id);
            } else if (!mem.isBuilding && simTimeMs - mem.lastSeenMs > REMEMBERED_UNIT_TTL_MS) {
                ctrl.knownEnemies.delete(id);
            }
        }

        ctrl.scoutIntel.pruneStale(simTimeMs);
        return visibleEnemyIds;
    }

    _collectState(ctrl, tick) {
        // Prune pending build orders whose execution tick has already passed.
        ctrl.pendingBuilds = ctrl.pendingBuilds.filter((entry) => entry.tick >= tick);

        const completedBuildings = new Set();
        const ownedCounts = {};
        const queuedCounts = {};
        const mobileMines = [];
        const activeMiningResources = new Set();
        const haulingResources = new Set();
        let usableMineCount = 0;
        let spentMineCount = 0;
        let truckCount = 0;

        const buildingDefs = this.baseSystem?.buildingDefs || null;
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            if (b && b.faction === ctrl.faction) {
                if (!b.constructing) {
                    completedBuildings.add(b.buildingType);
                    if (buildingDefs) completedBuildings.add(roleOf(b.buildingType, buildingDefs, ctrl.faction, "buildings"));
                    ownedCounts[b.buildingType] = (ownedCounts[b.buildingType] || 0) + 1;
                } else if (!b.selling) {
                    // Count buildings currently rising on the map so the HQ never double-orders them.
                    queuedCounts[b.buildingType] = (queuedCounts[b.buildingType] || 0) + 1;
                }
            }
            const u = entity.getComponent(UnitComponent);
            if (u && u.faction === ctrl.faction) {
                ownedCounts[u.unitType] = (ownedCounts[u.unitType] || 0) + 1;
                if (isMobileMineEntity(entity)) {
                    const mine = entity.getComponent(MobileMineComponent);
                    if (!mine || !mine.unpacked) {
                        mobileMines.push(entity);
                        usableMineCount += 1;
                    } else if (mine.state !== "seam_depleted" && !mine.isSpent()) {
                        usableMineCount += 1;
                        if (mine.resourceType) activeMiningResources.add(mine.resourceType);
                    } else {
                        spentMineCount += 1;
                    }
                }
                const truck = entity.getComponent(MetalTruckComponent);
                if (truck) {
                    truckCount += 1;
                    if (!truck.isEmpty() && truck.carriedResourceType) {
                        haulingResources.add(truck.carriedResourceType);
                    }
                }
            }
        }

        const yardState = this.baseSystem.yardOf(ctrl.faction);
        for (const id of yardState.ready) {
            queuedCounts[id] = (queuedCounts[id] || 0) + 1;
        }
        for (const entry of yardState.queue.items) {
            queuedCounts[entry.itemId] = (queuedCounts[entry.itemId] || 0) + 1;
        }
        for (const uQueue of Object.values(yardState.unitQueues || {})) {
            for (const entry of uQueue?.items || []) {
                queuedCounts[entry.itemId] = (queuedCounts[entry.itemId] || 0) + 1;
            }
        }
        for (const entry of ctrl.pendingBuilds) {
            queuedCounts[entry.itemId] = (queuedCounts[entry.itemId] || 0) + 1;
        }

        return {
            completedBuildings,
            ownedCounts,
            queuedCounts,
            mobileMines,
            activeMiningResources,
            haulingResources,
            usableMineCount,
            spentMineCount,
            truckCount,
            yardState
        };
    }

    _getItemDef(step) {
        if (!step) return null;
        return step.category === "building"
            ? this.baseSystem?.buildingDefs?.get(step.itemId) || null
            : this.baseSystem?.unitDefs?.get(step.itemId) || null;
    }

    _choosePreferredSeamResource(ctrl, state, basePool) {
        const remainingSteps = ctrl.executor.getRemainingSteps({
            ownedCounts: state.ownedCounts,
            queuedCounts: state.queuedCounts
        });

        // 1. Immediate opening step shortage (prefer missing solid resource not already mined).
        for (const step of remainingSteps) {
            const def = this._getItemDef(step);
            if (!def?.costs) continue;
            let worstRes = null;
            let worstDeficit = 0;
            for (const res of SOLID_SEAM_RESOURCES) {
                if (state.activeMiningResources.has(res)) continue;
                const deficit = (Number(def.costs[res]) || 0) - (Number(basePool?.[res]) || 0);
                if (deficit > worstDeficit) {
                    worstDeficit = deficit;
                    worstRes = res;
                }
            }
            if (worstRes) return worstRes;
        }

        // 2. Projected opening balance when starting stock covers immediate steps.
        if (remainingSteps.length > 0) {
            const totalNeed = { steel: 0, concrete: 0, copper: 0 };
            for (const step of remainingSteps) {
                const def = this._getItemDef(step);
                if (!def?.costs) continue;
                for (const res of SOLID_SEAM_RESOURCES) {
                    totalNeed[res] += Number(def.costs[res]) || 0;
                }
            }
            let lowestRes = null;
            let lowestSurplus = Infinity;
            for (const res of SOLID_SEAM_RESOURCES) {
                if (totalNeed[res] <= 0 || state.activeMiningResources.has(res)) continue;
                const surplus = (Number(basePool?.[res]) || 0) - totalNeed[res];
                if (surplus < lowestSurplus) {
                    lowestSurplus = surplus;
                    lowestRes = res;
                }
            }
            if (lowestRes) return lowestRes;
        }

        // 3. Post-opening balance.
        if ((basePool?.concrete || 0) < 8 && (basePool?.steel || 0) >= 20) return "concrete";
        if ((basePool?.copper || 0) < 6 && (basePool?.steel || 0) >= 35) return "copper";
        return "steel";
    }

    _stepOpeningUnits(ctrl, state, basePool, simTimeMs, tick) {
        const { tileSize } = this.tileMap;
        const yards = this.baseSystem.yardsOf(ctrl.faction).filter(isAlive);

        // Clean stale mine pocket reservations.
        const liveUnpackedIds = new Set(state.mobileMines.map((e) => e.id));
        for (const entityId of ctrl.mineTargetPockets.keys()) {
            if (!liveUnpackedIds.has(entityId)) ctrl.mineTargetPockets.delete(entityId);
        }

        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const u = entity.getComponent(UnitComponent);
            if (!u || u.faction !== ctrl.faction) continue;

            // Unpack starting MCV into an HQ.
            if (yards.length === 0 && isMcvEntity(entity)) {
                const prev = ctrl.lastDeployOrderMs.get(entity.id) ?? -Infinity;
                if (simTimeMs - prev < 2000) continue;
                const check = canDeployMcv({ entity, tileMap: this.tileMap, tileSize });
                if (check.valid || check.reason === "occupied-unit") {
                    ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                    this._enqueue(ctrl, COMMAND_TYPES.DEPLOY, { entityIds: [entity.id], deployed: true }, tick);
                } else {
                    const spot = findNearestValidMcvSpot(entity, this.tileMap);
                    if (spot) {
                        ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                        this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [entity.id], x: spot.x, y: spot.y }, tick);
                    }
                }
                continue;
            }

            // Drive and unpack mobile mines onto the best free solid seam for upcoming needs.
            if (isMobileMineEntity(entity)) {
                const mine = entity.getComponent(MobileMineComponent);
                if (!mine || mine.unpacked) continue;
                const prev = ctrl.lastDeployOrderMs.get(entity.id) ?? -Infinity;
                if (simTimeMs - prev < 2500) continue;
                const t = entity.getComponent(TransformComponent);
                const reserved = new Set();
                for (const [otherId, key] of ctrl.mineTargetPockets.entries()) {
                    if (otherId !== entity.id) reserved.add(key);
                }
                const preferredResource = this._choosePreferredSeamResource(ctrl, state, basePool);
                const seam = findBestFreeSeamTile(this.world, this.stripMines, t.x, t.y, tileSize, {
                    preferredResource,
                    excludeEntityId: entity.id,
                    reservedPockets: reserved
                });
                if (!seam) continue;
                ctrl.mineTargetPockets.set(entity.id, seam.pocketKey);
                const d = dist(t.x, t.y, seam.x, seam.y);
                if (d <= tileSize * 0.9) {
                    ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                    this._enqueue(ctrl, COMMAND_TYPES.DEPLOY, { entityIds: [entity.id], deployed: true }, tick);
                } else {
                    const move = entity.getComponent(MovementComponent);
                    const movingToSeam = move?.isMoving && dist(move.targetX ?? -9999, move.targetY ?? -9999, seam.x, seam.y) <= tileSize;
                    if (!movingToSeam) {
                        ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                        this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [entity.id], x: seam.x, y: seam.y }, tick);
                    }
                }
            }
        }
    }

    _stepSurplusConversion(ctrl, state, yardBase, basePool, simTimeMs, tick) {
        if (simTimeMs - ctrl.lastTradeMs < TRADE_COOLDOWN_MS) return;
        const buildingDefs = this.baseSystem?.buildingDefs || null;
        if (!hasCompletedBuilding(state.completedBuildings, "refinery", buildingDefs, ctrl.faction)) return;

        const steel = Number(basePool?.steel) || 0;
        const concrete = Number(basePool?.concrete) || 0;
        const giveType = steel >= concrete ? "steel" : "concrete";
        const giveStock = giveType === "steel" ? steel : concrete;
        const diesel = Number(basePool?.diesel) || 0;
        const dirtyEnergy = Number(basePool?.["dirty-energy"]) || 0;
        const food = Number(basePool?.food) || 0;
        const basePayload = yardBase ? { baseId: yardBase.id } : {};

        if (dirtyEnergy < 6) {
            if (diesel >= 2) {
                ctrl.lastTradeMs = simTimeMs;
                this._enqueue(ctrl, COMMAND_TYPES.CONVERT_ENERGY, { mode: "dirty", ...basePayload }, tick);
                return;
            }
            if (giveStock >= SURPLUS_RESERVE_FOR_TRADE) {
                ctrl.lastTradeMs = simTimeMs;
                this._enqueue(ctrl, COMMAND_TYPES.TRADE_RESOURCES, { giveType, receiveType: "diesel", count: 2, ...basePayload }, tick);
                return;
            }
        }
        if (food < 6 && giveStock >= SURPLUS_RESERVE_FOR_TRADE) {
            ctrl.lastTradeMs = simTimeMs;
            this._enqueue(ctrl, COMMAND_TYPES.TRADE_RESOURCES, { giveType, receiveType: "food", count: 2, ...basePayload }, tick);
            return;
        }
        if (
            ctrl.executor.isComplete(state.ownedCounts)
            && (ctrl.difficulty.id === "hard" || ctrl.difficulty.id === "brutal")
            && giveStock >= SURPLUS_RESERVE_POST_OPENING
            && diesel < 4
        ) {
            ctrl.lastTradeMs = simTimeMs;
            this._enqueue(ctrl, COMMAND_TYPES.TRADE_RESOURCES, { giveType, receiveType: "diesel", count: 2, ...basePayload }, tick);
        }
    }

    _pickFreeProducer(ctrl, capability, maxLineLen = 1) {
        const producers = this.baseSystem.producersOf(ctrl.faction, capability).filter(isAlive);
        if (producers.length === 0) return null;
        let best = null;
        let shortest = maxLineLen;
        for (const p of producers) {
            const len = this.baseSystem.unitLineOf(ctrl.faction, capability, p.id).length;
            if (len < shortest) {
                shortest = len;
                best = p;
            }
        }
        return best;
    }

    _baseOfEntity(ctrl, entity, fallbackBase) {
        const t = entity?.getComponent(TransformComponent);
        if (t) {
            const near = baseAt(this.match, ctrl.faction, t.x, t.y);
            if (near) return near;
        }
        return fallbackBase;
    }

    _hasAnyFreeSolidSeam(ctrl) {
        return Boolean(findBestFreeSeamTile(this.world, this.stripMines, 0, 0, this.tileMap.tileSize, {
            reservedPockets: new Set(ctrl.mineTargetPockets.values())
        }));
    }

    _stepProduction(ctrl, state, yardBase, basePool, simTimeMs, tick) {
        const yards = this.baseSystem.yardsOf(ctrl.faction).filter(isAlive);
        if (yards.length === 0) return;
        const yard = yards[0];
        const { yardState, completedBuildings, ownedCounts, queuedCounts } = state;
        const buildingDefs = this.baseSystem.buildingDefs;
        const unitDefs = this.baseSystem.unitDefs;
        const refineryReady = hasCompletedBuilding(completedBuildings, "refinery", buildingDefs, ctrl.faction);

        // Place any finished building waiting in the ready slot.
        if (yardState.ready.length > 0 && simTimeMs - ctrl.lastPlaceOrderMs >= 800) {
            const buildingType = yardState.ready[0];
            const spot = findBuildingPlacementNearBase(this.baseSystem, ctrl.faction, buildingType, yardBase);
            if (spot) {
                ctrl.lastPlaceOrderMs = simTimeMs;
                this._enqueue(ctrl, COMMAND_TYPES.PLACE_BUILDING, {
                    buildingType,
                    x: spot.x,
                    y: spot.y,
                    tileX: spot.tx,
                    tileY: spot.ty
                }, tick);
                return;
            }
        }

        const canPayDef = (def, base) => Boolean(def) && atBase(this.match, ctrl.faction, base, (stock) =>
            canFactionAfford(stock, ctrl.faction, def.costs)
        );
        const hasIncomeForStep = (step) => {
            const def = this._getItemDef(step);
            if (!def?.costs) return false;
            const missing = getMissingResources(basePool, def.costs);
            const hasCheatIncome = ctrl.difficulty.cheats && ctrl.difficulty.bonusResourcesPerSecond > 0;
            for (const [res, amt] of Object.entries(missing)) {
                if (amt <= 0) continue;
                if (hasCheatIncome) continue;
                if (res === "dirty-energy") {
                    const diesel = Number(basePool?.diesel) || 0;
                    const canTrade = refineryReady && (
                        state.activeMiningResources.size > 0
                        || (Number(basePool?.steel) || 0) >= SURPLUS_RESERVE_FOR_TRADE
                        || (Number(basePool?.concrete) || 0) >= SURPLUS_RESERVE_FOR_TRADE
                    );
                    if (diesel >= 2 || canTrade) continue;
                    return false;
                }
                if (res === "food" && hasCompletedBuilding(completedBuildings, "farm", buildingDefs, ctrl.faction)) {
                    continue;
                }
                if ((state.activeMiningResources.has(res) && state.truckCount > 0) || state.haulingResources.has(res)) {
                    continue;
                }
                return false;
            }
            return true;
        };

        // Player-identical resource trading / energy conversion at a standing refinery.
        this._stepSurplusConversion(ctrl, state, yardBase, basePool, simTimeMs, tick);

        // Execute faction opening build order (both buildings AND units, with 60s unpayable skip).
        const openingDone = ctrl.executor.isComplete(ownedCounts);
        if (!openingDone) {
            const step = ctrl.executor.getNextStep({
                ownedCounts,
                queuedCounts,
                completedBuildings,
                canPay: (cand) => {
                    const def = this._getItemDef(cand);
                    if (!def) return false;
                    if (cand.category === "unit") {
                        const cap = producerCapabilityForUnit(def);
                        const prod = this._pickFreeProducer(ctrl, cap, 2);
                        return canPayDef(def, this._baseOfEntity(ctrl, prod, yardBase));
                    }
                    return canPayDef(def, yardBase);
                },
                hasIncomeFor: hasIncomeForStep,
                simTimeMs
            });

            if (step?.category === "building") {
                if (yardState.queue.length === 0 && yardState.ready.length === 0 && simTimeMs - ctrl.lastBuildOrderMs >= ctrl.macroCooldownMs) {
                    const def = buildingDefs.get(step.itemId);
                    if (canPayDef(def, yardBase)) {
                        ctrl.lastBuildOrderMs = simTimeMs;
                        ctrl.pendingBuilds.push({ itemId: step.itemId, category: "building", tick: tick + 1 });
                        this._enqueue(ctrl, COMMAND_TYPES.BUILD, {
                            itemId: step.itemId,
                            category: "building",
                            buildingId: yard.id
                        }, tick);
                        return;
                    }
                }
            } else if (step?.category === "unit" && simTimeMs - ctrl.lastUnitOrderMs >= ctrl.macroCooldownMs) {
                const def = unitDefs?.get(step.itemId);
                if (def) {
                    const cap = producerCapabilityForUnit(def);
                    const producer = this._pickFreeProducer(ctrl, cap, 2);
                    if (producer && canPayDef(def, this._baseOfEntity(ctrl, producer, yardBase))) {
                        ctrl.lastUnitOrderMs = simTimeMs;
                        ctrl.pendingBuilds.push({ itemId: step.itemId, category: "unit", tick: tick + 1 });
                        this._enqueue(ctrl, COMMAND_TYPES.BUILD, {
                            itemId: step.itemId,
                            category: "unit",
                            buildingId: producer.id
                        }, tick);
                        return;
                    }
                }
            }
        }

        // Replace spent/lost mobile mines whenever a vehicle factory stands and a free solid seam remains.
        // Hard and Brutal expand to a second mobile mine post-opening once they have at least 4 armed units.
        if (unitDefs) {
            const mobileMineId = resolveForFaction("mobile-mine", "units", ctrl.faction, unitDefs);
            const mobileMineDef = mobileMineId ? unitDefs.get(mobileMineId) : null;
            const queuedMines = queuedCounts[mobileMineId] || 0;
            let armedOwned = 0;
            for (const [unitId, qty] of Object.entries(ownedCounts)) {
                if (unitDefs.get(unitId)?.weapon) armedOwned += qty;
            }
            const desiredMines = (
                openingDone
                && (ctrl.difficulty.id === "hard" || ctrl.difficulty.id === "brutal")
                && armedOwned >= 4
            ) ? 2 : 1;
            if (
                mobileMineDef
                && state.usableMineCount + queuedMines < desiredMines
                && this._hasAnyFreeSolidSeam(ctrl)
                && simTimeMs - ctrl.lastUnitOrderMs >= ctrl.macroCooldownMs
            ) {
                const factory = this._pickFreeProducer(ctrl, producerCapabilityForUnit(mobileMineDef), 2);
                if (factory && canPayDef(mobileMineDef, this._baseOfEntity(ctrl, factory, yardBase))) {
                    ctrl.lastUnitOrderMs = simTimeMs;
                    ctrl.pendingBuilds.push({ itemId: mobileMineId, category: "unit", tick: tick + 1 });
                    this._enqueue(ctrl, COMMAND_TYPES.BUILD, {
                        itemId: mobileMineId,
                        category: "unit",
                        buildingId: factory.id
                    }, tick);
                    return;
                }
            }
        }

        if (!openingDone) return;

        // Post-opening: ensure an infantry barracks exists so both production lines stay active.
        const barracksId = resolveForFaction("barracks", "buildings", ctrl.faction, buildingDefs);
        if (
            barracksId
            && !hasCompletedBuilding(completedBuildings, barracksId, buildingDefs, ctrl.faction)
            && (queuedCounts[barracksId] || 0) === 0
            && yardState.queue.length === 0
            && yardState.ready.length === 0
            && simTimeMs - ctrl.lastBuildOrderMs >= ctrl.macroCooldownMs
        ) {
            const def = buildingDefs.get(barracksId);
            if (canPayDef(def, yardBase)) {
                ctrl.lastBuildOrderMs = simTimeMs;
                ctrl.pendingBuilds.push({ itemId: barracksId, category: "building", tick: tick + 1 });
                this._enqueue(ctrl, COMMAND_TYPES.BUILD, {
                    itemId: barracksId,
                    category: "building",
                    buildingId: yard.id
                }, tick);
                return;
            }
        }

        // Continuous post-opening army training driven by AI04 counters.
        if (unitDefs && simTimeMs - ctrl.lastUnitOrderMs >= ctrl.macroCooldownMs) {
            const seenEnemies = ctrl.scoutIntel.getSeenCounts(simTimeMs);
            const hasSeenAir = Object.keys(seenEnemies).some((id) => {
                const d = unitDefs.get(id);
                return d?.class === "air" || d?.armour === "aircraft";
            });
            const maxLineLen = ctrl.difficulty.id === "brutal" ? 2 : 1;

            const choice = chooseNextCounterUnit({
                faction: ctrl.faction,
                seenEnemies,
                ownedUnits: ownedCounts,
                queuedUnits: queuedCounts,
                completedBuildings,
                unitDefs,
                buildingDefs,
                techTiers: this.baseSystem.rules?.techTiers,
                canAffordUnit: (unitId) => {
                    const def = unitDefs.get(unitId);
                    if (!def || !def.weapon) return false;
                    const targets = def.weaponInfo?.targets;
                    if (!hasSeenAir && Array.isArray(targets) && targets.length > 0 && !targets.includes("ground")) {
                        return false;
                    }
                    const cap = producerCapabilityForUnit(def);
                    const prod = this._pickFreeProducer(ctrl, cap, maxLineLen);
                    if (!prod) return false;
                    return canPayDef(def, this._baseOfEntity(ctrl, prod, yardBase));
                }
            });
            if (choice) {
                const def = unitDefs.get(choice.itemId);
                const producer = this._pickFreeProducer(ctrl, producerCapabilityForUnit(def), maxLineLen);
                if (producer) {
                    ctrl.lastUnitOrderMs = simTimeMs;
                    ctrl.pendingBuilds.push({ itemId: choice.itemId, category: "unit", tick: tick + 1 });
                    this._enqueue(ctrl, COMMAND_TYPES.BUILD, {
                        itemId: choice.itemId,
                        category: "unit",
                        buildingId: producer.id
                    }, tick);
                }
            }
        }
    }

    _nextUnexploredWaypoint(ctrl, hqPos) {
        if (!ctrl.searchWaypoints) {
            ctrl.searchWaypoints = buildSearchWaypoints(this.tileMap, hqPos);
        }
        const layer = ctrl.visibilityGrid?.getPlayerLayer(ctrl.faction);
        const { tileSize } = this.tileMap;
        const wps = ctrl.searchWaypoints;
        for (let offset = 0; offset < wps.length; offset++) {
            const idx = (ctrl.searchWaypointIdx + offset) % wps.length;
            const wp = wps[idx];
            if (!layer || !layer.isExplored(Math.floor(wp.x / tileSize), Math.floor(wp.y / tileSize))) {
                ctrl.searchWaypointIdx = idx;
                return wp;
            }
        }
        const wp = wps[ctrl.searchWaypointIdx % wps.length];
        ctrl.searchWaypointIdx = (ctrl.searchWaypointIdx + 1) % wps.length;
        return wp;
    }

    _stepTactics(ctrl, visibleEnemyIds, simTimeMs, tick) {
        const { tileSize } = this.tileMap;
        const snap = extractMicroSnapshot(this.world, ctrl.faction, {
            visibleEnemyIds,
            tileSize
        });
        const friendlyBuildings = [];
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            const t = entity.getComponent(TransformComponent);
            if (b && t && b.faction === ctrl.faction) {
                friendlyBuildings.push({ id: entity.id, type: b.buildingType, x: t.x, y: t.y });
            }
        }

        const anchor = friendlyBuildings[0]
            ? { x: friendlyBuildings[0].x, y: friendlyBuildings[0].y }
            : { x: (this.tileMap.width * tileSize) / 2, y: (this.tileMap.height * tileSize) / 2 };
        const mapCenterX = (this.tileMap.width * tileSize) / 2;
        const mapCenterY = (this.tileMap.height * tileSize) / 2;
        const toCenterDx = mapCenterX - anchor.x;
        const toCenterDy = mapCenterY - anchor.y;
        const toCenterLen = Math.hypot(toCenterDx, toCenterDy) || 1;
        const rallyPoint = findNearestPassablePoint(
            this.tileMap,
            anchor.x + (toCenterDx / toCenterLen) * tileSize * 6,
            anchor.y + (toCenterDy / toCenterLen) * tileSize * 6,
            10
        );

        // Combine live visible targets with fog-honest remembered enemy buildings/units.
        const knownTargets = [...snap.enemyTargets];
        const liveTargetIds = new Set(snap.enemyTargets.map((t) => t.id));
        for (const mem of ctrl.knownEnemies.values()) {
            if (!liveTargetIds.has(mem.id)) knownTargets.push(mem);
        }

        // Base defence response (AI06)
        const defRes = ctrl.defence.update({
            simTimeMs,
            friendlyBuildings,
            friendlyUnits: snap.friendlyUnits,
            enemyUnits: snap.enemyUnits
        });
        const busyDefenderIds = new Set(defRes.defenderIds || []);
        if (defRes.command) {
            this._enqueue(ctrl, defRes.command.type, defRes.command.payload, tick);
        }

        // Multi-base power/pipeline/rail logistics + fog-honest rival raids (AI10)
        const logRes = ctrl.logistics.update({
            world: this.world,
            match: this.match,
            baseSystem: this.baseSystem,
            powerSystem: this.powerSystem,
            transportSystem: this.transportSystem,
            simTimeMs,
            busyDefenderIds
        });
        for (const cmd of logRes.commands) {
            this._enqueue(ctrl, cmd.type, cmd.payload, tick);
        }

        // Unit-level micro tactics (AI09) on active combat units (skipped on Easy)
        if (ctrl.difficulty.id !== "easy" && snap.friendlyUnits.length > 0 && snap.enemyTargets.length > 0) {
            const microRes = ctrl.micro.update({
                simTimeMs,
                friendlyUnits: snap.friendlyUnits,
                enemyUnits: snap.enemyUnits,
                enemyTargets: snap.enemyTargets,
                retreatPoint: rallyPoint,
                tileMap: this.tileMap
            });
            for (const cmd of microRes.commands) {
                this._enqueue(ctrl, cmd.type, cmd.payload, tick);
            }
        }

        const combatUnits = snap.friendlyUnits.filter((u) => !busyDefenderIds.has(u.id));

        // Fog-honest scouting when no enemy target has been sighted yet.
        if (knownTargets.length === 0 && combatUnits.length > 0) {
            let scout = ctrl.scoutUnitId !== null
                ? combatUnits.find((u) => u.id === ctrl.scoutUnitId) || null
                : null;
            if (!scout) {
                scout = [...combatUnits].sort((a, b) => (b.speed - a.speed) || (a.id - b.id))[0];
                ctrl.scoutUnitId = scout.id;
            }
            const scoutEntity = this.world.getEntityById(scout.id);
            const scoutMove = scoutEntity?.getComponent(MovementComponent);
            const wp = this._nextUnexploredWaypoint(ctrl, anchor);
            if (wp && (!scoutMove?.isMoving || simTimeMs - ctrl.lastScoutOrderMs >= SCOUT_REISSUE_MS)) {
                ctrl.lastScoutOrderMs = simTimeMs;
                this._enqueue(ctrl, COMMAND_TYPES.ATTACK, { entityIds: [scout.id], x: wp.x, y: wp.y }, tick);
            }

            // If a full wave is ready before any target is found, march the wave to scout.
            if (combatUnits.length >= ctrl.waves.minWaveSize && simTimeMs - ctrl.lastWaveSearchMs >= WAVE_SEARCH_REISSUE_MS) {
                ctrl.lastWaveSearchMs = simTimeMs;
                ctrl.attacksLaunched += 1;
                this._enqueue(ctrl, COMMAND_TYPES.ATTACK, {
                    entityIds: combatUnits.map((u) => u.id),
                    x: wp.x,
                    y: wp.y
                }, tick);
            }
            return;
        }

        // Clear scout role once enemy positions are known so it joins waves normally.
        ctrl.scoutUnitId = null;

        // Attack wave coordination (AI05) across ALL non-defending combat units.
        if (combatUnits.length > 0 && knownTargets.length > 0) {
            const waveRes = ctrl.waves.update({
                simTimeMs,
                availableUnits: combatUnits,
                enemyTargets: knownTargets,
                enemyDefenders: snap.enemyUnits,
                rallyPoint,
                retreatPoint: rallyPoint
            });
            if (waveRes.command) {
                if (waveRes.action === "rally") {
                    const needMove = waveRes.command.payload.entityIds.filter((id) => {
                        const e = this.world.getEntityById(id);
                        const t = e?.getComponent(TransformComponent);
                        const m = e?.getComponent(MovementComponent);
                        if (!t || dist(t.x, t.y, rallyPoint.x, rallyPoint.y) <= tileSize * 3.5) return false;
                        return !(m?.isMoving && dist(m.targetX ?? -9999, m.targetY ?? -9999, rallyPoint.x, rallyPoint.y) <= tileSize * 2);
                    });
                    if (needMove.length > 0) {
                        this._enqueue(ctrl, COMMAND_TYPES.MOVE, {
                            entityIds: needMove,
                            x: rallyPoint.x,
                            y: rallyPoint.y
                        }, tick);
                    }
                } else {
                    if (waveRes.command.type === COMMAND_TYPES.ATTACK) {
                        ctrl.attacksLaunched += 1;
                    }
                    this._enqueue(ctrl, waveRes.command.type, waveRes.command.payload, tick);
                }
            } else if (waveRes.state === "attacking" && waveRes.target) {
                // Keep stalled attacking wave units pressing both visible and fog-remembered targets.
                const stalled = waveRes.unitIds.filter((id) => {
                    const e = this.world.getEntityById(id);
                    const c = e?.getComponent(CommandComponent)?.currentCommand;
                    const m = e?.getComponent(MovementComponent);
                    return (!c || c === "guard" || c === "stop") && !m?.isMoving;
                });
                if (stalled.length > 0) {
                    const payload = visibleEnemyIds.has(waveRes.target.id)
                        ? { entityIds: stalled, targetId: waveRes.target.id }
                        : { entityIds: stalled, x: waveRes.target.x, y: waveRes.target.y };
                    this._enqueue(ctrl, COMMAND_TYPES.ATTACK, payload, tick);
                }
            }
        }
    }

    /** Advance all computer AI players for one simulation step (`dtSec`). */
    update(dtSec, { tick = this.world.tick } = {}) {
        const dtMs = Math.max(0, Number(dtSec) || 0) * 1000;
        const simTimeMs = Number(this.world.simTimeMs) || 0;

        for (const ctrl of this.controllers) {
            // Brutal-only economy cheat drip (Q25 / AI07).
            if (ctrl.difficulty.cheats && ctrl.difficulty.bonusResourcesPerSecond > 0) {
                const gain = ctrl.difficulty.bonusResourcesPerSecond * Math.max(0, Number(dtSec) || 0);
                addFactionResource(this.match, ctrl.faction, "food", gain);
                addFactionResource(this.match, ctrl.faction, "concrete", gain);
                addFactionResource(this.match, ctrl.faction, "steel", gain);
                addFactionResource(this.match, ctrl.faction, "dirty-energy", gain * 0.5);
            }

            ctrl.elapsedMs += dtMs;
            if (ctrl.elapsedMs < ctrl.difficulty.decisionIntervalMs) continue;
            ctrl.elapsedMs = 0;

            const visibleEnemyIds = this._syncIntel(ctrl, simTimeMs);
            const state = this._collectState(ctrl, tick);
            const yards = this.baseSystem.yardsOf(ctrl.faction).filter(isAlive);
            const yardPos = yards[0]?.getComponent(TransformComponent);
            const yardBase = yardPos
                ? (baseAt(this.match, ctrl.faction, yardPos.x, yardPos.y) || basesOf(this.match, ctrl.faction)[0] || null)
                : (basesOf(this.match, ctrl.faction)[0] || null);
            const basePool = getBasePoolSnapshot(this.match, ctrl.faction, yardBase);

            this._stepOpeningUnits(ctrl, state, basePool, simTimeMs, tick);
            this._stepProduction(ctrl, state, yardBase, basePool, simTimeMs, tick);
            this._stepTactics(ctrl, visibleEnemyIds, simTimeMs, tick);
        }
    }

    destroy() {
        this.controllers = [];
    }
}
