/**
 * Tile map model with terrain types, elevation/cliffs, passability layers per
 * movement class, and building/unit occupancy tracking (M01 / DS15).
 *
 * Pure deterministic data model: no DOM, PIXI, wall-clock timers, or
 * Math.random. Biomes (temperate, desert, winter) change visuals only and never
 * alter passability or movement speed.
 */

import { MapShift } from "./MapShift.js";
import { GroundState } from "./GroundState.js";

export const DEFAULT_TILE_SIZE = 48;

export const BIOMES = Object.freeze(["temperate", "desert", "winter"]);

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
    RESOURCE_RICH: 8
});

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

export const OCCUPANCY_LAYERS = Object.freeze({
    infantry: "ground",
    wheeled: "ground",
    tracked: "ground",
    air: "air",
    naval: "naval"
});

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
        this.elevation = new Uint8Array(total);
        this.flags = new Uint8Array(total);

        this.buildingGrid = new Int32Array(total);
        this.buildingFootprints = new Map();

        this.unitOccupancy = {
            ground: new Map(),
            air: new Map(),
            naval: new Map()
        };
        this.unitLocations = new Map();
        this.ground = new GroundState(this);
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
        this.terrain[this.index(tx, ty)] = resolveTerrainId(terrainId);
        this.ground?.sanitizeTile(tx, ty);
        return true;
    }

    getElevation(tx, ty) {
        if (!this.inBounds(tx, ty)) return 0;
        return this.elevation[this.index(tx, ty)];
    }

    setElevation(tx, ty, level) {
        if (!this.inBounds(tx, ty)) return false;
        this.elevation[this.index(tx, ty)] = Math.max(0, Math.min(255, Math.round(level)));
        return true;
    }

    hasFlag(tx, ty, flag) {
        if (!this.inBounds(tx, ty)) return false;
        return (this.flags[this.index(tx, ty)] & flag) !== 0;
    }

    setFlag(tx, ty, flag) {
        if (!this.inBounds(tx, ty)) return false;
        this.flags[this.index(tx, ty)] |= flag;
        return true;
    }

    clearFlag(tx, ty, flag) {
        if (!this.inBounds(tx, ty)) return false;
        this.flags[this.index(tx, ty)] &= ~flag;
        return true;
    }

    isCliffEdge(ax, ay, bx, by) {
        if (!this.inBounds(ax, ay) || !this.inBounds(bx, by)) return true;
        const aIdx = this.index(ax, ay);
        const bIdx = this.index(bx, by);
        const diff = Math.abs(this.elevation[aIdx] - this.elevation[bIdx]);
        if (diff < 1) return false;
        if ((this.flags[aIdx] & TILE_FLAGS.RAMP) !== 0 || (this.flags[bIdx] & TILE_FLAGS.RAMP) !== 0) {
            return false;
        }
        if (this.terrain[aIdx] === TERRAIN.BRIDGE || this.terrain[bIdx] === TERRAIN.BRIDGE) {
            return false;
        }
        return true;
    }

    setBuildingOccupancy(entityId, tx, ty, footprintW = 1, footprintH = 1) {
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
        this.ground?.clearRect(tx, ty, footprintW, footprintH);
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
        return true;
    }

    getBuildingAt(tx, ty) {
        if (!this.inBounds(tx, ty)) return 0;
        return this.buildingGrid[this.index(tx, ty)];
    }

    setUnitOccupancy(entityId, tx, ty, movementClass = "tracked") {
        assertMovementClass(movementClass);
        this.clearUnitOccupancy(entityId);
        if (!this.inBounds(tx, ty)) return false;

        const layer = OCCUPANCY_LAYERS[movementClass];
        const idx = this.index(tx, ty);
        const bucketMap = this.unitOccupancy[layer];
        let set = bucketMap.get(idx);
        if (!set) {
            set = new Set();
            bucketMap.set(idx, set);
        }
        set.add(entityId);
        this.unitLocations.set(entityId, { layer, idx, movementClass });
        return true;
    }

    moveUnitOccupancy(entityId, newTx, newTy) {
        const existing = this.unitLocations.get(entityId);
        if (!existing) return false;
        return this.setUnitOccupancy(entityId, newTx, newTy, existing.movementClass);
    }

    clearUnitOccupancy(entityId) {
        const existing = this.unitLocations.get(entityId);
        if (!existing) return false;
        const bucketMap = this.unitOccupancy[existing.layer];
        const set = bucketMap.get(existing.idx);
        if (set) {
            set.delete(entityId);
            if (set.size === 0) bucketMap.delete(existing.idx);
        }
        this.unitLocations.delete(entityId);
        return true;
    }

    getUnitsAt(tx, ty, layer = null) {
        if (!this.inBounds(tx, ty)) return [];
        const idx = this.index(tx, ty);
        if (layer !== null) {
            const set = this.unitOccupancy[layer]?.get(idx);
            return set ? Array.from(set) : [];
        }
        const out = [];
        for (const l of ["ground", "air", "naval"]) {
            const set = this.unitOccupancy[l].get(idx);
            if (set) out.push(...set);
        }
        return out;
    }

    isOccupied(tx, ty, movementClass, { ignoreEntityId = null } = {}) {
        assertMovementClass(movementClass);
        if (!this.inBounds(tx, ty)) return true;
        const idx = this.index(tx, ty);

        // Air units fly above buildings and ground/naval units.
        if (movementClass !== "air") {
            const bId = this.buildingGrid[idx];
            if (bId !== 0 && bId !== ignoreEntityId) return true;
        }

        const layer = OCCUPANCY_LAYERS[movementClass];
        const occupants = this.unitOccupancy[layer].get(idx);
        if (!occupants || occupants.size === 0) return false;
        if (ignoreEntityId === null) return true;
        for (const id of occupants) {
            if (id !== ignoreEntityId) return true;
        }
        return false;
    }

    getMovementCost(tx, ty, movementClass) {
        assertMovementClass(movementClass);
        if (!this.inBounds(tx, ty)) return Infinity;
        const idx = this.index(tx, ty);
        if (movementClass !== "air" && (this.flags[idx] & TILE_FLAGS.IMPASSABLE) !== 0) {
            return Infinity;
        }
        const terrainId = this.terrain[idx];
        return TERRAIN_COST[movementClass][terrainId];
    }

    isPassable(tx, ty, movementClass, { ignoreOccupancy = false, ignoreEntityId = null } = {}) {
        const cost = this.getMovementCost(tx, ty, movementClass);
        if (!Number.isFinite(cost)) return false;
        if (ignoreOccupancy) return true;
        return !this.isOccupied(tx, ty, movementClass, { ignoreEntityId });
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
                && !this.isCliffEdge(fromX, fromY, fromX + dx, fromY);
            const sideBOk = this.isPassable(fromX, fromY + dy, movementClass, opts)
                && !this.isCliffEdge(fromX, fromY, fromX, fromY + dy);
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

                const elev = this.elevation[idx];
                if (expectedElevation === null) expectedElevation = elev;
                else if (elev !== expectedElevation) return false;

                if (this.buildingGrid[idx] !== 0) return false;
                const groundUnits = this.unitOccupancy.ground.get(idx);
                if (groundUnits && groundUnits.size > 0) return false;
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

        for (const name of ["terrain", "elevation", "flags"]) this[name] = shift.tiles(this[name], ground[name]);
        this.buildingGrid = shift.tiles(this.buildingGrid);
        for (const cells of this.buildingFootprints.values()) {
            for (const cell of cells) {
                cell.tx += shift.dx;
                cell.ty += shift.dy;
            }
        }
        for (const [layer, buckets] of Object.entries(this.unitOccupancy)) {
            this.unitOccupancy[layer] = new Map([...buckets].map(([idx, units]) => [shift.index(idx), units]));
        }
        for (const location of this.unitLocations.values()) location.idx = shift.index(location.idx);

        this.width = shift.width;
        this.height = shift.height;
        this.ground?.grow(shift, ground?.ground || null);
        return shift;
    }

    toJSON() {
        return {
            version: 1,
            width: this.width,
            height: this.height,
            tileSize: this.tileSize,
            biome: this.biome,
            terrain: Array.from(this.terrain),
            elevation: Array.from(this.elevation),
            flags: Array.from(this.flags)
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
        if (Array.isArray(data.elevation) && data.elevation.length === total) {
            map.elevation.set(data.elevation);
        }
        if (Array.isArray(data.flags) && data.flags.length === total) {
            map.flags.set(data.flags);
        }
        return map;
    }

    /** Build a map from the renderer's grid ({ width, height, tileSize, biome, tiles, richMask, stripMines, bolideCraters }). */
    static fromTileGrid({ width, height, tileSize, biome, tiles, richMask, stripMines, bolideCraters }) {
        const map = new TileMap({ width, height, tileSize, biome });
        map.terrain.set(tiles);
        if (richMask) {
            for (let i = 0; i < richMask.length; i++) {
                if (richMask[i]) map.flags[i] |= TILE_FLAGS.RESOURCE_RICH;
            }
        }
        if (Array.isArray(stripMines)) {
            for (const site of stripMines) {
                if (!site) continue;
                if (Array.isArray(site.pitTiles) && site.pitTiles.length > 0) {
                    for (const pt of site.pitTiles) {
                        if (map.inBounds(pt.x, pt.y)) {
                            map.flags[map.index(pt.x, pt.y)] |= TILE_FLAGS.UNBUILDABLE;
                        }
                    }
                } else if (site.pitBounds) {
                    const p = site.pitBounds;
                    for (let ty = p.y; ty < p.y + p.height; ty++) {
                        for (let tx = p.x; tx < p.x + p.width; tx++) {
                            if (map.inBounds(tx, ty)) {
                                map.flags[map.index(tx, ty)] |= TILE_FLAGS.UNBUILDABLE;
                            }
                        }
                    }
                }
                if (Array.isArray(site.rampTiles)) {
                    for (const rt of site.rampTiles) {
                        if (map.inBounds(rt.x, rt.y)) {
                            map.flags[map.index(rt.x, rt.y)] |= TILE_FLAGS.RAMP;
                        }
                    }
                }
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
                    map.elevation[idx] = 0;
                }
            }
            if (Array.isArray(crater.breachTiles)) {
                for (const t of crater.breachTiles) {
                    if (!map.inBounds(t.x, t.y)) continue;
                    map.elevation[map.index(t.x, t.y)] = 0;
                }
            }
            if (Array.isArray(crater.rimTiles)) {
                for (const t of crater.rimTiles) {
                    if (!map.inBounds(t.x, t.y)) continue;
                    map.elevation[map.index(t.x, t.y)] = t.elevation ?? rimElev;
                }
            }
            if (Array.isArray(crater.rampTiles)) {
                for (const t of crater.rampTiles) {
                    if (!map.inBounds(t.x, t.y)) continue;
                    const idx = map.index(t.x, t.y);
                    map.elevation[idx] = rimElev;
                    map.flags[idx] |= TILE_FLAGS.RAMP;
                }
            }
        }
        return map;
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
            mix(this.elevation[i]);
            mix(this.flags[i]);
            mix(this.buildingGrid[i]);
        }
        const sortedUnits = Array.from(this.unitLocations.entries()).sort((a, b) => a[0] - b[0]);
        for (const [id, loc] of sortedUnits) {
            mixStr(`${id}:${loc.layer}:${loc.idx};`);
        }
        if (this.ground && this.ground.blockCount > 0) {
            mixStr(`ground:${this.ground.hash()};`);
        }
        return (h >>> 0).toString(16).padStart(8, "0");
    }
}
