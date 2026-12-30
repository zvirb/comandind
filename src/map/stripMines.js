/**
 * Organic, variable-shape strip mine excavations and concrete quarries
 * (HM01, HM06, HM07 / Q55, Q62, Q70).
 *
 * Replaces fixed 10x10 square pits with organic terraced basins (>= 12x12 up to
 * ~26x20 for outer central quarries), 1 to 3 wide haul ramps (>= 4 tiles wide
 * so two 2x metal trucks pass cleanly), and 2 to 4 distinct ore/stone seam
 * pockets along the stepped benches and pit floor so multiple mobile mines
 * can unpack inside the same pit. Exhausted seam tiles remain bare rock.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { createSeededRng } from "../core/seededRandom.js";
import { TERRAIN_COST, TILE_FLAGS } from "./TileMap.js";
import { NavMap } from "../pathfinding/NavMap.js";

export const MIN_STRIP_MINE_SIZE = 12;
export const STRIP_MINE_SIZE = MIN_STRIP_MINE_SIZE;
export const MAX_STRIP_MINE_WIDTH = 28;
export const MAX_STRIP_MINE_HEIGHT = 24;
export const RAMP_WIDTH_TILES = 4;
export const MOBILE_MINE_WIDTH = 2;
export const METAL_TRUCK_WIDTH = 2;

export const STRIP_MINE_RESOURCES = Object.freeze(["steel", "concrete", "copper"]);

export const STRIP_MINE_DEFAULTS = Object.freeze({
    steel: Object.freeze({ amount: 250, value: 1250, color: 0x6e9bb8, label: "Steel Strip Mine" }),
    concrete: Object.freeze({ amount: 250, value: 1250, color: 0x94a3b8, label: "Concrete Quarry" }),
    copper: Object.freeze({ amount: 180, value: 1440, color: 0xd97b4f, label: "Copper Strip Mine" })
});

/** How far the nearest copper lies from a start on large maps, and at which angle from the way outwards. */
export const NEAR_COPPER_TILES = 40;
const NEAR_COPPER_TURN = (2 * Math.PI) / 3;

export const DEFAULT_MINING_RULES = Object.freeze({
    digRate: 90,
    referencePatchAmount: 110,
    minRichness: 0.45,
    maxRichness: 2.5
});

/** True iff a site or seam/pocket is explicitly marked finite (e.g. scripted mission deposit). */
export function isFiniteStripMineSite(site, seamOrPocket = null) {
    return Boolean(site?.finite === true || seamOrPocket?.finite === true);
}

/** Total richness amount of a pocket, preferring `maxAmount` (unless externally boosted). */
export function pocketAmountOf(site, pocketId) {
    if (!site || !Array.isArray(site.seamTiles)) return 0;
    let total = 0;
    for (const seam of site.seamTiles) {
        if (!seam || seam.pocketId !== pocketId) continue;
        const maxAmt = Number(seam.maxAmount);
        const curAmt = Number(seam.amount);
        if (Number.isFinite(maxAmt) && maxAmt > 0) {
            total += Number.isFinite(curAmt) && curAmt > maxAmt ? curAmt : maxAmt;
        } else if (Number.isFinite(curAmt) && curAmt > 0) {
            total += curAmt;
        }
    }
    return total;
}

/** Convert a patch's richness amount into output per minute around `rules.digRate` (90). */
export function computePatchYieldPerMinute(patchAmount, rules = DEFAULT_MINING_RULES) {
    const base = Number(rules?.digRate) > 0 ? Number(rules.digRate) : DEFAULT_MINING_RULES.digRate;
    const ref = Number(rules?.referencePatchAmount) > 0 ? Number(rules.referencePatchAmount) : DEFAULT_MINING_RULES.referencePatchAmount;
    const minR = Number.isFinite(rules?.minRichness) ? rules.minRichness : DEFAULT_MINING_RULES.minRichness;
    const maxR = Number.isFinite(rules?.maxRichness) ? rules.maxRichness : DEFAULT_MINING_RULES.maxRichness;
    const richness = Math.max(minR, Math.min(maxR, Math.max(0, Number(patchAmount) || 0) / ref));
    return Math.max(1, Math.round(base * richness));
}

/** Effective yield per minute for one pocket (`pocketId`) inside `site`. */
export function getPocketYieldPerMinute(site, pocketId, rules = DEFAULT_MINING_RULES) {
    const base = Number(rules?.digRate) > 0 ? Number(rules.digRate) : DEFAULT_MINING_RULES.digRate;
    if (!site) return base;
    const pocket = Array.isArray(site.seamPockets)
        ? site.seamPockets.find((p) => p && p.id === pocketId)
        : null;
    if (Number.isFinite(pocket?.yieldPerMinute) && pocket.yieldPerMinute > 0 && rules === DEFAULT_MINING_RULES) {
        return Math.max(1, Math.round(pocket.yieldPerMinute));
    }
    if (isFiniteStripMineSite(site, pocket)) {
        if (Number.isFinite(pocket?.yieldPerMinute) && pocket.yieldPerMinute > 0) {
            return Math.max(1, Math.round(pocket.yieldPerMinute));
        }
        return Math.max(1, Math.round(site.yieldPerMinutePerPocket ?? (site.rich ? base * 1.6 : base)));
    }
    const amt = pocketAmountOf(site, pocketId);
    if (amt <= 0) {
        if (Number.isFinite(pocket?.yieldPerMinute) && pocket.yieldPerMinute > 0) {
            return Math.max(1, Math.round(pocket.yieldPerMinute));
        }
        return base;
    }
    return computePatchYieldPerMinute(amt, rules);
}

/** Total yield per minute summed across all seam pockets of `site`. */
export function getSiteYieldPerMinute(site, rules = DEFAULT_MINING_RULES) {
    if (!site) return 0;
    if (Array.isArray(site.seamPockets) && site.seamPockets.length > 0) {
        return site.seamPockets.reduce((sum, p) => sum + getPocketYieldPerMinute(site, p.id, rules), 0);
    }
    if (Array.isArray(site.seamTiles) && site.seamTiles.length > 0) {
        const pocketIds = new Set(site.seamTiles.map((s) => s.pocketId));
        let sum = 0;
        for (const pid of pocketIds) sum += getPocketYieldPerMinute(site, pid, rules);
        return sum;
    }
    return computePatchYieldPerMinute(site.maxAmount ?? site.amount ?? 0, rules);
}

const CARDINAL_DIRS = Object.freeze(["north", "south", "east", "west"]);
const OPPOSITE_DIR = Object.freeze({
    north: "south",
    south: "north",
    east: "west",
    west: "east"
});
const PERP_DIRS = Object.freeze({
    north: ["east", "west"],
    south: ["east", "west"],
    east: ["north", "south"],
    west: ["north", "south"]
});

function clampInt(val, min, max) {
    return Math.max(min, Math.min(max, Math.trunc(val)));
}

function symRound(value) {
    return Math.sign(value) * Math.round(Math.abs(value));
}

function symBoxStart(idealCenter, boxSize, mapCenter) {
    const half = Math.floor(boxSize / 2);
    if (boxSize % 2 === 0 && idealCenter < mapCenter) {
        return idealCenter - half + 1;
    }
    return idealCenter - half;
}

function pickRampDirection(fromX, fromY, toX, toY) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    if (Math.abs(dx) >= Math.abs(dy)) {
        return dx >= 0 ? "east" : "west";
    }
    return dy >= 0 ? "south" : "north";
}

function keyOf(x, y) {
    return `${x},${y}`;
}

/** Deterministic integer hash for `(seed, label)` without Math.random. */
function hashRoleSeed(seed, label) {
    let h = (Math.trunc(Number(seed) || 1) ^ 0x9e3779b1) >>> 0;
    const str = String(label || "");
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
}

/**
 * Choose variable dimensions, shape id, ramp count, and seam pocket count
 * deterministically from `(seed, roleKey)` so twin players get symmetric
 * mirror excavations while roles differ organically.
 */
function pickShapeSpec(roleKey, seed, compact = false) {
    if (compact) {
        const variants = {
            steel: { shapeId: "compact-lobed-steel", width: 12, height: 12, rampCount: 1, pocketCount: 2, lobeMode: "wings" },
            concrete: { shapeId: "compact-lobed-concrete", width: 12, height: 12, rampCount: 1, pocketCount: 2, lobeMode: "wings" },
            "copper-near": { shapeId: "compact-near-copper", width: 12, height: 12, rampCount: 1, pocketCount: 2, lobeMode: "wings" },
            "copper-exp": { shapeId: "compact-basin-copper", width: 12, height: 12, rampCount: 2, pocketCount: 2, lobeMode: "cross" },
            "copper-outer": { shapeId: "compact-canyon-copper", width: 12, height: 12, rampCount: 2, pocketCount: 2, lobeMode: "canyon" }
        };
        return variants[roleKey] || variants.steel;
    }

    if (roleKey === "steel" || roleKey === "concrete") {
        const starterRng = createSeededRng(hashRoleSeed(seed, "starter"));
        const width = starterRng.nextInt(14, 17);
        const height = starterRng.nextInt(13, 16);
        const lobeMode = starterRng.pick(["wings", "canyon", "cross"]);
        return {
            shapeId: `${roleKey}-${lobeMode}-${width}x${height}`,
            width,
            height,
            rampCount: starterRng.next() < 0.55 ? 2 : 1,
            pocketCount: starterRng.next() < 0.5 ? 3 : 2,
            lobeMode
        };
    }
    const rng = createSeededRng(hashRoleSeed(seed, roleKey));
    if (roleKey === "copper-near") {
        return { shapeId: "copper-near-14x14", width: 14, height: 14, rampCount: 1, pocketCount: 2, lobeMode: "wings" };
    }
    if (roleKey === "copper-outer") {
        const width = rng.nextInt(20, 27);
        const height = rng.nextInt(18, 22);
        return {
            shapeId: `copper-canyon-${width}x${height}`,
            width,
            height,
            rampCount: rng.next() < 0.6 ? 3 : 2,
            pocketCount: rng.next() < 0.6 ? 4 : 3,
            lobeMode: "canyon"
        };
    }
    // copper-exp (larger multi-seam expansion basin)
    const width = rng.nextInt(18, 23);
    const height = rng.nextInt(16, 20);
    return {
        shapeId: `copper-basin-${width}x${height}`,
        width,
        height,
        rampCount: rng.next() < 0.5 ? 3 : 2,
        pocketCount: rng.next() < 0.55 ? 4 : 3,
        lobeMode: rng.pick(["cross", "canyon", "wings"])
    };
}

/**
 * Build an organic, vertically symmetric multi-lobe pit mask strictly inside
 * `[1..w-2] x [1..h-2]`, returning `{ pitTiles: [{x,y,depth}], coreBounds }`.
 * Corners are carved away so the excavation is clearly non-rectangular.
 */
function buildOrganicPitMask(tx, ty, width, height, lobeMode = "wings") {
    const inside = new Uint8Array(width * height);
    const cx = (width - 1) / 2;
    const cy = (height - 1) / 2;

    const stampEllipse = (ex, ey, rx, ry) => {
        const invRx2 = 1 / Math.max(1, rx * rx);
        const invRy2 = 1 / Math.max(1, ry * ry);
        for (let ly = 1; ly < height - 1; ly++) {
            for (let lx = 1; lx < width - 1; lx++) {
                const dx = lx - ex;
                const dy = ly - ey;
                if (dx * dx * invRx2 + dy * dy * invRy2 <= 1.0) {
                    inside[ly * width + lx] = 1;
                }
            }
        }
    };

    // Main central basin (leaves corners open for organic silhouette)
    stampEllipse(cx, cy, width * 0.42, height * 0.41);

    // Secondary organic lobes (kept vertically symmetric around local mid-Y)
    if (lobeMode === "wings") {
        stampEllipse(cx - width * 0.24, cy, width * 0.22, height * 0.26);
        stampEllipse(cx + width * 0.24, cy, width * 0.22, height * 0.26);
    } else if (lobeMode === "canyon") {
        stampEllipse(cx - width * 0.22, cy - height * 0.14, width * 0.22, height * 0.2);
        stampEllipse(cx - width * 0.22, cy + height * 0.14, width * 0.22, height * 0.2);
        stampEllipse(cx + width * 0.2, cy, width * 0.24, height * 0.24);
    } else if (lobeMode === "diagonal") {
        stampEllipse(cx - width * 0.18, cy - height * 0.17, width * 0.23, height * 0.2);
        stampEllipse(cx - width * 0.18, cy + height * 0.17, width * 0.23, height * 0.2);
        stampEllipse(cx + width * 0.18, cy - height * 0.17, width * 0.2, height * 0.19);
        stampEllipse(cx + width * 0.18, cy + height * 0.17, width * 0.2, height * 0.19);
    } else {
        // cross / multi-alcove basin
        stampEllipse(cx, cy - height * 0.22, width * 0.26, height * 0.22);
        stampEllipse(cx, cy + height * 0.22, width * 0.26, height * 0.22);
        stampEllipse(cx - width * 0.22, cy, width * 0.2, height * 0.24);
        stampEllipse(cx + width * 0.22, cy, width * 0.2, height * 0.24);
    }

    // Explicitly remove outer bounding corners for crisp non-rectangular quarry read
    inside[1 * width + 1] = 0;
    inside[1 * width + (width - 2)] = 0;
    inside[(height - 2) * width + 1] = 0;
    inside[(height - 2) * width + (width - 2)] = 0;

    // Guarantee a solid inner pit floor so mobile mines, 2x trucks & 3x builders fit cleanly (M51)
    const coreW = Math.max(6, Math.min(width - 6, Math.floor(width * 0.48)));
    const coreH = Math.max(6, Math.min(height - 6, Math.floor(height * 0.48)));
    const coreLx = Math.floor((width - coreW) / 2);
    const coreLy = Math.floor((height - coreH) / 2);
    for (let ly = coreLy; ly < coreLy + coreH; ly++) {
        for (let lx = coreLx; lx < coreLx + coreW; lx++) {
            inside[ly * width + lx] = 1;
        }
    }

    // Prune isolated 1-tile spikes so vehicle navigation stays smooth
    for (let ly = 1; ly < height - 1; ly++) {
        for (let lx = 1; lx < width - 1; lx++) {
            if (!inside[ly * width + lx]) continue;
            const n = inside[(ly - 1) * width + lx] + inside[(ly + 1) * width + lx]
                + inside[ly * width + (lx - 1)] + inside[ly * width + (lx + 1)];
            if (n < 2) inside[ly * width + lx] = 0;
        }
    }

    // Classify outer bench (depth = 1) vs inner deep floor (depth = 2)
    const pitTiles = [];
    for (let ly = 1; ly < height - 1; ly++) {
        for (let lx = 1; lx < width - 1; lx++) {
            if (!inside[ly * width + lx]) continue;
            const surrounded = inside[(ly - 1) * width + lx] && inside[(ly + 1) * width + lx]
                && inside[ly * width + (lx - 1)] && inside[ly * width + (lx + 1)];
            pitTiles.push({
                x: tx + lx,
                y: ty + ly,
                depth: surrounded ? 2 : 1
            });
        }
    }

    return {
        pitTiles,
        coreBounds: {
            x: tx + coreLx,
            y: ty + coreLy,
            width: coreW,
            height: coreH
        }
    };
}

/**
 * Carve 1 to 3 wide haul ramps (>= 4 tiles wide) from the pit bounding edge
 * straight into the deep pit floor so two 2x metal trucks pass side-by-side.
 */
function buildWideRamps(tx, ty, width, height, primaryDir, rampCount, coreBounds, rampWidth = RAMP_WIDTH_TILES, mirrorSecondary = false) {
    const w = Math.max(RAMP_WIDTH_TILES, Math.min(rampWidth, Math.min(width, height) - 4));
    const dirs = [primaryDir];
    if (rampCount >= 2) {
        const perp = PERP_DIRS[primaryDir];
        dirs.push(mirrorSecondary ? perp[1] : perp[0]);
    }
    if (rampCount >= 3) dirs.push(OPPOSITE_DIR[primaryDir]);

    const seen = new Set();
    const allTiles = [];
    const ramps = [];

    const coreMinX = coreBounds.x - tx;
    const coreMaxX = coreBounds.x + coreBounds.width - 1 - tx;
    const coreMinY = coreBounds.y - ty;
    const coreMaxY = coreBounds.y + coreBounds.height - 1 - ty;

    for (const dir of dirs) {
        const tiles = [];
        const midX = Math.floor((width - w) / 2);
        const midY = Math.floor((height - w) / 2);

        if (dir === "south") {
            for (let ly = height - 1; ly >= coreMaxY; ly--) {
                for (let lx = midX; lx < midX + w; lx++) {
                    tiles.push({ x: tx + lx, y: ty + ly });
                }
            }
        } else if (dir === "north") {
            for (let ly = 0; ly <= coreMinY; ly++) {
                for (let lx = midX; lx < midX + w; lx++) {
                    tiles.push({ x: tx + lx, y: ty + ly });
                }
            }
        } else if (dir === "east") {
            for (let lx = width - 1; lx >= coreMaxX; lx--) {
                for (let ly = midY; ly < midY + w; ly++) {
                    tiles.push({ x: tx + lx, y: ty + ly });
                }
            }
        } else {
            for (let lx = 0; lx <= coreMinX; lx++) {
                for (let ly = midY; ly < midY + w; ly++) {
                    tiles.push({ x: tx + lx, y: ty + ly });
                }
            }
        }

        ramps.push({ direction: dir, width: w, tiles });
        for (const tile of tiles) {
            const k = keyOf(tile.x, tile.y);
            if (!seen.has(k)) {
                seen.add(k);
                allTiles.push(tile);
            }
        }
    }

    return { ramps, rampTiles: allTiles, rampWidth: w };
}

/**
 * Align `pitTiles` depths directly with each 4-wide ramp's grade (`stage 0`
 * mouth at surface height `0`, `stage 1` bench at `depth = 1`, `stage 2` toe
 * and 1-tile inner landing at `depth = 2`) so physics heights and 3D quarry
 * sprites match seamlessly across every height step (M51).
 */
function gradePitTilesAlongRamps(pitTiles, ramps, rampTiles, rampDirection) {
    const byKey = new Map();
    for (const pt of pitTiles) byKey.set(keyOf(pt.x, pt.y), pt);
    const { rampByKey } = planStripMineRampSteps({ ramps, rampTiles, rampDirection });
    for (const info of rampByKey.values()) {
        const k = keyOf(info.tx, info.ty);
        if (info.stepCount >= 3) {
            if (info.stage === 0) {
                byKey.delete(k);
            } else if (info.stage === 1) {
                byKey.set(k, { x: info.tx, y: info.ty, depth: 1 });
            } else {
                byKey.set(k, { x: info.tx, y: info.ty, depth: 2 });
                const lx = info.tx + info.inX;
                const ly = info.ty + info.inY;
                byKey.set(keyOf(lx, ly), { x: lx, y: ly, depth: 2 });
            }
        } else if (info.stepCount === 2) {
            if (info.stepIdx === 0) byKey.delete(k);
            else byKey.set(k, { x: info.tx, y: info.ty, depth: 1 });
        } else {
            byKey.set(k, { x: info.tx, y: info.ty, depth: 1 });
        }
    }
    return [...byKey.values()].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
}

/**
 * Self-contained local reachability solver (zero TileMap/NavMap imports) matching
 * `TileMap.isCliffEdge` and `NavMap` clearance DP. Returns keys of pit tiles where
 * both a 2x2 mobile mine can unpack centered on the tile AND a 3x3 widest vehicle
 * can reach and stand flat on the tile's level without overhanging a pit edge.
 */
function computePatchEligibleTiles(tx, ty, width, height, pitTiles, ramps, rampTiles, rampDirection) {
    const lw = width + 4;
    const lh = height + 4;
    const ox = tx - 2;
    const oy = ty - 2;
    const total = lw * lh;
    const heights = new Int8Array(total);
    const flags = new Uint8Array(total);

    for (const pt of pitTiles) {
        const lx = pt.x - ox;
        const ly = pt.y - oy;
        if (lx < 0 || lx >= lw || ly < 0 || ly >= lh) continue;
        heights[ly * lw + lx] = pt.depth >= 2 ? -2 : -1;
    }
    const { rampByKey } = planStripMineRampSteps({ ramps, rampTiles, rampDirection });
    for (const info of rampByKey.values()) {
        const lx = info.tx - ox;
        const ly = info.ty - oy;
        if (lx < 0 || lx >= lw || ly < 0 || ly >= lh) continue;
        const idx = ly * lw + lx;
        const axisBit = (info.direction === "east" || info.direction === "west") ? 64 : 32;
        flags[idx] |= 1 | axisBit;
        if (info.stepCount >= 3) {
            heights[idx] = info.stage === 0 ? 0 : (info.stage === 1 ? -1 : -2);
        } else if (info.stepCount === 2) {
            heights[idx] = info.stepIdx === 0 ? 0 : -1;
        } else {
            heights[idx] = -1;
        }
    }

    const isEdge = (ax, ay, bx, by) => {
        const aIdx = ay * lw + ax;
        const bIdx = by * lw + bx;
        const diff = Math.abs(heights[aIdx] - heights[bIdx]);
        if (diff === 0) return false;
        if (diff > 1) return true;
        const fA = flags[aIdx];
        const fB = flags[bIdx];
        const rampA = (fA & 1) !== 0;
        const rampB = (fB & 1) !== 0;
        if (!rampA && !rampB) return true;
        const axisBit = ax === bx ? 32 : 64;
        const okA = (fA & 96) === 0 || (fA & axisBit) !== 0;
        const okB = (fB & 96) === 0 || (fB & axisBit) !== 0;
        return (rampA && !okA) || (rampB && !okB);
    };

    const edges = new Uint8Array(total);
    for (let y = 0; y < lh; y++) {
        for (let x = 0; x < lw; x++) {
            let bits = 0;
            if (x + 1 < lw && isEdge(x, y, x + 1, y)) bits |= 1;
            if (y + 1 < lh && isEdge(x, y, x, y + 1)) bits |= 2;
            edges[y * lw + x] = bits;
        }
    }
    const clear = new Uint8Array(total);
    for (let y = lh - 1; y >= 0; y--) {
        for (let x = lw - 1; x >= 0; x--) {
            const i = y * lw + x;
            if (x === lw - 1 || y === lh - 1 || edges[i] !== 0 || (edges[i + 1] & 2) !== 0 || (edges[i + lw] & 1) !== 0) {
                clear[i] = 1;
            } else {
                clear[i] = 1 + Math.min(7, clear[i + 1], clear[i + lw], clear[i + lw + 1]);
            }
        }
    }

    const flood = (w) => {
        const reach = new Uint8Array(total);
        if (clear[0] < w) return reach;
        const q = [0];
        reach[0] = 1;
        for (let head = 0; head < q.length; head++) {
            const cur = q[head];
            const cx = cur % lw;
            const cy = (cur - cx) / lw;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    const nx = cx + dx;
                    const ny = cy + dy;
                    if (nx < 0 || nx >= lw || ny < 0 || ny >= lh) continue;
                    const ni = ny * lw + nx;
                    if (reach[ni] || clear[ni] < w) continue;
                    if (dx !== 0 && dy !== 0 && (clear[cy * lw + nx] < w || clear[ny * lw + cx] < w)) continue;
                    reach[ni] = 1;
                    q.push(ni);
                }
            }
        }
        return reach;
    };

    const reach2 = flood(2);
    const reach3 = flood(3);
    const allSame = (ax, ay, size, h) => {
        if (ax < 0 || ay < 0 || ax + size > lw || ay + size > lh) return false;
        for (let dy = 0; dy < size; dy++) {
            for (let dx = 0; dx < size; dx++) {
                if (heights[(ay + dy) * lw + (ax + dx)] !== h) return false;
            }
        }
        return true;
    };

    const eligible = new Set();
    for (const pt of pitTiles) {
        const lx = pt.x - ox;
        const ly = pt.y - oy;
        if (lx < 1 || ly < 1 || lx >= lw - 1 || ly >= lh - 1) continue;
        const hT = heights[ly * lw + lx];
        if (!reach2[ly * lw + lx] || !allSame(lx, ly, 2, hT)) continue;
        if (!reach2[(ly - 1) * lw + (lx - 1)] || !allSame(lx - 1, ly - 1, 2, hT)) continue;
        let ok3 = false;
        for (let ay = ly - 2; ay <= ly && !ok3; ay++) {
            for (let ax = lx - 2; ax <= lx; ax++) {
                if (ax >= 0 && ay >= 0 && ax < lw && ay < lh && reach3[ay * lw + ax] && allSame(ax, ay, 3, hT)) {
                    ok3 = true;
                    break;
                }
            }
        }
        if (ok3) eligible.add(keyOf(pt.x, pt.y));
    }
    return eligible;
}

/**
 * Partition pit bench & floor tiles (excluding ramps) into 2 to 4 distinct
 * multi-tile seam pockets so multiple mobile mines can unpack in one pit.
 */
function buildSeamPockets(
    siteId,
    pitTiles,
    rampTiles,
    centerX,
    centerY,
    resourceType,
    maxAmount,
    desiredPockets = 2,
    { finite = false, yieldPerMinute = null, rich = false, eligibleSet = null } = {}
) {
    const rampSet = new Set(rampTiles.map((t) => keyOf(t.x, t.y)));
    const depthMap = new Map(pitTiles.map((t) => [keyOf(t.x, t.y), t.depth]));
    const nonRamp = pitTiles.filter((t) => !rampSet.has(keyOf(t.x, t.y)));
    const possible = eligibleSet ? nonRamp.filter((t) => eligibleSet.has(keyOf(t.x, t.y))) : nonRamp;
    const eligible = possible.filter((t) => t.depth === 2);
    const candidates = eligible.length >= 2 ? eligible : nonRamp;
    if (candidates.length === 0) return { seamPockets: [], seamTiles: [] };

    const candidateSet = new Set(candidates.map((t) => keyOf(t.x, t.y)));
    const safeFloorSet = new Set();
    for (const t of candidates) {
        if (depthMap.get(keyOf(t.x, t.y - 1)) === 2) {
            safeFloorSet.add(keyOf(t.x, t.y));
        }
    }
    const covers2x2 = (tile, set) => {
        for (let oy = -1; oy <= 0; oy++) {
            for (let ox = -1; ox <= 0; ox++) {
                const ax = tile.x + ox;
                const ay = tile.y + oy;
                if (
                    set.has(keyOf(ax, ay))
                    && set.has(keyOf(ax + 1, ay))
                    && set.has(keyOf(ax, ay + 1))
                    && set.has(keyOf(ax + 1, ay + 1))
                ) {
                    return true;
                }
            }
        }
        return false;
    };

    const targetPockets = clampInt(desiredPockets, 2, 4);
    const sectorCount = targetPockets;
    const buckets = Array.from({ length: sectorCount }, () => []);

    for (const tile of candidates) {
        const angle = Math.atan2(tile.y - centerY, tile.x - centerX) + Math.PI;
        const sector = Math.min(sectorCount - 1, Math.floor((angle / (Math.PI * 2)) * sectorCount));
        buckets[sector].push(tile);
    }

    const scoreTile = (t) => {
        const safe2x2 = covers2x2(t, safeFloorSet) ? 1 : 0;
        const any2x2 = covers2x2(t, candidateSet) ? 1 : 0;
        const awayFromNorth = safeFloorSet.has(keyOf(t.x, t.y)) ? 1 : 0;
        return safe2x2 * 8 + any2x2 * 4 + awayFromNorth * 2 + (t.depth === 2 ? 1 : 0);
    };

    // Prefer M52-safe 2x2 deep floor tiles, keeping clusters contiguous inside each sector.
    const chosenGroups = [];
    for (let s = 0; s < buckets.length; s++) {
        const list = buckets[s];
        if (list.length === 0) continue;
        list.sort((a, b) => {
            const diff = scoreTile(b) - scoreTile(a);
            if (diff !== 0) return diff;
            if (a.y !== b.y) return a.y - b.y;
            return a.x - b.x;
        });
        const take = Math.min(list.length, list.length >= 4 ? 4 : list.length);
        chosenGroups.push(list.slice(0, take));
    }

    // Fallback: guarantee at least 2 distinct pockets by splitting evenly if a sector was emptied by ramps
    if (chosenGroups.length < 2 && candidates.length >= 4) {
        const ordered = [...candidates].sort((a, b) => (scoreTile(b) - scoreTile(a)) || (a.y - b.y) || (a.x - b.x));
        const half = Math.floor(ordered.length / 2);
        chosenGroups.length = 0;
        chosenGroups.push(ordered.slice(0, Math.min(4, half)));
        chosenGroups.push(ordered.slice(half, Math.min(ordered.length, half + 4)));
    }

    const totalTiles = chosenGroups.reduce((sum, g) => sum + g.length, 0);
    const base = Math.floor(maxAmount / Math.max(1, totalTiles));
    let rem = maxAmount - base * totalTiles;

    const seamPockets = [];
    const seamTiles = [];

    chosenGroups.forEach((group, index) => {
        const pocketId = `${siteId}-pocket-${index}`;
        const band = group.some((t) => t.depth === 1) ? "bench" : "floor";
        let pocketAmount = 0;
        const tiles = group.map((pos) => {
            const tileAmount = base + (rem > 0 ? 1 : 0);
            if (rem > 0) rem--;
            pocketAmount += tileAmount;
            const seam = {
                x: pos.x,
                y: pos.y,
                resourceType,
                band: pos.depth === 1 ? "bench" : "floor",
                pocketId,
                amount: tileAmount,
                maxAmount: tileAmount,
                depleted: tileAmount <= 0,
                surface: tileAmount <= 0 ? "rock" : resourceType,
                finite: Boolean(finite)
            };
            seamTiles.push(seam);
            return seam;
        });
        const pocketYield = Number.isFinite(yieldPerMinute) && yieldPerMinute > 0
            ? Math.max(1, Math.round(yieldPerMinute))
            : (finite
                ? Math.max(1, Math.round(DEFAULT_MINING_RULES.digRate * (rich ? 1.6 : 1)))
                : computePatchYieldPerMinute(pocketAmount));
        seamPockets.push({
            id: pocketId,
            index,
            resourceType,
            band,
            amount: pocketAmount,
            finite: Boolean(finite),
            yieldPerMinute: pocketYield,
            tiles
        });
    });

    return { seamPockets, seamTiles };
}

/**
 * Create a canonical organic, variable-shape strip mine or quarry site (HM07, EC23).
 * Guarantees bounding size >= 12x12, wide haul ramps (>= 4 tiles), and 2 to 4
 * distinct seam pockets whose `amount` expresses richness (`yieldPerMinute`).
 * Sites are endless by default; pass `finite: true` for scripted mission sites.
 */
export function createStripMineSite({
    id,
    x,
    y,
    resourceType = "steel",
    amount,
    rich = false,
    rampDirection = "south",
    ownerPlayerId = null,
    expansion = false,
    size = STRIP_MINE_SIZE,
    width,
    height,
    shapeId = null,
    lobeMode = "wings",
    rampCount = 1,
    pocketCount = 2,
    mirrorSecondary = false,
    finite = false,
    yieldPerMinute = null
}) {
    const type = STRIP_MINE_RESOURCES.includes(resourceType) ? resourceType : "steel";
    const def = STRIP_MINE_DEFAULTS[type];
    const dir = CARDINAL_DIRS.includes(rampDirection) ? rampDirection : "south";
    const maxAmount = amount !== undefined
        ? Math.max(1, Math.trunc(amount))
        : (rich ? Math.round(def.amount * 1.6) : def.amount);
    const value = rich ? Math.round(def.value * 1.6) : def.value;
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);

    const w = Math.max(MIN_STRIP_MINE_SIZE, Math.trunc(width ?? size));
    const h = Math.max(MIN_STRIP_MINE_SIZE, Math.trunc(height ?? size));
    const centerX = tx + Math.floor(w / 2);
    const centerY = ty + Math.floor(h / 2);
    const siteId = id || `mine-${type}-${tx}-${ty}`;

    const { pitTiles: rawPitTiles, coreBounds } = buildOrganicPitMask(tx, ty, w, h, lobeMode);
    const { ramps, rampTiles, rampWidth } = buildWideRamps(
        tx, ty, w, h, dir, rampCount, coreBounds, RAMP_WIDTH_TILES, mirrorSecondary
    );
    const pitTiles = gradePitTilesAlongRamps(rawPitTiles, ramps, rampTiles, dir);
    const eligibleSet = computePatchEligibleTiles(tx, ty, w, h, pitTiles, ramps, rampTiles, dir);
    const { seamPockets, seamTiles } = buildSeamPockets(
        siteId, pitTiles, rampTiles, centerX, centerY, type, maxAmount, pocketCount,
        { finite: Boolean(finite), yieldPerMinute, rich: Boolean(rich), eligibleSet }
    );
    const siteYield = seamPockets.reduce((sum, p) => sum + (p.yieldPerMinute || 0), 0);

    return {
        id: siteId,
        resourceType: type,
        kind: type === "concrete" ? "quarry" : "strip-mine",
        shapeId: shapeId || `${type}-${lobeMode}-${w}x${h}`,
        x: tx,
        y: ty,
        width: w,
        height: h,
        centerX,
        centerY,
        rampDirection: dir,
        rampWidth,
        ramps,
        rampTiles,
        pitTiles,
        pitBounds: { x: tx + 1, y: ty + 1, width: w - 2, height: h - 2 },
        coreBounds,
        seamPockets,
        seamTiles,
        amount: maxAmount,
        maxAmount,
        yieldPerMinute: siteYield,
        value,
        rich: Boolean(rich),
        finite: Boolean(finite),
        depleted: false,
        ownerPlayerId,
        expansion: Boolean(expansion),
        discoveredBy: []
    };
}

/** The same site after the map grew (see MapShift). */
export function shiftStripMineSite(site, shift) {
    const shiftedSeamTiles = Array.isArray(site.seamTiles)
        ? site.seamTiles.map((tile) => shift.tile(tile))
        : [];
    const shiftedPockets = Array.isArray(site.seamPockets)
        ? site.seamPockets.map((pocket) => ({
            ...pocket,
            tiles: Array.isArray(pocket.tiles) ? pocket.tiles.map((tile) => shift.tile(tile)) : []
        }))
        : [];
    const shiftedRamps = Array.isArray(site.ramps)
        ? site.ramps.map((ramp) => ({
            ...ramp,
            tiles: Array.isArray(ramp.tiles) ? ramp.tiles.map((tile) => shift.tile(tile)) : []
        }))
        : [];
    return {
        ...shift.tile(site),
        centerX: site.centerX + shift.dx,
        centerY: site.centerY + shift.dy,
        pitTiles: Array.isArray(site.pitTiles) ? site.pitTiles.map((tile) => shift.tile(tile)) : [],
        ramps: shiftedRamps,
        rampTiles: site.rampTiles.map((tile) => shift.tile(tile)),
        pitBounds: shift.tile(site.pitBounds),
        coreBounds: shift.tile(site.coreBounds),
        seamPockets: shiftedPockets,
        seamTiles: shiftedSeamTiles
    };
}

/** True iff world tile `(tx, ty)` lies inside the unbuildable organic pit (excluding ramps). */
export function isPitFloorTile(site, tx, ty) {
    if (!isPitUnbuildableTile(site, tx, ty)) return false;
    for (const rt of site.rampTiles || []) {
        if (rt.x === tx && rt.y === ty) return false;
    }
    return true;
}

/** True iff world tile `(tx, ty)` is anywhere inside the unbuildable organic pit footprint. */
export function isPitUnbuildableTile(site, tx, ty) {
    if (Array.isArray(site.pitTiles) && site.pitTiles.length > 0) {
        for (const pt of site.pitTiles) {
            if (pt.x === tx && pt.y === ty) return true;
        }
        return false;
    }
    const p = site.pitBounds;
    return tx >= p.x && ty >= p.y && tx < p.x + p.width && ty < p.y + p.height;
}

/** Return `{ site, seam }` if world tile `(tx, ty)` is a seam tile, or `null`. */
export function getSeamAtTile(siteOrSites, tx, ty) {
    const list = Array.isArray(siteOrSites) ? siteOrSites : (siteOrSites ? [siteOrSites] : []);
    for (const site of list) {
        if (!site || !Array.isArray(site.seamTiles)) continue;
        for (const seam of site.seamTiles) {
            if (seam.x === tx && seam.y === ty) {
                return { site, seam };
            }
        }
    }
    return null;
}

/**
 * EC13 / EC23 query: check whether world tile `(tx, ty)` is a free
 * (unoccupied, and not exhausted if `finite: true`) seam tile for a mobile mine.
 */
export function queryFreeSeamTile(siteOrSites, tx, ty, isOccupied = null) {
    const hit = getSeamAtTile(siteOrSites, tx, ty);
    if (!hit) {
        return { free: false, resourceType: null, site: null, seam: null, reason: "not-a-seam" };
    }
    const { site, seam } = hit;
    const finite = isFiniteStripMineSite(site, seam);
    if (finite && (seam.depleted || seam.amount <= 0)) {
        return { free: false, resourceType: seam.resourceType, site, seam, reason: "depleted" };
    }
    if (typeof isOccupied === "function" && isOccupied(tx, ty, site, seam)) {
        return { free: false, resourceType: seam.resourceType, site, seam, reason: "occupied" };
    }
    return {
        free: true,
        resourceType: seam.resourceType,
        site,
        seam,
        amount: seam.amount,
        maxAmount: seam.maxAmount,
        yieldPerMinute: getPocketYieldPerMinute(site, seam.pocketId),
        finite,
        reason: null
    };
}

/**
 * Harvest up to `requestedAmount` from the seam tile at `(tx, ty)`.
 * Endless sites (EC23 default) take nothing away and heal legacy depletion flags.
 * Scripted `finite: true` sites deduct down to 0 and turn to bare rock.
 */
export function harvestSeamTile(site, tx, ty, requestedAmount) {
    if (!site || !Array.isArray(site.seamTiles) || requestedAmount <= 0) {
        return { harvested: 0, remaining: 0, depleted: false, siteDepleted: false };
    }
    const seam = site.seamTiles.find((s) => s.x === tx && s.y === ty);
    if (!seam) {
        return { harvested: 0, remaining: 0, depleted: true, siteDepleted: Boolean(site.depleted) };
    }
    if (!isFiniteStripMineSite(site, seam)) {
        seam.depleted = false;
        if (seam.surface === "rock") seam.surface = seam.resourceType;
        if (!(seam.amount > 0)) seam.amount = Math.max(1, seam.maxAmount || 1);
        site.depleted = false;
        if (Array.isArray(site.seamPockets)) {
            for (const pocket of site.seamPockets) {
                const pTile = pocket.tiles?.find((t) => t.x === tx && t.y === ty);
                if (pTile && pTile !== seam) {
                    pTile.amount = seam.amount;
                    pTile.depleted = false;
                    pTile.surface = seam.surface;
                }
            }
        }
        return {
            harvested: requestedAmount,
            remaining: seam.amount,
            depleted: false,
            siteDepleted: false
        };
    }
    if (seam.depleted || seam.amount <= 0) {
        return { harvested: 0, remaining: seam?.amount ?? 0, depleted: true, siteDepleted: Boolean(site.depleted) };
    }
    const harvested = Math.min(seam.amount, requestedAmount);
    seam.amount -= harvested;
    if (seam.amount <= 0) {
        seam.amount = 0;
        seam.depleted = true;
        seam.surface = "rock";
    }
    // Keep pocket tile view in sync if distinct objects exist
    if (Array.isArray(site.seamPockets)) {
        for (const pocket of site.seamPockets) {
            const pTile = pocket.tiles?.find((t) => t.x === tx && t.y === ty);
            if (pTile && pTile !== seam) {
                pTile.amount = seam.amount;
                pTile.depleted = seam.depleted;
                pTile.surface = seam.surface;
            }
        }
    }
    site.amount = site.seamTiles.reduce((sum, s) => sum + s.amount, 0);
    site.depleted = site.amount <= 0;
    return {
        harvested,
        remaining: seam.amount,
        depleted: seam.depleted,
        siteDepleted: site.depleted
    };
}

/**
 * Stamp an organic strip mine excavation, stepped bench terrace, drivable pit
 * floor, and wide haul ramps onto an M04 string-grid `terrain[y][x]`.
 */
export function applyStripMineToTerrain(terrain, site) {
    const height = terrain.length;
    const width = height > 0 ? terrain[0].length : 0;
    const setTile = (tx, ty, tile) => {
        if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
            terrain[ty][tx] = tile;
        }
    };

    if (Array.isArray(site.pitTiles) && site.pitTiles.length > 0) {
        // 1. Level buildable outer rim around every organic pit tile and ramp mouth (M51)
        for (const pt of site.pitTiles) {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    setTile(pt.x + dx, pt.y + dy, "sand-1");
                }
            }
        }
        for (const rt of site.rampTiles || []) {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    setTile(rt.x + dx, rt.y + dy, "sand-1");
                }
            }
        }
        // 2. Outer stepped terrace benches (depth 1) & deep floor (depth 2)
        for (const pt of site.pitTiles) {
            setTile(pt.x, pt.y, pt.depth === 2 ? "dirt-2" : "dirt-6");
        }
    } else {
        // Legacy rectangular fallback
        const p = site.pitBounds;
        for (let ty = p.y; ty < p.y + p.height; ty++) {
            for (let tx = p.x; tx < p.x + p.width; tx++) {
                setTile(tx, ty, "dirt-6");
            }
        }
        const c = site.coreBounds;
        for (let ty = c.y; ty < c.y + c.height; ty++) {
            for (let tx = c.x; tx < c.x + c.width; tx++) {
                setTile(tx, ty, "dirt-2");
            }
        }
    }

    // 3. Carve wide haul ramps connecting rim directly to deep pit floor
    for (const rt of site.rampTiles) {
        setTile(rt.x, rt.y, "dirt-2");
    }
}

function rectsOverlap(a, b, pad = 1) {
    return !(
        a.x + a.width + pad <= b.x ||
        b.x + b.width + pad <= a.x ||
        a.y + a.height + pad <= b.y ||
        b.y + b.height + pad <= a.y
    );
}

/**
 * Place fair organic strip mine sites on a generated map (HM01, HM06, HM07).
 * Uses role-keyed deterministic templates so twin players mirror cleanly.
 */
export function placeStripMineSites(terrain, startingPositions = [], options = {}) {
    const height = options.height ?? terrain.length;
    const width = options.width ?? (terrain[0]?.length || 0);
    const seed = options.seed ?? 1;
    const resources = options.resources || [];
    const margin = 1;
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const minDim = Math.min(width, height);
    const denseSmallEight = minDim <= 160 && startingPositions.length >= 8;
    const compact = minDim < 120 || denseSmallEight;
    const sites = [];

    const overlapsResource = (rect) => {
        for (const field of resources) {
            if (!Array.isArray(field)) continue;
            for (const tile of field) {
                if (
                    tile.x >= rect.x - 1 && tile.x < rect.x + rect.width + 1 &&
                    tile.y >= rect.y - 1 && tile.y < rect.y + rect.height + 1
                ) {
                    return true;
                }
            }
        }
        return false;
    };

    const startPad = minDim < 56 ? 2 : (minDim < 96 ? 4 : 6);
    const overlapsStart = (rect) => {
        for (const pos of startingPositions) {
            if (rectsOverlap(rect, {
                x: pos.x - startPad,
                y: pos.y - startPad,
                width: startPad * 2 + 1,
                height: startPad * 2 + 1
            }, 1)) {
                return true;
            }
        }
        return false;
    };

    const distFromStart = minDim < 120
        ? Math.max(8, Math.min(14, Math.floor(minDim * 0.2)))
        : (denseSmallEight ? 14 : Math.max(15, Math.min(16, Math.floor(minDim * 0.24))));

    const tryPlace = (idealCenterX, idealCenterY, resourceType, roleKey, meta) => {
        const spec = pickShapeSpec(roleKey, seed, compact);
        const siteW = Math.min(spec.width, Math.max(MIN_STRIP_MINE_SIZE, width - margin * 2));
        const siteH = Math.min(spec.height, Math.max(MIN_STRIP_MINE_SIZE, height - margin * 2));
        const maxX = Math.max(margin, width - siteW - margin);
        const maxY = Math.max(margin, height - siteH - margin);
        const baseX = symBoxStart(idealCenterX, siteW, centerX);
        const baseY = symBoxStart(idealCenterY, siteH, centerY);
        let bestX = clampInt(baseX, margin, maxX);
        let bestY = clampInt(baseY, margin, maxY);
        let found = false;

        for (let r = 0; r <= 24 && !found; r++) {
            for (let oy = -r; oy <= r && !found; oy++) {
                for (let ox = -r; ox <= r && !found; ox++) {
                    if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
                    const cx = clampInt(baseX + ox, margin, maxX);
                    const cy = clampInt(baseY + oy, margin, maxY);
                    const cand = { x: cx, y: cy, width: siteW, height: siteH };
                    if (sites.some((s) => rectsOverlap(s, cand, compact ? 0 : 1))) continue;
                    if (overlapsResource(cand)) continue;
                    if (overlapsStart(cand)) continue;
                    bestX = cx;
                    bestY = cy;
                    found = true;
                }
            }
        }

        if (!found && overlapsStart({ x: bestX, y: bestY, width: siteW, height: siteH })) {
            return null;
        }

        const dir = pickRampDirection(
            bestX + (siteW - 1) / 2,
            bestY + (siteH - 1) / 2,
            meta.rampTargetX ?? centerX,
            meta.rampTargetY ?? centerY
        );
        const site = createStripMineSite({
            id: meta.id,
            x: bestX,
            y: bestY,
            resourceType,
            rich: meta.rich,
            rampDirection: dir,
            ownerPlayerId: meta.ownerPlayerId ?? null,
            expansion: meta.expansion ?? false,
            width: siteW,
            height: siteH,
            shapeId: spec.shapeId,
            lobeMode: spec.lobeMode,
            rampCount: spec.rampCount,
            pocketCount: spec.pocketCount,
            mirrorSecondary: (dir === "east" || dir === "west") && (bestY + (siteH - 1) / 2 > centerY)
        });
        sites.push(site);
        if (terrain && terrain.length > 0) {
            applyStripMineToTerrain(terrain, site);
        }
        return site;
    };

    // 1. Per-player steel strip mine & concrete quarry placed symmetrically
    for (const pos of startingPositions) {
        const playerId = pos.playerId ?? pos.id ?? 0;
        const baseAngle = Math.atan2(pos.y - centerY, pos.x - centerX);
        const perpAngleA = baseAngle + Math.PI / 2;
        const perpAngleB = baseAngle - Math.PI / 2;

        const steelCx = pos.x + symRound(Math.cos(perpAngleA) * distFromStart);
        const steelCy = pos.y + symRound(Math.sin(perpAngleA) * distFromStart);
        tryPlace(steelCx, steelCy, "steel", "steel", {
            id: `steel-p${playerId}`,
            ownerPlayerId: playerId,
            rampTargetX: pos.x,
            rampTargetY: pos.y
        });

        const concreteCx = pos.x + symRound(Math.cos(perpAngleB) * distFromStart);
        const concreteCy = pos.y + symRound(Math.sin(perpAngleB) * distFromStart);
        tryPlace(concreteCx, concreteCy, "concrete", "concrete", {
            id: `concrete-p${playerId}`,
            ownerPlayerId: playerId,
            rampTargetX: pos.x,
            rampTargetY: pos.y
        });
    }

    // 2. Further-out copper expansion basins equidistant around center
    if (startingPositions.length >= 2) {
        const expCount = startingPositions.length === 8 ? 4 : startingPositions.length;
        const expRadius = Math.floor(minDim * (minDim < 192 ? 0.21 : 0.28));
        const phaseOffset = Math.PI / startingPositions.length;
        for (let i = 0; i < expCount; i++) {
            const angle = (i * 2 * Math.PI) / expCount + phaseOffset;
            const ex = centerX + symRound(Math.cos(angle) * expRadius);
            const ey = centerY + symRound(Math.sin(angle) * expRadius);
            tryPlace(ex, ey, "copper", "copper-exp", {
                id: `copper-exp-${i}`,
                expansion: true,
                rampTargetX: centerX,
                rampTargetY: centerY
            });
        }

        // One copper pit near every start where the ring above is a long way off: past the steel, towards the centre
        if (minDim >= 192) {
            const nearCopperDist = Number.isFinite(options.nearCopperTiles) && options.nearCopperTiles > 0
                ? options.nearCopperTiles
                : NEAR_COPPER_TILES;
            startingPositions.forEach((pos, i) => {
                const away = (site) => Math.hypot(site.centerX - pos.x, site.centerY - pos.y);
                if (sites.some((site) => site.resourceType === "copper" && away(site) <= nearCopperDist * 1.25)) return;
                const outwards = Math.atan2(pos.y - centerY, pos.x - centerX);
                const angle = outwards + NEAR_COPPER_TURN;
                tryPlace(
                    pos.x + symRound(Math.cos(angle) * nearCopperDist),
                    pos.y + symRound(Math.sin(angle) * nearCopperDist),
                    "copper",
                    "copper-near",
                    { id: `copper-near-${i}`, expansion: true, rampTargetX: pos.x, rampTargetY: pos.y }
                );
            });
        }

        // Extra symmetric outer copper canyon quarries on maps larger than 256x256
        if (minDim > 256) {
            const outerCount = 4;
            const outerRadius = Math.floor(minDim * 0.36);
            const outerAngleOffset = startingPositions.length === 8 ? Math.PI / 8 : Math.PI / 4;
            for (let i = 0; i < outerCount; i++) {
                const angle = (i * 2 * Math.PI) / outerCount + outerAngleOffset;
                const ex = centerX + symRound(Math.cos(angle) * outerRadius);
                const ey = centerY + symRound(Math.sin(angle) * outerRadius);
                tryPlace(ex, ey, "copper", "copper-outer", {
                    id: `copper-outer-${i}`,
                    expansion: true,
                    rampTargetX: centerX,
                    rampTargetY: centerY
                });
            }
        }
    }

    return sites;
}

/**
 * Find the closest valid `navWidth x navWidth` top-left anchor covering seam
 * tile `(tx, ty)` on the exact same elevation level with no ramps, buildings,
 * impassable tiles, or internal cliff edges inside the footprint.
 *
 * Returns `{ ax, ay, x, y }` (anchor tile + world-pixel center), or `null`.
 */
export function findSeamUnpackAnchor(
    tileMap,
    tx,
    ty,
    navWidth = MOBILE_MINE_WIDTH,
    { nav = null, movementClass = "tracked", fromComponent = -1, ignoreOccupancy = false } = {}
) {
    if (!tileMap || !tileMap.inBounds(tx, ty)) return null;
    if (!(movementClass in TERRAIN_COST)) return null;
    const width = Math.max(1, Math.trunc(navWidth || 1));
    const seamElev = tileMap.getElevation(tx, ty);
    if (tileMap.hasFlag(tx, ty, TILE_FLAGS.RAMP)) return null;
    if (!tileMap.isPassable(tx, ty, movementClass, { ignoreOccupancy })) return null;

    const layer = nav ? nav.layer(movementClass, width) : null;
    const tileSize = tileMap.tileSize || 48;
    const candidates = [];

    for (let ay = ty - width + 1; ay <= ty; ay++) {
        for (let ax = tx - width + 1; ax <= tx; ax++) {
            let valid = true;
            for (let dy = 0; dy < width && valid; dy++) {
                for (let dx = 0; dx < width && valid; dx++) {
                    const cx = ax + dx;
                    const cy = ay + dy;
                    if (!tileMap.inBounds(cx, cy)) { valid = false; break; }
                    if (tileMap.hasFlag(cx, cy, TILE_FLAGS.RAMP)) { valid = false; break; }
                    if (!tileMap.isPassable(cx, cy, movementClass, { ignoreOccupancy })) { valid = false; break; }
                    if (tileMap.getElevation(cx, cy) !== seamElev) { valid = false; break; }
                    if (dx + 1 < width && tileMap.isCliffEdge(cx, cy, cx + 1, cy)) { valid = false; break; }
                    if (dy + 1 < width && tileMap.isCliffEdge(cx, cy, cx, cy + 1)) { valid = false; break; }
                }
            }
            if (!valid) continue;
            if (layer) {
                if (!layer.fits(ax, ay)) continue;
                if (fromComponent >= 0 && layer.componentOf(ay * layer.mapWidth + ax) !== fromComponent) continue;
            }
            const centerTx = ax + width / 2;
            const centerTy = ay + width / 2;
            const distSq = (centerTx - (tx + 0.5)) ** 2 + (centerTy - (ty + 0.5)) ** 2;
            candidates.push({
                ax,
                ay,
                x: centerTx * tileSize,
                y: centerTy * tileSize,
                distSq
            });
        }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.distSq - b.distSq || a.ay - b.ay || a.ax - b.ax);
    const { ax, ay, x, y } = candidates[0];
    return { ax, ay, x, y };
}

/**
 * BFS reachability check from a player start tile to a site's ramp and seam tiles.
 * When `options.nav` or `options.tileMap` is provided, checks actual `navWidth`
 * (default 2) `NavMap` reachability onto same-level seam anchors.
 */
export function isStripMineReachable(terrain, startPos, site, options = {}) {
    if (!site) return false;
    const tileMap = options.tileMap || options.nav?.map || null;
    if (tileMap) {
        const nav = options.nav || new NavMap(tileMap);
        const navWidth = options.navWidth ?? MOBILE_MINE_WIDTH;
        const movementClass = options.movementClass ?? "tracked";
        const allPockets = Boolean(options.allPockets);
        const layer = nav.layer(movementClass, navWidth);
        const half = Math.floor(navWidth / 2);
        const startFit = layer.nearestFit(
            clampInt(Math.round((startPos.x ?? 0) - half), 0, tileMap.width - 1),
            clampInt(Math.round((startPos.y ?? 0) - half), 0, tileMap.height - 1)
        );
        if (startFit < 0) return false;
        const fromComponent = layer.componentOf(startFit);
        if (fromComponent < 0) return false;

        const pockets = Array.isArray(site.seamPockets) && site.seamPockets.length > 0
            ? site.seamPockets
            : [{ id: `${site.id}-default`, tiles: site.seamTiles || [] }];
        const pocketReachable = (pocket) => {
            const tiles = Array.isArray(pocket?.tiles) ? pocket.tiles : [];
            return tiles.some((seam) => Boolean(
                seam && findSeamUnpackAnchor(tileMap, seam.x, seam.y, navWidth, { nav, movementClass, fromComponent })
            ));
        };
        return allPockets ? pockets.every(pocketReachable) : pockets.some(pocketReachable);
    }

    if (!terrain || terrain.length === 0 || !site.rampTiles.length) return false;
    const height = terrain.length;
    const width = terrain[0].length;
    const walkable = (x, y) => {
        if (x < 0 || x >= width || y < 0 || y >= height) return false;
        const tile = terrain[y][x];
        if (!tile) return false;
        return !tile.startsWith("water-") && !tile.startsWith("rock-") && !tile.startsWith("tree-");
    };

    const target = site.rampTiles[site.rampTiles.length - 1];
    const sx = clampInt(startPos.x, 0, width - 1);
    const sy = clampInt(startPos.y, 0, height - 1);
    if (!walkable(sx, sy) && !walkable(target.x, target.y)) return false;

    const visited = new Uint8Array(width * height);
    const queue = [[sx, sy]];
    visited[sy * width + sx] = 1;
    let head = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    while (head < queue.length) {
        const [cx, cy] = queue[head++];
        if (cx === target.x && cy === target.y) return true;
        if (site.rampTiles.some((rt) => rt.x === cx && rt.y === cy)) return true;
        for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            const idx = ny * width + nx;
            if (visited[idx]) continue;
            if (!walkable(nx, ny)) continue;
            visited[idx] = 1;
            queue.push([nx, ny]);
        }
    }
    return false;
}

/**
 * Verify that every seam pocket of `site` can be reached from `startPos` by a
 * tracked vehicle of width `vehicleWidth` (default `3`, widest vehicle) across
 * `>= 4`-tile-wide aligned ramps without crossing cliff walls or overhanging
 * pit edges (M51).
 */
export function areStripMinePatchesReachable(tileMap, nav, startPos, site, vehicleWidth = 3) {
    if (!tileMap || !nav || !startPos || !site) {
        return { ok: false, unreachablePockets: ["invalid-args"] };
    }
    if ((site.rampWidth || 0) < RAMP_WIDTH_TILES) {
        return { ok: false, unreachablePockets: (site.seamPockets || []).map((p) => p.id) };
    }
    const w = Math.max(1, Math.trunc(vehicleWidth));
    const layer = nav.layer("tracked", w);
    const sx = clampInt(Math.round(startPos.x), 0, tileMap.width - 1);
    const sy = clampInt(Math.round(startPos.y), 0, tileMap.height - 1);
    const startH = typeof tileMap.getHeight === "function" ? tileMap.getHeight(sx, sy) : 0;

    let startAnchor = -1;
    let bestDist = Infinity;
    for (let dy = -6; dy <= 6; dy++) {
        for (let dx = -6; dx <= 6; dx++) {
            const ax = sx + dx;
            const ay = sy + dy;
            if (!layer.fits(ax, ay)) continue;
            if (typeof tileMap.getHeight === "function" && tileMap.getHeight(ax, ay) !== startH) continue;
            const d = dx * dx + dy * dy;
            if (d < bestDist) {
                bestDist = d;
                startAnchor = tileMap.index(ax, ay);
            }
        }
    }
    if (startAnchor < 0) {
        startAnchor = layer.nearestFit(sx, sy, -1, 8);
    }
    if (startAnchor < 0) {
        return { ok: false, unreachablePockets: (site.seamPockets || []).map((p) => p.id) };
    }
    const startComp = layer.componentOf(startAnchor);
    if (startComp < 0) {
        return { ok: false, unreachablePockets: (site.seamPockets || []).map((p) => p.id) };
    }

    const pockets = Array.isArray(site.seamPockets) && site.seamPockets.length > 0
        ? site.seamPockets
        : (Array.isArray(site.seamTiles) && site.seamTiles.length > 0
            ? [{ id: `${site.id || "site"}-seams`, tiles: site.seamTiles }]
            : []);
    if (pockets.length === 0) {
        return { ok: false, unreachablePockets: [`${site.id || "site"}-empty`] };
    }

    const unreachablePockets = [];
    for (const pocket of pockets) {
        const tiles = Array.isArray(pocket?.tiles) ? pocket.tiles : [];
        let reached = false;
        for (const t of tiles) {
            if (!t || !tileMap.inBounds(t.x, t.y)) continue;
            const targetH = typeof tileMap.getHeight === "function" ? tileMap.getHeight(t.x, t.y) : 0;
            for (let ay = t.y - w + 1; ay <= t.y && !reached; ay++) {
                for (let ax = t.x - w + 1; ax <= t.x; ax++) {
                    if (ax < 0 || ay < 0 || ax >= tileMap.width || ay >= tileMap.height) continue;
                    if (!layer.fits(ax, ay)) continue;
                    if (layer.componentOf(tileMap.index(ax, ay)) !== startComp) continue;
                    let flat = true;
                    for (let oy = 0; oy < w && flat; oy++) {
                        for (let ox = 0; ox < w; ox++) {
                            if (typeof tileMap.getHeight === "function" && tileMap.getHeight(ax + ox, ay + oy) !== targetH) {
                                flat = false;
                                break;
                            }
                        }
                    }
                    if (flat) {
                        reached = true;
                        break;
                    }
                }
            }
            if (reached) break;
        }
        if (!reached) unreachablePockets.push(pocket?.id || "unknown-pocket");
    }

    return { ok: unreachablePockets.length === 0, unreachablePockets };
}

/**
 * Evaluate strip mine fairness across all player starting positions by reachable
 * yield per minute (EC23 / HM06, <= tolerancePct).
 */
export function computeStripMineFairness(sites = [], startingPositions = [], tolerancePct = 5, options = {}) {
    const terrain = options?.terrain ?? null;
    const miningRules = options?.miningRules ?? DEFAULT_MINING_RULES;
    const perPlayer = startingPositions.map((pos) => {
        const pid = pos.playerId ?? pos.id ?? 0;
        const owned = sites.filter((s) => (
            s.ownerPlayerId === pid && (!terrain || isStripMineReachable(terrain, pos, s))
        ));
        const steel = owned.filter((s) => s.resourceType === "steel");
        const concrete = owned.filter((s) => s.resourceType === "concrete");
        const steelYieldPerMinute = steel.reduce((sum, s) => sum + getSiteYieldPerMinute(s, miningRules), 0);
        const concreteYieldPerMinute = concrete.reduce((sum, s) => sum + getSiteYieldPerMinute(s, miningRules), 0);
        const totalYieldPerMinute = owned.reduce((sum, s) => sum + getSiteYieldPerMinute(s, miningRules), 0);
        return {
            playerId: pid,
            steelCount: steel.length,
            concreteCount: concrete.length,
            steelYieldPerMinute,
            concreteYieldPerMinute,
            totalYieldPerMinute,
            totalValue: totalYieldPerMinute
        };
    });

    const values = perPlayer.map((p) => p.totalYieldPerMinute);
    const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const minValue = values.length > 0 ? Math.min(...values) : 0;
    const maxValue = values.length > 0 ? Math.max(...values) : 0;
    const maxDiffPct = avg > 0 ? ((maxValue - minValue) / avg) * 100 : 0;
    const allHaveStarterPair = perPlayer.every((p) => p.steelCount >= 1 && p.concreteCount >= 1);

    return {
        perPlayer,
        minValue,
        maxValue,
        average: avg,
        maxDiffPct,
        allHaveStarterPair,
        fair: allHaveStarterPair && maxDiffPct <= tolerancePct
    };
}

/**
 * Filter strip mine sites to those whose footprint overlaps at least one
 * explored tile (`exploredMask[y * mapWidth + x] > 0`).
 */
export function getVisibleStripMineSites(sites = [], exploredMask, mapWidth) {
    if (!exploredMask || !mapWidth) return [];
    const out = [];
    for (const site of sites) {
        let seen = false;
        for (let ty = site.y; ty < site.y + site.height && !seen; ty++) {
            const base = ty * mapWidth;
            for (let tx = site.x; tx < site.x + site.width; tx++) {
                if (exploredMask[base + tx] > 0) {
                    seen = true;
                    break;
                }
            }
        }
        if (seen) out.push(site);
    }
    return out;
}

/**
 * Classify every tile of a site's haul ramps into deterministic step stages
 * (`0 = mouth` strictly on the outermost step `stepIdx === 0`, `1 = grade` on
 * every intermediate step, `2 = toe` on the innermost step when `stepCount >= 2`)
 * plus structured ramp geometry for procedural surface rendering (M59).
 */
export function planStripMineRampSteps(site) {
    const rampByKey = new Map();
    const haulQueue = new Map();
    const rampGeom = [];
    const ramps = Array.isArray(site?.ramps) && site.ramps.length > 0
        ? site.ramps
        : [{ direction: site?.rampDirection || "south", tiles: site?.rampTiles || [] }];

    for (const ramp of ramps) {
        const tiles = Array.isArray(ramp?.tiles) ? ramp.tiles : [];
        if (tiles.length === 0) continue;
        const dir = CARDINAL_DIRS.includes(ramp.direction) ? ramp.direction : "south";
        const horiz = dir === "east" || dir === "west";
        const stepAsc = dir === "north" || dir === "west";
        const inX = dir === "west" ? 1 : dir === "east" ? -1 : 0;
        const inY = dir === "north" ? 1 : dir === "south" ? -1 : 0;
        const laneCoords = [...new Set(tiles.map((t) => (horiz ? t.y : t.x)))].sort((a, b) => a - b);
        const stepCoords = [...new Set(tiles.map((t) => (horiz ? t.x : t.y)))].sort((a, b) => (stepAsc ? a - b : b - a));
        const stepCount = stepCoords.length;
        if (stepCount > 0 && laneCoords.length > 0) {
            rampGeom.push({ direction: dir, inX, inY, laneCoords, stepCoords, stepCount });
        }
        for (const t of tiles) {
            const lane = Math.max(0, Math.min(3, laneCoords.indexOf(horiz ? t.y : t.x)));
            const stepIdx = Math.max(0, stepCoords.indexOf(horiz ? t.x : t.y));
            const stage = stepIdx === 0
                ? 0
                : (stepCount >= 2 && stepIdx === stepCount - 1 ? 2 : 1);
            const depthT = stepCount > 1 ? stepIdx / (stepCount - 1) : 0;
            const k = keyOf(t.x, t.y);
            const prev = rampByKey.get(k);
            if (!prev || stepIdx >= prev.stepIdx) {
                rampByKey.set(k, {
                    tx: t.x,
                    ty: t.y,
                    direction: dir,
                    lane,
                    laneCount: laneCoords.length,
                    stepIdx,
                    stepCount,
                    stage,
                    depthT,
                    inX,
                    inY
                });
            }
            if (stepIdx === stepCount - 1 && (lane === 1 || lane === 2)) {
                const hx = t.x + inX;
                const hy = t.y + inY;
                const haulFrame = dir === "north" ? 0 : dir === "south" ? 1 : dir === "west" ? 2 : 3;
                haulQueue.set(keyOf(hx, hy), { tx: hx, ty: hy, frame: haulFrame });
            }
        }
    }

    return { rampByKey, haulQueue, rampGeom };
}

