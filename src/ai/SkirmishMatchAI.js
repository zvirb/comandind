/**
 * Live Skirmish AI orchestrator wired into `GameScene` (AI02, AI05, AI06, AI07, AI09, AI10).
 *
 * Activates exclusively for non-human AI slots in `matchPlayers`, leaving human
 * player units untouched. Submits every mutating order through the exact same
 * `CommandSystem.enqueue()` path as a human player.
 *
 * Pure deterministic simulation module: zero DOM, PIXI, Date.now(),
 * performance.now(), or Math.random().
 */

import { COMMAND_TYPES } from "../core/CommandSystem.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { canDeployMcv, isMcvEntity } from "../ecs/deploy/McvDeploySystem.js";
import {
    MobileMineComponent,
    isMobileMineEntity,
    isSeamPocketOccupied
} from "../ecs/economy/MobileMineSystem.js";
import { isFiniteStripMineSite } from "../map/stripMines.js";
import { areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";
import { VisibilityGrid } from "../fog/VisibilityGrid.js";
import { sightOf } from "../fog/RadarContacts.js";
import { baseAt, basesOf } from "../game/baseStocks.js";
import { addFactionResource, getFactionResources } from "../game/matchState.js";
import { roleOf } from "../data/capabilities.js";
import { ScoutIntel } from "./army/ArmyComposer.js";
import { BaseEconomist, chooseSeam } from "./economy/BaseEconomist.js";
import { findFarmSpot } from "./economy/farmSpot.js";
import { BuildOrderExecutor, selectBuildOrder } from "./buildOrders/buildOrders.js";
import { applyDifficultyStartingBonus, getDifficultyProfile } from "./difficulty/AIDifficulty.js";
import { LineNetworkController, findBuildingPlacementNearBase } from "./logistics/LineNetworkController.js";
import { FuelSupplyController } from "./supply/FuelSupplyController.js";
import { AttackWavePlanner, WAVE_STATES } from "./tactics/AttackWavePlanner.js";
import { BaseDefenceResponder } from "./tactics/BaseDefenceResponder.js";
import { EnemyFinder } from "./tactics/EnemyFinder.js";
import { createMicroControllerForDifficulty, extractMicroSnapshot } from "./tactics/UnitMicroController.js";

/** How far from the headquarters new units gather, and how close is close enough for a crowd. */
const RALLY_TILES = 9;
const GATHERED_TILES = 6;
/** Honest non-cheating reaction cadence and wave scaling per Q25 difficulty level. */
const CADENCE_BY_DIFFICULTY = Object.freeze({
    easy: Object.freeze({
        buildMs: 9000,
        placeMs: 5000,
        waveGrowth: 0,
        maxWave: 2,
        microOverrides: Object.freeze({ enableFocusFire: false, enableRetreat: false, enableKiting: false })
    }),
    normal: Object.freeze({ buildMs: 2200, placeMs: 1200, waveGrowth: 1, maxWave: 6, microOverrides: Object.freeze({}) }),
    hard: Object.freeze({ buildMs: 400, placeMs: 350, waveGrowth: 2, maxWave: 11, microOverrides: Object.freeze({}) }),
    brutal: Object.freeze({ buildMs: 150, placeMs: 200, waveGrowth: 2, maxWave: 14, microOverrides: Object.freeze({}) })
});

function dist(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function isAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent(HealthComponent);
    return !hp || !hp.isDead;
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

/** Where new units wait: open ground in front of the headquarters, on the side of the middle of the map. */
function findRallyPoint(yard, tileMap) {
    const { tileSize, width, height } = tileMap;
    const t = yard.getComponent(TransformComponent);
    const angle = Math.atan2((height * tileSize) / 2 - t.y, (width * tileSize) / 2 - t.x);
    for (const turn of [0, 0.5, -0.5, 1, -1, 2, -2, 3]) {
        const x = t.x + Math.cos(angle + turn) * RALLY_TILES * tileSize;
        const y = t.y + Math.sin(angle + turn) * RALLY_TILES * tileSize;
        if (tileMap.isPassable(Math.floor(x / tileSize), Math.floor(y / tileSize), "tracked")) return { x, y };
    }
    return { x: t.x, y: t.y };
}

function resolveAiSlots(players, humanPlayerId = null, humanPlayerFaction = null) {
    if (!Array.isArray(players) || players.length === 0) return [];
    const hasHuman = Boolean(humanPlayerId) || players.some((p) => p && p.isHuman === true);
    const seenIds = new Set();
    const out = [];
    for (const p of players) {
        if (!p || !p.faction || p.type === "open") continue;
        const sideId = p.id ? String(p.id) : p.faction;
        const isComputer = Boolean(p.aiDifficulty || (p.type && p.type !== "human" && p.type !== "open") || p.isHuman === false);
        if (!isComputer) continue;
        if (humanPlayerId && sideId === humanPlayerId) continue;
        if (!humanPlayerId && hasHuman && !p.id && p.faction === humanPlayerFaction) continue;
        if (seenIds.has(sideId)) continue;
        seenIds.add(sideId);
        out.push(p);
    }
    return out;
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
        supplySystem = null,
        tileMap,
        stripMines = [],
        startingPositions = [],
        players = [],
        humanPlayerId = null,
        humanPlayerFaction = null,
        seed = 1,
        buildOrders = null,
        applyStartingBonus = true
    }) {
        this.world = world;
        this.match = match;
        this.commandSystem = commandSystem;
        this.baseSystem = baseSystem;
        this.powerSystem = powerSystem;
        this.transportSystem = transportSystem;
        this.supplySystem = supplySystem;
        this.tileMap = tileMap;
        this.stripMines = stripMines;
        this.controllers = [];

        const aiSlots = resolveAiSlots(players, humanPlayerId, humanPlayerFaction);
        aiSlots.forEach((slot, idx) => {
            const faction = slot.faction;
            const playerId = slot.id ? String(slot.id) : faction;
            const difficulty = getDifficultyProfile(slot.aiDifficulty || "normal");
            const cadence = CADENCE_BY_DIFFICULTY[difficulty.id] || CADENCE_BY_DIFFICULTY.normal;
            if (applyStartingBonus) {
                applyDifficultyStartingBonus(match, playerId, difficulty.id);
            }

            const opening = selectBuildOrder(faction, {
                seed: Math.trunc(Number(seed) || 1) + idx * 31,
                ...(buildOrders ? { buildOrders } : {}),
                ...(slot.openingId ? { openingId: slot.openingId } : {})
            });
            const executor = new BuildOrderExecutor({
                faction,
                opening,
                buildingDefs: baseSystem?.buildingDefs || null,
                unitDefs: baseSystem?.unitDefs || null,
                techTiers: baseSystem?.rules?.techTiers
            });
            const minWaveSize = Number.isFinite(slot.attackThreshold) && slot.attackThreshold > 0
                ? Math.trunc(slot.attackThreshold)
                : difficulty.attackThreshold;
            const microOverrides = slot.enableMicro === false
                ? { enableFocusFire: false, enableRetreat: false, enableKiting: false }
                : cadence.microOverrides;

            this.controllers.push({
                playerId,
                faction,
                difficulty,
                cadence,
                executor,
                scoutIntel: new ScoutIntel(),
                visibilityGrid: null,
                ownVisibilityGrid: null,
                logistics: new LineNetworkController({ faction: playerId, playerId }),
                fuelSupply: new FuelSupplyController({ faction: playerId, playerId }),
                defence: new BaseDefenceResponder(),
                waves: new AttackWavePlanner({
                    minWaveSize,
                    retreatArrivalDist: GATHERED_TILES * tileMap.tileSize
                }),
                waveAim: null, // { id, direct }: what the wave was sent to, and whether it was in sight then
                economist: new BaseEconomist({ world, match, baseSystem, powerSystem, faction, playerId, executor, difficulty }),
                finder: new EnemyFinder({
                    starts: startingPositions,
                    tileSize: tileMap.tileSize,
                    typeOf: (id) => roleOf(id, baseSystem?.buildingDefs, null, "buildings") ?? id
                }),
                seamOf: new Map(), // mobile mine -> the seam it drives to
                micro: createMicroControllerForDifficulty(difficulty.id, microOverrides),
                elapsedMs: difficulty.decisionIntervalMs,
                lastCheatTick: 0,
                lastDeployOrderMs: new Map(),
                lastBuildOrderMs: -Infinity,
                lastPlaceOrderMs: -Infinity,
                lastLogisticsMs: -Infinity
            });
        });
    }

    get activeCount() {
        return this.controllers.length;
    }

    setStripMines(stripMines) {
        this.stripMines = Array.isArray(stripMines) ? stripMines : [];
    }

    /** The map grew: everything lies `shift` further. */
    shiftPosition(shift) {
        for (const ctrl of this.controllers) {
            ctrl.finder.shiftPosition(shift);
            ctrl.seamOf.clear();
        }
    }

    /** The seam this mine drives to; it keeps its choice until someone else takes it. */
    _seamFor(ctrl, entity) {
        const chosen = ctrl.seamOf.get(entity.id);
        const site = chosen && this.stripMines.find((s) => s.id === chosen.siteId);
        const chosenExhausted = chosen && site && isFiniteStripMineSite(site, chosen.seam) && chosen.seam.depleted;
        if (chosen && !chosenExhausted && !isSeamPocketOccupied(this.world, chosen.siteId, chosen.pocketId)) return chosen;
        const taken = new Set([...ctrl.seamOf].filter(([id]) => id !== entity.id && isAlive(this.world.getEntityById(id))).map(([, { pocketId }]) => pocketId));
        const { x, y } = entity.getComponent(TransformComponent);
        const seam = chooseSeam(this.world, this.stripMines, getFactionResources(this.match, ctrl.playerId), x, y, this.tileMap.tileSize, taken, {
            side: ctrl.playerId,
            tileMap: this.tileMap,
            miningRules: this.baseSystem?.rules?.mining
        });
        if (seam) ctrl.seamOf.set(entity.id, seam);
        else ctrl.seamOf.delete(entity.id);
        return seam;
    }

    _enqueue(ctrl, type, payload, tick) {
        this.commandSystem.enqueue(type, payload, {
            tick: tick + 1,
            playerId: ctrl.playerId
        });
    }

    _syncIntel(ctrl, simTimeMs) {
        const { width, height, tileSize } = this.tileMap;
        const sharedGrid = this.world.dayNight?.visibilityGrid && this.world.tick > 0
            ? this.world.dayNight.visibilityGrid
            : null;
        const candidates = [];
        const own = sharedGrid ? null : [];
        for (const entity of this.world.entities) {
            const u = entity.getComponent(UnitComponent);
            const b = u ? null : entity.getComponent(BuildingComponent);
            if (!u && !b) continue;
            if (!isAlive(entity) || !entity.hasComponent(TransformComponent)) continue;
            const owner = sideOf(entity);
            if (owner === ctrl.playerId) {
                if (own) own.push(entity);
            } else if (owner !== null && areSidesEnemies(ctrl.playerId, owner, this.match)) {
                candidates.push(entity);
            }
        }
        if (sharedGrid) {
            if (sharedGrid.tileMap !== this.tileMap) sharedGrid.setTileMap?.(this.tileMap);
            ctrl.visibilityGrid = sharedGrid;
        } else {
            if (!ctrl.ownVisibilityGrid || ctrl.ownVisibilityGrid.width !== width || ctrl.ownVisibilityGrid.height !== height) {
                ctrl.ownVisibilityGrid = new VisibilityGrid(width, height, { tileMap: this.tileMap });
            } else if (ctrl.ownVisibilityGrid.tileMap !== this.tileMap) {
                ctrl.ownVisibilityGrid.setTileMap(this.tileMap);
            }
            ctrl.ownVisibilityGrid.syncEntities(own, {
                tileSize,
                getSightRadius: (entity) => sightOf(entity, tileSize)
            });
            ctrl.visibilityGrid = ctrl.ownVisibilityGrid;
        }

        const visibleEnemyIds = new Set();
        for (const entity of candidates) {
            const b = entity.getComponent(BuildingComponent);
            if (b?.buried) continue;
            const t = entity.getComponent(TransformComponent);
            const tx = Math.floor(t.x / tileSize);
            const ty = Math.floor(t.y / tileSize);
            if (!ctrl.visibilityGrid.isTileVisible(ctrl.playerId, tx, ty)) continue;
            visibleEnemyIds.add(entity.id);
            const u = entity.getComponent(UnitComponent);
            const itemId = u?.unitType || b?.buildingType;
            if (itemId) ctrl.scoutIntel.recordSighting(entity.id, itemId, simTimeMs);
        }
        ctrl.scoutIntel.pruneStale(simTimeMs);
        return visibleEnemyIds;
    }

    _stepOpeningUnits(ctrl, simTimeMs, tick) {
        const { tileSize } = this.tileMap;
        const yards = this.baseSystem.yardsOf(ctrl.playerId).filter(isAlive);

        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const u = entity.getComponent(UnitComponent);
            if (!u || sideOf(entity) !== ctrl.playerId) continue;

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

            // Drive and unpack starting mobile mines onto nearest free solid seam.
            if (isMobileMineEntity(entity)) {
                const mine = entity.getComponent(MobileMineComponent);
                if (!mine || mine.unpacked) continue;
                const prev = ctrl.lastDeployOrderMs.get(entity.id) ?? -Infinity;
                if (simTimeMs - prev < 2500) continue;
                const t = entity.getComponent(TransformComponent);
                const seam = this._seamFor(ctrl, entity);
                if (!seam) continue;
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

    _stepBaseBuilding(ctrl, simTimeMs, tick) {
        const yards = this.baseSystem.yardsOf(ctrl.playerId).filter(isAlive);
        if (yards.length === 0) return;
        const yard = yards[0];
        const yardPos = yard.getComponent(TransformComponent);
        const yardBase = baseAt(this.match, ctrl.playerId, yardPos.x, yardPos.y) || basesOf(this.match, ctrl.playerId)[0];
        const yardState = this.baseSystem.yardOf(ctrl.playerId);

        // Place any finished building waiting in the ready slot.
        if (yardState.ready.length > 0 && simTimeMs - ctrl.lastPlaceOrderMs >= ctrl.cadence.placeMs) {
            const buildingType = yardState.ready[0];
            const isFarm = Boolean(this.baseSystem.buildingDefs.get(buildingType)?.buildDistance);
            const spot = (isFarm && findFarmSpot(this.baseSystem, ctrl.playerId, buildingType, yardPos))
                || findBuildingPlacementNearBase(this.baseSystem, ctrl.playerId, buildingType, yardBase);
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

        if (simTimeMs - ctrl.lastBuildOrderMs < ctrl.cadence.buildMs) return;
        const stock = getFactionResources(this.match, ctrl.playerId);
        const command = ctrl.economist.nextCommand(yard, simTimeMs, {
            seen: ctrl.scoutIntel.getSeenCounts(simTimeMs),
            hasSeam: chooseSeam(this.world, this.stripMines, stock, yardPos.x, yardPos.y, this.tileMap.tileSize, new Set(), {
                side: ctrl.playerId,
                tileMap: this.tileMap,
                miningRules: this.baseSystem?.rules?.mining
            }) !== null
        });
        if (!command) return;
        ctrl.lastBuildOrderMs = simTimeMs;
        this._enqueue(ctrl, command.type, command.payload, tick);
    }

    _stepTactics(ctrl, visibleEnemyIds, simTimeMs, tick) {
        const snap = extractMicroSnapshot(this.world, ctrl.playerId, {
            visibleEnemyIds,
            tileSize: this.tileMap.tileSize
        });
        const friendlyBuildings = [];
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            const t = entity.getComponent(TransformComponent);
            if (b && t && sideOf(entity) === ctrl.playerId) {
                friendlyBuildings.push({ id: entity.id, type: b.buildingType, x: t.x, y: t.y });
            }
        }
        const yard = this.baseSystem.yardsOf(ctrl.playerId)[0];
        const home = friendlyBuildings[0] ?? snap.friendlyUnits[0] ?? { x: 0, y: 0 };
        const rallyPoint = yard ? findRallyPoint(yard, this.tileMap) : { x: home.x, y: home.y };
        const seesTile = (tx, ty) => ctrl.visibilityGrid.isTileVisible(ctrl.playerId, tx, ty);
        ctrl.finder.remember(snap.enemyTargets, seesTile, simTimeMs);

        // Fuel & supply logistics (AI30): keep attack waves escorted, return before empty, rescue safe wrecks.
        const fuelRes = ctrl.fuelSupply.update({
            world: this.world,
            match: this.match,
            supplySystem: this.supplySystem,
            tileMap: this.tileMap,
            simTimeMs,
            rallyPoint,
            waveState: ctrl.waves.state,
            waveIds: ctrl.waves.waveIds,
            enemyUnits: snap.enemyUnits,
            enemyTargets: snap.enemyTargets
        });
        for (const cmd of fuelRes.commands) {
            this._enqueue(ctrl, cmd.type, cmd.payload, tick);
        }
        for (const id of fuelRes.unavailableUnitIds) {
            ctrl.waves.waveIds.delete(id);
            if (ctrl.finder.scoutId === id) ctrl.finder.scoutId = null;
        }
        const activeUnits = snap.friendlyUnits.filter((u) => !fuelRes.unavailableUnitIds.has(u.id));

        // Base defence response (AI06)
        const defRes = ctrl.defence.update({
            simTimeMs,
            friendlyBuildings,
            friendlyUnits: activeUnits,
            enemyUnits: snap.enemyUnits
        });
        const busyDefenderIds = new Set(defRes.defenderIds || []);
        if (defRes.command) {
            this._enqueue(ctrl, defRes.command.type, defRes.command.payload, tick);
        }

        // Multi-base power/pipeline/rail logistics + fog-honest rival raids (AI10)
        if (simTimeMs - ctrl.lastLogisticsMs >= 1500) {
            ctrl.lastLogisticsMs = simTimeMs;
            const logRes = ctrl.logistics.update({
                world: this.world,
                match: this.match,
                baseSystem: this.baseSystem,
                powerSystem: this.powerSystem,
                transportSystem: this.transportSystem,
                visibilityGrid: ctrl.visibilityGrid,
                simTimeMs,
                busyDefenderIds
            });
            for (const cmd of logRes.commands) {
                this._enqueue(ctrl, cmd.type, cmd.payload, tick);
            }
        }

        // Unit-level micro tactics (AI09) on active non-retreating combat units
        const microUnits = ctrl.waves.state === WAVE_STATES.RETREATING
            ? activeUnits.filter((u) => !ctrl.waves.waveIds.has(u.id))
            : activeUnits;
        if (microUnits.length > 0 && snap.enemyTargets.length > 0) {
            const microRes = ctrl.micro.update({
                simTimeMs,
                friendlyUnits: microUnits,
                enemyUnits: snap.enemyUnits,
                enemyTargets: snap.enemyTargets,
                retreatPoint: rallyPoint,
                tileMap: this.tileMap
            });
            for (const cmd of microRes.commands) {
                this._enqueue(ctrl, cmd.type, cmd.payload, tick);
            }
        }

        // An order stays with a unit after it has arrived, or after its target has fallen
        const isIdle = ({ currentCommand, currentTargetId, entity }) => !currentCommand || currentCommand === "guard" || currentCommand === "stop"
            || (!entity.getComponent(MovementComponent)?.isMoving && !isAlive(this.world.getEntityById(currentTargetId)));
        const free = activeUnits.filter(({ id }) => !busyDefenderIds.has(id));
        const scout = ctrl.finder.scout({
            units: free,
            simTimeMs,
            isExplored: (tx, ty) => ctrl.visibilityGrid.isTileExplored(ctrl.playerId, tx, ty),
            size: this.tileMap
        });
        if (scout) this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [scout.id], x: scout.x, y: scout.y }, tick);

        // Attack waves (AI05): who is under way stays in the wave, and only idle units join a new one
        const { waves } = ctrl;
        const available = free.filter((unit) => unit.id !== ctrl.finder.scoutId && (waves.waveIds.has(unit.id) || isIdle(unit)));
        if (available.length === 0 && waves.waveIds.size === 0) return;
        const targets = ctrl.finder.targets(snap.enemyTargets);
        const { state, action, target, unitIds, command } = waves.update({
            simTimeMs,
            availableUnits: available,
            enemyTargets: targets,
            enemyDefenders: snap.enemyUnits,
            rallyPoint,
            retreatPoint: rallyPoint
        });
        if (action === "attack") waves.minWaveSize = Math.min(ctrl.cadence.maxWave, waves.minWaveSize + ctrl.cadence.waveGrowth);
        if (state !== WAVE_STATES.ATTACKING || !target) {
            ctrl.waveAim = null;
            if (command) this._enqueue(ctrl, command.type, command.payload, tick);
            return;
        }
        // A building that is only remembered can't be aimed at: go there, and aim once it is in sight
        const direct = visibleEnemyIds.has(target.id);
        const aimChanged = ctrl.waveAim?.id !== target.id || ctrl.waveAim.direct !== direct;
        const hasArrived = ({ x, y }) => !direct && dist(x, y, target.x, target.y) <= GATHERED_TILES * this.tileMap.tileSize;
        const waiting = activeUnits.filter((unit) => unitIds.includes(unit.id) && isIdle(unit) && !hasArrived(unit)).map(({ id }) => id);
        const entityIds = command || aimChanged ? unitIds : waiting;
        if (entityIds.length === 0) return;
        ctrl.waveAim = { id: target.id, direct };
        this._enqueue(ctrl, COMMAND_TYPES.ATTACK, { entityIds, ...(direct ? { targetId: target.id } : { x: target.x, y: target.y }) }, tick);
    }

    /** Advance all computer AI players for one simulation step (`dtSec`). */
    update(dtSec, { tick = this.world.tick } = {}) {
        const dtMs = Math.max(0, Number(dtSec) || 0) * 1000;
        const simTimeMs = Number(this.world.simTimeMs) || 0;

        for (const ctrl of this.controllers) {
            // Brutal-only economy cheat drip (Q25 / AI07).
            if (ctrl.difficulty.cheats && ctrl.difficulty.bonusResourcesPerSecond > 0) {
                const gain = ctrl.difficulty.bonusResourcesPerSecond * Math.max(0, Number(dtSec) || 0);
                addFactionResource(this.match, ctrl.playerId, "food", gain);
                addFactionResource(this.match, ctrl.playerId, "concrete", gain);
                addFactionResource(this.match, ctrl.playerId, "steel", gain);
                addFactionResource(this.match, ctrl.playerId, "dirty-energy", gain * 0.5);
                if (this.baseSystem?.producersOf(ctrl.playerId, "build-vehicles").length > 0) {
                    addFactionResource(this.match, ctrl.playerId, "diesel", gain * 0.35);
                    addFactionResource(this.match, ctrl.playerId, "copper", gain * 0.25);
                }
            }

            ctrl.elapsedMs += dtMs;
            if (ctrl.elapsedMs < ctrl.difficulty.decisionIntervalMs) continue;
            ctrl.elapsedMs = 0;

            const visibleEnemyIds = this._syncIntel(ctrl, simTimeMs);
            this._stepOpeningUnits(ctrl, simTimeMs, tick);
            this._stepBaseBuilding(ctrl, simTimeMs, tick);
            this._stepTactics(ctrl, visibleEnemyIds, simTimeMs, tick);
        }
    }

    destroy() {
        this.controllers = [];
    }
}
