/**
 * Shared catalog of multi-tile cliff and pit-wall pieces (GV68 / GV115 / M52).
 *
 * Pure deterministic module (zero DOM, PIXI, Three.js, or fs imports) shared by:
 *  - `scripts/art/hd/nature/cliffPieces.mjs` (3D WebGL sprite rendering)
 *  - `src/map/cliffPieceLayout.js` (contour tracing, placement, and TileMap blocking)
 *
 * Screen-aligned grid-vertex coordinate convention:
 *  - Every sprite frame is `PIECE_PX x PIECE_PX` (216 x 216) anchored at
 *    `ANCHOR_PX` ([108, 108]), placed directly on an integer grid vertex `(vx, vy)`.
 *  - Tile `(tx, ty)` relative to `(vx, vy)` occupies pixel box
 *    `[108 + tx * 48, 108 + (tx + 1) * 48) x [108 + ty * 48, 108 + (ty + 1) * 48)`.
 *  - Screen-tile coordinates `(u, v)` match pixels linearly:
 *    `px = 108 + u * 48`, `py = 108 + v * 48`.
 *
 * Canonical straight cross-section extents (distance perpendicular to contour edge):
 *  - `south`: `v in [-0.55, +0.62]` (~56 px tall, strictly inside 48-60 px; lip v<0, face v>=0)
 *  - `north`: `v in [-0.28, +0.26]` (~26 px tall, >= 16 px; dark brow v<0, weathered rim v>=0)
 *  - `west`:  `u in [-0.46, +0.42]` (~42 px wide; face u<0, lip u>=0)
 *  - `east`:  `u in [-0.42, +0.46]` (~42 px wide; lip u<0, face u>=0)
 */

export const TILE_PX = 48;
export const PIECE_PX = 216;
export const ANCHOR_PX = Object.freeze([108, 108]);

export const CLIFF_ANIM_SPECS = Object.freeze([
    // Straight spans (2, 3, 4 tiles) on all 4 sides
    Object.freeze({ name: "south-2", kind: "straight", side: "south", len: 2 }),
    Object.freeze({ name: "south-3", kind: "straight", side: "south", len: 3 }),
    Object.freeze({ name: "south-4", kind: "straight", side: "south", len: 4 }),
    Object.freeze({ name: "west-2", kind: "straight", side: "west", len: 2 }),
    Object.freeze({ name: "west-3", kind: "straight", side: "west", len: 3 }),
    Object.freeze({ name: "west-4", kind: "straight", side: "west", len: 4 }),
    Object.freeze({ name: "east-2", kind: "straight", side: "east", len: 2 }),
    Object.freeze({ name: "east-3", kind: "straight", side: "east", len: 3 }),
    Object.freeze({ name: "east-4", kind: "straight", side: "east", len: 4 }),
    Object.freeze({ name: "north-2", kind: "straight", side: "north", len: 2 }),
    Object.freeze({ name: "north-3", kind: "straight", side: "north", len: 3 }),
    Object.freeze({ name: "north-4", kind: "straight", side: "north", len: 4 }),
    // Slanted diagonal spans (both directions, both high/low sides)
    Object.freeze({ name: "slant-se", kind: "slant", side: "se", len: 2 }),
    Object.freeze({ name: "slant-sw", kind: "slant", side: "sw", len: 2 }),
    Object.freeze({ name: "slant-ne", kind: "slant", side: "ne", len: 2 }),
    Object.freeze({ name: "slant-nw", kind: "slant", side: "nw", len: 2 }),
    // Outer corners (convex plateau promontories)
    Object.freeze({ name: "outer-nw", kind: "outer", corner: "nw" }),
    Object.freeze({ name: "outer-ne", kind: "outer", corner: "ne" }),
    Object.freeze({ name: "outer-sw", kind: "outer", corner: "sw" }),
    Object.freeze({ name: "outer-se", kind: "outer", corner: "se" }),
    // Inner corners (concave plateau bays)
    Object.freeze({ name: "inner-nw", kind: "inner", corner: "nw" }),
    Object.freeze({ name: "inner-ne", kind: "inner", corner: "ne" }),
    Object.freeze({ name: "inner-sw", kind: "inner", corner: "sw" }),
    Object.freeze({ name: "inner-se", kind: "inner", corner: "se" }),
    // Tapered cliff ends
    Object.freeze({ name: "end-west", kind: "end", dir: "west" }),
    Object.freeze({ name: "end-east", kind: "end", dir: "east" }),
    Object.freeze({ name: "end-north", kind: "end", dir: "north" }),
    Object.freeze({ name: "end-south", kind: "end", dir: "south" }),
    // Pass gaps and graded ramps with flanking rock shoulders
    Object.freeze({ name: "gap-ew", kind: "gap", axis: "ew" }),
    Object.freeze({ name: "gap-ns", kind: "gap", axis: "ns" }),
    Object.freeze({ name: "ramp-south", kind: "ramp", side: "south" }),
    Object.freeze({ name: "ramp-north", kind: "ramp", side: "north" }),
    Object.freeze({ name: "ramp-east", kind: "ramp", side: "east" }),
    Object.freeze({ name: "ramp-west", kind: "ramp", side: "west" }),
    // Stackable 2-step terrace / multi-level ledge transitions
    Object.freeze({ name: "terrace-south", kind: "terrace", side: "south" }),
    Object.freeze({ name: "terrace-west", kind: "terrace", side: "west" }),
    Object.freeze({ name: "terrace-east", kind: "terrace", side: "east" }),
    Object.freeze({ name: "terrace-north", kind: "terrace", side: "north" })
]);

const PIT_BASE_SPECS = [
    { name: "south-2", kind: "straight", side: "south", len: 2 },
    { name: "south-3", kind: "straight", side: "south", len: 3 },
    { name: "south-4", kind: "straight", side: "south", len: 4 },
    { name: "west-2", kind: "straight", side: "west", len: 2 },
    { name: "west-3", kind: "straight", side: "west", len: 3 },
    { name: "east-2", kind: "straight", side: "east", len: 2 },
    { name: "east-3", kind: "straight", side: "east", len: 3 },
    { name: "north-2", kind: "straight", side: "north", len: 2 },
    { name: "north-3", kind: "straight", side: "north", len: 3 },
    { name: "slant-se", kind: "slant", side: "se", len: 2 },
    { name: "slant-sw", kind: "slant", side: "sw", len: 2 },
    { name: "slant-ne", kind: "slant", side: "ne", len: 2 },
    { name: "slant-nw", kind: "slant", side: "nw", len: 2 },
    { name: "outer-nw", kind: "outer", corner: "nw" },
    { name: "outer-ne", kind: "outer", corner: "ne" },
    { name: "outer-sw", kind: "outer", corner: "sw" },
    { name: "outer-se", kind: "outer", corner: "se" },
    { name: "inner-nw", kind: "inner", corner: "nw" },
    { name: "inner-ne", kind: "inner", corner: "ne" },
    { name: "inner-sw", kind: "inner", corner: "sw" },
    { name: "inner-se", kind: "inner", corner: "se" },
    { name: "end-west", kind: "end", dir: "west" },
    { name: "end-east", kind: "end", dir: "east" },
    { name: "gap-ew", kind: "gap", axis: "ew" },
    { name: "ramp-south", kind: "ramp", side: "south" },
    { name: "ramp-north", kind: "ramp", side: "north" },
    { name: "ramp-east", kind: "ramp", side: "east" },
    { name: "ramp-west", kind: "ramp", side: "west" },
    { name: "terrace-south", kind: "terrace", side: "south" },
    { name: "terrace-west", kind: "terrace", side: "west" },
    { name: "terrace-east", kind: "terrace", side: "east" }
];

export const PIT_ANIM_SPECS = Object.freeze([
    ...PIT_BASE_SPECS.map((s) => Object.freeze({ ...s, name: `d1-${s.name}`, depth: 1, isPit: true })),
    ...PIT_BASE_SPECS.map((s) => Object.freeze({ ...s, name: `d2-${s.name}`, depth: 2, isPit: true }))
]);

/** Cross-section bounds `(lo, hi)` along `across` (positive = high side) in screen-tile units. */
export function sideCrossSection(side, isPit = false, depth = 1) {
    if (side === "south") {
        // 56 px rock face for natural cliffs (strictly 48..60 px); pit d1 ~44 px, d2 ~54 px
        return isPit
            ? (depth === 2 ? { lo: -0.56, hi: 0.56 } : { lo: -0.46, hi: 0.46 })
            : { lo: -0.60, hi: 0.55 };
    }
    if (side === "north") {
        // Away-facing rim: ~25 px (>= 16 px = 1/3 tile)
        return isPit
            ? (depth === 2 ? { lo: -0.28, hi: 0.28 } : { lo: -0.24, hi: 0.24 })
            : { lo: -0.28, hi: 0.26 };
    }
    if (side === "west") {
        return isPit
            ? (depth === 2 ? { lo: -0.44, hi: 0.40 } : { lo: -0.38, hi: 0.34 })
            : { lo: -0.46, hi: 0.42 };
    }
    // east
    return isPit
        ? (depth === 2 ? { lo: -0.44, hi: 0.40 } : { lo: -0.38, hi: 0.34 })
        : { lo: -0.46, hi: 0.42 };
}

/**
 * Along-contour `[min, max]` tile span for a straight piece of length `len`:
 *  - len 2: [-1, 1] -> tiles {-1, 0}
 *  - len 3: [-1, 2] -> tiles {-1, 0, 1}
 *  - len 4: [-2, 2] -> tiles {-2, -1, 0, 1}
 */
export function straightAlongSpan(len) {
    if (len === 2) return { min: -1, max: 1 };
    if (len === 3) return { min: -1, max: 2 };
    return { min: -2, max: 2 };
}

/**
 * Exact directed unit contour edges `(dx0, dy0) -> (dx1, dy1)` relative to a
 * piece's anchor grid vertex `(vx, vy)`. Walking `(dx0, dy0) -> (dx1, dy1)`
 * keeps HIGH on the LEFT and LOW on the RIGHT (screen coords: +x east, +y south).
 */
export function pieceContourEdges(spec) {
    if (spec.kind === "straight") {
        const { min, max } = straightAlongSpan(spec.len);
        const edges = [];
        if (spec.side === "south") {
            for (let i = min; i < max; i++) edges.push([i, 0, i + 1, 0]);
        } else if (spec.side === "north") {
            for (let i = max; i > min; i--) edges.push([i, 0, i - 1, 0]);
        } else if (spec.side === "west") {
            for (let i = min; i < max; i++) edges.push([0, i, 0, i + 1]);
        } else if (spec.side === "east") {
            for (let i = max; i > min; i--) edges.push([0, i, 0, i - 1]);
        }
        return edges;
    }
    if (spec.kind === "outer") {
        // High plateau occupies 1 quadrant around (0, 0).
        if (spec.corner === "se") return [[-1, 0, 0, 0], [0, 0, 0, -1]];
        if (spec.corner === "sw") return [[0, -1, 0, 0], [0, 0, 1, 0]];
        if (spec.corner === "ne") return [[0, 1, 0, 0], [0, 0, -1, 0]];
        if (spec.corner === "nw") return [[1, 0, 0, 0], [0, 0, 0, 1]];
    }
    if (spec.kind === "inner") {
        // Low bay occupies 1 quadrant around (0, 0).
        if (spec.corner === "se") return [[0, 1, 0, 0], [0, 0, 1, 0]];
        if (spec.corner === "sw") return [[-1, 0, 0, 0], [0, 0, 0, 1]];
        if (spec.corner === "ne") return [[1, 0, 0, 0], [0, 0, 0, -1]];
        if (spec.corner === "nw") return [[0, -1, 0, 0], [0, 0, -1, 0]];
    }
    if (spec.kind === "slant") {
        // Diagonal 2-step staircase (4 unit edges) spanning (-1,+1)<->(+1,-1) or (-1,-1)<->(+1,+1).
        if (spec.side === "se") return [[-1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, -1]];
        if (spec.side === "sw") return [[-1, -1, -1, 0], [-1, 0, 0, 0], [0, 0, 0, 1], [0, 1, 1, 1]];
        if (spec.side === "ne") return [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, -1, 0], [-1, 0, -1, -1]];
        if (spec.side === "nw") return [[1, -1, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1], [0, 1, -1, 1]];
    }
    if (spec.kind === "end") {
        if (spec.dir === "east") return [[-1, 0, 0, 0]];
        if (spec.dir === "west") return [[0, 0, 1, 0]];
        if (spec.dir === "south") return [[0, -1, 0, 0]];
        if (spec.dir === "north") return [[0, 0, 0, 1]];
    }
    if (spec.kind === "gap") {
        if (spec.axis === "ew") return [[-2, 0, -1, 0], [1, 0, 2, 0]];
        return [[0, -2, 0, -1], [0, 1, 0, 2]];
    }
    if (spec.kind === "ramp") {
        if (spec.side === "south") return [[-2, 0, -1, 0], [1, 0, 2, 0]];
        if (spec.side === "north") return [[2, 0, 1, 0], [-1, 0, -2, 0]];
        if (spec.side === "west") return [[0, -2, 0, -1], [0, 1, 0, 2]];
        if (spec.side === "east") return [[0, 2, 0, 1], [0, -1, 0, -2]];
    }
    if (spec.kind === "terrace") {
        // Two parallel contours on integer grid lines separated by 1 bench tile.
        if (spec.side === "south") return [[-2, 0, -1, 0], [-1, 0, 0, 0], [0, 0, 1, 0], [1, 0, 2, 0], [-2, 1, -1, 1], [-1, 1, 0, 1], [0, 1, 1, 1], [1, 1, 2, 1]];
        if (spec.side === "north") return [[2, 0, 1, 0], [1, 0, 0, 0], [0, 0, -1, 0], [-1, 0, -2, 0], [2, 1, 1, 1], [1, 1, 0, 1], [0, 1, -1, 1], [-1, 1, -2, 1]];
        if (spec.side === "west") return [[0, -2, 0, -1], [0, -1, 0, 0], [0, 0, 0, 1], [0, 1, 0, 2], [1, -2, 1, -1], [1, -1, 1, 0], [1, 0, 1, 1], [1, 1, 1, 2]];
        if (spec.side === "east") return [[0, 2, 0, 1], [0, 1, 0, 0], [0, 0, 0, -1], [0, -1, 0, -2], [1, 2, 1, 1], [1, 1, 1, 0], [1, 0, 1, -1], [1, -1, 1, -2]];
    }
    return [];
}

/**
 * Canonical per-tile table (`tiles.json` piece entry) derived purely from the
 * piece specification. Matches the exact rendered rock footprint so visual
 * art and ground-unit blocking never disagree.
 */
export function buildCanonicalPieceTileTable(spec) {
    const isPit = Boolean(spec.isPit);
    const depth = isPit ? (spec.depth || 1) : 0;
    const baseHigh = isPit ? (depth === 2 ? -1 : 0) : (spec.kind === "terrace" ? 2 : 1);
    const baseLow = isPit ? (depth === 2 ? -2 : -1) : 0;

    const tiles = [];
    const push = (tx, ty, heightStep, blocked, ramp, role) => {
        tiles.push({ tx, ty, heightStep, blocked, ramp, role });
    };

    if (spec.kind === "straight") {
        const { min, max } = straightAlongSpan(spec.len);
        if (spec.side === "south") {
            for (let tx = min; tx < max; tx++) {
                push(tx, -1, baseHigh, true, false, "lip");
                push(tx, 0, baseLow, true, false, "face");
            }
        } else if (spec.side === "north") {
            for (let tx = min; tx < max; tx++) {
                push(tx, -1, baseLow, true, false, "face");
                push(tx, 0, baseHigh, true, false, "lip");
            }
        } else if (spec.side === "west") {
            for (let ty = min; ty < max; ty++) {
                push(-1, ty, baseLow, true, false, "face");
                push(0, ty, baseHigh, true, false, "lip");
            }
        } else {
            for (let ty = min; ty < max; ty++) {
                push(-1, ty, baseHigh, true, false, "lip");
                push(0, ty, baseLow, true, false, "face");
            }
        }
    } else if (spec.kind === "outer") {
        const highTx = spec.corner.includes("e") ? -1 : 0;
        const highTy = spec.corner.includes("s") ? -1 : 0;
        for (const ty of [-1, 0]) {
            for (const tx of [-1, 0]) {
                const isHigh = tx === highTx && ty === highTy;
                push(tx, ty, isHigh ? baseHigh : baseLow, true, false, isHigh ? "lip" : "face");
            }
        }
    } else if (spec.kind === "inner") {
        const lowTx = spec.corner.includes("e") ? 0 : -1;
        const lowTy = spec.corner.includes("s") ? 0 : -1;
        for (const ty of [-1, 0]) {
            for (const tx of [-1, 0]) {
                const isLow = tx === lowTx && ty === lowTy;
                push(tx, ty, isLow ? baseLow : baseHigh, true, false, isLow ? "face" : "lip");
            }
        }
    } else if (spec.kind === "slant") {
        // Cover the 2-step diagonal contour plus its half-tile rock lip & face (strictly inside [-2..1]x[-2..1]).
        const isPos = spec.side === "se" || spec.side === "nw"; // line u + v = 0
        const highSign = (spec.side === "se" || spec.side === "sw") ? -1 : 1;
        for (let ty = -2; ty <= 1; ty++) {
            for (let tx = -2; tx <= 1; tx++) {
                const cx = tx + 0.5;
                const cy = ty + 0.5;
                const d = isPos ? (cx + cy) : (cx - cy);
                // Keep tiles within 1.45 tiles of the diagonal line and inside the diagonal end caps
                const s = Math.SQRT1_2;
                const along = isPos ? (cx - cy) * s : (cx + cy) * s;
                const across = (spec.side === "se" ? (-cx - cy)
                    : spec.side === "sw" ? (cx - cy)
                        : spec.side === "ne" ? (-cx + cy)
                            : (cx + cy)) * s;
                if (Math.abs(along) > 2.2) continue;
                if (across < -1.15 || across > 1.15) continue;
                // Exclude far outer corner tips that never hold rock pixels
                if (Math.abs(d) > 2.10) continue;
                const isHigh = across * highSign < 0 ? (spec.side === "se" || spec.side === "ne") : (spec.side === "sw" || spec.side === "nw");
                const onHighSide = across >= 0;
                push(tx, ty, onHighSide ? baseHigh : baseLow, true, false, onHighSide ? "lip" : "face");
                void isHigh;
            }
        }
    } else if (spec.kind === "end") {
        for (const ty of [-1, 0]) {
            for (const tx of [-1, 0]) {
                let isLip = false;
                if (spec.dir === "east" || spec.dir === "west") isLip = ty === -1;
                else isLip = tx === 0;
                push(tx, ty, isLip ? baseHigh : baseLow, true, false, isLip ? "lip" : "face");
            }
        }
    } else if (spec.kind === "gap") {
        if (spec.axis === "ew") {
            for (const ty of [-1, 0]) {
                for (const tx of [-2, -1, 0, 1]) {
                    const isGap = tx === -1 || tx === 0;
                    const isHigh = ty === -1;
                    push(tx, ty, isGap ? baseLow : (isHigh ? baseHigh : baseLow), !isGap, false, isGap ? "gap" : "shoulder");
                }
            }
        } else {
            for (const ty of [-2, -1, 0, 1]) {
                for (const tx of [-1, 0]) {
                    const isGap = ty === -1 || ty === 0;
                    const isHigh = tx === 0;
                    push(tx, ty, isGap ? baseLow : (isHigh ? baseHigh : baseLow), !isGap, false, isGap ? "gap" : "shoulder");
                }
            }
        }
    } else if (spec.kind === "ramp") {
        const isSN = spec.side === "south" || spec.side === "north";
        if (isSN) {
            for (const ty of [-1, 0]) {
                for (const tx of [-2, -1, 0, 1]) {
                    const isRamp = tx === -1 || tx === 0;
                    const isHigh = spec.side === "south" ? ty === -1 : ty === 0;
                    push(tx, ty, isHigh ? baseHigh : baseLow, !isRamp, isRamp, isRamp ? "ramp" : "shoulder");
                }
            }
        } else {
            for (const ty of [-2, -1, 0, 1]) {
                for (const tx of [-1, 0]) {
                    const isRamp = ty === -1 || ty === 0;
                    const isHigh = spec.side === "west" ? tx === 0 : tx === -1;
                    push(tx, ty, isHigh ? baseHigh : baseLow, !isRamp, isRamp, isRamp ? "ramp" : "shoulder");
                }
            }
        }
    } else if (spec.kind === "terrace") {
        const mid = isPit ? baseLow + 1 : 1;
        if (spec.side === "south") {
            for (const ty of [-1, 0, 1]) {
                for (const tx of [-2, -1, 0, 1]) {
                    const step = ty === -1 ? baseHigh : ty === 0 ? mid : baseLow;
                    const role = ty === -1 ? "lip" : ty === 0 ? "bench" : "face";
                    push(tx, ty, step, true, false, role);
                }
            }
        } else if (spec.side === "north") {
            for (const ty of [-1, 0, 1]) {
                for (const tx of [-2, -1, 0, 1]) {
                    const step = ty === -1 ? baseLow : ty === 0 ? mid : baseHigh;
                    const role = ty === -1 ? "face" : ty === 0 ? "bench" : "lip";
                    push(tx, ty, step, true, false, role);
                }
            }
        } else if (spec.side === "west") {
            for (const ty of [-2, -1, 0, 1]) {
                for (const tx of [-1, 0, 1]) {
                    const step = tx === -1 ? baseLow : tx === 0 ? mid : baseHigh;
                    const role = tx === -1 ? "face" : tx === 0 ? "bench" : "lip";
                    push(tx, ty, step, true, false, role);
                }
            }
        } else {
            for (const ty of [-2, -1, 0, 1]) {
                for (const tx of [-1, 0, 1]) {
                    const step = tx === -1 ? baseHigh : tx === 0 ? mid : baseLow;
                    const role = tx === -1 ? "lip" : tx === 0 ? "bench" : "face";
                    push(tx, ty, step, true, false, role);
                }
            }
        }
    }

    tiles.sort((a, b) => (a.ty - b.ty) || (a.tx - b.tx));
    const blockedCount = tiles.filter((t) => t.blocked).length;
    const freeCount = tiles.length - blockedCount;
    const minTx = tiles.length ? Math.min(...tiles.map((t) => t.tx)) : 0;
    const maxTx = tiles.length ? Math.max(...tiles.map((t) => t.tx)) : 0;
    const minTy = tiles.length ? Math.min(...tiles.map((t) => t.ty)) : 0;
    const maxTy = tiles.length ? Math.max(...tiles.map((t) => t.ty)) : 0;

    return {
        kind: spec.kind,
        side: spec.side || spec.corner || spec.dir || spec.axis || null,
        depth,
        bounds: { minTx, maxTx, minTy, maxTy, width: maxTx - minTx + 1, height: maxTy - minTy + 1 },
        blockedCount,
        freeCount,
        tiles
    };
}

/** Lookup map of `name -> spec` for both natural cliffs and two-depth pits. */
export const CLIFF_SPEC_BY_NAME = Object.freeze(
    Object.fromEntries(CLIFF_ANIM_SPECS.map((s) => [s.name, s]))
);

export const PIT_SPEC_BY_NAME = Object.freeze(
    Object.fromEntries(PIT_ANIM_SPECS.map((s) => [s.name, s]))
);

/** Lookup map of `name -> canonical tile table` for natural cliffs and pits. */
export const CLIFF_TILE_TABLES = Object.freeze(
    Object.fromEntries(CLIFF_ANIM_SPECS.map((s) => [s.name, Object.freeze(buildCanonicalPieceTileTable(s))]))
);

export const PIT_TILE_TABLES = Object.freeze(
    Object.fromEntries(PIT_ANIM_SPECS.map((s) => [s.name, Object.freeze(buildCanonicalPieceTileTable(s))]))
);

/** Whether a piece name is an away-facing rim that can occlude units directly behind (north of) it. */
export function isAwayFacingCliffPiece(name) {
    return typeof name === "string" && (
        name.startsWith("north-")
        || name === "terrace-north"
        || name === "slant-ne"
        || name === "slant-nw"
        || name === "outer-ne"
        || name === "outer-nw"
        || name === "inner-sw"
        || name === "inner-se"
    );
}
