/**
 * Per-player fog-of-war visibility grid with tile-crossing reference counting
 * (FW01, Q41).
 *
 * States match Q41:
 * - `UNEXPLORED` (0): black shroud, never seen.
 * - `EXPLORED` (1): grey fog, previously seen but currently out of sight.
 * - `VISIBLE` (2): live vision (`refCount > 0`).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import {
    anyHigherTile,
    effectiveCliffElevation,
    hasElevationData,
    hasSightLineToTile,
    isAerialSpotter,
    tileElevationOf
} from "../ecs/combat/lineOfFire.js";

export { isAerialSpotter };

export const VISIBILITY_STATE = Object.freeze({
    UNEXPLORED: 0,
    EXPLORED: 1,
    VISIBLE: 2
});

const circleCache = new Map();
/** About 1 KB each. */
const MAX_KEPT_SIGHTS = 8192;

/**
 * Cached flat integer offset list `[dx0, dy0, dx1, dy1, ...]` for all tiles
 * within Euclidean radius `radius` (`dx*dx + dy*dy <= r*r`).
 */
export function circleOffsets(radius) {
    const r = Math.max(0, Math.floor(Number(radius) || 0));
    let cached = circleCache.get(r);
    if (cached) return cached;

    const coords = [];
    const rSq = r * r;
    for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy <= rSq) {
                coords.push(dx, dy);
            }
        }
    }
    cached = new Int16Array(coords);
    circleCache.set(r, cached);
    return cached;
}

/**
 * Per-player visibility layer backed by flat typed arrays for fast updates
 * even on 256x256–1024x1024 maps.
 */
export class PlayerVisibilityLayer {
    constructor(width, height) {
        if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
            throw new Error(`Invalid visibility grid size: ${String(width)}x${String(height)}`);
        }
        this.width = width;
        this.height = height;
        const total = width * height;
        this.refCounts = new Uint16Array(total);
        this.explored = new Uint8Array(total);
        this.version = 0;
    }

    inBounds(tx, ty) {
        return tx >= 0 && tx < this.width && ty >= 0 && ty < this.height;
    }

    index(tx, ty) {
        return ty * this.width + tx;
    }

    /** Stamp an explicit flat offset list `[dx0, dy0, ...]` (`delta = +1` add, `delta = -1` remove). Returns true if any tile changed state. */
    stampOffsets(cx, cy, offsets, delta) {
        const w = this.width;
        const h = this.height;
        const refs = this.refCounts;
        const exp = this.explored;
        let stateChanged = false;

        for (let i = 0; i < offsets.length; i += 2) {
            const tx = cx + offsets[i];
            const ty = cy + offsets[i + 1];
            if (tx < 0 || tx >= w || ty < 0 || ty >= h) continue;
            const idx = ty * w + tx;
            const prev = refs[idx];
            if (delta > 0) {
                const next = Math.min(65535, prev + delta);
                refs[idx] = next;
                if (exp[idx] === 0) {
                    exp[idx] = 1;
                    stateChanged = true;
                } else if (prev === 0 && next > 0) {
                    stateChanged = true;
                }
            } else if (delta < 0 && prev > 0) {
                const next = Math.max(0, prev + delta);
                refs[idx] = next;
                if (next === 0) {
                    stateChanged = true;
                }
            }
        }

        if (stateChanged) this.version++;
        return stateChanged;
    }

    /** Stamp a circle of sight (`delta = +1` add, `delta = -1` remove). Returns true if any tile changed state. */
    stampCircle(cx, cy, radius, delta) {
        return this.stampOffsets(cx, cy, circleOffsets(radius), delta);
    }

    getRefCount(tx, ty) {
        if (!this.inBounds(tx, ty)) return 0;
        return this.refCounts[this.index(tx, ty)];
    }

    isVisible(tx, ty) {
        if (!this.inBounds(tx, ty)) return false;
        return this.refCounts[this.index(tx, ty)] > 0;
    }

    isExplored(tx, ty) {
        if (!this.inBounds(tx, ty)) return false;
        return this.explored[this.index(tx, ty)] !== 0;
    }

    getState(tx, ty) {
        if (!this.inBounds(tx, ty)) return VISIBILITY_STATE.UNEXPLORED;
        const idx = this.index(tx, ty);
        if (this.refCounts[idx] > 0) return VISIBILITY_STATE.VISIBLE;
        if (this.explored[idx] !== 0) return VISIBILITY_STATE.EXPLORED;
        return VISIBILITY_STATE.UNEXPLORED;
    }

    /** Make the ground round a tile known, as from a photo: it shows, but nothing that moves there does. */
    explore(cx, cy, radius) {
        const offsets = circleOffsets(radius);
        for (let i = 0; i < offsets.length; i += 2) {
            const [tx, ty] = [cx + offsets[i], cy + offsets[i + 1]];
            if (this.inBounds(tx, ty)) this.explored[this.index(tx, ty)] = 1;
        }
        this.version++;
    }

    revealAll() {
        this.explored.fill(1);
        this.version++;
    }

    /** Resize layer preserving explored and refCount values shifted by `(shiftX, shiftY)`. */
    resize(newWidth, newHeight, shiftX = 0, shiftY = 0) {
        const nextRefs = new Uint16Array(newWidth * newHeight);
        const nextExp = new Uint8Array(newWidth * newHeight);

        for (let y = 0; y < this.height; y++) {
            const ny = y + shiftY;
            if (ny < 0 || ny >= newHeight) continue;
            for (let x = 0; x < this.width; x++) {
                const nx = x + shiftX;
                if (nx < 0 || nx >= newWidth) continue;
                const oldIdx = y * this.width + x;
                const newIdx = ny * newWidth + nx;
                nextRefs[newIdx] = this.refCounts[oldIdx];
                nextExp[newIdx] = this.explored[oldIdx];
            }
        }

        this.width = newWidth;
        this.height = newHeight;
        this.refCounts = nextRefs;
        this.explored = nextExp;
        this.version++;
    }

    serialize() {
        return {
            width: this.width,
            height: this.height,
            version: this.version,
            refCounts: Array.from(this.refCounts),
            explored: Array.from(this.explored)
        };
    }

    static deserialize(data) {
        const layer = new PlayerVisibilityLayer(data.width, data.height);
        layer.version = Number(data.version) || 0;
        layer.refCounts.set(data.refCounts);
        layer.explored.set(data.explored);
        return layer;
    }
}

/** Levels of drop that still add sight from high ground (B39). 1 keeps the flat C16 bonus; matches read `rules.dayNight.highGroundMaxLevels`. */
export const DEFAULT_HIGH_GROUND_MAX_LEVELS = 1;

/**
 * Multi-player visibility grid managing sight sources and updating only when
 * units cross tile boundaries or change sight radius.
 */
export class VisibilityGrid {
    constructor(width, height, { tileMap = null, highGroundBonusTiles = 1, highGroundMaxLevels = DEFAULT_HIGH_GROUND_MAX_LEVELS } = {}) {
        if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
            throw new Error(`Invalid VisibilityGrid dimensions: ${String(width)}x${String(height)}`);
        }
        this.width = width;
        this.height = height;
        this.tileMap = tileMap;
        this.highGroundBonusTiles = Math.max(0, Math.floor(Number(highGroundBonusTiles) || 0));
        /** The sight bonus grows by `highGroundBonusTiles` for each level the ground drops away, up to this many levels (B39). */
        this.highGroundMaxLevels = Math.max(1, Math.floor(Number(highGroundMaxLevels) || 1));
        this.layers = new Map(); // playerId -> PlayerVisibilityLayer
        this.sources = new Map(); // entityId -> { playerId, tx, ty, radius, aerial, offsets }
        this._sightGround = null;
        this._sightFrom = new Map(); // tile and radius -> offsets, for the ground of `_sightGround`
    }

    setTileMap(tileMap) {
        this.tileMap = tileMap;
        this._sightGround = null;
    }

    _offsetsForSource(cx, cy, r, aerial) {
        if (!hasElevationData(this.tileMap) || aerial) {
            return { offsets: circleOffsets(r), custom: false };
        }
        // Columns of units drive over the same tiles, and the ground hardly ever changes
        const ground = this.tileMap.terrainHeightVersion;
        if (this._sightGround !== ground || this._sightFrom.size >= MAX_KEPT_SIGHTS) {
            this._sightGround = ground;
            this._sightFrom.clear();
        }
        const key = ground === undefined ? null : (cy * this.width + cx) * 256 + r;
        const known = key === null ? undefined : this._sightFrom.get(key);
        if (known) return { offsets: known, custom: true };
        const offsets = this._findOffsets(cx, cy, r);
        if (key !== null) this._sightFrom.set(key, offsets);
        return { offsets, custom: true };
    }

    /** The tiles in sight from (cx, cy), as offsets from it. */
    _findOffsets(cx, cy, r) {
        const obsElev = tileElevationOf(this.tileMap, cx, cy);
        const perLevel = (r > 0 && obsElev > -3) ? this.highGroundBonusTiles : 0;
        const maxR = r + perLevel * this.highGroundMaxLevels;
        const baseRSq = r * r;
        const maxRSq = maxR * maxR;
        const raw = circleOffsets(maxR);
        const coords = new Int16Array(raw.length);
        let used = 0;
        // On level ground nothing can stand in the way, so there is no line to follow to every tile
        const hasCliffs = anyHigherTile(this.tileMap, obsElev, Math.max(0, cx - maxR), Math.max(0, cy - maxR),
            Math.min(this.width - 1, cx + maxR), Math.min(this.height - 1, cy + maxR));

        for (let i = 0; i < raw.length; i += 2) {
            const dx = raw[i];
            const dy = raw[i + 1];
            const tx = cx + dx;
            const ty = cy + dy;
            if (tx < 0 || tx >= this.width || ty < 0 || ty >= this.height) continue;
            const distSq = dx * dx + dy * dy;
            if (distSq > baseRSq) {
                if (distSq > maxRSq) continue;
                // Further the lower the ground lies below the observer (B39): one bonus per level, capped
                const drop = obsElev - effectiveCliffElevation(this.tileMap, tx, ty);
                if (drop <= 0) continue;
                const reach = r + perLevel * Math.min(drop, this.highGroundMaxLevels);
                if (distSq > reach * reach) continue;
            }
            if (hasCliffs && !hasSightLineToTile(this.tileMap, cx, cy, obsElev, tx, ty)) continue;
            coords[used++] = dx;
            coords[used++] = dy;
        }

        return coords.slice(0, used);
    }

    getPlayerLayer(playerId) {
        const key = String(playerId);
        let layer = this.layers.get(key);
        if (!layer) {
            layer = new PlayerVisibilityLayer(this.width, this.height);
            this.layers.set(key, layer);
        }
        return layer;
    }

    /** Add (or replace) a vision source and stamp its sight area. */
    addSource(entityId, playerId, tx, ty, radius, options = null) {
        if (this.sources.has(entityId)) {
            this.removeSource(entityId);
        }
        const cx = Math.trunc(Number(tx) || 0);
        const cy = Math.trunc(Number(ty) || 0);
        const r = Math.max(0, Math.floor(Number(radius) || 0));
        const aerial = Boolean(options?.aerial);
        const pid = String(playerId);
        const hasExplicitOffsets = options?.offsets instanceof Int16Array;
        const { offsets, custom } = hasExplicitOffsets
            ? { offsets: options.offsets, custom: true }
            : this._offsetsForSource(cx, cy, r, aerial);
        const offsetsKey = hasExplicitOffsets ? (options.offsetsKey ?? null) : null;
        this.sources.set(entityId, {
            playerId: pid,
            tx: cx,
            ty: cy,
            radius: r,
            aerial,
            offsets: custom ? offsets : null,
            explicitOffsets: hasExplicitOffsets,
            offsetsKey
        });
        this.getPlayerLayer(pid).stampOffsets(cx, cy, offsets, 1);
    }

    /**
     * Update a source's tile coordinates / radius / aerial flag / explicit offsets.
     * Exact no-op (returns `false`) when nothing changed.
     * Stamps new area BEFORE removing old area so overlapping tiles never
     * momentarily dip to zero.
     */
    updateSource(entityId, tx, ty, radius = undefined, options = undefined) {
        const src = this.sources.get(entityId);
        if (!src) return false;
        const cx = Math.trunc(Number(tx) || 0);
        const cy = Math.trunc(Number(ty) || 0);
        const r = radius === undefined ? src.radius : Math.max(0, Math.floor(Number(radius) || 0));
        const aerial = options?.aerial === undefined ? Boolean(src.aerial) : Boolean(options.aerial);
        const hasExplicitOffsets = options?.offsets instanceof Int16Array;
        const nextKey = hasExplicitOffsets ? (options.offsetsKey ?? null) : null;

        let offsetsChanged = Boolean(src.explicitOffsets) !== hasExplicitOffsets;
        if (!offsetsChanged && hasExplicitOffsets) {
            if (nextKey !== null && src.offsetsKey !== null) {
                offsetsChanged = nextKey !== src.offsetsKey;
            } else {
                const prev = src.offsets;
                const next = options.offsets;
                if (!prev || prev.length !== next.length) {
                    offsetsChanged = true;
                } else {
                    for (let i = 0; i < next.length; i++) {
                        if (prev[i] !== next[i]) {
                            offsetsChanged = true;
                            break;
                        }
                    }
                }
            }
        }

        if (!offsetsChanged && cx === src.tx && cy === src.ty && r === src.radius && aerial === Boolean(src.aerial)) {
            return false;
        }
        const layer = this.getPlayerLayer(src.playerId);
        const { offsets: nextOffsets, custom } = hasExplicitOffsets
            ? { offsets: options.offsets, custom: true }
            : this._offsetsForSource(cx, cy, r, aerial);
        const oldOffsets = src.offsets ?? circleOffsets(src.radius);
        layer.stampOffsets(cx, cy, nextOffsets, 1);
        layer.stampOffsets(src.tx, src.ty, oldOffsets, -1);
        src.tx = cx;
        src.ty = cy;
        src.radius = r;
        src.aerial = aerial;
        src.offsets = custom ? nextOffsets : null;
        src.explicitOffsets = hasExplicitOffsets;
        src.offsetsKey = nextKey;
        return true;
    }

    /** Remove a vision source and decrement its reference counts cleanly. */
    removeSource(entityId) {
        const src = this.sources.get(entityId);
        if (!src) return false;
        const oldOffsets = src.offsets ?? circleOffsets(src.radius);
        this.getPlayerLayer(src.playerId).stampOffsets(src.tx, src.ty, oldOffsets, -1);
        this.sources.delete(entityId);
        return true;
    }

    /**
     * Sync visibility sources from live ECS entities. Adds new units/buildings,
     * updates only entities that crossed tile boundaries, and removes dead ones.
     */
    syncEntities(worldOrEntities, {
        tileSize = 48,
        defaultUnitSight = 5,
        defaultBuildingSight = 6,
        getSightRadius = null,
        tileMap = undefined
    } = {}) {
        if (tileMap !== undefined) this.tileMap = tileMap;
        const entities = worldOrEntities?.entities ?? worldOrEntities ?? [];
        const alive = new Set();
        let updatedCount = 0;

        for (const entity of entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const transform = entity.getComponent(TransformComponent);
            if (!transform) continue;

            const unit = entity.getComponent(UnitComponent);
            const building = entity.getComponent(BuildingComponent);
            const owner = unit?.playerId ?? unit?.faction ?? building?.playerId ?? building?.faction ?? null;
            if (!owner) continue;

            const tx = Math.floor(transform.x / tileSize);
            const ty = Math.floor(transform.y / tileSize);
            const radius = typeof getSightRadius === "function"
                ? getSightRadius(entity)
                : (unit ? (unit.sight ?? defaultUnitSight) : defaultBuildingSight);
            const aerial = isAerialSpotter(entity);

            alive.add(entity.id);
            const existing = this.sources.get(entity.id);
            if (!existing || existing.playerId !== String(owner)) {
                this.addSource(entity.id, owner, tx, ty, radius, { aerial });
                updatedCount++;
            } else if (this.updateSource(entity.id, tx, ty, radius, { aerial })) {
                updatedCount++;
            }
        }

        for (const entityId of Array.from(this.sources.keys())) {
            if (!alive.has(entityId)) {
                this.removeSource(entityId);
                updatedCount++;
            }
        }
        return updatedCount;
    }

    getRefCount(playerId, tx, ty) {
        return this.layers.get(String(playerId))?.getRefCount(tx, ty) ?? 0;
    }

    isTileVisible(playerId, tx, ty) {
        return this.layers.get(String(playerId))?.isVisible(tx, ty) ?? false;
    }

    isTileExplored(playerId, tx, ty) {
        return this.layers.get(String(playerId))?.isExplored(tx, ty) ?? false;
    }

    getTileState(playerId, tx, ty) {
        return this.layers.get(String(playerId))?.getState(tx, ty) ?? VISIBILITY_STATE.UNEXPLORED;
    }

    isVisibleToTeam(playerIds, tx, ty) {
        return playerIds.some((id) => this.isTileVisible(id, tx, ty));
    }

    isExploredByTeam(playerIds, tx, ty) {
        return playerIds.some((id) => this.isTileExplored(id, tx, ty));
    }

    /** Resize all player layers and shift stored sources by `(shiftX, shiftY)`. */
    resize(newWidth, newHeight, shiftX = 0, shiftY = 0) {
        this._sightGround = null;
        this.width = newWidth;
        this.height = newHeight;
        for (const layer of this.layers.values()) {
            layer.resize(newWidth, newHeight, shiftX, shiftY);
        }
        for (const src of this.sources.values()) {
            src.tx += shiftX;
            src.ty += shiftY;
        }
    }

    serialize() {
        const layers = {};
        for (const [playerId, layer] of this.layers.entries()) {
            layers[playerId] = layer.serialize();
        }
        const sources = Array.from(this.sources.entries()).map(([id, src]) => [id, {
            playerId: src.playerId,
            tx: src.tx,
            ty: src.ty,
            radius: src.radius,
            aerial: Boolean(src.aerial),
            offsets: src.offsets ? Array.from(src.offsets) : null
        }]);
        return {
            width: this.width,
            height: this.height,
            highGroundBonusTiles: this.highGroundBonusTiles,
            highGroundMaxLevels: this.highGroundMaxLevels,
            layers,
            sources
        };
    }

    static deserialize(data) {
        const grid = new VisibilityGrid(data.width, data.height, {
            highGroundBonusTiles: data.highGroundBonusTiles ?? 1,
            highGroundMaxLevels: data.highGroundMaxLevels ?? DEFAULT_HIGH_GROUND_MAX_LEVELS
        });
        for (const [playerId, layerData] of Object.entries(data.layers || {})) {
            grid.layers.set(playerId, PlayerVisibilityLayer.deserialize(layerData));
        }
        for (const [id, src] of data.sources || []) {
            grid.sources.set(id, {
                playerId: src.playerId,
                tx: src.tx,
                ty: src.ty,
                radius: src.radius,
                aerial: Boolean(src.aerial),
                offsets: Array.isArray(src.offsets) ? new Int16Array(src.offsets) : null
            });
        }
        return grid;
    }
}
