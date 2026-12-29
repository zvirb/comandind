/**
 * TW42 — The town builds roads: tracks, gravel and asphalt across the map.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Mirrors `public/assets/data/town-roads.json` (verified equal in Jest).
 */

export const TOWN_ROAD_DATA = {
    grades: {
        "cart-track": {
            id: "cart-track",
            label: "Cart track",
            step: "camp",
            width: 1,
            costPerTile: { stone: 0, fuel: 0, coin: 0 },
            buildSecPerTile: 4,
            arrivalCap: 4,
            speedMult: { cart: 1.25, lorry: 1.15, tank: 1.05 }
        },
        "gravel-road": {
            id: "gravel-road",
            label: "Gravel road",
            step: "village",
            width: 2,
            costPerTile: { stone: 2, fuel: 0, coin: 1 },
            buildSecPerTile: 10,
            arrivalCap: 6,
            speedMult: { cart: 1.5, lorry: 1.5, tank: 1.25 }
        },
        "asphalt-road": {
            id: "asphalt-road",
            label: "Asphalt road",
            step: "small-town",
            width: 3,
            costPerTile: { stone: 3, fuel: 1, coin: 2 },
            buildSecPerTile: 14,
            arrivalCap: 8,
            speedMult: { cart: 1.95, lorry: 2.0, tank: 1.65 }
        }
    },
    baseSpeedTilesPerSec: {
        cart: 1.2,
        lorry: 2.2,
        tank: 1.8
    },
    maxSlopeDelta: 2,
    footTrafficTrackThreshold: 6,
    wearDegradeThreshold: 100
};

export const ROAD_GRADES = Object.freeze(["cart-track", "gravel-road", "asphalt-road"]);

const STEP_RANK = Object.freeze({
    camp: 0,
    village: 1,
    "small-town": 2,
    "big-town": 3,
    city: 4,
    "major-city": 4
});

function tileKey(x, y) {
    return `${x},${y}`;
}

function parseKey(k) {
    const [xs, ys] = k.split(",");
    return { x: Number(xs), y: Number(ys) };
}

function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
}

function hasIn(collection, x, y) {
    if (!collection) return false;
    if (collection instanceof Set) return collection.has(tileKey(x, y));
    if (Array.isArray(collection)) return collection.some((t) => t.x === x && t.y === y);
    return false;
}

function getElevation(map, x, y) {
    if (!map) return 0;
    if (typeof map.getHeight === "function") return Number(map.getHeight(x, y)) || 0;
    if (typeof map.elevationAt === "function") return Number(map.elevationAt(x, y)) || 0;
    if (map.elevations && typeof map.elevations === "object") {
        return Number(map.elevations[tileKey(x, y)]) || 0;
    }
    return 0;
}

function isBlockedForRoad(map, x, y) {
    if (!map) return { blocked: false, reason: null };
    const w = Number.isFinite(map.width) ? map.width : 128;
    const h = Number.isFinite(map.height) ? map.height : 128;
    if (x < 0 || y < 0 || x >= w || y >= h) return { blocked: true, reason: "Out of map bounds" };
    if (hasIn(map.blockedTiles, x, y)) return { blocked: true, reason: "Blocked terrain" };
    if (hasIn(map.crystalTiles, x, y)) return { blocked: true, reason: "Cannot build road over crystal" };
    if (Array.isArray(map.seams)) {
        for (const seam of map.seams) {
            if (dist(x, y, seam.x, seam.y) < 1.5) {
                return { blocked: true, reason: "Cannot build road over resource seam" };
            }
        }
    }
    if (Array.isArray(map.armyBases)) {
        for (const base of map.armyBases) {
            if (dist(x, y, base.x, base.y) < 3) {
                return { blocked: true, reason: "Cannot build road inside army base" };
            }
        }
    }
    return { blocked: false, reason: null };
}

function findSegmentPath(start, end, map) {
    const sx = Math.round(start.x);
    const sy = Math.round(start.y);
    const ex = Math.round(end.x);
    const ey = Math.round(end.y);
    const startCheck = isBlockedForRoad(map, sx, sy);
    if (startCheck.blocked) return { ok: false, reason: startCheck.reason };
    const endCheck = isBlockedForRoad(map, ex, ey);
    if (endCheck.blocked) return { ok: false, reason: endCheck.reason };

    const mw = Number.isFinite(map?.width) ? map.width : 128;
    const mh = Number.isFinite(map?.height) ? map.height : 128;
    const open = new Map();
    const cameFrom = new Map();
    const gScore = new Map();
    const closed = new Set();

    const sKey = tileKey(sx, sy);
    const eKey = tileKey(ex, ey);
    gScore.set(sKey, 0);
    open.set(sKey, { x: sx, y: sy, f: Math.abs(ex - sx) + Math.abs(ey - sy) });

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let iterations = 0;
    const maxIterations = Math.max(4000, mw * mh);

    while (open.size > 0 && iterations < maxIterations) {
        iterations += 1;
        let curKey = null;
        let curNode = null;
        for (const [k, n] of open) {
            if (!curNode || n.f < curNode.f) {
                curNode = n;
                curKey = k;
            }
        }
        if (!curNode) break;
        open.delete(curKey);

        if (curKey === eKey) {
            const path = [];
            let trace = eKey;
            while (trace) {
                path.push(parseKey(trace));
                trace = cameFrom.get(trace);
            }
            path.reverse();
            return { ok: true, path };
        }
        closed.add(curKey);

        const curElev = getElevation(map, curNode.x, curNode.y);
        for (const [dx, dy] of dirs) {
            const nx = curNode.x + dx;
            const ny = curNode.y + dy;
            if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
            const nk = tileKey(nx, ny);
            if (closed.has(nk)) continue;
            if (isBlockedForRoad(map, nx, ny).blocked) continue;

            const elevDiff = Math.abs(getElevation(map, nx, ny) - curElev);
            if (elevDiff > TOWN_ROAD_DATA.maxSlopeDelta) continue;

            // Gentle slope preference + small penalty for bridges/crossings so path stays natural.
            let stepCost = 1 + elevDiff * 2.5;
            if (hasIn(map?.waterTiles, nx, ny)) stepCost += 2.0;
            if (hasIn(map?.railTiles, nx, ny) || hasIn(map?.pipeTiles, nx, ny)) stepCost += 0.5;

            const tentativeG = (gScore.get(curKey) ?? Infinity) + stepCost;
            if (tentativeG < (gScore.get(nk) ?? Infinity)) {
                cameFrom.set(nk, curKey);
                gScore.set(nk, tentativeG);
                open.set(nk, { x: nx, y: ny, f: tentativeG + Math.abs(ex - nx) + Math.abs(ey - ny) });
            }
        }
    }
    return { ok: false, reason: "No gentle passable route found" };
}

export function createTownRoadState({
    townId = "town-1",
    step = "camp",
    origin = { x: 16, y: 16 },
    stock = null,
    hasRoadYard = true
} = {}) {
    return {
        townId,
        step,
        origin: { x: Math.round(origin.x), y: Math.round(origin.y) },
        stock: {
            stone: Number.isFinite(stock?.stone) ? stock.stone : 400,
            fuel: Number.isFinite(stock?.fuel) ? stock.fuel : 200,
            coin: Number.isFinite(stock?.coin) ? stock.coin : 500
        },
        hasRoadYard: Boolean(hasRoadYard),
        nextRoadNum: 1,
        roads: [],
        // Map-level fast lookup: "x,y" -> { grade, builtGrade, bridge, crossing, cut, wear, roadId }
        tiles: {},
        footTraffic: {},
        cutMarkers: [],
        elapsedSec: 0,
        lastRecomputeMs: 0
    };
}

/**
 * Preview a road route (with optional draggable `waypoints`) before spending.
 * Returns length, cost, build minutes, bridges (BR04), and crossings (EC72).
 */
export function previewTownRoad(state, {
    start = state?.origin || { x: 0, y: 0 },
    end,
    grade = "gravel-road",
    waypoints = [],
    map = null
} = {}) {
    const spec = TOWN_ROAD_DATA.grades[grade];
    if (!spec) return { ok: false, reason: `Unknown road grade "${grade}"` };
    if (!end) return { ok: false, reason: "Destination is required" };
    if ((STEP_RANK[state?.step] ?? 0) < (STEP_RANK[spec.step] ?? 0)) {
        return { ok: false, reason: `${spec.label} unlocks at ${spec.step}` };
    }

    const stops = [start, ...(Array.isArray(waypoints) ? waypoints : []), end];
    const fullPath = [];
    for (let i = 0; i < stops.length - 1; i += 1) {
        const seg = findSegmentPath(stops[i], stops[i + 1], map);
        if (!seg.ok) return { ok: false, reason: seg.reason };
        for (let j = i === 0 ? 0 : 1; j < seg.path.length; j += 1) {
            fullPath.push(seg.path[j]);
        }
    }

    const bridges = [];
    const crossings = [];
    for (const pt of fullPath) {
        if (hasIn(map?.waterTiles, pt.x, pt.y)) {
            bridges.push({ x: pt.x, y: pt.y, kind: "bridge" });
        }
        if (hasIn(map?.railTiles, pt.x, pt.y)) {
            crossings.push({ x: pt.x, y: pt.y, over: "rail", mode: "level-or-bridge" });
        }
        if (hasIn(map?.pipeTiles, pt.x, pt.y)) {
            crossings.push({ x: pt.x, y: pt.y, over: "pipe", mode: "arch-or-buried" });
        }
    }

    const length = fullPath.length;
    const cost = {
        stone: spec.costPerTile.stone * length,
        fuel: spec.costPerTile.fuel * length,
        coin: spec.costPerTile.coin * length
    };
    const buildMinutes = Math.round(((spec.buildSecPerTile * length) / 60) * 10) / 10;
    return {
        ok: true,
        grade,
        width: spec.width,
        path: fullPath,
        length,
        cost,
        buildMinutes,
        bridges,
        crossings
    };
}

/** Queue a road-builder crew to lay a previewed road tile by tile. */
export function startTownRoad(state, opts = {}) {
    const preview = previewTownRoad(state, opts);
    if (!preview.ok) return preview;

    const roadId = `road-${state.nextRoadNum++}`;
    const road = {
        id: roadId,
        grade: preview.grade,
        builtGrade: preview.grade,
        width: preview.width,
        path: preview.path,
        bridges: preview.bridges,
        crossings: preview.crossings,
        laidCount: 0,
        tileProgressSec: 0,
        pausedReason: null,
        done: false,
        wear: 0
    };
    state.roads.push(road);
    return { ok: true, road, preview };
}

/**
 * Advance road crews tile-by-tile. Laid tiles are usable immediately.
 * Stops cleanly during danger or when stone/fuel runs out, and resumes automatically.
 */
export function tickTownRoads(state, dtSeconds = 0, { inDanger = false } = {}) {
    const dt = Math.max(0, Number(dtSeconds) || 0);
    state.elapsedSec += dt;
    const newlyLaid = [];

    for (const road of state.roads) {
        if (road.done) continue;
        if (inDanger) {
            road.pausedReason = "danger";
            continue;
        }
        const spec = TOWN_ROAD_DATA.grades[road.builtGrade];
        let budget = dt;

        while (road.laidCount < road.path.length && budget > 0) {
            const tileCost = spec.costPerTile;
            if (state.stock.stone < tileCost.stone) {
                road.pausedReason = "no-stone";
                break;
            }
            if (state.stock.fuel < tileCost.fuel) {
                road.pausedReason = "no-fuel";
                break;
            }
            road.pausedReason = null;
            const needSec = spec.buildSecPerTile - road.tileProgressSec;
            if (budget < needSec) {
                road.tileProgressSec += budget;
                budget = 0;
                break;
            }
            budget -= needSec;
            road.tileProgressSec = 0;
            state.stock.stone -= tileCost.stone;
            state.stock.fuel -= tileCost.fuel;
            state.stock.coin = Math.max(0, state.stock.coin - tileCost.coin);

            const pt = road.path[road.laidCount];
            const key = tileKey(pt.x, pt.y);
            const isBridge = road.bridges.some((b) => b.x === pt.x && b.y === pt.y);
            const isCrossing = road.crossings.some((c) => c.x === pt.x && c.y === pt.y);
            state.tiles[key] = {
                x: pt.x,
                y: pt.y,
                grade: road.builtGrade,
                builtGrade: road.builtGrade,
                bridge: isBridge,
                crossing: isCrossing,
                cut: false,
                wear: 0,
                roadId: road.id
            };
            road.laidCount += 1;
            newlyLaid.push(state.tiles[key]);
        }

        if (road.laidCount >= road.path.length) {
            road.done = true;
            road.pausedReason = null;
        }
    }

    return { newlyLaid };
}

/** Foot and cart traffic wears a cart track into open ground by itself. */
export function recordFootTraffic(state, tiles = []) {
    const wornIn = [];
    for (const pt of tiles) {
        const key = tileKey(pt.x, pt.y);
        if (state.tiles[key]) continue;
        const count = (state.footTraffic[key] || 0) + 1;
        state.footTraffic[key] = count;
        if (count >= TOWN_ROAD_DATA.footTrafficTrackThreshold) {
            state.tiles[key] = {
                x: pt.x,
                y: pt.y,
                grade: "cart-track",
                builtGrade: "cart-track",
                bridge: false,
                crossing: false,
                cut: false,
                wear: 0,
                roadId: "foot-track"
            };
            wornIn.push(state.tiles[key]);
        }
    }
    return wornIn;
}

export function cutRoadAt(state, x, y) {
    const key = tileKey(x, y);
    const t = state.tiles[key];
    if (!t) return { ok: false, reason: "No road tile here" };
    t.cut = true;
    if (!state.cutMarkers.some((m) => m.x === x && m.y === y)) {
        state.cutMarkers.push({ x, y, label: "Road cut" });
    }
    return { ok: true, tile: t };
}

export function mendRoadAt(state, x, y) {
    const key = tileKey(x, y);
    const t = state.tiles[key];
    if (!t) return { ok: false, reason: "No road tile here" };
    t.cut = false;
    t.wear = 0;
    t.grade = t.builtGrade;
    state.cutMarkers = state.cutMarkers.filter((m) => !(m.x === x && m.y === y));
    return { ok: true, tile: t };
}

/**
 * Evaluate whether intact laid roads reach a map edge or another town.
 * Worst stretch along the best connected route sets arrival cap (4, 6, or 8/min).
 */
export function evaluateRoadConnectivity(state, { mapWidth = 128, mapHeight = 128, otherTowns = [] } = {}) {
    const townSet = new Set(otherTowns.map((t) => tileKey(Math.round(t.x), Math.round(t.y))));
    const originKey = tileKey(state.origin.x, state.origin.y);

    // Pick best intact route (maximize bottleneck arrivalCap).
    const bestCap = new Map();
    const queue = [];

    // Seed BFS from origin or adjacent laid tiles around origin.
    for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
            const k = tileKey(state.origin.x + dx, state.origin.y + dy);
            const t = state.tiles[k];
            if (t && !t.cut) {
                const cap = TOWN_ROAD_DATA.grades[t.grade]?.arrivalCap || 4;
                if (cap > (bestCap.get(k) || 0)) {
                    bestCap.set(k, cap);
                    queue.push({ key: k, x: t.x, y: t.y, cap });
                }
            }
        }
    }

    let connectedCap = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (queue.length > 0) {
        const cur = queue.shift();
        if (cur.cap < (bestCap.get(cur.key) || 0)) continue;
        const isEdge = cur.x === 0 || cur.y === 0 || cur.x === mapWidth - 1 || cur.y === mapHeight - 1;
        const isTown = townSet.has(cur.key) && cur.key !== originKey;
        if (isEdge || isTown) {
            if (cur.cap > connectedCap) connectedCap = cur.cap;
            continue;
        }
        for (const [dx, dy] of dirs) {
            const nx = cur.x + dx;
            const ny = cur.y + dy;
            const nk = tileKey(nx, ny);
            const nt = state.tiles[nk];
            if (!nt || nt.cut) continue;
            const nextCap = Math.min(cur.cap, TOWN_ROAD_DATA.grades[nt.grade]?.arrivalCap || 4);
            if (nextCap > (bestCap.get(nk) || 0)) {
                bestCap.set(nk, nextCap);
                queue.push({ key: nk, x: nx, y: ny, cap: nextCap });
            }
        }
    }

    const worstGrade = connectedCap >= 8
        ? "asphalt-road"
        : connectedCap >= 6
            ? "gravel-road"
            : connectedCap >= 4
                ? "cart-track"
                : null;
    const hasCut = state.cutMarkers.length > 0;
    return {
        connected: connectedCap > 0,
        cut: connectedCap === 0 && hasCut,
        arrivalCap: connectedCap,
        worstGrade,
        cutMarkers: [...state.cutMarkers]
    };
}

/**
 * Apply wear from traffic, shells, and rain. Degrades by AT MOST one grade
 * (`asphalt-road -> gravel-road -> cart-track`; cart-track never vanishes).
 * Road yard auto-mends worn stretches back to their built grade.
 */
export function applyRoadWear(state, roadId, { traffic = 0, shells = 0, rain = 0, hasRoadYard = state.hasRoadYard } = {}) {
    const road = state.roads.find((r) => r.id === roadId);
    if (!road) return { ok: false, reason: `Unknown road "${roadId}"` };
    const delta = traffic * 0.4 + shells * 18 + rain * 0.6;
    road.wear = Math.min(200, road.wear + delta);

    const builtIdx = ROAD_GRADES.indexOf(road.builtGrade);
    const minIdx = Math.max(0, builtIdx - 1); // degrades by at most 1 grade, never vanishes
    let targetGrade = road.builtGrade;
    if (road.wear >= TOWN_ROAD_DATA.wearDegradeThreshold) {
        if (hasRoadYard) {
            road.wear = Math.max(0, road.wear - 60);
            targetGrade = road.builtGrade;
        } else {
            targetGrade = ROAD_GRADES[minIdx];
        }
    }
    road.grade = targetGrade;
    for (let i = 0; i < road.laidCount; i += 1) {
        const pt = road.path[i];
        const t = state.tiles[tileKey(pt.x, pt.y)];
        if (t) {
            t.wear = road.wear;
            t.grade = targetGrade;
        }
    }
    return { ok: true, roadId, grade: road.grade, builtGrade: road.builtGrade, wear: road.wear };
}

/**
 * Travel time table (seconds) for `cart`, `lorry`, and `tank` over `distanceTiles`
 * on open ground, cart track, gravel road, and asphalt road.
 */
export function computeTravelTimeTable(distanceTiles = 100) {
    const grounds = ["open", ...ROAD_GRADES];
    const vehicles = ["cart", "lorry", "tank"];
    const table = {};
    for (const ground of grounds) {
        table[ground] = {};
        for (const v of vehicles) {
            const base = TOWN_ROAD_DATA.baseSpeedTilesPerSec[v];
            const mult = ground === "open" ? 1 : TOWN_ROAD_DATA.grades[ground].speedMult[v];
            table[ground][v] = Math.round((distanceTiles / (base * mult)) * 10) / 10;
        }
    }
    return table;
}

/** Re-index newly laid road tiles and measure recompute duration in milliseconds. */
export function recomputeRoadWays(state, newTiles = []) {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    for (const pt of newTiles) {
        const key = tileKey(pt.x, pt.y);
        if (!state.tiles[key]) {
            state.tiles[key] = {
                x: pt.x,
                y: pt.y,
                grade: pt.grade || "gravel-road",
                builtGrade: pt.grade || "gravel-road",
                bridge: Boolean(pt.bridge),
                crossing: Boolean(pt.crossing),
                cut: false,
                wear: 0,
                roadId: pt.roadId || "bulk"
            };
        }
    }
    const elapsed = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    state.lastRecomputeMs = elapsed;
    return { count: Object.keys(state.tiles).length, ms: elapsed };
}

export function serializeTownRoads(state) {
    return JSON.parse(JSON.stringify(state));
}

export function restoreTownRoads(saved) {
    if (!saved || typeof saved !== "object") return createTownRoadState();
    return JSON.parse(JSON.stringify(saved));
}
