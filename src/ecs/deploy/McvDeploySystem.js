/**
 * MCV deploy into 5x5 Construction Yard and pack-up system (U10 / Q56).
 *
 * - Supports all three factions' mobile construction vehicles:
 *   `builder` (UNCC), `mcv` (NALF), and `salvage-crawler` (GEC).
 * - Validates every tile in the 5x5 footprint against bounds, buildable terrain,
 *   blocking flags, uniform elevation and building occupancy. Units on it are
 *   sent off first (see building/siteClearing.js).
 * - Preserves fractional health ratio across deploy <-> pack-up (minimum 1 HP).
 * - Refuses yard pack-up while production is in progress.
 * - Integrates cleanly with deterministic `COMMAND_TYPES.DEPLOY` commands.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { DEFAULT_TILE_SIZE, TERRAIN, TILE_FLAGS } from "../../map/TileMap.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../Component.js";
import { System } from "../System.js";
import { SITE_CLEAR_TIME, inTheWayMessage, reserveSites, sendOffSite, unitsOnSite, unitsRefusingSite } from "../building/siteClearing.js";
import { overlappingRefineryDock } from "../keepClearZones.js";
import { PLACEMENT_REASONS, evaluateHeightRules } from "../building/placementRules.js";

export const MCV_UNIT_IDS = Object.freeze(["builder", "mcv", "salvage-crawler"]);
export const YARD_BUILDING_ID = "hq";
export const MCV_DEPLOY_FOOTPRINT = Object.freeze({ width: 5, height: 5 });
export const DEFAULT_MCV_MAX_HEALTH = 600;
export const DEFAULT_YARD_MAX_HEALTH = 1000;

const BUILDABLE_TERRAINS = new Set([TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD]);
const BLOCKING_FLAGS = TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP;

export const DEPLOY_REASONS = Object.freeze({
    OK: "ok",
    NOT_AN_MCV: "not-an-mcv",
    NOT_A_YARD: "not-a-yard",
    DEAD: "dead",
    INVALID_GROUND: "invalid-ground",
    OUT_OF_BOUNDS: "out-of-bounds",
    BLOCKED_TERRAIN: "blocked-terrain",
    ELEVATION_MISMATCH: "elevation-mismatch",
    OCCUPIED_BUILDING: "occupied-building",
    OCCUPIED_DOCK: "occupied-dock",
    OCCUPIED_UNIT: "occupied-unit",
    OCCUPIED_SITE: "occupied-site",
    PRODUCTION_IN_PROGRESS: "production-in-progress",
    PIT_FLOOR: "pit-floor",
    CLIFF_RIM: "cliff-rim"
});

/** True if `entity` is a deployable MCV / Builder / Salvage Crawler. */
export function isMcvEntity(entity, unitDefs = null) {
    if (!entity || entity.destroyed) return false;
    const unit = entity.getComponent(UnitComponent);
    if (!unit) return false;
    if (unit.isBuilder !== undefined) return Boolean(unit.isBuilder);
    if (unitDefs) {
        const def = unitDefs instanceof Map ? unitDefs.get(unit.unitType) : unitDefs[unit.unitType];
        if (Array.isArray(def?.capabilities)) return def.capabilities.includes("builder");
        if (def?.role && MCV_UNIT_IDS.includes(def.role)) return true;
        if (def?.covers && MCV_UNIT_IDS.includes(def.covers)) return true;
    }
    return MCV_UNIT_IDS.includes(unit.unitType);
}

/** True if `entity` is a Construction Yard / Headquarters. */
export function isConstructionYardEntity(entity, buildingDefs = null) {
    if (!entity || entity.destroyed) return false;
    const building = entity.getComponent(BuildingComponent);
    if (!building) return false;
    if (building.isHeadquarters !== undefined) return Boolean(building.isHeadquarters);
    if (buildingDefs) {
        const def = buildingDefs instanceof Map ? buildingDefs.get(building.buildingType) : buildingDefs[building.buildingType];
        if (Array.isArray(def?.capabilities)) return def.capabilities.includes("headquarters");
        if (def?.role === YARD_BUILDING_ID || def?.covers === YARD_BUILDING_ID) return true;
    }
    return building.buildingType === YARD_BUILDING_ID;
}

function healthRatioOf(entity) {
    const health = entity.getComponent(HealthComponent);
    if (!health || health.maxHealth <= 0) return 1;
    return Math.max(0, Math.min(1, health.currentHealth / health.maxHealth));
}

/**
 * Validate the ground of the 5x5 Construction Yard footprint centered on the MCV's tile.
 * Returns `{ valid, reason, tx, ty, centerTx, centerTy, width, height, cells }`.
 * `cells` is a `height x width` boolean grid compatible with DS12 `drawPlacementGrid`.
 */
export function canDeployMcv({
    entity,
    tileMap,
    tileSize = tileMap?.tileSize || DEFAULT_TILE_SIZE,
    footprint = MCV_DEPLOY_FOOTPRINT,
    entities = null
}) {
    const width = Math.max(1, Math.trunc(footprint?.width || MCV_DEPLOY_FOOTPRINT.width));
    const height = Math.max(1, Math.trunc(footprint?.height || MCV_DEPLOY_FOOTPRINT.height));
    const transform = entity?.getComponent(TransformComponent);
    const centerTx = transform ? Math.floor(transform.x / tileSize) : 0;
    const centerTy = transform ? Math.floor(transform.y / tileSize) : 0;
    const tx = centerTx - Math.floor(width / 2);
    const ty = centerTy - Math.floor(height / 2);

    if (!isMcvEntity(entity)) {
        return {
            valid: false,
            reason: DEPLOY_REASONS.NOT_AN_MCV,
            tx,
            ty,
            centerTx,
            centerTy,
            width,
            height,
            cells: []
        };
    }

    const health = entity.getComponent(HealthComponent);
    if (health && (health.isDead || health.currentHealth <= 0)) {
        return {
            valid: false,
            reason: DEPLOY_REASONS.DEAD,
            tx,
            ty,
            centerTx,
            centerTy,
            width,
            height,
            cells: []
        };
    }

    if (!tileMap) {
        return {
            valid: false,
            reason: DEPLOY_REASONS.INVALID_GROUND,
            tx,
            ty,
            centerTx,
            centerTy,
            width,
            height,
            cells: []
        };
    }

    let expectedElevation = null;
    let firstFailure = null;
    const cells = [];

    for (let dy = 0; dy < height; dy++) {
        const row = [];
        for (let dx = 0; dx < width; dx++) {
            const gx = tx + dx;
            const gy = ty + dy;
            let cellReason = DEPLOY_REASONS.OK;

            if (!tileMap.inBounds(gx, gy)) {
                cellReason = DEPLOY_REASONS.OUT_OF_BOUNDS;
            } else {
                const terrain = tileMap.getTerrain(gx, gy);
                if (!BUILDABLE_TERRAINS.has(terrain) || tileMap.hasFlag(gx, gy, BLOCKING_FLAGS)) {
                    cellReason = DEPLOY_REASONS.BLOCKED_TERRAIN;
                } else {
                    const elev = tileMap.getElevation(gx, gy);
                    if (expectedElevation === null) expectedElevation = elev;
                    else if (elev !== expectedElevation) cellReason = DEPLOY_REASONS.ELEVATION_MISMATCH;
                    else if (tileMap.getBuildingAt(gx, gy) !== 0) cellReason = DEPLOY_REASONS.OCCUPIED_BUILDING;
                    else if (tileMap.isReserved(gx, gy, String(entity.id))) cellReason = DEPLOY_REASONS.OCCUPIED_SITE;
                }
            }

            if (cellReason !== DEPLOY_REASONS.OK && !firstFailure) {
                firstFailure = cellReason;
            }
            row.push(cellReason === DEPLOY_REASONS.OK);
        }
        cells.push(row);
    }

    // Level 0 or a plateau, never a pit floor, and back from a sheer drop (B39, Q90)
    if (firstFailure === null) {
        const ground = evaluateHeightRules({ tileMap, footprint: { tx, ty, width, height } });
        if (ground.reason !== PLACEMENT_REASONS.OK) {
            firstFailure = ground.reason === PLACEMENT_REASONS.PIT_FLOOR ? DEPLOY_REASONS.PIT_FLOOR : DEPLOY_REASONS.CLIFF_RIM;
            for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) cells[dy][dx] = cells[dy][dx] && ground.cells[dy][dx];
        }
    }

    const dockEntities = entities ?? entity?.world?.entities ?? null;
    if (firstFailure === null && dockEntities) {
        const dock = overlappingRefineryDock({ tx, ty, width, height }, dockEntities, tileSize);
        if (dock) {
            firstFailure = DEPLOY_REASONS.OCCUPIED_DOCK;
            for (let dy = 0; dy < height; dy++) {
                for (let dx = 0; dx < width; dx++) {
                    const gx = tx + dx;
                    const gy = ty + dy;
                    if (gx >= dock.tx && gx < dock.tx + dock.width && gy >= dock.ty && gy < dock.ty + dock.height) {
                        cells[dy][dx] = false;
                    }
                }
            }
        }
    }

    return {
        valid: firstFailure === null,
        reason: firstFailure || DEPLOY_REASONS.OK,
        tx,
        ty,
        centerTx,
        centerTy,
        width,
        height,
        cells
    };
}

/**
 * Deploy an MCV entity into a 5x5 Construction Yard (`hq`), preserving health
 * ratio, faction, and packed unit type, and marking all 25 tiles occupied.
 */
export function deployMcvToYard({
    world,
    tileMap,
    entity,
    entityFactory = null,
    tileSize = tileMap?.tileSize || DEFAULT_TILE_SIZE,
    footprint = MCV_DEPLOY_FOOTPRINT,
    yardMaxHealth = DEFAULT_YARD_MAX_HEALTH,
    onEvent = null
}) {
    const check = canDeployMcv({ entity, tileMap, tileSize, footprint, entities: world?.entities });
    if (!check.valid) {
        if (typeof onEvent === "function") {
            onEvent({
                type: "mcv:deploy_failed",
                entityId: entity?.id ?? null,
                reason: check.reason,
                check
            });
        }
        return { ok: false, reason: check.reason, check };
    }

    const unitComp = entity.getComponent(UnitComponent);
    const faction = unitComp.faction;
    const ownerSide = unitComp.playerId ?? faction;
    const ownerTeam = unitComp.team ?? null;
    const ownerColorIndex = unitComp.colorIndex ?? null;
    const wasPlayerControlled = Boolean(unitComp.playerControlled);
    const packedUnitType = unitComp.unitType;
    const yardType = unitComp.deploysTo || YARD_BUILDING_ID;
    const oldEntityId = entity.id;
    const ratio = healthRatioOf(entity);
    const worldX = (check.tx + check.width / 2) * tileSize;
    const worldY = (check.ty + check.height / 2) * tileSize;

    world.removeEntity(entity);
    world.cleanupEntities();

    let yard = entityFactory?.createBuilding
        ? entityFactory.createBuilding(yardType, worldX, worldY, ownerSide)
        : null;

    if (!yard) {
        yard = world.createEntity();
        yard.addComponent(new TransformComponent(worldX, worldY));
        yard.addComponent(new HealthComponent(yardMaxHealth));
        const comp = new BuildingComponent(yardType, faction, 0, ownerSide, ownerTeam, ownerColorIndex);
        comp.isHeadquarters = true;
        yard.addComponent(comp);
        yard.addComponent(new SelectableComponent(5));
        yard.addComponent(new CommandComponent());
        world.refreshEntity(yard);
    }

    const yardBuilding = yard.getComponent(BuildingComponent);
    yardBuilding.faction = faction;
    yardBuilding.playerId = ownerSide;
    yardBuilding.team = ownerTeam;
    yardBuilding.colorIndex = ownerColorIndex;
    yardBuilding.wasPlayerControlled = wasPlayerControlled;
    yardBuilding.tileX = check.tx;
    yardBuilding.tileY = check.ty;
    yardBuilding.tileWidth = check.width;
    yardBuilding.tileHeight = check.height;
    yardBuilding.footprintWidth = check.width * tileSize;
    yardBuilding.footprintHeight = check.height * tileSize;
    yardBuilding.canPackUp = true;
    yardBuilding.packedUnitType = packedUnitType;
    yardBuilding.isProducing = false;

    const yardHealth = yard.getComponent(HealthComponent);
    if (yardHealth) {
        yardHealth.currentHealth = Math.max(1, Math.round(ratio * yardHealth.maxHealth));
        yardHealth.isDead = false;
    }

    tileMap.setBuildingOccupancy(yard.id, check.tx, check.ty, check.width, check.height);

    const event = {
        type: "mcv:deployed",
        faction,
        playerId: ownerSide,
        oldEntityId,
        entityId: yard.id,
        tx: check.tx,
        ty: check.ty,
        width: check.width,
        height: check.height
    };
    if (typeof onEvent === "function") onEvent(event);

    return {
        ok: true,
        reason: DEPLOY_REASONS.OK,
        yard,
        tx: check.tx,
        ty: check.ty,
        width: check.width,
        height: check.height
    };
}

/**
 * Pack a Construction Yard (`hq`) back up into its MCV, freeing all 25 tiles
 * and preserving fractional health ratio. Refuses while producing.
 */
export function packUpYardToMcv({
    world,
    tileMap,
    entity,
    entityFactory = null,
    tileSize = tileMap?.tileSize || DEFAULT_TILE_SIZE,
    mcvMaxHealth = DEFAULT_MCV_MAX_HEALTH,
    isProducing = false,
    onEvent = null
}) {
    if (!isConstructionYardEntity(entity)) {
        return { ok: false, reason: DEPLOY_REASONS.NOT_A_YARD };
    }

    const health = entity.getComponent(HealthComponent);
    if (health && (health.isDead || health.currentHealth <= 0)) {
        return { ok: false, reason: DEPLOY_REASONS.DEAD };
    }

    const building = entity.getComponent(BuildingComponent);
    if (isProducing || building.isProducing) {
        if (typeof onEvent === "function") {
            onEvent({
                type: "yard:pack_failed",
                entityId: entity.id,
                reason: DEPLOY_REASONS.PRODUCTION_IN_PROGRESS
            });
        }
        return { ok: false, reason: DEPLOY_REASONS.PRODUCTION_IN_PROGRESS };
    }

    const transform = entity.getComponent(TransformComponent);
    const tileWidth = building.tileWidth || MCV_DEPLOY_FOOTPRINT.width;
    const tileHeight = building.tileHeight || MCV_DEPLOY_FOOTPRINT.height;
    const centerTx = Number.isInteger(building.tileX)
        ? building.tileX + Math.floor(tileWidth / 2)
        : Math.floor((transform?.x || 0) / tileSize);
    const centerTy = Number.isInteger(building.tileY)
        ? building.tileY + Math.floor(tileHeight / 2)
        : Math.floor((transform?.y || 0) / tileSize);

    const faction = building.faction;
    const ownerSide = building.playerId ?? faction;
    const ownerTeam = building.team ?? null;
    const ownerColorIndex = building.colorIndex ?? null;
    const wasPlayerControlled = Boolean(building.wasPlayerControlled);
    const unitType = building.packedUnitType || "builder";
    const oldEntityId = entity.id;
    const ratio = healthRatioOf(entity);
    const worldX = (centerTx + 0.5) * tileSize;
    const worldY = (centerTy + 0.5) * tileSize;

    tileMap.clearBuildingOccupancy(oldEntityId);
    world.removeEntity(entity);
    world.cleanupEntities();

    let mcv = entityFactory?.createUnit
        ? (wasPlayerControlled && entityFactory.createPlayerUnit
            ? entityFactory.createPlayerUnit(unitType, worldX, worldY, ownerSide)
            : entityFactory.createUnit(unitType, worldX, worldY, ownerSide))
        : null;

    if (!mcv) {
        mcv = world.createEntity();
        mcv.addComponent(new TransformComponent(worldX, worldY));
        mcv.addComponent(new VelocityComponent(0, 0, 20));
        mcv.addComponent(new HealthComponent(mcvMaxHealth));
        mcv.addComponent(new UnitComponent(unitType, faction, 0, ownerSide, ownerTeam, ownerColorIndex));
        const move = new MovementComponent();
        move.speed = 20;
        move.movementClass = "tracked";
        mcv.addComponent(move);
        mcv.addComponent(new SelectableComponent(10));
        mcv.addComponent(new CommandComponent());
        world.refreshEntity(mcv);
    }

    const mcvUnit = mcv.getComponent(UnitComponent);
    if (mcvUnit) {
        mcvUnit.faction = faction;
        mcvUnit.playerId = ownerSide;
        mcvUnit.team = ownerTeam;
        mcvUnit.colorIndex = ownerColorIndex;
        if (wasPlayerControlled) mcvUnit.playerControlled = true;
    }

    const mcvHealth = mcv.getComponent(HealthComponent);
    if (mcvHealth) {
        mcvHealth.currentHealth = Math.max(1, Math.round(ratio * mcvHealth.maxHealth));
        mcvHealth.isDead = false;
    }

    const event = {
        type: "yard:packed",
        faction,
        playerId: ownerSide,
        oldEntityId,
        entityId: mcv.id,
        unitType,
        tx: centerTx,
        ty: centerTy
    };
    if (typeof onEvent === "function") onEvent(event);

    return {
        ok: true,
        reason: DEPLOY_REASONS.OK,
        mcv,
        tx: centerTx,
        ty: centerTy
    };
}

/**
 * ECS system processing `COMMAND_TYPES.DEPLOY` commands on MCVs and
 * Construction Yards deterministically each simulation tick.
 */
export class McvDeploySystem extends System {
    constructor(worldOrOptions = null, options = {}) {
        const isOptsObj = worldOrOptions && typeof worldOrOptions === "object" && !worldOrOptions.entities;
        const world = isOptsObj ? (worldOrOptions.world || null) : worldOrOptions;
        const cfg = isOptsObj ? worldOrOptions : options;
        super(world);
        this.priority = 0.4; // Before anything moves
        this.tileMap = cfg.tileMap || null;
        this.entityFactory = cfg.entityFactory || null;
        this.pathfinding = cfg.pathfinding || null;
        this.match = cfg.match || null;
        this.onEvent = cfg.onEvent || null;
        this.sites = new Map(); // id of a waiting vehicle, as text -> the ground it waits for
    }

    update() {
        this.processCommands();
    }

    shiftPosition({ dx, dy }) {
        for (const site of this.sites.values()) {
            site.tx += dx;
            site.ty += dy;
        }
    }

    /**
     * Its own and allied units drive off the site first, and the order stays until
     * they have. False: nothing to wait for, or no use waiting.
     */
    isClearing(entity, orders, target) {
        const { tileMap, world, match } = this;
        const { tileSize } = tileMap;
        const check = canDeployMcv({ entity, tileMap, tileSize });
        if (!check.valid) return false; // the ground itself is no good
        const inTheWay = unitsOnSite(this.pathfinding?.entities ?? world.entities, entity, check, tileSize);
        if (inTheWay.length === 0) return false;

        const since = target.waitingSince ?? world.simTimeMs;
        const unitComp = entity.getComponent(UnitComponent);
        const side = unitComp.playerId ?? unitComp.faction;
        const [refusing] = unitsRefusingSite(inTheWay, side, { world, match });
        // Whoever turns up while it waits may only be passing
        const late = world.simTimeMs - since > SITE_CLEAR_TIME * 1000;
        if (late || (refusing && target.waitingSince === undefined)) {
            orders.clearCommands();
            const message = inTheWayMessage(refusing ?? inTheWay[0], side, { world, match, unitDefs: this.entityFactory?.gameData?.units });
            this.onEvent?.({ type: "mcv:deploy_failed", entityId: entity.id, reason: DEPLOY_REASONS.OCCUPIED_UNIT, message, check });
            return true;
        }
        orders.commandTarget = { ...target, waitingSince: since };
        entity.getComponent(MovementComponent)?.stop();
        const { tx, ty, width, height } = check;
        this.sites.set(String(entity.id), { tx, ty, width, height });
        reserveSites(tileMap, this.pathfinding, "deploy", this.sites);
        sendOffSite(inTheWay, side, { world, match, pathfinding: this.pathfinding });
        return true;
    }

    processCommands() {
        if (!this.world || !this.tileMap) return [];
        const results = [];
        // Snapshot entities before mutation so removeEntity/cleanupEntities stays safe
        const entities = Array.from(this.world.entities).filter((e) => e && !e.destroyed);
        const waiting = new Set();
        for (const entity of entities) {
            const cmdComp = entity.getComponent(CommandComponent);
            if (!cmdComp || cmdComp.currentCommand !== "deploy") continue;
            // Mobile mines take their own deploy orders (MobileMineSystem)
            if (!isMcvEntity(entity) && !isConstructionYardEntity(entity)) continue;
            const target = cmdComp.commandTarget || {};
            if (isMcvEntity(entity) && target.deployed !== false && this.isClearing(entity, cmdComp, target)) {
                if (cmdComp.currentCommand === "deploy") waiting.add(String(entity.id));
                continue;
            }
            cmdComp.clearCommands();

            if (isMcvEntity(entity) && target.deployed !== false) {
                results.push(deployMcvToYard({
                    world: this.world,
                    tileMap: this.tileMap,
                    entity,
                    entityFactory: this.entityFactory,
                    onEvent: this.onEvent
                }));
            } else if (isConstructionYardEntity(entity)) {
                results.push(packUpYardToMcv({
                    world: this.world,
                    tileMap: this.tileMap,
                    entity,
                    entityFactory: this.entityFactory,
                    onEvent: this.onEvent
                }));
            }
        }
        // The rest have unpacked, given up or got another order
        for (const id of [...this.sites.keys()]) if (!waiting.has(id)) this.sites.delete(id);
        reserveSites(this.tileMap, this.pathfinding, "deploy", this.sites);
        return results;
    }
}
