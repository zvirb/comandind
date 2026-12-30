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
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { unitsOnSite, unitsRefusingSite } from "../ecs/building/siteClearing.js";
import { canDeployMcv, isMcvEntity } from "../ecs/deploy/McvDeploySystem.js";
import { ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";
import { NavMap } from "../pathfinding/NavMap.js";
import {
    MobileMineComponent,
    isMobileMineEntity,
    isOilRigEntity,
    isSeamPocketOccupied
} from "../ecs/economy/MobileMineSystem.js";
import { isFiniteStripMineSite } from "../map/stripMines.js";
import { areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";
import { VisibilityGrid } from "../fog/VisibilityGrid.js";
import { sightOf } from "../fog/RadarContacts.js";
import { baseAt, basesOf } from "../game/baseStocks.js";
import { addFactionResource, getFactionResources } from "../game/matchState.js";
import { hasBuildingCapability, roleOf } from "../data/capabilities.js";
import { ScoutIntel } from "./army/ArmyComposer.js";
import { BaseEconomist, chooseSeam, chooseSeep } from "./economy/BaseEconomist.js";
import { findDefenceSpot, findSpreadSpot, findWallSpot } from "./economy/basePlacement.js";
import { findExpansionTarget, hasNearFreeSeam } from "./economy/expansionSpot.js";
import { findFarmSpot } from "./economy/farmSpot.js";
import { BuildOrderExecutor, selectBuildOrder } from "./buildOrders/buildOrders.js";
import { applyDifficultyStartingBonus, getDifficultyProfile } from "./difficulty/AIDifficulty.js";
import { LineNetworkController, findBuildingPlacementNearBase } from "./logistics/LineNetworkController.js";
import { FuelSupplyController } from "./supply/FuelSupplyController.js";
import { AttackWavePlanner, WAVE_STATES } from "./tactics/AttackWavePlanner.js";
import { BaseDefenceResponder } from "./tactics/BaseDefenceResponder.js";
import { EnemyFinder } from "./tactics/EnemyFinder.js";
import { findRallyPoint } from "./tactics/rallyPoint.js";
import { createMicroControllerForDifficulty, extractMicroSnapshot } from "./tactics/UnitMicroController.js";

/** How close to a place is close enough for a crowd. */
const GATHERED_TILES = 6;
/** An army forms up this far from its target: further than any gun reaches. */
const STAGE_TILES = 20;
/** The gathering place is chosen anew this often, as the base grows and the enemy is found. */
const RALLY_CHOICE_MS = 20000;
/** Around a wave, this far, enemies keep it from tearing down a building all together. */
const FIGHT_TILES = 11;
/** Wounded units of a wave get out of the fire, this far back, instead of driving home across the map. */
const PULL_BACK_TILES = 9;
/** With this share of its strength against it a wave still shoots at the building only. Else every other one does. */
const EASY_FIGHT = 0.7;
/** Honest non-cheating reaction cadence and wave scaling per Q25 difficulty level. */
const CADENCE_BY_DIFFICULTY = Object.freeze({
    easy: Object.freeze({
        buildMs: 9000,
        placeMs: 5000,
        minWave: 3,
        waveGrowth: 1,
        maxWave: 5,
        microOverrides: Object.freeze({ enableFocusFire: false, enableRetreat: false, enableKiting: false })
    }),
    normal: Object.freeze({ buildMs: 2200, placeMs: 1200, minWave: 8, waveGrowth: 1, maxWave: 14, microOverrides: Object.freeze({}) }),
    hard: Object.freeze({ buildMs: 400, placeMs: 350, minWave: 10, waveGrowth: 2, maxWave: 24, microOverrides: Object.freeze({}) }),
    brutal: Object.freeze({ buildMs: 150, placeMs: 200, minWave: 12, waveGrowth: 2, maxWave: 30, microOverrides: Object.freeze({}) })
});

function dist(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function isAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent(HealthComponent);
    return !hp || !hp.isDead;
}

const BUILDABLE_TERRAINS = new Set([TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD]);
const BLOCKING_FLAGS = TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP;
const PAD_3X3_OFFSETS = Object.freeze([
    [-5, -2], [3, -2], [-2, -5], [-2, 3],
    [-5, 1], [3, 1], [1, -5], [1, 3]
]);
const PAD_4X4_OFFSETS = Object.freeze([
    [-6, -2], [3, -2], [-2, -6], [-2, 3]
]);

function isTileBuildableForBase(tileMap, tx, ty, expectedElevation) {
    if (!tileMap.inBounds(tx, ty)) return false;
    if (!BUILDABLE_TERRAINS.has(tileMap.getTerrain(tx, ty))) return false;
    if (tileMap.hasFlag(tx, ty, BLOCKING_FLAGS)) return false;
    if (tileMap.getBuildingAt(tx, ty) !== 0) return false;
    return tileMap.getElevation(tx, ty) === expectedElevation;
}

/** Who stands on the site: someone that rules it out, or only units that drive off when it unpacks? */
function hasBlockingUnitOnSite(check, entity, { world = null, match = null, tileMap, ownerSide = null, blockedUnitIds = null }) {
    const units = world ? unitsOnSite(world.entities, entity, check, tileMap.tileSize) : [];
    return {
        blocked: units.some(({ id }) => blockedUnitIds?.has(id)) || unitsRefusingSite(units, ownerSide, { world, match }).length > 0,
        hasMovableFriendly: units.length > 0
    };
}

function measureBaseRoom(tileMap, cx, cy, expectedElevation) {
    let ringBuildable = 0;
    let exitTiles = 0;
    for (let dy = -7; dy <= 7; dy++) {
        for (let dx = -7; dx <= 7; dx++) {
            if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) continue;
            const gx = cx + dx;
            const gy = cy + dy;
            if (isTileBuildableForBase(tileMap, gx, gy, expectedElevation)) {
                ringBuildable++;
            }
            if (Math.max(Math.abs(dx), Math.abs(dy)) === 3 && tileMap.isPassable(gx, gy, "tracked")) {
                exitTiles++;
            }
        }
    }
    const padFits = (ox, oy, size) => {
        for (let dy = 0; dy < size; dy++) {
            for (let dx = 0; dx < size; dx++) {
                if (!isTileBuildableForBase(tileMap, cx + ox + dx, cy + oy + dy, expectedElevation)) return false;
            }
        }
        return true;
    };
    let pads3x3 = 0;
    for (const [ox, oy] of PAD_3X3_OFFSETS) {
        if (padFits(ox, oy, 3)) pads3x3++;
    }
    let pads4x4 = 0;
    for (const [ox, oy] of PAD_4X4_OFFSETS) {
        if (padFits(ox, oy, 4)) pads4x4++;
    }
    const hasBuildingRoom = pads3x3 >= 2 && pads4x4 >= 1 && ringBuildable >= 28 && exitTiles >= 3;
    return { ringBuildable, exitTiles, pads3x3, pads4x4, hasBuildingRoom };
}

/**
 * Find the nearest reachable level 5x5 tile where an MCV/builder can unpack,
 * preferring sites with room for surrounding base buildings (AI34).
 */
export function findMcvUnpackSpot(entity, tileMap, {
    world = null,
    match = null,
    playerId = null,
    nav = null,
    excludedSites = null,
    blockedUnitIds = null,
    maxRadius = 64,
    anchorTx = null,
    anchorTy = null,
    minDistFromPoints = null
} = {}) {
    const t = entity?.getComponent(TransformComponent);
    if (!t || !tileMap) return null;
    const { tileSize, width, height } = tileMap;
    const startTx = Math.floor(t.x / tileSize);
    const startTy = Math.floor(t.y / tileSize);
    const searchTx = Number.isInteger(anchorTx) ? anchorTx : startTx;
    const searchTy = Number.isInteger(anchorTy) ? anchorTy : startTy;
    const move = entity.getComponent(MovementComponent);
    const movementClass = move?.movementClass || "tracked";
    const navWidth = move?.navWidth || 3;
    const ownerSide = playerId ?? sideOf(entity);

    const navMap = nav || new NavMap(tileMap);
    const layer = navMap.layer(movementClass, navWidth);
    const ax = Math.round(t.x / tileSize - layer.width / 2);
    const ay = Math.round(t.y / tileSize - layer.width / 2);
    const startAnchor = layer.nearestFit(ax, ay, -1, (entity.id < 0 || Number.isInteger(anchorTx)) ? 8 : 1);
    if (startAnchor < 0) return null;
    const startComp = layer.componentOf(startAnchor);
    if (startComp < 0) return null;

    const fakeTransform = { x: t.x, y: t.y };
    const fakeEntity = {
        id: entity.id,
        destroyed: false,
        getComponent: (Comp) => (Comp === TransformComponent ? fakeTransform : entity.getComponent(Comp))
    };

    const limit = Math.min(maxRadius, Math.max(width, height));
    let bestTierA = null;
    let bestTierB = null;

    const better = (cand, cur) => {
        if (!cur) return true;
        if (cand.d2 !== cur.d2) return cand.d2 < cur.d2;
        if (cand.hasMovableFriendly !== cur.hasMovableFriendly) return !cand.hasMovableFriendly;
        if (cand.pads4x4 !== cur.pads4x4) return cand.pads4x4 > cur.pads4x4;
        if (cand.ringBuildable !== cur.ringBuildable) return cand.ringBuildable > cur.ringBuildable;
        if (cand.cy !== cur.cy) return cand.cy < cur.cy;
        return cand.cx < cur.cx;
    };

    for (let r = 0; r <= limit; r++) {
        if (bestTierA && r * r > bestTierA.d2) break;
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const cx = searchTx + dx;
                const cy = searchTy + dy;
                if (!tileMap.inBounds(cx, cy)) continue;
                if (excludedSites?.has(`${cx},${cy}`)) continue;

                const gx = Math.round(cx + 0.5 - layer.width / 2);
                const gy = Math.round(cy + 0.5 - layer.width / 2);
                if (!layer.fits(gx, gy) || layer.componentOf(gy * width + gx) !== startComp) continue;

                fakeTransform.x = (cx + 0.5) * tileSize;
                fakeTransform.y = (cy + 0.5) * tileSize;
                if (Array.isArray(minDistFromPoints) && minDistFromPoints.some((p) => (
                    Math.hypot(fakeTransform.x - p.x, fakeTransform.y - p.y) < (p.minTiles || 0) * tileSize
                ))) continue;
                const check = canDeployMcv({ entity: fakeEntity, tileMap, tileSize });
                if (!check.valid) continue;

                const unitStatus = hasBlockingUnitOnSite(check, entity, {
                    world,
                    match,
                    tileMap,
                    ownerSide,
                    blockedUnitIds
                });
                if (unitStatus.blocked) continue;

                const room = measureBaseRoom(tileMap, cx, cy, tileMap.getElevation(cx, cy));
                if (room.exitTiles < 1) continue;

                const cand = {
                    cx,
                    cy,
                    x: fakeTransform.x,
                    y: fakeTransform.y,
                    d2: dx * dx + dy * dy,
                    hasMovableFriendly: unitStatus.hasMovableFriendly,
                    pads4x4: room.pads4x4,
                    ringBuildable: room.ringBuildable,
                    hasBuildingRoom: room.hasBuildingRoom
                };
                if (room.hasBuildingRoom) {
                    if (better(cand, bestTierA)) bestTierA = cand;
                } else if (!bestTierA && better(cand, bestTierB)) {
                    bestTierB = cand;
                }
            }
        }
    }

    const chosen = bestTierA || bestTierB;
    return chosen ? {
        cx: chosen.cx,
        cy: chosen.cy,
        x: chosen.x,
        y: chosen.y,
        hasBuildingRoom: chosen.hasBuildingRoom,
        ringBuildable: chosen.ringBuildable
    } : null;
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
        dieselSeeps = [],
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
        this.dieselSeeps = dieselSeeps;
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
                : cadence.minWave;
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
                    retreatArrivalDist: GATHERED_TILES * tileMap.tileSize,
                    defenseRadius: FIGHT_TILES * tileMap.tileSize,
                    stageDistance: STAGE_TILES * tileMap.tileSize
                }),
                rally: null, // { x, y, atMs }: where new units wait
                wreckers: new Set(), // units of the wave that shoot at its building and nothing else
                waveAim: null, // { id, direct }: what the wave was sent to, and whether it was in sight then
                flankCleared: false,
                economist: new BaseEconomist({ world, match, baseSystem, powerSystem, faction, playerId, executor, difficulty, style: slot.aiStyle || null }),
                finder: new EnemyFinder({
                    starts: startingPositions,
                    tileSize: tileMap.tileSize,
                    typeOf: (id) => roleOf(id, baseSystem?.buildingDefs, null, "buildings") ?? id
                }),
                seamOf: new Map(), // mobile mine -> the seam it drives to
                mcvSites: new Map(), // builder id -> unpack refusal/target tracking (AI34)
                attackSpots: [], // recent { x, y, atMs } threats near friendly buildings (AI41)
                hasAttacked: false,
                expansion: {
                    builderId: null,
                    targetSite: null,
                    escortIds: new Set(),
                    cachedSite: null,
                    cachedAtMs: -Infinity
                },
                micro: createMicroControllerForDifficulty(difficulty.id, microOverrides),
                elapsedMs: difficulty.decisionIntervalMs,
                lastCheatTick: 0,
                lastDeployOrderMs: new Map(),
                lastBuildOrderMs: -Infinity,
                lastSecondaryOrderMs: -Infinity,
                lastPlaceOrderMs: -Infinity,
                lastLogisticsMs: -Infinity,
                pendingShortages: []
            });
        });
    }

    get activeCount() {
        return this.controllers.length;
    }

    /** Receive a silent shortage warning event (EC52) and queue an AI response. */
    onShortageWarning(event) {
        if (!event?.side || !event.resource) return;
        const ctrl = this.controllers.find((c) => c.playerId === event.side);
        if (!ctrl) return;
        ctrl.pendingShortages = ctrl.pendingShortages.filter((e) => e.key !== event.key);
        ctrl.pendingShortages.push(event);
    }

    _nextShortageCommand(ctrl, yard, stock) {
        while (ctrl.pendingShortages.length > 0) {
            const event = ctrl.pendingShortages.shift();
            if (event.resource === "dirty-energy") {
                const coal = ctrl.economist.coalOrder(stock);
                if (coal) return coal;
            }
            if (event.resource === "power") {
                const coal = ctrl.economist.coalOrder(stock);
                if (coal) return coal;
                continue;
            }
            if (event.resource === "ammo") continue;
            const trade = ctrl.economist.tradeForResearch(yard, stock, event.resource);
            if (trade) return trade;
        }
        return null;
    }

    setSites({ stripMines, dieselSeeps }) {
        this.stripMines = stripMines ?? [];
        this.dieselSeeps = dieselSeeps ?? [];
    }

    /** The map grew: everything lies `shift` further. */
    shiftPosition(shift) {
        for (const ctrl of this.controllers) {
            ctrl.finder.shiftPosition(shift);
            ctrl.waves.shiftPosition(shift.dx * this.tileMap.tileSize, shift.dy * this.tileMap.tileSize);
            ctrl.ownVisibilityGrid?.resize(this.tileMap.width, this.tileMap.height, shift.dx || 0, shift.dy || 0);
            ctrl.rally = null;
            ctrl.seamOf.clear();
            ctrl.mcvSites.clear();
            ctrl.attackSpots = [];
            ctrl.expansion = {
                builderId: null,
                targetSite: null,
                escortIds: new Set(),
                cachedSite: null,
                cachedAtMs: -Infinity
            };
        }
        this._cachedNav = null;
        this._cachedNavMap = null;
    }

    _getNav() {
        if (this.baseSystem?.pathfinding?.nav) return this.baseSystem.pathfinding.nav;
        if (!this._cachedNav || this._cachedNavMap !== this.tileMap) {
            this._cachedNavMap = this.tileMap;
            this._cachedNav = this.tileMap ? new NavMap(this.tileMap) : null;
        }
        return this._cachedNav;
    }

    _stepMcv(ctrl, entity, simTimeMs, tick) {
        const { tileSize } = this.tileMap;
        let state = ctrl.mcvSites.get(entity.id);
        if (!state) {
            state = {
                excludedSites: new Set(),
                blockedUnitIds: new Set(),
                targetSite: null,
                pendingDeploy: null,
                moveAttempts: 0,
                noSpotUntilMs: -Infinity,
                refusals: 0
            };
            ctrl.mcvSites.set(entity.id, state);
        }

        const cmdComp = entity.getComponent(CommandComponent);
        const move = entity.getComponent(MovementComponent);
        // Never interrupt an active deploy/clearing order (McvDeploySystem runs SITE_CLEAR_TIME = 8s).
        if (cmdComp?.currentCommand === "deploy") return;

        // Detect a deploy order that McvDeploySystem processed and refused.
        if (state.pendingDeploy && tick > state.pendingDeploy.atTick + 1) {
            const failed = state.pendingDeploy;
            state.refusals += 1;
            state.excludedSites.add(`${failed.cx},${failed.cy}`);
            const failedTransform = { x: (failed.cx + 0.5) * tileSize, y: (failed.cy + 0.5) * tileSize };
            const failedEntity = {
                id: entity.id,
                destroyed: false,
                getComponent: (Comp) => (Comp === TransformComponent ? failedTransform : entity.getComponent(Comp))
            };
            const failedCheck = canDeployMcv({ entity: failedEntity, tileMap: this.tileMap, tileSize });
            for (const other of unitsOnSite(this.world.entities, entity, failedCheck, tileSize)) {
                state.blockedUnitIds.add(other.id);
            }
            state.pendingDeploy = null;
            state.targetSite = null;
            state.moveAttempts = 0;
        }

        const t = entity.getComponent(TransformComponent);
        const curTx = Math.floor(t.x / tileSize);
        const curTy = Math.floor(t.y / tileSize);
        const ownerSide = ctrl.playerId;

        const isSiteUsable = (cx, cy) => {
            if (state.excludedSites.has(`${cx},${cy}`)) return false;
            const fakeTransform = { x: (cx + 0.5) * tileSize, y: (cy + 0.5) * tileSize };
            const fakeEntity = {
                id: entity.id,
                destroyed: false,
                getComponent: (Comp) => (Comp === TransformComponent ? fakeTransform : entity.getComponent(Comp))
            };
            const check = canDeployMcv({ entity: fakeEntity, tileMap: this.tileMap, tileSize });
            if (!check.valid) return false;
            const unitStatus = hasBlockingUnitOnSite(check, entity, {
                world: this.world,
                match: this.match,
                tileMap: this.tileMap,
                ownerSide,
                blockedUnitIds: state.blockedUnitIds
            });
            return !unitStatus.blocked;
        };

        // Deploy right away when starting on a valid open site or upon arriving at the chosen target.
        const atTarget = state.targetSite
            && curTx === state.targetSite.cx
            && curTy === state.targetSite.cy
            && dist(t.x, t.y, state.targetSite.x, state.targetSite.y) <= tileSize * 0.48;
        if (!state.targetSite && state.refusals === 0) {
            if (isSiteUsable(curTx, curTy)) {
                ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                state.pendingDeploy = { cx: curTx, cy: curTy, atTick: tick };
                this._enqueue(ctrl, COMMAND_TYPES.DEPLOY, { entityIds: [entity.id], deployed: true }, tick);
                return;
            }
            state.excludedSites.add(`${curTx},${curTy}`);
            state.refusals = 1;
        } else if (atTarget) {
            const { cx, cy } = state.targetSite;
            if (isSiteUsable(cx, cy)) {
                ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                state.pendingDeploy = { cx, cy, atTick: tick };
                this._enqueue(ctrl, COMMAND_TYPES.DEPLOY, { entityIds: [entity.id], deployed: true }, tick);
                return;
            }
            state.refusals += 1;
            state.excludedSites.add(`${cx},${cy}`);
            state.targetSite = null;
            state.moveAttempts = 0;
        }

        // If already assigned a target site, verify it's still usable and keep driving there.
        if (state.targetSite) {
            const { cx, cy, x, y } = state.targetSite;
            if (!isSiteUsable(cx, cy)) {
                state.refusals += 1;
                state.excludedSites.add(`${cx},${cy}`);
                state.targetSite = null;
                state.moveAttempts = 0;
            } else if (move?.isMoving) {
                return;
            } else {
                const prev = ctrl.lastDeployOrderMs.get(entity.id) ?? -Infinity;
                if (simTimeMs - prev < 1500) return;
                if (state.moveAttempts >= 2) {
                    state.excludedSites.add(`${cx},${cy}`);
                    state.targetSite = null;
                    state.moveAttempts = 0;
                } else {
                    state.moveAttempts += 1;
                    ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                    this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [entity.id], x, y }, tick);
                    return;
                }
            }
        }

        // Pick the nearest reachable, level 5x5 site with room for base buildings.
        if (simTimeMs < state.noSpotUntilMs) return;
        const spot = findMcvUnpackSpot(entity, this.tileMap, {
            world: this.world,
            match: this.match,
            playerId: ctrl.playerId,
            nav: this._getNav(),
            excludedSites: state.excludedSites,
            blockedUnitIds: state.blockedUnitIds
        });
        if (!spot) {
            state.noSpotUntilMs = simTimeMs + 10000;
            return;
        }
        state.targetSite = spot;
        state.moveAttempts = 1;
        ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
        this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [entity.id], x: spot.x, y: spot.y }, tick);
    }

    /** The seam this mine, or the seep this oil rig, drives to; it keeps its choice until someone else takes it. */
    _seamFor(ctrl, entity) {
        const chosen = ctrl.seamOf.get(entity.id);
        const site = chosen && this.stripMines.find((s) => s.id === chosen.siteId);
        const chosenExhausted = chosen && site && isFiniteStripMineSite(site, chosen.seam) && chosen.seam.depleted;
        if (chosen && !chosenExhausted && !isSeamPocketOccupied(this.world, chosen.siteId, chosen.pocketId)) return chosen;
        const taken = new Set([...ctrl.seamOf].filter(([id]) => id !== entity.id && isAlive(this.world.getEntityById(id))).map(([, { pocketId }]) => pocketId));
        const activeTypes = new Set([...ctrl.seamOf].filter(([id]) => id !== entity.id && isAlive(this.world.getEntityById(id))).map(([, { type }]) => type).filter(Boolean));
        if (!isOilRigEntity(entity)) {
            for (const other of this.world.entities) {
                if (!isAlive(other) || other.id === entity.id || sideOf(other) !== ctrl.playerId) continue;
                const mine = other.getComponent(MobileMineComponent);
                if (mine && mine.unitType !== "oil-rig" && mine.unpacked && mine.resourceType) {
                    activeTypes.add(mine.resourceType);
                }
            }
        }
        const { x, y } = entity.getComponent(TransformComponent);
        const seam = isOilRigEntity(entity) ? chooseSeep(this.world, this.dieselSeeps, x, y, this.tileMap.tileSize, {
            side: ctrl.playerId, taken, rules: this.baseSystem?.rules?.mining
        }) : chooseSeam(this.world, this.stripMines, getFactionResources(this.match, ctrl.playerId), x, y, this.tileMap.tileSize, taken, {
            side: ctrl.playerId,
            tileMap: this.tileMap,
            miningRules: this.baseSystem?.rules?.mining,
            activeTypes,
            maxTier: this.baseSystem?.currentTierOf?.(ctrl.playerId) ?? 4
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
            if (!this._isInSight(ctrl, t, b, tileSize)) continue;
            visibleEnemyIds.add(entity.id);
            const u = entity.getComponent(UnitComponent);
            const itemId = u?.unitType || b?.buildingType;
            if (itemId) ctrl.scoutIntel.recordSighting(entity.id, itemId, simTimeMs);
        }
        ctrl.scoutIntel.pruneStale(simTimeMs);
        return visibleEnemyIds;
    }

    /** Like for a person: one tile of a building in sight is enough to know that it stands there. */
    _isInSight(ctrl, { x, y }, building, tileSize) {
        const [halfW, halfH] = [(building?.footprintWidth ?? 0) / 2, (building?.footprintHeight ?? 0) / 2];
        const tile = (at) => Math.floor(at / tileSize);
        for (let ty = tile(y - halfH); ty <= tile(y + Math.max(0, halfH - 1)); ty++) {
            for (let tx = tile(x - halfW); tx <= tile(x + Math.max(0, halfW - 1)); tx++) {
                if (ctrl.visibilityGrid.isTileVisible(ctrl.playerId, tx, ty)) return true;
            }
        }
        return false;
    }

    /** Drive and unpack an expansion builder at an unclaimed resource hub >= 26 tiles from existing bases (AI41). */
    _stepExpansionMcv(ctrl, entity, yards, simTimeMs, tick) {
        const { tileSize } = this.tileMap;
        let state = ctrl.mcvSites.get(entity.id);
        if (!state) {
            state = {
                excludedSites: new Set(),
                blockedUnitIds: new Set(),
                targetSite: null,
                pendingDeploy: null,
                moveAttempts: 0,
                noSpotUntilMs: -Infinity,
                refusals: 0
            };
            ctrl.mcvSites.set(entity.id, state);
        }
        const cmdComp = entity.getComponent(CommandComponent);
        const move = entity.getComponent(MovementComponent);
        if (cmdComp?.currentCommand === "deploy") return;

        if (state.pendingDeploy && tick > state.pendingDeploy.atTick + 1) {
            const failed = state.pendingDeploy;
            state.refusals += 1;
            state.excludedSites.add(`${failed.cx},${failed.cy}`);
            state.pendingDeploy = null;
            state.targetSite = null;
            state.moveAttempts = 0;
        }

        const t = entity.getComponent(TransformComponent);
        const curTx = Math.floor(t.x / tileSize);
        const curTy = Math.floor(t.y / tileSize);

        const atTarget = state.targetSite
            && curTx === state.targetSite.cx
            && curTy === state.targetSite.cy
            && dist(t.x, t.y, state.targetSite.x, state.targetSite.y) <= tileSize * 0.48;
        if (atTarget) {
            const fakeTransform = { x: (curTx + 0.5) * tileSize, y: (curTy + 0.5) * tileSize };
            const fakeEntity = {
                id: entity.id,
                destroyed: false,
                getComponent: (Comp) => (Comp === TransformComponent ? fakeTransform : entity.getComponent(Comp))
            };
            const check = canDeployMcv({ entity: fakeEntity, tileMap: this.tileMap, tileSize });
            if (check.valid) {
                ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                state.pendingDeploy = { cx: curTx, cy: curTy, atTick: tick };
                this._enqueue(ctrl, COMMAND_TYPES.DEPLOY, { entityIds: [entity.id], deployed: true }, tick);
                return;
            }
            state.excludedSites.add(`${curTx},${curTy}`);
            state.targetSite = null;
            state.moveAttempts = 0;
        }

        if (state.targetSite) {
            ctrl.expansion.builderId = entity.id;
            ctrl.expansion.targetSite = state.targetSite;
            if (move?.isMoving) return;
            const prev = ctrl.lastDeployOrderMs.get(entity.id) ?? -Infinity;
            if (simTimeMs - prev < 1500) return;
            if (state.moveAttempts >= 3) {
                state.excludedSites.add(`${state.targetSite.cx},${state.targetSite.cy}`);
                state.targetSite = null;
                state.moveAttempts = 0;
            } else {
                state.moveAttempts += 1;
                ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [entity.id], x: state.targetSite.x, y: state.targetSite.y }, tick);
                return;
            }
        }

        if (simTimeMs < state.noSpotUntilMs) return;
        const bases = basesOf(this.match, ctrl.playerId);
        const target = findExpansionTarget({
            world: this.world,
            tileMap: this.tileMap,
            stripMines: this.stripMines,
            bases,
            enemyStart: ctrl.finder.enemyPlace(),
            side: ctrl.playerId,
            nav: this._getNav(),
            builderEntity: entity,
            excludedSites: state.excludedSites,
            findUnpackSpot: findMcvUnpackSpot
        });
        if (!target) {
            state.noSpotUntilMs = simTimeMs + 15000;
            return;
        }
        state.targetSite = target;
        state.moveAttempts = 1;
        ctrl.expansion.builderId = entity.id;
        ctrl.expansion.targetSite = target;
        ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
        this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [entity.id], x: target.x, y: target.y }, tick);
    }

    /** Pick the direction turrets/walls should face: under-defended attack spot first, else rotating key vectors. */
    _defenceTowardPoint(ctrl, homePos, existingGuns) {
        const { tileSize, width, height } = this.tileMap;
        // Prefer the most recent attack spot without a gun within 8 tiles.
        for (let i = ctrl.attackSpots.length - 1; i >= 0; i--) {
            const spot = ctrl.attackSpots[i];
            if (!existingGuns.some((g) => dist(g.x, g.y, spot.x, spot.y) <= 8 * tileSize)) {
                return { x: spot.x, y: spot.y };
            }
        }
        const candidates = [];
        const enemy = ctrl.finder.enemyPlace() || { x: (width * tileSize) / 2, y: (height * tileSize) / 2 };
        candidates.push(enemy);
        if (ctrl.rally) candidates.push({ x: ctrl.rally.x, y: ctrl.rally.y });
        let nearestRes = null;
        let nearestDist = Infinity;
        for (const site of this.stripMines || []) {
            const seam = site?.seamTiles?.[0];
            if (!seam) continue;
            const px = (seam.x + 0.5) * tileSize;
            const py = (seam.y + 0.5) * tileSize;
            const d = dist(px, py, homePos.x, homePos.y);
            if (d < nearestDist) {
                nearestDist = d;
                nearestRes = { x: px, y: py };
            }
        }
        if (nearestRes) candidates.push(nearestRes);
        return candidates[existingGuns.length % candidates.length] || enemy;
    }

    _stepOpeningUnits(ctrl, simTimeMs, tick) {
        const { tileSize } = this.tileMap;
        const yards = this.baseSystem.yardsOf(ctrl.playerId).filter(isAlive);

        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const u = entity.getComponent(UnitComponent);
            if (!u || sideOf(entity) !== ctrl.playerId) continue;

            // Unpack starting MCV into an HQ, driving to a reachable free site if refused (AI34).
            if (isMcvEntity(entity)) {
                if (yards.length === 0) this._stepMcv(ctrl, entity, simTimeMs, tick);
                else if (yards.length < ctrl.economist.weights.maxBases) this._stepExpansionMcv(ctrl, entity, yards, simTimeMs, tick);
                continue;
            }

            // Drive and unpack mobile mines onto the nearest free solid seam, and oil rigs onto a seep.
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
        const yardState = this.baseSystem.yardOf(ctrl.playerId);
        const bases = basesOf(this.match, ctrl.playerId);

        // Place finished buildings waiting in the ready slots, deferring logistics hubs briefly for AI10.
        if (yardState.ready.length > 0 && simTimeMs - ctrl.lastPlaceOrderMs >= ctrl.cadence.placeMs) {
            const entries = yardState.readyEntries?.length === yardState.ready.length
                ? yardState.readyEntries
                : yardState.ready.map((itemId) => ({ itemId, payer: null }));
            let gunsCache = null;
            let wallsCache = null;
            const loadDefences = () => {
                if (gunsCache !== null) return;
                gunsCache = [];
                wallsCache = [];
                const { tileSize } = this.tileMap;
                for (const entity of this.world.entities) {
                    if (!isAlive(entity)) continue;
                    const b = entity.getComponent(BuildingComponent);
                    const tr = entity.getComponent(TransformComponent);
                    if (!b || !tr || (b.playerId ?? b.faction) !== ctrl.playerId) continue;
                    const tx = Math.floor(tr.x / tileSize);
                    const ty = Math.floor(tr.y / tileSize);
                    if (b.buildingType === "turret" || b.buildingType === "aa-site") gunsCache.push({ x: tr.x, y: tr.y, tx, ty });
                    else if (b.buildingType === "wall") wallsCache.push({ x: tr.x, y: tr.y, tx, ty });
                }
            };

            let placed = false;
            for (const entry of entries) {
                const buildingType = entry.itemId;
                const payer = entry.payer ?? null;
                if (bases.length >= 2 && (buildingType === "substation" || buildingType === "rail-station")) {
                    continue;
                }

                const homePos = (yards.find(({ id }) => id === payer) ?? yard).getComponent(TransformComponent);
                const homeBase = baseAt(this.match, ctrl.playerId, homePos.x, homePos.y) || bases[0];
                const isFarm = Boolean(this.baseSystem.buildingDefs.get(buildingType)?.buildDistance);
                const isRefinery = hasBuildingCapability(buildingType, "dropoff", this.baseSystem.buildingDefs)
                    && !hasBuildingCapability(buildingType, "headquarters", this.baseSystem.buildingDefs);
                const isGun = buildingType === "turret" || buildingType === "aa-site";
                const isWall = buildingType === "wall";
                const maxRadius = ctrl.economist.weights.spreadRadius;
                const hasFactory = this.baseSystem.producersOf(ctrl.playerId, "build-vehicles").length > 0;
                const spreadFactor = (ctrl.faction === "factionB" && hasFactory) ? 1 : 0;

                let spot = null;
                if (isFarm) {
                    spot = findFarmSpot(this.baseSystem, ctrl.playerId, buildingType, homePos, payer)
                        || findSpreadSpot(this.baseSystem, ctrl.playerId, buildingType, homeBase, { yardId: payer, maxRadius, spreadFactor });
                } else if (isGun) {
                    loadDefences();
                    const towardPoint = this._defenceTowardPoint(ctrl, homePos, gunsCache);
                    spot = findDefenceSpot(this.baseSystem, ctrl.playerId, buildingType, homeBase, { towardPoint, existingGuns: gunsCache, yardId: payer, maxRadius });
                } else if (isWall) {
                    loadDefences();
                    const towardPoint = this._defenceTowardPoint(ctrl, homePos, gunsCache);
                    spot = findWallSpot(this.baseSystem, ctrl.playerId, buildingType, homeBase, { towardPoint, existingWalls: wallsCache, existingGuns: gunsCache, yardId: payer, maxRadius });
                } else if (isRefinery) {
                    let refineryOpts = null;
                    let nearestCrystal = null;
                    let nearestDist = Infinity;
                    for (const candidate of this.world.entities || []) {
                        if (!candidate?.active || candidate.destroyed) continue;
                        const node = candidate.getComponent(ResourceNodeComponent);
                        if (!node || node.resourceType !== "crystal" || node.depleted) continue;
                        const pos = candidate.getComponent(TransformComponent);
                        if (!pos) continue;
                        const d = dist(pos.x, pos.y, homePos.x, homePos.y);
                        if (d < nearestDist) {
                            nearestDist = d;
                            nearestCrystal = pos;
                        }
                    }
                    if (nearestCrystal) {
                        const clusterRadius = 6 * this.tileMap.tileSize;
                        let sx = 0;
                        let sy = 0;
                        let count = 0;
                        for (const candidate of this.world.entities || []) {
                            if (!candidate?.active || candidate.destroyed) continue;
                            const node = candidate.getComponent(ResourceNodeComponent);
                            if (!node || node.resourceType !== "crystal" || node.depleted) continue;
                            const pos = candidate.getComponent(TransformComponent);
                            if (!pos || dist(pos.x, pos.y, nearestCrystal.x, nearestCrystal.y) > clusterRadius) continue;
                            sx += pos.x;
                            sy += pos.y;
                            count++;
                        }
                        refineryOpts = { towardPoint: { x: sx / count, y: sy / count }, directFacing: true };
                    }
                    spot = (refineryOpts && findBuildingPlacementNearBase(this.baseSystem, ctrl.playerId, buildingType, homeBase, { ...refineryOpts, yardId: payer, maxRadius, seeps: this.dieselSeeps }))
                        || findBuildingPlacementNearBase(this.baseSystem, ctrl.playerId, buildingType, homeBase, { yardId: payer, maxRadius, seeps: this.dieselSeeps });
                } else {
                    spot = findSpreadSpot(this.baseSystem, ctrl.playerId, buildingType, homeBase, {
                        yardId: payer,
                        maxRadius,
                        spreadFactor
                    });
                }

                if (!spot) {
                    spot = findBuildingPlacementNearBase(this.baseSystem, ctrl.playerId, buildingType, homeBase, {
                        yardId: payer,
                        maxRadius: 18,
                        seeps: this.dieselSeeps
                    });
                }
                if (!spot) {
                    const reachPx = 20 * this.tileMap.tileSize;
                    for (const anchor of this.world.entities) {
                        if (!isAlive(anchor)) continue;
                        const b = anchor.getComponent(BuildingComponent);
                        const tr = anchor.getComponent(TransformComponent);
                        if (!b || b.constructing || !tr || (b.playerId ?? b.faction) !== ctrl.playerId) continue;
                        if (dist(tr.x, tr.y, homePos.x, homePos.y) > reachPx) continue;
                        spot = findBuildingPlacementNearBase(this.baseSystem, ctrl.playerId, buildingType, homeBase, {
                            anchorPoint: { x: tr.x, y: tr.y },
                            yardId: payer,
                            maxRadius: 16,
                            seeps: this.dieselSeeps
                        });
                        if (spot) break;
                    }
                }

                if (spot) {
                    ctrl.lastPlaceOrderMs = simTimeMs;
                    this._enqueue(ctrl, COMMAND_TYPES.PLACE_BUILDING, {
                        buildingType,
                        x: spot.x,
                        y: spot.y,
                        tileX: spot.tx,
                        tileY: spot.ty,
                        ...(payer !== null && { buildingId: payer })
                    }, tick);
                    placed = true;
                    break;
                }
            }
            if (placed) return;
            const failed = entries.find(({ itemId }) => bases.length < 2 || !["substation", "rail-station"].includes(itemId));
            if (failed) {
                ctrl.economist.noteUnplaceableBuilding?.(failed.itemId, simTimeMs);
                ctrl.lastPlaceOrderMs = simTimeMs;
                this._enqueue(ctrl, COMMAND_TYPES.CANCEL_BUILD, {
                    itemId: failed.itemId, category: "building",
                    ...(failed.payer != null && { buildingId: failed.payer })
                }, tick);
                return;
            }
        }

        if (simTimeMs - ctrl.lastBuildOrderMs < ctrl.cadence.buildMs) return;
        const stock = getFactionResources(this.match, ctrl.playerId);
        const shortageCmd = this._nextShortageCommand(ctrl, yard, stock);
        if (shortageCmd) {
            ctrl.lastBuildOrderMs = simTimeMs;
            this._enqueue(ctrl, shortageCmd.type, shortageCmd.payload, tick);
            return;
        }
        const nearSeamsTaken = !hasNearFreeSeam(this.world, this.stripMines, bases, this.tileMap.tileSize);
        let hasExpansionSite = Boolean(ctrl.expansion.cachedSite);
        if (yards.length < ctrl.economist.weights.maxBases && simTimeMs >= ctrl.economist.weights.expansionDelayMs) {
            if (simTimeMs - ctrl.expansion.cachedAtMs >= 15000) {
                ctrl.expansion.cachedAtMs = simTimeMs;
                ctrl.expansion.cachedSite = findExpansionTarget({
                    world: this.world,
                    tileMap: this.tileMap,
                    stripMines: this.stripMines,
                    bases,
                    enemyStart: ctrl.finder.enemyPlace(),
                    side: ctrl.playerId,
                    nav: this._getNav(),
                    builderEntity: null,
                    findUnpackSpot: findMcvUnpackSpot
                });
            }
            hasExpansionSite = Boolean(ctrl.expansion.cachedSite);
        }
        const underAttack = ctrl.attackSpots.some((spot) => simTimeMs - spot.atMs <= 30000);
        const knows = {
            seen: ctrl.scoutIntel.getSeenCounts(simTimeMs),
            hasSeam: chooseSeam(this.world, this.stripMines, stock, yardPos.x, yardPos.y, this.tileMap.tileSize, new Set(), {
                side: ctrl.playerId,
                tileMap: this.tileMap,
                miningRules: this.baseSystem?.rules?.mining,
                maxTier: this.baseSystem?.currentTierOf?.(ctrl.playerId) ?? 4
            }) !== null,
            hasSeep: chooseSeep(this.world, this.dieselSeeps, yardPos.x, yardPos.y, this.tileMap.tileSize, { side: ctrl.playerId }) !== null,
            underAttack,
            hasAttacked: ctrl.hasAttacked,
            nearSeamsTaken,
            hasExpansionSite,
            yardCount: yards.length
        };
        const command = ctrl.economist.nextCommand(yard, simTimeMs, knows);
        if (command) {
            ctrl.lastBuildOrderMs = simTimeMs;
            this._enqueue(ctrl, command.type, command.payload, tick);
        }
        if (yards.length > 1 && simTimeMs - ctrl.lastSecondaryOrderMs >= Math.max(ctrl.cadence.buildMs, 4000)) {
            for (const secYard of yards.slice(1)) {
                const secCmd = ctrl.economist.nextSecondaryCommand(secYard, simTimeMs, knows);
                if (secCmd) {
                    ctrl.lastSecondaryOrderMs = simTimeMs;
                    this._enqueue(ctrl, secCmd.type, secCmd.payload, tick);
                    break;
                }
            }
        }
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
        const rallyPoint = yard ? this._rallyPoint(ctrl, yard, friendlyBuildings, simTimeMs) : { x: home.x, y: home.y };
        const seesTile = (tx, ty) => ctrl.visibilityGrid.isTileVisible(ctrl.playerId, tx, ty);
        ctrl.finder.remember(snap.enemyTargets, seesTile, simTimeMs);

        // Fuel & supply logistics (AI30): keep attack waves escorted, return before empty, rescue safe wrecks.
        const committedIds = new Set();
        if (ctrl.waves.state === WAVE_STATES.ATTACKING) {
            for (const id of ctrl.waves.waveIds) committedIds.add(id);
        }
        if (ctrl.finder.scoutId !== null && ctrl.finder.buildings.size === 0) {
            committedIds.add(ctrl.finder.scoutId);
        }
        const fuelRes = ctrl.fuelSupply.update({
            world: this.world,
            match: this.match,
            supplySystem: this.supplySystem,
            tileMap: this.tileMap,
            simTimeMs,
            rallyPoint,
            waveState: ctrl.waves.state,
            // The supply truck stays with those at the front, not halfway to the ones who are catching up
            waveIds: new Set([...ctrl.waves.waveIds].filter((id) => !ctrl.waves.followers.has(id))),
            committedIds,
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

        // Record recent threats near friendly buildings so new turrets and walls face them (AI41).
        const { tileSize } = this.tileMap;
        ctrl.attackSpots = ctrl.attackSpots.filter((s) => simTimeMs - s.atMs <= 300000);
        for (const enemy of snap.enemyUnits) {
            const nearBuilding = friendlyBuildings.some((b) => dist(b.x, b.y, enemy.x, enemy.y) <= 16 * tileSize);
            if (!nearBuilding) continue;
            const existing = ctrl.attackSpots.find((s) => dist(s.x, s.y, enemy.x, enemy.y) <= 6 * tileSize);
            if (existing) {
                existing.x = enemy.x;
                existing.y = enemy.y;
                existing.atMs = simTimeMs;
            } else {
                ctrl.attackSpots.push({ x: enemy.x, y: enemy.y, atMs: simTimeMs });
                if (ctrl.attackSpots.length > 6) ctrl.attackSpots.shift();
            }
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

        // An order stays with a unit after it has arrived, or after its target has fallen
        const isIdle = ({ currentCommand, currentTargetId, entity }) => !currentCommand || currentCommand === "guard" || currentCommand === "stop"
            || (!entity.getComponent(MovementComponent)?.isMoving && !isAlive(this.world.getEntityById(currentTargetId)));
        const free = activeUnits.filter(({ id }) => !busyDefenderIds.has(id));
        const hasSeenTile = (tx, ty) => ctrl.visibilityGrid.isTileExplored(ctrl.playerId, tx, ty);
        const scout = ctrl.finder.scout({
            units: free,
            simTimeMs,
            isExplored: hasSeenTile,
            isLost: (id) => !isAlive(this.world.getEntityById(id)),
            size: this.tileMap
        });
        if (scout) this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [scout.id], x: scout.x, y: scout.y }, tick);

        // Escort a travelling expansion builder with 2-3 nearby combat units (AI41).
        const escortIds = ctrl.expansion.escortIds;
        const builderEnt = ctrl.expansion.builderId !== null ? this.world.getEntityById(ctrl.expansion.builderId) : null;
        if (!builderEnt || !isAlive(builderEnt) || !isMcvEntity(builderEnt) || !ctrl.expansion.targetSite) {
            ctrl.expansion.builderId = null;
            ctrl.expansion.targetSite = null;
            escortIds.clear();
        } else {
            const bt = builderEnt.getComponent(TransformComponent);
            const target = ctrl.expansion.targetSite;
            for (const id of [...escortIds]) {
                if (!activeUnits.some((u) => u.id === id)) escortIds.delete(id);
            }
            if (bt && escortIds.size < 3) {
                const candidates = free
                    .filter((u) => u.id !== ctrl.finder.scoutId && !escortIds.has(u.id) && !ctrl.waves.waveIds.has(u.id) && u.canAttack !== false && isIdle(u))
                    .sort((a, b) => dist(a.x, a.y, bt.x, bt.y) - dist(b.x, b.y, bt.x, bt.y) || a.id - b.id);
                const maxWanted = candidates.length >= 2 ? 3 : 2;
                for (const unit of candidates) {
                    if (escortIds.size >= maxWanted) break;
                    escortIds.add(unit.id);
                }
            }
            if (bt && escortIds.size > 0) {
                const dx = target.x - bt.x;
                const dy = target.y - bt.y;
                const dLen = Math.hypot(dx, dy) || 1;
                const leadX = dLen > 2.5 * tileSize ? bt.x + (dx / dLen) * 2.5 * tileSize : target.x;
                const leadY = dLen > 2.5 * tileSize ? bt.y + (dy / dLen) * 2.5 * tileSize : target.y;
                const needingOrder = activeUnits
                    .filter((u) => escortIds.has(u.id) && (isIdle(u) || dist(u.x, u.y, leadX, leadY) > 6 * tileSize))
                    .map((u) => u.id);
                if (needingOrder.length > 0) {
                    this._enqueue(ctrl, COMMAND_TYPES.ATTACK, { entityIds: needingOrder, x: leadX, y: leadY }, tick);
                }
            }
        }

        const runMicro = () => {
            const microUnits = ctrl.waves.state === WAVE_STATES.RETREATING
                ? activeUnits.filter((u) => !ctrl.waves.waveIds.has(u.id))
                : activeUnits;
            if (microUnits.length === 0 || snap.enemyTargets.length === 0) return;
            const microRes = ctrl.micro.update({
                simTimeMs,
                friendlyUnits: microUnits,
                enemyUnits: snap.enemyUnits,
                enemyTargets: snap.enemyTargets,
                retreatPoint: this._pullBackPoint(ctrl, activeUnits, rallyPoint),
                tileMap: this.tileMap,
                ownTargetIds: ctrl.wreckers
            });
            for (const cmd of microRes.commands) {
                this._enqueue(ctrl, cmd.type, cmd.payload, tick);
            }
        };

        // Attack waves (AI05): who is under way stays in the wave, and only idle units join a new one
        const { waves } = ctrl;
        const available = free.filter((unit) => unit.id !== ctrl.finder.scoutId && !escortIds.has(unit.id) && (waves.waveIds.has(unit.id) || isIdle(unit)));
        if (available.length === 0 && waves.waveIds.size === 0) {
            ctrl.wreckers.clear();
            runMicro();
            return;
        }
        const canStand = (tx, ty) => this.tileMap.isPassable(tx, ty, "tracked");
        let targets = ctrl.finder.targets(snap.enemyTargets, hasSeenTile, simTimeMs);
        if (waves.state === WAVE_STATES.ATTACKING && !targets.some(({ id }) => !String(id).startsWith("near-"))) {
            // Nothing left to see: look around before going home
            const place = ctrl.finder.searchPlace(seesTile, canStand, simTimeMs, this.tileMap);
            targets = place ? [place] : [];
        }
        const { state, action, launched, target, unitIds, command } = waves.update({
            simTimeMs,
            availableUnits: available,
            enemyTargets: targets,
            enemyDefenders: ctrl.finder.fighters(),
            rallyPoint,
            retreatPoint: rallyPoint
        });
        ctrl.wreckers.clear();
        if (launched) {
            ctrl.hasAttacked = true;
            waves.minWaveSize = Math.min(ctrl.cadence.maxWave, waves.minWaveSize + ctrl.cadence.waveGrowth);
            ctrl.flankCleared = false;
        }
        if (state !== WAVE_STATES.ATTACKING || !target) {
            ctrl.waveAim = null;
            ctrl.flankCleared = false;
            runMicro();
            if (command) this._enqueue(ctrl, command.type, command.payload, tick);
            return;
        }
        const late = available.filter(({ id, x, y }) => !waves.waveIds.has(id) && dist(x, y, rallyPoint.x, rallyPoint.y) > waves.retreatArrivalDist);
        if (late.length > 0) this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: late.map(({ id }) => id), x: rallyPoint.x, y: rallyPoint.y }, tick);

        // A building that is only remembered can't be aimed at: go there, and aim once it is in sight.
        // Update wreckers before micro so focus-fire does not pull building-breakers away for a tick.
        const direct = visibleEnemyIds.has(target.id);
        const wavePool = activeUnits.filter(({ id }) => unitIds.includes(id));
        const isVitalTarget = Boolean(target.isBuilding || target.type === "builder" || target.itemId === "builder");
        if (direct && isVitalTarget) this._chooseWreckers(ctrl, wavePool, target, snap.enemyTargets);
        runMicro();

        const pullsBack = (id) => ctrl.micro.retreatingIds.has(id);
        const waveUnits = wavePool.filter(({ id }) => !pullsBack(id));
        const dest = (!direct && action === "march")
            ? this._marchWaypoint(ctrl, waveUnits, rallyPoint, target)
            : { x: target.x, y: target.y };
        const hasArrived = ({ x, y }) => !direct && dist(x, y, dest.x, dest.y) <= GATHERED_TILES * this.tileMap.tileSize;
        const wx = Math.round(dest.x / this.tileMap.tileSize);
        const wy = Math.round(dest.y / this.tileMap.tileSize);
        const aimChanged = ctrl.waveAim?.id !== target.id
            || ctrl.waveAim.direct !== direct
            || (!direct && (Math.abs((ctrl.waveAim.wx ?? wx) - wx) > 3 || Math.abs((ctrl.waveAim.wy ?? wy) - wy) > 3));
        const waiting = waveUnits
            .filter((unit) => (ctrl.wreckers.has(unit.id) ? unit.currentTargetId !== target.id : isIdle(unit) && !hasArrived(unit)))
            .map(({ id }) => id);
        const entityIds = command || aimChanged ? waveUnits.map(({ id }) => id) : waiting;
        if (entityIds.length === 0) return;
        ctrl.waveAim = { id: target.id, direct, wx, wy };
        const order = command?.type === COMMAND_TYPES.MOVE ? COMMAND_TYPES.MOVE : COMMAND_TYPES.ATTACK;
        this._enqueue(ctrl, order, { entityIds, ...(direct ? { targetId: target.id } : { x: dest.x, y: dest.y }) }, tick);
    }

    /** Deterministic fog-honest flank waypoint during long marches so armies avoid head-on highway stalemates. */
    _marchWaypoint(ctrl, waveUnits, rallyPoint, target) {
        if (ctrl.flankCleared) return { x: target.x, y: target.y };
        const { tileSize, width, height } = this.tileMap;
        const core = waveUnits.filter(({ id }) => !ctrl.waves.followers.has(id));
        const group = core.length > 0 ? core : waveUnits;
        if (group.length === 0) return { x: target.x, y: target.y };
        const cx = group.reduce((sum, u) => sum + u.x, 0) / group.length;
        const cy = group.reduce((sum, u) => sum + u.y, 0) / group.length;
        if (dist(cx, cy, target.x, target.y) <= 48 * tileSize) return { x: target.x, y: target.y };

        const dx = target.x - rallyPoint.x;
        const dy = target.y - rallyPoint.y;
        const totalLen = Math.hypot(dx, dy);
        if (totalLen < 64 * tileSize) return { x: target.x, y: target.y };

        const nx = dx / totalLen;
        const ny = dy / totalLen;
        const anchorDist = totalLen * 0.55;
        const progress = (cx - rallyPoint.x) * nx + (cy - rallyPoint.y) * ny;
        if (progress >= anchorDist) {
            ctrl.flankCleared = true;
            return { x: target.x, y: target.y };
        }

        // Clockwise perpendicular: opposing sides naturally take opposite flanks around the centre road.
        const px = -ny;
        const py = nx;
        const nav = this._getNav();
        const layer = nav?.layer?.("tracked", 1) ?? null;
        const startAnchor = layer?.nearestFit?.(Math.floor(cx / tileSize), Math.floor(cy / tileSize), -1, 1) ?? -1;
        const startComp = startAnchor >= 0 ? layer.componentOf(startAnchor) : -1;

        for (const offsetTiles of [26, 16]) {
            const wx = rallyPoint.x + nx * anchorDist + px * offsetTiles * tileSize;
            const wy = rallyPoint.y + ny * anchorDist + py * offsetTiles * tileSize;
            const tx = Math.floor(wx / tileSize);
            const ty = Math.floor(wy / tileSize);
            if (tx < 2 || ty < 2 || tx >= width - 2 || ty >= height - 2) continue;
            if (!this.tileMap.isPassable(tx, ty, "tracked")) continue;
            if (startComp >= 0 && (!layer.fits(tx, ty) || layer.componentOf(ty * width + tx) !== startComp)) continue;
            const cxDest = (tx + 0.5) * tileSize;
            const cyDest = (ty + 0.5) * tileSize;
            if (dist(cx, cy, cxDest, cyDest) <= GATHERED_TILES * tileSize) {
                ctrl.flankCleared = true;
                return { x: target.x, y: target.y };
            }
            return { x: cxDest, y: cyDest };
        }
        return { x: target.x, y: target.y };
    }

    /** Behind the wave on its way home, or home itself once that is near. */
    _pullBackPoint({ waves }, activeUnits, home) {
        const wave = activeUnits.filter(({ id }) => waves.waveIds.has(id) && !waves.followers.has(id));
        if (wave.length === 0) return home;
        const x = wave.reduce((sum, unit) => sum + unit.x, 0) / wave.length;
        const y = wave.reduce((sum, unit) => sum + unit.y, 0) / wave.length;
        const way = dist(x, y, home.x, home.y);
        const back = PULL_BACK_TILES * this.tileMap.tileSize;
        return way <= back ? home : { x: x + ((home.x - x) / way) * back, y: y + ((home.y - y) / way) * back };
    }

    _rallyPoint(ctrl, yard, friendlyBuildings, simTimeMs) {
        if (!ctrl.rally || simTimeMs - ctrl.rally.atMs >= RALLY_CHOICE_MS) {
            const { tileSize, width, height } = this.tileMap;
            const crystals = [];
            for (const entity of this.world.entities) {
                const node = entity.active && entity.getComponent(ResourceNodeComponent);
                if (node && !node.depleted) crystals.push(entity.getComponent(TransformComponent));
            }
            const place = findRallyPoint({
                yard: yard.getComponent(TransformComponent),
                buildings: friendlyBuildings,
                enemy: ctrl.finder.enemyPlace() ?? { x: (width * tileSize) / 2, y: (height * tileSize) / 2 },
                keepClear: crystals,
                stripMines: this.stripMines,
                tileMap: this.tileMap,
                nav: this._getNav()
            });
            ctrl.rally = { ...place, atMs: simTimeMs };
        }
        return ctrl.rally;
    }

    /** Once the wave stands at a building it goes for it: all of them when few resist, every other one in a hard fight. */
    _chooseWreckers(ctrl, waveUnits, target, enemyTargets) {
        const { tileSize } = this.tileMap;
        const isNear = ({ x, y }) => dist(x, y, target.x, target.y) <= FIGHT_TILES * tileSize;
        const near = waveUnits.filter((unit) => isNear(unit) && !unit.panicking)
            .sort((a, b) => dist(a.x, a.y, target.x, target.y) - dist(b.x, b.y, target.x, target.y) || a.id - b.id);
        const strengthOf = (units) => units.reduce((sum, { strength }) => sum + strength, 0);
        const against = strengthOf(enemyTargets.filter((enemy) => enemy.canAttack && enemy.id !== target.id && isNear(enemy)));
        const count = against <= strengthOf(near) * EASY_FIGHT ? near.length : Math.ceil(near.length / 2);
        for (const { id } of near.slice(0, count)) ctrl.wreckers.add(id);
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
