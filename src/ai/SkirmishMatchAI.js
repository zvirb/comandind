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
import { streetPlan } from "../ecs/building/streets.js";
import { unitsOnSite, unitsRefusingSite } from "../ecs/building/siteClearing.js";
import { canDeployMcv, isMcvEntity } from "../ecs/deploy/McvDeploySystem.js";
import { ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";
import { blocksHaulRamp } from "../ecs/keepClearZones.js";
import { NavMap, navClassOf } from "../pathfinding/NavMap.js";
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
import { SHOT_REACH, seesBirdsAt } from "../game/treeBirds.js";
import { BASE_REACH_TILES, baseAt, basesOf } from "../game/baseStocks.js";
import { addFactionResource, getFactionResources } from "../game/matchState.js";
import { hasBuildingCapability, resolveForFaction, roleOf } from "../data/capabilities.js";
import { ScoutIntel } from "./army/ArmyComposer.js";
import { BaseEconomist, chooseSeam, chooseSeep, darkBuildingOf } from "./economy/BaseEconomist.js";
import { findFarmSpot } from "./economy/farmSpot.js";
import { MIN_ROW_TILES, gunsOf, gunsWithoutRow, planWallRow, wallGround } from "./economy/wallRows.js";
import { chooseFirstPlant } from "./economy/firstPlant.js";
import { BuildOrderExecutor, selectBuildOrder, withEarlyFarm } from "./buildOrders/buildOrders.js";
import { applyDifficultyStartingBonus, getDifficultyProfile } from "./difficulty/AIDifficulty.js";
import { LineNetworkController, findBuildingPlacementNearBase, rateBuildingPlaces } from "./logistics/LineNetworkController.js";
import { FuelSupplyController } from "./supply/FuelSupplyController.js";
import { chooseEscorts, wardIdOf } from "./tactics/escorts.js";
import { AttackWavePlanner, WAVE_STATES } from "./tactics/AttackWavePlanner.js";
import { BaseDefenceResponder } from "./tactics/BaseDefenceResponder.js";
import { EnemyFinder, scoutAhead } from "./tactics/EnemyFinder.js";
import { findRallyPoint } from "./tactics/rallyPoint.js";
import { RepairQueue, coverPlace, refugePlace } from "./tactics/recovery.js";
import { createMicroControllerForDifficulty, extractMicroSnapshot } from "./tactics/UnitMicroController.js";

/** How close to a place is close enough for a crowd. */
const GATHERED_TILES = 6;
/** An army forms up this far from its target: further than any gun reaches. */
const STAGE_TILES = 20;
/** The gathering place is chosen anew this often, as the base grows and the enemy is found. */
const RALLY_CHOICE_MS = 20000;
/** Birds worth a look rise at most this far from a building of its own, and only so often (M34). */
const BIRDS_NEAR_BASE_TILES = 16;
const BIRDS_WAIT_MS = 30000;
/** Around a wave, this far, enemies keep it from tearing down a building all together. */
const FIGHT_TILES = 11;
/** Wounded units of a wave get out of the fire, this far back, instead of driving home across the map. */
const PULL_BACK_TILES = 9;
/** The order to go home stands until that place has moved this far. */
const HOME_MOVED_TILES = 3;
/** Crystals this near the nearest one belong to the same field. */
const CRYSTAL_FIELD_TILES = 6;
/** How often a computer player looks for a place for a new row of walls, and how far from the headquarters an attack shows where the enemy comes from. */
const WALL_SEARCH_MS = 30000;
const WALL_THREAT_TILES = 6;
/** A gun closer than this to a row of walls stands behind it. */
const WALL_GUARD_TILES = 5;
/** The way out towards the enemy stays open this far from the headquarters. */
const WALL_WAY_OUT_TILES = 28;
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
    normal: Object.freeze({ buildMs: 2200, placeMs: 1200, minWave: 7, waveGrowth: 1, maxWave: 14, microOverrides: Object.freeze({}) }),
    hard: Object.freeze({ buildMs: 400, placeMs: 350, farmsEarly: true, minWave: 10, waveGrowth: 2, maxWave: 24, microOverrides: Object.freeze({}) }),
    brutal: Object.freeze({ buildMs: 150, placeMs: 200, farmsEarly: true, minWave: 12, waveGrowth: 2, maxWave: 30, microOverrides: Object.freeze({}) })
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
/** A free place this many tiles further away is as good as one in the middle of a road. */
const MOST_ROAD_COST = 3;

function roadTilesBelow(tileMap, tx, ty, w, h) {
    let count = 0;
    for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) if (tileMap.getTerrain(x, y) === TERRAIN.ROAD) count++;
    return count;
}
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
    maxRadius = 64
} = {}) {
    const t = entity?.getComponent(TransformComponent);
    if (!t || !tileMap) return null;
    const { tileSize, width, height } = tileMap;
    const startTx = Math.floor(t.x / tileSize);
    const startTy = Math.floor(t.y / tileSize);
    const move = entity.getComponent(MovementComponent);
    const movementClass = move ? navClassOf(move) : "tracked";
    const navWidth = move?.navWidth || 3;
    const ownerSide = playerId ?? sideOf(entity);

    const navMap = nav || new NavMap(tileMap);
    const layer = navMap.layer(movementClass, navWidth);
    const ax = Math.round(t.x / tileSize - layer.width / 2);
    const ay = Math.round(t.y / tileSize - layer.width / 2);
    const startAnchor = layer.nearestFit(ax, ay, -1, 1);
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
                const cx = startTx + dx;
                const cy = startTy + dy;
                if (!tileMap.inBounds(cx, cy)) continue;
                if (excludedSites?.has(`${cx},${cy}`)) continue;

                const gx = Math.round(cx + 0.5 - layer.width / 2);
                const gy = Math.round(cy + 0.5 - layer.width / 2);
                if (!layer.fits(gx, gy) || layer.componentOf(gy * width + gx) !== startComp) continue;

                fakeTransform.x = (cx + 0.5) * tileSize;
                fakeTransform.y = (cy + 0.5) * tileSize;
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

function isFootprintClearOnMap(tileMap, tx, ty, w, h) {
    if (!tileMap.inBounds(tx, ty) || !tileMap.inBounds(tx + w - 1, ty + h - 1)) return false;
    const elev = tileMap.getElevation(tx, ty);
    for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
            if (!isTileBuildableForBase(tileMap, tx + dx, ty + dy, elev)) return false;
        }
    }
    return !blocksHaulRamp(tileMap, tx, ty, w, h);
}

function collectBaseFootprintHints(baseSystem, playerId) {
    const tileSize = baseSystem.tileMap?.tileSize || 48;
    const aprons = [];
    const farmBuffers = [];
    const unitTiles = [];
    const guns = [];
    for (const entity of baseSystem.world?.entities || []) {
        if (!isAlive(entity)) continue;
        const tr = entity.getComponent(TransformComponent);
        if (!tr) continue;
        if (entity.hasComponent(UnitComponent)) {
            unitTiles.push({ tx: Math.floor(tr.x / tileSize), ty: Math.floor(tr.y / tileSize) });
            continue;
        }
        const b = entity.getComponent(BuildingComponent);
        if (!b || (b.playerId ?? b.faction) !== playerId) continue;
        const rw = Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize));
        const rh = Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize));
        const rtx = Math.round(tr.x / tileSize - rw / 2);
        const rty = Math.round(tr.y / tileSize - rh / 2);
        const bRole = roleOf(b.buildingType, baseSystem.buildingDefs, null, "buildings");
        if (bRole === "turret" || bRole === "aa-site") {
            guns.push({ x: tr.x, y: tr.y, tx: rtx, ty: rty, role: bRole });
        }
        if (b.buildingType === "farm" || bRole === "farm") {
            farmBuffers.push({ x0: rtx - 1, y0: rty - 1, x1: rtx + rw + 1, y1: rty + rh + 1 });
            continue;
        }
        if (!(b.buildingType === "refinery" || (b.isDropoff && !b.isHeadquarters))) continue;
        const dir = b.dockApproachDir || "south";
        if (dir === "west") aprons.push({ x0: rtx - 6, y0: rty - 1, x1: rtx, y1: rty + rh + 1 });
        else if (dir === "east") aprons.push({ x0: rtx + rw, y0: rty - 1, x1: rtx + rw + 6, y1: rty + rh + 1 });
        else if (dir === "north") aprons.push({ x0: rtx - 1, y0: rty - 6, x1: rtx + rw + 1, y1: rty });
        else aprons.push({ x0: rtx - 1, y0: rty + rh, x1: rtx + rw + 1, y1: rty + rh + 6 });
    }
    return { tileSize, aprons, farmBuffers, unitTiles, guns };
}

/**
 * Find a reachable level 5x5 expansion HQ site near free strip mines or crystal fields,
 * well clear of existing HQs and remembered enemy positions (AI41).
 */
export function findExpansionBaseSpot(entity, tileMap, {
    world = null,
    match = null,
    playerId = null,
    nav = null,
    hqs = [],
    enemyPoints = [],
    stripMines = [],
    activeMineTypes = new Set(),
    excludedSites = null,
    blockedUnitIds = null,
    minHqTiles = 23,
    minOtherHqTiles = 22,
    maxHqTiles = null,
    minEnemyTiles = 18
} = {}) {
    const t = entity?.getComponent(TransformComponent);
    if (!t || !tileMap) return null;
    const { tileSize, width, height } = tileMap;
    if (Math.min(width, height) < 96) return null;
    const effectiveMaxHqTiles = Number.isFinite(maxHqTiles)
        ? maxHqTiles
        : Math.max(56, Math.round(Math.min(width, height) * 0.42));
    const move = entity.getComponent(MovementComponent);
    const movementClass = move ? navClassOf(move) : "tracked";
    const navWidth = move?.navWidth || 3;
    const ownerSide = playerId ?? sideOf(entity);
    const refs = hqs.length > 0 ? hqs : [t];

    const navMap = nav || new NavMap(tileMap);
    const layer = navMap.layer(movementClass, navWidth);
    const ax = Math.round(t.x / tileSize - layer.width / 2);
    const ay = Math.round(t.y / tileSize - layer.width / 2);
    const startAnchor = layer.nearestFit(ax, ay, -1, 1);
    if (startAnchor < 0) return null;
    const startComp = layer.componentOf(startAnchor);
    if (startComp < 0) return null;

    const nearestHqDistTiles = (px, py) => {
        let best = Infinity;
        for (const hq of refs) {
            const d = dist(px, py, hq.x, hq.y) / tileSize;
            if (d < best) best = d;
        }
        return best;
    };

    const anchors = [];
    const seenAnchors = new Set();
    const pushAnchor = (axTile, ayTile, type) => {
        const cellKey = `${Math.floor(axTile / 6)},${Math.floor(ayTile / 6)}:${type}`;
        if (seenAnchors.has(cellKey)) return;
        const x = (axTile + 0.5) * tileSize;
        const y = (ayTile + 0.5) * tileSize;
        const hqD = nearestHqDistTiles(x, y);
        if (hqD < minHqTiles - 6 || hqD > effectiveMaxHqTiles + 8) return;
        seenAnchors.add(cellKey);
        anchors.push({ tx: axTile, ty: ayTile, x, y, type });
    };

    const occupiedPockets = new Set();
    if (world?.entities) {
        for (const ent of world.entities) {
            if (!isAlive(ent)) continue;
            const mc = ent.getComponent(MobileMineComponent);
            if (!mc || !mc.unpacked) continue;
            if (mc.stripMineId && mc.pocketId) occupiedPockets.add(`${mc.stripMineId}:${mc.pocketId}`);
            else if (mc.stripMineId) occupiedPockets.add(`${mc.stripMineId}:*`);
        }
    }
    for (const site of stripMines || []) {
        let freeType = null;
        const fallbackSeams = [];
        for (const seam of site?.seamTiles || []) {
            const finite = isFiniteStripMineSite(site, seam);
            if (finite && (seam.depleted || seam.amount <= 0)) continue;
            const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
            if (occupiedPockets.has(`${site.id}:${pocketId}`) || occupiedPockets.has(`${site.id}:*`)) continue;
            const seamType = seam.resourceType ?? site.resourceType ?? "steel";
            if (!freeType) freeType = seamType;
            fallbackSeams.push({ x: seam.x, y: seam.y, type: seamType });
        }
        if (!freeType) continue;
        if (Array.isArray(site?.ramps) && site.ramps.length > 0) {
            let pushedRamp = false;
            for (const ramp of site.ramps) {
                const exit = ramp?.tiles?.[0];
                if (!exit) continue;
                pushAnchor(exit.x, exit.y, freeType);
                pushedRamp = true;
            }
            if (pushedRamp) continue;
        }
        for (const s of fallbackSeams) pushAnchor(s.x, s.y, s.type);
    }
    if (world?.entities) {
        for (const candidate of world.entities) {
            if (!candidate?.active || candidate.destroyed) continue;
            const node = candidate.getComponent(ResourceNodeComponent);
            if (!node || node.resourceType !== "crystal" || node.depleted) continue;
            const pos = candidate.getComponent(TransformComponent);
            if (!pos) continue;
            pushAnchor(Math.floor(pos.x / tileSize), Math.floor(pos.y / tileSize), "crystal");
        }
    }
    if (anchors.length === 0) return null;

    const fakeTransform = { x: t.x, y: t.y };
    const fakeEntity = {
        id: entity.id,
        destroyed: false,
        getComponent: (Comp) => (Comp === TransformComponent ? fakeTransform : entity.getComponent(Comp))
    };

    const checked = new Set();
    let best = null;
    let bestScore = Infinity;

    for (const anchor of anchors) {
        const typeBonus = (activeMineTypes.has(anchor.type) ? 0 : 12)
            + (anchor.type === "copper" && !activeMineTypes.has("copper") ? 8 : 0)
            + (anchor.type === "crystal" ? 5 : 0);
        for (let dy = -13; dy <= 13; dy += 2) {
            for (let dx = -13; dx <= 13; dx += 2) {
                const ar = Math.hypot(dx, dy);
                if (ar < 3.5 || ar > 15.5) continue;
                const cx = anchor.tx + dx;
                const cy = anchor.ty + dy;
                if (!tileMap.inBounds(cx, cy)) continue;
                const key = `${cx},${cy}`;
                if (excludedSites?.has(key) || checked.has(key)) continue;
                checked.add(key);

                const gx = Math.round(cx + 0.5 - layer.width / 2);
                const gy = Math.round(cy + 0.5 - layer.width / 2);
                if (!layer.fits(gx, gy) || layer.componentOf(gy * width + gx) !== startComp) continue;

                const px = (cx + 0.5) * tileSize;
                const py = (cy + 0.5) * tileSize;
                const nearHq = nearestHqDistTiles(px, py);
                if (nearHq < minHqTiles || nearHq > effectiveMaxHqTiles) continue;
                if (refs.some((hq) => dist(px, py, hq.x, hq.y) / tileSize < minOtherHqTiles)) continue;
                if (enemyPoints.some((ep) => dist(px, py, ep.x, ep.y) / tileSize < minEnemyTiles)) continue;

                fakeTransform.x = px;
                fakeTransform.y = py;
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
                if (room.exitTiles < 2) continue;

                const score = Math.abs(ar - 6) * 0.9
                    + nearHq * 0.25
                    - typeBonus
                    - (room.hasBuildingRoom ? 15 : 0)
                    - room.pads4x4 * 2
                    - room.pads3x3 * 0.5
                    + (unitStatus.hasMovableFriendly ? 4 : 0);
                if (!best || score < bestScore - 1e-6 || (Math.abs(score - bestScore) <= 1e-6 && (cy < best.cy || (cy === best.cy && cx < best.cx)))) {
                    best = {
                        cx,
                        cy,
                        x: px,
                        y: py,
                        resourceType: anchor.type,
                        hasBuildingRoom: room.hasBuildingRoom,
                        ringBuildable: room.ringBuildable
                    };
                    bestScore = score;
                }
            }
        }
    }
    return best;
}

/**
 * Place turrets and AA sites according to faction taste (`defenceSpacingTiles`, ring radii)
 * facing `threatPoint` or the map centre (AI41). Walls go in rows (see economy/wallRows.js).
 */
export function findDefencePlacement(baseSystem, playerId, buildingType, homeBase, homePos, {
    threatPoint = null,
    taste = null,
    yardId = null,
    wallTiles = []
} = {}) {
    if (!baseSystem?.tileMap || !baseSystem?.buildingDefs || !homePos) return null;
    const def = baseSystem.buildingDefs.get(buildingType);
    if (!def) return null;
    const { tileSize, aprons, farmBuffers, unitTiles, guns } = collectBaseFootprintHints(baseSystem, playerId);
    const w = Math.max(1, Math.trunc(Number(def.width) || 1));
    const h = Math.max(1, Math.trunc(Number(def.height) || 1));
    const minR = taste?.defenceRingMinTiles ?? 5;
    const maxR = (taste?.defenceRingMaxTiles ?? 10) + 4;
    const spacing = taste?.defenceSpacingTiles ?? 4;
    const idealR = (minR + (taste?.defenceRingMaxTiles ?? 10)) / 2;
    const aimPoint = threatPoint || {
        x: (baseSystem.tileMap.width * tileSize) / 2,
        y: (baseSystem.tileMap.height * tileSize) / 2
    };
    const vx = aimPoint.x - homePos.x;
    const vy = aimPoint.y - homePos.y;
    const vLen = Math.hypot(vx, vy) || 1;
    const dirX = vx / vLen;
    const dirY = vy / vLen;

    const checked = new Set();
    let best = null;
    let bestScore = Infinity;

    const consider = (tx, ty) => {
        const key = `${tx},${ty}`;
        if (checked.has(key)) return;
        checked.add(key);
        if (!isFootprintClearOnMap(baseSystem.tileMap, tx, ty, w, h)) return;
        const evalRes = baseSystem.evaluate(playerId, buildingType, tx, ty, yardId);
        if (!evalRes || !evalRes.valid) return;
        const px = (tx + w / 2) * tileSize;
        const py = (ty + h / 2) * tileSize;
        const dTiles = dist(px, py, homePos.x, homePos.y) / tileSize;
        const relX = (px - homePos.x) / (Math.hypot(px - homePos.x, py - homePos.y) || 1);
        const relY = (py - homePos.y) / (Math.hypot(px - homePos.x, py - homePos.y) || 1);
        const facingDot = relX * dirX + relY * dirY;
        let score = Math.abs(dTiles - idealR) * 0.9 - facingDot * (threatPoint ? 6 : 2.5);
        if (aprons.some((a) => tx < a.x1 && tx + w > a.x0 && ty < a.y1 && ty + h > a.y0)) score += 80;
        if (unitTiles.some((u) => u.tx >= tx && u.tx < tx + w && u.ty >= ty && u.ty < ty + h)) score += 120;
        if (farmBuffers.some((fb) => tx < fb.x1 && tx + w > fb.x0 && ty < fb.y1 && ty + h > fb.y0)) score += 35;
        for (const gun of guns) {
            const gd = dist(px, py, gun.x, gun.y) / tileSize;
            if (gd < spacing) score += (spacing - gd) * 18;
        }
        // Behind a row of walls rather than in front of it
        if (wallTiles.some((wall) => dist(wall.tx, wall.ty, tx, ty) < WALL_GUARD_TILES
            && (tx + w / 2 - wall.tx - 0.5) * dirX + (ty + h / 2 - wall.ty - 0.5) * dirY > 0)) score += 20;
        if (!best || score < bestScore - 1e-6 || (Math.abs(score - bestScore) <= 1e-6 && (ty < best.ty || (ty === best.ty && tx < best.tx)))) {
            best = { tx, ty, x: px, y: py };
            bestScore = score;
        }
    };

    const cx = Math.floor(homePos.x / tileSize);
    const cy = Math.floor(homePos.y / tileSize);
    for (let r = minR; r <= maxR; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                consider(cx + dx - Math.floor(w / 2), cy + dy - Math.floor(h / 2));
            }
        }
    }
    return best;
}

/**
 * Fallback placement search around every completed non-farm building inside `homeBase`
 * when the HQ ring itself is crowded (e.g. for 5x5 repair bays or extra factories) (AI41).
 */
export function findExpandedBasePlacement(baseSystem, playerId, buildingType, homeBase, {
    yardId = null,
    towardPoint = null
} = {}) {
    if (!baseSystem?.tileMap || !baseSystem?.buildingDefs || !homeBase) return null;
    const def = baseSystem.buildingDefs.get(buildingType);
    if (!def) return null;
    const { tileSize, aprons, farmBuffers, unitTiles } = collectBaseFootprintHints(baseSystem, playerId);
    const w = Math.max(1, Math.trunc(Number(def.width) || 1));
    const h = Math.max(1, Math.trunc(Number(def.height) || 1));
    const origin = homeBase.depots?.[0] || homeBase;
    const reach = BASE_REACH_TILES * tileSize;
    const anchors = [];
    for (const entity of baseSystem.world?.entities || []) {
        if (!isAlive(entity)) continue;
        const b = entity.getComponent(BuildingComponent);
        const tr = entity.getComponent(TransformComponent);
        if (!b || !tr || b.constructing || (b.playerId ?? b.faction) !== playerId) continue;
        if (roleOf(b.buildingType, baseSystem.buildingDefs, null, "buildings") === "farm") continue;
        if (Number.isFinite(origin?.x) && Number.isFinite(origin?.y) && dist(tr.x, tr.y, origin.x, origin.y) > reach) continue;
        anchors.push({ x: tr.x, y: tr.y });
    }
    if (anchors.length === 0) return null;
    const searchAnchors = anchors.length > 10 ? anchors.slice(-10) : anchors;
    const checked = new Set();
    const places = [];
    const streets = streetPlan(baseSystem, playerId, buildingType);
    for (const anchor of searchAnchors) {
        const cx = Math.floor(anchor.x / tileSize);
        const cy = Math.floor(anchor.y / tileSize);
        for (let r = 1; r <= 7; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    const tx = cx + dx - Math.floor(w / 2);
                    const ty = cy + dy - Math.floor(h / 2);
                    const key = `${tx},${ty}`;
                    if (checked.has(key)) continue;
                    checked.add(key);
                    if (!isFootprintClearOnMap(baseSystem.tileMap, tx, ty, w, h)) continue;
                    const evalRes = baseSystem.evaluate(playerId, buildingType, tx, ty, yardId);
                    if (!evalRes || !evalRes.valid) continue;
                    const px = (tx + w / 2) * tileSize;
                    const py = (ty + h / 2) * tileSize;
                    let score = r;
                    if (aprons.some((a) => tx < a.x1 && tx + w > a.x0 && ty < a.y1 && ty + h > a.y0)) score += 60;
                    if (unitTiles.some((u) => u.tx >= tx && u.tx < tx + w && u.ty >= ty && u.ty < ty + h)) score += 120;
                    if (farmBuffers.some((fb) => tx < fb.x1 && tx + w > fb.x0 && ty < fb.y1 && ty + h > fb.y0)) score += 35;
                    if (towardPoint) score += (dist(px, py, towardPoint.x, towardPoint.y) / tileSize) * 0.05;
                    score += streets.costOf(tx, ty, origin);
                    score += Math.min(MOST_ROAD_COST, roadTilesBelow(baseSystem.tileMap, tx, ty, w, h) * 0.5); // rather beside a road than on it (B51)
                    places.push({ tx, ty, x: px, y: py, score });
                }
            }
        }
    }
    const best = streets.choose(places);
    return best && { tx: best.tx, ty: best.ty, x: best.x, y: best.y };
}

function resolveAiSlots(players, humanPlayerId = null, humanPlayerFaction = null) {
    if (!Array.isArray(players) || players.length === 0) return [];
    const hasHuman = Boolean(humanPlayerId) || players.some((p) => p && p.isHuman === true);
    const seenIds = new Set();
    const out = [];
    for (const p of players) {
        if (!p || !p.faction || p.type === "open" || p.type === "script") continue;
        // A civilian mayor has no army: the military AI never drives it.
        if (p.faction === "civilian") continue;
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

            const chosen = selectBuildOrder(faction, {
                seed: Math.trunc(Number(seed) || 1) + idx * 31,
                ...(buildOrders ? { buildOrders } : {}),
                ...(slot.openingId ? { openingId: slot.openingId } : {})
            });
            const opening = cadence.farmsEarly ? withEarlyFarm(chosen) : chosen;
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
                lastBirdsId: 0, // the newest flock it has thought about (M34)
                lastBirdsMs: -Infinity,
                visibilityGrid: null,
                ownVisibilityGrid: null,
                logistics: new LineNetworkController({ faction: playerId, playerId }),
                fuelSupply: new FuelSupplyController({ faction: playerId, playerId }),
                defence: new BaseDefenceResponder(),
                waves: new AttackWavePlanner({
                    minWaveSize,
                    retreatOddsRatio: difficulty.retreatOddsRatio,
                    retreatLossRatio: difficulty.retreatLossRatio,
                    retreatArrivalDist: GATHERED_TILES * tileMap.tileSize,
                    defenseRadius: FIGHT_TILES * tileMap.tileSize,
                    stageDistance: STAGE_TILES * tileMap.tileSize
                }),
                rally: null, // { x, y, atMs }: where new units wait
                repairs: new RepairQueue(),
                retreatTo: null, // { x, y }: where the wave was last ordered to on its way home
                wreckers: new Set(), // units of the wave that shoot at its building and nothing else
                waveAim: null, // { id, direct }: what the wave was sent to, and whether it was in sight then
                flankCleared: false,
                economist: new BaseEconomist({ world, match, baseSystem, powerSystem, faction, playerId, executor, difficulty }),
                finder: new EnemyFinder({
                    starts: startingPositions,
                    tileSize: tileMap.tileSize,
                    typeOf: (id) => roleOf(id, baseSystem?.buildingDefs, null, "buildings") ?? id
                }),
                seamOf: new Map(), // mobile mine -> the seam it drives to
                mcvSites: new Map(), // builder id -> unpack refusal/target tracking (AI34)
                readyPlacementFailures: new Map(), // payer:buildingType -> failed placement count (AI41)
                placementCancelCounts: new Map(), // payer:buildingType -> cancel count for exponential cooldown
                placementCooldowns: new Map(), // payer:buildingType -> retry-after simTimeMs (AI41)
                lastAttackPoint: null,
                wallRows: [], // rows of wall tiles, begun and finished (AI62)
                noWallRowUntilMs: -Infinity,
                lastAttackMs: -Infinity,
                expansionCheck: { hasSite: false, homeResourcesTaken: false, checkedAtMs: -Infinity },
                expansionBuilderId: null,
                expansionTarget: null,
                expansionEscortIds: new Set(),
                lastEscortOrderMs: -Infinity,
                siteAvailCache: new Map(), // yardId -> { hasSeam, hasSeep, atMs }
                micro: createMicroControllerForDifficulty(difficulty.id, microOverrides),
                elapsedMs: difficulty.decisionIntervalMs,
                lastCheatTick: 0,
                lastDeployOrderMs: new Map(),
                lastBuildOrderMs: -Infinity,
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
            ctrl.retreatTo = null;
            ctrl.seamOf.clear();
            ctrl.mcvSites.clear();
            ctrl.readyPlacementFailures.clear();
            ctrl.placementCancelCounts.clear();
            ctrl.placementCooldowns.clear();
            ctrl.siteAvailCache.clear();
            ctrl.expansionCheck = { hasSite: false, homeResourcesTaken: false, checkedAtMs: -Infinity };
            ctrl.expansionTarget = null;
            ctrl.wallRows = ctrl.wallRows.map((row) => row.map(({ tx, ty }) => ({ tx: tx + (shift.dx || 0), ty: ty + (shift.dy || 0) })));
            if (ctrl.lastAttackPoint) {
                ctrl.lastAttackPoint = {
                    x: ctrl.lastAttackPoint.x + shift.dx * this.tileMap.tileSize,
                    y: ctrl.lastAttackPoint.y + shift.dy * this.tileMap.tileSize
                };
            }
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

    _stepExpansionMcv(ctrl, entity, yards, simTimeMs, tick) {
        if (yards.length >= ctrl.economist.growthPlan.maxBases) return;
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
            return !hasBlockingUnitOnSite(check, entity, {
                world: this.world,
                match: this.match,
                tileMap: this.tileMap,
                ownerSide: ctrl.playerId,
                blockedUnitIds: state.blockedUnitIds
            }).blocked;
        };

        if (state.targetSite) {
            const { cx, cy, x, y } = state.targetSite;
            const atTarget = curTx === cx && curTy === cy && dist(t.x, t.y, x, y) <= tileSize * 0.48;
            if (atTarget) {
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
            } else if (!isSiteUsable(cx, cy)) {
                state.refusals += 1;
                state.excludedSites.add(`${cx},${cy}`);
                state.targetSite = null;
                state.moveAttempts = 0;
            } else if (move?.isMoving) {
                ctrl.expansionBuilderId = entity.id;
                ctrl.expansionTarget = state.targetSite;
                return;
            } else {
                const prev = ctrl.lastDeployOrderMs.get(entity.id) ?? -Infinity;
                if (simTimeMs - prev < 2000) return;
                if (state.moveAttempts >= 3) {
                    state.excludedSites.add(`${cx},${cy}`);
                    state.targetSite = null;
                    state.moveAttempts = 0;
                } else {
                    state.moveAttempts += 1;
                    ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
                    ctrl.expansionBuilderId = entity.id;
                    ctrl.expansionTarget = state.targetSite;
                    this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [entity.id], x, y }, tick);
                    return;
                }
            }
        }

        if (simTimeMs < state.noSpotUntilMs) return;
        const hqs = yards.map((y) => y.getComponent(TransformComponent)).filter(Boolean);
        const enemyPoints = [
            ...[...ctrl.finder.buildings.values()].map(({ x, y }) => ({ x, y })),
            ...ctrl.finder.leads.map(({ x, y }) => ({ x, y }))
        ];
        const activeMineTypes = new Set(
            [...ctrl.seamOf]
                .filter(([id]) => isAlive(this.world.getEntityById(id)))
                .map(([, { type }]) => type)
                .filter(Boolean)
        );
        const spot = findExpansionBaseSpot(entity, this.tileMap, {
            world: this.world,
            match: this.match,
            playerId: ctrl.playerId,
            nav: this._getNav(),
            hqs,
            enemyPoints,
            stripMines: this.stripMines,
            activeMineTypes,
            excludedSites: state.excludedSites,
            blockedUnitIds: state.blockedUnitIds
        });
        if (!spot) {
            state.noSpotUntilMs = simTimeMs + 10000;
            return;
        }
        state.targetSite = spot;
        state.moveAttempts = 1;
        ctrl.expansionBuilderId = entity.id;
        ctrl.expansionTarget = spot;
        ctrl.lastDeployOrderMs.set(entity.id, simTimeMs);
        this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [entity.id], x: spot.x, y: spot.y }, tick);
    }

    _stepOpeningUnits(ctrl, simTimeMs, tick) {
        const { tileSize } = this.tileMap;
        const yards = this.baseSystem.yardsOf(ctrl.playerId).filter(isAlive);

        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const u = entity.getComponent(UnitComponent);
            if (!u || sideOf(entity) !== ctrl.playerId) continue;

            // Unpack starting MCV into an HQ, or send an expansion builder to a new site (AI34, AI41).
            if (isMcvEntity(entity)) {
                if (yards.length === 0) {
                    this._stepMcv(ctrl, entity, simTimeMs, tick);
                } else {
                    this._stepExpansionMcv(ctrl, entity, yards, simTimeMs, tick);
                }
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

    /** Where a piece of wall of this kind may stand now. */
    _wallCheck(ctrl, wallId, yardId) {
        const { baseSystem, tileMap } = this;
        return (tx, ty) => isFootprintClearOnMap(tileMap, tx, ty, 1, 1)
            && Boolean(baseSystem.evaluate(ctrl.playerId, wallId, tx, ty, yardId)?.valid);
    }

    /** The next missing piece of a row of walls that has begun, as a place to build, or null (AI62). */
    _nextWallPiece(ctrl, wallId, yardId) {
        const isFree = this._wallCheck(ctrl, wallId, yardId);
        const { tileSize } = this.tileMap;
        for (const row of ctrl.wallRows) {
            const piece = row.find(({ tx, ty }) => isFree(tx, ty));
            if (piece) return { ...piece, x: (piece.tx + 0.5) * tileSize, y: (piece.ty + 0.5) * tileSize };
        }
        return null;
    }

    /**
     * Whether a wall may be built now: a row that has begun is finished and mended first; a new one starts in front
     * of a gun while the base still wants `room` pieces. Without a place that makes sense the concrete goes elsewhere.
     */
    _wantsWall(ctrl, yardId, homePos, wallId, room, simTimeMs) {
        if (this._nextWallPiece(ctrl, wallId, yardId)) return true;
        if (room < MIN_ROW_TILES || simTimeMs < ctrl.noWallRowUntilMs) return false;
        ctrl.noWallRowUntilMs = simTimeMs + WALL_SEARCH_MS;
        const { baseSystem, tileMap } = this;
        const { tileSize } = tileMap;
        const threat = ctrl.lastAttackPoint && dist(ctrl.lastAttackPoint.x, ctrl.lastAttackPoint.y, homePos.x, homePos.y) > WALL_THREAT_TILES * tileSize
            ? ctrl.lastAttackPoint
            : { x: tileMap.width * tileSize / 2, y: tileMap.height * tileSize / 2 };
        const length = Math.hypot(threat.x - homePos.x, threat.y - homePos.y) || 1;
        const dir = { x: (threat.x - homePos.x) / length, y: (threat.y - homePos.y) / length };
        const wayOut = WALL_WAY_OUT_TILES * tileSize;
        const mines = [...this.world.entities]
            .filter((entity) => isAlive(entity) && sideOf(entity) === ctrl.playerId && entity.getComponent(MobileMineComponent)?.unpacked)
            .map((entity) => entity.getComponent(TransformComponent));
        const places = [this._crystalFieldNear(homePos), ...mines, { x: homePos.x + dir.x * wayOut, y: homePos.y + dir.y * wayOut }].filter(Boolean);
        const ground = wallGround({
            baseSystem, side: ctrl.playerId, nav: this._getNav(), places, isFree: this._wallCheck(ctrl, wallId, yardId)
        });
        const allGuns = gunsOf(ground.buildings, baseSystem.buildingDefs);
        const row = planWallRow({
            ground, dir, room, allGuns, buildings: ground.buildings,
            guns: gunsWithoutRow(allGuns, ctrl.wallRows),
            home: { tx: homePos.x / tileSize, ty: homePos.y / tileSize }
        });
        if (row) ctrl.wallRows.push(row);
        return Boolean(row);
    }

    /** The middle of the crystal field nearest to a place, or null. */
    _crystalFieldNear(place) {
        const fields = [...this.world.entities].filter((entity) => {
            const node = entity?.active && !entity.destroyed && entity.getComponent(ResourceNodeComponent);
            return node && node.resourceType === "crystal" && !node.depleted && entity.getComponent(TransformComponent);
        }).map((entity) => entity.getComponent(TransformComponent));
        if (fields.length === 0) return null;
        const nearest = fields.reduce((best, pos) => (dist(pos.x, pos.y, place.x, place.y) < dist(best.x, best.y, place.x, place.y) ? pos : best));
        const cluster = fields.filter(({ x, y }) => dist(x, y, nearest.x, nearest.y) <= CRYSTAL_FIELD_TILES * this.tileMap.tileSize);
        return { x: cluster.reduce((sum, { x }) => sum + x, 0) / cluster.length, y: cluster.reduce((sum, { y }) => sum + y, 0) / cluster.length };
    }

    /** Where the first power plant goes, so that it reaches the refinery and the factory still to come (AI61), or null later on. */
    _firstPlantPlace(ctrl, plantId, homeBase, homePos, yardId) {
        const { baseSystem } = this;
        const hasMore = [...this.world.entities].some((entity) => {
            const building = isAlive(entity) && entity.getComponent(BuildingComponent);
            return building && (building.playerId ?? building.faction) === ctrl.playerId && !building.isHeadquarters
                && (building.isDropoff || baseSystem.buildingDefs.get(building.buildingType)?.powerRange > 0);
        });
        const field = this._crystalFieldNear(homePos);
        if (hasMore || !field) return null;
        const [refineryId, factoryId] = ["refinery", "factory"].map((role) => resolveForFaction(role, "buildings", ctrl.faction, baseSystem.buildingDefs));
        const [plantDef, refineryDef, factoryDef] = [plantId, refineryId, factoryId].map((id) => baseSystem.buildingDefs.get(id));
        const options = { yardId, seeps: this.dieselSeeps };
        const refinery = refineryDef && findBuildingPlacementNearBase(baseSystem, ctrl.playerId, refineryId, homeBase, { ...options, towardPoint: field, directFacing: true });
        if (!refinery || !factoryDef) return null;
        const placesOf = (id) => rateBuildingPlaces(baseSystem, ctrl.playerId, id, homeBase, options);
        return chooseFirstPlant({ plants: placesOf(plantId), factories: placesOf(factoryId), refinery, field, plantDef, refineryDef, factoryDef, tileSize: this.tileMap.tileSize });
    }

    _stepBaseBuilding(ctrl, simTimeMs, tick) {
        const yards = this.baseSystem.yardsOf(ctrl.playerId).filter(isAlive);
        if (yards.length === 0) return;
        const yard = yards[0];
        const yardPos = yard.getComponent(TransformComponent);
        const yardState = this.baseSystem.yardOf(ctrl.playerId);

        // Place any finished building waiting in the ready slot, in the base of the headquarters that built it.
        if (yardState.ready.length > 0 && simTimeMs - ctrl.lastPlaceOrderMs >= ctrl.cadence.placeMs) {
            const buildingType = yardState.ready[0];
            const payer = yardState.readyEntries?.[0]?.payer ?? null;
            const homePos = (yards.find(({ id }) => id === payer) ?? yard).getComponent(TransformComponent);
            const homeBase = baseAt(this.match, ctrl.playerId, homePos.x, homePos.y) || basesOf(this.match, ctrl.playerId)[0];
            const isFarm = Boolean(this.baseSystem.buildingDefs.get(buildingType)?.buildDistance);
            const isRefinery = hasBuildingCapability(buildingType, "dropoff", this.baseSystem.buildingDefs)
                && !hasBuildingCapability(buildingType, "headquarters", this.baseSystem.buildingDefs);
            const bRole = roleOf(buildingType, this.baseSystem.buildingDefs, null, "buildings") ?? buildingType;
            const isDefence = bRole === "turret" || bRole === "aa-site";
            let refineryOpts = null;
            if (isRefinery) {
                const towardPoint = this._crystalFieldNear(homePos);
                if (towardPoint) refineryOpts = { towardPoint, directFacing: true };
            }
            // A new power plant goes beside the factory or refinery that no other one reaches
            const isPlant = this.baseSystem.buildingDefs.get(buildingType)?.powerRange > 0;
            const darkAt = isPlant
                ? darkBuildingOf(this.world, ctrl.playerId, this.powerSystem?.powerOf(ctrl.playerId), this.baseSystem.buildingDefs)?.getComponent(TransformComponent)
                : null;
            const spot = bRole === "wall" ? this._nextWallPiece(ctrl, buildingType, payer) : (isFarm && findFarmSpot(this.baseSystem, ctrl.playerId, buildingType, homePos, payer, { isEarly: !ctrl.economist.openingDone }))
                || (refineryOpts && findBuildingPlacementNearBase(this.baseSystem, ctrl.playerId, buildingType, homeBase, { ...refineryOpts, yardId: payer, seeps: this.dieselSeeps }))
                || (isDefence && findDefencePlacement(this.baseSystem, ctrl.playerId, buildingType, homeBase, homePos, {
                    threatPoint: ctrl.lastAttackPoint,
                    taste: ctrl.economist.growthPlan,
                    yardId: payer,
                    wallTiles: ctrl.wallRows.flat()
                }))
                || (isPlant && !darkAt && this._firstPlantPlace(ctrl, buildingType, homeBase, homePos, payer))
                || (darkAt && findBuildingPlacementNearBase(this.baseSystem, ctrl.playerId, buildingType, homeBase, { anchorPoint: darkAt, yardId: payer, seeps: this.dieselSeeps }))
                || findBuildingPlacementNearBase(this.baseSystem, ctrl.playerId, buildingType, homeBase, { yardId: payer, seeps: this.dieselSeeps })
                || findExpandedBasePlacement(this.baseSystem, ctrl.playerId, buildingType, homeBase, {
                    yardId: payer,
                    towardPoint: ctrl.lastAttackPoint
                });
            const failKey = `${payer ?? 0}:${buildingType}`;
            if (spot) {
                ctrl.readyPlacementFailures.delete(failKey);
                ctrl.placementCancelCounts.delete(failKey);
                ctrl.lastPlaceOrderMs = simTimeMs;
                this._enqueue(ctrl, COMMAND_TYPES.PLACE_BUILDING, {
                    buildingType,
                    x: spot.x,
                    y: spot.y,
                    tileX: spot.tx,
                    tileY: spot.ty,
                    ...(payer !== null && { buildingId: payer })
                }, tick);
                return;
            }
            const fails = (ctrl.readyPlacementFailures.get(failKey) || 0) + 1;
            ctrl.readyPlacementFailures.set(failKey, fails);
            ctrl.lastPlaceOrderMs = simTimeMs;
            if (fails >= 4) {
                ctrl.readyPlacementFailures.delete(failKey);
                const cancels = (ctrl.placementCancelCounts.get(failKey) || 0) + 1;
                ctrl.placementCancelCounts.set(failKey, cancels);
                const cooldownMs = Math.min(360000, 60000 * (1 << Math.min(3, cancels - 1)));
                ctrl.placementCooldowns.set(failKey, simTimeMs + cooldownMs);
                ctrl.economist.noteUnplaceableBuilding?.(buildingType, simTimeMs);
                this._enqueue(ctrl, COMMAND_TYPES.CANCEL_BUILD, {
                    itemId: buildingType, category: "building",
                    ...(payer !== null && { buildingId: payer })
                }, tick);
            }
            return;
        }

        if (simTimeMs - ctrl.lastBuildOrderMs < ctrl.cadence.buildMs) return;
        const stock = getFactionResources(this.match, ctrl.playerId);
        const shortageCmd = this._nextShortageCommand(ctrl, yard, stock);
        if (shortageCmd) {
            ctrl.lastBuildOrderMs = simTimeMs;
            this._enqueue(ctrl, shortageCmd.type, shortageCmd.payload, tick);
            return;
        }

        const compactMap = Math.min(this.tileMap.width, this.tileMap.height) < 96;
        // Refresh expansion site availability periodically once growth starts (AI41).
        if (
            !compactMap
            && simTimeMs >= ctrl.economist.growthPlan.growthStartMs
            && yards.length < ctrl.economist.growthPlan.maxBases
            && simTimeMs - ctrl.expansionCheck.checkedAtMs >= 20000
        ) {
            const hqs = yards.map((y) => y.getComponent(TransformComponent)).filter(Boolean);
            const enemyPoints = [
                ...[...ctrl.finder.buildings.values()].map(({ x, y }) => ({ x, y })),
                ...ctrl.finder.leads.map(({ x, y }) => ({ x, y }))
            ];
            const activeMineTypes = new Set(
                [...ctrl.seamOf]
                    .filter(([id]) => isAlive(this.world.getEntityById(id)))
                    .map(([, { type }]) => type)
                    .filter(Boolean)
            );
            const probeUnit = {
                id: -1,
                destroyed: false,
                getComponent: (Comp) => {
                    if (Comp === TransformComponent) return yardPos;
                    if (Comp === UnitComponent) return { unitType: "builder", isBuilder: true, playerId: ctrl.playerId, faction: ctrl.playerId };
                    if (Comp === MovementComponent) return { movementClass: "tracked", navWidth: 3 };
                    if (Comp === HealthComponent) return { isDead: false, currentHealth: 600 };
                    return null;
                }
            };
            const found = findExpansionBaseSpot(probeUnit, this.tileMap, {
                world: this.world,
                match: this.match,
                playerId: ctrl.playerId,
                nav: this._getNav(),
                hqs,
                enemyPoints,
                stripMines: this.stripMines,
                activeMineTypes
            });
            const occupiedPockets = new Set();
            for (const ent of this.world.entities) {
                if (!isAlive(ent)) continue;
                const mc = ent.getComponent(MobileMineComponent);
                if (!mc || !mc.unpacked) continue;
                if (mc.stripMineId && mc.pocketId) occupiedPockets.add(`${mc.stripMineId}:${mc.pocketId}`);
                else if (mc.stripMineId) occupiedPockets.add(`${mc.stripMineId}:*`);
            }
            let homeSeamTotal = 0;
            let homeSeamFree = 0;
            const homeReach = 22 * this.tileMap.tileSize;
            for (const site of this.stripMines || []) {
                for (const seam of site?.seamTiles || []) {
                    const sx = (seam.x + 0.5) * this.tileMap.tileSize;
                    const sy = (seam.y + 0.5) * this.tileMap.tileSize;
                    if (dist(sx, sy, yardPos.x, yardPos.y) > homeReach) continue;
                    const finite = isFiniteStripMineSite(site, seam);
                    if (finite && (seam.depleted || seam.amount <= 0)) continue;
                    homeSeamTotal++;
                    const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
                    if (!occupiedPockets.has(`${site.id}:${pocketId}`) && !occupiedPockets.has(`${site.id}:*`)) homeSeamFree++;
                }
            }
            ctrl.expansionCheck = {
                hasSite: Boolean(found),
                homeResourcesTaken: homeSeamTotal > 0 && homeSeamFree === 0,
                checkedAtMs: simTimeMs
            };
        }

        const seen = ctrl.scoutIntel.getSeenCounts(simTimeMs);
        const underAttack = Boolean(ctrl.defence.alertActive || (ctrl.lastAttackPoint && simTimeMs - ctrl.lastAttackMs <= 120000));
        const maxTier = this.baseSystem?.currentTierOf?.(ctrl.playerId) ?? 4;
        for (const activeYard of yards) {
            const activePos = activeYard.getComponent(TransformComponent);
            let localCounts = null;
            if (yards.length > 1 && activePos) {
                localCounts = {};
                const localReach = 18 * this.tileMap.tileSize;
                for (const ent of this.world.entities) {
                    if (!isAlive(ent)) continue;
                    const b = ent.getComponent(BuildingComponent);
                    const tr = ent.getComponent(TransformComponent);
                    if (!b || !tr || sideOf(ent) !== ctrl.playerId) continue;
                    if (dist(tr.x, tr.y, activePos.x, activePos.y) > localReach) continue;
                    localCounts[b.buildingType] = (localCounts[b.buildingType] || 0) + 1;
                    const bRole = roleOf(b.buildingType, this.baseSystem.buildingDefs, null, "buildings");
                    if (bRole && bRole !== b.buildingType) {
                        localCounts[bRole] = (localCounts[bRole] || 0) + 1;
                    }
                }
            }
            let siteAvail = !compactMap ? ctrl.siteAvailCache.get(activeYard.id) : null;
            if (!siteAvail || simTimeMs - siteAvail.atMs >= 4000) {
                siteAvail = {
                    hasSeam: chooseSeam(this.world, this.stripMines, stock, activePos.x, activePos.y, this.tileMap.tileSize, new Set(), {
                        side: ctrl.playerId,
                        tileMap: this.tileMap,
                        miningRules: this.baseSystem?.rules?.mining,
                        maxTier
                    }) !== null,
                    hasSeep: chooseSeep(this.world, this.dieselSeeps, activePos.x, activePos.y, this.tileMap.tileSize, { side: ctrl.playerId }) !== null,
                    atMs: simTimeMs
                };
                if (!compactMap) ctrl.siteAvailCache.set(activeYard.id, siteAvail);
            }
            const command = ctrl.economist.nextCommand(activeYard, simTimeMs, {
                seen,
                hasSeam: siteAvail.hasSeam,
                hasSeep: siteAvail.hasSeep,
                hasExpansionSite: ctrl.expansionCheck.hasSite,
                homeResourcesTaken: ctrl.expansionCheck.homeResourcesTaken,
                underAttack,
                placementCooldowns: ctrl.placementCooldowns,
                wantsWall: (wallId, room) => this._wantsWall(ctrl, activeYard.id, activePos, wallId, room, simTimeMs),
                localCounts,
                compactMap
            });
            if (!command) continue;
            if (command.type === COMMAND_TYPES.BUILD) {
                const builtRole = roleOf(command.payload?.itemId, this.baseSystem.unitDefs, null, "units") ?? command.payload?.itemId;
                if (builtRole === "mobile-mine" || builtRole === "oil-rig") {
                    ctrl.siteAvailCache.clear();
                }
            }
            ctrl.lastBuildOrderMs = simTimeMs;
            this._enqueue(ctrl, command.type, command.payload, tick);
            return;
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
        const { committedScoutId } = ctrl.finder;
        if (committedScoutId !== null) committedIds.add(committedScoutId);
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
        if (defRes.threat) {
            ctrl.lastAttackPoint = { x: defRes.threat.x, y: defRes.threat.y };
            ctrl.lastAttackMs = simTimeMs;
        }
        const busyDefenderIds = new Set(defRes.defenderIds || []);
        if (defRes.command) {
            this._enqueue(ctrl, defRes.command.type, defRes.command.payload, tick);
        }

        // Keep an escort beside an outgoing expansion builder (AI41).
        const yardsNow = this.baseSystem.yardsOf(ctrl.playerId).filter(isAlive);
        const builderEntity = ctrl.expansionBuilderId ? this.world.getEntityById(ctrl.expansionBuilderId) : null;
        if (!builderEntity || !isAlive(builderEntity) || yardsNow.length >= ctrl.economist.growthPlan.maxBases) {
            ctrl.expansionBuilderId = null;
            ctrl.expansionTarget = null;
            ctrl.expansionEscortIds.clear();
        } else {
            const builderPos = builderEntity.getComponent(TransformComponent);
            for (const eid of [...ctrl.expansionEscortIds]) {
                if (!activeUnits.some((u) => u.id === eid)) ctrl.expansionEscortIds.delete(eid);
            }
            const wantedEscorts = ctrl.economist.growthPlan.escortCount ?? 2;
            if (ctrl.expansionEscortIds.size < wantedEscorts) {
                const candidates = activeUnits
                    .filter((u) => (
                        u.id !== ctrl.expansionBuilderId
                        && u.id !== ctrl.finder.scoutId
                        && !busyDefenderIds.has(u.id)
                        && !ctrl.expansionEscortIds.has(u.id)
                        && !ctrl.waves.waveIds.has(u.id)
                        && !ctrl.wreckers.has(u.id)
                        && Boolean(this.baseSystem.unitDefs.get(u.unitType)?.weapon)
                    ))
                    .sort((a, b) => dist(a.x, a.y, builderPos.x, builderPos.y) - dist(b.x, b.y, builderPos.x, builderPos.y));
                for (const unit of candidates) {
                    if (ctrl.expansionEscortIds.size >= wantedEscorts) break;
                    ctrl.expansionEscortIds.add(unit.id);
                }
            }
            if (ctrl.expansionEscortIds.size > 0 && builderPos && simTimeMs - ctrl.lastEscortOrderMs >= 2000) {
                const farEscorts = [...ctrl.expansionEscortIds].filter((eid) => {
                    const u = activeUnits.find((unit) => unit.id === eid);
                    return u && wardIdOf(u.entity) !== builderEntity.id;
                });
                if (farEscorts.length > 0) {
                    ctrl.lastEscortOrderMs = simTimeMs;
                    this._enqueue(ctrl, COMMAND_TYPES.GUARD, { entityIds: farEscorts, targetId: builderEntity.id }, tick);
                }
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
        const escorts = chooseEscorts({
            entities: this.world.entities,
            playerId: ctrl.playerId,
            buildings: friendlyBuildings,
            armed: activeUnits.filter(({ id }) => !busyDefenderIds.has(id) && !ctrl.expansionEscortIds.has(id)),
            isFree: (unit) => isIdle(unit) && unit.id !== ctrl.finder.scoutId && unit.id !== ctrl.expansionBuilderId && !ctrl.wreckers.has(unit.id),
            attackers: ctrl.waves.state === WAVE_STATES.ATTACKING ? ctrl.waves.waveIds : new Set(),
            dangers: ctrl.finder.fighters(),
            tileSize: this.tileMap.tileSize,
            skip: ctrl.expansionBuilderId
        });
        const escortIds = new Set(escorts.guards.map(({ id }) => id));
        for (const { id, wardId } of escorts.sent) {
            ctrl.waves.waveIds.delete(id);
            this._enqueue(ctrl, COMMAND_TYPES.GUARD, { entityIds: [id], targetId: wardId }, tick);
        }
        if (escorts.released.length > 0) this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: escorts.released, x: rallyPoint.x, y: rallyPoint.y }, tick);
        const inRepair = this._sendToRepair(ctrl, activeUnits.filter(({ id }) => !busyDefenderIds.has(id) && !escortIds.has(id)), friendlyBuildings, simTimeMs, tick);
        const free = activeUnits.filter(({ id }) => (
            !busyDefenderIds.has(id)
            && !inRepair.has(id)
            && !escortIds.has(id)
            && id !== ctrl.expansionBuilderId
            && !ctrl.expansionEscortIds.has(id)
        ));
        const hasSeenTile = (tx, ty) => ctrl.visibilityGrid.isTileExplored(ctrl.playerId, tx, ty);
        const scout = ctrl.finder.scout({
            units: free,
            simTimeMs,
            isExplored: hasSeenTile,
            isLost: (id) => !isAlive(this.world.getEntityById(id)),
            size: this.tileMap
        });
        if (scout) this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [scout.id], x: scout.x, y: scout.y }, tick);

        this._lookAtBirds(ctrl, free.filter((unit) => isIdle(unit) && unit.id !== ctrl.finder.scoutId && !ctrl.waves.waveIds.has(unit.id)), friendlyBuildings, simTimeMs, tick);

        const refuge = yard ? refugePlace(yard.getComponent(TransformComponent), rallyPoint, this.tileMap) : rallyPoint;
        const runMicro = () => {
            const microUnits = activeUnits.filter(({ id }) => !escortIds.has(id)
                && !(ctrl.waves.state === WAVE_STATES.RETREATING && ctrl.waves.waveIds.has(id)));
            if (microUnits.length === 0 || snap.enemyTargets.length === 0) return;
            const microRes = ctrl.micro.update({
                simTimeMs,
                friendlyUnits: microUnits,
                enemyUnits: snap.enemyUnits,
                enemyTargets: snap.enemyTargets,
                retreatPoint: this._pullBackPoint(ctrl, activeUnits, rallyPoint, refuge),
                coverOf: (unit) => coverPlace(unit, { units: activeUnits, enemyUnits: snap.enemyUnits, wounded: ctrl.micro.retreatingIds, tileMap: this.tileMap }),
                tileMap: this.tileMap,
                ownTargetIds: ctrl.wreckers
            });
            for (const cmd of microRes.commands) {
                this._enqueue(ctrl, cmd.type, cmd.payload, tick);
            }
        };

        // Attack waves (AI05): who is under way stays in the wave, and only idle units join a new one
        const { waves } = ctrl;
        const available = free.filter((unit) => unit.id !== ctrl.finder.scoutId && (waves.waveIds.has(unit.id) || isIdle(unit)));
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
            waves.minWaveSize = Math.min(ctrl.cadence.maxWave, waves.minWaveSize + ctrl.cadence.waveGrowth);
            ctrl.flankCleared = false;
        }
        if (state !== WAVE_STATES.ATTACKING || !target) {
            ctrl.waveAim = null;
            ctrl.flankCleared = false;
            runMicro();
            if (action === "retreat") this._goHomeTogether(ctrl, unitIds, command.payload, tick);
            else if (action === "retreating") this._keepGoingHome(ctrl, command, new Set(available.filter(isIdle).map(({ id }) => id)), tick);
            else if (command) this._enqueue(ctrl, command.type, command.payload, tick);
            if (action === "regrouped") this._enqueueTeam(ctrl, "leave", unitIds, tick);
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
        // One with far sight drives ahead: most guns reach farther than their own crew sees (C25).
        // Not on the march, where the wave would stop again and again to close up with it.
        const ahead = waves.phase === "assault" ? scoutAhead(waveUnits.filter(({ id }) => !ctrl.wreckers.has(id)), dest, this.tileMap.tileSize) : null;
        const scoutUnit = ahead && waveUnits.find(({ id }) => id === ahead.id);
        const isWithTheRest = ({ id }) => id !== ahead?.id;
        if (ahead && (command || aimChanged || isIdle(scoutUnit)) && dist(scoutUnit.x, scoutUnit.y, ahead.x, ahead.y) > this.tileMap.tileSize) {
            this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [ahead.id], x: ahead.x, y: ahead.y }, tick);
        }
        const waiting = waveUnits
            .filter(isWithTheRest)
            .filter((unit) => (ctrl.wreckers.has(unit.id) ? unit.currentTargetId !== target.id : isIdle(unit) && !hasArrived(unit)))
            .map(({ id }) => id);
        const entityIds = command || aimChanged ? waveUnits.filter(isWithTheRest).map(({ id }) => id) : waiting;
        if (entityIds.length === 0) return;
        ctrl.waveAim = { id: target.id, direct, wx, wy };
        const order = command?.type === COMMAND_TYPES.MOVE ? COMMAND_TYPES.MOVE : COMMAND_TYPES.ATTACK;
        this._enqueue(ctrl, order, { entityIds, ...(direct ? { targetId: target.id } : { x: dest.x, y: dest.y }) }, tick);
    }

    /**
     * Birds that fly up near the base show that somebody is there (M34). One free
     * unit goes to look, unless a friend of its own walks there. It sees a flock
     * by the same rule as a person, and learns neither what nor whose it was.
     */
    _lookAtBirds(ctrl, free, friendlyBuildings, simTimeMs, tick) {
        const news = (this.match.treeBirds?.flocks ?? []).filter(({ id }) => id > ctrl.lastBirdsId);
        if (news.length === 0) return;
        ctrl.lastBirdsId = Math.max(...news.map(({ id }) => id));
        if (simTimeMs - ctrl.lastBirdsMs < BIRDS_WAIT_MS) return;
        const { tileSize } = this.tileMap;
        const isNear = (place, tiles) => ({ x, y }) => dist(x, y, place.x, place.y) <= tiles * tileSize;
        for (const flock of news) {
            const place = { x: (flock.x + 0.5) * tileSize, y: (flock.y + 0.5) * tileSize };
            if (!friendlyBuildings.some(isNear(place, BIRDS_NEAR_BASE_TILES))) continue;
            if (!seesBirdsAt(ctrl.visibilityGrid, [ctrl.playerId], flock.x, flock.y)) continue;
            const isOwn = [...this.world.entities].some((entity) => isAlive(entity) && sideOf(entity) === ctrl.playerId
                && entity.getComponent(UnitComponent) && isNear(place, SHOT_REACH)(entity.getComponent(TransformComponent)));
            if (isOwn) continue;
            const armed = free.filter(({ unitType }) => this.baseSystem.unitDefs.get(unitType)?.weapon);
            const [nearest] = armed.sort((a, b) => dist(a.x, a.y, place.x, place.y) - dist(b.x, b.y, place.x, place.y) || a.id - b.id);
            if (!nearest) return;
            ctrl.lastBirdsMs = simTimeMs;
            this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: [nearest.id], ...place }, tick);
            return;
        }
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

    /** Hurt vehicles that aren't in an attack are mended first. Returns those on their way to the repair bay or in it. */
    _sendToRepair(ctrl, units, friendlyBuildings, simTimeMs, tick) {
        const { defence, finder, repairs, waves } = ctrl;
        const bay = friendlyBuildings.find(({ id }) => {
            const building = this.world.getEntityById(id).getComponent(BuildingComponent);
            return building.isRepairBay && !building.constructing && building.powered !== false;
        });
        const mayGo = (id) => !defence.alertActive && !waves.waveIds.has(id) && id !== finder.scoutId;
        const { sent, away } = repairs.update({ units, bay, mayGo, simTimeMs });
        if (sent.length > 0) this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: sent, x: bay.x, y: bay.y }, tick);
        return away;
    }

    /** As one team, whose halves cover each other on the way back (U62). */
    _goHomeTogether(ctrl, unitIds, { x, y }, tick) {
        if (unitIds.length > 1) this._enqueueTeam(ctrl, "make", unitIds, tick);
        ctrl.retreatTo = { x, y };
        this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: unitIds, x, y }, tick);
    }

    /** The same order given again would mean run, each for himself: only for who stopped, or when home is elsewhere now. */
    _keepGoingHome(ctrl, command, idleIds, tick) {
        if (!command) return;
        const { entityIds, x, y } = command.payload;
        const hasMoved = !ctrl.retreatTo || dist(x, y, ctrl.retreatTo.x, ctrl.retreatTo.y) > HOME_MOVED_TILES * this.tileMap.tileSize;
        const ids = hasMoved ? entityIds : entityIds.filter((id) => idleIds.has(id));
        if (ids.length === 0) return;
        ctrl.retreatTo = { x, y };
        this._enqueue(ctrl, COMMAND_TYPES.MOVE, { entityIds: ids, x, y }, tick);
    }

    /** Teams are there in a real match, not in one without a screen. */
    _enqueueTeam(ctrl, action, entityIds, tick) {
        if (!this.world.teamSystem || entityIds.length === 0) return;
        this._enqueue(ctrl, COMMAND_TYPES.TEAM, { action, entityIds, ...(action === "make" && { number: null }) }, tick);
    }

    /** Behind the wave on its way home, or home itself once that is near. */
    _pullBackPoint({ waves }, activeUnits, home, refuge) {
        const wave = activeUnits.filter(({ id }) => waves.waveIds.has(id) && !waves.followers.has(id));
        if (wave.length === 0) return refuge;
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
