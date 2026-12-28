/**
 * MCV deploy into 5x5 Construction Yard and pack-up system (U10 / Q56).
 *
 * - Supports all three factions' mobile construction vehicles:
 *   `builder` (UNCC), `mcv` (NALF), and `salvage-crawler` (GEC).
 * - Validates every tile in the 5x5 footprint against bounds, buildable terrain,
 *   blocking flags, uniform elevation, building occupancy, and ground-unit
 *   occupancy (ignoring the deploying MCV itself and any overhead air units).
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
import { bodyRadius } from "../../pathfinding/Crowd.js";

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
    OCCUPIED_UNIT: "occupied-unit",
    PRODUCTION_IN_PROGRESS: "production-in-progress"
});

/** Seconds the vehicle waits for units of its own side to clear the ground before it gives up. */
export const SITE_CLEAR_TIME = 8;

/** Ground units other than `entity` that stand on the tiles of `check` (see canDeployMcv). */
export function unitsOnSite(world, entity, check, tileSize) {
    const [x0, y0] = [check.tx * tileSize, check.ty * tileSize];
    const [x1, y1] = [x0 + check.width * tileSize, y0 + check.height * tileSize];
    return Array.from(world.entities).filter((other) => {
        if (other === entity || !other.active || other.destroyed) return false;
        const movement = other.getComponent(MovementComponent);
        const at = other.getComponent(TransformComponent);
        if (!movement || !at || movement.movementClass === "air") return false;
        const dx = at.x - Math.max(x0, Math.min(x1, at.x));
        const dy = at.y - Math.max(y0, Math.min(y1, at.y));
        const radius = bodyRadius(movement, tileSize);
        return dx * dx + dy * dy < radius * radius;
    }).sort((a, b) => a.id - b.id);
}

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
 * Validate the 5x5 Construction Yard footprint centered on the MCV's tile.
 * Returns `{ valid, reason, tx, ty, centerTx, centerTy, width, height, cells }`.
 * `cells` is a `height x width` boolean grid compatible with DS12 `drawPlacementGrid`.
 */
export function canDeployMcv({
    entity,
    tileMap,
    tileSize = tileMap?.tileSize || DEFAULT_TILE_SIZE,
    footprint = MCV_DEPLOY_FOOTPRINT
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
                    else {
                        // Air units fly overhead; ignore the deploying MCV itself on ground layer
                        const occupants = tileMap.getUnitsAt(gx, gy, "ground");
                        if (occupants.some((id) => id !== entity.id)) {
                            cellReason = DEPLOY_REASONS.OCCUPIED_UNIT;
                        }
                    }
                }
            }

            if (cellReason !== DEPLOY_REASONS.OK && !firstFailure) {
                firstFailure = cellReason;
            }
            row.push(cellReason === DEPLOY_REASONS.OK);
        }
        cells.push(row);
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
    const check = canDeployMcv({ entity, tileMap, tileSize, footprint });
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

    tileMap.clearUnitOccupancy(oldEntityId);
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

    tileMap.setUnitOccupancy(mcv.id, centerTx, centerTy, "tracked");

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
        this.onEvent = cfg.onEvent || null;
    }

    update() {
        this.processCommands();
    }

    /**
     * Units of its own side drive off the site first, and the order stays until
     * they have. False: nothing to wait for, or no use waiting.
     */
    isClearing(entity, orders, target) {
        const { tileMap, world } = this;
        const { tileSize } = tileMap;
        const check = canDeployMcv({ entity, tileMap, tileSize });
        if (!check.valid) return false; // the ground itself is no good
        const inTheWay = unitsOnSite(world, entity, check, tileSize);
        if (inTheWay.length === 0) return false;

        const since = target.waitingSince ?? world.simTimeMs;
        const unitComp = entity.getComponent(UnitComponent);
        const ownerSide = unitComp.playerId ?? unitComp.faction;
        const helpless = inTheWay.some((other) => {
            const otherUnit = other.getComponent(UnitComponent);
            return !other.getComponent(VelocityComponent) || other.deployed
                || (otherUnit?.playerId ?? otherUnit?.faction) !== ownerSide;
        });
        if (helpless || world.simTimeMs - since > SITE_CLEAR_TIME * 1000) {
            orders.clearCommands();
            this.onEvent?.({ type: "mcv:deploy_failed", entityId: entity.id, reason: DEPLOY_REASONS.OCCUPIED_UNIT, check });
            return true;
        }
        orders.commandTarget = { ...target, waitingSince: since };
        entity.getComponent(MovementComponent)?.stop();
        for (const other of inTheWay) {
            const movement = other.getComponent(MovementComponent);
            if (!movement.isMoving) this.sendOff(other, movement, check, tileSize);
        }
        return true;
    }

    /** To the nearest side of the site where the unit fits. */
    sendOff(unit, movement, check, tileSize) {
        const { x, y } = unit.getComponent(TransformComponent);
        const room = bodyRadius(movement, tileSize) + tileSize / 2;
        const [x0, y0] = [check.tx * tileSize, check.ty * tileSize];
        const [x1, y1] = [x0 + check.width * tileSize, y0 + check.height * tileSize];
        const half = (movement.navWidth * tileSize) / 2 - 1;
        const fits = (spot) => {
            const from = this.tileMap.worldToTile(spot.x - half, spot.y - half);
            const to = this.tileMap.worldToTile(spot.x + half, spot.y + half);
            for (let ty = from.ty; ty <= to.ty; ty++) {
                for (let tx = from.tx; tx <= to.tx; tx++) {
                    if (!this.tileMap.isPassable(tx, ty, movement.movementClass)) return false;
                }
            }
            return true;
        };
        const away = ({ x: sx, y: sy }) => (sx - x) * (sx - x) + (sy - y) * (sy - y);
        const [spot] = [{ x: x0 - room, y }, { x: x1 + room, y }, { x, y: y0 - room }, { x, y: y1 + room }]
            .filter(fits).sort((a, b) => away(a) - away(b));
        if (spot) movement.setTarget(spot.x, spot.y);
    }

    processCommands() {
        if (!this.world || !this.tileMap) return [];
        const results = [];
        // Snapshot entities before mutation so removeEntity/cleanupEntities stays safe
        const entities = Array.from(this.world.entities).filter((e) => e && !e.destroyed);
        for (const entity of entities) {
            const cmdComp = entity.getComponent(CommandComponent);
            if (!cmdComp || cmdComp.currentCommand !== "deploy") continue;
            // Mobile mines take their own deploy orders (MobileMineSystem)
            if (!isMcvEntity(entity) && !isConstructionYardEntity(entity)) continue;
            const target = cmdComp.commandTarget || {};
            if (isMcvEntity(entity) && target.deployed !== false && this.isClearing(entity, cmdComp, target)) continue;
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
        return results;
    }
}
