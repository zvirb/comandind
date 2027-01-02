/**
 * Pure building placement validation rules (B02, M01, DS12).
 *
 * Checks every footprint tile individually against map bounds, buildable
 * terrain, flags (`UNBUILDABLE | IMPASSABLE | RAMP`), uniform elevation,
 * existing buildings and sites that wait for units to leave. Also enforces
 * proximity to the player's own buildings. Units on the ground are not looked
 * at here, see siteClearing.js.
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { TERRAIN, TILE_FLAGS } from "../../map/TileMap.js";
import { BuildingComponent, TransformComponent } from "../Component.js";

export const DEFAULT_BUILD_RADIUS_TILES = 6;

const BUILDABLE_TERRAINS = new Set([TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD]);
const BLOCKING_FLAGS = TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP;

export const PLACEMENT_REASONS = Object.freeze({
    OK: "ok",
    OUT_OF_BOUNDS: "out-of-bounds",
    BLOCKED_TERRAIN: "blocked-terrain",
    ELEVATION_MISMATCH: "elevation-mismatch",
    OCCUPIED_BUILDING: "occupied-building",
    OCCUPIED_DOCK: "occupied-dock",
    OCCUPIED_UNIT: "occupied-unit",
    OCCUPIED_SITE: "occupied-site",
    TOO_FAR_FROM_BASE: "too-far-from-base",
    NO_WAY_FROM_BASE: "no-way-from-base",
    OTHER_BASE: "other-base",
    PIT_FLOOR: "pit-floor",
    CLIFF_RIM: "cliff-rim"
});

/** Tiles of flat ground a building keeps between itself and a sheer drop (B39, Q90). */
export const CLIFF_SETBACK_TILES = 1;

/**
 * Whether a building may stand right on a plateau rim: walls, fences and
 * defences (towers, turrets, pillboxes, anti-aircraft sites) guard the edge.
 */
export function guardsRim(buildingType, def = null) {
    if (def?.weapon || ["wall", "turret", "aa-site"].includes(def?.role)) return true;
    return /(^|-)(wall|fence|pillbox|bunker|turret)$|guard-tower$|searchlight-tower$/.test(String(buildingType || ""));
}

/**
 * What the height of the ground says about a footprint that is level and free
 * (B39, Q90): base buildings stand on level 0 or a plateau, never on a pit
 * floor (those are for mobile mines); all but rim guards keep
 * `setbackTiles` of the same level between them and a sheer drop. A drop is a
 * lower tile that is no ramp. Returns `{ reason, cells }`: `reason` OK when
 * nothing is wrong, `cells` false where a footprint tile is at fault.
 */
export function evaluateHeightRules({ tileMap, footprint, guardsRim: isGuard = false, setbackTiles = CLIFF_SETBACK_TILES }) {
    const { tx, ty, width, height } = footprint;
    const cells = Array.from({ length: height }, () => Array(width).fill(true));
    if (!tileMap) return { reason: PLACEMENT_REASONS.OK, cells };
    const level = tileMap.getElevation(tx, ty);
    if (level < 0) {
        return { reason: PLACEMENT_REASONS.PIT_FLOOR, cells: cells.map((row) => row.map(() => false)) };
    }
    if (isGuard || setbackTiles <= 0) return { reason: PLACEMENT_REASONS.OK, cells };
    // A tile of the footprint is at fault when a drop lies within `setbackTiles` of it (the setback stays level)
    const reach = setbackTiles;
    const isDrop = (x, y) => tileMap.inBounds(x, y)
        && tileMap.getElevation(x, y) < level
        && !tileMap.hasFlag(x, y, TILE_FLAGS.RAMP);
    let bad = false;
    for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
            const cx = tx + dx;
            const cy = ty + dy;
            let near = false;
            for (let oy = -reach; oy <= reach && !near; oy++) {
                for (let ox = -reach; ox <= reach; ox++) {
                    const x = cx + ox;
                    const y = cy + oy;
                    if (x >= tx && x < tx + width && y >= ty && y < ty + height) continue;
                    // Only the drop seen across the setback ring counts: Chebyshev distance to the footprint
                    const gap = Math.max(Math.max(tx - x, x - (tx + width - 1), 0), Math.max(ty - y, y - (ty + height - 1), 0));
                    if (gap > setbackTiles) continue;
                    if (Math.max(Math.abs(ox), Math.abs(oy)) > reach) continue;
                    if (isDrop(x, y)) {
                        near = true;
                        break;
                    }
                }
            }
            if (near) {
                cells[dy][dx] = false;
                bad = true;
            }
        }
    }
    return { reason: bad ? PLACEMENT_REASONS.CLIFF_RIM : PLACEMENT_REASONS.OK, cells };
}

/**
 * Evaluate a single tile `(tx, ty)` for building placement.
 * `site` is the key of the waiting site that asks: its own reservation is not in its way.
 * Returns `{ tx, ty, free, reason, elevation }`.
 */
export function evaluateTileBuildability(tileMap, tx, ty, expectedElevation = null, site = null, replaces = null) {
    if (!tileMap || !tileMap.inBounds(tx, ty)) {
        return { tx, ty, free: false, reason: PLACEMENT_REASONS.OUT_OF_BOUNDS, elevation: null };
    }

    const terrain = tileMap.getTerrain(tx, ty);
    if (!BUILDABLE_TERRAINS.has(terrain)) {
        return { tx, ty, free: false, reason: PLACEMENT_REASONS.BLOCKED_TERRAIN, elevation: tileMap.getElevation(tx, ty) };
    }

    if (tileMap.hasFlag(tx, ty, BLOCKING_FLAGS)) {
        return { tx, ty, free: false, reason: PLACEMENT_REASONS.BLOCKED_TERRAIN, elevation: tileMap.getElevation(tx, ty) };
    }

    const elevation = tileMap.getElevation(tx, ty);
    if (expectedElevation !== null && elevation !== expectedElevation) {
        return { tx, ty, free: false, reason: PLACEMENT_REASONS.ELEVATION_MISMATCH, elevation };
    }

    const building = tileMap.getBuildingAt(tx, ty);
    if (building !== 0 && !replaces?.has(building)) {
        return { tx, ty, free: false, reason: PLACEMENT_REASONS.OCCUPIED_BUILDING, elevation };
    }

    if (tileMap.isReserved(tx, ty, site)) {
        return { tx, ty, free: false, reason: PLACEMENT_REASONS.OCCUPIED_SITE, elevation };
    }

    return { tx, ty, free: true, reason: PLACEMENT_REASONS.OK, elevation };
}

/**
 * Closest-edge Euclidean distance in tiles between two tile rectangles
 * `{ tx, ty, width, height }`. Overlapping or touching rectangles return 0.
 */
export function footprintDistanceTiles(a, b) {
    const aW = Math.max(1, Number(a.width) || 1);
    const aH = Math.max(1, Number(a.height) || 1);
    const bW = Math.max(1, Number(b.width) || 1);
    const bH = Math.max(1, Number(b.height) || 1);

    const aRight = a.tx + aW;
    const aBottom = a.ty + aH;
    const bRight = b.tx + bW;
    const bBottom = b.ty + bH;

    const dx = Math.max(0, b.tx - aRight, a.tx - bRight);
    const dy = Math.max(0, b.ty - aBottom, a.ty - bBottom);
    return Math.hypot(dx, dy);
}

/**
 * True when the candidate footprint is within build radius of at least one
 * friendly building (or when `allowInitialBase` and none exist yet).
 */
export function isNearFriendlyBuilding({
    tx,
    ty,
    width = 1,
    height = 1,
    friendlyBuildings = [],
    buildRadiusTiles = DEFAULT_BUILD_RADIUS_TILES,
    allowInitialBase = false
}) {
    if (!Array.isArray(friendlyBuildings) || friendlyBuildings.length === 0) {
        return Boolean(allowInitialBase);
    }
    const candidate = { tx, ty, width, height };
    return friendlyBuildings.some((b) => {
        if (!b) return false;
        const radius = Number.isFinite(b.buildRadiusTiles)
            ? Math.max(b.buildRadiusTiles, buildRadiusTiles)
            : buildRadiusTiles;
        return footprintDistanceTiles(candidate, b) <= radius;
    });
}

/**
 * Validate a complete building footprint against terrain, occupancy, elevation,
 * and friendly base proximity. Returns a `height x width` boolean `cells` grid
 * directly compatible with DS12 `drawPlacementGrid()`.
 */
export function evaluateBuildingPlacement({
    tileMap,
    tx,
    ty,
    width = 1,
    height = 1,
    friendlyBuildings = [],
    buildRadiusTiles = DEFAULT_BUILD_RADIUS_TILES,
    allowInitialBase = false,
    site = null,
    replaces = null // ids of buildings that make room for this one
}) {
    const w = Math.max(1, Math.trunc(Number(width) || 1));
    const h = Math.max(1, Math.trunc(Number(height) || 1));
    const gx = Math.trunc(Number(tx) || 0);
    const gy = Math.trunc(Number(ty) || 0);

    const nearBase = isNearFriendlyBuilding({
        tx: gx,
        ty: gy,
        width: w,
        height: h,
        friendlyBuildings,
        buildRadiusTiles,
        allowInitialBase
    });

    let expectedElevation = null;
    const cells = [];
    const tileResults = [];
    const blockedTiles = [];
    let firstReason = PLACEMENT_REASONS.OK;

    for (let dy = 0; dy < h; dy++) {
        const row = [];
        for (let dx = 0; dx < w; dx++) {
            const cx = gx + dx;
            const cy = gy + dy;
            const result = evaluateTileBuildability(tileMap, cx, cy, expectedElevation, site, replaces);
            if (expectedElevation === null && result.elevation !== null) {
                expectedElevation = result.elevation;
            }
            tileResults.push(result);
            const cellFree = result.free && nearBase;
            row.push(cellFree);
            if (!result.free) {
                blockedTiles.push(result);
                if (firstReason === PLACEMENT_REASONS.OK) {
                    firstReason = result.reason;
                }
            }
        }
        cells.push(row);
    }

    let reason = firstReason;
    if (!nearBase && firstReason === PLACEMENT_REASONS.OK) {
        reason = PLACEMENT_REASONS.TOO_FAR_FROM_BASE;
    }

    const valid = nearBase && blockedTiles.length === 0;
    return {
        valid,
        reason: valid ? PLACEMENT_REASONS.OK : reason,
        nearBase,
        cells,
        tileResults,
        blockedTiles,
        footprint: { tx: gx, ty: gy, width: w, height: h }
    };
}

/**
 * Extract active friendly building footprints from a World or entity iterable
 * for base-proximity checks and green build-area circles.
 */
export function extractFriendlyBuildingFootprints(
    worldOrEntities,
    faction,
    tileSize = 48,
    buildingDefs = null,
    defaultBuildRadius = DEFAULT_BUILD_RADIUS_TILES
) {
    const entities = worldOrEntities?.entities ?? worldOrEntities;
    if (!entities) return [];
    const out = [];

    for (const entity of entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const b = entity.getComponent(BuildingComponent);
        const t = entity.getComponent(TransformComponent);
        if (!b || !t || (b.playerId ?? b.faction) !== faction) continue;

        const def = buildingDefs instanceof Map
            ? buildingDefs.get(b.buildingType)
            : (buildingDefs && typeof buildingDefs === "object" ? buildingDefs[b.buildingType] : null);
        // Expanded buildings store their current footprint in pixels. Uncatalogued civilian buildings may only have tile dimensions.
        const width = Number.isFinite(b.footprintWidth) && b.footprintWidth > 0
            ? Math.max(1, Math.round(b.footprintWidth / tileSize))
            : Math.max(1, Math.trunc(Number(def?.width) || Number(b.width) || 1));
        const height = Number.isFinite(b.footprintHeight) && b.footprintHeight > 0
            ? Math.max(1, Math.round(b.footprintHeight / tileSize))
            : Math.max(1, Math.trunc(Number(def?.height) || Number(b.height) || 1));
        const tx = Math.floor(t.x / tileSize - width / 2 + 0.0001);
        const ty = Math.floor(t.y / tileSize - height / 2 + 0.0001);

        out.push({
            id: entity.id,
            buildingType: b.buildingType,
            tx,
            ty,
            width,
            height,
            buildRadiusTiles: Number.isFinite(def?.buildRadiusTiles)
                ? def.buildRadiusTiles
                : (Number.isFinite(b.buildRadiusTiles) ? b.buildRadiusTiles : defaultBuildRadius)
        });
    }
    return out;
}

export {
    COAST_FACINGS,
    COAST_REASONS,
    autoCoastFacing,
    clearCoastalStructure,
    evaluateCoastalPlacement,
    isCoastalBuilding,
    markPierDeck,
    orientedFootprint
} from "./coastalPlacement.js";
