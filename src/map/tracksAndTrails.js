/**
 * Vehicle tracks, footprints, and worn trails simulation (M23).
 *
 * Dual-layer deterministic state anchored beside `GroundState` channel 4 (`worn`):
 *   - Gameplay layer (`TrackStore.tileCrossings`): per-tile wear weight, travel
 *     direction, timestamp, side (for U26), mud-rut hardening, and infantry burst
 *     counts. Included in `GroundState.hash()` and `SaveLoad`.
 *   - Visual layer (`TrackStore.pieceBlocks`): 16x16-tile FIFO ring buffers of
 *     world-space track, footprint, scorch, and crater pieces (capped at 1,000
 *     pieces per block, oldest dropped first). Emitted strictly every half-tile
 *     driven (never per ms), saved with the match, excluded from sim checksums.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 * Uses module-scope math bindings and literal terrain IDs to avoid circular TDZ
 * imports with `TileMap.js` or ECS modules.
 */

import {
    canChannelMarkTerrain,
    GROUND_BLOCK_MASK,
    GROUND_BLOCK_SHIFT,
    GROUND_CHANNEL_INDEX,
    registerTrackStoreDeserializer
} from "./GroundState.js";
import {
    MOISTURE_MUD_MIN,
    WET_STEPS,
    canTerrainTurnMuddy,
    getWetStepAt
} from "./wetGround.js";

const mFloor = Math.floor;
const mCeil = Math.ceil;
const mRound = Math.round;
const mMin = Math.min;
const mMax = Math.max;
const mAbs = Math.abs;
const mHypot = Math.hypot;
const mAtan2 = Math.atan2;
const PI = Math.PI;
const TAU = PI * 2;
const U8 = globalThis.Uint8Array;
const I32 = globalThis.Int32Array;
const F32 = globalThis.Float32Array;

const T_SHORE = 1;
const CH_WORN = GROUND_CHANNEL_INDEX.worn;
const CH_SHELLED = GROUND_CHANNEL_INDEX.shelled;

export const PIECE_BLOCK_TILES = 16;
export const PIECE_BLOCK_SHIFT = 4;
export const MAX_PIECES_PER_BLOCK = 1000;
export const TRAIL_WORN_MIN = 110;
export const HARD_RUT_WORN_FLOOR = 48;

export const CROSSING_FLAGS = Object.freeze({
    VEHICLE_TRACK: 1,
    FOOTPRINTS: 2,
    HARD_DRIED_RUTS: 4,
    /** Small plants lie flat here (M25): a vehicle or many soldiers came by in the last `trackFadeSeconds`. */
    PRESSED: 8,
    /** A tracked or heavy vehicle came by, so small bushes are broken as well (M25). */
    PRESSED_HARD: 16
});
/** These two only change the look: no rule may find a track by them. */
const LOOK_FLAGS = CROSSING_FLAGS.PRESSED | CROSSING_FLAGS.PRESSED_HARD;
/** In the marks of a tile as somebody saw it: the ground is a bare trail, or was until now, and nothing grows on it. */
const BARE_MARK = 32;

export const DEFAULT_TRACKS_AND_TRAILS_RULES = Object.freeze({
    pieceStepTiles: 0.5,
    maxPiecesPerBlock: MAX_PIECES_PER_BLOCK,
    mudFootprintMinSoldiers: 10,
    footprintBurstWindowSec: 45,
    trackFadeSeconds: 300,
    trailFadeSeconds: 600,
    rainFootprintWashSeconds: 24,
    snowCoverSpeedup: 2.5,
    rainTrailToMudSeconds: 28,
    trailWornMin: TRAIL_WORN_MIN
});

const HEAVY_TYPES = new Set([
    "heavy-tank", "heavy-gun-tank", "main-tank", "line-tank", "breaching-tank",
    "precision-tank", "artillery", "siege-howitzer", "flame-tank", "recovery-tank",
    "builder", "mcv", "salvage-crawler", "mobile-mine", "mine-truck", "metal-truck",
    "oil-rig", "oil-tanker", "train", "wall-layer"
]);

const MEDIUM_WHEELED_TYPES = new Set([
    "harvester", "food-harvester", "supply-truck", "cargo-truck", "apc",
    "troop-carrier", "pickup-truck", "panel-van", "smoke-truck",
    "chemical-projector", "aa", "alpine-halftrack", "oerlikon-flak-track"
]);

const KIND_TO_CODE = Object.freeze({
    tank: 1,
    truck: 2,
    light: 3,
    footprints: 4,
    scorch: 5,
    crater: 6
});
const CODE_TO_KIND = Object.freeze(["", "tank", "truck", "light", "footprints", "scorch", "crater"]);

const SURFACE_TO_CODE = Object.freeze({
    mud: 1,
    snow: 2,
    sand: 3,
    grass: 4,
    wet: 5
});
const CODE_TO_SURFACE = Object.freeze(["", "mud", "snow", "sand", "grass", "wet"]);

const DENSITY_TO_CODE = Object.freeze({
    one: 1,
    few: 2,
    many: 3
});
const CODE_TO_DENSITY = Object.freeze(["", "one", "few", "many"]);

const MERGED_RULES_CACHE = new WeakMap();

function mergeRules(rules) {
    if (!rules || rules === DEFAULT_TRACKS_AND_TRAILS_RULES || typeof rules !== "object") {
        return DEFAULT_TRACKS_AND_TRAILS_RULES;
    }
    let cached = MERGED_RULES_CACHE.get(rules);
    if (!cached) {
        cached = Object.freeze({ ...DEFAULT_TRACKS_AND_TRAILS_RULES, ...rules });
        MERGED_RULES_CACHE.set(rules, cached);
    }
    return cached;
}

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function angleToByte(rad) {
    let a = rad % TAU;
    if (a < 0) a += TAU;
    return mFloor((a / TAU) * 256) & 255;
}

function byteToAngle(b) {
    return ((b & 255) / 256) * TAU;
}

function stepRoll1024(tx, ty, stepSeq, salt) {
    let h = Math.imul(tx, 374761393) ^ Math.imul(ty, 668265263) ^ Math.imul(stepSeq | 0, 2147483647) ^ Math.imul(salt, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return h & 1023;
}

function pieceBlockKey(bx16, by16) {
    return (by16 * 65536) + bx16;
}

function createRingBuffer(cap = MAX_PIECES_PER_BLOCK) {
    const c = mMax(1, Math.trunc(Number(cap) || MAX_PIECES_PER_BLOCK));
    return {
        cap: c,
        head: 0,
        count: 0,
        x: new F32(c),
        y: new F32(c),
        dir: new F32(c),
        width: new F32(c),
        timeMs: new I32(c),
        fadeMs: new I32(c),
        kind: new U8(c),
        surface: new U8(c),
        density: new U8(c)
    };
}

function pushRingPiece(buf, x, y, direction, kindCode, surfaceCode, width, timeMs, densityCode, fadeMs) {
    const slot = (buf.head + buf.count) % buf.cap;
    buf.x[slot] = x;
    buf.y[slot] = y;
    buf.dir[slot] = direction;
    buf.kind[slot] = kindCode;
    buf.surface[slot] = surfaceCode;
    buf.width[slot] = width;
    buf.timeMs[slot] = mRound(timeMs);
    buf.density[slot] = densityCode;
    buf.fadeMs[slot] = mRound(fadeMs);
    if (buf.count < buf.cap) {
        buf.count++;
    } else {
        buf.head = (buf.head + 1) % buf.cap;
    }
}

/**
 * Pure compact container for M23 tile crossing metadata and 16x16 visual piece
 * FIFO ring buffers (capped at `maxPiecesPerBlock = 1000`, oldest dropped first).
 */
export class TrackStore {
    constructor(maxPiecesPerBlock = MAX_PIECES_PER_BLOCK) {
        this.maxPiecesPerBlock = mMax(1, Math.trunc(Number(maxPiecesPerBlock) || MAX_PIECES_PER_BLOCK));
        this.tileCrossings = new Map();
        this.pieceBlocks = new Map();
    }

    isEmpty() {
        return this.tileCrossings.size === 0 && this.pieceBlocks.size === 0;
    }

    hasCrossings() {
        return this.tileCrossings.size > 0;
    }

    hasPiecesInBlockForTile(tx, ty) {
        const buf = this.pieceBlocks.get(pieceBlockKey(tx >> PIECE_BLOCK_SHIFT, ty >> PIECE_BLOCK_SHIFT));
        return Boolean(buf && buf.count > 0);
    }

    clearAll() {
        this.tileCrossings.clear();
        this.pieceBlocks.clear();
    }

    getCrossing(idx) {
        return this.tileCrossings.get(idx) || null;
    }

    ensureCrossing(idx) {
        let entry = this.tileCrossings.get(idx);
        if (!entry) {
            entry = {
                dirByte: 0,
                lastTimeMs: 0,
                side: null,
                flags: 0,
                peakWorn: 0,
                trafficAcc: 0,
                footCount: 0,
                footWindowMs: 0,
                wasMud: false
            };
            this.tileCrossings.set(idx, entry);
        }
        return entry;
    }

    addPiece(tx, ty, piece) {
        const bx16 = tx >> PIECE_BLOCK_SHIFT;
        const by16 = ty >> PIECE_BLOCK_SHIFT;
        const key = pieceBlockKey(bx16, by16);
        let buf = this.pieceBlocks.get(key);
        if (!buf) {
            buf = createRingBuffer(this.maxPiecesPerBlock);
            this.pieceBlocks.set(key, buf);
        }
        const kindCode = KIND_TO_CODE[piece.kind] || 1;
        const surfaceCode = SURFACE_TO_CODE[piece.surface] || 1;
        const densityCode = DENSITY_TO_CODE[piece.density] || 1;
        const fadeMs = Number.isFinite(piece.fadeMs) ? piece.fadeMs : 300000;
        pushRingPiece(
            buf,
            Number(piece.x) || 0,
            Number(piece.y) || 0,
            Number(piece.direction) || 0,
            kindCode,
            surfaceCode,
            Number(piece.width) || 24,
            Number(piece.timeMs) || 0,
            densityCode,
            fadeMs
        );
    }

    clearTile(tx, ty, tileSize = 48) {
        if (this.tileCrossings.size === 0 && this.pieceBlocks.size === 0) return;
        const minX = tx * tileSize;
        const minY = ty * tileSize;
        const maxX = minX + tileSize;
        const maxY = minY + tileSize;
        // Remove crossing records referencing this tile using width if known
        const bx16 = tx >> PIECE_BLOCK_SHIFT;
        const by16 = ty >> PIECE_BLOCK_SHIFT;
        const key = pieceBlockKey(bx16, by16);
        const buf = this.pieceBlocks.get(key);
        if (buf && buf.count > 0) {
            this._filterBlock(key, buf, (i) => !(buf.x[i] >= minX && buf.x[i] < maxX && buf.y[i] >= minY && buf.y[i] < maxY));
        }
    }

    clearTileByIndex(idx, tx, ty, tileSize = 48) {
        this.tileCrossings.delete(idx);
        this.clearTile(tx, ty, tileSize);
    }

    clearFootprint(x0, y0, x1, y1, tileSize = 48, mapWidth = 0) {
        if (mapWidth > 0 && this.tileCrossings.size > 0) {
            for (let ty = y0; ty <= y1; ty++) {
                const row = ty * mapWidth;
                for (let tx = x0; tx <= x1; tx++) {
                    this.tileCrossings.delete(row + tx);
                }
            }
        }
        if (this.pieceBlocks.size === 0) return;
        const minPxX = x0 * tileSize;
        const minPxY = y0 * tileSize;
        const maxPxX = (x1 + 1) * tileSize;
        const maxPxY = (y1 + 1) * tileSize;
        const bx0 = x0 >> PIECE_BLOCK_SHIFT;
        const bx1 = x1 >> PIECE_BLOCK_SHIFT;
        const by0 = y0 >> PIECE_BLOCK_SHIFT;
        const by1 = y1 >> PIECE_BLOCK_SHIFT;
        for (let by = by0; by <= by1; by++) {
            for (let bx = bx0; bx <= bx1; bx++) {
                const key = pieceBlockKey(bx, by);
                const buf = this.pieceBlocks.get(key);
                if (!buf || buf.count === 0) continue;
                this._filterBlock(key, buf, (i) => !(buf.x[i] >= minPxX && buf.x[i] < maxPxX && buf.y[i] >= minPxY && buf.y[i] < maxPxY));
            }
        }
    }

    _filterBlock(key, buf, keepPred) {
        let kept = 0;
        for (let k = 0; k < buf.count; k++) {
            const idx = (buf.head + k) % buf.cap;
            if (!keepPred(idx)) continue;
            if (kept !== k) {
                const dst = (buf.head + kept) % buf.cap;
                buf.x[dst] = buf.x[idx];
                buf.y[dst] = buf.y[idx];
                buf.dir[dst] = buf.dir[idx];
                buf.width[dst] = buf.width[idx];
                buf.timeMs[dst] = buf.timeMs[idx];
                buf.fadeMs[dst] = buf.fadeMs[idx];
                buf.kind[dst] = buf.kind[idx];
                buf.surface[dst] = buf.surface[idx];
                buf.density[dst] = buf.density[idx];
            }
            kept++;
        }
        buf.count = kept;
        if (kept === 0) this.pieceBlocks.delete(key);
    }

    /** Wash away footprints on a tile and expire matching footprint visual pieces in its 16x16 block. */
    washFootprintsAtTile(tx, ty, tileSize = 48) {
        const bx16 = tx >> PIECE_BLOCK_SHIFT;
        const by16 = ty >> PIECE_BLOCK_SHIFT;
        const key = pieceBlockKey(bx16, by16);
        const buf = this.pieceBlocks.get(key);
        if (!buf || buf.count === 0) return;
        const minX = tx * tileSize;
        const minY = ty * tileSize;
        const maxX = minX + tileSize;
        const maxY = minY + tileSize;
        const fpCode = KIND_TO_CODE.footprints;
        this._filterBlock(
            key,
            buf,
            (i) => !(buf.kind[i] === fpCode && buf.x[i] >= minX && buf.x[i] < maxX && buf.y[i] >= minY && buf.y[i] < maxY)
        );
    }

    /** Prune expired visual pieces across all active 16x16 blocks. */
    pruneExpiredPieces(nowMs, { rainAmount = 0, snowAmount = 0, snowCoverSpeedup = 2.5 } = {}) {
        if (this.pieceBlocks.size === 0 || nowMs <= 0) return 0;
        let removed = 0;
        const fpCode = KIND_TO_CODE.footprints;
        const snowCode = SURFACE_TO_CODE.snow;
        const snowMult = snowAmount > 0 ? (1 + snowCoverSpeedup * snowAmount) : 1;
        for (const [key, buf] of Array.from(this.pieceBlocks.entries())) {
            const before = buf.count;
            this._filterBlock(key, buf, (i) => {
                const age = nowMs - buf.timeMs[i];
                let maxAge = buf.fadeMs[i] || 300000;
                if (rainAmount > 0 && buf.kind[i] === fpCode) {
                    maxAge = mMin(maxAge, 24000);
                } else if (snowMult > 1 && buf.surface[i] === snowCode) {
                    maxAge = maxAge / snowMult;
                }
                return age < maxAge;
            });
            removed += before - (this.pieceBlocks.get(key)?.count || 0);
        }
        return removed;
    }

    /**
     * Collect visual pieces overlapping a tile rectangle (with pixel margin so tracks
     * crossing chunk borders draw into both chunks). Respects optional `sightMemory`.
     */
    getPiecesForTileRect(tileMap, x0, y0, width, height, {
        marginPx = 36,
        nowMs = 0,
        sightMemory = null,
        skipKinds = null
    } = {}) {
        if (this.pieceBlocks.size === 0 || !tileMap) return [];
        const ts = tileMap.tileSize || 48;
        const minPxX = x0 * ts - marginPx;
        const minPxY = y0 * ts - marginPx;
        const maxPxX = (x0 + width) * ts + marginPx;
        const maxPxY = (y0 + height) * ts + marginPx;
        const bx0 = mMax(0, mFloor(minPxX / ts) >> PIECE_BLOCK_SHIFT);
        const by0 = mMax(0, mFloor(minPxY / ts) >> PIECE_BLOCK_SHIFT);
        const bx1 = mFloor(maxPxX / ts) >> PIECE_BLOCK_SHIFT;
        const by1 = mFloor(maxPxY / ts) >> PIECE_BLOCK_SHIFT;
        const out = [];

        for (let by = by0; by <= by1; by++) {
            for (let bx = bx0; bx <= bx1; bx++) {
                const buf = this.pieceBlocks.get(pieceBlockKey(bx, by));
                if (!buf || buf.count === 0) continue;
                for (let k = 0; k < buf.count; k++) {
                    const i = (buf.head + k) % buf.cap;
                    const px = buf.x[i];
                    const py = buf.y[i];
                    if (px < minPxX || px > maxPxX || py < minPxY || py > maxPxY) continue;
                    const kind = CODE_TO_KIND[buf.kind[i]] || "tank";
                    if (skipKinds && skipKinds.has(kind)) continue;
                    const timeMs = buf.timeMs[i];
                    const fadeMs = buf.fadeMs[i] || 300000;
                    const ageMs = nowMs > 0 ? mMax(0, nowMs - timeMs) : 0;
                    if (fadeMs > 0 && ageMs >= fadeMs) continue;
                    const piece = {
                        x: px,
                        y: py,
                        direction: buf.dir[i],
                        kind,
                        surface: CODE_TO_SURFACE[buf.surface[i]] || "mud",
                        width: buf.width[i],
                        timeMs,
                        density: CODE_TO_DENSITY[buf.density[i]] || "one",
                        fadeMs,
                        alphaFactor: fadeMs > 0 ? clamp(1 - (ageMs / fadeMs) * 0.85, 0.12, 1) : 1
                    };
                    if (sightMemory && !sightMemory.isPieceVisible(piece, tileMap)) continue;
                    out.push(piece);
                }
            }
        }
        return out;
    }

    /** Mix gameplay `tileCrossings` deterministically into `GroundState.hash()` (excludes visual pieces). */
    hashCrossings(mixStr) {
        if (this.tileCrossings.size === 0) return;
        const keys = Array.from(this.tileCrossings.keys()).sort((a, b) => a - b);
        mixStr("TC:");
        for (let i = 0; i < keys.length; i++) {
            const idx = keys[i];
            const e = this.tileCrossings.get(idx);
            if (!e) continue;
            mixStr(`${idx}=${e.dirByte},${mTrunc(e.lastTimeMs)},${e.side ?? ""},${e.flags},${e.peakWorn},${e.trafficAcc},${e.footCount},${mTrunc(e.footWindowMs)},${e.wasMud ? 1 : 0};`);
        }
    }

    toJSON() {
        const crossings = [];
        const sortedIdx = Array.from(this.tileCrossings.keys()).sort((a, b) => a - b);
        for (let i = 0; i < sortedIdx.length; i++) {
            const idx = sortedIdx[i];
            const e = this.tileCrossings.get(idx);
            if (!e) continue;
            crossings.push([
                idx,
                e.dirByte,
                mTrunc(e.lastTimeMs),
                e.side ?? null,
                e.flags,
                e.peakWorn,
                e.trafficAcc,
                mTrunc(e.footCount),
                mTrunc(e.footWindowMs),
                e.wasMud ? 1 : 0
            ]);
        }

        const blocks = [];
        const sortedBlocks = Array.from(this.pieceBlocks.keys()).sort((a, b) => a - b);
        for (let bi = 0; bi < sortedBlocks.length; bi++) {
            const key = sortedBlocks[bi];
            const buf = this.pieceBlocks.get(key);
            if (!buf || buf.count === 0) continue;
            const bx = key % 65536;
            const by = mFloor(key / 65536);
            const items = [];
            for (let k = 0; k < buf.count; k++) {
                const i = (buf.head + k) % buf.cap;
                items.push([
                    mRound(buf.x[i] * 10) / 10,
                    mRound(buf.y[i] * 10) / 10,
                    mRound(buf.dir[i] * 1000) / 1000,
                    buf.kind[i],
                    buf.surface[i],
                    mRound(buf.width[i] * 10) / 10,
                    buf.timeMs[i],
                    buf.density[i],
                    buf.fadeMs[i]
                ]);
            }
            blocks.push([bx, by, items]);
        }

        return {
            v: 1,
            maxPiecesPerBlock: this.maxPiecesPerBlock,
            crossings,
            blocks
        };
    }

    static fromJSON(data) {
        const store = new TrackStore(data?.maxPiecesPerBlock || MAX_PIECES_PER_BLOCK);
        if (!data || typeof data !== "object") return store;
        if (Array.isArray(data.crossings)) {
            for (let i = 0; i < data.crossings.length; i++) {
                const row = data.crossings[i];
                if (!Array.isArray(row) || row.length < 7) continue;
                store.tileCrossings.set(row[0] | 0, {
                    dirByte: row[1] & 255,
                    lastTimeMs: Number(row[2]) || 0,
                    side: row[3] ?? null,
                    flags: row[4] | 0,
                    peakWorn: row[5] | 0,
                    trafficAcc: row[6] | 0,
                    footCount: Number(row[7]) || 0,
                    footWindowMs: Number(row[8]) || 0,
                    wasMud: Boolean(row[9])
                });
            }
        }
        if (Array.isArray(data.blocks)) {
            for (let bi = 0; bi < data.blocks.length; bi++) {
                const entry = data.blocks[bi];
                if (!Array.isArray(entry) || entry.length < 3) continue;
                const [bx, by, items] = entry;
                if (!Array.isArray(items) || items.length === 0) continue;
                const buf = createRingBuffer(store.maxPiecesPerBlock);
                for (let k = 0; k < items.length; k++) {
                    const p = items[k];
                    if (!Array.isArray(p) || p.length < 7) continue;
                    pushRingPiece(
                        buf,
                        Number(p[0]) || 0,
                        Number(p[1]) || 0,
                        Number(p[2]) || 0,
                        p[3] | 0,
                        p[4] | 0,
                        Number(p[5]) || 24,
                        Number(p[6]) || 0,
                        (p[7] | 0) || 1,
                        Number(p[8]) || 300000
                    );
                }
                if (buf.count > 0) {
                    store.pieceBlocks.set(pieceBlockKey(bx | 0, by | 0), buf);
                }
            }
        }
        return store;
    }

    cloneShifted(shift, nextGround, incomingTrackStore = null) {
        const out = new TrackStore(this.maxPiecesPerBlock);
        const oldW = shift.oldWidth || 0;
        const oldH = shift.oldHeight || 0;
        const newW = shift.width || nextGround?.width || oldW;
        const newH = shift.height || nextGround?.height || oldH;
        const dx = shift.dx || 0;
        const dy = shift.dy || 0;
        const ts = nextGround?.tileMap?.tileSize || 48;
        const sx = shift.x !== undefined ? shift.x : dx * ts;
        const sy = shift.y !== undefined ? shift.y : dy * ts;

        for (const [idx, e] of this.tileCrossings.entries()) {
            const ox = idx % oldW;
            const oy = (idx / oldW) | 0;
            if (ox < 0 || oy < 0 || ox >= oldW || oy >= oldH) continue;
            const nx = ox + dx;
            const ny = oy + dy;
            if (nx < 0 || ny < 0 || nx >= newW || ny >= newH) continue;
            out.tileCrossings.set(ny * newW + nx, { ...e });
        }

        for (const buf of this.pieceBlocks.values()) {
            for (let k = 0; k < buf.count; k++) {
                const i = (buf.head + k) % buf.cap;
                const nx = buf.x[i] + sx;
                const ny = buf.y[i] + sy;
                const tx = mFloor(nx / ts);
                const ty = mFloor(ny / ts);
                if (tx < 0 || ty < 0 || tx >= newW || ty >= newH) continue;
                out.addPiece(tx, ty, {
                    x: nx,
                    y: ny,
                    direction: buf.dir[i],
                    kind: CODE_TO_KIND[buf.kind[i]] || "tank",
                    surface: CODE_TO_SURFACE[buf.surface[i]] || "mud",
                    width: buf.width[i],
                    timeMs: buf.timeMs[i],
                    density: CODE_TO_DENSITY[buf.density[i]] || "one",
                    fadeMs: buf.fadeMs[i]
                });
            }
        }

        if (incomingTrackStore) {
            for (const [idx, e] of incomingTrackStore.tileCrossings.entries()) {
                if (!out.tileCrossings.has(idx)) out.tileCrossings.set(idx, { ...e });
            }
            for (const buf of incomingTrackStore.pieceBlocks.values()) {
                for (let k = 0; k < buf.count; k++) {
                    const i = (buf.head + k) % buf.cap;
                    const nx = buf.x[i];
                    const ny = buf.y[i];
                    const tx = mFloor(nx / ts);
                    const ty = mFloor(ny / ts);
                    if (tx < 0 || ty < 0 || tx >= newW || ty >= newH) continue;
                    out.addPiece(tx, ty, {
                        x: nx,
                        y: ny,
                        direction: buf.dir[i],
                        kind: CODE_TO_KIND[buf.kind[i]] || "tank",
                        surface: CODE_TO_SURFACE[buf.surface[i]] || "mud",
                        width: buf.width[i],
                        timeMs: buf.timeMs[i],
                        density: CODE_TO_DENSITY[buf.density[i]] || "one",
                        fadeMs: buf.fadeMs[i]
                    });
                }
            }
        }

        return out;
    }
}

function mTrunc(v) {
    return Math.trunc(Number(v) || 0);
}

registerTrackStoreDeserializer((raw) => TrackStore.fromJSON(raw));

/** Ensure `ground.trackStore` exists lazily and return it. */
export function ensureTrackStore(ground, maxPiecesPerBlock = MAX_PIECES_PER_BLOCK) {
    if (!ground) return null;
    if (!ground.trackStore) {
        ground.trackStore = new TrackStore(maxPiecesPerBlock);
    }
    return ground.trackStore;
}

/**
 * Classify a moving entity into weight class, visual track kind, track width,
 * wear weight per tile crossed, and owning side. Returns `null` for aircraft,
 * ships, embarked passengers, or inactive entities.
 */
export function classifyGroundMover(entity, movement = null) {
    if (!entity || !entity.active || entity.destroyed) return null;
    const unit = entity.getComponent?.("UnitComponent") || null;
    if (unit?.embarkedInId) return null;

    const mv = movement ?? entity.getComponent?.("MovementComponent") ?? null;
    const mc = mv?.movementClass || unit?.movementClass || null;
    if (mc === "air" || mc === "naval" || mc === "ship") return null;
    if (unit?.unitClass === "air" || unit?.unitClass === "naval") return null;

    const ac = entity.getComponent?.("AircraftComponent") || null;
    if (ac && (ac.altitude > 0 || (ac.state && ac.state !== "landed" && ac.state !== "idle"))) {
        return null;
    }

    const selectable = entity.getComponent?.("SelectableComponent") || null;
    const animal = entity.getComponent?.("AnimalComponent") || null;
    const unitType = unit?.unitType || "";
    const side = unit?.playerId ?? unit?.faction ?? null;

    if (mc === "infantry" || unit?.unitClass === "infantry" || (animal && !unit)) {
        return {
            weightClass: "infantry",
            pieceKind: "footprints",
            widthPx: selectable?.width || 14,
            wearWeight: 4,
            isTracked: false,
            side
        };
    }

    if (unit?.isHeavy || HEAVY_TYPES.has(unitType)) {
        const isTracked = mc === "tracked" || (mc !== "wheeled" && !/truck|tanker|rig/.test(unitType));
        return {
            weightClass: "heavy",
            pieceKind: isTracked ? "tank" : "truck",
            widthPx: selectable?.width || (isTracked ? 34 : 30),
            wearWeight: 22,
            isTracked,
            side
        };
    }

    if (mc === "tracked") {
        return {
            weightClass: "medium",
            pieceKind: "tank",
            widthPx: selectable?.width || 28,
            wearWeight: 16,
            isTracked: true,
            side
        };
    }

    if (MEDIUM_WHEELED_TYPES.has(unitType)) {
        return {
            weightClass: "medium",
            pieceKind: "truck",
            widthPx: selectable?.width || 26,
            wearWeight: 16,
            isTracked: false,
            side
        };
    }

    return {
        weightClass: "light",
        pieceKind: "light",
        widthPx: selectable?.width || 20,
        wearWeight: 10,
        isTracked: false,
        side
    };
}

/** Resolve track surface kind (`"snow"`, `"mud"`, `"sand"`, `"wet"`, `"grass"`) or `null` if unmarkable. */
export function resolveTrackSurface(tileMap, tx, ty) {
    if (!tileMap || !tileMap.terrain) return null;
    const w = tileMap.width;
    const h = tileMap.height;
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return null;
    const terrain = tileMap.terrain[ty * w + tx];
    if (!canChannelMarkTerrain(terrain, CH_WORN)) return null;
    if (tileMap.biome === "winter" || tileMap.wetState?.frozen) return "snow";
    const wetStep = getWetStepAt(tileMap, tx, ty);
    if (wetStep === WET_STEPS.MUD) return "mud";
    if (tileMap.biome === "desert" || terrain === T_SHORE) return "sand";
    if (wetStep === WET_STEPS.WET) return "wet";
    return "grass";
}

/** Record a world-space visual piece (`tank`, `truck`, `light`, `footprints`, `scorch`, `crater`). */
export function addGroundVisualPiece(tileMap, piece) {
    const ground = tileMap?.ground;
    if (!ground || !piece || !tileMap.terrain) return false;
    const ts = tileMap.tileSize || 48;
    const tx = mFloor((Number(piece.x) || 0) / ts);
    const ty = mFloor((Number(piece.y) || 0) / ts);
    if (tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) return false;
    const terrain = tileMap.terrain[ty * tileMap.width + tx];
    const ch = (piece.kind === "scorch" || piece.kind === "crater") ? CH_SHELLED : CH_WORN;
    if (!canChannelMarkTerrain(terrain, ch)) return false;

    const store = ensureTrackStore(ground, piece.maxPiecesPerBlock || MAX_PIECES_PER_BLOCK);
    store.addPiece(tx, ty, piece);
    if (typeof ground.markDirtyTile === "function") {
        ground.markDirtyTile(tx, ty);
    }
    return true;
}

/**
 * Marks behind a vehicle that stands ready when a match begins, as if it had just driven in (M105).
 * Only for the eye: no tile is worn by them. They end where the ground takes no marks.
 */
export function addArrivalTracks(tileMap, entity, { tiles = 4, rules = DEFAULT_TRACKS_AND_TRAILS_RULES } = {}) {
    const mover = classifyGroundMover(entity);
    const transform = entity?.getComponent?.("TransformComponent");
    if (!tileMap?.ground || !mover || !transform || mover.weightClass === "infantry") return 0;
    const ts = tileMap.tileSize || 48;
    const cfg = mergeRules(rules);
    const step = ts * cfg.pieceStepTiles;
    const heading = Number(transform.rotation) || 0;
    const count = mRound(tiles * ts / step);
    let x = transform.x, y = transform.y;
    let added = 0;
    for (let i = 0; i < count; i++) {
        const bend = heading + (i / count) * 0.35; // it came round a slight curve
        x -= Math.cos(bend) * step;
        y -= Math.sin(bend) * step;
        const surface = resolveTrackSurface(tileMap, mFloor(x / ts), mFloor(y / ts));
        if (!surface) break;
        addGroundVisualPiece(tileMap, {
            x, y, direction: bend, kind: mover.pieceKind, surface: surface === "wet" ? "mud" : surface,
            width: mover.widthPx, timeMs: -i * 150, fadeMs: cfg.trackFadeSeconds * 1000 * (1 - 0.6 * i / count),
            maxPiecesPerBlock: cfg.maxPiecesPerBlock
        });
        added++;
    }
    return added;
}

/**
 * Record one unit crossing tile `(tx, ty)` along heading `angleRad`.
 * Called once per tile entered (never per simulation step).
 */
export function recordTileCrossing(tileMap, tx, ty, mover, angleRad, nowMs = 0, rules = DEFAULT_TRACKS_AND_TRAILS_RULES) {
    const crossed = markTileCrossing(tileMap, tx, ty, mover, angleRad, nowMs, rules);
    if (crossed.surface) pressPlants(tileMap, tx, ty, mover, angleRad, nowMs, mergeRules(rules));
    return crossed;
}

/** Small plants under a vehicle, or under many soldiers, lie flat the way it went (M25). */
function pressPlants(tileMap, tx, ty, mover, angleRad, nowMs, cfg) {
    const ground = tileMap.ground;
    const entry = ground.trackStore.getCrossing(ty * tileMap.width + tx);
    if (!entry) return;
    const isInfantry = mover.weightClass === "infantry";
    if (isInfantry && entry.footCount < mMax(1, mRound(cfg.mudFootprintMinSoldiers || 10))) return;
    const flags = entry.flags | CROSSING_FLAGS.PRESSED | (mover.weightClass === "heavy" ? CROSSING_FLAGS.PRESSED_HARD : 0);
    const dirByte = angleToByte(angleRad);
    // The picture is only painted again where plants change: they fall, or turn by more than an eighth of a circle
    const turned = mAbs(((dirByte - entry.dirByte + 384) & 255) - 128) > 32;
    if (flags !== entry.flags || turned) ground.markDirtyTile?.(tx, ty);
    entry.flags = flags;
    entry.dirByte = dirByte;
    entry.lastTimeMs = nowMs;
}

/** What plants show of a crossing: pressed, pressed hard, bare. 0 is untouched ground. */
function plantMarks(crossing, worn) {
    if (!crossing) return worn >= TRAIL_WORN_MIN ? BARE_MARK : 0;
    const bare = worn >= TRAIL_WORN_MIN || (worn > 0 && crossing.peakWorn >= TRAIL_WORN_MIN);
    return (crossing.flags & LOOK_FLAGS) | (bare ? BARE_MARK : 0);
}

const asPressed = (marks, dirByte) => (marks === 0 ? null : {
    bare: (marks & BARE_MARK) !== 0,
    hard: (marks & CROSSING_FLAGS.PRESSED_HARD) !== 0,
    flat: (marks & CROSSING_FLAGS.PRESSED) !== 0,
    direction: byteToAngle(dirByte)
});

/** How small plants on a tile stand (M25), as `{ flat, hard, bare, direction }`, or null where nothing went. */
export function getPressedPlants(ground, width, tx, ty) {
    const crossing = ground?.trackStore?.getCrossing(ty * width + tx) ?? null;
    return asPressed(plantMarks(crossing, ground?.getWorn(tx, ty) ?? 0), crossing?.dirByte ?? 0);
}

function markTileCrossing(tileMap, tx, ty, mover, angleRad, nowMs = 0, rules = DEFAULT_TRACKS_AND_TRAILS_RULES) {
    if (!tileMap?.ground || !mover) return { marked: false, surface: null, emitPiece: false, density: "one" };
    const surface = resolveTrackSurface(tileMap, tx, ty);
    if (!surface) return { marked: false, surface: null, emitPiece: false, density: "one" };

    const cfg = mergeRules(rules);
    const ground = tileMap.ground;
    const store = ensureTrackStore(ground, cfg.maxPiecesPerBlock);
    const idx = ty * tileMap.width + tx;
    const isInfantry = mover.weightClass === "infantry";
    const terrain = tileMap.terrain[idx];
    const prevWorn = ground.getWorn(tx, ty);
    const dirByte = angleToByte(angleRad);
    const burstWindowMs = mMax(1000, (cfg.footprintBurstWindowSec || 45) * 1000);
    const minSoldiers = mMax(1, mRound(cfg.mudFootprintMinSoldiers || 10));
    const trailMin = cfg.trailWornMin || TRAIL_WORN_MIN;

    if (surface === "snow") {
        const entry = store.ensureCrossing(idx);
        const add = isInfantry ? 12 : (mover.weightClass === "heavy" ? 26 : (mover.weightClass === "medium" ? 20 : 16));
        const nextWorn = mMin(255, prevWorn + add);
        ground.setWorn(tx, ty, nextWorn);
        entry.trafficAcc = mMin(255, entry.trafficAcc + mover.wearWeight);
        entry.dirByte = dirByte;
        entry.lastTimeMs = nowMs;
        entry.side = mover.side ?? entry.side;
        entry.flags |= isInfantry ? CROSSING_FLAGS.FOOTPRINTS : CROSSING_FLAGS.VEHICLE_TRACK;
        if (isInfantry) {
            if (nowMs - entry.footWindowMs > burstWindowMs) entry.footCount = 0;
            entry.footCount++;
            entry.footWindowMs = nowMs;
        }
        entry.peakWorn = mMax(entry.peakWorn, nextWorn);
        const density = entry.footCount >= 10 ? "many" : (entry.footCount >= 3 ? "few" : "one");
        return { marked: true, surface: "snow", emitPiece: true, density };
    }

    if (surface === "mud" || (surface === "wet" && !isInfantry && canTerrainTurnMuddy(terrain, tileMap.biome, tileMap.wetState?.frozen))) {
        const entry = store.ensureCrossing(idx);
        if (!isInfantry) {
            const add = mover.weightClass === "heavy" ? 30 : (mover.weightClass === "medium" ? 24 : 18);
            const nextWorn = mMin(255, prevWorn + add);
            ground.setWorn(tx, ty, nextWorn);
            if (surface === "wet") {
                const curWet = ground.getWet(tx, ty);
                if (curWet < MOISTURE_MUD_MIN) ground.setWet(tx, ty, MOISTURE_MUD_MIN);
            }
            entry.trafficAcc = mMin(255, entry.trafficAcc + mover.wearWeight);
            entry.dirByte = dirByte;
            entry.lastTimeMs = nowMs;
            entry.side = mover.side ?? entry.side;
            entry.flags |= CROSSING_FLAGS.VEHICLE_TRACK;
            entry.flags &= ~CROSSING_FLAGS.HARD_DRIED_RUTS;
            entry.wasMud = true;
            entry.peakWorn = mMax(entry.peakWorn, nextWorn);
            return { marked: true, surface: "mud", emitPiece: true, density: "one" };
        }
        if (entry.footWindowMs === 0 || nowMs - entry.footWindowMs > burstWindowMs) {
            entry.footCount = 0;
            entry.footWindowMs = nowMs;
        }
        entry.footCount++;
        entry.trafficAcc = mMin(255, entry.trafficAcc + mover.wearWeight);
        if (entry.footCount < minSoldiers) {
            if (entry.trafficAcc >= trailMin) {
                ground.setWorn(tx, ty, entry.trafficAcc);
                entry.peakWorn = mMax(entry.peakWorn, entry.trafficAcc);
                entry.dirByte = dirByte;
                entry.lastTimeMs = nowMs;
                entry.side = mover.side ?? entry.side;
                return { marked: true, surface: "mud", emitPiece: false, density: "one" };
            }
            return { marked: false, surface: "mud", emitPiece: false, density: "one" };
        }
        const nextWorn = mMin(255, mMax(prevWorn, 24) + 4);
        ground.setWorn(tx, ty, nextWorn);
        entry.dirByte = dirByte;
        entry.lastTimeMs = nowMs;
        entry.side = mover.side ?? entry.side;
        entry.flags |= CROSSING_FLAGS.FOOTPRINTS;
        entry.wasMud = true;
        entry.peakWorn = mMax(entry.peakWorn, nextWorn);
        return { marked: true, surface: "mud", emitPiece: true, density: entry.footCount >= 18 ? "many" : "few" };
    }

    if (surface === "sand") {
        const entry = store.ensureCrossing(idx);
        if (!isInfantry) {
            const add = mover.weightClass === "heavy" ? 22 : (mover.weightClass === "medium" ? 16 : 12);
            const nextWorn = mMin(255, prevWorn + add);
            ground.setWorn(tx, ty, nextWorn);
            entry.trafficAcc = mMin(255, entry.trafficAcc + mover.wearWeight);
            entry.dirByte = dirByte;
            entry.lastTimeMs = nowMs;
            entry.side = mover.side ?? entry.side;
            entry.flags |= CROSSING_FLAGS.VEHICLE_TRACK;
            entry.peakWorn = mMax(entry.peakWorn, nextWorn);
            return { marked: true, surface: "sand", emitPiece: true, density: "one" };
        }
        if (entry.footWindowMs === 0 || nowMs - entry.footWindowMs > burstWindowMs) {
            entry.footCount = 0;
            entry.footWindowMs = nowMs;
        }
        entry.footCount++;
        entry.trafficAcc = mMin(255, entry.trafficAcc + mover.wearWeight);
        if (entry.footCount < minSoldiers) {
            if (entry.trafficAcc >= trailMin) {
                ground.setWorn(tx, ty, entry.trafficAcc);
                entry.peakWorn = mMax(entry.peakWorn, entry.trafficAcc);
                entry.dirByte = dirByte;
                entry.lastTimeMs = nowMs;
                entry.side = mover.side ?? entry.side;
                return { marked: true, surface: "sand", emitPiece: false, density: "one" };
            }
            return { marked: false, surface: "sand", emitPiece: false, density: "one" };
        }
        const nextWorn = mMin(255, mMax(prevWorn, 18) + 3);
        ground.setWorn(tx, ty, nextWorn);
        entry.dirByte = dirByte;
        entry.lastTimeMs = nowMs;
        entry.side = mover.side ?? entry.side;
        entry.flags |= CROSSING_FLAGS.FOOTPRINTS;
        entry.peakWorn = mMax(entry.peakWorn, nextWorn);
        return { marked: true, surface: "sand", emitPiece: true, density: entry.footCount >= 18 ? "many" : "few" };
    }

    // Normal grass (or wet infantry): heavy vehicles press grass flat immediately; others build bare trails over repeated trips.
    const entry = store.ensureCrossing(idx);
    if (!isInfantry && mover.weightClass === "heavy") {
        entry.trafficAcc = mMin(255, entry.trafficAcc + mover.wearWeight);
        const nextWorn = mMin(255, mMax(prevWorn + 18, entry.trafficAcc >= trailMin ? entry.trafficAcc : 0));
        ground.setWorn(tx, ty, nextWorn);
        entry.dirByte = dirByte;
        entry.lastTimeMs = nowMs;
        entry.side = mover.side ?? entry.side;
        entry.flags |= CROSSING_FLAGS.VEHICLE_TRACK;
        entry.peakWorn = mMax(entry.peakWorn, nextWorn);
        return { marked: true, surface: "grass", emitPiece: true, density: "one" };
    }

    entry.trafficAcc = mMin(255, entry.trafficAcc + mover.wearWeight);
    if (isInfantry && surface === "wet") {
        if (entry.footWindowMs === 0 || nowMs - entry.footWindowMs > burstWindowMs) {
            entry.footCount = 0;
            entry.footWindowMs = nowMs;
        }
        entry.footCount++;
        if (entry.footCount >= minSoldiers) {
            const nextWorn = mMin(255, mMax(prevWorn, 24) + 4);
            ground.setWorn(tx, ty, nextWorn);
            entry.dirByte = dirByte;
            entry.lastTimeMs = nowMs;
            entry.side = mover.side ?? entry.side;
            entry.flags |= CROSSING_FLAGS.FOOTPRINTS;
            entry.peakWorn = mMax(entry.peakWorn, nextWorn);
            return { marked: true, surface: "mud", emitPiece: true, density: entry.footCount >= 18 ? "many" : "few" };
        }
    }

    if (entry.trafficAcc >= trailMin || prevWorn >= trailMin) {
        const nextWorn = mMin(255, mMax(prevWorn, entry.trafficAcc));
        ground.setWorn(tx, ty, nextWorn);
        entry.dirByte = dirByte;
        entry.lastTimeMs = nowMs;
        entry.side = mover.side ?? entry.side;
        entry.peakWorn = mMax(entry.peakWorn, nextWorn);
        if (!isInfantry) {
            entry.flags |= CROSSING_FLAGS.VEHICLE_TRACK;
            return { marked: true, surface: "grass", emitPiece: true, density: "one" };
        }
        return { marked: true, surface: "grass", emitPiece: false, density: "one" };
    }

    return { marked: false, surface, emitPiece: false, density: "one" };
}

/** Walk all tiles crossed along `(tx0, ty0) -> (tx1, ty1)`, excluding `(tx0, ty0)`. */
function walkTilesCrossed(tx0, ty0, tx1, ty1, cb) {
    let x = tx0;
    let y = ty0;
    const dx = mAbs(tx1 - tx0);
    const dy = mAbs(ty1 - ty0);
    const sx = tx0 < tx1 ? 1 : -1;
    const sy = ty0 < ty1 ? 1 : -1;
    let err = dx - dy;
    let guard = dx + dy + 2;
    while ((x !== tx1 || y !== ty1) && guard-- > 0) {
        const e2 = err * 2;
        if (e2 > -dy) {
            err -= dy;
            x += sx;
        }
        if (e2 < dx) {
            err += dx;
            y += sy;
        }
        cb(x, y);
    }
}

/**
 * Update per-entity crossing and half-tile visual piece emission.
 * Counts tiles crossed (not sim ticks) and emits visual pieces strictly by
 * world distance (`pieceStepTiles * tileSize`), independent of speed/frame rate.
 */
export function stepUnitMovementTracks(tileMap, entity, transform, movement, nowMs, unitTrackers, rules = DEFAULT_TRACKS_AND_TRAILS_RULES) {
    if (!tileMap?.ground || !entity || !transform || !unitTrackers) return 0;
    const mc = movement?.movementClass;
    if (mc === "air" || mc === "naval" || mc === "ship") {
        unitTrackers.delete(entity.id);
        return 0;
    }

    const x = transform.x;
    const y = transform.y;
    const prev = unitTrackers.get(entity.id);
    if (prev && mAbs(x - prev.x) < 0.01 && mAbs(y - prev.y) < 0.01) {
        return 0;
    }

    const ts = tileMap.tileSize || 48;
    const tx = mFloor(x / ts);
    const ty = mFloor(y / ts);
    let mover;
    if (!prev) {
        mover = classifyGroundMover(entity, movement);
        if (!mover) {
            unitTrackers.delete(entity.id);
            return 0;
        }
        unitTrackers.set(entity.id, {
            x,
            y,
            tx,
            ty,
            distCarryPx: 0,
            mover,
            unitRef: entity.getComponent?.("UnitComponent") || null,
            acRef: entity.getComponent?.("AircraftComponent") || null,
            settled: false
        });
        return 0;
    }

    if (!entity.active || entity.destroyed) {
        unitTrackers.delete(entity.id);
        return 0;
    }
    if (prev.unitRef?.embarkedInId) return 0;
    const ac = prev.acRef;
    if (ac && (ac.altitude > 0 || (ac.state && ac.state !== "landed" && ac.state !== "idle"))) {
        return 0;
    }
    mover = prev.mover;

    const dx = x - prev.x;
    const dy = y - prev.y;
    const dist = mHypot(dx, dy);
    if (dist < 0.01) return 0;

    // Reset silently on large teleport / map shift mismatches
    if (dist > ts * 8) {
        prev.x = x;
        prev.y = y;
        prev.tx = tx;
        prev.ty = ty;
        prev.distCarryPx = 0;
        return 0;
    }

    const cfg = mergeRules(rules);
    const angle = mAtan2(dy, dx);
    let emitted = 0;

    // 1. Per-tile crossing metadata (never per sim step)
    if (tx !== prev.tx || ty !== prev.ty) {
        walkTilesCrossed(prev.tx, prev.ty, tx, ty, (cx, cy) => {
            recordTileCrossing(tileMap, cx, cy, mover, angle, nowMs, cfg);
        });
    }

    // 2. Visual piece emission every `pieceStepTiles * tileSize` driven
    const stepPx = mMax(4, (cfg.pieceStepTiles || 0.5) * ts);
    const startCarry = prev.distCarryPx;
    const total = startCarry + dist;
    const trailMin = cfg.trailWornMin || TRAIL_WORN_MIN;
    const ground = tileMap.ground;
    const isInfantry = mover.weightClass === "infantry";
    const fadeMs = (cfg.trackFadeSeconds || 300) * 1000;

    if (total >= stepPx) {
        const invDist = 1 / dist;
        let d = stepPx - startCarry;
        while (d <= dist + 1e-6) {
            const frac = clamp(d * invDist, 0, 1);
            const px = prev.x + dx * frac;
            const py = prev.y + dy * frac;
            const ptx = mFloor(px / ts);
            const pty = mFloor(py / ts);
            const surface = resolveTrackSurface(tileMap, ptx, pty);
            if (surface) {
                const idx = pty * tileMap.width + ptx;
                const worn = ground.getWorn(ptx, pty);
                const crossing = ground.trackStore?.getCrossing(idx);
                let shouldEmit = false;
                let pieceSurface = surface === "wet" ? "mud" : surface;
                let density = "one";

                if (surface === "snow") {
                    shouldEmit = true;
                    pieceSurface = "snow";
                    density = crossing && crossing.footCount >= 10 ? "many" : (crossing && crossing.footCount >= 3 ? "few" : "one");
                } else if (surface === "mud" || surface === "sand" || (surface === "wet" && !isInfantry)) {
                    if (!isInfantry) {
                        shouldEmit = true;
                    } else if (crossing && (crossing.flags & CROSSING_FLAGS.FOOTPRINTS)) {
                        shouldEmit = true;
                        density = crossing.footCount >= 18 ? "many" : "few";
                    }
                } else if (!isInfantry && (mover.weightClass === "heavy" || worn >= trailMin)) {
                    shouldEmit = true;
                    pieceSurface = "grass";
                }

                if (shouldEmit) {
                    addGroundVisualPiece(tileMap, {
                        x: px,
                        y: py,
                        direction: angle,
                        kind: mover.pieceKind,
                        surface: pieceSurface,
                        width: mover.widthPx,
                        timeMs: nowMs,
                        density,
                        fadeMs,
                        maxPiecesPerBlock: cfg.maxPiecesPerBlock
                    });
                    emitted++;
                }
            }
            d += stepPx;
        }
        prev.distCarryPx = total - mFloor(total / stepPx) * stepPx;
    } else {
        prev.distCarryPx = total;
    }

    prev.x = x;
    prev.y = y;
    prev.tx = tx;
    prev.ty = ty;
    return emitted;
}

/** O(1) track metadata query for rules & U26 vigilance checks. */
export function getTileTrackInfo(tileMap, tx, ty) {
    const ground = tileMap?.ground;
    if (!ground || !tileMap.terrain) return null;
    if (tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) return null;
    const idx = ty * tileMap.width + tx;
    const worn = ground.getWorn(tx, ty);
    const crossing = ground.trackStore?.getCrossing(idx) || null;
    const flags = crossing ? crossing.flags & ~LOOK_FLAGS : 0;
    if (worn === 0 && flags === 0) return null;
    return {
        worn,
        direction: crossing ? byteToAngle(crossing.dirByte) : 0,
        lastTimeMs: crossing ? crossing.lastTimeMs : 0,
        side: crossing ? crossing.side : null,
        hasVehicleTrack: (flags & CROSSING_FLAGS.VEHICLE_TRACK) !== 0,
        hasFootprints: (flags & CROSSING_FLAGS.FOOTPRINTS) !== 0,
        hardDriedRuts: (flags & CROSSING_FLAGS.HARD_DRIED_RUTS) !== 0,
        isTrail: worn >= TRAIL_WORN_MIN
    };
}

/**
 * Advance track fading (~5 min), trail fading (~10 min), rain footprint wash,
 * rain turning trails to mud first, dried mud hard ruts, and snowfall cover.
 * Returns `{ visited, mudChangedBounds }`.
 */
export function stepTracksAndTrails(tileMap, deltaSeconds, {
    rainAmount = 0,
    snowAmount = 0,
    stepSeq = 0,
    nowMs = 0,
    maxBlocks = undefined,
    rules = DEFAULT_TRACKS_AND_TRAILS_RULES
} = {}) {
    const ground = tileMap?.ground;
    const dt = Number(deltaSeconds) || 0;
    if (!ground || dt <= 0) return { visited: 0, mudChangedBounds: null };

    const cfg = mergeRules(rules);
    const store = ground.trackStore;
    if (ground.blockCount === 0 && (!store || store.isEmpty())) {
        return { visited: 0, mudChangedBounds: null };
    }

    const w = tileMap.width;
    const h = tileMap.height;
    const ts = tileMap.tileSize || 48;
    const rain = mMax(0, Number(rainAmount) || 0);
    const snow = mMax(0, Number(snowAmount) || 0);
    const trailMin = cfg.trailWornMin || TRAIL_WORN_MIN;
    const trackFadeSec = mMax(1, cfg.trackFadeSeconds || 300);
    const trailFadeSec = mMax(1, cfg.trailFadeSeconds || 600);
    const washSec = mMax(1, cfg.rainFootprintWashSeconds || 24);
    const snowMult = snow > 0 ? (1 + (cfg.snowCoverSpeedup || 2.5) * snow) : 1;
    const trailMudRate = (MOISTURE_MUD_MIN + 15) / mMax(1, cfg.rainTrailToMudSeconds || 28);
    const isSnowBiome = tileMap.biome === "winter" || Boolean(tileMap.wetState?.frozen);

    let mudMinX = Infinity;
    let mudMinY = Infinity;
    let mudMaxX = -1;
    let mudMaxY = -1;

    const recordMud = (tx, ty) => {
        if (tx < mudMinX) mudMinX = tx;
        if (ty < mudMinY) mudMinY = ty;
        if (tx > mudMaxX) mudMaxX = tx;
        if (ty > mudMaxY) mudMaxY = ty;
    };

    let visited = 0;
    if (ground.blockCount > 0) {
        const limit = maxBlocks !== undefined
            ? mMin(ground.blockCount, mMax(1, mTrunc(maxBlocks)))
            : mMin(ground.blockCount, ground.maxBlocksPerStep || 4);
        const blockDt = dt * (ground.blockCount / limit);
        const wornOffset = CH_WORN << 10;

        visited = ground.step({
            maxBlocks: limit,
            cursorKey: "tracks",
            wetDecay: 0,
            burntDecay: 0,
            shelledDecay: 0,
            crystalDecay: 0,
            wornDecay: 0,
            visitor: (block) => {
                if (block.channelCounts[CH_WORN] === 0) return;
                const data = block.data;
                const baseTx = block.bx << GROUND_BLOCK_SHIFT;
                const baseTy = block.by << GROUND_BLOCK_SHIFT;

                for (let i = 0; i < 1024; i++) {
                    let cur = data[wornOffset | i];
                    if (cur === 0) continue;
                    const tx = baseTx + (i & GROUND_BLOCK_MASK);
                    const ty = baseTy + (i >> GROUND_BLOCK_SHIFT);
                    if (tx >= w || ty >= h) continue;
                    const idx = ty * w + tx;
                    const meta = store?.getCrossing(idx) || null;
                    const terrain = tileMap.terrain[idx];
                    const needWet = rain > 0 || Boolean(meta && meta.wasMud);
                    const wetStep = needWet ? getWetStepAt(tileMap, tx, ty) : -1;
                    const isTrail = cur >= trailMin;

                    // 1. Trails turn to mud first in rain
                    if (rain > 0 && isTrail && canTerrainTurnMuddy(terrain, tileMap.biome, tileMap.wetState?.frozen)) {
                        const prevWet = ground.getWet(tx, ty);
                        const wetInc = mRound(trailMudRate * rain * blockDt);
                        if (wetInc > 0 && prevWet < MOISTURE_MUD_MIN + 15) {
                            const nextWet = mMin(255, mMax(prevWet, 175) + wetInc);
                            ground.setWet(tx, ty, nextWet);
                            if (wetStep < WET_STEPS.MUD && nextWet >= MOISTURE_MUD_MIN) {
                                recordMud(tx, ty);
                            }
                        }
                    }

                    // 2. Mud drying hardens ruts until the next rain
                    if (meta) {
                        if (meta.wasMud && wetStep < WET_STEPS.MUD && rain <= 0) {
                            meta.flags |= CROSSING_FLAGS.HARD_DRIED_RUTS;
                            meta.wasMud = false;
                            if (cur < HARD_RUT_WORN_FLOOR) {
                                cur = HARD_RUT_WORN_FLOOR;
                                ground.setWorn(tx, ty, cur);
                            }
                        } else if (rain > 0 && (meta.flags & CROSSING_FLAGS.HARD_DRIED_RUTS) && wetStep >= WET_STEPS.DAMP) {
                            meta.flags &= ~CROSSING_FLAGS.HARD_DRIED_RUTS;
                        }
                    }

                    // 3. Rain washes footprints away quickly
                    if (rain > 0 && meta && (meta.flags & CROSSING_FLAGS.FOOTPRINTS)) {
                        const hasVehicle = (meta.flags & CROSSING_FLAGS.VEHICLE_TRACK) !== 0;
                        const targetWorn = isTrail ? cur : (hasVehicle ? cur : 0);
                        if (targetWorn < cur) {
                            const expected = (mMax(24, meta.peakWorn || cur) / washSec) * rain * blockDt;
                            const whole = mFloor(expected);
                            const frac = expected - whole;
                            const dec = whole + (stepRoll1024(tx, ty, stepSeq, 911) < frac * 1024 ? 1 : 0);
                            const next = mMax(targetWorn, cur - dec);
                            if (next !== cur) ground.setWorn(tx, ty, next);
                            if (next <= 0) {
                                meta.flags &= ~CROSSING_FLAGS.FOOTPRINTS;
                                meta.footCount = 0;
                                store.washFootprintsAtTile(tx, ty, ts);
                            }
                        } else {
                            // Still wash footprint marks from vehicle/trail tiles
                            meta.flags &= ~CROSSING_FLAGS.FOOTPRINTS;
                            meta.footCount = 0;
                            store.washFootprintsAtTile(tx, ty, ts);
                        }
                        if (block.nonZero === 0) return;
                        continue;
                    }

                    // 4. Hard dried ruts persist until the next rain
                    if (meta && (meta.flags & CROSSING_FLAGS.HARD_DRIED_RUTS) && rain <= 0) {
                        if (cur > HARD_RUT_WORN_FLOOR && (nowMs <= 0 || nowMs - meta.lastTimeMs >= 2000)) {
                            const expected = (mMax(HARD_RUT_WORN_FLOOR, meta.peakWorn || cur) / trailFadeSec) * blockDt;
                            const whole = mFloor(expected);
                            const frac = expected - whole;
                            const dec = whole + (stepRoll1024(tx, ty, stepSeq, 953) < frac * 1024 ? 1 : 0);
                            if (dec > 0) ground.setWorn(tx, ty, mMax(HARD_RUT_WORN_FLOOR, cur - dec));
                        }
                        continue;
                    }

                    // 5. Normal linear fading (~5 min tracks, ~10 min trails); snowfall covers snow tracks sooner
                    if (meta && nowMs > 0 && nowMs - meta.lastTimeMs < 2000) continue;
                    const wasTrail = isTrail || (meta?.peakWorn || 0) >= trailMin;
                    const baseFade = wasTrail ? trailFadeSec : trackFadeSec;
                    const peakRef = wasTrail
                        ? mMax(180, meta?.peakWorn || cur)
                        : (meta ? mMax(26, meta.peakWorn || 30) : 180 * (trackFadeSec / trailFadeSec));
                    const rate = (peakRef / baseFade) * (isSnowBiome ? snowMult : 1);
                    const expected = rate * blockDt;
                    const whole = mFloor(expected);
                    const frac = expected - whole;
                    const dec = whole + (stepRoll1024(tx, ty, stepSeq, 997) < frac * 1024 ? 1 : 0);
                    if (dec > 0) {
                        const next = cur > dec ? cur - dec : 0;
                        ground.setWorn(tx, ty, next);
                        if (next === 0 && meta) {
                            meta.flags &= ~(CROSSING_FLAGS.VEHICLE_TRACK | CROSSING_FLAGS.FOOTPRINTS);
                            meta.footCount = 0;
                            if (meta.trafficAcc <= 0 && (meta.flags & LOOK_FLAGS) === 0) store.tileCrossings.delete(idx);
                        }
                        if (block.nonZero === 0) return;
                    }
                }
            }
        });
    }

    // Decay unpromoted traffic accumulation & prune empty crossing records
    if (store && store.tileCrossings.size > 0 && (dt >= 1 || (stepSeq & 31) === 0)) {
        const trafficDecay = mMax(1, mRound((trailMin / trackFadeSec) * dt * 4));
        for (const [idx, meta] of store.tileCrossings) {
            const tx = idx % w;
            const ty = (idx / w) | 0;
            const worn = ground.getWorn(tx, ty);
            // Plants stand up again when nobody came by for as long as a track takes to fade
            if ((meta.flags & LOOK_FLAGS) !== 0 && nowMs - meta.lastTimeMs >= trackFadeSec * 1000) {
                meta.flags &= ~LOOK_FLAGS;
                ground.markDirtyTile?.(tx, ty);
            }
            if (worn === 0 && (meta.flags & (CROSSING_FLAGS.VEHICLE_TRACK | CROSSING_FLAGS.FOOTPRINTS)) === 0) {
                if (nowMs <= 0 || nowMs - meta.lastTimeMs >= 2000) {
                    meta.trafficAcc = mMax(0, meta.trafficAcc - trafficDecay);
                }
                if (meta.trafficAcc === 0 && meta.footCount === 0 && (meta.flags & LOOK_FLAGS) === 0) {
                    store.tileCrossings.delete(idx);
                }
            }
        }
    }

    if (store && store.pieceBlocks.size > 0 && nowMs > 0 && (dt >= 1 || (stepSeq & 63) === 0)) {
        store.pruneExpiredPieces(nowMs, {
            rainAmount: rain,
            snowAmount: snow,
            snowCoverSpeedup: cfg.snowCoverSpeedup || 2.5
        });
    }

    const mudChangedBounds = mudMaxX >= mudMinX && mudMaxY >= mudMinY
        ? { minX: mudMinX, minY: mudMinY, maxX: mudMaxX, maxY: mudMaxY }
        : null;
    return { visited, mudChangedBounds };
}

/**
 * Snapshot memory for Fog-of-War ground visibility (M23 #8):
 * Players see tracks, footprints, and trails strictly as they last saw each tile,
 * never revealing unseen enemy activity through fog or shroud.
 */
export class GroundSightMemory {
    constructor(width, height) {
        this.width = mMax(0, mTrunc(width));
        this.height = mMax(0, mTrunc(height));
        const total = this.width * this.height;
        this.seenAtMs = new I32(total).fill(-1);
        this.seenWorn = new U8(total);
        this.seenPlants = new U8(total);
        this.seenDir = new U8(total);
        this.wholeMap = false;
        this._lastSyncMs = -1;
        this._lastVisVersion = -1;
    }

    resize(newWidth, newHeight, dx = 0, dy = 0) {
        const nw = mMax(0, mTrunc(newWidth));
        const nh = mMax(0, mTrunc(newHeight));
        const nextSeen = new I32(nw * nh).fill(-1);
        const nextWorn = new U8(nw * nh);
        const nextPlants = new U8(nw * nh);
        const nextDir = new U8(nw * nh);
        for (let y = 0; y < this.height; y++) {
            const ny = y + dy;
            if (ny < 0 || ny >= nh) continue;
            for (let x = 0; x < this.width; x++) {
                const nx = x + dx;
                if (nx < 0 || nx >= nw) continue;
                const oi = y * this.width + x;
                const ni = ny * nw + nx;
                nextSeen[ni] = this.seenAtMs[oi];
                nextWorn[ni] = this.seenWorn[oi];
                nextPlants[ni] = this.seenPlants[oi];
                nextDir[ni] = this.seenDir[oi];
            }
        }
        this.width = nw;
        this.height = nh;
        this.seenAtMs = nextSeen;
        this.seenWorn = nextWorn;
        this.seenPlants = nextPlants;
        this.seenDir = nextDir;
        this._lastSyncMs = -1;
        this._lastVisVersion = -1;
    }

    sync(tileMap, visibilityGrid, viewerSides = [], nowMs = 0, { wholeMap = false, force = false } = {}) {
        if (!tileMap) return false;
        if (tileMap.width !== this.width || tileMap.height !== this.height) {
            this.resize(tileMap.width, tileMap.height, 0, 0);
        }
        this.wholeMap = Boolean(wholeMap);
        if (this.wholeMap || !visibilityGrid) return false;

        let visVersion = 0;
        const sides = Array.isArray(viewerSides) ? viewerSides : [];
        for (let s = 0; s < sides.length; s++) {
            visVersion += visibilityGrid.layers?.get(String(sides[s]))?.version || 0;
        }
        if (!force && visVersion === this._lastVisVersion && this._lastSyncMs >= 0 && mAbs(nowMs - this._lastSyncMs) < 250) {
            return false;
        }
        this._lastVisVersion = visVersion;
        this._lastSyncMs = nowMs;

        const w = this.width;
        const h = this.height;
        const ground = tileMap.ground;
        const seenAt = this.seenAtMs;
        const seenWorn = this.seenWorn;
        const { seenPlants, seenDir } = this;
        const stamp = mMax(0, mTrunc(nowMs));
        const crossings = ground?.trackStore?.tileCrossings || null;
        const hasCrossings = Boolean(crossings && crossings.size > 0);
        let changed = false;

        const total = w * h;
        const refArrays = [];
        let useFastRefCounts = Boolean(visibilityGrid.layers && sides.length > 0);
        if (useFastRefCounts) {
            for (let s = 0; s < sides.length; s++) {
                const rc = visibilityGrid.layers.get(String(sides[s]))?.refCounts;
                if (!rc || rc.length !== total) {
                    useFastRefCounts = false;
                    break;
                }
                refArrays.push(rc);
            }
        }

        if (useFastRefCounts) {
            const sideCount = refArrays.length;
            for (let idx = 0; idx < total; idx++) {
                let visible = false;
                for (let s = 0; s < sideCount; s++) {
                    if (refArrays[s][idx] > 0) {
                        visible = true;
                        break;
                    }
                }
                if (!visible) continue;
                const tx = idx % w;
                const ty = (idx / w) | 0;
                const prevSeen = seenAt[idx];
                const curWorn = ground ? ground.getWorn(tx, ty) : 0;
                const crossing = hasCrossings ? crossings.get(idx) : null;
                const newCrossing = prevSeen >= 0 && (crossing?.lastTimeMs ?? -1) > prevSeen;
                const marks = crossing || curWorn !== 0 ? plantMarks(crossing, curWorn) : 0;
                const firstRevealHasTracks = prevSeen < 0 && (
                    curWorn !== 0 || marks !== 0 || Boolean(ground?.trackStore?.hasPiecesInBlockForTile(tx, ty))
                );
                if (firstRevealHasTracks || (prevSeen >= 0 && (seenWorn[idx] !== curWorn || seenPlants[idx] !== marks || newCrossing))) {
                    changed = true;
                    ground?.markDirtyTile?.(tx, ty);
                }
                seenAt[idx] = stamp;
                seenWorn[idx] = curWorn;
                seenPlants[idx] = marks;
                if (marks !== 0) seenDir[idx] = crossing?.dirByte ?? 0;
            }
            return changed;
        }

        for (let ty = 0; ty < h; ty++) {
            const row = ty * w;
            for (let tx = 0; tx < w; tx++) {
                let visible = false;
                for (let s = 0; s < sides.length; s++) {
                    if (visibilityGrid.isTileVisible(sides[s], tx, ty)) {
                        visible = true;
                        break;
                    }
                }
                if (!visible) continue;
                const idx = row + tx;
                const prevSeen = seenAt[idx];
                const curWorn = ground ? ground.getWorn(tx, ty) : 0;
                const crossing = hasCrossings ? crossings.get(idx) : null;
                const newCrossing = prevSeen >= 0 && (crossing?.lastTimeMs ?? -1) > prevSeen;
                const marks = crossing || curWorn !== 0 ? plantMarks(crossing, curWorn) : 0;
                const firstRevealHasTracks = prevSeen < 0 && (
                    curWorn !== 0 || marks !== 0 || Boolean(ground?.trackStore?.hasPiecesInBlockForTile(tx, ty))
                );
                if (firstRevealHasTracks || (prevSeen >= 0 && (seenWorn[idx] !== curWorn || seenPlants[idx] !== marks || newCrossing))) {
                    changed = true;
                    ground?.markDirtyTile?.(tx, ty);
                }
                seenAt[idx] = stamp;
                seenWorn[idx] = curWorn;
                seenPlants[idx] = marks;
                if (marks !== 0) seenDir[idx] = crossing?.dirByte ?? 0;
            }
        }
        return changed;
    }

    getPerceivedWorn(tileMap, tx, ty) {
        const ground = tileMap?.ground;
        if (!ground) return 0;
        if (this.wholeMap) return ground.getWorn(tx, ty);
        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return 0;
        const idx = ty * this.width + tx;
        if (this.seenAtMs[idx] < 0) return 0;
        return this.seenWorn[idx];
    }

    /** How small plants on a tile stood when it was last in sight (M25), see `getPressedPlants`. */
    getPerceivedPlants(ground, tx, ty) {
        if (this.wholeMap) return getPressedPlants(ground, this.width, tx, ty);
        const idx = ty * this.width + tx;
        return this.seenAtMs[idx] < 0 ? null : asPressed(this.seenPlants[idx], this.seenDir[idx]);
    }

    isPieceVisible(piece, tileMap) {
        if (!piece || !tileMap) return false;
        if (this.wholeMap) return true;
        const ts = tileMap.tileSize || 48;
        const tx = mFloor(piece.x / ts);
        const ty = mFloor(piece.y / ts);
        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return false;
        const seenAt = this.seenAtMs[ty * this.width + tx];
        if (seenAt < 0) return false;
        return piece.timeMs <= seenAt;
    }
}
