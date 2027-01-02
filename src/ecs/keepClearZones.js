/**
 * Keep-clear zones and parking search for docks, waiting lines, doors, gates,
 * ramps, bridges, and mine loading spots (U45).
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { hasBuildingCapability } from "../data/capabilities.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TILE_FLAGS } from "../map/TileMap.js";
import { bodyRadius } from "../pathfinding/Crowd.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "./Component.js";
import { HarvesterComponent } from "./ResourceComponents.js";
import { placesAround } from "./building/unitExit.js";
import { FoodHarvesterComponent } from "./economy/FoodHarvesterSystem.js";
import { DEFAULT_PICKUP_RADIUS, MetalTruckComponent } from "./economy/MetalTruckSystem.js";
import { MobileMineComponent } from "./economy/MobileMineSystem.js";
import {
    DOCK_BAY_LENGTH_TILES,
    DOCK_BAY_WIDTH_TILES,
    QUEUE_SLOT_SPACING_TILES,
    computeDockGeometry
} from "./economy/RefineryDockQueue.js";
import { resolveDockApproachDir } from "./economy/haulage.js";
import { getWorldEntityPools } from "./worldPools.js";
import { navClassOf } from "../pathfinding/NavMap.js";

const ZONE_PRIORITY = Object.freeze({
    dock: 7,
    "factory-door": 6,
    gate: 5,
    bridge: 5,
    ramp: 5,
    "repair-door": 4,
    "waiting-line": 3,
    "mine-loading": 2
});

const DEFAULT_PARKING_RADIUS_TILES = 14;
const PARKING_GAP_PX = 6;
const MIN_WAIT_LINE_LENGTH_TILES = 4.5;
const WAIT_LINE_HALF_WIDTH_TILES = 1.6;

/** True for dedicated dock drop-off buildings (refineries and non-HQ drop-offs). */
export function isDedicatedDockBuilding(building) {
    if (!building || building.selling) return false;
    const isHq = Boolean(building.isHeadquarters || building.buildingType === "hq" || hasBuildingCapability(building.buildingType, "headquarters"));
    if (isHq) return false;
    return Boolean(
        building.buildingType === "refinery"
        || building.isDropoff
        || hasBuildingCapability(building.buildingType, "dropoff")
    );
}

/** True for a building that produces ground vehicles (factory). */
function isVehicleProducerBuilding(building) {
    return Boolean(
        building
        && !building.selling
        && !building.constructing
        && (building.buildingType === "factory"
            || building.isVehicleFactory
            || hasBuildingCapability(building.buildingType, "build-vehicles"))
    );
}

function isRepairBayBuilding(building) {
    return Boolean(
        building
        && !building.selling
        && !building.constructing
        && (building.buildingType === "repair"
            || building.isRepairBay
            || hasBuildingCapability(building.buildingType, "repair"))
    );
}

function isGateBuilding(building) {
    return Boolean(
        building
        && !building.selling
        && (building.isGate || (typeof building.buildingType === "string" && /gate/.test(building.buildingType)))
    );
}

function footprintTilesOfBuilding(entity, tileSize) {
    const tr = entity.getComponent(TransformComponent);
    const b = entity.getComponent(BuildingComponent);
    const width = Math.max(1, Math.round((b?.footprintWidth || tileSize) / tileSize));
    const height = Math.max(1, Math.round((b?.footprintHeight || tileSize) / tileSize));
    return {
        tx: Math.round(tr.x / tileSize - width / 2),
        ty: Math.round(tr.y / tileSize - height / 2),
        width,
        height
    };
}

/**
 * Tile rectangle of a refinery's primary dock bay (`3x2` tiles outside its approach side).
 */
export function dockRectTilesOfBuilding(entity, tileSize = DEFAULT_TILE_SIZE) {
    if (!entity || !entity.active || entity.destroyed) return null;
    const b = entity.getComponent(BuildingComponent);
    const tr = entity.getComponent(TransformComponent);
    if (!b || !tr || !isDedicatedDockBuilding(b)) return null;
    if (entity.getComponent(HealthComponent)?.isDead) return null;

    const approachDir = resolveDockApproachDir(entity, tileSize);
    const depth = approachDir === "east" || approachDir === "west"
        ? (b.footprintWidth || tileSize)
        : (b.footprintHeight || tileSize);
    const geom = computeDockGeometry({
        x: tr.x,
        y: tr.y,
        tileSize,
        approachDir,
        dockOffsetTiles: depth / 2 / tileSize,
        bayLengthTiles: DOCK_BAY_LENGTH_TILES,
        bayWidthTiles: DOCK_BAY_WIDTH_TILES
    });
    const { x, y, width, height } = geom.dockRect;
    const tx = Math.floor(x / tileSize + 0.0001);
    const ty = Math.floor(y / tileSize + 0.0001);
    const w = Math.max(1, Math.round(width / tileSize));
    const h = Math.max(1, Math.round(height / tileSize));
    return {
        tx,
        ty,
        width: w,
        height: h,
        buildingId: entity.id,
        approachDir,
        dockPoint: geom.dockPoint,
        dir: geom.dir
    };
}

function rectsOverlapTiles(a, b) {
    return a.tx < b.tx + b.width
        && a.tx + a.width > b.tx
        && a.ty < b.ty + b.height
        && a.ty + a.height > b.ty;
}

/**
 * Returns the first refinery dock tile rectangle overlapped by `footprint`, or null.
 */
export function overlappingRefineryDock(footprint, entities, tileSize = DEFAULT_TILE_SIZE) {
    if (!footprint || !entities) return null;
    for (const entity of entities) {
        const dock = dockRectTilesOfBuilding(entity, tileSize);
        if (dock && rectsOverlapTiles(footprint, dock)) return dock;
    }
    return null;
}

/** Leave a two-tile truck room to turn at the top of a quarry ramp. */
export function blocksHaulRamp(tileMap, tx, ty, width, height) {
    if (!tileMap.stripMines?.length) return false;
    for (let y = ty - 2; y < ty + height + 2; y++) {
        for (let x = tx - 2; x < tx + width + 2; x++) {
            if (tileMap.hasFlag(x, y, TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW) && tileMap.getHeight(x, y) === 0) {
                return true;
            }
        }
    }
    return false;
}

function isBlockedForGround(tileMap, tx, ty) {
    if (!tileMap.inBounds(tx, ty)) return true;
    return !tileMap.isPassable(tx, ty, "wheeled") && !tileMap.isPassable(tx, ty, "tracked");
}

function isTerrainBlockedForGround(tileMap, tx, ty) {
    if (!tileMap.inBounds(tx, ty)) return true;
    return !tileMap.isPassable(tx, ty, "wheeled", { ignoreOccupancy: true })
        && !tileMap.isPassable(tx, ty, "tracked", { ignoreOccupancy: true });
}

/**
 * True when `(tx, ty)` is ground-passable and lies inside a 1..3 tile constriction
 * between opposing cliffs, walls, or impassable terrain (a natural gateway).
 */
export function isNarrowGatewayTile(tileMap, tx, ty) {
    return Boolean(tileMap) && !isBlockedForGround(tileMap, tx, ty) && isBetweenWalls(tileMap, tx, ty);
}

/** The ground around `(tx, ty)` is a gateway, whatever stands on it. */
function isBetweenWalls(tileMap, tx, ty) {
    const findGapAlong = (dx, dy) => {
        let neg = 0;
        let pos = 0;
        for (let step = 1; step <= 2; step++) {
            if (isTerrainBlockedForGround(tileMap, tx - dx * step, ty - dy * step)) {
                neg = step;
                break;
            }
        }
        for (let step = 1; step <= 2; step++) {
            if (isTerrainBlockedForGround(tileMap, tx + dx * step, ty + dy * step)) {
                pos = step;
                break;
            }
        }
        if (neg === 0 || pos === 0) return false;
        const span = neg + pos - 1;
        return span >= 1 && span <= 3;
    };

    const ewOpen = !isTerrainBlockedForGround(tileMap, tx - 1, ty) && !isTerrainBlockedForGround(tileMap, tx + 1, ty);
    const nsOpen = !isTerrainBlockedForGround(tileMap, tx, ty - 1) && !isTerrainBlockedForGround(tileMap, tx, ty + 1);
    return (ewOpen && findGapAlong(0, 1)) || (nsOpen && findGapAlong(1, 0));
}

function makeWorldRectZone(kind, minX, minY, maxX, maxY, extra = {}) {
    return {
        kind,
        priority: ZONE_PRIORITY[kind] ?? 1,
        shape: "rect",
        minX,
        minY,
        maxX,
        maxY,
        ...extra
    };
}

function makeWorldCircleZone(kind, x, y, r, extra = {}) {
    return {
        kind,
        priority: ZONE_PRIORITY[kind] ?? 1,
        shape: "circle",
        x,
        y,
        r,
        ...extra
    };
}

function pickFrontDoor(footprint, tileMap, nav = null) {
    const candidates = placesAround(footprint, 2);
    const layer = nav ? nav.layer("tracked", 2) : null;
    for (const c of candidates) {
        if (layer && !layer.fits(c.ax, c.ay)) continue;
        if (!layer && isBlockedForGround(tileMap, c.ax, c.ay)) continue;
        return c;
    }
    return { ax: footprint.tx + Math.floor((footprint.width - 2) / 2), ay: footprint.ty + footprint.height, dx: 0, dy: 1 };
}

function pickDockInfoForZone(entity, building, queue, nav, tileSize) {
    const tr = entity.getComponent(TransformComponent);
    const approachDir = queue?.geometry?.approachDir ?? resolveDockApproachDir(entity, tileSize);
    const depth = approachDir === "east" || approachDir === "west"
        ? (building.footprintWidth || tileSize)
        : (building.footprintHeight || tileSize);
    const geom = queue?.geometry ?? computeDockGeometry({
        x: tr.x,
        y: tr.y,
        tileSize,
        approachDir,
        dockOffsetTiles: depth / 2 / tileSize,
        bayLengthTiles: DOCK_BAY_LENGTH_TILES,
        bayWidthTiles: DOCK_BAY_WIDTH_TILES,
        queueSlotSpacingTiles: QUEUE_SLOT_SPACING_TILES
    });
    if (!nav) return geom;
    const layer = nav.layer("tracked", 2);
    const ax = Math.round(geom.dockPoint.x / tileSize - 1);
    const ay = Math.round(geom.dockPoint.y / tileSize - 1);
    if (layer.fits(ax, ay)) return geom;
    const fp = footprintTilesOfBuilding(entity, tileSize);
    for (const side of placesAround(fp, 2)) {
        if (!layer.fits(side.ax, side.ay)) continue;
        const dockPoint = { x: (side.ax + 1) * tileSize, y: (side.ay + 1) * tileSize };
        const dir = { dx: side.dx, dy: side.dy };
        const isH = dir.dx !== 0;
        const w = (isH ? DOCK_BAY_LENGTH_TILES : DOCK_BAY_WIDTH_TILES) * tileSize;
        const h = (isH ? DOCK_BAY_WIDTH_TILES : DOCK_BAY_LENGTH_TILES) * tileSize;
        return {
            dockPoint,
            dir,
            dockRect: { x: dockPoint.x - w * 0.5, y: dockPoint.y - h * 0.5, width: w, height: h }
        };
    }
    return geom;
}

/**
 * Collect all active keep-clear zones for the current simulation tick.
 */
export function collectKeepClearZones({ world, tileMap = null, harvesterAISystem = null, nav = null, entities = null } = {}) {
    const rects = [];
    const circles = [];
    const tileSize = tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    const tileWidth = tileMap?.width ?? 0;
    const tileHeight = tileMap?.height ?? 0;
    const entityPool = entities ?? getWorldEntityPools(world)?.zoneOwners ?? world?.entities;

    if (entityPool) {
        for (const entity of entityPool) {
            if (!entity || !entity.active || entity.destroyed) continue;
            if (entity.getComponent(HealthComponent)?.isDead) continue;
            const tr = entity.getComponent(TransformComponent);
            if (!tr) continue;

            const mine = entity.getComponent(MobileMineComponent);
            if (mine?.unpacked) {
                circles.push(makeWorldCircleZone(
                    "mine-loading",
                    tr.x,
                    tr.y,
                    DEFAULT_PICKUP_RADIUS + tileSize * 0.35,
                    { extractorId: entity.id }
                ));
            }

            const b = entity.getComponent(BuildingComponent);
            if (!b || b.selling) continue;
            const queue = harvesterAISystem?.getDockQueue?.(entity.id) ?? null;
            const queueActive = Boolean(queue && (queue.active || queue.waiting.length > 0));
            const isDock = isDedicatedDockBuilding(b) || (b.isHeadquarters && queueActive);
            if (isDock && !b.constructing) {
                const geom = pickDockInfoForZone(entity, b, queue, nav, tileSize);
                const dr = geom.dockRect;
                rects.push(makeWorldRectZone(
                    "dock",
                    dr.x,
                    dr.y,
                    dr.x + dr.width,
                    dr.y + dr.height,
                    { ownerBuildingId: entity.id, dockPoint: geom.dockPoint, dir: geom.dir }
                ));
                const waitingLen = queue?.waiting?.length ?? 0;
                const lineTiles = Math.max(MIN_WAIT_LINE_LENGTH_TILES, (waitingLen + 1) * QUEUE_SLOT_SPACING_TILES);
                const { dx, dy } = geom.dir;
                const halfW = WAIT_LINE_HALF_WIDTH_TILES * tileSize;
                const startX = geom.dockPoint.x;
                const startY = geom.dockPoint.y;
                const endX = startX + dx * lineTiles * tileSize;
                const endY = startY + dy * lineTiles * tileSize;
                const minX = dx !== 0 ? Math.min(startX, endX) : startX - halfW;
                const maxX = dx !== 0 ? Math.max(startX, endX) : startX + halfW;
                const minY = dy !== 0 ? Math.min(startY, endY) : startY - halfW;
                const maxY = dy !== 0 ? Math.max(startY, endY) : startY + halfW;
                rects.push(makeWorldRectZone(
                    "waiting-line",
                    minX,
                    minY,
                    maxX,
                    maxY,
                    { ownerBuildingId: entity.id, dockPoint: geom.dockPoint, dir: geom.dir }
                ));
            }

            if (tileMap && isVehicleProducerBuilding(b)) {
                const fp = footprintTilesOfBuilding(entity, tileSize);
                const door = pickFrontDoor(fp, tileMap, nav);
                const isH = door.dx !== 0;
                const cx = (door.ax + 1) * tileSize;
                const cy = (door.ay + 1) * tileSize;
                const hw = (isH ? 1.0 : 1.5) * tileSize;
                const hh = (isH ? 1.5 : 1.0) * tileSize;
                rects.push(makeWorldRectZone(
                    "factory-door",
                    cx - hw,
                    cy - hh,
                    cx + hw,
                    cy + hh,
                    { ownerBuildingId: entity.id, dir: { dx: door.dx, dy: door.dy } }
                ));
            }

            if (tileMap && isRepairBayBuilding(b)) {
                const fp = footprintTilesOfBuilding(entity, tileSize);
                const bx0 = fp.tx * tileSize;
                const by0 = fp.ty * tileSize;
                const bx1 = (fp.tx + fp.width) * tileSize;
                const by1 = (fp.ty + fp.height) * tileSize;
                rects.push(makeWorldRectZone("repair-door", bx0, by0, bx1, by1, { ownerBuildingId: entity.id }));
                const door = pickFrontDoor(fp, tileMap, nav);
                const cx = (door.ax + 1) * tileSize;
                const cy = (door.ay + 1) * tileSize;
                rects.push(makeWorldRectZone(
                    "repair-door",
                    cx - 1.5 * tileSize,
                    cy - 1.5 * tileSize,
                    cx + 1.5 * tileSize,
                    cy + 1.5 * tileSize,
                    { ownerBuildingId: entity.id }
                ));
            }

            if (tileMap && isGateBuilding(b)) {
                const fp = footprintTilesOfBuilding(entity, tileSize);
                const pad = 2 * tileSize;
                rects.push(makeWorldRectZone(
                    "gate",
                    fp.tx * tileSize - pad,
                    fp.ty * tileSize - pad,
                    (fp.tx + fp.width) * tileSize + pad,
                    (fp.ty + fp.height) * tileSize + pad,
                    { ownerBuildingId: entity.id }
                ));
            }
        }
    }

    return { rects, circles, tileMap, tileSize, tileWidth, tileHeight };
}

function pointTouchesRect(x, y, pad, r) {
    return x + pad > r.minX && x - pad < r.maxX && y + pad > r.minY && y - pad < r.maxY;
}

/** What the ground alone says about each tile, by map. Worked out once per tile, as units stand on few of them. */
const groundKinds = new WeakMap();
const KINDS = [null, "bridge", "ramp", "gate"];
/** On the tile itself: counts also under a building. */
const ALWAYS = 4;
const UNKNOWN = 255;

function groundKindCode(tileMap, tx, ty) {
    let known = groundKinds.get(tileMap);
    if (!known || known.terrain !== tileMap.terrain || known.flags !== tileMap.flags
        || known.terrainVersion !== tileMap._terrainVersion || known.flagVersion !== tileMap._flagVersion) {
        const codes = known?.codes.length === tileMap.terrain.length ? known.codes : new Uint8Array(tileMap.terrain.length);
        codes.fill(UNKNOWN);
        known = {
            codes, terrain: tileMap.terrain, flags: tileMap.flags,
            terrainVersion: tileMap._terrainVersion, flagVersion: tileMap._flagVersion
        };
        groundKinds.set(tileMap, known);
    }
    const index = tileMap.index(tx, ty);
    if (known.codes[index] === UNKNOWN) known.codes[index] = readGroundKind(tileMap, tx, ty);
    return known.codes[index];
}

function readGroundKind(tileMap, tx, ty) {
    if (tileMap.getTerrain(tx, ty) === TERRAIN.BRIDGE) return 1 | ALWAYS;
    if (tileMap.hasFlag(tx, ty, TILE_FLAGS.RAMP)) return 2 | ALWAYS;
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
        if (!tileMap.inBounds(tx + dx, ty + dy)) continue;
        if (tileMap.getTerrain(tx + dx, ty + dy) === TERRAIN.BRIDGE) return 1;
        if (tileMap.hasFlag(tx + dx, ty + dy, TILE_FLAGS.RAMP)) return 2;
    }
    return isBetweenWalls(tileMap, tx, ty) ? 3 : 0;
}

function tileKeepClearKind(tileMap, tx, ty) {
    if (!tileMap || !tileMap.inBounds(tx, ty)) return null;
    if (tileMap.terrain) {
        const code = groundKindCode(tileMap, tx, ty);
        if (code === 0 || (code & ALWAYS) === 0 && isBlockedForGround(tileMap, tx, ty)) return null;
        return KINDS[code & 3];
    }
    if (tileMap.getTerrain(tx, ty) === TERRAIN.BRIDGE) return "bridge";
    if (tileMap.hasFlag(tx, ty, TILE_FLAGS.RAMP)) return "ramp";
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
            const nx = tx + dx;
            const ny = ty + dy;
            if (!tileMap.inBounds(nx, ny)) continue;
            if (tileMap.getTerrain(nx, ny) === TERRAIN.BRIDGE && !isBlockedForGround(tileMap, tx, ty)) return "bridge";
            if (tileMap.hasFlag(nx, ny, TILE_FLAGS.RAMP) && !isBlockedForGround(tileMap, tx, ty)) return "ramp";
        }
    }
    if (isNarrowGatewayTile(tileMap, tx, ty)) return "gate";
    return null;
}

/**
 * Highest-priority keep-clear zone touched by `(x, y)` with radius `bodyRad`, or null.
 */
export function zoneAtWorldPoint(zones, tileMap, x, y, bodyRad = 0) {
    if (!zones) return null;
    let best = null;
    const pad = Math.max(0, bodyRad);
    for (const r of zones.rects) {
        if (!pointTouchesRect(x, y, pad, r)) continue;
        if (!best || r.priority > best.priority) best = r;
    }
    for (const c of zones.circles) {
        const reach = c.r + pad;
        const dx = x - c.x;
        const dy = y - c.y;
        if (dx * dx + dy * dy <= reach * reach) {
            if (!best || c.priority > best.priority) best = c;
        }
    }
    const map = tileMap ?? zones.tileMap;
    if (map) {
        const ts = zones.tileSize || map.tileSize || DEFAULT_TILE_SIZE;
        const x0 = Math.floor((x - pad + 1) / ts);
        const x1 = Math.floor((x + pad - 1) / ts);
        const y0 = Math.floor((y - pad + 1) / ts);
        const y1 = Math.floor((y + pad - 1) / ts);
        for (let ty = y0; ty <= y1; ty++) {
            for (let tx = x0; tx <= x1; tx++) {
                const kind = tileKeepClearKind(map, tx, ty);
                if (!kind) continue;
                const priority = ZONE_PRIORITY[kind] ?? 1;
                if (!best || priority > best.priority) {
                    best = { kind, priority, tx, ty };
                }
            }
        }
    }
    return best;
}

/**
 * True when `entity` legitimately works inside `zone` right now (unloading/queued at
 * that dock, loading at that mine, or being repaired at that repair bay).
 */
export function unitBelongsInZone(entity, zone, { repairSystem = null } = {}) {
    if (!entity || !zone) return false;
    if (zone.kind === "dock" || zone.kind === "waiting-line") {
        const hauler = entity.getComponent(HarvesterComponent)
            ?? entity.getComponent(MetalTruckComponent)
            ?? entity.getComponent(FoodHarvesterComponent);
        if (!hauler) return false;
        if (hauler.homeRefineryId !== zone.ownerBuildingId) return false;
        return hauler.state === "unloading"
            || hauler.state === "queued_for_dock"
            || (hauler.state === "returning" && !hauler.isEmpty?.());
    }
    if (zone.kind === "mine-loading") {
        const truck = entity.getComponent(MetalTruckComponent);
        return Boolean(truck && truck.targetExtractorId === zone.extractorId && truck.state === "loading");
    }
    if (zone.kind === "repair-door") {
        const health = entity.getComponent(HealthComponent);
        if (!health || health.isDead || health.currentHealth >= health.maxHealth) return false;
        if (repairSystem?.states?.has?.(entity)) return true;
        return true;
    }
    return false;
}

/**
 * True if parking a vehicle of `navWidth` centered at `(x, y)` violates any keep-clear zone,
 * building, impassable terrain, ramp, bridge, gate, or (optionally) road.
 */
export function isForbiddenParkingSpot(zones, tileMap, x, y, navWidth = 1, { forbidRoad = true } = {}) {
    const map = tileMap ?? zones?.tileMap;
    const ts = zones?.tileSize || map?.tileSize || DEFAULT_TILE_SIZE;
    const rad = Math.max(0.4, navWidth * 0.5) * ts - 2;
    if (zones) {
        if (zoneAtWorldPoint(zones, map, x, y, rad)) return true;
    }
    if (!map) return false;
    const x0 = Math.floor((x - rad + 1) / ts);
    const x1 = Math.floor((x + rad - 1) / ts);
    const y0 = Math.floor((y - rad + 1) / ts);
    const y1 = Math.floor((y + rad - 1) / ts);
    for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
            if (!map.inBounds(tx, ty)) return true;
            if (map.getBuildingAt(tx, ty) !== 0) return true;
            const terrain = map.getTerrain(tx, ty);
            if (terrain === TERRAIN.BRIDGE) return true;
            if (forbidRoad && terrain === TERRAIN.ROAD) return true;
            if (map.hasFlag(tx, ty, TILE_FLAGS.RAMP | TILE_FLAGS.IMPASSABLE)) return true;
        }
    }
    return false;
}

/** Everybody who stands or drives on the ground, and how much room they take. */
function placesOfMovers(world, tileSize) {
    const list = [];
    for (const entity of getWorldEntityPools(world)?.movers ?? world?.entities ?? []) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const movement = entity.getComponent(MovementComponent);
        const at = entity.getComponent(TransformComponent);
        if (!movement || !at || movement.movementClass === "air" || entity.getComponent(HealthComponent)?.isDead) continue;
        list.push({ entity, movement, x: at.x, y: at.y, r: bodyRadius(movement, tileSize) });
    }
    return list;
}

/**
 * Search outward rings (`1..maxRadiusTiles`) for the nearest free, reachable parking spot
 * outside all keep-clear zones, roads, ramps, bridges, gates, and other units.
 *
 * `places` ({ list: null }) keeps where everybody is for further searches, as long as nobody moves.
 */
export function findClearParkingSpot({
    entity,
    x,
    y,
    zones,
    tileMap,
    nav = null,
    world = null,
    maxRadiusTiles = DEFAULT_PARKING_RADIUS_TILES,
    preferredDir = null,
    places = null
}) {
    const movement = entity?.getComponent?.(MovementComponent);
    if (!movement) return null;
    const map = tileMap ?? zones?.tileMap;
    const ts = map?.tileSize ?? zones?.tileSize ?? DEFAULT_TILE_SIZE;
    const size = Math.max(1, Math.ceil(movement.navWidth || 1));
    const selfRadius = bodyRadius(movement, ts);
    const layer = nav ? nav.layer(navClassOf(movement), size) : null;
    const anchor = (px) => Math.round(px / ts - size / 2);
    const startIdx = layer ? layer.nearestFit(anchor(x), anchor(y)) : -1;
    const startComp = layer && startIdx >= 0 ? layer.componentOf(startIdx) : -1;

    const taken = [];
    const everybody = places?.list ?? placesOfMovers(world, ts);
    if (places) places.list = everybody;
    const reach = (maxRadiusTiles + size + 1) * ts + selfRadius + PARKING_GAP_PX;
    const takes = (px, py, r) => {
        if (Math.abs(px - x) <= reach + r && Math.abs(py - y) <= reach + r) taken.push({ x: px, y: py, r });
    };
    for (const { entity: other, movement: om, x: ox, y: oy, r } of everybody) {
        if (other === entity) continue;
        takes(ox, oy, r);
        if (om.isMoving && om.targetX !== null && om.targetY !== null) takes(om.targetX, om.targetY, r);
    }

    const cx = anchor(x);
    const cy = anchor(y);

    const tr = entity.getComponent(TransformComponent);
    const useDir = Boolean(preferredDir && (preferredDir.dx || preferredDir.dy));
    const hasHeading = useDir || Boolean(tr && (movement.turnRate || 0) > 0);
    const hx = useDir ? preferredDir.dx : (hasHeading ? Math.cos(tr.rotation) : 1);
    const hy = useDir ? preferredDir.dy : (hasHeading ? Math.sin(tr.rotation) : 0);
    const rearPenaltySq = useDir ? (3 * ts) * (3 * ts) : (hasHeading ? (1.5 * ts) * (1.5 * ts) : 0);

    for (const forbidRoad of [true, false]) {
        let best = null;
        let bestCost = Infinity;
        for (let r = 1; r <= maxRadiusTiles; r++) {
            const minPossible = Math.max(0, r - 1) * ts;
            if (best && minPossible * minPossible >= bestCost) break;
            for (let ay = cy - r; ay <= cy + r; ay++) {
                const wholeRow = ay === cy - r || ay === cy + r;
                for (let ax = cx - r; ax <= cx + r; ax += wholeRow ? 1 : 2 * r) {
                    if (map && (!map.inBounds(ax, ay) || !map.inBounds(ax + size - 1, ay + size - 1))) continue;
                    if (layer) {
                        if (!layer.fits(ax, ay)) continue;
                        if (startComp >= 0 && layer.componentOf(ay * layer.mapWidth + ax) !== startComp) continue;
                    } else if (map) {
                        let ok = true;
                        for (let dy = 0; dy < size && ok; dy++) {
                            for (let dx = 0; dx < size && ok; dx++) {
                                if (!map.isPassable(ax + dx, ay + dy, movement.movementClass)) ok = false;
                            }
                        }
                        if (!ok) continue;
                    }
                    const sx = (ax + size / 2) * ts;
                    const sy = (ay + size / 2) * ts;
                    const dxSpot = sx - x;
                    const dySpot = sy - y;
                    const distSq = dxSpot * dxSpot + dySpot * dySpot;
                    const behind = hasHeading && (dxSpot * hx + dySpot * hy) < 0;
                    const cost = distSq + (behind ? rearPenaltySq : 0);
                    if (cost >= bestCost) continue;
                    if (isForbiddenParkingSpot(zones, map, sx, sy, size, { forbidRoad })) continue;
                    const overlaps = taken.some((o) => {
                        const dx = o.x - sx;
                        const dy = o.y - sy;
                        const minD = o.r + selfRadius + PARKING_GAP_PX;
                        return dx * dx + dy * dy < minD * minD;
                    });
                    if (overlaps) continue;
                    best = { x: sx, y: sy };
                    bestCost = cost;
                }
            }
        }
        if (best) return best;
    }

    return null;
}

/**
 * Expose human-readable label for a keep-clear zone kind.
 */
export function describeKeepClearZone(zone) {
    if (!zone) return "";
    const labels = {
        dock: "refinery dock",
        "waiting-line": "waiting line",
        "factory-door": "factory door",
        "repair-door": "repair bay door",
        gate: "gate",
        ramp: "ramp",
        bridge: "bridge",
        "mine-loading": "mine loading place"
    };
    return labels[zone.kind] || zone.kind;
}

export function isGroundVehicle(entity) {
    const move = entity?.getComponent?.(MovementComponent);
    const unit = entity?.getComponent?.(UnitComponent);
    if (!move || !unit) return false;
    return move.movementClass === "wheeled" || move.movementClass === "tracked";
}
