/**
 * Neighbor-socket catalog, automatic tile selection, WFC rule builders, and
 * full-grid adjacency validation for 8-neighbor 3D cliffs (`n-cliffs-*`),
 * DS15 16-corner-mask Wang transitions (`terrain-*`, `n-quarry-*`), and
 * multi-stage quarry haul ramps (`ramp-*`, `haul-track`).
 *
 * Pure deterministic ESM: zero DOM, PIXI, or Math.random() dependencies.
 */

import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";

/** Cardinal neighbor directions in clockwise order. */
export const CARDINAL_DIRECTIONS = Object.freeze(["north", "east", "south", "west"]);
/** Diagonal corner neighbor directions in clockwise order. */
export const DIAGONAL_DIRECTIONS = Object.freeze(["nw", "ne", "se", "sw"]);
/** All 8 neighbor directions (cardinal followed by diagonal). */
export const ALL_DIRECTIONS = Object.freeze([...CARDINAL_DIRECTIONS, ...DIAGONAL_DIRECTIONS]);

/** Opposite direction lookup across all 8 directions. */
export const OPPOSITE_DIRECTION = Object.freeze({
    north: "south",
    south: "north",
    east: "west",
    west: "east",
    nw: "se",
    se: "nw",
    ne: "sw",
    sw: "ne"
});

/** Tile coordinate delta `[dx, dy]` for each of the 8 directions. */
export const DIRECTION_OFFSET = Object.freeze({
    north: Object.freeze([0, -1]),
    east: Object.freeze([1, 0]),
    south: Object.freeze([0, 1]),
    west: Object.freeze([-1, 0]),
    nw: Object.freeze([-1, -1]),
    ne: Object.freeze([1, -1]),
    se: Object.freeze([1, 1]),
    sw: Object.freeze([-1, 1])
});

/** Legacy DS15 12-frame cliff/ramp indices matching `AutoTiler.CLIFF_FRAME_INDEX`. */
export const CLIFF_LEGACY_FRAME_INDEX = Object.freeze({
    south: 0,
    north: 1,
    east: 2,
    west: 3,
    "corner-nw": 4,
    "corner-ne": 5,
    "corner-sw": 6,
    "corner-se": 7,
    "ramp-south": 8,
    "ramp-north": 9,
    "ramp-east": 10,
    "ramp-west": 11
});

/** Classic DS15 plateau-rim names mapped from their 8-neighbor topology code. */
export const CLIFF_CLASSIC_BY_CODE = Object.freeze({
    59: "south",
    206: "north",
    157: "east",
    103: "west",
    70: "corner-nw",
    140: "corner-ne",
    35: "corner-sw",
    25: "corner-se"
});

/** Reverse lookup from classic DS15 plateau-rim name to 8-neighbor topology code. */
export const CLIFF_CLASSIC_CODES = Object.freeze(
    Object.fromEntries(Object.entries(CLIFF_CLASSIC_BY_CODE).map(([code, name]) => [name, Number(code)]))
);

/** Canonical plateau-edge topology codes whose flanks match each cliff ramp sprite. */
export const CLIFF_RAMP_CANONICAL_CODE = Object.freeze({
    "ramp-south": 59,
    "ramp-north": 206,
    "ramp-east": 157,
    "ramp-west": 103
});

const RAMP_DIRS = Object.freeze(["north", "south", "east", "west"]);

/**
 * Compute canonical 8-neighbor cliff topology code in `[0..255]`:
 * bits: `n=1, e=2, s=4, w=8, cNW=16, cNE=32, cSE=64, cSW=128`.
 * Corners only participate when their two adjacent cardinals agree:
 *  - both 1 -> 2x2 plateau interior corner
 *  - both 0 -> 1-tile diagonal ridge link
 */
export function cliffTopologyCode(n, e, s, w, nw, ne, se, sw) {
    const bn = Boolean(n);
    const be = Boolean(e);
    const bs = Boolean(s);
    const bw = Boolean(w);
    const cNW = (bn === bw) && Boolean(nw) ? 1 : 0;
    const cNE = (bn === be) && Boolean(ne) ? 1 : 0;
    const cSE = (bs === be) && Boolean(se) ? 1 : 0;
    const cSW = (bs === bw) && Boolean(sw) ? 1 : 0;
    return (bn ? 1 : 0) | (be ? 2 : 0) | (bs ? 4 : 0) | (bw ? 8 : 0)
        | (cNW ? 16 : 0) | (cNE ? 32 : 0) | (cSE ? 64 : 0) | (cSW ? 128 : 0);
}

/** Enumerate all 81 valid cliff topology codes (`0..254`, excluding enclosed `255`). */
export function listValidCliffCodes() {
    const codes = [];
    for (let n = 0; n <= 1; n++) {
        for (let e = 0; e <= 1; e++) {
            for (let s = 0; s <= 1; s++) {
                for (let w = 0; w <= 1; w++) {
                    const nwVals = n === w ? [0, 1] : [0];
                    const neVals = n === e ? [0, 1] : [0];
                    const seVals = s === e ? [0, 1] : [0];
                    const swVals = s === w ? [0, 1] : [0];
                    for (const nw of nwVals) {
                        for (const ne of neVals) {
                            for (const se of seVals) {
                                for (const sw of swVals) {
                                    const code = cliffTopologyCode(n, e, s, w, nw, ne, se, sw);
                                    if (code !== 255) codes.push(code);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    return [...new Set(codes)].sort((a, b) => a - b);
}

/** Sprite animation name for a valid cliff topology code (`null` when enclosed `255`). */
export function cliffCodeToAnimName(code) {
    if (code === 255) return null;
    return CLIFF_CLASSIC_BY_CODE[code] || `c${code}`;
}

function formatNsSeam(left2x2, right2x2) {
    if (left2x2 && right2x2) return "plateau-ns";
    if (!left2x2 && right2x2) return "rim-west";
    if (left2x2 && !right2x2) return "rim-east";
    return "ridge-ns";
}

function formatEwSeam(top2x2, bot2x2) {
    if (top2x2 && bot2x2) return "plateau-ew";
    if (!top2x2 && bot2x2) return "rim-north";
    if (top2x2 && !bot2x2) return "rim-south";
    return "ridge-ew";
}

function cornerSocket(cardA, cardB, diag) {
    if (cardA && cardB && diag) return "plateau-2x2";
    if (!cardA && !cardB && diag) return "diag-bridge";
    return "open";
}

function legacyFrameFromCardinals(n, e, s, w, rampDir = null) {
    if (rampDir) return CLIFF_LEGACY_FRAME_INDEX[`ramp-${rampDir}`];
    if (!n && !w && s && e) return CLIFF_LEGACY_FRAME_INDEX["corner-nw"];
    if (!n && !e && s && w) return CLIFF_LEGACY_FRAME_INDEX["corner-ne"];
    if (!s && !w && (n || e)) return CLIFF_LEGACY_FRAME_INDEX["corner-sw"];
    if (!s && !e && (n || w)) return CLIFF_LEGACY_FRAME_INDEX["corner-se"];
    if (!s && (w || e || !n)) return CLIFF_LEGACY_FRAME_INDEX.south;
    if (!n && s) return CLIFF_LEGACY_FRAME_INDEX.north;
    if (!w && e) return CLIFF_LEGACY_FRAME_INDEX.west;
    if (!e && w) return CLIFF_LEGACY_FRAME_INDEX.east;
    return CLIFF_LEGACY_FRAME_INDEX.south;
}

function buildCliffSocketEntry(id, code, { isSolid = true, isRamp = false, rampDir = null, isEnclosed = false, animation = id } = {}) {
    if (!isSolid) {
        return Object.freeze({
            id,
            code: null,
            animation: null,
            isSolid: false,
            isRamp: false,
            rampDir: null,
            isEnclosed: false,
            legacyFrame: null,
            neighbors: Object.freeze({ n: false, e: false, s: false, w: false, cNW: false, cNE: false, cSE: false, cSW: false }),
            sockets: Object.freeze({
                north: "open",
                east: "open",
                south: "open",
                west: "open",
                nw: "open",
                ne: "open",
                se: "open",
                sw: "open"
            })
        });
    }

    const n = (code & 1) !== 0;
    const e = (code & 2) !== 0;
    const s = (code & 4) !== 0;
    const w = (code & 8) !== 0;
    const cNW = (code & 16) !== 0;
    const cNE = (code & 32) !== 0;
    const cSE = (code & 64) !== 0;
    const cSW = (code & 128) !== 0;

    return Object.freeze({
        id,
        code,
        animation,
        isSolid: true,
        isRamp,
        rampDir,
        isEnclosed,
        legacyFrame: isEnclosed ? null : legacyFrameFromCardinals(n, e, s, w, rampDir),
        neighbors: Object.freeze({ n, e, s, w, cNW, cNE, cSE, cSW }),
        sockets: Object.freeze({
            north: !n ? "open" : formatNsSeam(w && cNW, e && cNE),
            south: !s ? "open" : formatNsSeam(w && cSW, e && cSE),
            east: !e ? "open" : formatEwSeam(n && cNE, s && cSE),
            west: !w ? "open" : formatEwSeam(n && cNW, s && cSW),
            nw: cornerSocket(n, w, cNW),
            ne: cornerSocket(n, e, cNE),
            se: cornerSocket(s, e, cSE),
            sw: cornerSocket(s, w, cSW)
        })
    });
}

function createCliffTileSocketsCatalog() {
    const entries = {};
    for (const code of listValidCliffCodes()) {
        const id = cliffCodeToAnimName(code);
        entries[id] = buildCliffSocketEntry(id, code);
    }
    for (const [id, code] of Object.entries(CLIFF_RAMP_CANONICAL_CODE)) {
        const rampDir = id.slice("ramp-".length);
        entries[id] = buildCliffSocketEntry(id, code, { isRamp: true, rampDir });
    }
    entries.plateau = buildCliffSocketEntry("plateau", 255, { isEnclosed: true, animation: null });
    entries.ground = buildCliffSocketEntry("ground", null, { isSolid: false, animation: null });
    return Object.freeze(entries);
}

/**
 * Frozen socket catalog for all 81 valid 8-neighbor cliff animations, 4 cliff
 * ramps (`ramp-{north,south,east,west}`), `"plateau"` (enclosed `code === 255`),
 * and `"ground"` (open non-cliff cell). Total: 87 entries.
 */
export const CLIFF_TILE_SOCKETS = createCliffTileSocketsCatalog();

const CLIFF_SOCKET_LIST = Object.freeze(Object.values(CLIFF_TILE_SOCKETS));

/** Look up a cliff socket entry by animation ID, integer topology code (`0..255`), or `null` (`ground`). */
export function getCliffSocketEntry(tileOrCode) {
    if (tileOrCode === null || tileOrCode === undefined) return CLIFF_TILE_SOCKETS.ground;
    if (typeof tileOrCode === "number") {
        if (!Number.isInteger(tileOrCode) || tileOrCode < 0 || tileOrCode > 255) return null;
        if (tileOrCode === 255) return CLIFF_TILE_SOCKETS.plateau;
        const name = cliffCodeToAnimName(tileOrCode);
        return (name && Object.prototype.hasOwnProperty.call(CLIFF_TILE_SOCKETS, name))
            ? CLIFF_TILE_SOCKETS[name]
            : null;
    }
    if (typeof tileOrCode === "string" && Object.prototype.hasOwnProperty.call(CLIFF_TILE_SOCKETS, tileOrCode)) {
        return CLIFF_TILE_SOCKETS[tileOrCode];
    }
    return null;
}

function areEastWestCompatible(westEntry, eastEntry, strictTopology) {
    if (!westEntry.isSolid && !eastEntry.isSolid) return true;
    if (westEntry.isSolid && !eastEntry.isSolid) return !westEntry.neighbors.e && westEntry.sockets.east === "open";
    if (!westEntry.isSolid && eastEntry.isSolid) return !eastEntry.neighbors.w && eastEntry.sockets.west === "open";

    if (!westEntry.neighbors.e || !eastEntry.neighbors.w) return false;
    if (westEntry.sockets.east !== eastEntry.sockets.west) return false;
    if (!strictTopology) return true;

    const topBoth = westEntry.neighbors.n && eastEntry.neighbors.n;
    const botBoth = westEntry.neighbors.s && eastEntry.neighbors.s;
    return westEntry.neighbors.cNE === topBoth
        && eastEntry.neighbors.cNW === topBoth
        && westEntry.neighbors.cSE === botBoth
        && eastEntry.neighbors.cSW === botBoth;
}

function areNorthSouthCompatible(southEntry, northEntry, strictTopology) {
    if (!southEntry.isSolid && !northEntry.isSolid) return true;
    if (southEntry.isSolid && !northEntry.isSolid) return !southEntry.neighbors.n && southEntry.sockets.north === "open";
    if (!southEntry.isSolid && northEntry.isSolid) return !northEntry.neighbors.s && northEntry.sockets.south === "open";

    if (!southEntry.neighbors.n || !northEntry.neighbors.s) return false;
    if (southEntry.sockets.north !== northEntry.sockets.south) return false;
    if (!strictTopology) return true;

    const leftBoth = southEntry.neighbors.w && northEntry.neighbors.w;
    const rightBoth = southEntry.neighbors.e && northEntry.neighbors.e;
    return southEntry.neighbors.cNW === leftBoth
        && northEntry.neighbors.cSW === leftBoth
        && southEntry.neighbors.cNE === rightBoth
        && northEntry.neighbors.cSE === rightBoth;
}

function areNwSeCompatible(nwEntry, seEntry, strictTopology) {
    if (!nwEntry.isSolid && !seEntry.isSolid) return true;
    if (nwEntry.isSolid && !seEntry.isSolid) return !nwEntry.neighbors.cSE;
    if (!nwEntry.isSolid && seEntry.isSolid) return !seEntry.neighbors.cNW;

    if (nwEntry.sockets.se !== seEntry.sockets.nw) return false;
    if (!strictTopology) return true;

    if (nwEntry.neighbors.e !== seEntry.neighbors.n || nwEntry.neighbors.s !== seEntry.neighbors.w) return false;
    if (nwEntry.neighbors.e === nwEntry.neighbors.s) {
        return nwEntry.neighbors.cSE && seEntry.neighbors.cNW;
    }
    return true;
}

function areSwNeCompatible(swEntry, neEntry, strictTopology) {
    if (!swEntry.isSolid && !neEntry.isSolid) return true;
    if (swEntry.isSolid && !neEntry.isSolid) return !swEntry.neighbors.cNE;
    if (!swEntry.isSolid && neEntry.isSolid) return !neEntry.neighbors.cSW;

    if (swEntry.sockets.ne !== neEntry.sockets.sw) return false;
    if (!strictTopology) return true;

    if (swEntry.neighbors.n !== neEntry.neighbors.w || swEntry.neighbors.e !== neEntry.neighbors.s) return false;
    if (swEntry.neighbors.n === swEntry.neighbors.e) {
        return swEntry.neighbors.cNE && neEntry.neighbors.cSW;
    }
    return true;
}

/**
 * Symmetric compatibility test between two cliff/ramp/plateau/ground entries
 * across any of the 8 directions (`tileB` sits at `direction` relative to `tileA`).
 */
export function areCliffTilesCompatible(tileA, direction, tileB, options = {}) {
    const a = getCliffSocketEntry(tileA);
    const b = getCliffSocketEntry(tileB);
    if (!a || !b) return false;
    const strictTopology = options.strictTopology !== false;

    if (direction === "east") return areEastWestCompatible(a, b, strictTopology);
    if (direction === "west") return areEastWestCompatible(b, a, strictTopology);
    if (direction === "north") return areNorthSouthCompatible(a, b, strictTopology);
    if (direction === "south") return areNorthSouthCompatible(b, a, strictTopology);
    if (direction === "se") return areNwSeCompatible(a, b, strictTopology);
    if (direction === "nw") return areNwSeCompatible(b, a, strictTopology);
    if (direction === "ne") return areSwNeCompatible(a, b, strictTopology);
    if (direction === "sw") return areSwNeCompatible(b, a, strictTopology);
    return false;
}

function countUnconstrainedBits(entry, constraints) {
    let extra = 0;
    const n = entry.neighbors;
    const hasNorth = constraints.north !== undefined;
    const hasEast = constraints.east !== undefined;
    const hasSouth = constraints.south !== undefined;
    const hasWest = constraints.west !== undefined;

    if (!hasNorth && n.n) extra++;
    if (!hasEast && n.e) extra++;
    if (!hasSouth && n.s) extra++;
    if (!hasWest && n.w) extra++;

    const nwForced = hasNorth && hasWest && n.n && n.w;
    const neForced = hasNorth && hasEast && n.n && n.e;
    const seForced = hasSouth && hasEast && n.s && n.e;
    const swForced = hasSouth && hasWest && n.s && n.w;

    if (constraints.nw === undefined && !nwForced && n.cNW) extra++;
    if (constraints.ne === undefined && !neForced && n.cNE) extra++;
    if (constraints.se === undefined && !seForced && n.cSE) extra++;
    if (constraints.sw === undefined && !swForced && n.cSW) extra++;
    return extra;
}

/**
 * Find all cliff tile IDs whose directional sockets connect cleanly to every
 * neighbor specified in `constraints` (e.g. `{ north: "c5", east: "c10" }` or
 * `{ north: "west", east: "south", sockets: { south: "open" } }`).
 */
export function findConnectingCliffTiles(constraints = {}, options = {}) {
    const preferRamp = Boolean(options.preferRamp);
    const includeRamps = preferRamp || Boolean(options.includeRamps);
    const includePlateau = Boolean(options.includePlateau);
    const includeGround = Boolean(options.includeGround);
    const strictTopology = options.strictTopology !== false;
    const socketConstraints = constraints.sockets || null;

    const matches = [];
    for (const entry of CLIFF_SOCKET_LIST) {
        if (entry.isRamp && !includeRamps) continue;
        if (entry.isEnclosed && !includePlateau) continue;
        if (!entry.isSolid && !includeGround) continue;

        let ok = true;
        for (const dir of ALL_DIRECTIONS) {
            if (constraints[dir] !== undefined && !areCliffTilesCompatible(entry.id, dir, constraints[dir], { strictTopology })) {
                ok = false;
                break;
            }
            if (socketConstraints && socketConstraints[dir] !== undefined && entry.sockets[dir] !== socketConstraints[dir]) {
                ok = false;
                break;
            }
        }
        if (ok) matches.push(entry);
    }

    matches.sort((a, b) => {
        if (preferRamp && a.isRamp !== b.isRamp) return a.isRamp ? -1 : 1;
        if (!preferRamp && a.isRamp !== b.isRamp) return a.isRamp ? 1 : -1;

        const extraA = countUnconstrainedBits(a, constraints);
        const extraB = countUnconstrainedBits(b, constraints);
        if (extraA !== extraB) return extraA - extraB;

        const classicA = Object.prototype.hasOwnProperty.call(CLIFF_CLASSIC_CODES, a.id);
        const classicB = Object.prototype.hasOwnProperty.call(CLIFF_CLASSIC_CODES, b.id);
        if (classicA !== classicB) return classicA ? -1 : 1;

        return (a.code ?? -1) - (b.code ?? -1);
    });

    return matches.map((entry) => entry.id);
}

function deterministicCoordHash(x, y, salt = 91) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Automatically pick the single best cliff tile connecting to the given
 * neighbor constraints, plus a deterministic variant `frame` index.
 * Returns `null` when no tile satisfies the constraints.
 */
export function selectConnectingCliffTile(constraints = {}, options = {}) {
    const candidates = findConnectingCliffTiles(constraints, options);
    if (candidates.length === 0) return null;
    const entry = CLIFF_TILE_SOCKETS[candidates[0]];
    const versions = Math.max(1, options.versions ?? 1);
    let frame = 0;
    if (versions > 1) {
        if (typeof options.pickVariantFn === "function") {
            frame = Math.abs(Math.trunc(options.pickVariantFn(options.x ?? 0, options.y ?? 0, versions))) % versions;
        } else {
            frame = deterministicCoordHash(options.x ?? 0, options.y ?? 0, options.salt ?? 91) % versions;
        }
    }
    return { ...entry, frame, candidates };
}

/**
 * Single source of truth resolving the exact 8-neighbor cliff/ramp/plateau
 * socket entry at `(x, y)` from solidity and ramp predicates.
 */
export function resolveCliffTileAt(isSolidAt, isRampAt, x, y, width, height, explicitVariant = null, explicitDir = null) {
    if (explicitVariant && Object.prototype.hasOwnProperty.call(CLIFF_TILE_SOCKETS, explicitVariant)) {
        const explicit = CLIFF_TILE_SOCKETS[explicitVariant];
        if (explicit.isSolid && !explicit.isEnclosed) return explicit;
    }

    const inBounds = (nx, ny) => nx >= 0 && nx < width && ny >= 0 && ny < height;
    const solid = (nx, ny) => inBounds(nx, ny) && Boolean(isSolidAt(nx, ny));
    const n = solid(x, y - 1);
    const e = solid(x + 1, y);
    const s = solid(x, y + 1);
    const w = solid(x - 1, y);

    if (isRampAt && isRampAt(x, y)) {
        let dir;
        if (explicitDir && RAMP_DIRS.includes(explicitDir)) {
            dir = explicitDir;
        } else if (n && s && !(w && e)) {
            dir = (!w && e) ? "west" : "east";
        } else {
            dir = (!n && s) ? "north" : "south";
        }
        return CLIFF_TILE_SOCKETS[`ramp-${dir}`];
    }

    const nw = solid(x - 1, y - 1);
    const ne = solid(x + 1, y - 1);
    const se = solid(x + 1, y + 1);
    const sw = solid(x - 1, y + 1);
    const code = cliffTopologyCode(n, e, s, w, nw, ne, se, sw);
    if (code === 255) return CLIFF_TILE_SOCKETS.plateau;
    return CLIFF_TILE_SOCKETS[cliffCodeToAnimName(code)];
}

/** DS15 16-corner Wang mask socket table (`TL=1, TR=2, BR=4, BL=8`). */
export const WANG_MASK_SOCKETS = Object.freeze(
    Array.from({ length: 16 }, (_, mask) => {
        const tl = (mask & 1) ? 1 : 0;
        const tr = (mask & 2) ? 1 : 0;
        const br = (mask & 4) ? 1 : 0;
        const bl = (mask & 8) ? 1 : 0;
        return Object.freeze({
            mask,
            tl,
            tr,
            br,
            bl,
            sockets: Object.freeze({
                north: `${tl}-${tr}`,
                east: `${tr}-${br}`,
                south: `${bl}-${br}`,
                west: `${tl}-${bl}`,
                nw: `${tl}`,
                ne: `${tr}`,
                se: `${br}`,
                sw: `${bl}`
            })
        });
    })
);

function parseWangMask(maskOrName) {
    if (typeof maskOrName === "number") {
        return Number.isInteger(maskOrName) && maskOrName >= 0 && maskOrName <= 15 ? maskOrName : null;
    }
    if (typeof maskOrName === "string") {
        const trimmed = maskOrName.trim().toLowerCase();
        const m = /^m?(\d{1,2})$/.exec(trimmed);
        if (!m) return null;
        const val = Number(m[1]);
        return val >= 0 && val <= 15 ? val : null;
    }
    return null;
}

/** Symmetric compatibility check between two DS15 16-corner Wang masks across any of the 8 directions. */
export function areWangMasksCompatible(maskA, direction, maskB) {
    const a = parseWangMask(maskA);
    const b = parseWangMask(maskB);
    const opp = OPPOSITE_DIRECTION[direction];
    if (a === null || b === null || !opp) return false;
    return WANG_MASK_SOCKETS[a].sockets[direction] === WANG_MASK_SOCKETS[b].sockets[opp];
}

function countBits4(mask) {
    return (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);
}

/** Find all Wang masks (`0..15`) compatible with the specified neighbor masks and/or socket constraints. */
export function findConnectingWangMasks(constraints = {}) {
    const socketConstraints = constraints.sockets || null;
    const matches = [];
    for (const entry of WANG_MASK_SOCKETS) {
        let ok = true;
        for (const dir of ALL_DIRECTIONS) {
            if (constraints[dir] !== undefined && !areWangMasksCompatible(entry.mask, dir, constraints[dir])) {
                ok = false;
                break;
            }
            if (socketConstraints && socketConstraints[dir] !== undefined && entry.sockets[dir] !== socketConstraints[dir]) {
                ok = false;
                break;
            }
        }
        if (ok) matches.push(entry);
    }

    matches.sort((a, b) => {
        const bitsA = countBits4(a.mask);
        const bitsB = countBits4(b.mask);
        if (bitsA !== bitsB) return bitsA - bitsB;
        return a.mask - b.mask;
    });
    return matches.map((entry) => entry.mask);
}

/** Select the best-matching DS15 Wang mask (`0..15`) for neighbor constraints, or `null` if none match. */
export function selectConnectingWangMask(constraints = {}) {
    const candidates = findConnectingWangMasks(constraints);
    if (candidates.length === 0) return null;
    return { ...WANG_MASK_SOCKETS[candidates[0]], candidates };
}

/** Compute the DS15 dual-grid 16-corner mask at `(x, y)` for a depth predicate and threshold. */
export function computeDualCornerMaskAt(depthAt, x, y, minDepth = 1) {
    const cornerOf = (cx, cy) => (
        depthAt(cx - 1, cy - 1) >= minDepth
        && depthAt(cx, cy - 1) >= minDepth
        && depthAt(cx - 1, cy) >= minDepth
        && depthAt(cx, cy) >= minDepth
    ) ? 1 : 0;
    return cornerOf(x, y)
        | (cornerOf(x + 1, y) << 1)
        | (cornerOf(x + 1, y + 1) << 2)
        | (cornerOf(x, y + 1) << 3);
}

/** Map a quarry terrace layer (`"bench"` or `"deep"`) and corner mask (`0..15`) to its sprite animation name. */
export function quarryMaskToAnimation(layer, mask) {
    if (mask <= 0) return null;
    if (mask >= 15) return layer === "deep" ? "deep-floor" : "bench-flat";
    return layer === "deep" ? `deep-m${mask}` : `bench-m${mask}`;
}

function createQuarryRampSocketsCatalog() {
    const entries = {};
    entries.ground = Object.freeze({
        id: "ground",
        animation: null,
        frame: 0,
        direction: null,
        stage: null,
        lane: null,
        sockets: Object.freeze({ north: "ground", east: "ground", south: "ground", west: "ground" })
    });
    entries["deep-floor"] = Object.freeze({
        id: "deep-floor",
        animation: "deep-floor",
        frame: 0,
        direction: null,
        stage: null,
        lane: null,
        sockets: Object.freeze({ north: "deep-floor", east: "deep-floor", south: "deep-floor", west: "deep-floor" })
    });

    const haulSpecs = [
        [0, "north"],
        [1, "south"],
        [2, "west"],
        [3, "east"]
    ];
    for (const [frame, dir] of haulSpecs) {
        const sockets = { north: "deep-floor", east: "deep-floor", south: "deep-floor", west: "deep-floor" };
        sockets[dir] = `haul-${dir}`;
        const id = `haul-track:${frame}`;
        entries[id] = Object.freeze({
            id,
            animation: "haul-track",
            frame,
            direction: dir,
            stage: null,
            lane: null,
            sockets: Object.freeze(sockets)
        });
    }

    for (const dir of RAMP_DIRS) {
        const horiz = dir === "east" || dir === "west";
        const outDir = dir;
        const inDir = OPPOSITE_DIRECTION[dir];
        for (let stage = 0; stage < 3; stage++) {
            for (let lane = 0; lane < 4; lane++) {
                const id = `ramp-${dir}:s${stage}:l${lane}`;
                const sockets = {};
                sockets[outDir] = stage === 0 ? "ground" : `ramp-${dir}:grade:l${lane}`;
                if (stage === 2) {
                    sockets[inDir] = (lane === 1 || lane === 2) ? `haul-${dir}` : "deep-floor";
                } else {
                    sockets[inDir] = `ramp-${dir}:grade:l${lane}`;
                }
                const lowSide = horiz ? "north" : "west";
                const highSide = horiz ? "south" : "east";
                sockets[lowSide] = lane === 0 ? "flank-outer" : `ramp-${dir}:s${stage}:l${lane - 1}-l${lane}`;
                sockets[highSide] = lane === 3 ? "flank-outer" : `ramp-${dir}:s${stage}:l${lane}-l${lane + 1}`;
                entries[id] = Object.freeze({
                    id,
                    animation: `ramp-${dir}`,
                    frame: stage * 4 + lane,
                    direction: dir,
                    stage,
                    lane,
                    sockets: Object.freeze(sockets)
                });
            }
        }
    }

    return Object.freeze(entries);
}

/** Socket table for 3-stage x 4-lane quarry haul ramps, `haul-track:0..3`, `ground`, and `deep-floor`. */
export const QUARRY_RAMP_SOCKETS = createQuarryRampSocketsCatalog();

/** Symmetric cardinal compatibility test between two quarry ramp / haul-track socket IDs. */
export function areQuarryRampTilesCompatible(idA, direction, idB) {
    if (!CARDINAL_DIRECTIONS.includes(direction)) return false;
    const a = QUARRY_RAMP_SOCKETS[idA];
    const b = QUARRY_RAMP_SOCKETS[idB];
    if (!a || !b) return false;
    return a.sockets[direction] === b.sockets[OPPOSITE_DIRECTION[direction]];
}

/** Find all quarry ramp / haul-track tile IDs compatible with the specified cardinal neighbors. */
export function findConnectingQuarryRampTiles(constraints = {}) {
    const socketConstraints = constraints.sockets || null;
    const out = [];
    for (const entry of Object.values(QUARRY_RAMP_SOCKETS)) {
        let ok = true;
        for (const dir of CARDINAL_DIRECTIONS) {
            if (constraints[dir] !== undefined && !areQuarryRampTilesCompatible(entry.id, dir, constraints[dir])) {
                ok = false;
                break;
            }
            if (socketConstraints && socketConstraints[dir] !== undefined && entry.sockets[dir] !== socketConstraints[dir]) {
                ok = false;
                break;
            }
        }
        if (ok) out.push(entry.id);
    }
    return out;
}

/**
 * Build a `WaveFunctionCollapse`-compatible rule table from `CLIFF_TILE_SOCKETS`
 * (`up=north, down=south, left=west, right=east`).
 */
export function buildWfcRulesFromCliffSockets(options = {}) {
    const includeRamps = Boolean(options.includeRamps);
    const includePlateau = options.includePlateau !== false;
    const includeGround = options.includeGround !== false;
    const strictTopology = options.strictTopology !== false;

    const ids = CLIFF_SOCKET_LIST
        .filter((e) => (e.isRamp ? includeRamps : e.isEnclosed ? includePlateau : e.isSolid ? true : includeGround))
        .map((e) => e.id);

    const rules = {};
    for (const id of ids) {
        rules[id] = {
            adjacency: {
                up: ids.filter((other) => areCliffTilesCompatible(id, "north", other, { strictTopology })),
                down: ids.filter((other) => areCliffTilesCompatible(id, "south", other, { strictTopology })),
                left: ids.filter((other) => areCliffTilesCompatible(id, "west", other, { strictTopology })),
                right: ids.filter((other) => areCliffTilesCompatible(id, "east", other, { strictTopology }))
            },
            frequency: id === "ground" ? 2.5 : id === "plateau" ? 1.5 : 1.0
        };
    }
    return rules;
}

/** Build a `WaveFunctionCollapse`-compatible rule table from `WANG_MASK_SOCKETS` (`"m0".."m15"`). */
export function buildWfcRulesFromWangSockets() {
    const rules = {};
    for (let m = 0; m < 16; m++) {
        rules[`m${m}`] = {
            adjacency: {
                up: WANG_MASK_SOCKETS.filter((o) => areWangMasksCompatible(m, "north", o.mask)).map((o) => `m${o.mask}`),
                down: WANG_MASK_SOCKETS.filter((o) => areWangMasksCompatible(m, "south", o.mask)).map((o) => `m${o.mask}`),
                left: WANG_MASK_SOCKETS.filter((o) => areWangMasksCompatible(m, "west", o.mask)).map((o) => `m${o.mask}`),
                right: WANG_MASK_SOCKETS.filter((o) => areWangMasksCompatible(m, "east", o.mask)).map((o) => `m${o.mask}`)
            },
            frequency: 1.0
        };
    }
    return rules;
}

function isCliffLikeForValidation(tile) {
    if (typeof tile === "number") return tile === TERRAIN.CLIFF;
    return typeof tile === "string" && (tile.startsWith("rock-") || tile.startsWith("cliff-"));
}

function normalizeGridForSocketValidation(input) {
    if (Array.isArray(input)) {
        const height = input.length;
        const width = height > 0 ? input[0].length : 0;
        const cliffs = new Uint8Array(width * height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (isCliffLikeForValidation(input[y][x])) cliffs[y * width + x] = 1;
            }
        }
        return { width, height, cliffs, ramps: new Uint8Array(width * height), plateaus: new Uint8Array(width * height), rampDirections: null, cliffVariants: null };
    }
    const width = input.width || 0;
    const height = input.height || 0;
    const count = width * height;
    const srcTiles = input.tiles || [];
    const flags = input.flags || null;
    const cliffs = new Uint8Array(count);
    const ramps = new Uint8Array(count);
    const plateaus = input.plateaus || new Uint8Array(count);
    for (let i = 0; i < count; i++) {
        if (isCliffLikeForValidation(srcTiles[i])) cliffs[i] = 1;
        if (flags && (flags[i] & TILE_FLAGS.RAMP) !== 0) ramps[i] = 1;
    }
    return {
        width,
        height,
        cliffs,
        ramps,
        plateaus,
        rampDirections: input.rampDirections || null,
        cliffVariants: input.cliffVariants || null
    };
}

/**
 * Validate every adjacent horizontal, vertical, and diagonal socket across an
 * autotiled map grid (both DS15 corner-material edges and 8-neighbor cliffs).
 */
export function validateAutotileGridSockets(input, resolved = null) {
    const isResolvedOnly = !resolved && Array.isArray(input?.tiles) && input.tiles[0] && typeof input.tiles[0] === "object";
    const width = (resolved || input)?.width || 0;
    const height = (resolved || input)?.height || 0;
    const resTiles = isResolvedOnly ? input.tiles : (resolved?.tiles || null);
    const cornerGrid = isResolvedOnly ? input.cornerGrid : (resolved?.cornerGrid || input?.cornerGrid || null);
    const mismatches = [];
    let checkedEdges = 0;

    // 1. Validate DS15 corner-material edges between neighboring ground/transition tiles
    if (cornerGrid && width > 0 && height > 0) {
        const cw = width + 1;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i0 = y * cw + x;
                const tr = cornerGrid[i0 + 1];
                const br = cornerGrid[i0 + cw + 1];
                const bl = cornerGrid[i0 + cw];
                if (x + 1 < width) {
                    checkedEdges++;
                    const r0 = i0 + 1;
                    const rTL = cornerGrid[r0];
                    const rBL = cornerGrid[r0 + cw];
                    if (tr !== rTL || br !== rBL) {
                        mismatches.push({ layer: "wang", x, y, direction: "east", expected: `${tr}-${br}`, actual: `${rTL}-${rBL}` });
                    }
                }
                if (y + 1 < height) {
                    checkedEdges++;
                    const b0 = i0 + cw;
                    const bTL = cornerGrid[b0];
                    const bTR = cornerGrid[b0 + 1];
                    if (bl !== bTL || br !== bTR) {
                        mismatches.push({ layer: "wang", x, y, direction: "south", expected: `${bl}-${br}`, actual: `${bTL}-${bTR}` });
                    }
                }
            }
        }
    }

    // 2. Validate 8-neighbor cliff/ramp/plateau sockets
    if (!isResolvedOnly && width > 0 && height > 0) {
        const g = normalizeGridForSocketValidation(input);
        const isSolidAt = (nx, ny) => {
            const ni = ny * width + nx;
            return g.cliffs[ni] === 1 || g.ramps[ni] === 1 || g.plateaus[ni] === 1;
        };
        const isRampAt = (nx, ny) => g.ramps[ny * width + nx] === 1;
        const hasAdjCliff = (nx, ny) => (
            (ny > 0 && g.cliffs[(ny - 1) * width + nx] === 1)
            || (ny + 1 < height && g.cliffs[(ny + 1) * width + nx] === 1)
            || (nx > 0 && g.cliffs[ny * width + (nx - 1)] === 1)
            || (nx + 1 < width && g.cliffs[ny * width + (nx + 1)] === 1)
        );

        const cellIds = new Array(width * height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = y * width + x;
                const isCliffRamp = g.ramps[idx] === 1 && (hasAdjCliff(x, y) || (g.rampDirections && g.rampDirections.has(idx)));
                if (isCliffRamp) {
                    cellIds[idx] = resolveCliffTileAt(
                        isSolidAt, isRampAt, x, y, width, height,
                        null, g.rampDirections ? g.rampDirections.get(idx) : null
                    ).id;
                } else if (isSolidAt(x, y)) {
                    cellIds[idx] = resolveCliffTileAt(
                        isSolidAt, () => false, x, y, width, height,
                        g.cliffVariants ? g.cliffVariants.get(idx) : null, null
                    ).id;
                } else {
                    cellIds[idx] = "ground";
                }

                // Cross-check resolved AutoTiler output when provided
                if (resTiles && resTiles[idx]) {
                    const rt = resTiles[idx];
                    if (rt.kind === "cliff" || rt.kind === "ramp") {
                        const expected = CLIFF_TILE_SOCKETS[cellIds[idx]];
                        if (rt.cliffAnim !== expected.animation || rt.cliffCode !== expected.code) {
                            mismatches.push({
                                layer: "cliff-resolved",
                                x,
                                y,
                                direction: "self",
                                tileA: cellIds[idx],
                                tileB: rt.cliffAnim,
                                reason: "resolved cliffAnim/cliffCode differs from topology"
                            });
                        }
                    }
                }
            }
        }

        const forwardDirs = ["east", "south", "se", "sw"];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idA = cellIds[y * width + x];
                const entryA = CLIFF_TILE_SOCKETS[idA];
                for (const dir of forwardDirs) {
                    const [dx, dy] = DIRECTION_OFFSET[dir];
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
                    const idB = cellIds[ny * width + nx];
                    const entryB = CLIFF_TILE_SOCKETS[idB];
                    if (!entryA.isSolid && !entryB.isSolid) continue;
                    checkedEdges++;
                    const strictTopology = !entryA.isRamp && !entryB.isRamp;
                    if (!areCliffTilesCompatible(idA, dir, idB, { strictTopology })) {
                        mismatches.push({
                            layer: "cliff",
                            x,
                            y,
                            direction: dir,
                            tileA: idA,
                            tileB: idB,
                            socketA: entryA.sockets[dir],
                            socketB: entryB.sockets[OPPOSITE_DIRECTION[dir]]
                        });
                    }
                }
            }
        }
    } else if (resTiles && width > 0 && height > 0) {
        // Fallback when only resolved AutoTiler output is supplied
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const rt = resTiles[y * width + x];
                if (!rt || (rt.kind !== "cliff" && rt.kind !== "ramp") || !rt.cliffAnim) continue;
                const entryA = getCliffSocketEntry(rt.cliffAnim);
                if (!entryA) continue;
                for (const dir of ["east", "south", "se", "sw"]) {
                    const [dx, dy] = DIRECTION_OFFSET[dir];
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
                    const nb = resTiles[ny * width + nx];
                    if (!nb || (nb.kind !== "cliff" && nb.kind !== "ramp") || !nb.cliffAnim) continue;
                    const entryB = getCliffSocketEntry(nb.cliffAnim);
                    if (!entryB) continue;
                    checkedEdges++;
                    const strictTopology = !entryA.isRamp && !entryB.isRamp;
                    if (!areCliffTilesCompatible(entryA.id, dir, entryB.id, { strictTopology })) {
                        mismatches.push({
                            layer: "cliff",
                            x,
                            y,
                            direction: dir,
                            tileA: entryA.id,
                            tileB: entryB.id,
                            socketA: entryA.sockets[dir],
                            socketB: entryB.sockets[OPPOSITE_DIRECTION[dir]]
                        });
                    }
                }
            }
        }
    }

    return { ok: mismatches.length === 0, width, height, checkedEdges, mismatches };
}
