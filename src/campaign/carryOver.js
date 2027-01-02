/**
 * Inter-mission campaign carry-over capture, versioned serialization, and
 * next-mission hydration (CM01 / Q58).
 *
 * When a mission is won, captures:
 * - Ground state: TileMap, GroundState, strip mines, seeps, craters, blossom
 *   trees, starting positions, resource nodes (including depleted tiles),
 *   rubble, and explored fog-of-war tiles.
 * - Every standing building (type, owner/formerFaction, tile, health, damage
 *   state, rally point, farm/mine/linePost/combat/supply state, walls,
 *   captured buildings, and standing enemy buildings unless disabled).
 * - Unpacked mobile mines and oil rigs anchored to seams or seeps.
 * - Farm and wild animals.
 * - Player units with rank >= 1 (veterancy rank, XP, health, loyalty), placed
 *   around the HQ with fresh orders/timers; rank 0 units stay behind (Q58).
 * - Capped share of each resource (25%, up to cap, both from rules.json), plus
 *   completed tech tiers and upgrades. Timers, orders, and unfinished
 *   production always start fresh.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random().
 */

import { Entity } from "../ecs/Entity.js";
import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../ecs/Component.js";
import {
    AnimalComponent,
    FarmComponent,
    MineComponent,
    ResourceNodeComponent
} from "../ecs/ResourceComponents.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { LinePostComponent } from "../ecs/economy/NetworkLines.js";
import { TrainCarComponent, TrainComponent } from "../ecs/economy/TransportSystem.js";
import { BlossomTreeComponent } from "../ecs/economy/ResourceFieldSystem.js";
import {
    BUILDING_DAMAGE_STATES,
    RubbleComponent,
    getBuildingDamageState
} from "../ecs/combat/BuildingDamageSystem.js";
import { FuelComponent, SupplySourceComponent } from "../ecs/supply/fuel.js";
import { EmotionComponent } from "../ecs/emotion/EmotionComponent.js";
import {
    exportUnitLoyaltyState,
    restingPrideForRank,
    restoreUnitLoyaltyState
} from "../ecs/emotion/emotionDefaults.js";
import { getEntityVeterancyRank, veterancyTierLabel } from "../ecs/combat/veterancy.js";
import { enterTeam, teamById, teamOfUnit, teamsOf } from "../ecs/teams/teams.js";
import { TEAMWORK_MOST } from "../ecs/teams/teamwork.js";
import { guardPost } from "../ecs/combat/stances.js";
import { findAirfieldSpot, findFreeGround, findUnitExit } from "../ecs/building/unitExit.js";
import { bodyRadius } from "../pathfinding/Crowd.js";
import { NavMap } from "../pathfinding/NavMap.js";
import { VisibilityGrid } from "../fog/VisibilityGrid.js";
import { DEFAULT_TILE_SIZE, TileMap } from "../map/TileMap.js";
import { RESOURCE_IDS, hasBuildingCapability } from "../data/gameData.js";
import { createResourcePool } from "../game/resources.js";
import { getFactionResources } from "../game/matchState.js";
import { BASE_REACH_TILES, DEPOT_TYPES, updateBases } from "../game/baseStocks.js";
import { attachUniqueFactionAliases, resolveSideId, sidesOfMatch } from "../game/players.js";
import { CommandQueue } from "../core/CommandSystem.js";
import {
    DEFAULT_ERA,
    DEFAULT_GAME_VERSION,
    FORMAT_ERROR_CODES,
    FormatDurabilityError,
    buildEnvelope,
    cloneSafeJson,
    detectEraCrossContamination,
    normalizeEra,
    runMigrations,
    safeJsonParse,
    verifyEnvelopeChecksum
} from "../core/formatEnvelope.js";

export const CAMPAIGN_CARRYOVER_VERSION = 1;

export const DEFAULT_CARRYOVER_RULES = Object.freeze({
    stockpileShare: 0.25,
    stockpileCap: 200
});

const CARRYOVER_MIGRATIONS = Object.freeze({});

/**
 * Resolve campaign carry-over share and cap from rules.json data.
 */
export function resolveCarryOverRules(rules = null) {
    const raw = rules?.campaign?.carryOver ?? rules?.carryOver ?? DEFAULT_CARRYOVER_RULES;
    const shareNum = Number(raw?.stockpileShare);
    const stockpileShare = Number.isFinite(shareNum)
        ? Math.min(1, Math.max(0, shareNum))
        : DEFAULT_CARRYOVER_RULES.stockpileShare;
    const capNum = Number(raw?.stockpileCap);
    const stockpileCap = Number.isFinite(capNum) && capNum >= 0
        ? Math.floor(capNum)
        : DEFAULT_CARRYOVER_RULES.stockpileCap;
    return { stockpileShare, stockpileCap };
}

/**
 * Compute carried-over 10-resource pool using integer permille math and cap.
 */
export function computeCarriedStockpile(pool = {}, rules = null) {
    const cfg = resolveCarryOverRules(rules);
    const sharePermille = Math.round(cfg.stockpileShare * 1000);
    const out = {};
    for (const id of RESOURCE_IDS) {
        const raw = Math.max(0, Math.floor(Number(pool?.[id]) || 0));
        out[id] = Math.min(cfg.stockpileCap, Math.floor((raw * sharePermille) / 1000));
    }
    return createResourcePool(out);
}

/**
 * Compact run-length encoding for binary explored masks so large maps stay small in JSON.
 */
export function encodeExploredMask(uint8) {
    const len = uint8?.length ?? 0;
    if (len === 0) return { encoding: "rle", length: 0, start: 0, runs: [] };
    const start = uint8[0] ? 1 : 0;
    const runs = [];
    let current = start;
    let count = 0;
    for (let i = 0; i < len; i++) {
        const bit = uint8[i] ? 1 : 0;
        if (bit === current) {
            count++;
        } else {
            runs.push(count);
            current = bit;
            count = 1;
        }
    }
    runs.push(count);
    return { encoding: "rle", length: len, start, runs };
}

/**
 * Losslessly decode a binary explored mask from RLE format or plain number array.
 */
export function decodeExploredMask(encoded, expectedLength = null) {
    if (!encoded) return new Uint8Array(Math.max(0, expectedLength ?? 0));
    if (Array.isArray(encoded)) {
        const len = expectedLength !== null ? expectedLength : encoded.length;
        const out = new Uint8Array(len);
        const limit = Math.min(len, encoded.length);
        for (let i = 0; i < limit; i++) out[i] = encoded[i] ? 1 : 0;
        return out;
    }
    if (encoded.encoding === "rle" && Array.isArray(encoded.runs)) {
        const len = expectedLength !== null ? expectedLength : (Number(encoded.length) || 0);
        const out = new Uint8Array(len);
        let bit = encoded.start ? 1 : 0;
        let pos = 0;
        for (let i = 0; i < encoded.runs.length && pos < len; i++) {
            const runLen = Math.max(0, Math.trunc(Number(encoded.runs[i]) || 0));
            const end = Math.min(len, pos + runLen);
            if (bit) out.fill(1, pos, end);
            pos = end;
            bit = bit ? 0 : 1;
        }
        return out;
    }
    return new Uint8Array(Math.max(0, expectedLength ?? 0));
}

/**
 * Serialize only explored masks per side from a VisibilityGrid (live sight recomputes on mission start).
 */
export function serializeExploredVisibility(visibilityGrid) {
    if (!visibilityGrid || !visibilityGrid.layers) return null;
    const bySide = {};
    const sideIds = Array.from(visibilityGrid.layers.keys()).sort();
    for (const sideId of sideIds) {
        const layer = visibilityGrid.layers.get(sideId);
        if (!layer?.explored) continue;
        bySide[sideId] = encodeExploredMask(layer.explored);
    }
    return {
        width: visibilityGrid.width,
        height: visibilityGrid.height,
        highGroundBonusTiles: visibilityGrid.highGroundBonusTiles ?? 1,
        bySide
    };
}

/**
 * Restore saved explored masks into a new or existing VisibilityGrid with live refCounts cleared.
 */
export function restoreExploredVisibility(exploredData, { tileMap = null, targetGrid = null } = {}) {
    if (!exploredData || !Number.isInteger(exploredData.width) || !Number.isInteger(exploredData.height)) {
        return targetGrid ?? null;
    }
    const width = exploredData.width;
    const height = exploredData.height;
    let grid = targetGrid;
    if (!grid) {
        grid = new VisibilityGrid(width, height, {
            tileMap,
            highGroundBonusTiles: exploredData.highGroundBonusTiles ?? 1
        });
    } else {
        if (grid.width !== width || grid.height !== height) {
            grid.resize(width, height, 0, 0);
        }
        if (tileMap) grid.setTileMap(tileMap);
        if (Number.isFinite(exploredData.highGroundBonusTiles)) {
            grid.highGroundBonusTiles = Math.max(0, Math.floor(exploredData.highGroundBonusTiles));
        }
    }
    grid.sources.clear();
    for (const layer of grid.layers.values()) {
        layer.refCounts.fill(0);
        layer.explored.fill(0);
        layer.version = (layer.version || 0) + 1;
    }
    const expected = width * height;
    for (const [sideId, encoded] of Object.entries(exploredData.bySide || {})) {
        const layer = grid.getPlayerLayer(sideId);
        layer.refCounts.fill(0);
        layer.explored.set(decodeExploredMask(encoded, expected));
        layer.version = (layer.version || 0) + 1;
    }
    return grid;
}

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const health = entity.getComponent(HealthComponent);
    if (health && (health.isDead || health.currentHealth <= 0)) return false;
    return true;
}

function safeResolveSide(match, sideOrFaction) {
    if (!match) return sideOrFaction;
    try {
        return resolveSideId(match, sideOrFaction);
    } catch {
        return sideOrFaction;
    }
}

function safeGetPool(match, sideId) {
    if (!match?.resources) return {};
    try {
        return getFactionResources(match, sideId) || {};
    } catch {
        return match.resources[sideId] || {};
    }
}

function collectCarryOverEntityIds(carryOver) {
    const ids = [];
    for (const b of carryOver?.buildings || []) {
        if (typeof b?.buildingType === "string") ids.push(b.buildingType);
    }
    for (const m of carryOver?.mines || []) {
        if (typeof m?.unitType === "string") ids.push(m.unitType);
    }
    for (const v of carryOver?.veterans || []) {
        if (typeof v?.unitType === "string") ids.push(v.unitType);
    }
    return ids;
}

function extractBuildingTile(building, transform, tileSize) {
    const footprintW = building.footprintWidth || tileSize;
    const footprintH = building.footprintHeight || tileSize;
    const width = Math.max(1, Math.round(footprintW / tileSize));
    const height = Math.max(1, Math.round(footprintH / tileSize));
    const tx = Math.round((transform.x - footprintW / 2) / tileSize);
    const ty = Math.round((transform.y - footprintH / 2) / tileSize);
    return { tx, ty, width, height, footprintW, footprintH };
}

function serializeCombatSnapshot(combat) {
    if (!combat) return null;
    return {
        attackDamage: combat.attackDamage,
        range: combat.range,
        minRange: combat.minRange ?? 0,
        attackSpeed: combat.attackSpeed ?? 1,
        hasTurret: Boolean(combat.hasTurret),
        turretTraverseRate: combat.turretTraverseRate ?? 200,
        fireArcDeg: combat.fireArcDeg ?? 360,
        stationaryFire: Boolean(combat.stationaryFire),
        weapon: combat.weapon ? cloneSafeJson(combat.weapon) : null
    };
}

/**
 * Capture a JSON-safe campaign carry-over snapshot at mission victory (CM01 / Q58).
 */
export function captureCampaignCarryOver({
    world,
    match = null,
    tileMap = null,
    groundState = null,
    stripMines = [],
    dieselSeeps = [],
    marineOilSeeps = [],
    bolideCraters = [],
    blossomTrees = [],
    startingPositions = [],
    visibilityGrid = null,
    playerSide = "factionA",
    playerFaction = null,
    rules = null,
    seed = null,
    biome = null,
    missionId = null
} = {}) {
    if (!world) {
        throw new Error("captureCampaignCarryOver requires an ECS world");
    }

    const tileSize = tileMap?.tileSize ?? rules?.tileSize ?? DEFAULT_TILE_SIZE;
    const resolvedPlayerSide = safeResolveSide(match, playerSide);
    const playerRecord = Array.isArray(match?.players)
        ? match.players.find((p) => p?.id === resolvedPlayerSide)
        : null;
    const resolvedPlayerFaction = playerFaction ?? playerRecord?.faction ?? resolvedPlayerSide;
    const cfg = resolveCarryOverRules(rules);
    const sharePermille = Math.round(cfg.stockpileShare * 1000);

    const entities = Array.from(world.entities || [])
        .filter((e) => e && !e.destroyed)
        .sort((a, b) => a.id - b.id);

    let maxEntityId = 0;
    const buildings = [];
    const mines = [];
    const veterans = [];
    const animals = [];
    const resourceNodes = [];
    const rubble = [];
    const capturedBlossomTrees = [];

    for (const entity of entities) {
        if (entity.id > maxEntityId) maxEntityId = entity.id;

        const transform = entity.getComponent(TransformComponent);

        const rubbleComp = entity.getComponent(RubbleComponent);
        if (rubbleComp && entity.active && transform) {
            rubble.push({
                id: entity.id,
                x: transform.x,
                y: transform.y,
                buildingType: rubbleComp.buildingType,
                faction: rubbleComp.faction ?? null,
                playerId: rubbleComp.playerId ?? rubbleComp.faction ?? null,
                footprintWidth: rubbleComp.footprintWidth ?? tileSize,
                footprintHeight: rubbleComp.footprintHeight ?? tileSize
            });
        }

        const node = entity.getComponent(ResourceNodeComponent);
        if (node && entity.active && transform) {
            resourceNodes.push({
                id: entity.id,
                x: transform.x,
                y: transform.y,
                resourceType: node.resourceType,
                variant: node.variant ?? null,
                rich: Boolean(node.rich),
                regrows: Boolean(node.regrows),
                maxAmount: node.maxAmount,
                currentAmount: node.currentAmount,
                harvestRate: node.harvestRate,
                harvestTime: node.harvestTime,
                depleted: Boolean(node.depleted || node.currentAmount <= 0),
                regenerationRate: node.regenerationRate ?? 0,
                stageCount: node.stageCount ?? 12,
                stage: node.stage ?? node.computeStage?.() ?? 0,
                requiresMine: Boolean(node.requiresMine),
                mineEstablished: Boolean(node.mineEstablished),
                ...(node.seamSteps > 0 ? { seamSteps: node.seamSteps } : {})
            });
        }

        const blossom = entity.getComponent(BlossomTreeComponent);
        if (blossom && entity.active && transform) {
            capturedBlossomTrees.push({
                x: Number.isInteger(blossom.tileX) ? blossom.tileX : Math.floor(transform.x / tileSize),
                y: Number.isInteger(blossom.tileY) ? blossom.tileY : Math.floor(transform.y / tileSize),
                intervalMs: blossom.intervalMs,
                radiusTiles: blossom.radiusTiles,
                seedAmount: blossom.seedAmount,
                ...(blossom.spreadTiles > 0 ? { spreadTiles: blossom.spreadTiles, planted: blossom.planted, spreadMs: blossom.spreadMs, seed: blossom.seed } : {}),
                lastSeedTime: 0
            });
        }

        if (!isEntityAlive(entity) || !transform) continue;

        const health = entity.getComponent(HealthComponent);
        const building = entity.getComponent(BuildingComponent);
        if (building && !building.selling) {
            const tile = extractBuildingTile(building, transform, tileSize);
            const ratio = health && health.maxHealth > 0
                ? Math.max(0, health.currentHealth / health.maxHealth)
                : 1;
            const damageState = getBuildingDamageState(ratio);
            const cmd = entity.getComponent(CommandComponent);
            const rallyPoint = cmd?.rallyPoint
                && Number.isFinite(cmd.rallyPoint.x)
                && Number.isFinite(cmd.rallyPoint.y)
                ? { x: cmd.rallyPoint.x, y: cmd.rallyPoint.y }
                : null;
            const farmComp = entity.getComponent(FarmComponent);
            const mineComp = entity.getComponent(MineComponent);
            const postComp = entity.getComponent(LinePostComponent);
            const combatComp = entity.getComponent(CombatComponent);
            const supplyComp = entity.getComponent(SupplySourceComponent);

            buildings.push({
                id: entity.id,
                buildingType: building.buildingType,
                owner: {
                    playerId: building.playerId ?? building.faction,
                    faction: building.faction,
                    formerFaction: building.formerFaction ?? null,
                    formerSide: building.formerSide ?? null,
                    team: building.team ?? null,
                    colorIndex: Number.isInteger(building.colorIndex) ? building.colorIndex : null,
                    empty: Boolean(building.empty)
                },
                tile: { tx: tile.tx, ty: tile.ty, width: tile.width, height: tile.height },
                position: {
                    x: transform.x,
                    y: transform.y,
                    rotation: transform.rotation || 0
                },
                flags: {
                    isHeadquarters: Boolean(building.isHeadquarters),
                    isDropoff: Boolean(building.isDropoff),
                    isRepairBay: Boolean(building.isRepairBay),
                    isRadar: Boolean(building.isRadar),
                    isWall: Boolean(building.isWall),
                    isAirDrop: Boolean(building.isAirDrop),
                    flat: Boolean(building.flat),
                    blocksGround: building.blocksGround !== false,
                    buried: Boolean(building.buried),
                    burnsDirtyCoal: Boolean(building.burnsDirtyCoal),
                    sellable: building.sellable !== false,
                    cost: building.cost || 0,
                    costs: building.costs ? cloneSafeJson(building.costs) : null,
                    powerOutput: building.powerOutput || 0,
                    powerRequired: building.powerRequired || 0
                },
                health: {
                    currentHealth: health ? health.currentHealth : 1,
                    maxHealth: health ? health.maxHealth : 1,
                    armour: health?.armour ?? "heavy"
                },
                damageState,
                rallyPoint,
                farm: farmComp
                    ? {
                        state: cloneSafeJson(farmComp.state),
                        ripe: farmComp.ripe || 0,
                        sinceBirth: farmComp.sinceBirth || 0
                    }
                    : null,
                mine: mineComp
                    ? {
                        operational: mineComp.operational !== false,
                        powerRequired: mineComp.powerRequired || 0,
                        stripMineId: mineComp.stripMineId ?? null,
                        pocketId: mineComp.pocketId ?? null,
                        seamTileX: mineComp.seamTileX ?? null,
                        seamTileY: mineComp.seamTileY ?? null
                    }
                    : null,
                linePost: postComp
                    ? {
                        kind: postComp.kind,
                        from: postComp.from,
                        to: postComp.to,
                        index: postComp.index,
                        tiles: cloneSafeJson(postComp.tiles || [])
                    }
                    : null,
                combat: serializeCombatSnapshot(combatComp),
                supply: supplyComp
                    ? {
                        fromStockpile: Boolean(supplyComp.fromStockpile),
                        radius: supplyComp.radius,
                        fillSeconds: supplyComp.fillSeconds,
                        capacity: supplyComp.capacity,
                        stock: supplyComp.stock
                    }
                    : null
            });
            continue;
        }

        const mobileMine = entity.getComponent(MobileMineComponent);
        const unit = entity.getComponent(UnitComponent);
        if (mobileMine && mobileMine.unpacked) {
            const ratio = health && health.maxHealth > 0
                ? Math.max(0, health.currentHealth / health.maxHealth)
                : 1;
            mines.push({
                id: entity.id,
                unitType: unit?.unitType ?? mobileMine.unitType,
                owner: {
                    playerId: unit?.playerId ?? unit?.faction ?? resolvedPlayerSide,
                    faction: unit?.faction ?? resolvedPlayerFaction,
                    formerFaction: unit?.formerFaction ?? null,
                    team: unit?.team ?? null,
                    colorIndex: Number.isInteger(unit?.colorIndex) ? unit.colorIndex : null,
                    playerControlled: Boolean(unit?.playerControlled)
                },
                tile: {
                    tx: mobileMine.seamTileX ?? Math.floor(transform.x / tileSize),
                    ty: mobileMine.seamTileY ?? Math.floor(transform.y / tileSize)
                },
                position: {
                    x: transform.x,
                    y: transform.y,
                    rotation: transform.rotation || 0
                },
                health: {
                    currentHealth: health ? health.currentHealth : 1,
                    maxHealth: health ? health.maxHealth : 1,
                    armour: health?.armour ?? "heavy"
                },
                damageState: getBuildingDamageState(ratio),
                mineState: {
                    unitType: mobileMine.unitType,
                    unpacked: true,
                    seamTileX: mobileMine.seamTileX ?? null,
                    seamTileY: mobileMine.seamTileY ?? null,
                    stripMineId: mobileMine.stripMineId ?? null,
                    pocketId: mobileMine.pocketId ?? null,
                    resourceType: mobileMine.resourceType ?? null,
                    storeCapacity: mobileMine.storeCapacity,
                    storedAmount: mobileMine.storedAmount,
                    digRate: mobileMine.digRate,
                    digIntervalMs: mobileMine.digIntervalMs,
                    digCarry: mobileMine.digCarry ?? 0,
                    yieldPerMinute: mobileMine.yieldPerMinute ?? null,
                    exhausted: Boolean(mobileMine.exhausted),
                    piped: Boolean(mobileMine.piped),
                    explicitCapacity: Boolean(mobileMine.explicitCapacity),
                    explicitDigRate: Boolean(mobileMine.explicitDigRate),
                    explicitInterval: Boolean(mobileMine.explicitInterval),
                    state: mobileMine.state
                }
            });
            continue;
        }

        if (unit && !entity.hasComponent(TrainComponent) && !entity.hasComponent(TrainCarComponent)) {
            const ownerSide = unit.playerId ?? unit.faction;
            if (ownerSide !== resolvedPlayerSide) continue;
            const rank = getEntityVeterancyRank(entity, rules?.veterancy);
            if (rank < 1) continue;

            const movement = entity.getComponent(MovementComponent);
            const combat = entity.getComponent(CombatComponent);
            veterans.push({
                id: entity.id,
                unitType: unit.unitType,
                owner: {
                    playerId: ownerSide,
                    faction: unit.faction,
                    formerFaction: unit.formerFaction ?? null,
                    team: unit.team ?? null,
                    colorIndex: Number.isInteger(unit.colorIndex) ? unit.colorIndex : null,
                    playerControlled: unit.playerControlled !== false
                },
                teamId: teamOfUnit(match, entity)?.id ?? null,
                teamwork: unit.teamwork ?? 0,
                rank,
                xpMilli: Math.max(0, Math.trunc(Number(unit.xpMilli) || 0)),
                experience: Math.max(0, Math.trunc(Number(unit.experience) || 0)),
                veterancy: veterancyTierLabel(rank),
                health: {
                    currentHealth: health ? health.currentHealth : 1,
                    maxHealth: health ? health.maxHealth : 1,
                    baseMaxHealth: health?.baseMaxHealth ?? (health ? health.maxHealth : 1),
                    armour: health?.armour ?? "light"
                },
                loyalty: exportUnitLoyaltyState(entity),
                unitMeta: {
                    cost: unit.cost || 0,
                    costs: unit.costs ? cloneSafeJson(unit.costs) : null,
                    unitClass: unit.unitClass ?? null,
                    sight: unit.sight ?? 4,
                    isBuilder: Boolean(unit.isBuilder),
                    isEngineer: Boolean(unit.isEngineer),
                    isHeavy: Boolean(unit.isHeavy),
                    isAirship: Boolean(unit.isAirship),
                    flankArmour: unit.flankArmour ?? null,
                    deploysTo: unit.deploysTo ?? null
                },
                movementMeta: movement
                    ? {
                        movementClass: movement.movementClass ?? "tracked",
                        navWidth: movement.navWidth ?? 1,
                        speed: movement.speed ?? 60,
                        turnRate: movement.turnRate ?? 0,
                        accelTime: movement.accelTime ?? 0,
                        brakeTime: movement.brakeTime ?? 0,
                        bodyRadius: movement.bodyRadius ?? 0
                    }
                    : null,
                combatMeta: serializeCombatSnapshot(combat)
            });
            continue;
        }

        const animal = entity.getComponent(AnimalComponent);
        if (animal) {
            animals.push({
                id: entity.id,
                species: animal.species,
                herd: animal.herd ?? "",
                farmId: animal.farmId ?? null,
                home: { x: animal.home?.x ?? transform.x, y: animal.home?.y ?? transform.y },
                age: animal.age ?? 0,
                seed: animal.seed ?? 0,
                position: {
                    x: transform.x,
                    y: transform.y,
                    rotation: transform.rotation || 0,
                    scaleX: transform.scaleX ?? 1,
                    scaleY: transform.scaleY ?? 1
                },
                health: {
                    currentHealth: health ? health.currentHealth : 1,
                    maxHealth: health ? health.maxHealth : 1
                }
            });
        }
    }

    const playerPool = safeGetPool(match, resolvedPlayerSide);
    const stockpile = computeCarriedStockpile(playerPool, rules);
    const rawCredits = Math.max(0, Math.floor(Number(match?.credits?.[resolvedPlayerSide]) || 0));
    const credits = Math.min(cfg.stockpileCap, Math.floor((rawCredits * sharePermille) / 1000));
    const researchedTiers = Array.isArray(match?.researchedTiers?.[resolvedPlayerSide])
        ? [...new Set([1, ...match.researchedTiers[resolvedPlayerSide]])].sort((a, b) => a - b)
        : [1];
    const upgrades = Array.isArray(match?.upgrades?.[resolvedPlayerSide])
        ? [...match.upgrades[resolvedPlayerSide]]
        : [];
    const disabledUpgrades = Array.isArray(match?.disabledUpgrades?.[resolvedPlayerSide])
        ? [...match.disabledUpgrades[resolvedPlayerSide]]
        : [];

    const resolvedGround = groundState ?? tileMap?.ground ?? world?.ground ?? null;
    const resolvedVis = visibilityGrid ?? world?.dayNight?.visibilityGrid ?? null;
    const resolvedBlossoms = capturedBlossomTrees.length > 0
        ? capturedBlossomTrees
        : (Array.isArray(blossomTrees) ? cloneSafeJson(blossomTrees) : []);

    return {
        version: CAMPAIGN_CARRYOVER_VERSION,
        playerSide: resolvedPlayerSide,
        playerFaction: resolvedPlayerFaction,
        missionId: missionId ?? null,
        seed: seed === null || seed === undefined ? null : Math.trunc(Number(seed)),
        biome: biome ?? tileMap?.biome ?? null,
        maxEntityId,
        stockpile,
        credits,
        researchedTiers,
        upgrades,
        ...(disabledUpgrades.length > 0 ? { disabledUpgrades } : {}),
        players: Array.isArray(match?.players) ? cloneSafeJson(match.players) : null,
        buildings,
        mines,
        veterans,
        ...carriedTeams(match, resolvedPlayerSide, veterans),
        animals,
        ground: {
            tileMap: tileMap && typeof tileMap.toJSON === "function" ? tileMap.toJSON() : null,
            groundState: resolvedGround && typeof resolvedGround.toJSON === "function" ? resolvedGround.toJSON() : null,
            stripMines: Array.isArray(stripMines) ? cloneSafeJson(stripMines) : [],
            dieselSeeps: Array.isArray(dieselSeeps) ? cloneSafeJson(dieselSeeps) : [],
            marineOilSeeps: Array.isArray(marineOilSeeps) ? cloneSafeJson(marineOilSeeps) : [],
            bolideCraters: Array.isArray(bolideCraters) ? cloneSafeJson(bolideCraters) : [],
            blossomTrees: resolvedBlossoms,
            startingPositions: Array.isArray(startingPositions) ? cloneSafeJson(startingPositions) : [],
            resourceNodes,
            rubble,
            explored: serializeExploredVisibility(resolvedVis)
        }
    };
}

/**
 * Wrap and serialize a campaign carry-over snapshot with a versioned durability envelope.
 */
export function serializeCampaignCarryOver(carryOver, {
    era = DEFAULT_ERA,
    gameVersion = DEFAULT_GAME_VERSION,
    campaign = null,
    rulesHash = null,
    customRulesPatch = null
} = {}) {
    if (!carryOver || typeof carryOver !== "object") {
        throw new Error("serializeCampaignCarryOver expects a carry-over snapshot object");
    }
    const clean = cloneSafeJson(carryOver);
    const envelope = buildEnvelope({
        kind: "campaign-carryover",
        formatVersion: CAMPAIGN_CARRYOVER_VERSION,
        gameVersion,
        era,
        campaign,
        rulesHash,
        customRulesPatch,
        payload: clean
    });
    return JSON.stringify({
        version: CAMPAIGN_CARRYOVER_VERSION,
        carryOver: clean,
        envelope
    });
}

/**
 * Parse, migrate, checksum-verify, and era-check a serialized campaign carry-over JSON string.
 */
export function deserializeCampaignCarryOver(json, { verifyChecksum = true } = {}) {
    const parsed = typeof json === "string"
        ? safeJsonParse(json, { kind: "campaign-carryover" })
        : json;
    const migrated = runMigrations(parsed, {
        kind: "campaign-carryover",
        targetVersion: CAMPAIGN_CARRYOVER_VERSION,
        migrations: CARRYOVER_MIGRATIONS
    });
    if (!migrated.carryOver || typeof migrated.carryOver !== "object") {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_PAYLOAD,
            "Invalid campaign carry-over data: missing carryOver payload",
            {
                kind: "campaign-carryover",
                version: migrated.version,
                userMessage: "This campaign carry-over save is missing state data and cannot be loaded."
            }
        );
    }
    verifyEnvelopeChecksum(migrated.envelope, migrated.carryOver, {
        kind: "campaign-carryover",
        verifyChecksum
    });
    const era = normalizeEra(migrated.envelope?.era ?? DEFAULT_ERA, { kind: "campaign-carryover" });
    const badIds = detectEraCrossContamination(era, collectCarryOverEntityIds(migrated.carryOver));
    if (badIds.length > 0) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.ERA_MISMATCH,
            `Invalid campaign carry-over: ${era} save contains cross-era definitions: ${badIds.join(", ")}`,
            {
                kind: "campaign-carryover",
                version: migrated.version,
                details: { era, badIds },
                userMessage: `This ${era} campaign carry-over contains incompatible units or buildings from another era.`
            }
        );
    }
    return {
        version: migrated.version,
        envelope: migrated.envelope ? cloneSafeJson(migrated.envelope) : null,
        era,
        carryOver: cloneSafeJson(migrated.carryOver)
    };
}

function unwrapCarryOver(input) {
    if (typeof input === "string") {
        return deserializeCampaignCarryOver(input).carryOver;
    }
    if (input && typeof input === "object" && input.carryOver && typeof input.carryOver === "object") {
        return input.carryOver;
    }
    return input;
}

function clearWorldEntitiesAndSystems(world, commandSystem) {
    for (const entity of Array.from(world.entities || [])) {
        for (const system of world.systems || []) {
            if (!system?.destroyed && system?.entities?.has?.(entity)) {
                system.removeEntity(entity);
            }
        }
        entity.destroy?.();
    }
    world.entities?.clear?.();
    world.entitiesToRemove?.clear?.();

    for (const system of world.systems || []) {
        if (system && !system.destroyed && typeof system.fire === "function" && typeof system.clear === "function") {
            system.clear();
        }
    }

    if (commandSystem) {
        if (commandSystem.queue && typeof commandSystem.queue.clear === "function") {
            commandSystem.queue.clear();
        } else {
            commandSystem.queue = new CommandQueue();
        }
    }

    world.tick = 0;
    world.simTimeMs = 0;
    world.creationTime = 0;
}

function isFriendlyOrNeutralOwner(owner, resolvedPlayerSide, playerTeam) {
    if (!owner) return false;
    if (owner.empty) return true;
    const ownerSide = owner.playerId ?? owner.faction;
    if (ownerSide === resolvedPlayerSide || ownerSide === "neutral") return true;
    if (playerTeam && owner.team && owner.team === playerTeam) return true;
    return false;
}

function applyBuildingDamageFlags(buildingComp, damageState) {
    buildingComp.damageState = damageState;
    buildingComp.smoking = damageState === BUILDING_DAMAGE_STATES.DAMAGED
        || damageState === BUILDING_DAMAGE_STATES.CRITICAL;
    buildingComp.burning = damageState === BUILDING_DAMAGE_STATES.CRITICAL;
}

function createRestoredBuildingEntity(record, { world, tileSize, entityFactory }) {
    const entity = new Entity();
    entity.id = record.id;
    entity.world = world;
    entity.active = true;

    const pos = record.position || { x: 0, y: 0, rotation: 0 };
    entity.addComponent(new TransformComponent(pos.x, pos.y, pos.rotation || 0));
    const health = new HealthComponent(record.health?.maxHealth ?? 100, record.health?.armour ?? "heavy");
    health.currentHealth = Math.min(health.maxHealth, Math.max(1, record.health?.currentHealth ?? health.maxHealth));
    health.isDead = false;
    entity.addComponent(health);

    const owner = record.owner || {};
    const flags = record.flags || {};
    const bComp = new BuildingComponent(
        record.buildingType,
        owner.faction ?? owner.playerId,
        flags.cost ?? 0,
        owner.playerId ?? owner.faction,
        owner.team ?? null,
        Number.isInteger(owner.colorIndex) ? owner.colorIndex : null
    );
    bComp.formerFaction = owner.formerFaction ?? null;
    bComp.formerSide = owner.formerSide ?? null;
    bComp.empty = Boolean(owner.empty);
    bComp.constructing = false;
    bComp.constructionProgress = 1;
    bComp.selling = false;
    bComp.repairing = false;
    bComp.unitToBring = null;
    bComp.dirtyEnergyCarryMs = 0;
    bComp.cleanEnergyCarryMs = 0;
    bComp.dirtyTrickleSimMs = null;
    bComp.active = true;
    bComp.powered = true;
    bComp.isHeadquarters = Boolean(flags.isHeadquarters);
    bComp.isDropoff = Boolean(flags.isDropoff);
    bComp.isRepairBay = Boolean(flags.isRepairBay);
    bComp.isRadar = Boolean(flags.isRadar);
    bComp.isWall = Boolean(flags.isWall);
    bComp.isAirDrop = Boolean(flags.isAirDrop);
    bComp.flat = Boolean(flags.flat);
    bComp.blocksGround = flags.blocksGround !== false;
    bComp.buried = Boolean(flags.buried);
    bComp.burnsDirtyCoal = Boolean(flags.burnsDirtyCoal);
    bComp.sellable = flags.sellable !== false;
    if (flags.costs) bComp.costs = cloneSafeJson(flags.costs);
    bComp.powerOutput = flags.powerOutput ?? 0;
    bComp.powerRequired = flags.powerRequired ?? 0;
    const tilesW = record.tile?.width ?? 1;
    const tilesH = record.tile?.height ?? 1;
    bComp.footprintWidth = tilesW * tileSize;
    bComp.footprintHeight = tilesH * tileSize;
    const ratio = health.maxHealth > 0 ? health.currentHealth / health.maxHealth : 1;
    const damageState = record.damageState ?? getBuildingDamageState(ratio);
    applyBuildingDamageFlags(bComp, damageState);
    entity.addComponent(bComp);

    entity.addComponent(new SelectableComponent(5));
    const cmd = new CommandComponent();
    cmd.clearCommands();
    if (record.rallyPoint && Number.isFinite(record.rallyPoint.x) && Number.isFinite(record.rallyPoint.y)) {
        cmd.rallyPoint = { x: record.rallyPoint.x, y: record.rallyPoint.y };
    }
    entity.addComponent(cmd);

    if (record.farm) {
        const farmComp = new FarmComponent(
            record.farm.state?.tileX ?? record.tile?.tx ?? 0,
            record.farm.state?.tileY ?? record.tile?.ty ?? 0,
            record.tile?.width ?? 3,
            record.tile?.height ?? 3
        );
        if (record.farm.state) farmComp.state = cloneSafeJson(record.farm.state);
        farmComp.ripe = record.farm.ripe ?? 0;
        farmComp.sinceBirth = record.farm.sinceBirth ?? 0;
        entity.addComponent(farmComp);
    }

    if (record.mine) {
        entity.addComponent(new MineComponent(record.mine));
    }

    if (record.linePost) {
        entity.addComponent(new LinePostComponent(
            record.linePost.kind,
            record.linePost.from,
            record.linePost.to,
            record.linePost.index,
            cloneSafeJson(record.linePost.tiles || [])
        ));
    }

    if (record.combat) {
        const combat = new CombatComponent(
            record.combat.attackDamage,
            record.combat.range,
            record.combat.attackSpeed ?? 1,
            record.combat.weapon ? cloneSafeJson(record.combat.weapon) : null,
            record.combat.minRange ?? 0
        );
        combat.hasTurret = Boolean(record.combat.hasTurret);
        combat.turretTraverseRate = record.combat.turretTraverseRate ?? 200;
        combat.fireArcDeg = record.combat.fireArcDeg ?? 360;
        combat.stationaryFire = Boolean(record.combat.stationaryFire);
        combat.target = null;
        combat.lastAttackTime = 0;
        entity.addComponent(combat);

        const ai = new AIComponent("guard");
        ai.spawnX = pos.x;
        ai.spawnY = pos.y;
        ai.alertRadius = combat.range;
        entity.addComponent(ai);
    }

    if (record.supply) {
        entity.addComponent(new SupplySourceComponent(record.supply));
    }

    world.entities.add(entity);
    entityFactory?.addSprite?.(entity);
    world.refreshEntity(entity);
    return entity;
}

function createRestoredUnpackedMineEntity(record, { world, entityFactory }) {
    const entity = new Entity();
    entity.id = record.id;
    entity.world = world;
    entity.active = true;

    const pos = record.position || { x: 0, y: 0, rotation: 0 };
    entity.addComponent(new TransformComponent(pos.x, pos.y, pos.rotation || 0));
    entity.addComponent(new VelocityComponent(0, 0, 0));

    const health = new HealthComponent(record.health?.maxHealth ?? 100, record.health?.armour ?? "heavy");
    health.currentHealth = Math.min(health.maxHealth, Math.max(1, record.health?.currentHealth ?? health.maxHealth));
    health.isDead = false;
    entity.addComponent(health);

    const owner = record.owner || {};
    const unitComp = new UnitComponent(
        record.unitType ?? record.mineState?.unitType ?? "mobile-mine",
        owner.faction ?? owner.playerId,
        0,
        owner.playerId ?? owner.faction,
        owner.team ?? null,
        Number.isInteger(owner.colorIndex) ? owner.colorIndex : null
    );
    unitComp.formerFaction = owner.formerFaction ?? null;
    unitComp.playerControlled = Boolean(owner.playerControlled);
    unitComp.canMove = false;
    entity.addComponent(unitComp);

    const mineState = cloneSafeJson(record.mineState || {});
    const mineComp = new MobileMineComponent({
        ...mineState,
        unpacked: true,
        lastDigTime: -(mineState.digIntervalMs ?? 2000)
    });
    entity.addComponent(mineComp);

    const movement = new MovementComponent();
    movement.navWidth = mineComp.navWidth ?? 2;
    movement.stop();
    entity.addComponent(movement);

    entity.addComponent(new SelectableComponent(10));
    const cmd = new CommandComponent();
    cmd.clearCommands();
    entity.addComponent(cmd);

    entity.damageState = record.damageState ?? getBuildingDamageState(health.maxHealth > 0 ? health.currentHealth / health.maxHealth : 1);

    world.entities.add(entity);
    entityFactory?.addSprite?.(entity);
    world.refreshEntity(entity);
    return entity;
}

function findHqAnchor(world, playerSide, startingPositions, tileMap, tileSize) {
    const hqs = [];
    const airfields = [];
    for (const entity of world.entities || []) {
        if (!entity?.active || entity.destroyed) continue;
        const b = entity.getComponent(BuildingComponent);
        if (!b || (b.playerId ?? b.faction) !== playerSide) continue;
        if (b.isHeadquarters || b.buildingType === "hq" || b.buildingType?.endsWith?.("-hq")) {
            hqs.push(entity);
        }
        if (hasBuildingCapability(b.buildingType, "build-air")) {
            airfields.push(entity);
        }
    }
    hqs.sort((a, b) => a.id - b.id);
    airfields.sort((a, b) => a.id - b.id);

    const hqEntity = hqs[0] ?? null;
    if (hqEntity) {
        const tr = hqEntity.getComponent(TransformComponent);
        const b = hqEntity.getComponent(BuildingComponent);
        const width = Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize));
        const height = Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize));
        const tx = Math.round((tr.x - (b.footprintWidth || tileSize) / 2) / tileSize);
        const ty = Math.round((tr.y - (b.footprintHeight || tileSize) / 2) / tileSize);
        return {
            hqEntity,
            hqRect: { tx, ty, width, height },
            centerX: tr.x,
            centerY: tr.y,
            airfields
        };
    }

    const start = Array.isArray(startingPositions) && startingPositions.length > 0 ? startingPositions[0] : null;
    if (start && Number.isFinite(start.x) && Number.isFinite(start.y)) {
        return {
            hqEntity: null,
            hqRect: null,
            centerX: (start.x + 0.5) * tileSize,
            centerY: (start.y + 0.5) * tileSize,
            airfields
        };
    }

    return {
        hqEntity: null,
        hqRect: null,
        centerX: tileMap ? (tileMap.width * tileSize) / 2 : 0,
        centerY: tileMap ? (tileMap.height * tileSize) / 2 : 0,
        airfields
    };
}

function collectGroundTaken(world, tileSize) {
    const taken = [];
    for (const entity of world.entities || []) {
        if (!entity?.active || entity.destroyed) continue;
        const move = entity.getComponent(MovementComponent);
        const at = entity.getComponent(TransformComponent);
        if (!move || !at || move.movementClass === "air") continue;
        if (entity.getComponent(HealthComponent)?.isDead) continue;
        taken.push({ x: at.x, y: at.y, r: bodyRadius(move, tileSize) });
    }
    return taken;
}

/** The teams of the veterans who go on to the next mission (U49). */
function carriedTeams(match, side, veterans) {
    const teams = (match?.teams?.list ?? []).filter(({ id, side: owner }) => owner === side && veterans.some(({ teamId }) => teamId === id));
    return teams.length > 0 ? { teams: cloneSafeJson(teams) } : {};
}

function createVeteranEntity(vet, anchorX, anchorY, { world, entityFactory, resolvedPlayerSide }) {
    const owner = vet.owner || {};
    const side = owner.playerId ?? resolvedPlayerSide;
    let entity = null;
    if (entityFactory) {
        entity = owner.playerControlled !== false && typeof entityFactory.createPlayerUnit === "function"
            ? entityFactory.createPlayerUnit(vet.unitType, anchorX, anchorY, side)
            : entityFactory.createUnit?.(vet.unitType, anchorX, anchorY, side);
    }
    if (!entity) {
        entity = world.createEntity();
        entity.addComponent(new TransformComponent(anchorX, anchorY, 0));
        const speed = vet.movementMeta?.speed ?? 60;
        entity.addComponent(new VelocityComponent(0, 0, speed));
        const h = new HealthComponent(vet.health?.baseMaxHealth ?? vet.health?.maxHealth ?? 100, vet.health?.armour ?? "light");
        entity.addComponent(h);
        const u = new UnitComponent(
            vet.unitType,
            owner.faction ?? side,
            vet.unitMeta?.cost ?? 0,
            side,
            owner.team ?? null,
            Number.isInteger(owner.colorIndex) ? owner.colorIndex : null
        );
        u.formerFaction = owner.formerFaction ?? null;
        u.playerControlled = owner.playerControlled !== false;
        if (vet.unitMeta) {
            if (vet.unitMeta.costs) u.costs = cloneSafeJson(vet.unitMeta.costs);
            if (vet.unitMeta.unitClass) u.unitClass = vet.unitMeta.unitClass;
            if (Number.isFinite(vet.unitMeta.sight)) u.sight = vet.unitMeta.sight;
            u.isBuilder = Boolean(vet.unitMeta.isBuilder);
            u.isEngineer = Boolean(vet.unitMeta.isEngineer);
            u.isHeavy = Boolean(vet.unitMeta.isHeavy);
            u.isAirship = Boolean(vet.unitMeta.isAirship);
            u.flankArmour = vet.unitMeta.flankArmour ?? null;
            if (vet.unitMeta.deploysTo) u.deploysTo = vet.unitMeta.deploysTo;
        }
        entity.addComponent(u);
        const m = new MovementComponent();
        if (vet.movementMeta) Object.assign(m, vet.movementMeta);
        entity.addComponent(m);
        entity.addComponent(new SelectableComponent(10));
        entity.addComponent(new CommandComponent());
        if (vet.combatMeta) {
            const c = new CombatComponent(
                vet.combatMeta.attackDamage,
                vet.combatMeta.range,
                vet.combatMeta.attackSpeed ?? 1,
                vet.combatMeta.weapon ? cloneSafeJson(vet.combatMeta.weapon) : null,
                vet.combatMeta.minRange ?? 0
            );
            c.hasTurret = Boolean(vet.combatMeta.hasTurret);
            c.turretTraverseRate = vet.combatMeta.turretTraverseRate ?? 200;
            c.fireArcDeg = vet.combatMeta.fireArcDeg ?? 360;
            c.stationaryFire = Boolean(vet.combatMeta.stationaryFire);
            entity.addComponent(c);
        }
        if (vet.loyalty) {
            entity.addComponent(new EmotionComponent({
                unitId: entity.id,
                rank: vet.rank,
                simTimeMs: 0
            }));
        }
    }
    return entity;
}

function chooseVeteranSpawnSpot(entity, anchor, placementNav, world, tileSize, placedIndex) {
    const move = entity.getComponent(MovementComponent);
    const unitComp = entity.getComponent(UnitComponent);
    if (move?.movementClass === "air" && anchor.airfields.length > 0) {
        for (const af of anchor.airfields) {
            const tr = af.getComponent(TransformComponent);
            const b = af.getComponent(BuildingComponent);
            const rect = {
                tx: Math.round((tr.x - (b.footprintWidth || tileSize) / 2) / tileSize),
                ty: Math.round((tr.y - (b.footprintHeight || tileSize) / 2) / tileSize),
                width: Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize)),
                height: Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize))
            };
            const pad = findAirfieldSpot({ building: rect, tileSize, entities: world.entities });
            if (pad) {
                if (unitComp) unitComp.parkedAirfieldId = af.id;
                return pad;
            }
        }
    }

    if (placementNav && move) {
        if (anchor.hqRect) {
            const exit = findUnitExit({
                nav: placementNav,
                building: anchor.hqRect,
                movement: move,
                entities: world.entities
            });
            if (exit) return exit;
        }
        const southY = anchor.hqRect
            ? (anchor.hqRect.ty + anchor.hqRect.height + 1) * tileSize
            : anchor.centerY;
        const taken = collectGroundTaken(world, tileSize).filter((_o, idx) => idx >= 0);
        // Exclude the veteran being placed by filtering around its temporary spawn if any
        const myTr = entity.getComponent(TransformComponent);
        const filtered = taken.filter((o) => !(myTr && o.x === myTr.x && o.y === myTr.y));
        const free = findFreeGround({
            nav: placementNav,
            movement: move,
            x: anchor.centerX,
            y: southY,
            taken: filtered
        });
        if (free) return free;
    }

    const ring = Math.floor(placedIndex / 8) + 1;
    const angle = ((placedIndex % 8) * Math.PI) / 4;
    const radius = ring * tileSize * 1.5;
    return {
        x: anchor.centerX + Math.cos(angle) * radius,
        y: anchor.centerY + Math.sin(angle) * radius
    };
}

/**
 * Hydrate the next campaign mission from a captured or serialized carry-over snapshot.
 * Resets timers, orders, and unfinished production fresh while preserving base,
 * ground, explored tiles, ranked veterans, and capped stockpile share.
 */
export function applyCampaignCarryOver({
    carryOver,
    world,
    match = null,
    entityFactory = null,
    commandSystem = null,
    visibilityGrid = null,
    rules = null,
    keepEnemyBuildings = true,
    playerSide = null,
    nav = null
} = {}) {
    if (!world) {
        throw new Error("applyCampaignCarryOver requires an ECS world");
    }
    const data = unwrapCarryOver(carryOver);
    if (!data || typeof data !== "object") {
        throw new Error("applyCampaignCarryOver requires a valid carry-over snapshot");
    }

    const resolvedPlayerSide = safeResolveSide(match, playerSide ?? data.playerSide ?? "factionA");
    const playerRecord = Array.isArray(match?.players)
        ? match.players.find((p) => p?.id === resolvedPlayerSide)
        : (Array.isArray(data.players) ? data.players.find((p) => p?.id === resolvedPlayerSide) : null);
    const playerTeam = playerRecord?.team ?? null;

    const tileMap = data.ground?.tileMap ? TileMap.fromJSON(data.ground.tileMap) : null;
    if (tileMap && data.ground?.groundState && tileMap.ground) {
        tileMap.ground.loadFromJSON(data.ground.groundState);
    }
    if (tileMap) {
        tileMap.buildingGrid.fill(0);
    }
    const tileSize = tileMap?.tileSize ?? rules?.tileSize ?? DEFAULT_TILE_SIZE;

    clearWorldEntitiesAndSystems(world, commandSystem);

    let maxRestoredId = Math.max(0, Math.trunc(Number(data.maxEntityId) || 0));

    // 1. Restore ground entities: resource nodes (incl. depleted), blossom trees, persistent rubble.
    for (const rawNode of data.ground?.resourceNodes || []) {
        const entity = new Entity();
        entity.id = rawNode.id;
        entity.world = world;
        entity.active = true;
        if (entity.id > maxRestoredId) maxRestoredId = entity.id;

        entity.addComponent(new TransformComponent(rawNode.x, rawNode.y));
        const node = new ResourceNodeComponent(rawNode.resourceType, rawNode.maxAmount, rawNode.harvestRate, {
            variant: rawNode.variant ?? undefined,
            rich: Boolean(rawNode.rich),
            regrows: Boolean(rawNode.regrows),
            regenerationRate: rawNode.regenerationRate ?? 0,
            stageCount: rawNode.stageCount ?? 12
        });
        node.currentAmount = rawNode.currentAmount;
        node.harvestTime = rawNode.harvestTime ?? node.harvestTime;
        node.depleted = Boolean(rawNode.depleted || rawNode.currentAmount <= 0);
        node.requiresMine = Boolean(rawNode.requiresMine);
        node.mineEstablished = Boolean(rawNode.mineEstablished);
        if (rawNode.seamSteps > 0) node.seamSteps = rawNode.seamSteps;
        node.occupied = false;
        node.reservedBy = null;
        node.stage = node.computeStage();
        entity.addComponent(node);
        world.entities.add(entity);
        world.refreshEntity(entity);
    }

    for (const rawTree of data.ground?.blossomTrees || []) {
        if (!rawTree) continue;
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((rawTree.x + 0.5) * tileSize, (rawTree.y + 0.5) * tileSize));
        entity.addComponent(new BlossomTreeComponent({ ...rawTree, lastSeedTime: 0, tileSize }));
        world.refreshEntity(entity);
        if (entity.id > maxRestoredId) maxRestoredId = entity.id;
    }

    for (const rawRubble of data.ground?.rubble || []) {
        const entity = new Entity();
        entity.id = rawRubble.id;
        entity.world = world;
        entity.active = true;
        if (entity.id > maxRestoredId) maxRestoredId = entity.id;

        entity.addComponent(new TransformComponent(rawRubble.x, rawRubble.y));
        // durationMs = 0 keeps carried-over rubble permanent until explicitly cleared
        entity.addComponent(new RubbleComponent(
            rawRubble.buildingType,
            rawRubble.faction ?? null,
            rawRubble.footprintWidth ?? tileSize,
            rawRubble.footprintHeight ?? tileSize,
            0,
            0,
            rawRubble.playerId ?? rawRubble.faction ?? null
        ));
        world.entities.add(entity);
        world.refreshEntity(entity);
    }

    // 2. Restore regular standing buildings first (preserving exact entity IDs for farm/line refs).
    const restoredIds = new Set();
    const pendingLinePosts = [];
    for (const record of data.buildings || []) {
        if (!keepEnemyBuildings && !isFriendlyOrNeutralOwner(record.owner, resolvedPlayerSide, playerTeam)) {
            continue;
        }
        if (record.linePost) {
            pendingLinePosts.push(record);
            continue;
        }
        const entity = createRestoredBuildingEntity(record, { world, tileSize, entityFactory });
        restoredIds.add(entity.id);
        if (entity.id > maxRestoredId) maxRestoredId = entity.id;
        const bComp = entity.getComponent(BuildingComponent);
        if (tileMap && bComp?.blocksGround !== false && record.tile) {
            tileMap.setBuildingOccupancy(
                entity.id,
                record.tile.tx,
                record.tile.ty,
                record.tile.width ?? 1,
                record.tile.height ?? 1
            );
        }
    }

    // 3. Restore unpacked mobile mines and oil rigs (permanent fixtures on seams/seeps).
    for (const mineRecord of data.mines || []) {
        if (!keepEnemyBuildings && !isFriendlyOrNeutralOwner(mineRecord.owner, resolvedPlayerSide, playerTeam)) {
            continue;
        }
        const entity = createRestoredUnpackedMineEntity(mineRecord, { world, entityFactory });
        restoredIds.add(entity.id);
        if (entity.id > maxRestoredId) maxRestoredId = entity.id;
    }

    // 4. Restore network line posts whose endpoints still exist.
    for (const postRecord of pendingLinePosts) {
        const fromId = postRecord.linePost?.from;
        const toId = postRecord.linePost?.to;
        if (!restoredIds.has(fromId) || !restoredIds.has(toId)) continue;
        const entity = createRestoredBuildingEntity(postRecord, { world, tileSize, entityFactory });
        restoredIds.add(entity.id);
        if (entity.id > maxRestoredId) maxRestoredId = entity.id;
    }

    // 5. Restore animals (wild animals always; farm animals only when their farm still stands).
    for (const rawAnimal of data.animals || []) {
        if (rawAnimal.farmId !== null && !restoredIds.has(rawAnimal.farmId)) continue;
        const entity = new Entity();
        entity.id = rawAnimal.id;
        entity.world = world;
        entity.active = true;
        if (entity.id > maxRestoredId) maxRestoredId = entity.id;

        const pos = rawAnimal.position || { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
        entity.addComponent(new TransformComponent(pos.x, pos.y, pos.rotation || 0, pos.scaleX ?? 1, pos.scaleY ?? 1));
        const health = new HealthComponent(rawAnimal.health?.maxHealth ?? 20);
        health.currentHealth = Math.min(health.maxHealth, Math.max(1, rawAnimal.health?.currentHealth ?? health.maxHealth));
        entity.addComponent(health);
        entity.addComponent(new SelectableComponent(8));
        entity.addComponent(new AnimalComponent(rawAnimal.species, {
            herd: rawAnimal.herd ?? "",
            farmId: rawAnimal.farmId ?? null,
            home: rawAnimal.home || { x: pos.x, y: pos.y },
            age: rawAnimal.age ?? 0,
            seed: rawAnimal.seed ?? 0
        }));
        world.entities.add(entity);
        entityFactory?.addSprite?.(entity);
        world.refreshEntity(entity);
    }

    // Advance Entity.nextId past all restored entities before spawning veterans.
    Entity.nextId = Math.max(Entity.nextId, maxRestoredId + 1);

    // 6. Spawn ranked veterans (rank >= 1) waiting around the HQ with fresh orders/timers.
    const anchor = findHqAnchor(world, resolvedPlayerSide, data.ground?.startingPositions, tileMap, tileSize);
    const placementNav = nav ?? (tileMap ? new NavMap(tileMap) : null);
    let placedIndex = 0;

    if (match && Array.isArray(data.teams) && data.teams.length > 0) {
        // Who didn't come along is missing from the first moment on, so that a team can fill up again
        const list = data.teams.map((team) => ({ ...cloneSafeJson(team), side: resolvedPlayerSide, gaps: {} }));
        match.teams = { nextId: Math.max(teamsOf(match).nextId, ...list.map(({ id }) => id + 1)), list };
    }
    for (const vet of data.veterans || []) {
        if ((vet.rank ?? 0) < 1) continue;
        const entity = createVeteranEntity(vet, anchor.centerX, anchor.centerY, {
            world,
            entityFactory,
            resolvedPlayerSide
        });
        const spot = chooseVeteranSpawnSpot(entity, anchor, placementNav, world, tileSize, placedIndex++);
        const tr = entity.getComponent(TransformComponent);
        if (tr) {
            tr.x = spot.x;
            tr.y = spot.y;
        }
        const vel = entity.getComponent(VelocityComponent);
        if (vel) {
            vel.vx = 0;
            vel.vy = 0;
        }
        const move = entity.getComponent(MovementComponent);
        if (move) move.stop();

        const cmd = entity.getComponent(CommandComponent);
        if (cmd) cmd.clearCommands();

        const unitComp = entity.getComponent(UnitComponent);
        if (unitComp) {
            unitComp.rank = vet.rank;
            unitComp.xpMilli = Math.max(0, Math.trunc(Number(vet.xpMilli) || 0));
            unitComp.experience = Math.max(0, Math.trunc(Number(vet.experience) || 0));
            unitComp.veterancy = veterancyTierLabel(vet.rank);
            unitComp.selfHealCarryMilli = 0;
            unitComp.lastCombatMs = -1000000;
        }

        const health = entity.getComponent(HealthComponent);
        if (health && vet.health) {
            health.baseMaxHealth = vet.health.baseMaxHealth ?? vet.health.maxHealth;
            health.maxHealth = vet.health.maxHealth;
            health.currentHealth = Math.min(health.maxHealth, Math.max(1, vet.health.currentHealth));
            health.isDead = false;
        }

        const em = entity.getComponent(EmotionComponent);
        if (em) {
            restoreUnitLoyaltyState(entity, vet.loyalty || { rank: vet.rank });
            em.fear = 0;
            em.anger = 0;
            em.pride = restingPrideForRank(vet.rank);
            em.panickingUntilMs = 0;
            em.panicCooldownUntilMs = 0;
            em.savedOrder = null;
            em.coverTarget = null;
        }

        const combat = entity.getComponent(CombatComponent);
        if (combat) {
            combat.target = null;
            combat.lastAttackTime = 0;
            const existingAi = entity.getComponent(AIComponent);
            if (existingAi) {
                existingAi.setPost({ x: spot.x, y: spot.y });
                existingAi.isOnOrders = false;
                existingAi.target = null;
            } else {
                entity.addComponent(guardPost(spot.x, spot.y, tileSize));
            }
        }

        const team = teamById(match, vet.teamId);
        if (team) enterTeam(match, team, entity, false);
        entity.getComponent(UnitComponent).teamwork = Math.min(TEAMWORK_MOST, Math.max(0, Math.trunc(Number(vet.teamwork) || 0)));

        const fuel = entity.getComponent(FuelComponent);
        if (fuel) {
            fuel.fuel = fuel.capacity;
        }

        world.refreshEntity(entity);
    }

    // Whoever was an ally in the last mission may be an enemy now: what they left behind takes their side of today
    for (const player of match?.players ?? []) {
        for (const entity of world.entities) {
            const owner = entity.getComponent?.(BuildingComponent) ?? entity.getComponent?.(UnitComponent);
            if (owner && (owner.playerId ?? owner.faction) === player.id) owner.team = player.team ?? null;
        }
    }

    // 7. Reset & hydrate match state (stockpile share/cap, completed tiers/upgrades, fresh queues).
    if (match) {
        const sides = sidesOfMatch(match);
        if (!match.resources) match.resources = {};
        match.resources[resolvedPlayerSide] = createResourcePool(data.stockpile || {});
        if (!match.credits) match.credits = {};
        match.credits[resolvedPlayerSide] = Math.max(0, Math.trunc(Number(data.credits) || 0));
        if (!match.researchedTiers) match.researchedTiers = {};
        match.researchedTiers[resolvedPlayerSide] = Array.isArray(data.researchedTiers)
            ? [...new Set([1, ...data.researchedTiers])].sort((a, b) => a - b)
            : [1];
        if (!match.upgrades) match.upgrades = {};
        match.upgrades[resolvedPlayerSide] = Array.isArray(data.upgrades) ? [...data.upgrades] : [];
        if (Array.isArray(data.disabledUpgrades) && data.disabledUpgrades.length > 0) {
            if (!match.disabledUpgrades) match.disabledUpgrades = {};
            match.disabledUpgrades[resolvedPlayerSide] = [...data.disabledUpgrades];
        }

        // Clear unfinished production, research timers, and per-match flags.
        match.construction = {};
        match.tierResearch = Object.fromEntries(sides.map((s) => [s, null]));
        match.stepCarry = 0;
        match.surrendered = Object.fromEntries(sides.map((s) => [s, false]));
        match.eliminations = {};
        match.lastAttackerBySide = {};
        match.postDefeatRoles = {};
        match.bases = Object.fromEntries(sides.map((s) => [s, []]));

        if (match.players) {
            for (const key of ["credits", "resources", "researchedTiers", "tierResearch", "upgrades", "disabledUpgrades", "surrendered", "construction", "bases"]) {
                if (match[key] && typeof match[key] === "object") {
                    attachUniqueFactionAliases(match[key], match.players);
                }
            }
        }

        // Sync per-base depot stocks immediately at tick 0.
        const reachPx = BASE_REACH_TILES * tileSize;
        for (const side of sides) {
            const depots = [];
            for (const entity of world.entities || []) {
                if (!entity?.active || entity.destroyed) continue;
                const b = entity.getComponent(BuildingComponent);
                const tr = entity.getComponent(TransformComponent);
                if (!b || !tr || (b.playerId ?? b.faction) !== side) continue;
                if (b.isHeadquarters || b.isDropoff || DEPOT_TYPES.includes(b.buildingType)) {
                    depots.push({ id: entity.id, x: tr.x, y: tr.y });
                }
            }
            updateBases(match, side, depots, reachPx);
        }
    }

    // 8. Restore explored masks and stamp live sight from carried-over buildings and veterans.
    const restoredVis = restoreExploredVisibility(data.ground?.explored ?? null, {
        tileMap,
        targetGrid: visibilityGrid ?? world?.dayNight?.visibilityGrid ?? null
    });
    if (restoredVis) {
        restoredVis.syncEntities(world, { tileSize, tileMap });
    }
    world?.dayNight?.refreshNow?.();

    return {
        world,
        match,
        tileMap,
        groundState: tileMap?.ground ?? null,
        visibilityGrid: restoredVis,
        stripMines: cloneSafeJson(data.ground?.stripMines || []),
        dieselSeeps: cloneSafeJson(data.ground?.dieselSeeps || []),
        marineOilSeeps: cloneSafeJson(data.ground?.marineOilSeeps || []),
        bolideCraters: cloneSafeJson(data.ground?.bolideCraters || []),
        blossomTrees: cloneSafeJson(data.ground?.blossomTrees || []),
        startingPositions: cloneSafeJson(data.ground?.startingPositions || [])
    };
}
