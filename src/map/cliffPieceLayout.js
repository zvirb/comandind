/**
 * Deterministic contour tracing, greedy non-repeating multi-tile cliff piece
 * layout, and canonical tile-table blocking (M52).
 *
 * Pure module (zero DOM, PIXI, Three.js, or Math.random):
 *  - Traces directed `terrainHeight` step contours (`Δh >= 1`) level by level.
 *  - Lays large matching pieces from `cliffPieceCatalog.js`:
 *      1. 2-level stacked terraces (`terrace-{south,west,east,north}`)
 *      2. 2-tile ramps & gaps with shoulders (`ramp-*`, `gap-*`)
 *      3. Diagonal slants (`slant-{se,sw,ne,nw}`)
 *      4. Outer & inner 90° corners (`outer-*`, `inner-*`)
 *      5. Open cliff ends (`end-{west,east,north,south}`)
 *      6. Straight runs partitioned into `{4, 3, 2}` longest-first,
 *         NEVER repeating the same piece length or variation twice in a row.
 *      7. Single leftover edges recorded in `fallbackEdges` / `fallbackTiles`
 *         for 1-tile `n-cliffs` / `n-quarry` fallback rendering.
 *  - Supports legacy maps & saves that hold `plateaus` or `>= 2x2` `TERRAIN.CLIFF`
 *    blocks at uniform height `0`.
 *  - Reads each placed piece's canonical tile table (`tiles.json`) so ground
 *    blocking (`CLIFF_BLOCK`) and drawn rock always come from the same source.
 */

import {
    CLIFF_SPEC_BY_NAME,
    CLIFF_TILE_TABLES,
    PIT_SPEC_BY_NAME,
    PIT_TILE_TABLES,
    isAwayFacingCliffPiece,
    pieceContourEdges
} from "./cliffPieceCatalog.js";

const TERRAIN_WATER = 0;
const TERRAIN_ROAD = 4;
const TERRAIN_CLIFF = 5;
const TERRAIN_CRYSTAL = 7;
const TERRAIN_BRIDGE = 8;

const FLAG_RAMP = 1;
const FLAG_RAMP_NS = 32;
const FLAG_RAMP_EW = 64;
const RAMP_ORIENTED = FLAG_RAMP_NS | FLAG_RAMP_EW;

// Walking (x0, y0) -> (x1, y1) keeps HIGH on LEFT, LOW on RIGHT (+x east, +y south).
// 0 = south face (eastward), 1 = west face (southward), 2 = north face (westward), 3 = east face (northward).
const DIR_NAME = ["south", "west", "north", "east"];
const DIR_DX = [1, 0, -1, 0];
const DIR_DY = [0, 1, 0, -1];

const STRAIGHT_LENGTHS = [4, 3, 2];

function edgeKey(level, x0, y0, x1, y1) {
    return `${level}:${x0},${y0}>${x1},${y1}`;
}

function posKey(x, y) {
    return `${x},${y}`;
}

function hashInt(a, b, c, seed) {
    let h = Math.imul(a | 0, 374761393)
        + Math.imul(b | 0, 668265263)
        + Math.imul(c | 0, 2147483647)
        + Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Partition a straight run of `total` unit edges into lengths from `{4, 3, 2}`
 * choosing the LONGEST piece that fits at each step, with NO two adjacent
 * pieces having the same length (and the first piece !== `prevLen`).
 * Returns `number[]` or `null` if `total < 2`.
 */
export function partitionStraightRun(total, prevLen = 0, allowedLengths = STRAIGHT_LENGTHS) {
    if (total < 2) return null;
    const lengths = allowedLengths.filter((k) => k >= 2).sort((a, b) => b - a);
    const memo = new Map();

    const solve = (rem, prev, strict) => {
        if (rem === 0) return [];
        if (rem < 2) return null;
        const key = `${rem}:${prev}:${strict ? 1 : 0}`;
        if (memo.has(key)) return memo.get(key);
        for (const k of lengths) {
            if (k > rem || (strict && k === prev)) continue;
            const tail = solve(rem - k, k, strict);
            if (tail !== null) {
                const res = [k, ...tail];
                memo.set(key, res);
                return res;
            }
        }
        memo.set(key, null);
        return null;
    };

    return solve(total, prevLen, true) ?? solve(total, prevLen, false);
}

/** Pick deterministic variation `0..2` avoiding `prevVersion`. */
function pickVersion(vx, vy, level, seed, prevVersion = -1) {
    const h = hashInt(vx, vy, level, seed);
    let v = h % 3;
    if (v === prevVersion) {
        v = (v + 1 + ((h >>> 3) & 1)) % 3;
    }
    return v;
}

function getTerrainArray(mapOrGrid) {
    return mapOrGrid?.terrain ?? mapOrGrid?.tiles ?? null;
}

function getHeightArray(mapOrGrid) {
    return mapOrGrid?.terrainHeight ?? mapOrGrid?.elevation ?? null;
}

function getFlagsArray(mapOrGrid) {
    return mapOrGrid?.flags ?? null;
}

function isAlignedRampStep(terrain, flags, effHeight, width, ax, ay, bx, by) {
    const ai = ay * width + ax;
    const bi = by * width + bx;
    if (terrain && (terrain[ai] === TERRAIN_BRIDGE || terrain[bi] === TERRAIN_BRIDGE)) {
        return true;
    }
    const diff = Math.abs(effHeight[ai] - effHeight[bi]);
    if (diff !== 1) return false;
    if (!flags) return false;
    const fA = flags[ai];
    const fB = flags[bi];
    const rampA = (fA & FLAG_RAMP) !== 0;
    const rampB = (fB & FLAG_RAMP) !== 0;
    if (!rampA && !rampB) return false;
    const axisBit = ax === bx ? FLAG_RAMP_NS : FLAG_RAMP_EW;
    const okA = (fA & RAMP_ORIENTED) === 0 || (fA & axisBit) !== 0;
    const okB = (fB & RAMP_ORIENTED) === 0 || (fB & axisBit) !== 0;
    if (rampA && !okA) return false;
    if (rampB && !okB) return false;
    return true;
}

/**
 * Derive an effective signed height grid from `terrainHeight` plus legacy
 * `plateaus` / contiguous `>= 2x2` `TERRAIN.CLIFF` blocks sitting at height 0.
 * Thin 1-tile legacy `TERRAIN.CLIFF` strips are returned in `legacySingleTiles`
 * so the renderer keeps drawing 1-tile `n-cliffs` sprites for them.
 */
export function resolveEffectiveHeightGrid(mapOrGrid) {
    const width = mapOrGrid.width | 0;
    const height = mapOrGrid.height | 0;
    const total = width * height;
    const terrain = getTerrainArray(mapOrGrid);
    const rawH = getHeightArray(mapOrGrid);
    const plateaus = mapOrGrid?.plateaus ?? null;

    const effHeight = new Int8Array(total);
    if (rawH) {
        const len = Math.min(total, rawH.length);
        for (let i = 0; i < len; i++) {
            effHeight[i] = (terrain && terrain[i] === TERRAIN_WATER) ? 0 : (rawH[i] | 0);
        }
    }

    const legacySingleTiles = new Set();
    let hasLegacyPlateau = false;
    if (plateaus && plateaus.length === total) {
        for (let i = 0; i < total; i++) {
            if (plateaus[i] === 1 && effHeight[i] === 0 && (!terrain || terrain[i] !== TERRAIN_WATER)) {
                effHeight[i] = 1;
                hasLegacyPlateau = true;
            }
        }
    }

    if (terrain) {
        // Detect legacy TERRAIN.CLIFF tiles sitting on uniform height 0 ground.
        // Any 2x2 solid block of legacy CLIFF tiles becomes a real +1 plateau contour;
        // thin 1-tile strips stay in `legacySingleTiles` for 1-tile fallback rendering.
        const isLegacyCliff = (x, y) => {
            if (x < 0 || y < 0 || x >= width || y >= height) return false;
            const i = y * width + x;
            return terrain[i] === TERRAIN_CLIFF && effHeight[i] === 0;
        };
        const promoted = new Uint8Array(total);
        for (let y = 0; y < height - 1; y++) {
            for (let x = 0; x < width - 1; x++) {
                if (isLegacyCliff(x, y) && isLegacyCliff(x + 1, y) && isLegacyCliff(x, y + 1) && isLegacyCliff(x + 1, y + 1)) {
                    promoted[y * width + x] = 1;
                    promoted[y * width + x + 1] = 1;
                    promoted[(y + 1) * width + x] = 1;
                    promoted[(y + 1) * width + x + 1] = 1;
                }
            }
        }
        for (let i = 0; i < total; i++) {
            if (promoted[i]) {
                effHeight[i] = 1;
                hasLegacyPlateau = true;
            } else if (terrain[i] === TERRAIN_CLIFF && (!rawH || rawH[i] === 0)) {
                legacySingleTiles.add(i);
            }
        }
    }

    return { effHeight, legacySingleTiles, hasLegacyPlateau };
}

/**
 * Mark tiles that placed cliff piece tables must NEVER block with `CLIFF_BLOCK`:
 * ramps (+ 1-tile straight approach/exit along ramp axis), crater breaches and
 * floors, strip-mine seam pockets/deep floors, bridges, roads, water, crystals.
 */
export function buildProtectedPassMask(width, height, terrain, flags, effHeight, { stripMines = [], bolideCraters = [] } = {}) {
    const total = width * height;
    const mask = new Uint8Array(total);
    const mark = (x, y) => {
        if (x >= 0 && y >= 0 && x < width && y < height) mask[y * width + x] = 1;
    };

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const t = terrain ? terrain[i] : 2;
            if (t === TERRAIN_WATER || t === TERRAIN_BRIDGE || t === TERRAIN_ROAD || t === TERRAIN_CRYSTAL) {
                mask[i] = 1;
            }
            if (flags && (flags[i] & FLAG_RAMP) !== 0) {
                mask[i] = 1;
                const ns = (flags[i] & FLAG_RAMP_NS) !== 0;
                const ew = (flags[i] & FLAG_RAMP_EW) !== 0;
                if (ns || (!ns && !ew)) {
                    mark(x, y - 1);
                    mark(x, y + 1);
                }
                if (ew || (!ns && !ew)) {
                    mark(x - 1, y);
                    mark(x + 1, y);
                }
            }
        }
    }

    // Protect strip-mine ramp lanes, seam pockets, and deep floor tiles so 2x trucks & 3x mines pass cleanly
    for (const site of stripMines || []) {
        if (!site) continue;
        for (const rt of site.rampTiles || []) {
            if (!rt) continue;
            mark(rt.x, rt.y);
            const dir = rt.direction || site.rampDirection || "south";
            if (dir === "north" || dir === "south") {
                mark(rt.x, rt.y - 1);
                mark(rt.x, rt.y + 1);
            } else {
                mark(rt.x - 1, rt.y);
                mark(rt.x + 1, rt.y);
            }
        }
        for (const st of site.seamTiles || []) if (st) mark(st.x, st.y);
        for (const p of site.seamPockets || []) {
            for (const pt of p?.tiles || []) if (pt) mark(pt.x, pt.y);
        }
        for (const pt of site.pitTiles || []) {
            if (pt && pt.depth >= 2) mark(pt.x, pt.y);
        }
    }

    // Protect bolide crater floors & 3-tile cardinal breach corridors for 3x vehicles
    for (const crater of bolideCraters || []) {
        if (!crater) continue;
        for (const ft of crater.floorTiles || []) if (ft) mark(ft.x, ft.y);
        for (const bt of crater.breachTiles || []) {
            if (!bt) continue;
            mark(bt.x, bt.y);
            const ax = Math.abs(bt.x - crater.centerX);
            const ay = Math.abs(bt.y - crater.centerY);
            if (ax >= ay) {
                mark(bt.x - 1, bt.y);
                mark(bt.x + 1, bt.y);
            }
            if (ay >= ax) {
                mark(bt.x, bt.y - 1);
                mark(bt.x, bt.y + 1);
            }
        }
        for (const rt of crater.rampTiles || []) {
            if (!rt) continue;
            mark(rt.x, rt.y);
            mark(rt.x - 1, rt.y);
            mark(rt.x + 1, rt.y);
            mark(rt.x, rt.y - 1);
            mark(rt.x, rt.y + 1);
        }
    }

    // Also protect any 1-tile flat pass directly between a cliff edge and lower floor? No:
    // keeping explicit pass/ramp/road/floor tiles protected guarantees 100% reachability
    // while strictly blocking cliff face and lip rows as in Tiberian Dawn.
    void effHeight;
    return mask;
}

/**
 * Trace all directed unit height-step contour edges across every integer level
 * `L` from `minH + 1` to `maxH`.
 */
export function traceHeightContours(width, height, effHeight, terrain, flags) {
    let minH = 0;
    let maxH = 0;
    for (let i = 0; i < effHeight.length; i++) {
        if (effHeight[i] < minH) minH = effHeight[i];
        if (effHeight[i] > maxH) maxH = effHeight[i];
    }

    const byLevel = new Map();
    const allEdges = [];

    for (let level = minH + 1; level <= maxH; level++) {
        const edges = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * width + x;
                const hHere = effHeight[i];
                if (hHere < level) continue;
                // Water tiles do not form land cliffs into dry ground
                if (terrain && terrain[i] === TERRAIN_WATER) continue;

                // North neighbor (y - 1): edge is north face (2): (x+1, y) -> (x, y)
                if (y > 0) {
                    const ni = (y - 1) * width + x;
                    if (effHeight[ni] < level && (!terrain || terrain[ni] !== TERRAIN_WATER)
                        && !isAlignedRampStep(terrain, flags, effHeight, width, x, y, x, y - 1)) {
                        const isPit = effHeight[ni] < 0;
                        const e = {
                            key: edgeKey(level, x + 1, y, x, y),
                            level,
                            x0: x + 1, y0: y, x1: x, y1: y,
                            dir: 2,
                            highTx: x, highTy: y,
                            lowTx: x, lowTy: y - 1,
                            isPit,
                            pitDepth: isPit ? (level <= -1 ? 2 : 1) : 0
                        };
                        edges.push(e);
                        allEdges.push(e);
                    }
                }
                // South neighbor (y + 1): edge is south face (0): (x, y+1) -> (x+1, y+1)
                if (y + 1 < height) {
                    const si = (y + 1) * width + x;
                    if (effHeight[si] < level && (!terrain || terrain[si] !== TERRAIN_WATER)
                        && !isAlignedRampStep(terrain, flags, effHeight, width, x, y, x, y + 1)) {
                        const isPit = effHeight[si] < 0;
                        const e = {
                            key: edgeKey(level, x, y + 1, x + 1, y + 1),
                            level,
                            x0: x, y0: y + 1, x1: x + 1, y1: y + 1,
                            dir: 0,
                            highTx: x, highTy: y,
                            lowTx: x, lowTy: y + 1,
                            isPit,
                            pitDepth: isPit ? (level <= -1 ? 2 : 1) : 0
                        };
                        edges.push(e);
                        allEdges.push(e);
                    }
                }
                // West neighbor (x - 1): edge is west face (1): (x, y) -> (x, y+1)
                if (x > 0) {
                    const wi = y * width + (x - 1);
                    if (effHeight[wi] < level && (!terrain || terrain[wi] !== TERRAIN_WATER)
                        && !isAlignedRampStep(terrain, flags, effHeight, width, x, y, x - 1, y)) {
                        const isPit = effHeight[wi] < 0;
                        const e = {
                            key: edgeKey(level, x, y, x, y + 1),
                            level,
                            x0: x, y0: y, x1: x, y1: y + 1,
                            dir: 1,
                            highTx: x, highTy: y,
                            lowTx: x - 1, lowTy: y,
                            isPit,
                            pitDepth: isPit ? (level <= -1 ? 2 : 1) : 0
                        };
                        edges.push(e);
                        allEdges.push(e);
                    }
                }
                // East neighbor (x + 1): edge is east face (3): (x+1, y+1) -> (x+1, y)
                if (x + 1 < width) {
                    const ei = y * width + (x + 1);
                    if (effHeight[ei] < level && (!terrain || terrain[ei] !== TERRAIN_WATER)
                        && !isAlignedRampStep(terrain, flags, effHeight, width, x, y, x + 1, y)) {
                        const isPit = effHeight[ei] < 0;
                        const e = {
                            key: edgeKey(level, x + 1, y + 1, x + 1, y),
                            level,
                            x0: x + 1, y0: y + 1, x1: x + 1, y1: y,
                            dir: 3,
                            highTx: x, highTy: y,
                            lowTx: x + 1, lowTy: y,
                            isPit,
                            pitDepth: isPit ? (level <= -1 ? 2 : 1) : 0
                        };
                        edges.push(e);
                        allEdges.push(e);
                    }
                }
            }
        }
        if (edges.length > 0) byLevel.set(level, edges);
    }

    return { minH, maxH, byLevel, allEdges };
}

function resolveSpecForPiece(baseName, isPit, pitDepth) {
    if (isPit) {
        const prefix = pitDepth >= 2 ? "d2-" : "d1-";
        const name = `${prefix}${baseName}`;
        if (PIT_SPEC_BY_NAME[name]) {
            return {
                sheet: "n-pit-pieces",
                animation: name,
                spec: PIT_SPEC_BY_NAME[name],
                table: PIT_TILE_TABLES[name]
            };
        }
    }
    if (CLIFF_SPEC_BY_NAME[baseName]) {
        return {
            sheet: "n-cliff-pieces",
            animation: baseName,
            spec: CLIFF_SPEC_BY_NAME[baseName],
            table: CLIFF_TILE_TABLES[baseName]
        };
    }
    return null;
}

/**
 * Lay matching multi-tile cliff and pit pieces along every traced height contour.
 * Returns `{ placements, fallbackEdges, fallbackTiles, legacySingleTiles, protectedPassMask, blockedTiles, totalEdges, coveredEdges, effHeight }`.
 */
export function buildCliffPieceLayout(mapOrGrid, options = {}) {
    const width = mapOrGrid.width | 0;
    const height = mapOrGrid.height | 0;
    const seed = (options.seed ?? mapOrGrid?.seed ?? 1) | 0;
    const terrain = getTerrainArray(mapOrGrid);
    const flags = getFlagsArray(mapOrGrid);
    const stripMines = options.stripMines ?? mapOrGrid?.stripMines ?? [];
    const bolideCraters = options.bolideCraters ?? mapOrGrid?.bolideCraters ?? [];

    const { effHeight, legacySingleTiles, hasLegacyPlateau } = resolveEffectiveHeightGrid(mapOrGrid);
    const protectedPassMask = buildProtectedPassMask(width, height, terrain, flags, effHeight, { stripMines, bolideCraters });
    const { minH, maxH, byLevel, allEdges } = traceHeightContours(width, height, effHeight, terrain, flags);

    const remaining = new Map(); // edgeKey -> edge
    for (const e of allEdges) remaining.set(e.key, e);

    const placements = [];
    const coveredKeys = new Set();

    const canConsume = (level, anchorVx, anchorVy, spec) => {
        const rel = pieceContourEdges(spec);
        if (rel.length === 0) return false;
        for (let i = 0; i < rel.length; i++) {
            const [dx0, dy0, dx1, dy1] = rel[i];
            const lvl = (spec.kind === "terrace" && i >= 4)
                ? ((spec.side === "south" || spec.side === "east") ? level - 1 : level + 1)
                : level;
            const k = edgeKey(lvl, anchorVx + dx0, anchorVy + dy0, anchorVx + dx1, anchorVy + dy1);
            if (!remaining.has(k)) return false;
        }
        return true;
    };

    const placePiece = (level, anchorVx, anchorVy, baseName, isPit, pitDepth, prevVersion = -1) => {
        const resolved = resolveSpecForPiece(baseName, isPit, pitDepth);
        if (!resolved) return null;
        const { sheet, animation, spec, table } = resolved;
        const rel = pieceContourEdges(spec);
        const edgeKeys = [];
        for (let i = 0; i < rel.length; i++) {
            const [dx0, dy0, dx1, dy1] = rel[i];
            const lvl = (spec.kind === "terrace" && i >= 4)
                ? ((spec.side === "south" || spec.side === "east") ? level - 1 : level + 1)
                : level;
            const k = edgeKey(lvl, anchorVx + dx0, anchorVy + dy0, anchorVx + dx1, anchorVy + dy1);
            if (!remaining.has(k)) return null;
            edgeKeys.push(k);
        }
        for (const k of edgeKeys) {
            remaining.delete(k);
            coveredKeys.add(k);
        }
        const version = pickVersion(anchorVx, anchorVy, level, seed, prevVersion);
        const baseLevel = spec.kind === "terrace"
            ? ((spec.side === "south" || spec.side === "east") ? level - 2 : level - 1)
            : level - 1;
        const liftLevels = Math.max(0, baseLevel);
        const placement = {
            sheet,
            animation,
            baseName,
            kind: spec.kind,
            version,
            anchorVx,
            anchorVy,
            level,
            baseLevel,
            liftLevels,
            isPit,
            pitDepth,
            awayFacing: isAwayFacingCliffPiece(baseName),
            edgeKeys,
            table
        };
        placements.push(placement);
        return placement;
    };

    const hasRampBetween = (x0, y0, x1, y1, level) => {
        if (!flags) return false;
        // Check that both intermediate tiles along the 2-tile opening carry RAMP flag
        const isEW = y0 === y1;
        if (isEW) {
            const xMin = Math.min(x0, x1);
            const y = y0;
            for (let tx = xMin; tx < xMin + 2; tx++) {
                const top = y > 0 ? (flags[(y - 1) * width + tx] & FLAG_RAMP) !== 0 : false;
                const bot = y < height ? (flags[y * width + tx] & FLAG_RAMP) !== 0 : false;
                if (!top && !bot) return false;
            }
            void level;
            return true;
        }
        const yMin = Math.min(y0, y1);
        const x = x0;
        for (let ty = yMin; ty < yMin + 2; ty++) {
            const left = x > 0 ? (flags[ty * width + (x - 1)] & FLAG_RAMP) !== 0 : false;
            const right = x < width ? (flags[ty * width + x] & FLAG_RAMP) !== 0 : false;
            if (!left && !right) return false;
        }
        return true;
    };

    const levelsAsc = [...byLevel.keys()].sort((a, b) => a - b);

    // 1. Multi-level 2-step stacked terraces (parallel contours 1 tile apart for >= 4 tiles)
    for (const level of levelsAsc) {
        const edges = byLevel.get(level) || [];
        for (const e of edges) {
            if (!remaining.has(e.key)) continue;
            const side = DIR_NAME[e.dir];
            const isPit = e.isPit;
            const pitDepth = e.pitDepth;
            let anchorVx = e.x0 + 2;
            let anchorVy = e.y0;
            if (side === "north") { anchorVx = e.x0 - 2; anchorVy = e.y0; }
            else if (side === "west") { anchorVx = e.x0; anchorVy = e.y0 + 2; }
            else if (side === "east") { anchorVx = e.x0; anchorVy = e.y0 - 2; }
            const baseName = `terrace-${side}`;
            const candidate = resolveSpecForPiece(baseName, isPit, pitDepth);
            if (!candidate || candidate.spec.kind !== "terrace") continue;
            if (candidate.sheet === "n-pit-pieces" && side === "north") continue;
            if (canConsume(level, anchorVx, anchorVy, candidate.spec)) {
                placePiece(level, anchorVx, anchorVy, baseName, isPit, pitDepth);
            }
        }
    }

    // 2. 2-tile ramps & gaps with flanking shoulders
    for (const level of levelsAsc) {
        const edges = byLevel.get(level) || [];
        for (const e of edges) {
            if (!remaining.has(e.key)) continue;
            const side = DIR_NAME[e.dir];
            const isPit = e.isPit;
            const pitDepth = e.pitDepth;
            const dx = DIR_DX[e.dir];
            const dy = DIR_DY[e.dir];
            // Check collinear edge 2 tiles further ahead (leaving exact 2-tile pass)
            const farX0 = e.x0 + dx * 3;
            const farY0 = e.y0 + dy * 3;
            const farKey = edgeKey(level, farX0, farY0, farX0 + dx, farY0 + dy);
            if (!remaining.has(farKey)) continue;
            // Neither intermediate tile edge may be a solid contour edge (must actually be an open pass or ramp!).
            const midKey1 = edgeKey(level, e.x0 + dx, e.y0 + dy, e.x0 + dx * 2, e.y0 + dy * 2);
            const midKey2 = edgeKey(level, e.x0 + dx * 2, e.y0 + dy * 2, farX0, farY0);
            if (remaining.has(midKey1) || remaining.has(midKey2)) continue;
            const anchorVx = e.x0 + dx * 2;
            const anchorVy = e.y0 + dy * 2;
            const isRamp = hasRampBetween(e.x1, e.y1, farX0, farY0, level);
            if (!isRamp) {
                if (side === "north" || side === "east") continue;
                // Require NO contour edge at all in the middle of the opening
                if (coveredKeys.has(midKey1) || coveredKeys.has(midKey2)) continue;
            }
            const baseName = isRamp ? `ramp-${side}` : (dx !== 0 ? "gap-ew" : "gap-ns");
            if (!isRamp && (side === "north" || side === "east")) continue; // gap-ew/ns match south/west orientation
            const resolved = resolveSpecForPiece(baseName, isPit, pitDepth);
            if (resolved && canConsume(level, anchorVx, anchorVy, resolved.spec)) {
                placePiece(level, anchorVx, anchorVy, baseName, isPit, pitDepth);
            }
        }
    }

    // 3. Diagonal 2-step slants (`slant-{se,sw,ne,nw}`), skipping convex outer hairpin turns so outer-* corners stay intact
    const slantDefs = [
        { name: "slant-se", ox: 1, oy: -1 },
        { name: "slant-sw", ox: 1, oy: 1 },
        { name: "slant-ne", ox: -1, oy: 1 },
        { name: "slant-nw", ox: -1, oy: -1 }
    ];
    const OUTER_TURNS = new Set(["0>3", "1>0", "3>2", "2>1"]);
    for (const level of levelsAsc) {
        const levelEdges = byLevel.get(level) || [];
        const inEdgesAt = new Map();
        const outEdgesAt = new Map();
        for (const le of levelEdges) {
            const ek = posKey(le.x1, le.y1);
            const sk = posKey(le.x0, le.y0);
            if (!inEdgesAt.has(ek)) inEdgesAt.set(ek, []);
            inEdgesAt.get(ek).push(le);
            if (!outEdgesAt.has(sk)) outEdgesAt.set(sk, []);
            outEdgesAt.get(sk).push(le);
        }
        for (const e of levelEdges) {
            if (!remaining.has(e.key)) continue;
            for (const sdef of slantDefs) {
                const spec = CLIFF_SPEC_BY_NAME[sdef.name];
                const rel = pieceContourEdges(spec);
                const rel0 = rel[0];
                const relLast = rel[rel.length - 1];
                const anchorVx = e.x0 - rel0[0];
                const anchorVy = e.y0 - rel0[1];
                if (!canConsume(level, anchorVx, anchorVy, spec)) continue;
                const firstEdge = remaining.get(edgeKey(level, anchorVx + rel0[0], anchorVy + rel0[1], anchorVx + rel0[2], anchorVy + rel0[3]));
                const lastEdge = remaining.get(edgeKey(level, anchorVx + relLast[0], anchorVy + relLast[1], anchorVx + relLast[2], anchorVy + relLast[3]));
                const hasOuterEntry = firstEdge && (inEdgesAt.get(posKey(firstEdge.x0, firstEdge.y0)) || []).some((eIn) => OUTER_TURNS.has(`${eIn.dir}>${firstEdge.dir}`));
                const hasOuterExit = lastEdge && (outEdgesAt.get(posKey(lastEdge.x1, lastEdge.y1)) || []).some((eOut) => OUTER_TURNS.has(`${lastEdge.dir}>${eOut.dir}`));
                if (hasOuterEntry || hasOuterExit) continue;
                placePiece(level, anchorVx, anchorVy, sdef.name, e.isPit, e.pitDepth);
                break;
            }
        }
    }

    // 4. Outer & inner 90° corners around shared vertices
    for (const level of levelsAsc) {
        const outByStart = new Map();
        const inByEnd = new Map();
        for (const e of byLevel.get(level) || []) {
            if (!remaining.has(e.key)) continue;
            const sk = posKey(e.x0, e.y0);
            const ek = posKey(e.x1, e.y1);
            if (!outByStart.has(sk)) outByStart.set(sk, []);
            outByStart.get(sk).push(e);
            if (!inByEnd.has(ek)) inByEnd.set(ek, []);
            inByEnd.get(ek).push(e);
        }
        const turnToPiece = {
            "0>3": "outer-se",
            "1>0": "outer-sw",
            "3>2": "outer-ne",
            "2>1": "outer-nw",
            "3>0": "inner-se",
            "0>1": "inner-sw",
            "2>3": "inner-ne",
            "1>2": "inner-nw"
        };
        for (const [vk, ins] of inByEnd.entries()) {
            const outs = outByStart.get(vk);
            if (!outs) continue;
            for (const eIn of ins) {
                if (!remaining.has(eIn.key)) continue;
                for (const eOut of outs) {
                    if (!remaining.has(eOut.key)) continue;
                    const name = turnToPiece[`${eIn.dir}>${eOut.dir}`];
                    if (!name) continue;
                    const resolved = resolveSpecForPiece(name, eIn.isPit || eOut.isPit, Math.max(eIn.pitDepth, eOut.pitDepth));
                    if (resolved && canConsume(level, eIn.x1, eIn.y1, resolved.spec)) {
                        placePiece(level, eIn.x1, eIn.y1, name, eIn.isPit || eOut.isPit, Math.max(eIn.pitDepth, eOut.pitDepth));
                        break;
                    }
                }
            }
        }
    }

    // 4b. Open cliff ends at true open terminals (e.g. beside 3-4 tile ramps, crater breaches, or spur tips)
    //     for `south` (`end-west`, `end-east`) and `west` (`end-north`, `end-south`) chains of length >= 3
    //     (leaving >= 2 edges for the straight run!).
    const fullInByLevel = new Map();
    const fullOutByLevel = new Map();
    for (const level of levelsAsc) {
        const fi = new Map();
        const fo = new Map();
        for (const e of byLevel.get(level) || []) {
            const sk = posKey(e.x0, e.y0);
            const ek = posKey(e.x1, e.y1);
            fo.set(sk, (fo.get(sk) || 0) + 1);
            fi.set(ek, (fi.get(ek) || 0) + 1);
        }
        fullInByLevel.set(level, fi);
        fullOutByLevel.set(level, fo);
    }

    for (const level of levelsAsc) {
        const edges = (byLevel.get(level) || []).filter((e) => remaining.has(e.key));
        const fullInCount = fullInByLevel.get(level);
        const fullOutCount = fullOutByLevel.get(level);
        const byStart = new Map();
        for (const e of edges) byStart.set(`${e.dir}:${e.x0},${e.y0}`, e);
        const capRun = (run) => {
            if (run.length < 3) return;
            const dir = run[0].dir;
            if (dir !== 0 && dir !== 1) return; // only south (end-west/end-east) & west (end-north/end-south) have end art
            const eFirst = run[0];
            const eLast = run[run.length - 1];
            const openStart = (fullInCount.get(posKey(eFirst.x0, eFirst.y0)) || 0) === 0;
            const openEnd = (fullOutCount.get(posKey(eLast.x1, eLast.y1)) || 0) === 0;
            let remLen = run.length;
            if (openStart && remLen >= 3) {
                const startName = dir === 0 ? "end-west" : "end-north";
                const resolved = resolveSpecForPiece(startName, eFirst.isPit, eFirst.pitDepth);
                if (resolved && canConsume(level, eFirst.x0, eFirst.y0, resolved.spec)
                    && placePiece(level, eFirst.x0, eFirst.y0, startName, eFirst.isPit, eFirst.pitDepth)) {
                    remLen--;
                }
            }
            if (openEnd && remLen >= 3) {
                const endName = dir === 0 ? "end-east" : "end-south";
                const resolved = resolveSpecForPiece(endName, eLast.isPit, eLast.pitDepth);
                if (resolved && canConsume(level, eLast.x1, eLast.y1, resolved.spec)) {
                    placePiece(level, eLast.x1, eLast.y1, endName, eLast.isPit, eLast.pitDepth);
                }
            }
        };
        const seenEnd = new Set();
        for (const startEdge of edges) {
            if (seenEnd.has(startEdge.key) || !remaining.has(startEdge.key)) continue;
            if (edges.some((o) => o.dir === startEdge.dir && o.x1 === startEdge.x0 && o.y1 === startEdge.y0)) continue;
            const run = [];
            let cur = startEdge;
            while (cur && !seenEnd.has(cur.key) && remaining.has(cur.key)) {
                seenEnd.add(cur.key);
                run.push(cur);
                cur = byStart.get(`${startEdge.dir}:${cur.x1},${cur.y1}`);
            }
            capRun(run);
        }
    }

    // 5. Straight runs: longest-first `{4, 3, 2}`, NEVER repeating piece length or variation twice in a row!
    for (const level of levelsAsc) {
        const edges = (byLevel.get(level) || []).filter((e) => remaining.has(e.key));
        const byStart = new Map();
        const hasIn = new Set();
        for (const e of edges) {
            byStart.set(`${e.dir}:${e.x0},${e.y0}`, e);
            hasIn.add(`${e.dir}:${e.x1},${e.y1}`);
        }
        // Trace maximal straight runs starting from heads (edges with no collinear predecessor)
        const visited = new Set();
        const traceRuns = (requireHead) => {
            for (const startEdge of edges) {
                if (visited.has(startEdge.key) || !remaining.has(startEdge.key)) continue;
                if (requireHead && hasIn.has(`${startEdge.dir}:${startEdge.x0},${startEdge.y0}`)) continue;
                const run = [];
                let cur = startEdge;
                while (cur && !visited.has(cur.key) && remaining.has(cur.key)) {
                    visited.add(cur.key);
                    run.push(cur);
                    cur = byStart.get(`${startEdge.dir}:${cur.x1},${cur.y1}`);
                }
                if (run.length < 2) {
                    visited.delete(startEdge.key);
                    continue;
                }
                const side = DIR_NAME[startEdge.dir];
                const isPit = run.some((r) => r.isPit);
                const pitDepth = run.reduce((m, r) => Math.max(m, r.pitDepth), 0);
                const allowMax3 = isPit && (side === "west" || side === "east" || side === "north");
                const allowed = allowMax3 ? [3, 2] : STRAIGHT_LENGTHS;
                const parts = partitionStraightRun(run.length, 0, allowed);
                if (!parts) continue;
                let offset = 0;
                let prevVer = -1;
                for (const len of parts) {
                    const e0 = run[offset];
                    const dx = DIR_DX[startEdge.dir];
                    const dy = DIR_DY[startEdge.dir];
                    // Straight span anchor matches `straightAlongSpan(len)`:
                    //   len 2: [-1, 1] -> back=1 for all dirs
                    //   len 3: [-1, 2] -> back=1 for south/west (dx/dy=+1), back=2 for north/east (dx/dy=-1)
                    //   len 4: [-2, 2] -> back=2 for all dirs
                    const back = len === 4 ? 2 : (len === 3 && (startEdge.dir === 2 || startEdge.dir === 3) ? 2 : 1);
                    const anchorVx = e0.x0 + dx * back;
                    const anchorVy = e0.y0 + dy * back;
                    const placed = placePiece(level, anchorVx, anchorVy, `${side}-${len}`, isPit, pitDepth, prevVer);
                    if (placed) prevVer = placed.version;
                    offset += len;
                }
            }
        };
        traceRuns(true);
        traceRuns(false);
    }

    // 6. Open cliff ends on remaining isolated single terminal edges (checked against FULL contour graph!)
    for (const level of levelsAsc) {
        const fullInCount = fullInByLevel.get(level);
        const fullOutCount = fullOutByLevel.get(level);
        const edges = byLevel.get(level) || [];
        for (const e of edges) {
            if (!remaining.has(e.key)) continue;
            const side = DIR_NAME[e.dir];
            if (side !== "south" && side !== "west") continue;
            const openStart = (fullInCount.get(posKey(e.x0, e.y0)) || 0) === 0;
            const openTip = (fullOutCount.get(posKey(e.x1, e.y1)) || 0) === 0;
            if (openTip) {
                const baseName = side === "south" ? "end-east" : "end-south";
                const resolved = resolveSpecForPiece(baseName, e.isPit, e.pitDepth);
                if (resolved && resolved.sheet === "n-cliff-pieces" && !e.isPit && canConsume(level, e.x1, e.y1, resolved.spec)) {
                    placePiece(level, e.x1, e.y1, baseName, e.isPit, e.pitDepth);
                    continue;
                }
            }
            if (openStart) {
                const baseName = side === "south" ? "end-west" : "end-north";
                const resolved = resolveSpecForPiece(baseName, e.isPit, e.pitDepth);
                if (resolved && resolved.sheet === "n-cliff-pieces" && !e.isPit && canConsume(level, e.x0, e.y0, resolved.spec)) {
                    placePiece(level, e.x0, e.y0, baseName, e.isPit, e.pitDepth);
                }
            }
        }
    }

    // 6b. 1-tile cropped straight bridges for all remaining single edges (both cliff & pit)
    for (const level of levelsAsc) {
        const edges = byLevel.get(level) || [];
        for (const e of edges) {
            if (!remaining.has(e.key)) continue;
            const side = DIR_NAME[e.dir];
            const resolved = resolveSpecForPiece(`${side}-2`, e.isPit, e.pitDepth);
            if (!resolved) continue;
            remaining.delete(e.key);
            coveredKeys.add(e.key);
            let anchorVx;
            let anchorVy;
            let cropBox;
            let subTiles;
            if (e.dir === 0 || e.dir === 2) {
                const minX = Math.min(e.x0, e.x1);
                anchorVx = minX + 1;
                anchorVy = e.y0;
                cropBox = { x0: 60, y0: 0, x1: 108, y1: 216 };
                subTiles = resolved.table.tiles.filter((t) => t.tx === -1);
            } else {
                const minY = Math.min(e.y0, e.y1);
                anchorVx = e.x0;
                anchorVy = minY + 1;
                cropBox = { x0: 0, y0: 60, x1: 216, y1: 108 };
                subTiles = resolved.table.tiles.filter((t) => t.ty === -1);
            }
            const minTx = Math.min(...subTiles.map((t) => t.tx));
            const maxTx = Math.max(...subTiles.map((t) => t.tx));
            const minTy = Math.min(...subTiles.map((t) => t.ty));
            const maxTy = Math.max(...subTiles.map((t) => t.ty));
            const subTable = {
                ...resolved.table,
                bounds: { minTx, maxTx, minTy, maxTy, width: maxTx - minTx + 1, height: maxTy - minTy + 1 },
                blockedCount: subTiles.filter((t) => t.blocked).length,
                freeCount: subTiles.filter((t) => !t.blocked).length,
                tiles: subTiles
            };
            placements.push({
                sheet: resolved.sheet,
                animation: resolved.animation,
                baseName: `${side}-2`,
                kind: "straight1",
                version: pickVersion(anchorVx, anchorVy, level, seed, -1),
                anchorVx,
                anchorVy,
                level,
                baseLevel: level - 1,
                liftLevels: Math.max(0, level - 1),
                isPit: e.isPit,
                pitDepth: e.pitDepth,
                awayFacing: isAwayFacingCliffPiece(`${side}-2`),
                cropBox,
                edgeKeys: [e.key],
                table: subTable
            });
        }
    }

    // 7. Anything left over (e.g. tight 1-tile jogs) goes into `fallbackEdges` / `fallbackTiles`
    const fallbackEdges = [...remaining.values()];
    const fallbackTiles = new Set();
    for (const e of fallbackEdges) {
        if (!e.isPit) {
            fallbackTiles.add(e.highTy * width + e.highTx);
        }
    }

    // Collect every tile blocked by placed piece tile tables (outside protected corridors)
    const blockedTiles = new Uint8Array(width * height);
    const faceTiles = new Uint8Array(width * height);
    for (const p of placements) {
        for (const t of p.table.tiles) {
            if (!t.blocked) continue;
            const wx = p.anchorVx + t.tx;
            const wy = p.anchorVy + t.ty;
            if (wx < 0 || wy < 0 || wx >= width || wy >= height) continue;
            const idx = wy * width + wx;
            if (protectedPassMask[idx]) continue;
            blockedTiles[idx] = 1;
            if (t.role === "face" || t.role === "bench" || t.role === "shoulder") {
                faceTiles[idx] = 1;
            }
        }
    }

    return {
        width,
        height,
        minH,
        maxH,
        effHeight,
        hasLegacyPlateau,
        legacySingleTiles,
        protectedPassMask,
        placements,
        fallbackEdges,
        fallbackTiles,
        blockedTiles,
        faceTiles,
        totalEdges: allEdges.length,
        coveredEdges: coveredKeys.size
    };
}
