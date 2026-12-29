/**
 * Sparse per-tile persistent ground state beside `TileMap` (M19).
 *
 * Stores five independent 0..255 byte channels per tile:
 *   - wet (0): surface moisture / mud / drying
 *   - burnt (1): scorch / ash / charred vegetation
 *   - shelled (2): shell churning / craters
 *   - crystal (3): Cherenkovite ground corruption
 *   - worn (4): tracks / footprints / worn trails
 *
 * Memory stays tiny on 2048x2048 maps by allocating 32x32-tile blocks lazily
 * only when a tile becomes non-zero and pruning them when all channels return
 * to zero. Uses a flat block-pointer grid and Uint32 bitsets for allocation-free
 * O(1) lookups, canonical ascending block iteration, and dirty-tile draining.
 *
 * Terrain type itself never changes, so buildability and passability rules
 * stay untouched.
 *
 * Pure deterministic simulation module: no DOM, PIXI, wall-clock timers,
 * Math.random, or console.log.
 */

import { TERRAIN } from "./TileMap.js";

export const GROUND_BLOCK_SIZE = 32;
export const GROUND_BLOCK_TILES = GROUND_BLOCK_SIZE * GROUND_BLOCK_SIZE; // 1024
export const GROUND_BLOCK_SHIFT = 5;
export const GROUND_BLOCK_MASK = GROUND_BLOCK_SIZE - 1;
export const GROUND_CHANNELS = Object.freeze(["wet", "burnt", "shelled", "crystal", "worn"]);
export const GROUND_CHANNEL_INDEX = Object.freeze({
    wet: 0,
    burnt: 1,
    shelled: 2,
    crystal: 3,
    worn: 4
});
export const GROUND_FORMAT_VERSION = 1;

let trackStoreDeserializer = null;
export function registerTrackStoreDeserializer(fn) {
    trackStoreDeserializer = fn;
}

const CHANNEL_COUNT = GROUND_CHANNELS.length;
const BLOCK_BYTE_SIZE = CHANNEL_COUNT * GROUND_BLOCK_TILES; // 5120 bytes per allocated block
const ALL_ROWS_MASK = 0xffffffff >>> 0;

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < BASE64_ALPHABET.length; i++) {
    BASE64_LOOKUP[BASE64_ALPHABET.charCodeAt(i)] = i;
}

function encodeBase64(bytes, start = 0, length = bytes.length - start) {
    const end = start + length;
    let out = "";
    for (let i = start; i < end; i += 3) {
        const b0 = bytes[i];
        const has1 = i + 1 < end;
        const has2 = i + 2 < end;
        const b1 = has1 ? bytes[i + 1] : 0;
        const b2 = has2 ? bytes[i + 2] : 0;
        const triplet = (b0 << 16) | (b1 << 8) | b2;
        out += BASE64_ALPHABET[(triplet >> 18) & 63];
        out += BASE64_ALPHABET[(triplet >> 12) & 63];
        out += has1 ? BASE64_ALPHABET[(triplet >> 6) & 63] : "=";
        out += has2 ? BASE64_ALPHABET[triplet & 63] : "=";
    }
    return out;
}

function decodeBase64(str, target, offset = 0, maxLen = GROUND_BLOCK_TILES) {
    if (typeof str !== "string") return 0;
    let written = 0;
    let acc = 0;
    let bits = 0;
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code === 61) break; // "=" padding
        if (code >= 128) continue;
        const val = BASE64_LOOKUP[code];
        if (val < 0) continue;
        acc = (acc << 6) | val;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            if (written < maxLen) {
                target[offset + written] = (acc >> bits) & 255;
            }
            written++;
        }
    }
    return Math.min(written, maxLen);
}

function resolveChannel(channel) {
    if (typeof channel === "number") {
        if (Number.isInteger(channel) && channel >= 0 && channel < CHANNEL_COUNT) {
            return channel;
        }
        throw new Error(`Unknown ground channel index: ${channel}`);
    }
    if (typeof channel === "string" && Object.hasOwn(GROUND_CHANNEL_INDEX, channel)) {
        return GROUND_CHANNEL_INDEX[channel];
    }
    throw new Error(`Unknown ground channel: ${channel}`);
}

function clampByte(value) {
    const n = Math.round(Number(value) || 0);
    if (n <= 0) return 0;
    if (n >= 255) return 255;
    return n;
}

function normalizeDecayRates(rates, base = null) {
    const src = base
        ? { wet: base.wet || 0, burnt: base.burnt || 0, shelled: base.shelled || 0, crystal: base.crystal || 0, worn: base.worn || 0 }
        : { wet: 0, burnt: 0, shelled: 0, crystal: 0, worn: 0 };
    if (rates && typeof rates === "object") {
        for (const name of GROUND_CHANNELS) {
            if (rates[name] !== undefined) {
                src[name] = Math.max(0, Math.trunc(Number(rates[name]) || 0));
            }
        }
    }
    return src;
}

/**
 * Whether a terrain id accepts marks for the given channel index (0..4):
 * - Water, bridges, and cliffs take no marks.
 * - Roads take only burns (1) and shell marks (2).
 * - Other valid terrains take all five channels.
 */
export function canChannelMarkTerrain(terrainId, channelIndex) {
    if (terrainId === null || terrainId === undefined) return false;
    if (terrainId === TERRAIN.WATER || terrainId === TERRAIN.BRIDGE || terrainId === TERRAIN.CLIFF) {
        return false;
    }
    if (terrainId === TERRAIN.ROAD) {
        return channelIndex === GROUND_CHANNEL_INDEX.burnt || channelIndex === GROUND_CHANNEL_INDEX.shelled;
    }
    return terrainId === TERRAIN.SHORE
        || terrainId === TERRAIN.GROUND
        || terrainId === TERRAIN.EARTH
        || terrainId === TERRAIN.TREES
        || terrainId === TERRAIN.CRYSTAL;
}

function createBlock(bx, by, slot) {
    const data = new Uint8Array(BLOCK_BYTE_SIZE);
    return {
        bx,
        by,
        slot,
        data,
        words: new Uint32Array(data.buffer),
        channelCounts: new Uint16Array(CHANNEL_COUNT),
        nonZero: 0,
        dirtyRows: new Uint32Array(GROUND_BLOCK_SIZE),
        dirtyRowMask: 0
    };
}

export class GroundState {
    constructor(tileMap = null, {
        width = 0,
        height = 0,
        maxBlocksPerStep = 4,
        decayRates = null,
        attach = true
    } = {}) {
        this.tileMap = tileMap || null;
        this.maxBlocksPerStep = Math.max(1, Math.trunc(Number(maxBlocksPerStep) || 4));
        this.decayRates = normalizeDecayRates(decayRates);
        this.clearedDirtyBlocks = new Map();
        this.scanCursor = 0;
        this.namedCursors = new Map();
        this.trackStore = null;
        this._blockCount = 0;
        this._hasDirty = false;

        const w = tileMap ? tileMap.width : Math.max(0, Math.trunc(width));
        const h = tileMap ? tileMap.height : Math.max(0, Math.trunc(height));
        this._initGrid(w, h);

        if (this.tileMap && attach) {
            this.tileMap.ground = this;
        }
    }

    _initGrid(width, height) {
        this.width = width;
        this.height = height;
        this.blockCols = width > 0 ? ((width + GROUND_BLOCK_MASK) >> GROUND_BLOCK_SHIFT) : 0;
        this.blockRows = height > 0 ? ((height + GROUND_BLOCK_MASK) >> GROUND_BLOCK_SHIFT) : 0;
        this.totalBlocks = this.blockCols * this.blockRows;
        this.blockGrid = new Array(this.totalBlocks).fill(null);
        const wordCount = (this.totalBlocks + 31) >> 5;
        this.activeWords = new Uint32Array(wordCount);
        this.dirtyWords = new Uint32Array(wordCount);
        this._blockCount = 0;
        this._hasDirty = false;
        this.clearedDirtyBlocks.clear();
        this.scanCursor = 0;
        if (this.namedCursors) this.namedCursors.clear();
        else this.namedCursors = new Map();
        if (this.trackStore) this.trackStore.clearAll();
    }

    get blockCount() {
        return this._blockCount;
    }

    inBounds(tx, ty) {
        return Number.isInteger(tx) && Number.isInteger(ty)
            && tx >= 0 && tx < this.width
            && ty >= 0 && ty < this.height;
    }

    getBlock(bx, by) {
        if (bx < 0 || by < 0 || bx >= this.blockCols || by >= this.blockRows) return null;
        return this.blockGrid[by * this.blockCols + bx];
    }

    _recordClearedDirty(slot, dirtyRows, dirtyRowMask) {
        const mask = dirtyRowMask >>> 0;
        if (mask === 0) return false;
        let entry = this.clearedDirtyBlocks.get(slot);
        if (!entry) {
            entry = { rows: new Uint32Array(GROUND_BLOCK_SIZE), rowMask: 0 };
            this.clearedDirtyBlocks.set(slot, entry);
        }
        let bits = mask;
        while (bits !== 0) {
            const lowest = bits & -bits;
            const ry = 31 - Math.clz32(lowest);
            bits ^= lowest;
            entry.rows[ry] |= dirtyRows[ry];
        }
        entry.rowMask = (entry.rowMask | mask) >>> 0;
        this.dirtyWords[slot >> 5] |= (1 << (slot & 31));
        this._hasDirty = true;
        return true;
    }

    /** Mark a single tile dirty for chunk redraw without modifying channel values (M23). */
    markDirtyTile(tx, ty) {
        if (!this.inBounds(tx, ty)) return false;
        const bx = tx >> GROUND_BLOCK_SHIFT;
        const by = ty >> GROUND_BLOCK_SHIFT;
        const slot = by * this.blockCols + bx;
        const lx = tx & GROUND_BLOCK_MASK;
        const ly = ty & GROUND_BLOCK_MASK;
        const block = this.blockGrid[slot];
        if (block) {
            block.dirtyRows[ly] |= (1 << lx);
            block.dirtyRowMask = (block.dirtyRowMask | (1 << ly)) >>> 0;
        } else {
            let entry = this.clearedDirtyBlocks.get(slot);
            if (!entry) {
                entry = { rows: new Uint32Array(GROUND_BLOCK_SIZE), rowMask: 0 };
                this.clearedDirtyBlocks.set(slot, entry);
            }
            entry.rows[ly] |= (1 << lx);
            entry.rowMask = (entry.rowMask | (1 << ly)) >>> 0;
        }
        this.dirtyWords[slot >> 5] |= (1 << (slot & 31));
        this._hasDirty = true;
        return true;
    }

    _pruneBlock(block) {
        const slot = block.slot;
        this._recordClearedDirty(slot, block.dirtyRows, block.dirtyRowMask);
        this.blockGrid[slot] = null;
        this.activeWords[slot >> 5] &= ~(1 << (slot & 31));
        this._blockCount--;
    }

    _canMark(tx, ty, channelIdx) {
        if (!this.tileMap) return true;
        return canChannelMarkTerrain(this.tileMap.terrain[ty * this.width + tx], channelIdx);
    }

    _nextActiveSlot(fromSlot) {
        const words = this.activeWords;
        const wordCount = words.length;
        if (this._blockCount === 0 || wordCount === 0) return -1;

        const start = fromSlot < this.totalBlocks && fromSlot >= 0 ? fromSlot : 0;
        const startWord = start >> 5;
        const startBit = start & 31;

        let word = (words[startWord] & (ALL_ROWS_MASK << startBit)) >>> 0;
        if (word !== 0) {
            const slot = (startWord << 5) + (31 - Math.clz32(word & -word));
            if (slot < this.totalBlocks) return slot;
        }
        for (let wi = startWord + 1; wi < wordCount; wi++) {
            word = words[wi];
            if (word !== 0) {
                const slot = (wi << 5) + (31 - Math.clz32(word & -word));
                if (slot < this.totalBlocks) return slot;
            }
        }
        for (let wi = 0; wi <= startWord; wi++) {
            word = words[wi];
            if (word !== 0) {
                const slot = (wi << 5) + (31 - Math.clz32(word & -word));
                if (slot < this.totalBlocks) return slot;
            }
        }
        return -1;
    }

    /** Single-pass channel read/modify/write used by all set/add helpers. */
    _change(c, tx, ty, amount, isDelta) {
        if ((tx | 0) !== tx || (ty | 0) !== ty || tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return false;

        let canMark = true;
        if (this.tileMap) {
            const t = this.tileMap.terrain[ty * this.width + tx];
            canMark = t !== 0 && t !== 8 && t !== 5 && (t !== 4 || c === 1 || c === 2);
        }
        const bx = tx >> GROUND_BLOCK_SHIFT;
        const by = ty >> GROUND_BLOCK_SHIFT;
        const slot = by * this.blockCols + bx;
        let block = this.blockGrid[slot];

        if (!canMark && !block) return false;

        const lx = tx & GROUND_BLOCK_MASK;
        const ly = ty & GROUND_BLOCK_MASK;
        const offset = (c << 10) | (ly << GROUND_BLOCK_SHIFT) | lx;
        const prevVal = block ? block.data[offset] : 0;
        const nextVal = canMark ? clampByte(isDelta ? prevVal + amount : amount) : 0;
        if (prevVal === nextVal) return false;

        if (!block) {
            block = createBlock(bx, by, slot);
            this.blockGrid[slot] = block;
            this.activeWords[slot >> 5] |= (1 << (slot & 31));
            this._blockCount++;
        }

        block.data[offset] = nextVal;
        if (prevVal === 0) {
            block.channelCounts[c]++;
            block.nonZero++;
        } else if (nextVal === 0) {
            block.channelCounts[c]--;
            block.nonZero--;
        }

        block.dirtyRows[ly] |= (1 << lx);
        block.dirtyRowMask = (block.dirtyRowMask | (1 << ly)) >>> 0;
        this.dirtyWords[slot >> 5] |= (1 << (slot & 31));
        this._hasDirty = true;

        if (block.nonZero === 0) {
            this._pruneBlock(block);
        }
        return true;
    }

    /** Read one channel value (0..255) at tile `(tx, ty)`. */
    get(channel, tx, ty) {
        if ((tx | 0) !== tx || (ty | 0) !== ty || tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return 0;
        const c = resolveChannel(channel);
        const block = this.blockGrid[(ty >> GROUND_BLOCK_SHIFT) * this.blockCols + (tx >> GROUND_BLOCK_SHIFT)];
        if (!block || block.channelCounts[c] === 0) return 0;
        return block.data[(c << 10) | ((ty & GROUND_BLOCK_MASK) << GROUND_BLOCK_SHIFT) | (tx & GROUND_BLOCK_MASK)];
    }

    getWet(tx, ty) { return this.get(0, tx, ty); }
    getBurnt(tx, ty) { return this.get(1, tx, ty); }
    getShelled(tx, ty) { return this.get(2, tx, ty); }
    getCrystal(tx, ty) { return this.get(3, tx, ty); }
    getWorn(tx, ty) { return this.get(4, tx, ty); }

    /** Read all five ground channel values at `(tx, ty)`. */
    getTile(tx, ty) {
        if (!this.inBounds(tx, ty)) {
            return { wet: 0, burnt: 0, shelled: 0, crystal: 0, worn: 0 };
        }
        const block = this.blockGrid[(ty >> GROUND_BLOCK_SHIFT) * this.blockCols + (tx >> GROUND_BLOCK_SHIFT)];
        if (!block) {
            return { wet: 0, burnt: 0, shelled: 0, crystal: 0, worn: 0 };
        }
        const local = ((ty & GROUND_BLOCK_MASK) << GROUND_BLOCK_SHIFT) | (tx & GROUND_BLOCK_MASK);
        const data = block.data;
        return {
            wet: data[local],
            burnt: data[1024 | local],
            shelled: data[2048 | local],
            crystal: data[3072 | local],
            worn: data[4096 | local]
        };
    }

    /** True if any channel on `(tx, ty)` is non-zero. */
    hasMarks(tx, ty) {
        if ((tx | 0) !== tx || (ty | 0) !== ty || tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return false;
        const block = this.blockGrid[(ty >> GROUND_BLOCK_SHIFT) * this.blockCols + (tx >> GROUND_BLOCK_SHIFT)];
        if (!block) return false;
        const local = ((ty & GROUND_BLOCK_MASK) << GROUND_BLOCK_SHIFT) | (tx & GROUND_BLOCK_MASK);
        const data = block.data;
        return (data[local] | data[1024 | local] | data[2048 | local] | data[3072 | local] | data[4096 | local]) !== 0;
    }

    /**
     * Set one channel (0..255) on `(tx, ty)`.
     * Enforces terrain rules (`WATER`/`BRIDGE`/`CLIFF` take none; `ROAD` takes
     * `burnt` and `shelled` only). Allocates a block lazily only when setting a
     * non-zero value and prunes it when empty. Returns true if the value changed.
     */
    set(channel, tx, ty, value) {
        return this._change(resolveChannel(channel), tx, ty, value, false);
    }

    setWet(tx, ty, value) { return this._change(0, tx, ty, value, false); }
    setBurnt(tx, ty, value) { return this._change(1, tx, ty, value, false); }
    setShelled(tx, ty, value) { return this._change(2, tx, ty, value, false); }
    setCrystal(tx, ty, value) { return this._change(3, tx, ty, value, false); }
    setWorn(tx, ty, value) { return this._change(4, tx, ty, value, false); }

    add(channel, tx, ty, delta) {
        const step = Number(delta) || 0;
        if (step === 0) return false;
        return this._change(resolveChannel(channel), tx, ty, step, true);
    }

    addWet(tx, ty, delta) { return delta === 0 ? false : this._change(0, tx, ty, delta, true); }
    addBurnt(tx, ty, delta) { return delta === 0 ? false : this._change(1, tx, ty, delta, true); }
    addShelled(tx, ty, delta) { return delta === 0 ? false : this._change(2, tx, ty, delta, true); }
    addCrystal(tx, ty, delta) { return delta === 0 ? false : this._change(3, tx, ty, delta, true); }
    addWorn(tx, ty, delta) { return delta === 0 ? false : this._change(4, tx, ty, delta, true); }

    /** Clear all five channels on a single tile. Returns true if anything changed. */
    clearTile(tx, ty) {
        if ((tx | 0) !== tx || (ty | 0) !== ty || tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return false;
        const slot = (ty >> GROUND_BLOCK_SHIFT) * this.blockCols + (tx >> GROUND_BLOCK_SHIFT);
        const block = this.blockGrid[slot];
        if (this.trackStore) {
            this.trackStore.clearTileByIndex(ty * this.width + tx, tx, ty, this.tileMap?.tileSize || 48);
        }
        if (!block) return false;

        const lx = tx & GROUND_BLOCK_MASK;
        const ly = ty & GROUND_BLOCK_MASK;
        const local = (ly << GROUND_BLOCK_SHIFT) | lx;
        const data = block.data;
        let changed = false;

        for (let c = 0; c < CHANNEL_COUNT; c++) {
            const offset = (c << 10) | local;
            if (data[offset] !== 0) {
                data[offset] = 0;
                block.channelCounts[c]--;
                block.nonZero--;
                changed = true;
            }
        }
        if (!changed) return false;

        block.dirtyRows[ly] |= (1 << lx);
        block.dirtyRowMask = (block.dirtyRowMask | (1 << ly)) >>> 0;
        this.dirtyWords[slot >> 5] |= (1 << (slot & 31));
        this._hasDirty = true;
        if (block.nonZero === 0) {
            this._pruneBlock(block);
        }
        return true;
    }

    /** Clear all five channels inside a tile rectangle (e.g. under a new building). */
    clearRect(tx, ty, width = 1, height = 1) {
        if (this._blockCount === 0) return 0;
        const x0 = Math.max(0, Math.trunc(tx));
        const y0 = Math.max(0, Math.trunc(ty));
        const x1 = Math.min(this.width - 1, Math.trunc(tx) + Math.trunc(width) - 1);
        const y1 = Math.min(this.height - 1, Math.trunc(ty) + Math.trunc(height) - 1);
        if (x0 > x1 || y0 > y1) return 0;

        let cleared = 0;
        const bx0 = x0 >> GROUND_BLOCK_SHIFT;
        const bx1 = x1 >> GROUND_BLOCK_SHIFT;
        const by0 = y0 >> GROUND_BLOCK_SHIFT;
        const by1 = y1 >> GROUND_BLOCK_SHIFT;

        for (let by = by0; by <= by1; by++) {
            const blockY = by << GROUND_BLOCK_SHIFT;
            const sy = Math.max(y0, blockY) - blockY;
            const ey = Math.min(y1, blockY + GROUND_BLOCK_MASK) - blockY;
            const rowSlotBase = by * this.blockCols;

            for (let bx = bx0; bx <= bx1; bx++) {
                const slot = rowSlotBase + bx;
                const block = this.blockGrid[slot];
                if (!block) continue;

                const blockX = bx << GROUND_BLOCK_SHIFT;
                const sx = Math.max(x0, blockX) - blockX;
                const ex = Math.min(x1, blockX + GROUND_BLOCK_MASK) - blockX;
                const data = block.data;
                let blockChanged = false;

                for (let ly = sy; ly <= ey; ly++) {
                    const rowBase = ly << GROUND_BLOCK_SHIFT;
                    let rowBits = 0;
                    for (let lx = sx; lx <= ex; lx++) {
                        const local = rowBase | lx;
                        let tileChanged = false;
                        for (let c = 0; c < CHANNEL_COUNT; c++) {
                            const offset = (c << 10) | local;
                            if (data[offset] !== 0) {
                                data[offset] = 0;
                                block.channelCounts[c]--;
                                block.nonZero--;
                                tileChanged = true;
                            }
                        }
                        if (tileChanged) {
                            rowBits |= (1 << lx);
                            blockChanged = true;
                            cleared++;
                        }
                    }
                    if (rowBits !== 0) {
                        block.dirtyRows[ly] |= rowBits;
                        block.dirtyRowMask = (block.dirtyRowMask | (1 << ly)) >>> 0;
                    }
                }

                if (blockChanged) {
                    this.dirtyWords[slot >> 5] |= (1 << (slot & 31));
                    this._hasDirty = true;
                    if (block.nonZero === 0) {
                        this._pruneBlock(block);
                    }
                }
            }
        }
        this.trackStore?.clearFootprint?.(x0, y0, x1, y1, this.tileMap?.tileSize || 48, this.width);
        return cleared;
    }

    /** Remove all marks and queue every previously marked tile as dirty. */
    clearAll() {
        const words = this.activeWords;
        for (let wi = 0; wi < words.length; wi++) {
            let word = words[wi];
            if (word === 0) continue;
            while (word !== 0) {
                const lowest = word & -word;
                const slot = (wi << 5) + (31 - Math.clz32(lowest));
                word ^= lowest;
                const block = this.blockGrid[slot];
                if (!block) continue;

                let rowMask = block.dirtyRowMask >>> 0;
                const rows = new Uint32Array(block.dirtyRows);
                for (let c = 0; c < CHANNEL_COUNT; c++) {
                    if (block.channelCounts[c] === 0) continue;
                    const base = c << 10;
                    for (let i = 0; i < GROUND_BLOCK_TILES; i++) {
                        if (block.data[base | i] !== 0) {
                            const ry = i >> GROUND_BLOCK_SHIFT;
                            rows[ry] |= (1 << (i & GROUND_BLOCK_MASK));
                            rowMask = (rowMask | (1 << ry)) >>> 0;
                        }
                    }
                }
                this._recordClearedDirty(slot, rows, rowMask);
                this.blockGrid[slot] = null;
            }
            words[wi] = 0;
        }
        this._blockCount = 0;
        this.scanCursor = 0;
        this.namedCursors.clear();
        if (this.trackStore) this.trackStore.clearAll();
    }

    /** Remove any channel marks no longer allowed by the tile's current terrain. */
    sanitizeTile(tx, ty) {
        if (!this.tileMap || !this.inBounds(tx, ty)) return false;
        const terrainId = this.tileMap.terrain[ty * this.width + tx];
        if (this.trackStore && !canChannelMarkTerrain(terrainId, 4)) {
            this.trackStore.clearTileByIndex(ty * this.width + tx, tx, ty, this.tileMap.tileSize || 48);
        }
        const slot = (ty >> GROUND_BLOCK_SHIFT) * this.blockCols + (tx >> GROUND_BLOCK_SHIFT);
        const block = this.blockGrid[slot];
        if (!block) return false;

        const lx = tx & GROUND_BLOCK_MASK;
        const ly = ty & GROUND_BLOCK_MASK;
        const local = (ly << GROUND_BLOCK_SHIFT) | lx;
        const data = block.data;
        let changed = false;

        for (let c = 0; c < CHANNEL_COUNT; c++) {
            if (canChannelMarkTerrain(terrainId, c)) continue;
            const offset = (c << 10) | local;
            if (data[offset] !== 0) {
                data[offset] = 0;
                block.channelCounts[c]--;
                block.nonZero--;
                changed = true;
            }
        }
        if (!changed) return false;

        block.dirtyRows[ly] |= (1 << lx);
        block.dirtyRowMask = (block.dirtyRowMask | (1 << ly)) >>> 0;
        this.dirtyWords[slot >> 5] |= (1 << (slot & 31));
        this._hasDirty = true;
        if (block.nonZero === 0) {
            this._pruneBlock(block);
        }
        return true;
    }

    setDecayRates(rates) {
        this.decayRates = normalizeDecayRates(rates, this.decayRates);
    }

    /**
     * Amortized per-step healing and drying across a bounded slice of allocated
     * blocks (`maxBlocks`), never iterating the full map in a single step.
     */
    step({
        wetDecay,
        burntDecay,
        shelledDecay,
        crystalDecay,
        wornDecay,
        maxBlocks = this.maxBlocksPerStep,
        visitor = null,
        cursorKey = null
    } = {}) {
        const useNamed = typeof cursorKey === "string" && cursorKey.length > 0;
        if (this._blockCount === 0 || this.totalBlocks === 0) {
            if (useNamed) this.namedCursors.delete(cursorKey);
            else this.scanCursor = 0;
            return 0;
        }

        const d0 = wetDecay !== undefined ? Math.max(0, Math.trunc(wetDecay)) : this.decayRates.wet;
        const d1 = burntDecay !== undefined ? Math.max(0, Math.trunc(burntDecay)) : this.decayRates.burnt;
        const d2 = shelledDecay !== undefined ? Math.max(0, Math.trunc(shelledDecay)) : this.decayRates.shelled;
        const d3 = crystalDecay !== undefined ? Math.max(0, Math.trunc(crystalDecay)) : this.decayRates.crystal;
        const d4 = wornDecay !== undefined ? Math.max(0, Math.trunc(wornDecay)) : this.decayRates.worn;

        const hasDecay = (d0 | d1 | d2 | d3 | d4) > 0;
        const hasVisitor = typeof visitor === "function";
        if (!hasDecay && !hasVisitor) return 0;

        const decays = [d0, d1, d2, d3, d4];
        const limit = Math.min(this._blockCount, Math.max(1, Math.trunc(maxBlocks)));
        let cursor = useNamed ? (this.namedCursors.get(cursorKey) ?? 0) : this.scanCursor;
        let visited = 0;

        while (visited < limit && this._blockCount > 0) {
            const slot = this._nextActiveSlot(cursor);
            if (slot < 0) break;
            cursor = (slot + 1) % this.totalBlocks;
            if (useNamed) this.namedCursors.set(cursorKey, cursor);
            else this.scanCursor = cursor;
            const block = this.blockGrid[slot];
            visited++;

            if (hasVisitor) {
                visitor(block, this);
            }

            if (hasDecay && this.blockGrid[slot] === block) {
                const data = block.data;
                const words = block.words;
                let blockChanged = false;
                let rowMask = block.dirtyRowMask >>> 0;
                for (let c = 0; c < CHANNEL_COUNT; c++) {
                    const dec = decays[c];
                    if (dec <= 0 || block.channelCounts[c] === 0) continue;
                    const base = c << 10;
                    const wordBase = c << 8;
                    for (let w = 0; w < 256; w++) {
                        if (words[wordBase | w] === 0) continue;
                        const i0 = w << 2;
                        for (let k = 0; k < 4; k++) {
                            const i = i0 | k;
                            const val = data[base | i];
                            if (val === 0) continue;
                            const next = val > dec ? val - dec : 0;
                            data[base | i] = next;
                            if (next === 0) {
                                block.channelCounts[c]--;
                                block.nonZero--;
                            }
                            const ry = i >> GROUND_BLOCK_SHIFT;
                            block.dirtyRows[ry] |= (1 << (i & GROUND_BLOCK_MASK));
                            rowMask = (rowMask | (1 << ry)) >>> 0;
                            blockChanged = true;
                        }
                    }
                }
                if (blockChanged) {
                    block.dirtyRowMask = rowMask;
                    this.dirtyWords[slot >> 5] |= (1 << (slot & 31));
                    this._hasDirty = true;
                    if (block.nonZero === 0) {
                        this._pruneBlock(block);
                    }
                }
            }
        }

        if (this._blockCount === 0) {
            this.scanCursor = 0;
            this.namedCursors.clear();
        }
        return visited;
    }

    hasDirtyTiles() {
        return this._hasDirty;
    }

    /**
     * Drain all changed tiles since the previous call in canonical ascending
     * block/row/column order without allocating Sets or sorting keys.
     */
    consumeDirtyTiles(callback = null) {
        const useCallback = typeof callback === "function";
        const out = useCallback ? null : [];
        if (!this._hasDirty) return useCallback ? 0 : out;

        let count = 0;
        const dirtyWords = this.dirtyWords;
        const blockCols = this.blockCols;
        const clearedMap = this.clearedDirtyBlocks;
        const hasCleared = clearedMap.size > 0;
        const width = this.width;
        const height = this.height;

        for (let wi = 0; wi < dirtyWords.length; wi++) {
            let word = dirtyWords[wi];
            if (word === 0) continue;
            dirtyWords[wi] = 0;

            while (word !== 0) {
                const lowestSlot = word & -word;
                const slot = (wi << 5) + (31 - Math.clz32(lowestSlot));
                word ^= lowestSlot;
                if (slot >= this.totalBlocks) break;

                const live = this.blockGrid[slot];
                const cleared = hasCleared ? clearedMap.get(slot) : null;
                let rowMask = ((cleared ? cleared.rowMask : 0) | (live ? live.dirtyRowMask : 0)) >>> 0;
                if (rowMask === 0) continue;

                const by = Math.floor(slot / blockCols);
                const bx = slot - by * blockCols;
                const baseTx = bx << GROUND_BLOCK_SHIFT;
                const baseTy = by << GROUND_BLOCK_SHIFT;

                while (rowMask !== 0) {
                    const lowestRow = rowMask & -rowMask;
                    const ly = 31 - Math.clz32(lowestRow);
                    rowMask ^= lowestRow;
                    const ty = baseTy + ly;
                    if (ty >= height) {
                        if (live) live.dirtyRows[ly] = 0;
                        break;
                    }
                    let bits = ((cleared ? cleared.rows[ly] : 0) | (live ? live.dirtyRows[ly] : 0)) >>> 0;
                    if (live) live.dirtyRows[ly] = 0;

                    while (bits !== 0) {
                        const lowestCol = bits & -bits;
                        const lx = 31 - Math.clz32(lowestCol);
                        bits ^= lowestCol;
                        const tx = baseTx + lx;
                        if (tx >= width) break;
                        if (useCallback) callback(tx, ty);
                        else out.push({ tx, ty });
                        count++;
                    }
                }
                if (live) live.dirtyRowMask = 0;
            }
        }

        if (hasCleared) clearedMap.clear();
        this._hasDirty = false;
        return useCallback ? count : out;
    }

    /** Approximate runtime memory footprint in bytes (allocated blocks + compact grid/bitsets). */
    memoryBytes() {
        const payloadBytes = this._blockCount * BLOCK_BYTE_SIZE;
        const gridBytes = this.totalBlocks * 8 + (this.activeWords.byteLength + this.dirtyWords.byteLength);
        const blockMetaBytes = this._blockCount * (10 + 128 + 96) + this.clearedDirtyBlocks.size * 144 + 128;
        const metadataBytes = gridBytes + blockMetaBytes;
        return {
            blockCount: this._blockCount,
            payloadBytes,
            metadataBytes,
            totalBytes: payloadBytes + metadataBytes
        };
    }

    /** Deterministic 32-bit FNV-1a checksum covering allocated blocks and scan cursor. */
    hash() {
        let h = 0x811c9dc5;
        const mix = (n) => {
            h ^= (n & 0xff);
            h = Math.imul(h, 0x01000193) >>> 0;
        };
        const mixStr = (s) => {
            for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i));
        };

        mixStr(`${this.width}x${this.height}:${this.scanCursor}:`);
        if (this.namedCursors.size > 0) {
            const keys = [...this.namedCursors.keys()].sort();
            for (let ki = 0; ki < keys.length; ki++) {
                const k = keys[ki];
                mixStr(`${k}=${this.namedCursors.get(k)},`);
            }
        }
        if (this.trackStore?.hasCrossings?.()) {
            this.trackStore.hashCrossings(mixStr);
        }
        const words = this.activeWords;
        for (let wi = 0; wi < words.length; wi++) {
            let word = words[wi];
            while (word !== 0) {
                const lowest = word & -word;
                const slot = (wi << 5) + (31 - Math.clz32(lowest));
                word ^= lowest;
                const block = this.blockGrid[slot];
                if (!block || block.nonZero === 0) continue;
                mixStr(`B${block.bx},${block.by}|`);
                const data = block.data;
                for (let c = 0; c < CHANNEL_COUNT; c++) {
                    if (block.channelCounts[c] === 0) continue;
                    mix(c);
                    const base = c << 10;
                    for (let i = 0; i < GROUND_BLOCK_TILES; i++) {
                        const val = data[base | i];
                        if (val !== 0) {
                            mix(i & 0xff);
                            mix(i >> 8);
                            mix(val);
                        }
                    }
                }
                mixStr(";");
            }
        }
        return (h >>> 0).toString(16).padStart(8, "0");
    }

    /** Serialize only allocated non-empty blocks using pure-JS Base64 channels. */
    toJSON() {
        const blocks = [];
        const words = this.activeWords;
        for (let wi = 0; wi < words.length; wi++) {
            let word = words[wi];
            while (word !== 0) {
                const lowest = word & -word;
                const slot = (wi << 5) + (31 - Math.clz32(lowest));
                word ^= lowest;
                const block = this.blockGrid[slot];
                if (!block || block.nonZero === 0) continue;
                const channels = {};
                for (let c = 0; c < CHANNEL_COUNT; c++) {
                    if (block.channelCounts[c] === 0) continue;
                    channels[GROUND_CHANNELS[c]] = encodeBase64(block.data, c << 10, GROUND_BLOCK_TILES);
                }
                blocks.push({ bx: block.bx, by: block.by, channels });
            }
        }
        const json = {
            version: GROUND_FORMAT_VERSION,
            width: this.width,
            height: this.height,
            blockSize: GROUND_BLOCK_SIZE,
            scanCursor: this.scanCursor,
            decayRates: { ...this.decayRates },
            blocks
        };
        if (this.namedCursors.size > 0) {
            json.namedCursors = Object.fromEntries(
                [...this.namedCursors.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            );
        }
        if (this.trackStore && !this.trackStore.isEmpty()) {
            json.tracks = this.trackStore.toJSON();
        }
        return json;
    }

    /** Restore sparse ground state from JSON into this instance. */
    loadFromJSON(data) {
        if (!data || typeof data !== "object" || data.version !== GROUND_FORMAT_VERSION) {
            throw new Error(`Unsupported GroundState format version: ${String(data?.version)}`);
        }
        if (data.blockSize !== undefined && data.blockSize !== GROUND_BLOCK_SIZE) {
            throw new Error(`Unsupported GroundState blockSize: ${String(data.blockSize)}`);
        }

        const nextW = this.tileMap ? this.tileMap.width : Math.max(0, Math.trunc(Number(data.width) || 0));
        const nextH = this.tileMap ? this.tileMap.height : Math.max(0, Math.trunc(Number(data.height) || 0));
        if (nextW !== this.width || nextH !== this.height) {
            this._initGrid(nextW, nextH);
        } else {
            this.clearAll();
        }
        this.decayRates = normalizeDecayRates(data.decayRates, this.decayRates);

        const rawBlocks = Array.isArray(data.blocks) ? data.blocks : [];
        for (let bi = 0; bi < rawBlocks.length; bi++) {
            const raw = rawBlocks[bi];
            if (!raw || !Number.isInteger(raw.bx) || !Number.isInteger(raw.by) || raw.bx < 0 || raw.by < 0) {
                continue;
            }
            if (raw.bx >= this.blockCols || raw.by >= this.blockRows) continue;
            const baseTx = raw.bx << GROUND_BLOCK_SHIFT;
            const baseTy = raw.by << GROUND_BLOCK_SHIFT;
            const slot = raw.by * this.blockCols + raw.bx;
            const block = createBlock(raw.bx, raw.by, slot);
            const rawChannels = raw.channels || {};
            let rowMask = 0;

            for (let c = 0; c < CHANNEL_COUNT; c++) {
                const encoded = rawChannels[GROUND_CHANNELS[c]];
                if (typeof encoded !== "string" || encoded.length === 0) continue;
                const base = c << 10;
                decodeBase64(encoded, block.data, base, GROUND_BLOCK_TILES);
                for (let i = 0; i < GROUND_BLOCK_TILES; i++) {
                    const offset = base | i;
                    let val = block.data[offset];
                    if (val === 0) continue;
                    const tx = baseTx + (i & GROUND_BLOCK_MASK);
                    const ty = baseTy + (i >> GROUND_BLOCK_SHIFT);
                    if (tx >= this.width || ty >= this.height || !this._canMark(tx, ty, c)) {
                        block.data[offset] = 0;
                        val = 0;
                    }
                    if (val !== 0) {
                        block.channelCounts[c]++;
                        block.nonZero++;
                        const ly = i >> GROUND_BLOCK_SHIFT;
                        block.dirtyRows[ly] |= (1 << (i & GROUND_BLOCK_MASK));
                        rowMask = (rowMask | (1 << ly)) >>> 0;
                    }
                }
            }
            if (block.nonZero > 0) {
                block.dirtyRowMask = rowMask;
                this.blockGrid[slot] = block;
                this.activeWords[slot >> 5] |= (1 << (slot & 31));
                this.dirtyWords[slot >> 5] |= (1 << (slot & 31));
                this._blockCount++;
                this._hasDirty = true;
            }
        }

        const rawCursor = Math.max(0, Math.trunc(Number(data.scanCursor) || 0));
        this.scanCursor = this.totalBlocks === 0 ? 0 : rawCursor % this.totalBlocks;
        this.namedCursors.clear();
        if (data.namedCursors && typeof data.namedCursors === "object" && this.totalBlocks > 0) {
            for (const [key, value] of Object.entries(data.namedCursors)) {
                if (typeof key !== "string" || key.length === 0) continue;
                const rawNamed = Math.max(0, Math.trunc(Number(value) || 0));
                this.namedCursors.set(key, rawNamed % this.totalBlocks);
            }
        }
        if (this.trackStore) this.trackStore.clearAll();
        if (data.tracks && typeof trackStoreDeserializer === "function") {
            this.trackStore = trackStoreDeserializer(data.tracks, this);
        }
        return this;
    }

    static fromJSON(data, tileMap = null) {
        const state = new GroundState(tileMap, {
            width: data?.width ?? 0,
            height: data?.height ?? 0,
            attach: Boolean(tileMap)
        });
        return state.loadFromJSON(data);
    }

    /**
     * Shift all stored marks along when a map grows (LM02 / M19), optionally
     * copying non-zero marks from `incomingGround` on the newly added ground.
     * Call after `tileMap` dimensions and terrain arrays are updated.
     */
    grow(shift, incomingGround = null) {
        const oldGrid = this.blockGrid;
        const oldWords = this.activeWords;
        const oldCols = this.blockCols;
        const oldCursor = this.scanCursor;
        const oldNamed = new Map(this.namedCursors);
        const oldTracks = this.trackStore;
        this.trackStore = null;
        const oldW = shift.oldWidth;
        const oldH = shift.oldHeight;
        const dx = shift.dx;
        const dy = shift.dy;

        this._initGrid(shift.width, shift.height);

        const blockAligned = (dx & GROUND_BLOCK_MASK) === 0
            && (dy & GROUND_BLOCK_MASK) === 0
            && (oldW & GROUND_BLOCK_MASK) === 0
            && (oldH & GROUND_BLOCK_MASK) === 0;

        if (blockAligned) {
            const dbx = dx >> GROUND_BLOCK_SHIFT;
            const dby = dy >> GROUND_BLOCK_SHIFT;
            for (let wi = 0; wi < oldWords.length; wi++) {
                let word = oldWords[wi];
                while (word !== 0) {
                    const lowest = word & -word;
                    const oldSlot = (wi << 5) + (31 - Math.clz32(lowest));
                    word ^= lowest;
                    const block = oldGrid[oldSlot];
                    if (!block || block.nonZero === 0) continue;
                    const nbx = block.bx + dbx;
                    const nby = block.by + dby;
                    const nSlot = nby * this.blockCols + nbx;
                    block.bx = nbx;
                    block.by = nby;
                    block.slot = nSlot;
                    block.dirtyRows.fill(ALL_ROWS_MASK);
                    block.dirtyRowMask = ALL_ROWS_MASK;
                    this.blockGrid[nSlot] = block;
                    this.activeWords[nSlot >> 5] |= (1 << (nSlot & 31));
                    this.dirtyWords[nSlot >> 5] |= (1 << (nSlot & 31));
                    this._blockCount++;
                    this._hasDirty = true;
                }
            }
            if (oldCols > 0 && this.totalBlocks > 0) {
                const oby = Math.floor(oldCursor / oldCols);
                const obx = oldCursor - oby * oldCols;
                this.scanCursor = ((oby + dby) * this.blockCols + (obx + dbx)) % this.totalBlocks;
                for (const [key, oldC] of oldNamed.entries()) {
                    const nby = Math.floor(oldC / oldCols);
                    const nbx = oldC - nby * oldCols;
                    this.namedCursors.set(key, ((nby + dby) * this.blockCols + (nbx + dbx)) % this.totalBlocks);
                }
            }
        } else {
            for (let wi = 0; wi < oldWords.length; wi++) {
                let word = oldWords[wi];
                while (word !== 0) {
                    const lowest = word & -word;
                    const oldSlot = (wi << 5) + (31 - Math.clz32(lowest));
                    word ^= lowest;
                    const block = oldGrid[oldSlot];
                    if (!block || block.nonZero === 0) continue;
                    const baseTx = block.bx << GROUND_BLOCK_SHIFT;
                    const baseTy = block.by << GROUND_BLOCK_SHIFT;
                    const data = block.data;
                    for (let c = 0; c < CHANNEL_COUNT; c++) {
                        if (block.channelCounts[c] === 0) continue;
                        const base = c << 10;
                        for (let i = 0; i < GROUND_BLOCK_TILES; i++) {
                            const val = data[base | i];
                            if (val === 0) continue;
                            const ox = baseTx + (i & GROUND_BLOCK_MASK);
                            const oy = baseTy + (i >> GROUND_BLOCK_SHIFT);
                            if (ox >= oldW || oy >= oldH) continue;
                            this._change(c, ox + dx, oy + dy, val, false);
                        }
                    }
                }
            }
        }

        if (oldTracks && !oldTracks.isEmpty()) {
            this.trackStore = oldTracks.cloneShifted(shift, this, incomingGround?.trackStore || null);
        } else if (incomingGround?.trackStore && !incomingGround.trackStore.isEmpty()) {
            this.trackStore = incomingGround.trackStore.cloneShifted(
                { oldWidth: this.width, oldHeight: this.height, width: this.width, height: this.height, dx: 0, dy: 0 },
                this
            );
        }

        if (incomingGround instanceof GroundState && incomingGround._blockCount > 0) {
            const incWords = incomingGround.activeWords;
            const incGrid = incomingGround.blockGrid;
            for (let wi = 0; wi < incWords.length; wi++) {
                let word = incWords[wi];
                while (word !== 0) {
                    const lowest = word & -word;
                    const srcSlot = (wi << 5) + (31 - Math.clz32(lowest));
                    word ^= lowest;
                    const src = incGrid[srcSlot];
                    if (!src || src.nonZero === 0) continue;
                    const baseTx = src.bx << GROUND_BLOCK_SHIFT;
                    const baseTy = src.by << GROUND_BLOCK_SHIFT;
                    const data = src.data;
                    for (let c = 0; c < CHANNEL_COUNT; c++) {
                        if (src.channelCounts[c] === 0) continue;
                        const base = c << 10;
                        for (let i = 0; i < GROUND_BLOCK_TILES; i++) {
                            const val = data[base | i];
                            if (val === 0) continue;
                            const tx = baseTx + (i & GROUND_BLOCK_MASK);
                            const ty = baseTy + (i >> GROUND_BLOCK_SHIFT);
                            if (tx >= dx && tx < dx + oldW && ty >= dy && ty < dy + oldH) continue;
                            this._change(c, tx, ty, val, false);
                        }
                    }
                }
            }
        }

        return shift;
    }
}
