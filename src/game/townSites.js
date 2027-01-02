/**
 * Where neutral towns stand on a finished map (TW50).
 *
 * Weighs every place on the map: level, dry and open enough for a town,
 * clear of crystal, pits, craters and water (a coast town may have the sea on
 * its harbour side only), near a road, river or coast, away from the player
 * starts, and on land a vehicle can reach from a start, or on an island large
 * enough to hold a town. Towns then go either at about equal distance from all
 * players or in equal groups, one per player. If no good place is left there
 * is one town less, never one in the water.
 *
 * Pure deterministic ESM: no PIXI, DOM or Math.random.
 */

import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";
import { getWinTargetsForMatch } from "./winScaling.js";

export const TOWN_SITE_RULES = Object.freeze({
    /** Town centre must be further than this from crystal, pits and craters (tiles, Chebyshev). */
    hazardClearTiles: 6,
    /** Town centre must be further than this from water, except on its harbour side. */
    waterClearTiles: 6,
    /** A harbour town keeps at least this many tiles of dry land between its centre and the water. */
    harbourMinTiles: 4,
    /** Radius of the ground a town needs (its streets reach about 12 tiles out). */
    levelRadius: 8,
    /** Share of that disc that must be open, dry and at the centre's height. */
    minLevelShare: 0.45,
    /** Minimum spacing between town centres: two towns' streets (12 tiles each way) never meet. */
    minTownSpacing: 28,
    /** Dry land (vehicle-reachable tiles) needed per town. */
    landTilesPerTown: 800,
    /** An island without a player start needs at least this many tiles to get a town. */
    minIslandTiles: 500,
    /** Relative tolerance when comparing town distances to the starts. */
    fairTolerance: 0.1,
    /** Absolute tolerance floor in tiles for the same comparison. */
    fairToleranceTiles: 3,
    edgeMargin: 10
});

const OPEN_TERRAINS = new Set([TERRAIN.GROUND, TERRAIN.EARTH]);
const DRY_TERRAINS = new Set([TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.TREES]);
const RAMP_FLAGS = TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW;

function makeRng(seed) {
    let s = (Math.trunc(Number(seed)) >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

/** Multi-source 8-connected BFS: Chebyshev tile distance to the nearest marked tile (capped). */
function chebyshevDistance(width, height, marked, cap = 64) {
    const size = width * height;
    const dist = new Uint8Array(size).fill(Math.min(255, cap));
    const queue = new Int32Array(size);
    let head = 0;
    let tail = 0;
    for (let i = 0; i < size; i++) {
        if (marked[i]) {
            dist[i] = 0;
            queue[tail++] = i;
        }
    }
    while (head < tail) {
        const i = queue[head++];
        const d = dist[i];
        if (d + 1 >= cap) continue;
        const x = i % width;
        const y = (i - x) / width;
        for (let dy = -1; dy <= 1; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= height) continue;
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                const nx = x + dx;
                if (nx < 0 || nx >= width) continue;
                const j = ny * width + nx;
                if (dist[j] > d + 1) {
                    dist[j] = d + 1;
                    queue[tail++] = j;
                }
            }
        }
    }
    return dist;
}

function markFeatureTiles(tileMap, mark, list, tileKeys) {
    if (!Array.isArray(list)) return;
    for (const item of list) {
        if (!item) continue;
        let stamped = false;
        for (const key of tileKeys) {
            if (!Array.isArray(item[key])) continue;
            for (const t of item[key]) {
                if (t && tileMap.inBounds(t.x, t.y)) {
                    mark[tileMap.index(t.x, t.y)] = 1;
                    stamped = true;
                }
            }
        }
        if (stamped) continue;
        const b = item.pitBounds || item.bounds || null;
        if (b && Number.isFinite(b.x) && Number.isFinite(b.y)) {
            const bw = Math.max(1, Number(b.w ?? b.width ?? 1));
            const bh = Math.max(1, Number(b.h ?? b.height ?? 1));
            for (let y = b.y; y < b.y + bh; y++) {
                for (let x = b.x; x < b.x + bw; x++) {
                    if (tileMap.inBounds(x, y)) mark[tileMap.index(x, y)] = 1;
                }
            }
        } else if (Number.isFinite(item.x) && Number.isFinite(item.y)) {
            const r = Math.max(0, Math.round(Number(item.radius ?? item.radiusTiles ?? 0)));
            for (let y = item.y - r; y <= item.y + r; y++) {
                for (let x = item.x - r; x <= item.x + r; x++) {
                    if (tileMap.inBounds(x, y)) mark[tileMap.index(x, y)] = 1;
                }
            }
        }
    }
}

/**
 * Per-tile fields the site scorer reads: hazard distance (crystal, pits,
 * craters), water distance, road distance and vehicle land components.
 */
export function buildTownSiteFields(tileMap) {
    const { width, height } = tileMap;
    const size = width * height;
    const hazard = new Uint8Array(size);
    const water = new Uint8Array(size);
    const road = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
        const t = tileMap.terrain[i];
        if (t === TERRAIN.CRYSTAL || (tileMap.flags[i] & TILE_FLAGS.RESOURCE_RICH) !== 0) hazard[i] = 1;
        if (t === TERRAIN.WATER) water[i] = 1;
        if (t === TERRAIN.ROAD || t === TERRAIN.BRIDGE) road[i] = 1;
    }
    markFeatureTiles(tileMap, hazard, tileMap.stripMines, ["pitTiles"]);
    markFeatureTiles(tileMap, hazard, tileMap.bolideCraters, ["floorTiles", "rimTiles"]);

    // Vehicle land components (tracked movement, 4-connected, cliffs block)
    const comp = new Int32Array(size).fill(-1);
    const compSize = [];
    const queue = new Int32Array(size);
    for (let start = 0; start < size; start++) {
        if (comp[start] !== -1) continue;
        const sx = start % width;
        const sy = (start - sx) / width;
        if (!tileMap.isPassable(sx, sy, "tracked", { ignoreOccupancy: true })) continue;
        const id = compSize.length;
        let head = 0;
        let tail = 0;
        comp[start] = id;
        queue[tail++] = start;
        while (head < tail) {
            const i = queue[head++];
            const x = i % width;
            const y = (i - x) / width;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                const j = ny * width + nx;
                if (comp[j] !== -1) continue;
                if (!tileMap.canMoveBetween(x, y, nx, ny, "tracked", { ignoreOccupancy: true })) continue;
                comp[j] = id;
                queue[tail++] = j;
            }
        }
        compSize.push(tail);
    }

    return {
        width,
        height,
        hazardDist: chebyshevDistance(width, height, hazard, 32),
        waterDist: chebyshevDistance(width, height, water, 32),
        roadDist: chebyshevDistance(width, height, road, 32),
        comp,
        compSize
    };
}

/** True when every water tile within `radius` of (cx, cy) lies on one side of the centre (a harbour side). */
function waterOnOneSide(tileMap, cx, cy, radius) {
    let sx = 0;
    let sy = 0;
    const tiles = [];
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const x = cx + dx;
            const y = cy + dy;
            if (!tileMap.inBounds(x, y)) continue;
            if (tileMap.getTerrain(x, y) !== TERRAIN.WATER) continue;
            tiles.push(dx, dy);
            sx += dx;
            sy += dy;
        }
    }
    if (tiles.length === 0) return true;
    const len = Math.hypot(sx, sy);
    if (len === 0) return false;
    const ux = sx / len;
    const uy = sy / len;
    // Every water tile must lie in the half-plane facing the harbour, with a small margin
    for (let k = 0; k < tiles.length; k += 2) {
        if (tiles[k] * ux + tiles[k + 1] * uy < 1) return false;
    }
    return true;
}

/**
 * Measure one place as a town site. `ok` says whether it passes every hard
 * rule; `reasons` lists the rules it fails; `score` ranks the good ones.
 */
export function evaluateTownSite(tileMap, fields, x, y, { starts = [], minStartClear = 12, eligibleComps = null } = {}) {
    const R = TOWN_SITE_RULES;
    const reasons = [];
    const { width, height } = fields;
    if (x < R.edgeMargin || y < R.edgeMargin || x > width - 1 - R.edgeMargin || y > height - 1 - R.edgeMargin) {
        return { ok: false, reasons: ["edge"], score: 0 };
    }
    const idx = y * width + x;

    // Centre 3x3 dry, level and not a ramp
    const h0 = tileMap.getHeight(x, y);
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const j = (y + dy) * width + (x + dx);
            if (!DRY_TERRAINS.has(tileMap.terrain[j]) || tileMap.terrainHeight[j] !== h0 || (tileMap.flags[j] & RAMP_FLAGS) !== 0) {
                if (!reasons.includes("centre")) reasons.push("centre");
            }
        }
    }

    const hazardDist = fields.hazardDist[idx];
    if (hazardDist <= R.hazardClearTiles) reasons.push("hazard");

    const waterDist = fields.waterDist[idx];
    let harbour = false;
    if (waterDist <= R.waterClearTiles) {
        if (waterDist >= R.harbourMinTiles && waterOnOneSide(tileMap, x, y, R.waterClearTiles)) harbour = true;
        else reasons.push("water");
    }

    for (const s of starts) {
        if (Math.hypot(x - s.x, y - s.y) < minStartClear) {
            reasons.push("start");
            break;
        }
    }

    const comp = fields.comp[idx];
    if (comp < 0 || (eligibleComps && !eligibleComps.has(comp))) reasons.push("unreachable");

    // Level open ground around the centre
    const r = R.levelRadius;
    let disc = 0;
    let level = 0;
    let trees = 0;
    for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy > r * r) continue;
            const tx = x + dx;
            const ty = y + dy;
            disc++;
            if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
            const j = ty * width + tx;
            const t = tileMap.terrain[j];
            if (t === TERRAIN.TREES) trees++;
            if (OPEN_TERRAINS.has(t) && tileMap.terrainHeight[j] === h0 && (tileMap.flags[j] & (RAMP_FLAGS | TILE_FLAGS.IMPASSABLE)) === 0) {
                level++;
            }
        }
    }
    // Water on a harbour side does not count against the town's ground
    const levelShare = level / disc;
    const needShare = harbour ? R.minLevelShare * 0.75 : R.minLevelShare;
    if (levelShare < needShare) reasons.push("level");

    const roadDist = fields.roadDist[idx];
    let score = levelShare * 3
        + Math.min(hazardDist, 16) / 16
        - (trees / disc) * 1.5;
    if (roadDist <= 10) score += 0.6 - roadDist * 0.03;
    if (harbour) score += 0.6;
    else if (waterDist <= 14) score += 0.4; // river or lake shore within reach
    return { ok: reasons.length === 0, reasons, score, harbour, hazardDist, waterDist, levelShare };
}

function startOrder(x, y, starts) {
    const d = starts.map((s, i) => ({ i, d: Math.hypot(x - s.x, y - s.y) }));
    d.sort((a, b) => a.d - b.d || a.i - b.i);
    return { dists: d.map((e) => e.d), order: d.map((e) => e.i) };
}

function nearestStartIndex(x, y, starts) {
    let best = 0;
    let bestD = Infinity;
    starts.forEach((s, i) => {
        const d = Math.hypot(x - s.x, y - s.y);
        if (d < bestD) {
            bestD = d;
            best = i;
        }
    });
    return best;
}

function closeEnough(a, b) {
    const R = TOWN_SITE_RULES;
    return Math.abs(a - b) <= Math.max(R.fairToleranceTiles, R.fairTolerance * Math.max(a, b));
}

function isEquidistant(c) {
    const d = c.dists;
    return closeEnough(d[0], d[d.length - 1]);
}

function sameDistances(a, b) {
    for (let i = 0; i < a.length; i++) {
        if (!closeEnough(a[i], b[i])) return false;
    }
    return true;
}

function clearOfTowns(c, placed) {
    const min = TOWN_SITE_RULES.minTownSpacing;
    for (const p of placed) {
        if (Math.hypot(c.x - p.x, c.y - p.y) < min) return false;
    }
    return true;
}

/**
 * Pick town sites on a finished map. Returns `[{ x, y, harbour, score }]`,
 * at most `maxCount`, possibly fewer when the land is small or poor.
 * `carries(x, y, lesser)` is asked last, about places about to be taken: can a
 * whole town stand there (TW51)? Where it says no the next best place is looked
 * at. Only when no place is left is it asked again, with `lesser`, for a smaller one.
 */
export function findTownSites({ tileMap, starts = [], maxCount = 5, seed = 1, minStartClear = 12, carries = null } = {}) {
    if (!tileMap) return [];
    const R = TOWN_SITE_RULES;
    const fields = buildTownSiteFields(tileMap);
    const { width, height } = fields;

    // Land that may hold towns: components with a start, or islands big enough
    const startComps = new Set();
    for (const s of starts) {
        const sx = Math.round(s.x);
        const sy = Math.round(s.y);
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        let c = fields.comp[sy * width + sx];
        if (c < 0) {
            // Start tile under a building pad or cliff: take the nearest land
            for (let r = 1; r <= 4 && c < 0; r++) {
                for (let dy = -r; dy <= r && c < 0; dy++) {
                    for (let dx = -r; dx <= r && c < 0; dx++) {
                        const tx = sx + dx;
                        const ty = sy + dy;
                        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
                        c = fields.comp[ty * width + tx];
                    }
                }
            }
        }
        if (c >= 0) startComps.add(c);
    }
    const eligibleComps = new Set();
    let landTiles = 0;
    fields.compSize.forEach((size, id) => {
        const withStart = startComps.has(id);
        // On a map where every start shares one land, towns stand on that land
        const sharedLand = startComps.size === 1 && starts.length > 1;
        if (withStart || (!sharedLand && size >= R.minIslandTiles)) {
            eligibleComps.add(id);
            landTiles += size;
        }
    });
    if (eligibleComps.size === 0) return [];

    const landCount = Math.floor(landTiles / R.landTilesPerTown);
    const target = Math.max(0, Math.min(maxCount, landCount));
    if (target === 0) return [];

    const rng = makeRng(seed);
    const step = Math.max(1, Math.round(Math.max(width, height) / 128));
    const candidates = [];
    for (let y = R.edgeMargin; y < height - R.edgeMargin; y += step) {
        for (let x = R.edgeMargin; x < width - R.edgeMargin; x += step) {
            const ev = evaluateTownSite(tileMap, fields, x, y, { starts, minStartClear, eligibleComps });
            if (!ev.ok) continue;
            candidates.push({
                x,
                y,
                score: ev.score + rng() * 0.05,
                harbour: ev.harbour,
                ...startOrder(x, y, starts),
                nearest: nearestStartIndex(x, y, starts)
            });
        }
    }
    candidates.sort((a, b) => b.score - a.score);

    let lesser = false;
    const carriesTown = (c) => !carries || carries(c.x, c.y, lesser);
    const placed = [];
    const P = Math.max(1, starts.length);

    const takeEquidistant = () => {
        for (const c of candidates) {
            if (!isEquidistant(c) || !clearOfTowns(c, placed) || !carriesTown(c)) continue;
            placed.push(c);
            return true;
        }
        return false;
    };

    const takeGroup = () => {
        if (P < 2) return false;
        let tries = 0;
        for (const lead of candidates) {
            if (tries++ > 200) break;
            if (isEquidistant(lead) || !clearOfTowns(lead, placed) || !carriesTown(lead)) continue;
            const group = [lead];
            // Each start must get each distance rank once across the group,
            // so every player ends up with the same set of town distances
            const usedAtRank = lead.order.map((i) => new Set([i]));
            for (let j = 0; j < P; j++) {
                if (j === lead.nearest) continue;
                const mate = candidates.find((c) => c.nearest === j
                    && !isEquidistant(c)
                    && sameDistances(c.dists, lead.dists)
                    && c.order.every((i, k) => !usedAtRank[k].has(i))
                    && clearOfTowns(c, placed)
                    && clearOfTowns(c, group)
                    && carriesTown(c));
                if (!mate) break;
                group.push(mate);
                mate.order.forEach((i, k) => usedAtRank[k].add(i));
            }
            if (group.length === P) {
                placed.push(...group);
                return true;
            }
        }
        return false;
    };

    // One town in the middle, then equal groups, then middle towns for what is left
    if (P < 2) {
        while (placed.length < target) {
            const next = candidates.find((c) => clearOfTowns(c, placed) && carriesTown(c));
            if (next) placed.push(next);
            else if (carries && !lesser) lesser = true;
            else break;
        }
    } else {
        if (!takeEquidistant() && carries) {
            lesser = true;
            takeEquidistant();
            lesser = false;
        }
        while (placed.length < target) {
            const remaining = target - placed.length;
            if (remaining >= P && takeGroup()) continue;
            if (takeEquidistant()) continue;
            if (!carries || lesser) break;
            lesser = true;
        }
    }

    return placed.slice(0, Math.max(target, 0)).map((c) => ({ x: c.x, y: c.y, harbour: c.harbour, score: c.score }));
}

/**
 * Determine how many neutral towns belong on a map for `playerCount` players (GM05).
 * Always returns 5..11 inclusive.
 */
export function townCountForPlayers(playerCount = 2) {
    return getWinTargetsForMatch({ sideCount: Math.max(2, Math.trunc(Number(playerCount) || 2)) }).townsOnMap;
}

/** So many tiles from a start does a town keep away. */
export function townClearance(starts, width, height) {
    const avgStartDist = starts.reduce((sum, { x, y }) => sum + Math.hypot(x - width / 2, y - height / 2), 0) / starts.length;
    return Math.max(10, Math.min(18, avgStartDist * 0.35));
}

/** The places of all towns in a match; the small map before it shows the same ones (UI99). `carries` as in `findTownSites`. */
export function findMatchTownSites({ tileMap, starts, seed, width, height, carries = null }) {
    return findTownSites({ tileMap, starts, maxCount: townCountForPlayers(starts.length), seed, minStartClear: townClearance(starts, width, height), carries });
}
