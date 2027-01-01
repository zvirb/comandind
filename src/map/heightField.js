/**
 * Stepped terrain height fields (M70).
 *
 * Generated maps raise plateaus by height level instead of laying 1-tile rock
 * strips, so every cliff is a real step between a higher and a lower side
 * (`Δh !== 0`). This module holds the pure helpers mapgen and `growMap` share:
 *
 * - `quantizeHeight`: a noise sample to a height level, capped by map size.
 * - `openHeightLevels`: remove plateau slivers thinner than 3 tiles.
 * - `ensurePlateauAccess`: carve 4-tile-wide ramps (or flatten) until every
 *   plateau or basin that a height step cuts off can be reached from the
 *   anchors (start positions or the campaign road).
 * - `findFlatCliffStrips`, `findUnreachableHeightPockets`: checks for the
 *   validator and tests.
 *
 * Ramps are kept as axis codes per tile: `RAMP_AXIS_NS` (1) or `RAMP_AXIS_EW`
 * (2), the same meaning as `TILE_FLAGS.RAMP | RAMP_NS / RAMP_EW`.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers or Math.random.
 */

export const RAMP_AXIS_NS = 1;
export const RAMP_AXIS_EW = 2;
/** Corridor width: wide enough for 2-tile trucks and 3-tile builders. */
export const PLATEAU_RAMP_WIDTH = 4;

const PENDING = 3;

/**
 * Height level for a noise sample `p` (about -1..1): `0` below `start`, then
 * one level per `step`, capped at `maxHeight`.
 */
export function quantizeHeight(p, { start = 0.12, step = 0.12, maxHeight = 1 } = {}) {
    if (!(p > start) || maxHeight <= 0) return 0;
    return Math.min(maxHeight, 1 + Math.floor((p - start) / step));
}

/**
 * Chebyshev distance (in tiles, capped at `cap`) from every tile to the
 * nearest tile with `mask[i] !== 0`.
 */
export function chebyshevDistance(mask, width, height, cap = 255) {
    const n = width * height;
    const d = new Uint8Array(n);
    const lim = Math.min(255, cap);
    for (let i = 0; i < n; i++) d[i] = mask[i] ? 0 : lim;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            let v = d[i];
            if (v === 0) continue;
            if (x > 0) v = Math.min(v, d[i - 1] + 1);
            if (y > 0) {
                v = Math.min(v, d[i - width] + 1);
                if (x > 0) v = Math.min(v, d[i - width - 1] + 1);
                if (x < width - 1) v = Math.min(v, d[i - width + 1] + 1);
            }
            d[i] = v;
        }
    }
    for (let y = height - 1; y >= 0; y--) {
        for (let x = width - 1; x >= 0; x--) {
            const i = y * width + x;
            let v = d[i];
            if (v === 0) continue;
            if (x < width - 1) v = Math.min(v, d[i + 1] + 1);
            if (y < height - 1) {
                v = Math.min(v, d[i + width] + 1);
                if (x < width - 1) v = Math.min(v, d[i + width + 1] + 1);
                if (x > 0) v = Math.min(v, d[i + width - 1] + 1);
            }
            d[i] = v;
        }
    }
    return d;
}

/**
 * Morphological opening per level: a tile keeps level `L` only if it lies in a
 * 3x3 block that is entirely `>= L`. Thin ridges drop one level at a time, so
 * no plateau is narrower than 3 tiles. Mirror-symmetric input stays symmetric.
 */
export function openHeightLevels(heights, width, height) {
    let maxLevel = 0;
    for (let i = 0; i < heights.length; i++) if (heights[i] > maxLevel) maxLevel = heights[i];
    const core = new Uint8Array(width * height);
    for (let level = 1; level <= maxLevel; level++) {
        core.fill(0);
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                let ok = 1;
                for (let dy = -1; dy <= 1 && ok; dy++) {
                    const row = (y + dy) * width;
                    for (let dx = -1; dx <= 1; dx++) {
                        if (heights[row + x + dx] < level) { ok = 0; break; }
                    }
                }
                core[y * width + x] = ok;
            }
        }
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * width + x;
                if (heights[i] < level) continue;
                let kept = 0;
                for (let dy = -1; dy <= 1 && !kept; dy++) {
                    const yy = y + dy;
                    if (yy < 0 || yy >= height) continue;
                    for (let dx = -1; dx <= 1; dx++) {
                        const xx = x + dx;
                        if (xx >= 0 && xx < width && core[yy * width + xx]) { kept = 1; break; }
                    }
                }
                if (!kept) heights[i] = level - 1;
            }
        }
    }
    return heights;
}

/**
 * Lower tiles so no tile stands more than one level above any of its 8
 * neighbours: high ground rises in terraces of single steps, each of which a
 * ramp can climb. The result is unique, so symmetric input stays symmetric.
 */
export function limitHeightSteps(heights, width, height) {
    for (let pass = 0; pass < 2; pass++) {
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * width + x;
                let v = heights[i];
                if (x > 0) v = Math.min(v, heights[i - 1] + 1);
                if (y > 0) {
                    v = Math.min(v, heights[i - width] + 1);
                    if (x > 0) v = Math.min(v, heights[i - width - 1] + 1);
                    if (x < width - 1) v = Math.min(v, heights[i - width + 1] + 1);
                }
                heights[i] = v;
            }
        }
        for (let y = height - 1; y >= 0; y--) {
            for (let x = width - 1; x >= 0; x--) {
                const i = y * width + x;
                let v = heights[i];
                if (x < width - 1) v = Math.min(v, heights[i + 1] + 1);
                if (y < height - 1) {
                    v = Math.min(v, heights[i + width] + 1);
                    if (x < width - 1) v = Math.min(v, heights[i + width + 1] + 1);
                    if (x > 0) v = Math.min(v, heights[i + width - 1] + 1);
                }
                heights[i] = v;
            }
        }
    }
    return heights;
}

/**
 * Fill low gaps narrower than 3 tiles between raised ground (a 3x3 closing of
 * the `>= 1` mask), only where `canRaise[i]`: the low ground left between
 * plateaus is then wide enough for the largest vehicle. Symmetric input stays
 * symmetric.
 */
export function closeLowGaps(heights, width, height, canRaise) {
    const n = width * height;
    const grown = new Uint8Array(n);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            let any = 0;
            for (let dy = -1; dy <= 1 && !any; dy++) {
                const yy = y + dy;
                if (yy < 0 || yy >= height) continue;
                for (let dx = -1; dx <= 1; dx++) {
                    const xx = x + dx;
                    if (xx >= 0 && xx < width && heights[yy * width + xx] >= 1) { any = 1; break; }
                }
            }
            grown[y * width + x] = any;
        }
    }
    let filled = 0;
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const i = y * width + x;
            if (heights[i] >= 1 || !canRaise[i]) continue;
            let all = 1;
            for (let dy = -1; dy <= 1 && all; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (!grown[(y + dy) * width + x + dx]) { all = 0; break; }
                }
            }
            if (all) {
                heights[i] = 1;
                filled++;
            }
        }
    }
    return filled;
}

/** Can a ground unit step from tile `a` to 4-neighbour `b` over heights and ramps? */
function crossOk(ctx, a, b) {
    const { heights, ramp, isBridge } = ctx;
    const ha = heights[a];
    const hb = heights[b];
    if (ha === hb) return true;
    if (isBridge && (isBridge(a) || isBridge(b))) return true;
    if (Math.abs(ha - hb) > 1) return false;
    const axis = (a % ctx.width) === (b % ctx.width) ? RAMP_AXIS_NS : RAMP_AXIS_EW;
    const ra = ramp[a];
    const rb = ramp[b];
    if (!ra && !rb) return false;
    if (ra && ra !== axis) return false;
    if (rb && rb !== axis) return false;
    return true;
}

function neighbours4(i, width, height, out) {
    const x = i % width;
    let n = 0;
    if (x > 0) out[n++] = i - 1;
    if (x < width - 1) out[n++] = i + 1;
    if (i >= width) out[n++] = i - width;
    if (i < width * (height - 1)) out[n++] = i + width;
    return n;
}

/** Flood every tile a ground unit reaches from `anchors` (4-connected). */
export function floodReachable(ctx, anchors, reached = null) {
    const { width, height, passable } = ctx;
    const n = width * height;
    const seen = reached ?? new Uint8Array(n);
    seen.fill(0);
    const queue = new Int32Array(n);
    let tail = 0;
    for (const p of anchors || []) {
        if (!p) continue;
        const x = Math.trunc(p.x);
        const y = Math.trunc(p.y);
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const i = y * width + x;
        if (seen[i] || !passable(i)) continue;
        seen[i] = 1;
        queue[tail++] = i;
    }
    const nb = new Int32Array(4);
    for (let head = 0; head < tail; head++) {
        const a = queue[head];
        const k = neighbours4(a, width, height, nb);
        for (let j = 0; j < k; j++) {
            const b = nb[j];
            if (seen[b] || !passable(b) || !crossOk(ctx, a, b)) continue;
            seen[b] = 1;
            queue[tail++] = b;
        }
    }
    return seen;
}

/**
 * Look for a straight `rampWidth` corridor crossing the step between reached
 * tile `b` and unreached tile `a` (heights differ by exactly 1). Returns the
 * `[high..., low...]` tile list, or null.
 */
function rampSiteAt(ctx, a, b, rampWidth) {
    const { width, height, heights, passable, ramp, isBridge } = ctx;
    const ha = heights[a];
    const hb = heights[b];
    const ax = a % width;
    const ay = (a - ax) / width;
    const bx = b % width;
    const by = (b - bx) / width;
    const dx = ax - bx;
    const dy = ay - by;
    const px = dy !== 0 ? 1 : 0;
    const py = dx !== 0 ? 1 : 0;
    const at = (x, y) => (x >= 0 && y >= 0 && x < width && y < height ? y * width + x : -1);
    const good = (i, h) => i >= 0 && passable(i) && heights[i] === h && !ramp[i] && !(isBridge && isBridge(i));
    for (let s = 0; s > -rampWidth; s--) {
        const tiles = [];
        let ok = true;
        for (let k = 0; k < rampWidth && ok; k++) {
            const o = s + k;
            const ai = at(ax + px * o, ay + py * o);
            const bi = at(bx + px * o, by + py * o);
            const aIn = at(ax + px * o + dx, ay + py * o + dy);
            const bOut = at(bx + px * o - dx, by + py * o - dy);
            if (!good(ai, ha) || !good(bi, hb)) ok = false;
            else if (aIn < 0 || !passable(aIn) || heights[aIn] !== ha) ok = false;
            else if (bOut < 0 || !passable(bOut) || heights[bOut] !== hb) ok = false;
            else tiles.push(ai, bi);
        }
        if (ok) return tiles;
    }
    return null;
}

function labelComponents(ctx, reached) {
    const { width, height, passable } = ctx;
    const n = width * height;
    const label = new Int32Array(n).fill(-1);
    const queue = new Int32Array(n);
    const nb = new Int32Array(4);
    let count = 0;
    for (let s = 0; s < n; s++) {
        if (label[s] !== -1 || reached[s] || !passable(s)) continue;
        let tail = 0;
        label[s] = count;
        queue[tail++] = s;
        for (let head = 0; head < tail; head++) {
            const a = queue[head];
            const k = neighbours4(a, width, height, nb);
            for (let j = 0; j < k; j++) {
                const b = nb[j];
                if (label[b] !== -1 || reached[b] || !passable(b) || !crossOk(ctx, a, b)) continue;
                label[b] = count;
                queue[tail++] = b;
            }
        }
        count++;
    }
    return { label, count };
}

/** Resolve pending ramp copies (from symmetry classes) to an axis from their neighbours. */
function resolvePendingAxes(ctx) {
    const { width, height, heights, ramp } = ctx;
    const nb = new Int32Array(4);
    for (let i = 0; i < ramp.length; i++) {
        if (ramp[i] !== PENDING) continue;
        let axis = 0;
        const k = neighbours4(i, width, height, nb);
        for (let j = 0; j < k && !axis; j++) {
            const b = nb[j];
            if (ramp[b] && Math.abs(heights[b] - heights[i]) === 1) {
                axis = (b % width) === (i % width) ? RAMP_AXIS_NS : RAMP_AXIS_EW;
            }
        }
        ramp[i] = axis;
    }
}

/**
 * Make every height-cut pocket reachable from `anchors`: for each unreached
 * region that touches the reached ground across a height step, carve one
 * `rampWidth`-wide straight ramp where the step is exactly 1 level, or flatten
 * the region to its reached neighbour's height when no such site exists.
 * With `classOf` (tile -> symmetry class), each change is copied to every tile
 * of the same class, so a symmetric map stays symmetric.
 *
 * Regions cut off only by water, trees or rock are left alone.
 * Mutates `heights` and `ramp`; returns `{ ramps, flattened, iterations }`.
 */
export function ensurePlateauAccess({
    width,
    height,
    heights,
    ramp,
    passable,
    isBridge = null,
    anchors = [],
    classOf = null,
    rampWidth = PLATEAU_RAMP_WIDTH,
    maxIterations = 64
}) {
    const ctx = { width, height, heights, ramp, passable, isBridge };
    const n = width * height;
    let members = null;
    if (classOf) {
        members = new Map();
        for (let i = 0; i < n; i++) {
            const c = classOf[i];
            let list = members.get(c);
            if (!list) members.set(c, (list = []));
            list.push(i);
        }
    }
    const copies = (i) => (members ? members.get(classOf[i]) : [i]);
    const anchorIdx = (anchors || [])
        .filter(Boolean)
        .map((p) => ({ x: Math.trunc(p.x), y: Math.trunc(p.y) }));
    const distToAnchor = (i) => {
        const x = i % width;
        const y = (i - x) / width;
        let best = Infinity;
        for (const p of anchorIdx) best = Math.min(best, Math.abs(p.x - x) + Math.abs(p.y - y));
        return best;
    };

    let ramps = 0;
    let flattened = 0;
    let iterations = 0;
    const reached = new Uint8Array(n);
    const nb = new Int32Array(4);
    for (; iterations < maxIterations; iterations++) {
        floodReachable(ctx, anchorIdx, reached);
        const { label, count } = labelComponents(ctx, reached);
        if (count === 0) break;
        const bestSite = new Array(count).fill(null);
        const bestScore = new Float64Array(count).fill(Infinity);
        const touches = new Uint8Array(count);
        const flatTo = new Map();
        for (let b = 0; b < n; b++) {
            if (!reached[b]) continue;
            const k = neighbours4(b, width, height, nb);
            for (let j = 0; j < k; j++) {
                const a = nb[j];
                const c = label[a];
                if (c < 0 || heights[a] === heights[b]) continue;
                touches[c] = 1;
                if (!flatTo.has(c)) flatTo.set(c, heights[b]);
                if (Math.abs(heights[a] - heights[b]) !== 1) continue;
                const score = distToAnchor(b);
                if (score >= bestScore[c]) continue;
                const site = rampSiteAt(ctx, a, b, rampWidth);
                if (site) {
                    bestScore[c] = score;
                    bestSite[c] = site;
                }
            }
        }
        let changed = false;
        const claimed = new Uint8Array(count);
        let buckets = null;
        const tilesOf = (c) => {
            if (!buckets) {
                buckets = Array.from({ length: count }, () => []);
                for (let i = 0; i < n; i++) if (label[i] >= 0 && touches[label[i]]) buckets[label[i]].push(i);
            }
            return buckets[c];
        };
        for (let c = 0; c < count; c++) {
            if (!touches[c] || claimed[c]) continue;
            const site = bestSite[c];
            if (site) {
                const axis = (site[0] % width) === (site[1] % width) ? RAMP_AXIS_NS : RAMP_AXIS_EW;
                for (const t of site) {
                    for (const m of copies(t)) {
                        if (m === t) ramp[m] = axis;
                        else if (!ramp[m] && heights[m] === heights[t]) ramp[m] = PENDING;
                        if (label[m] >= 0) claimed[label[m]] = 1;
                    }
                }
                ramps++;
                changed = true;
            } else {
                const target = flatTo.get(c);
                for (const i of tilesOf(c)) {
                    for (const m of copies(i)) {
                        if (!passable(m)) continue;
                        heights[m] = target;
                        ramp[m] = 0;
                        if (label[m] >= 0) claimed[label[m]] = 1;
                    }
                }
                flattened++;
                changed = true;
            }
        }
        resolvePendingAxes(ctx);
        if (!changed) break;
    }
    return { ramps, flattened, iterations };
}

/**
 * Cliff tiles (`isCliff(i)`) forming a 1-tile strip with passable ground of the
 * same height on both opposite sides: the old "rock pipe" look, with no high
 * and low side. Returns `[{ x, y }]`.
 */
export function findFlatCliffStrips({ width, height, heights, isCliff, passable }) {
    const out = [];
    const flatPair = (a, b) => passable(a) && passable(b) && !isCliff(a) && !isCliff(b) && heights[a] === heights[b];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            if (!isCliff(i)) continue;
            const ew = x > 0 && x < width - 1 && flatPair(i - 1, i + 1);
            const ns = y > 0 && y < height - 1 && flatPair(i - width, i + width);
            if (ew || ns) out.push({ x, y });
        }
    }
    return out;
}

/**
 * Passable tiles cut off from `anchors` by a height step alone (they touch
 * reached ground of another height). Returns the count and a few samples.
 */
export function findUnreachableHeightPockets({ width, height, heights, ramp, passable, isBridge = null, anchors = [] }) {
    const ctx = { width, height, heights, ramp, passable, isBridge };
    const reached = floodReachable(ctx, anchors);
    const nb = new Int32Array(4);
    let count = 0;
    const samples = [];
    for (let a = 0; a < width * height; a++) {
        if (reached[a] || !passable(a)) continue;
        const k = neighbours4(a, width, height, nb);
        for (let j = 0; j < k; j++) {
            const b = nb[j];
            if (reached[b] && heights[b] !== heights[a]) {
                count++;
                if (samples.length < 8) samples.push({ x: a % width, y: Math.floor(a / width) });
                break;
            }
        }
    }
    return { count, samples };
}

/**
 * Anchors (top-left tiles) where a `vehicleWidth`-square footprint fits: every
 * tile passable and no cliff edge inside it, as `NavMap` clearance counts.
 */
function wideAnchors(ctx, vehicleWidth) {
    const { width, height, passable } = ctx;
    const n = width * height;
    const clear = new Uint8Array(n);
    const cliff = (a, b) => !crossOk(ctx, a, b);
    for (let y = height - 1; y >= 0; y--) {
        for (let x = width - 1; x >= 0; x--) {
            const i = y * width + x;
            if (!passable(i)) clear[i] = 0;
            else if (x === width - 1 || y === height - 1
                || cliff(i, i + 1) || cliff(i, i + width)
                || cliff(i + 1, i + 1 + width) || cliff(i + width, i + width + 1)) clear[i] = 1;
            else clear[i] = 1 + Math.min(15, clear[i + 1], clear[i + width], clear[i + width + 1]);
        }
    }
    const ok = new Uint8Array(n);
    for (let i = 0; i < n; i++) ok[i] = clear[i] >= vehicleWidth ? 1 : 0;
    return ok;
}

function floodAnchors(ok, width, height, seeds) {
    const n = width * height;
    const seen = new Uint8Array(n);
    const queue = new Int32Array(n);
    let tail = 0;
    const nb = new Int32Array(4);
    for (const i of seeds) {
        if (i < 0 || i >= n || !ok[i] || seen[i]) continue;
        seen[i] = 1;
        queue[tail++] = i;
    }
    for (let head = 0; head < tail; head++) {
        const k = neighbours4(queue[head], width, height, nb);
        for (let j = 0; j < k; j++) {
            const b = nb[j];
            if (ok[b] && !seen[b]) {
                seen[b] = 1;
                queue[tail++] = b;
            }
        }
    }
    return seen;
}

/**
 * Keep all low ground (level `0` and below) that a `vehicleWidth`-wide vehicle
 * reached on the flat map reachable with the height field: where a plateau rim
 * narrows a corridor or closes a basin, lower the raised tiles round it (and
 * their symmetry copies) back to `0`. Plateau tops may keep narrow parts. Returns the number of tiles lowered; call
 * `limitHeightSteps` and `ensurePlateauAccess` again when it is not `0`.
 */
export function keepWideGroundReachable({
    width,
    height,
    heights,
    ramp,
    passable,
    isBridge = null,
    anchors = [],
    classOf = null,
    vehicleWidth = 3,
    margin = vehicleWidth + 2
}) {
    const n = width * height;
    const half = (vehicleWidth - 1) >> 1;
    const seeds = (anchors || []).filter(Boolean).map((p) => {
        const x = Math.max(0, Math.trunc(p.x) - half);
        const y = Math.max(0, Math.trunc(p.y) - half);
        return y * width + x;
    });
    const flat = { width, height, heights: new Int8Array(n), ramp: new Uint8Array(n), passable, isBridge };
    const before = floodAnchors(wideAnchors(flat, vehicleWidth), width, height, seeds);
    const ctx = { width, height, heights, ramp, passable, isBridge };
    const after = floodAnchors(wideAnchors(ctx, vehicleWidth), width, height, seeds);
    // A tile counts as reached when some reachable footprint covers it
    const cover = (anchorsReached) => {
        const out = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
            if (!anchorsReached[i]) continue;
            const x = i % width;
            const y = (i - x) / width;
            for (let yy = y; yy < Math.min(height, y + vehicleWidth); yy++) {
                for (let xx = x; xx < Math.min(width, x + vehicleWidth); xx++) out[yy * width + xx] = 1;
            }
        }
        return out;
    };
    const coveredBefore = cover(before);
    const coveredAfter = cover(after);
    const lower = new Uint8Array(n);
    let lost = 0;
    for (let i = 0; i < n; i++) {
        if (!coveredBefore[i] || coveredAfter[i] || heights[i] > 0) continue;
        lost++;
        const x = i % width;
        const y = (i - x) / width;
        for (let yy = Math.max(0, y - margin); yy <= Math.min(height - 1, y + margin); yy++) {
            for (let xx = Math.max(0, x - margin); xx <= Math.min(width - 1, x + margin); xx++) {
                lower[yy * width + xx] = 1;
            }
        }
    }
    if (lost === 0) return 0;
    let members = null;
    if (classOf) {
        members = new Map();
        for (let i = 0; i < n; i++) {
            if (!lower[i]) continue;
            members.set(classOf[i], true);
        }
    }
    let lowered = 0;
    for (let i = 0; i < n; i++) {
        if (heights[i] <= 0) continue;
        if (lower[i] || (members && members.has(classOf[i]))) {
            heights[i] = 0;
            ramp[i] = 0;
            lowered++;
        }
    }
    return lowered;
}
