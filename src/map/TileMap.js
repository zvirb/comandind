/**
 * Tile map model with terrain types, elevation/cliffs, passability layers per
 * movement class, and the ground that buildings take (M01 / DS15).
 *
 * Pure deterministic data model: no DOM, PIXI, wall-clock timers, or
 * Math.random. Biomes (temperate, desert, winter) change visuals only and never
 * alter passability or movement speed.
 */

import { MapShift } from "./MapShift.js";
import { GroundState } from "./GroundState.js";
import {
    climateInitialWetState,
    getSoftGroundSpeedMultiplier,
    getWetStepAt,
    normalizeWetState,
    stepWeatherMoisture
} from "./wetGround.js";
import { getJungleMovementCost } from "./wetlandRegion.js";
import { getBurnStage, getShellStage, isCraterWaterFilled } from "./shelledAndBurntGround.js";
import { getCrystalGroundStage } from "./crystalGround.js";
import { TRAIL_WORN_MIN, getTileTrackInfo } from "./tracksAndTrails.js";
import { WATER_DEPTH, computeWaterDepth, waterDepthAt } from "./waterDepth.js";
import {
    MAX_TERRAIN_HEIGHT,
    MIN_TERRAIN_HEIGHT,
    clampTerrainHeight,
    maxTerrainHeightLevelsForMapSize,
    migrateLegacyElevation,
    terrainHeightAt,
    terrainHeightBoundsForMapSize
} from "./terrainHeight.js";
import { planStripMineRampSteps } from "./stripMines.js";
import { buildCliffPieceLayout } from "./cliffPieceLayout.js";

export {
    MAX_TERRAIN_HEIGHT,
    MIN_TERRAIN_HEIGHT,
    WATER_DEPTH,
    clampTerrainHeight,
    computeWaterDepth,
    maxTerrainHeightLevelsForMapSize,
    migrateLegacyElevation,
    terrainHeightAt,
    terrainHeightBoundsForMapSize,
    waterDepthAt
};

export const DEFAULT_TILE_SIZE = 48;

export const BIOMES = Object.freeze(["temperate", "desert", "winter", "wetland"]);

export const TERRAIN = Object.freeze({
    WATER: 0,
    SHORE: 1,
    GROUND: 2,
    EARTH: 3,
    ROAD: 4,
    CLIFF: 5,
    TREES: 6,
    CRYSTAL: 7,
    BRIDGE: 8
});

export const TERRAIN_NAME = Object.freeze(
    Object.fromEntries(Object.entries(TERRAIN).map(([k, v]) => [v, k.toLowerCase()]))
);

export const TERRAIN_BY_ID = Object.freeze(
    Object.fromEntries(Object.entries(TERRAIN).map(([k, v]) => [k.toLowerCase(), v]))
);

export const TILE_FLAGS = Object.freeze({
    NONE: 0,
    RAMP: 1,
    IMPASSABLE: 2,
    UNBUILDABLE: 4,
    RESOURCE_RICH: 8,
    DECK: 16,
    RAMP_NS: 32,
    RAMP_EW: 64,
    CLIFF_BLOCK: 128
});
const RAMP_FLAGS = TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW;

/** Ways a map can grow, as [x, y]: 1 adds the new ground east or south, -1 west or north, 0 on both sides alike. */
export const GROW_DIRECTIONS = Object.freeze({
    north: [0, -1], northeast: [1, -1], east: [1, 0], southeast: [1, 1],
    south: [0, 1], southwest: [-1, 1], west: [-1, 0], northwest: [-1, -1]
});

export const MOVEMENT_CLASSES = Object.freeze([
    "infantry",
    "wheeled",
    "tracked",
    "air",
    "naval"
]);

const BUILDABLE_TERRAINS = new Set([TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD]);

/**
 * Movement cost multipliers per movement class and terrain id.
 * `Infinity` marks impassable terrain.
 */
export const TERRAIN_COST = Object.freeze({
    infantry: Object.freeze({
        [TERRAIN.WATER]: Infinity,
        [TERRAIN.SHORE]: 1.05,
        [TERRAIN.GROUND]: 1.0,
        [TERRAIN.EARTH]: 1.05,
        [TERRAIN.ROAD]: 0.85,
        [TERRAIN.CLIFF]: Infinity,
        [TERRAIN.TREES]: 1.3,
        [TERRAIN.CRYSTAL]: 1.15,
        [TERRAIN.BRIDGE]: 1.0
    }),
    wheeled: Object.freeze({
        [TERRAIN.WATER]: Infinity,
        [TERRAIN.SHORE]: 1.25,
        [TERRAIN.GROUND]: 1.0,
        [TERRAIN.EARTH]: 1.15,
        [TERRAIN.ROAD]: 0.75,
        [TERRAIN.CLIFF]: Infinity,
        [TERRAIN.TREES]: Infinity,
        [TERRAIN.CRYSTAL]: 1.2,
        [TERRAIN.BRIDGE]: 1.0
    }),
    tracked: Object.freeze({
        [TERRAIN.WATER]: Infinity,
        [TERRAIN.SHORE]: 1.05,
        [TERRAIN.GROUND]: 1.0,
        [TERRAIN.EARTH]: 1.1,
        [TERRAIN.ROAD]: 0.85,
        [TERRAIN.CLIFF]: Infinity,
        [TERRAIN.TREES]: Infinity,
        [TERRAIN.CRYSTAL]: 1.1,
        [TERRAIN.BRIDGE]: 1.0
    }),
    air: Object.freeze({
        [TERRAIN.WATER]: 1.0,
        [TERRAIN.SHORE]: 1.0,
        [TERRAIN.GROUND]: 1.0,
        [TERRAIN.EARTH]: 1.0,
        [TERRAIN.ROAD]: 1.0,
        [TERRAIN.CLIFF]: 1.0,
        [TERRAIN.TREES]: 1.0,
        [TERRAIN.CRYSTAL]: 1.0,
        [TERRAIN.BRIDGE]: 1.0
    }),
    naval: Object.freeze({
        [TERRAIN.WATER]: 1.0,
        [TERRAIN.SHORE]: Infinity,
        [TERRAIN.GROUND]: Infinity,
        [TERRAIN.EARTH]: Infinity,
        [TERRAIN.ROAD]: Infinity,
        [TERRAIN.CLIFF]: Infinity,
        [TERRAIN.TREES]: Infinity,
        [TERRAIN.CRYSTAL]: Infinity,
        [TERRAIN.BRIDGE]: Infinity
    }),
    amphibious: Object.freeze({
        [TERRAIN.WATER]: 1.1,
        [TERRAIN.SHORE]: 1.05,
        [TERRAIN.GROUND]: 1.0,
        [TERRAIN.EARTH]: 1.05,
        [TERRAIN.ROAD]: 0.9,
        [TERRAIN.CLIFF]: Infinity,
        [TERRAIN.TREES]: Infinity,
        [TERRAIN.CRYSTAL]: 1.15,
        [TERRAIN.BRIDGE]: 1.0
    })
});

function resolveTerrainId(terrain) {
    if (typeof terrain === "number" && terrain in TERRAIN_NAME) {
        return terrain;
    }
    if (typeof terrain === "string") {
        const key = terrain.toLowerCase();
        if (key in TERRAIN_BY_ID) return TERRAIN_BY_ID[key];
    }
    throw new Error(`Unknown terrain type: ${terrain}`);
}

function assertMovementClass(movementClass) {
    if (!(movementClass in TERRAIN_COST)) {
        throw new Error(`Unknown movement class: ${movementClass}`);
    }
}

/** The world in pixels: the size of the map, or of the largest map there can be when there is none. */
export function worldBounds(map) {
    const { width, height, tileSize } = map ?? { width: 1024, height: 1024, tileSize: DEFAULT_TILE_SIZE };
    return { x: 0, y: 0, width: width * tileSize, height: height * tileSize };
}

export class TileMap {
    constructor({
        width,
        height,
        tileSize = DEFAULT_TILE_SIZE,
        biome = "temperate",
        defaultTerrain = TERRAIN.GROUND
    } = {}) {
        if (!Number.isInteger(width) || width <= 0) {
            throw new Error(`Invalid map width: ${width}`);
        }
        if (!Number.isInteger(height) || height <= 0) {
            throw new Error(`Invalid map height: ${height}`);
        }
        if (!Number.isInteger(tileSize) || tileSize <= 0) {
            throw new Error(`Invalid tileSize: ${tileSize}`);
        }
        if (!BIOMES.includes(biome)) {
            throw new Error(`Invalid biome: ${biome}`);
        }

        const baseTerrain = resolveTerrainId(defaultTerrain);
        const total = width * height;

        this.width = width;
        this.height = height;
        this.tileSize = tileSize;
        this.biome = biome;

        this.terrain = new Uint8Array(total);
        this.terrain.fill(baseTerrain);
        this._terrainVersion = 0;
        this._flagVersion = 0;
        this._occupancyVersion = 0;
        this.terrainHeight = new Int8Array(total);
        this.flags = new Uint8Array(total);
        this.waterDepth = new Uint8Array(total);
        this._heightStatsDirty = true;
        /** NV13: 0 = clear, 1 = shallow wreck (blocks all ships), 2 = middle wreck (blocks capital ships). */
        this.shipWreckMask = new Uint8Array(total);

        this.buildingGrid = new Int32Array(total);
        this.buildingFootprints = new Map();

        this.reserved = new Map(); // owner -> Map of key -> site, see reserveSites()
        this.ground = new GroundState(this);
        this.wetState = climateInitialWetState(this.biome);
    }

    /** Backwards-compatible view over signed `terrainHeight` (M51). */
    get elevation() {
        return this.terrainHeight;
    }

    set elevation(value) {
        if (value instanceof Int8Array) {
            this.terrainHeight = value;
            this._terrainVersion++;
            this._heightStatsDirty = true;
            return;
        }
        if (ArrayBuffer.isView(value) || Array.isArray(value)) {
            this.terrainHeight = migrateLegacyElevation(value, value.length, { terrain: this.terrain });
            this._terrainVersion++;
            this._heightStatsDirty = true;
        }
    }

    /** Call it after writing into `terrain` or `flags` directly, so that nobody goes on with what it knew of them. */
    touchGround() {
        this._terrainVersion++;
        this._flagVersion++;
    }

    /** Light and sight also depend on terrain types and directional ramp flags. */
    get terrainHeightVersion() {
        return this._terrainVersion;
    }

    /** Current wet-ground step (0..4) at `(tx, ty)` (M20). */
    getWetStep(tx, ty) {
        return getWetStepAt(this, tx, ty, this.wetState);
    }

    /** Movement speed multiplier for `movementClass` at `(tx, ty)` from wet/muddy ground (M20). */
    getGroundSpeedMultiplier(tx, ty, movementClass, rules = undefined) {
        return getSoftGroundSpeedMultiplier(this, tx, ty, movementClass, rules);
    }

    /** Advance moisture from weather rain (M15 -> M20 single hook). */
    applyWeather(rainAmount, deltaSeconds, rules = undefined) {
        return stepWeatherMoisture(this, rainAmount, deltaSeconds, rules);
    }

    /** Shell crater stage (0=none, 1=churned, 2=small crater, 3=large crater) at `(tx, ty)` (M21). */
    getShellStage(tx, ty) {
        return getShellStage(this.ground ? this.ground.getShelled(tx, ty) : 0);
    }

    /** Burn/regrowth stage (0=none, 1=patchy green, 2=grey ash, 3=black char) at `(tx, ty)` (M21). */
    getBurnStage(tx, ty) {
        return getBurnStage(this.ground ? this.ground.getBurnt(tx, ty) : 0);
    }

    /** True when `(tx, ty)` is a shell crater holding standing rainwater (M21). */
    isCraterWet(tx, ty, { rainAmount = 0 } = {}) {
        return isCraterWaterFilled(this, tx, ty, { rainAmount });
    }

    /** Crystal-touched ground stage (0=none, 1=grey brittle, 2=faint veins, 3=deep blueglass) at `(tx, ty)` (M22). */
    getCrystalGroundStage(tx, ty) {
        return getCrystalGroundStage(this.ground ? this.ground.getCrystal(tx, ty) : 0);
    }

    /** Per-tile track/footprint/trail metadata for rules and U26 vigilance checks (M23). */
    getTrackInfo(tx, ty) {
        return getTileTrackInfo(this, tx, ty);
    }

    /** True when `(tx, ty)` has been worn into a bare trail (`worn >= TRAIL_WORN_MIN`, M23). */
    isWornTrail(tx, ty) {
        return Boolean(this.ground && this.ground.getWorn(tx, ty) >= TRAIL_WORN_MIN);
    }

    inBounds(tx, ty) {
        return Number.isInteger(tx) && Number.isInteger(ty)
            && tx >= 0 && tx < this.width
            && ty >= 0 && ty < this.height;
    }

    index(tx, ty) {
        return ty * this.width + tx;
    }

    worldToTile(wx, wy) {
        return {
            tx: Math.floor(wx / this.tileSize),
            ty: Math.floor(wy / this.tileSize)
        };
    }

    tileToWorld(tx, ty) {
        return {
            x: (tx + 0.5) * this.tileSize,
            y: (ty + 0.5) * this.tileSize
        };
    }

    getTerrain(tx, ty) {
        if (!this.inBounds(tx, ty)) return null;
        return this.terrain[this.index(tx, ty)];
    }

    setTerrain(tx, ty, terrainId) {
        if (!this.inBounds(tx, ty)) return false;
        const id = resolveTerrainId(terrainId);
        const idx = this.index(tx, ty);
        this.terrain[idx] = id;
        this._terrainVersion = (this._terrainVersion || 0) + 1;
        if (id !== TERRAIN.WATER) {
            this.waterDepth[idx] = WATER_DEPTH.NONE;
        } else {
            this.terrainHeight[idx] = 0;
            if (this.waterDepth[idx] === WATER_DEPTH.NONE) {
                this.waterDepth[idx] = WATER_DEPTH.SHALLOW;
            }
        }
        this._heightStatsDirty = true;
        this.ground?.sanitizeTile(tx, ty);
        return true;
    }

    getWaterDepth(tx, ty) {
        return waterDepthAt(this, tx, ty);
    }

    setWaterDepth(tx, ty, depth) {
        if (!this.inBounds(tx, ty)) return false;
        const idx = this.index(tx, ty);
        if (this.terrain[idx] !== TERRAIN.WATER) {
            this.waterDepth[idx] = WATER_DEPTH.NONE;
            return false;
        }
        const clamped = Math.max(WATER_DEPTH.SHALLOW, Math.min(WATER_DEPTH.DEEP, Math.trunc(depth)));
        this.waterDepth[idx] = clamped;
        return true;
    }

    recomputeWaterDepth(options = {}) {
        this.waterDepth = computeWaterDepth(this.terrain, this.width, this.height, options);
        return this.waterDepth;
    }

    /** NV13: 0 = clear, 1 = shallow wreck (blocks all ships), 2 = middle wreck (blocks capital ships). */
    getShipWreckBlock(tx, ty) {
        if (!this.inBounds(tx, ty)) return 0;
        return this.shipWreckMask[this.index(tx, ty)] || 0;
    }

    /** Rebuild `shipWreckMask` from active `ShipWreckComponent` objects (shallow `1` beats middle `2`). */
    rebuildShipWreckMask(wrecks = []) {
        this.shipWreckMask.fill(0);
        for (const w of wrecks) {
            if (!w || w.cleared || !Array.isArray(w.tiles)) continue;
            const lvl = w.blockLevel === 1 ? 1 : (w.blockLevel === 2 ? 2 : 0);
            if (lvl === 0) continue;
            for (const t of w.tiles) {
                if (!this.inBounds(t.tx, t.ty)) continue;
                const idx = this.index(t.tx, t.ty);
                const cur = this.shipWreckMask[idx];
                if (cur === 0 || (lvl === 1 && cur !== 1)) {
                    this.shipWreckMask[idx] = lvl;
                }
            }
        }
        return this.shipWreckMask;
    }

    /** Canonical signed land height at `(tx, ty)` (`-3..+6`, `0` on water or out of bounds, M51). */
    getHeight(tx, ty) {
        if (!this.inBounds(tx, ty)) return 0;
        return this.terrainHeight[this.index(tx, ty)];
    }

    /** Set signed land height at `(tx, ty)`. Water tiles stay at `0` (depth lives in `waterDepth`). */
    setHeight(tx, ty, level, options = undefined) {
        if (!this.inBounds(tx, ty)) return false;
        const idx = this.index(tx, ty);
        if (this.terrain[idx] === TERRAIN.WATER) {
            if (this.terrainHeight[idx] !== 0) this._terrainVersion++;
            this.terrainHeight[idx] = 0;
            this._heightStatsDirty = true;
            return false;
        }
        const next = clampTerrainHeight(
            level,
            options ? { width: this.width, height: this.height, ...options } : undefined
        );
        if (next !== this.terrainHeight[idx]) this._terrainVersion++;
        this.terrainHeight[idx] = next;
        this._heightStatsDirty = true;
        return true;
    }

    /** Allowed height span `{ maxLevels, minHeight, maxHeight }` for this map's size. */
    getHeightBounds(rules = null) {
        return terrainHeightBoundsForMapSize(this.width, this.height, rules);
    }

    /** Only internal height barriers count. Occupied tiles are handled by site clearing. */
    straddlesCliff(tx, ty, width) {
        for (let y = ty; y < ty + width; y++) {
            for (let x = tx; x < tx + width; x++) {
                if (x > tx && this.isCliffEdge(x - 1, y, x, y)) return true;
                if (y > ty && this.isCliffEdge(x, y - 1, x, y)) return true;
            }
        }
        return false;
    }

    /** Clamp every tile's signed height into this map size's allowed tier (water stays 0). */
    clampHeightsToMapSize(rules = null) {
        const { minHeight, maxHeight } = this.getHeightBounds(rules);
        const h = this.terrainHeight;
        const t = this.terrain;
        for (let i = 0; i < h.length; i++) {
            if (t[i] === TERRAIN.WATER) {
                h[i] = 0;
            } else if (h[i] < minHeight) {
                h[i] = minHeight;
            } else if (h[i] > maxHeight) {
                h[i] = maxHeight;
            }
        }
        this._terrainVersion++;
        this._heightStatsDirty = true;
    }

    getElevation(tx, ty) {
        return this.getHeight(tx, ty);
    }

    setElevation(tx, ty, level) {
        return this.setHeight(tx, ty, level);
    }

    hasFlag(tx, ty, flag) {
        if (!this.inBounds(tx, ty)) return false;
        return (this.flags[this.index(tx, ty)] & flag) !== 0;
    }

    setFlag(tx, ty, flag) {
        if (!this.inBounds(tx, ty)) return false;
        const idx = this.index(tx, ty);
        if ((~this.flags[idx] & flag & RAMP_FLAGS) !== 0) this._terrainVersion++;
        if ((~this.flags[idx] & flag) !== 0) this._flagVersion++;
        this.flags[idx] |= flag;
        return true;
    }

    clearFlag(tx, ty, flag) {
        if (!this.inBounds(tx, ty)) return false;
        const idx = this.index(tx, ty);
        if ((this.flags[idx] & flag & RAMP_FLAGS) !== 0) this._terrainVersion++;
        if ((this.flags[idx] & flag) !== 0) this._flagVersion++;
        this.flags[idx] &= ~flag;
        return true;
    }

    isCliffEdge(ax, ay, bx, by) {
        if (!this.inBounds(ax, ay) || !this.inBounds(bx, by)) return true;
        const dx = Math.abs(ax - bx);
        const dy = Math.abs(ay - by);
        if (dx === 0 && dy === 0) return false;
        if (dx === 1 && dy === 1) {
            const viaX = this.isCliffEdge(ax, ay, bx, ay) || this.isCliffEdge(bx, ay, bx, by);
            const viaY = this.isCliffEdge(ax, ay, ax, by) || this.isCliffEdge(ax, by, bx, by);
            return viaX && viaY;
        }
        if (dx + dy !== 1) return false;
        const aIdx = this.index(ax, ay);
        const bIdx = this.index(bx, by);
        const diff = Math.abs(this.terrainHeight[aIdx] - this.terrainHeight[bIdx]);
        if (diff === 0) return false;
        if (this.terrain[aIdx] === TERRAIN.BRIDGE || this.terrain[bIdx] === TERRAIN.BRIDGE) {
            return false;
        }
        if (diff > 1) return true;
        const fA = this.flags[aIdx];
        const fB = this.flags[bIdx];
        const rampA = (fA & TILE_FLAGS.RAMP) !== 0;
        const rampB = (fB & TILE_FLAGS.RAMP) !== 0;
        if (!rampA && !rampB) return true;
        const orientedMask = TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW;
        const axisBit = ax === bx ? TILE_FLAGS.RAMP_NS : TILE_FLAGS.RAMP_EW;
        const okA = (fA & orientedMask) === 0 || (fA & axisBit) !== 0;
        const okB = (fB & orientedMask) === 0 || (fB & axisBit) !== 0;
        if (rampA && !okA) return true;
        if (rampB && !okB) return true;
        return false;
    }

    setBuildingOccupancy(entityId, tx, ty, footprintW = 1, footprintH = 1, { clearGround = true } = {}) {
        this.clearBuildingOccupancy(entityId);
        const cells = [];
        for (let dy = 0; dy < footprintH; dy++) {
            for (let dx = 0; dx < footprintW; dx++) {
                const cx = tx + dx;
                const cy = ty + dy;
                if (!this.inBounds(cx, cy)) continue;
                this.buildingGrid[this.index(cx, cy)] = entityId;
                cells.push({ tx: cx, ty: cy });
            }
        }
        this.buildingFootprints.set(entityId, cells);
        this._occupancyVersion++;
        if (clearGround) this.ground?.clearRect(tx, ty, footprintW, footprintH);
        return cells;
    }

    clearBuildingOccupancy(entityId) {
        const cells = this.buildingFootprints.get(entityId);
        if (!cells) return false;
        for (const { tx, ty } of cells) {
            const idx = this.index(tx, ty);
            if (this.buildingGrid[idx] === entityId) {
                this.buildingGrid[idx] = 0;
            }
        }
        this.buildingFootprints.delete(entityId);
        this._occupancyVersion++;
        return true;
    }

    getBuildingAt(tx, ty) {
        if (!this.inBounds(tx, ty)) return 0;
        return this.buildingGrid[this.index(tx, ty)];
    }

    /**
     * Set the ground that one `owner` keeps free for buildings that wait for units to leave it:
     * `sites` maps a key to `{ tx, ty, width, height }`. Only for as long as a match runs, never saved.
     * Returns the rectangles that opened or closed.
     */
    reserveSites(owner, sites) {
        const old = this.reserved.get(owner) ?? new Map();
        const same = (a, b) => a && b && a.tx === b.tx && a.ty === b.ty && a.width === b.width && a.height === b.height;
        const changed = [];
        for (const [key, site] of old) if (!same(site, sites.get(key))) changed.push(site);
        for (const [key, site] of sites) if (!same(site, old.get(key))) changed.push(site);
        if (sites.size > 0) {
            this.reserved.set(owner, new Map([...sites].map(([key, { tx, ty, width, height }]) => [key, { tx, ty, width, height }])));
        } else {
            this.reserved.delete(owner);
        }
        if (changed.length > 0) this._occupancyVersion++;
        return changed;
    }

    /** Is this tile kept free for a building? Not counting the site with the key `except`. */
    isReserved(tx, ty, except = null) {
        for (const sites of this.reserved.values()) {
            for (const [key, site] of sites) {
                if (key !== except && tx >= site.tx && tx < site.tx + site.width && ty >= site.ty && ty < site.ty + site.height) return true;
            }
        }
        return false;
    }

    /** Taken by a building, or kept free for one. Units are not asked: they come and go (see siteClearing.js). */
    isOccupied(tx, ty, movementClass) {
        assertMovementClass(movementClass);
        if (!this.inBounds(tx, ty)) return true;
        // Air units fly above buildings
        return movementClass !== "air" && (this.buildingGrid[this.index(tx, ty)] !== 0 || this.isReserved(tx, ty));
    }

    getMovementCost(tx, ty, movementClass) {
        assertMovementClass(movementClass);
        if (!this.inBounds(tx, ty)) return Infinity;
        const idx = this.index(tx, ty);
        if (movementClass !== "air" && (this.flags[idx] & (TILE_FLAGS.IMPASSABLE | TILE_FLAGS.CLIFF_BLOCK)) !== 0) {
            return Infinity;
        }
        const terrainId = this.terrain[idx];
        const jungleCost = getJungleMovementCost(terrainId, movementClass, this.biome);
        if (jungleCost !== null) return jungleCost;
        return TERRAIN_COST[movementClass][terrainId];
    }

    isPassable(tx, ty, movementClass, { ignoreOccupancy = false } = {}) {
        const cost = this.getMovementCost(tx, ty, movementClass);
        if (!Number.isFinite(cost)) return false;
        if (ignoreOccupancy) return true;
        return !this.isOccupied(tx, ty, movementClass);
    }

    canMoveBetween(fromX, fromY, toX, toY, movementClass, opts = {}) {
        assertMovementClass(movementClass);
        if (!this.inBounds(fromX, fromY) || !this.isPassable(toX, toY, movementClass, opts)) {
            return false;
        }
        if (movementClass === "air") return true;

        const dx = toX - fromX;
        const dy = toY - fromY;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
        if (dx === 0 && dy === 0) return true;

        if (this.isCliffEdge(fromX, fromY, toX, toY)) {
            return false;
        }

        // Prevent diagonal corner-cutting across blocked or cliff-separated sides.
        if (dx !== 0 && dy !== 0) {
            const sideAOk = this.isPassable(fromX + dx, fromY, movementClass, opts)
                && !this.isCliffEdge(fromX, fromY, fromX + dx, fromY)
                && !this.isCliffEdge(fromX + dx, fromY, toX, toY);
            const sideBOk = this.isPassable(fromX, fromY + dy, movementClass, opts)
                && !this.isCliffEdge(fromX, fromY, fromX, fromY + dy)
                && !this.isCliffEdge(fromX, fromY + dy, toX, toY);
            if (!sideAOk || !sideBOk) return false;
        }

        return true;
    }

    isBuildable(tx, ty, footprintW = 1, footprintH = 1) {
        if (!Number.isInteger(footprintW) || footprintW <= 0) return false;
        if (!Number.isInteger(footprintH) || footprintH <= 0) return false;

        let expectedElevation = null;
        for (let dy = 0; dy < footprintH; dy++) {
            for (let dx = 0; dx < footprintW; dx++) {
                const cx = tx + dx;
                const cy = ty + dy;
                if (!this.inBounds(cx, cy)) return false;

                const idx = this.index(cx, cy);
                if (!BUILDABLE_TERRAINS.has(this.terrain[idx])) return false;

                const f = this.flags[idx];
                if ((f & (TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP)) !== 0) {
                    return false;
                }

                const elev = this.terrainHeight[idx];
                if (expectedElevation === null) expectedElevation = elev;
                else if (elev !== expectedElevation) return false;

                if (this.buildingGrid[idx] !== 0 || this.isReserved(cx, cy)) return false;
            }
        }
        return true;
    }

    buildPassabilityMask(movementClass, { ignoreOccupancy = false } = {}) {
        assertMovementClass(movementClass);
        const mask = new Uint8Array(this.width * this.height);
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                mask[this.index(x, y)] = this.isPassable(x, y, movementClass, { ignoreOccupancy }) ? 1 : 0;
            }
        }
        return mask;
    }

    /**
     * Double the width and the height, so the shape stays the same, and keep
     * everything on the old ground. `direction` is where the new ground goes:
     * "northeast" leaves the old map in the bottom left corner, "south" leaves
     * it at the middle of the top edge.
     *
     * `ground` is a TileMap of the new size, whose tiles under the old map are
     * not used; without it the new ground is open. Returns a MapShift; see
     * growMap() for a passable seam.
     */
    grow(direction, ground = null) {
        if (!Object.hasOwn(GROW_DIRECTIONS, direction)) throw new Error(`Unknown direction to grow a map: ${direction}`);
        const width = this.width * 2;
        const height = this.height * 2;
        if (ground === null) ground = new TileMap({ width, height, tileSize: this.tileSize });
        if (!(ground instanceof TileMap)) throw new Error(`Invalid ground to grow onto: ${ground}`);
        if (ground.tileSize !== this.tileSize) {
            throw new Error(`Ground has ${ground.tileSize} px tiles, the map ${this.tileSize} px`);
        }
        if (ground.width !== width || ground.height !== height) {
            throw new Error(`${ground.width}x${ground.height} ground does not fit: a ${this.width}x${this.height} map grows to ${width}x${height}`);
        }
        const [x, y] = GROW_DIRECTIONS[direction];
        const shift = new MapShift({
            dx: Math.floor(this.width * (1 - x) / 2),
            dy: Math.floor(this.height * (1 - y) / 2),
            tileSize: this.tileSize,
            oldWidth: this.width,
            oldHeight: this.height,
            width,
            height
        });

        for (const name of ["terrain", "terrainHeight", "flags", "waterDepth", "shipWreckMask"]) {
            this[name] = shift.tiles(this[name], ground[name]);
        }
        this._terrainVersion = (this._terrainVersion || 0) + 1;
        this._occupancyVersion = (this._occupancyVersion || 0) + 1;
        this._heightStatsDirty = true;
        this.buildingGrid = shift.tiles(this.buildingGrid);
        for (const cells of this.buildingFootprints.values()) {
            for (const cell of cells) {
                cell.tx += shift.dx;
                cell.ty += shift.dy;
            }
        }
        for (const sites of this.reserved.values()) {
            for (const site of sites.values()) {
                site.tx += shift.dx;
                site.ty += shift.dy;
            }
        }

        this.width = shift.width;
        this.height = shift.height;
        this.ground?.grow(shift, ground?.ground || null);
        return shift;
    }

    /** `raw` keeps the layers as typed arrays, copied: fast to take during a match, written out later. */
    toJSON({ raw = false } = {}) {
        const copy = (layer) => raw ? layer.slice() : Array.from(layer);
        const defWet = climateInitialWetState(this.biome);
        const hasCustomWet = Boolean(
            this.wetState && (
                Math.round(this.wetState.ambient) !== defWet.ambient
                || Boolean(this.wetState.frozen) !== defWet.frozen
                || (this.wetState.mudDryCarry || 0) !== 0
                || (this.wetState.churnCarry || 0) !== 0
            )
        );
        const heights = copy(this.terrainHeight);
        const hasWrecks = this.shipWreckMask && this.shipWreckMask.some((v) => v !== 0);
        return {
            version: 1,
            width: this.width,
            height: this.height,
            tileSize: this.tileSize,
            biome: this.biome,
            terrain: copy(this.terrain),
            terrainHeight: heights,
            elevation: heights,
            flags: copy(this.flags),
            waterDepth: copy(this.waterDepth),
            ...(hasWrecks ? { shipWreckMask: copy(this.shipWreckMask) } : {}),
            ...(hasCustomWet ? {
                wetState: {
                    ambient: this.wetState.ambient,
                    frozen: Boolean(this.wetState.frozen),
                    mudDryCarry: this.wetState.mudDryCarry || 0,
                    churnCarry: this.wetState.churnCarry || 0
                }
            } : {}),
            ...(this.acrossWaterKind ? { acrossWaterKind: this.acrossWaterKind } : {})
        };
    }

    static fromJSON(data) {
        const map = new TileMap({
            width: data.width,
            height: data.height,
            tileSize: data.tileSize ?? DEFAULT_TILE_SIZE,
            biome: data.biome ?? "temperate"
        });
        const total = map.width * map.height;
        if (!Array.isArray(data.terrain) || data.terrain.length !== total) {
            throw new Error("Invalid TileMap JSON: terrain length mismatch");
        }
        map.terrain.set(data.terrain);
        map._terrainVersion = (map._terrainVersion || 0) + 1;
        if (Array.isArray(data.terrainHeight) && data.terrainHeight.length === total) {
            map.terrainHeight.set(migrateLegacyElevation(data.terrainHeight, total));
        } else if (Array.isArray(data.elevation) && data.elevation.length === total) {
            map.terrainHeight.set(migrateLegacyElevation(data.elevation, total));
            map._migratedFromLegacyElevation = true;
        }
        if (Array.isArray(data.flags) && data.flags.length === total) {
            map.flags.set(data.flags);
        }
        if (Array.isArray(data.waterDepth) && data.waterDepth.length === total) {
            map.waterDepth.set(data.waterDepth);
        } else {
            map.recomputeWaterDepth({ addSandbanks: false });
        }
        if (Array.isArray(data.shipWreckMask) && data.shipWreckMask.length === total) {
            map.shipWreckMask.set(data.shipWreckMask);
        }
        if (data.wetState) {
            map.wetState = normalizeWetState(data.wetState, map.biome);
        }
        if (data.acrossWaterKind) {
            map.acrossWaterKind = data.acrossWaterKind;
        }
        map._heightStatsDirty = true;
        return map;
    }

    /** Build a map from the renderer's grid ({ width, height, tileSize, biome, tiles, richMask, waterDepth, terrainHeight, stripMines, bolideCraters, acrossWaterKind }). */
    static fromTileGrid({ width, height, tileSize, biome, tiles, richMask, waterDepth, terrainHeight, rampAxes, stripMines, bolideCraters, acrossWaterKind = null }) {
        const map = new TileMap({ width, height, tileSize, biome });
        if (acrossWaterKind) map.acrossWaterKind = acrossWaterKind;
        map.terrain.set(tiles);
        if (terrainHeight instanceof Int8Array && terrainHeight.length === map.terrainHeight.length) {
            map.terrainHeight.set(terrainHeight);
            for (let i = 0; i < map.terrain.length; i++) {
                if (map.terrain[i] === TERRAIN.WATER) map.terrainHeight[i] = 0;
            }
        }
        // Generated plateau ramps (M70): 1 = north-south, 2 = east-west
        if (rampAxes instanceof Uint8Array && rampAxes.length === map.flags.length) {
            for (let i = 0; i < rampAxes.length; i++) {
                if (rampAxes[i] === 1) map.flags[i] |= TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS;
                else if (rampAxes[i] === 2) map.flags[i] |= TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW;
            }
        }
        if (waterDepth instanceof Uint8Array && waterDepth.length === map.waterDepth.length) {
            map.waterDepth.set(waterDepth);
        } else {
            map.recomputeWaterDepth({ addSandbanks: false });
        }
        if (richMask) {
            for (let i = 0; i < richMask.length; i++) {
                if (richMask[i]) map.flags[i] |= TILE_FLAGS.RESOURCE_RICH;
            }
        }
        if (Array.isArray(stripMines)) {
            map.stripMines = stripMines;
            for (const site of stripMines) {
                if (site) stampStripMineOnTileMap(map, site);
            }
        }
        map.bolideCraters = Array.isArray(bolideCraters) ? bolideCraters : [];
        for (const crater of map.bolideCraters) {
            if (!crater) continue;
            const rimElev = crater.rimElevation ?? 1;
            if (Array.isArray(crater.floorTiles)) {
                for (const t of crater.floorTiles) {
                    if (!map.inBounds(t.x, t.y)) continue;
                    const idx = map.index(t.x, t.y);
                    map.flags[idx] |= TILE_FLAGS.UNBUILDABLE;
                    map.terrainHeight[idx] = 0;
                }
            }
            if (Array.isArray(crater.breachTiles)) {
                for (const t of crater.breachTiles) {
                    if (!map.inBounds(t.x, t.y)) continue;
                    map.terrainHeight[map.index(t.x, t.y)] = 0;
                }
            }
            if (Array.isArray(crater.rimTiles)) {
                for (const t of crater.rimTiles) {
                    if (!map.inBounds(t.x, t.y)) continue;
                    map.terrainHeight[map.index(t.x, t.y)] = t.elevation ?? rimElev;
                }
            }
            if (Array.isArray(crater.rampTiles)) {
                for (const t of crater.rampTiles) {
                    if (!map.inBounds(t.x, t.y)) continue;
                    const idx = map.index(t.x, t.y);
                    map.terrainHeight[idx] = rimElev;
                    map.flags[idx] |= TILE_FLAGS.RAMP;
                }
            }
        }
        map._heightStatsDirty = true;
        map.syncCliffPieces({
            stripMines: map.stripMines,
            bolideCraters: map.bolideCraters
        });
        return map;
    }

    /**
     * Build multi-tile cliff/pit piece placements from `terrainHeight` steps
     * and stamp `TILE_FLAGS.CLIFF_BLOCK` from each placed piece's canonical
     * tile table so ground-unit blocking and drawn rock always match (M52).
     * Rim `lip` tiles stay free of `UNBUILDABLE` so B39 rim-guard defences
     * (`turret`, `wall`) can still guard the edge; lower `face` / `bench` /
     * `shoulder` tiles at or below level 0 stay clear of buildings via
     * `CLIFF_BLOCK` and `evaluateHeightRules`.
     */
    syncCliffPieces({ stripMines = null, bolideCraters = null, seed = null } = {}) {
        const layout = buildCliffPieceLayout(this, {
            stripMines: stripMines ?? this.stripMines ?? [],
            bolideCraters: bolideCraters ?? this.bolideCraters ?? [],
            seed: seed ?? this.seed ?? 1
        });
        this.cliffPieceLayout = layout;
        let changed = false;
        const n = this.flags.length;
        for (let i = 0; i < n; i++) {
            const prev = this.flags[i];
            const cleared = prev & ~TILE_FLAGS.CLIFF_BLOCK;
            const next = layout.blockedTiles[i] ? (cleared | TILE_FLAGS.CLIFF_BLOCK) : cleared;
            if (next !== prev) {
                this.flags[i] = next;
                changed = true;
            }
        }
        if (changed) this._flagVersion++;
        return layout;
    }

    hash() {
        let h = 0x811c9dc5;
        const mix = (n) => {
            h ^= (n & 0xff);
            h = Math.imul(h, 0x01000193) >>> 0;
        };
        const mixStr = (s) => {
            for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i));
        };
        mixStr(`${this.width}x${this.height}:${this.tileSize}:${this.biome};`);
        for (let i = 0; i < this.terrain.length; i++) {
            mix(this.terrain[i]);
            mix(this.terrainHeight[i]);
            mix(this.flags[i]);
            mix(this.waterDepth[i]);
            mix(this.buildingGrid[i]);
        }
        if (this.ground && this.ground.blockCount > 0) {
            mixStr(`ground:${this.ground.hash()};`);
        }
        if (this.shipWreckMask) {
            let anyWreck = false;
            for (let i = 0; i < this.shipWreckMask.length; i++) {
                if (this.shipWreckMask[i] !== 0) { anyWreck = true; break; }
            }
            if (anyWreck) {
                mixStr("sw:");
                for (let i = 0; i < this.shipWreckMask.length; i++) mix(this.shipWreckMask[i]);
            }
        }
        const defWet = climateInitialWetState(this.biome);
        if (this.wetState && (Math.round(this.wetState.ambient) !== defWet.ambient || Boolean(this.wetState.frozen) !== defWet.frozen)) {
            mixStr(`wet:${Math.round(this.wetState.ambient)}:${this.wetState.frozen ? 1 : 0};`);
        }
        return (h >>> 0).toString(16).padStart(8, "0");
    }
}

/**
 * Stamp a strip-mine excavation's unbuildable flags, signed bench/floor heights
 * (`-1` bench, `-2` deep floor), and directional haul-ramp flags/grades
 * (`0 -> -1 -> -2` along `RAMP_NS` / `RAMP_EW`) onto `map` (M51).
 */
export function stampStripMineOnTileMap(map, site) {
    if (!map || !site) return;
    const bounds = typeof map.getHeightBounds === "function"
        ? map.getHeightBounds()
        : terrainHeightBoundsForMapSize(map.width, map.height);
    const benchHeight = Math.max(bounds.minHeight, -1);
    const floorHeight = Math.max(bounds.minHeight, -2);

    if (Array.isArray(site.pitTiles) && site.pitTiles.length > 0) {
        for (const pt of site.pitTiles) {
            if (!pt || !map.inBounds(pt.x, pt.y)) continue;
            const idx = map.index(pt.x, pt.y);
            map.flags[idx] |= TILE_FLAGS.UNBUILDABLE;
            if (map.terrain[idx] !== TERRAIN.WATER) {
                map.terrainHeight[idx] = (pt.depth >= 2) ? floorHeight : benchHeight;
            }
        }
    } else if (site.pitBounds) {
        const p = site.pitBounds;
        const stampDepth = Array.isArray(site.rampTiles) && site.rampTiles.length > 0;
        for (let ty = p.y; ty < p.y + p.height; ty++) {
            for (let tx = p.x; tx < p.x + p.width; tx++) {
                if (!map.inBounds(tx, ty)) continue;
                const idx = map.index(tx, ty);
                map.flags[idx] |= TILE_FLAGS.UNBUILDABLE;
                if (stampDepth && map.terrain[idx] !== TERRAIN.WATER) {
                    map.terrainHeight[idx] = benchHeight;
                }
            }
        }
    }

    const { rampByKey } = planStripMineRampSteps(site);
    if (rampByKey.size > 0) {
        for (const info of rampByKey.values()) {
            if (!map.inBounds(info.tx, info.ty)) continue;
            const idx = map.index(info.tx, info.ty);
            const axisFlag = (info.direction === "east" || info.direction === "west")
                ? TILE_FLAGS.RAMP_EW
                : TILE_FLAGS.RAMP_NS;
            map.flags[idx] |= TILE_FLAGS.RAMP | axisFlag;
            if (map.terrain[idx] !== TERRAIN.WATER) {
                if (info.stepCount >= 3) {
                    if (info.stage === 0) map.terrainHeight[idx] = 0;
                    else if (info.stage === 1) map.terrainHeight[idx] = benchHeight;
                    else map.terrainHeight[idx] = floorHeight;
                } else if (info.stepCount === 2) {
                    map.terrainHeight[idx] = info.stepIdx === 0 ? 0 : benchHeight;
                } else {
                    map.terrainHeight[idx] = benchHeight;
                }
            }
        }
    } else if (Array.isArray(site.rampTiles)) {
        const dir = site.rampDirection || "south";
        const axisFlag = (dir === "east" || dir === "west") ? TILE_FLAGS.RAMP_EW : TILE_FLAGS.RAMP_NS;
        for (const rt of site.rampTiles) {
            if (!rt || !map.inBounds(rt.x, rt.y)) continue;
            map.flags[map.index(rt.x, rt.y)] |= TILE_FLAGS.RAMP | axisFlag;
        }
    }
    map._terrainVersion++;
    map._heightStatsDirty = true;
}
