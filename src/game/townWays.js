/**
 * Shared ground-way, door, curb-parking, and per-town cached path module (TW54).
 *
 * Guarantees every civilian person, vehicle, cart, patient, ambulance, fire
 * engine, refugee, trader, town animal, herd, and land wildlife stays on
 * passable ground (land, streets, bridges, and fords — never water, walls,
 * buildings, cliffs, or pits), while boats stay strictly on water.
 *
 * Pure deterministic ESM: zero PIXI, DOM, `.json` imports, or `Math.random`
 * (Node v20 headless worker safe).
 */

import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";

const CARDINAL_DIRS = Object.freeze([
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
]);

const TOWN_VEHICLE_TERRAINS = new Set([
    TERRAIN.GROUND,
    TERRAIN.EARTH,
    TERRAIN.ROAD,
    TERRAIN.BRIDGE
]);

const ROAD_VEHICLE_TERRAINS = new Set([
    TERRAIN.GROUND,
    TERRAIN.EARTH,
    TERRAIN.ROAD,
    TERRAIN.BRIDGE,
    TERRAIN.SHORE
]);

const FOOT_AND_ANIMAL_TERRAINS = new Set([
    TERRAIN.GROUND,
    TERRAIN.EARTH,
    TERRAIN.ROAD,
    TERRAIN.BRIDGE,
    TERRAIN.TREES,
    TERRAIN.SHORE
]);

const MAX_PAIR_CACHE = 512;
const MAX_DOOR_WAY_CACHE = 512;

const wayCacheByMap = new WeakMap();

function mapVersionKey(tileMap) {
    return `${tileMap?._terrainVersion || 0}:${tileMap?._flagVersion || 0}:${tileMap?._occupancyVersion || 0}`;
}

function getCacheForMap(tileMap) {
    const vKey = mapVersionKey(tileMap);
    let entry = wayCacheByMap.get(tileMap);
    if (!entry || entry.vKey !== vKey) {
        entry = { vKey, byTownId: new Map(), pairWays: new Map() };
        wayCacheByMap.set(tileMap, entry);
    }
    return entry;
}

function bridgesIntact(tileMap, bridgeIndices) {
    if (!bridgeIndices || bridgeIndices.length === 0) return true;
    const terrain = tileMap.terrain;
    if (!terrain) return true;
    for (let i = 0; i < bridgeIndices.length; i++) {
        if (terrain[bridgeIndices[i]] !== TERRAIN.BRIDGE) return false;
    }
    return true;
}

function collectBridgeIndicesInWay(tileMap, way) {
    if (!tileMap || !tileMap.terrain || !Array.isArray(way) || way.length === 0) return [];
    const width = tileMap.width;
    const seen = new Set();
    const out = [];
    for (let i = 0; i < way.length; i++) {
        const pt = way[i];
        const idx = pt.ty * width + pt.tx;
        if (tileMap.terrain[idx] === TERRAIN.BRIDGE && !seen.has(idx)) {
            seen.add(idx);
            out.push(idx);
        }
    }
    return out;
}

function heightAt(tileMap, tx, ty) {
    if (typeof tileMap.getHeight === "function") return tileMap.getHeight(tx, ty);
    if (typeof tileMap.getElevation === "function") return tileMap.getElevation(tx, ty);
    return 0;
}

function buildingAt(tileMap, tx, ty) {
    return typeof tileMap.getBuildingAt === "function" ? tileMap.getBuildingAt(tx, ty) : 0;
}

function hasFlagAt(tileMap, tx, ty, flag) {
    return typeof tileMap.hasFlag === "function" ? tileMap.hasFlag(tx, ty, flag) : false;
}

function isCliffBetween(tileMap, ax, ay, bx, by) {
    return typeof tileMap.isCliffEdge === "function" ? tileMap.isCliffEdge(ax, ay, bx, by) : false;
}

function buildingSignature(town) {
    const list = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
    const n = list.length;
    if (n === 0) return "0";
    const first = list[0];
    const last = list[n - 1];
    return `${n}:${first?.id || ""}:${first?.x ?? ""},${first?.y ?? ""}:${last?.id || ""}:${last?.x ?? ""},${last?.y ?? ""}`;
}

/** Drop all cached town and pairwise ways for `tileMap`. */
export function invalidateTownWays(tileMap) {
    if (tileMap && wayCacheByMap.has(tileMap)) {
        wayCacheByMap.delete(tileMap);
    }
}

/** True iff `(tx, ty)` is an excavated pit tile (`height < 0`). */
export function isPitTile(tileMap, tx, ty) {
    if (!tileMap || !tileMap.inBounds?.(tx, ty)) return false;
    return heightAt(tileMap, tx, ty) < 0;
}

/** True iff `(tx, ty)` is a shallow ford (`TERRAIN.SHORE` with non-pit height). */
export function isFordTile(tileMap, tx, ty) {
    if (!tileMap || !tileMap.inBounds?.(tx, ty)) return false;
    return tileMap.getTerrain(tx, ty) === TERRAIN.SHORE && heightAt(tileMap, tx, ty) >= 0;
}

/**
 * Ground passability predicate shared across all TW54 civilian actors.
 *
 * `kind`:
 *   - `"boat"`: `TERRAIN.WATER` only (not impassable).
 *   - `"town-vehicle"`: dry land, streets, bridges (no water, shore, cliff, trees, crystal, pit, or building).
 *   - `"road-vehicle"`: dry land, streets, bridges, and shallow fords (no water, cliff, trees, crystal, pit, or building).
 *   - `"foot"` | `"animal"`: dry land, streets, bridges, trees, and shallow fords (no water, cliff, crystal, pit, or building).
 */
export function isPassableGroundTile(tileMap, tx, ty, { kind = "foot", allowOccupied = false } = {}) {
    if (!tileMap) return true;
    const ix = Math.floor(tx);
    const iy = Math.floor(ty);
    if (!tileMap.inBounds?.(ix, iy)) return false;
    if (hasFlagAt(tileMap, ix, iy, TILE_FLAGS.IMPASSABLE)) return false;

    const t = tileMap.getTerrain(ix, iy);
    if (kind === "boat") {
        return t === TERRAIN.WATER;
    }

    if (heightAt(tileMap, ix, iy) < 0) return false;
    if (!allowOccupied && buildingAt(tileMap, ix, iy) !== 0) return false;

    if (kind === "town-vehicle") return TOWN_VEHICLE_TERRAINS.has(t);
    if (kind === "road-vehicle") return ROAD_VEHICLE_TERRAINS.has(t);
    return FOOT_AND_ANIMAL_TERRAINS.has(t);
}

/**
 * True iff an actor of `kind` can step between two 4-connected cardinal tiles
 * without entering water/walls/pits or crossing a cliff edge.
 */
export function canStepBetweenTiles(tileMap, ax, ay, bx, by, opts = {}) {
    if (!tileMap) return true;
    const iax = Math.floor(ax);
    const iay = Math.floor(ay);
    const ibx = Math.floor(bx);
    const iby = Math.floor(by);
    if (Math.abs(iax - ibx) + Math.abs(iay - iby) !== 1) return false;
    if (!isPassableGroundTile(tileMap, ibx, iby, opts)) return false;
    if (opts.kind !== "boat" && isCliffBetween(tileMap, iax, iay, ibx, iby)) return false;
    return true;
}

/**
 * Return valid exterior orthogonal tiles beside `building` (`[x..x+w-1] x [y..y+h-1]`).
 * South edge comes first so doorways face the street naturally.
 */
export function findBuildingDoors(tileMap, building, { kind = "foot" } = {}) {
    if (!tileMap || !building) return [];
    const bx = Math.round(Number(building.x) || 0);
    const by = Math.round(Number(building.y) || 0);
    const bw = Math.max(1, Math.round(Number(building.w) || 2));
    const bh = Math.max(1, Math.round(Number(building.h) || 2));
    const buildingId = building.id ?? null;

    const candidates = [];
    // South edge (facing down), then East, West, North
    for (let dx = 0; dx < bw; dx++) candidates.push([bx + dx, by + bh, bx + dx, by + bh - 1, Math.PI / 2]);
    for (let dy = 0; dy < bh; dy++) candidates.push([bx + bw, by + dy, bx + bw - 1, by + dy, 0]);
    for (let dy = 0; dy < bh; dy++) candidates.push([bx - 1, by + dy, bx, by + dy, Math.PI]);
    for (let dx = 0; dx < bw; dx++) candidates.push([bx + dx, by - 1, bx + dx, by, -Math.PI / 2]);

    const doors = [];
    for (let i = 0; i < candidates.length; i++) {
        const [tx, ty, adjX, adjY, headingRad] = candidates[i];
        if (!isPassableGroundTile(tileMap, tx, ty, { kind })) continue;
        if (tileMap.inBounds?.(adjX, adjY) && isCliffBetween(tileMap, adjX, adjY, tx, ty)) continue;
        doors.push({
            tx,
            ty,
            x: tx + 0.5,
            y: ty + 0.5,
            headingRad,
            buildingId
        });
    }
    return doors;
}

function spiralNearestTile(tileMap, wx, wy, predicate) {
    const ix = Math.max(0, Math.min((tileMap.width || 1) - 1, Math.floor(Number(wx) || 0)));
    const iy = Math.max(0, Math.min((tileMap.height || 1) - 1, Math.floor(Number(wy) || 0)));
    if (predicate(ix, iy)) {
        return { tx: ix, ty: iy, x: ix + 0.5, y: iy + 0.5, headingRad: 0, buildingId: null };
    }
    const maxR = Math.max(tileMap.width || 1, tileMap.height || 1);
    for (let r = 1; r <= maxR; r++) {
        let best = null;
        let bestD2 = Infinity;
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
                const tx = ix + dx;
                const ty = iy + dy;
                if (!tileMap.inBounds?.(tx, ty)) continue;
                if (!predicate(tx, ty)) continue;
                const d2 = (tx + 0.5 - wx) ** 2 + (ty + 0.5 - wy) ** 2;
                if (d2 < bestD2 || (d2 === bestD2 && (best === null || ty < best.ty || (ty === best.ty && tx < best.tx)))) {
                    bestD2 = d2;
                    best = { tx, ty, x: tx + 0.5, y: ty + 0.5, headingRad: 0, buildingId: null };
                }
            }
        }
        if (best) return best;
    }
    return null;
}

function pickClosestDoorInList(doors, wx, wy) {
    let best = null;
    let bestD2 = Infinity;
    for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        const d2 = (d.x - wx) ** 2 + (d.y - wy) ** 2;
        if (d2 < bestD2 || (d2 === bestD2 && (best === null || d.ty < best.ty || (d.ty === best.ty && d.tx < best.tx)))) {
            bestD2 = d2;
            best = d;
        }
    }
    return best;
}

/**
 * Return the nearest valid exterior building door for `(wx, wy)` in `town`
 * first, then `allTowns`, falling back to the nearest passable tile when no
 * buildings exist or all doors are blocked.
 */
export function findNearestDoor(tileMap, wx, wy, town = null, allTowns = null, { kind = "foot" } = {}) {
    if (!tileMap) return { tx: Math.floor(wx), ty: Math.floor(wy), x: wx, y: wy, headingRad: 0, buildingId: null };
    const x = Number(wx) || 0;
    const y = Number(wy) || 0;

    if (town?.layout?.buildings?.length > 0) {
        const localDoors = [];
        for (const b of town.layout.buildings) {
            if (!b || (typeof b.health === "number" && b.health <= 0)) continue;
            const ds = findBuildingDoors(tileMap, b, { kind });
            for (let i = 0; i < ds.length; i++) localDoors.push(ds[i]);
        }
        const bestLocal = pickClosestDoorInList(localDoors, x, y);
        if (bestLocal) return bestLocal;
    }

    if (Array.isArray(allTowns) && allTowns.length > 0) {
        const otherDoors = [];
        for (const t of allTowns) {
            if (!t || t === town || !Array.isArray(t.layout?.buildings)) continue;
            for (const b of t.layout.buildings) {
                if (!b || (typeof b.health === "number" && b.health <= 0)) continue;
                const ds = findBuildingDoors(tileMap, b, { kind });
                for (let i = 0; i < ds.length; i++) otherDoors.push(ds[i]);
            }
        }
        const bestOther = pickClosestDoorInList(otherDoors, x, y);
        if (bestOther) return bestOther;
    }

    return spiralNearestTile(tileMap, x, y, (tx, ty) => isPassableGroundTile(tileMap, tx, ty, { kind }));
}

/** Return the nearest `TERRAIN.WATER` tile suitable for boats. */
export function findNearestWaterTile(tileMap, wx, wy) {
    if (!tileMap) return { tx: Math.floor(wx), ty: Math.floor(wy), x: wx, y: wy };
    const found = spiralNearestTile(
        tileMap,
        Number(wx) || 0,
        Number(wy) || 0,
        (tx, ty) => isPassableGroundTile(tileMap, tx, ty, { kind: "boat" })
    );
    return found ? { tx: found.tx, ty: found.ty, x: found.x, y: found.y } : null;
}

/**
 * Min-heap helper for deterministic 4-connected A* pathing.
 */
function heapPush(heap, node) {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f < heap[i].f || (heap[p].f === heap[i].f && heap[p].seq <= heap[i].seq)) break;
        const tmp = heap[p];
        heap[p] = heap[i];
        heap[i] = tmp;
        i = p;
    }
}

function heapPop(heap) {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        const n = heap.length;
        while (true) {
            const l = (i << 1) + 1;
            const r = l + 1;
            let best = i;
            if (l < n && (heap[l].f < heap[best].f || (heap[l].f === heap[best].f && heap[l].seq < heap[best].seq))) best = l;
            if (r < n && (heap[r].f < heap[best].f || (heap[r].f === heap[best].f && heap[r].seq < heap[best].seq))) best = r;
            if (best === i) break;
            const tmp = heap[best];
            heap[best] = heap[i];
            heap[i] = tmp;
            i = best;
        }
    }
    return top;
}

function computeGroundWayUncached(tileMap, sx, sy, gx, gy, { kind = "foot", maxVisited = 16384 } = {}) {
    if (!isPassableGroundTile(tileMap, sx, sy, { kind })) return null;
    if (!isPassableGroundTile(tileMap, gx, gy, { kind })) return null;
    if (sx === gx && sy === gy) return [{ tx: sx, ty: sy, x: sx + 0.5, y: sy + 0.5 }];

    const width = tileMap.width;
    const height = tileMap.height;
    const total = width * height;
    const startIdx = sy * width + sx;
    const goalIdx = gy * width + gx;

    const gScore = new Int32Array(total);
    gScore.fill(-1);
    const parent = new Int32Array(total);
    parent.fill(-1);
    const closed = new Uint8Array(total);

    let seq = 0;
    const heap = [];
    gScore[startIdx] = 0;
    parent[startIdx] = startIdx;
    heapPush(heap, { idx: startIdx, f: Math.abs(gx - sx) + Math.abs(gy - sy), seq: seq++ });

    let visited = 0;
    let found = false;

    while (heap.length > 0 && visited < maxVisited) {
        const cur = heapPop(heap);
        const cIdx = cur.idx;
        if (closed[cIdx]) continue;
        closed[cIdx] = 1;
        visited++;

        if (cIdx === goalIdx) {
            found = true;
            break;
        }

        const cx = cIdx % width;
        const cy = (cIdx - cx) / width;
        const nextG = gScore[cIdx] + 1;

        for (let i = 0; i < 4; i++) {
            const nx = cx + CARDINAL_DIRS[i][0];
            const ny = cy + CARDINAL_DIRS[i][1];
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            const nIdx = ny * width + nx;
            if (closed[nIdx]) continue;
            if (!canStepBetweenTiles(tileMap, cx, cy, nx, ny, { kind })) continue;
            if (gScore[nIdx] !== -1 && nextG >= gScore[nIdx]) continue;
            gScore[nIdx] = nextG;
            parent[nIdx] = cIdx;
            const h = Math.abs(gx - nx) + Math.abs(gy - ny);
            heapPush(heap, { idx: nIdx, f: nextG + h, seq: seq++ });
        }
    }

    if (!found) return null;

    const way = [];
    let at = goalIdx;
    while (true) {
        const tx = at % width;
        const ty = (at - tx) / width;
        way.push({ tx, ty, x: tx + 0.5, y: ty + 0.5 });
        if (at === startIdx) break;
        at = parent[at];
    }
    way.reverse();
    return way;
}

/**
 * Find (and cache) a 4-connected cardinal tile-center way between `fromPt` and
 * `toPt` strictly over passable tiles of `kind`. Automatically invalidates
 * when terrain/flags/occupancy change or a bridge in the path collapses.
 */
export function findGroundWay(tileMap, fromPt, toPt, { kind = "foot", maxVisited = 16384 } = {}) {
    if (!tileMap || !fromPt || !toPt) return null;
    const sx = Math.floor(Number(fromPt.x) || 0);
    const sy = Math.floor(Number(fromPt.y) || 0);
    const gx = Math.floor(Number(toPt.x) || 0);
    const gy = Math.floor(Number(toPt.y) || 0);
    if (!tileMap.inBounds?.(sx, sy) || !tileMap.inBounds?.(gx, gy)) return null;

    const cache = getCacheForMap(tileMap);
    const key = `${kind}:${sx},${sy}>${gx},${gy}`;
    const hit = cache.pairWays.get(key);
    if (hit && bridgesIntact(tileMap, hit.bridgeIndices)) {
        return hit.way;
    }

    const way = computeGroundWayUncached(tileMap, sx, sy, gx, gy, { kind, maxVisited });
    const bridgeIndices = way ? collectBridgeIndicesInWay(tileMap, way) : [];
    cache.pairWays.set(key, { way, bridgeIndices });
    if (cache.pairWays.size > MAX_PAIR_CACHE) {
        const oldest = cache.pairWays.keys().next().value;
        cache.pairWays.delete(oldest);
    }
    return way;
}

function buildLocalBfs(tileMap, minX, minY, spanX, spanY, startTx, startTy, kind) {
    const total = spanX * spanY;
    const dist = new Int16Array(total);
    dist.fill(-1);
    const parent = new Int32Array(total);
    parent.fill(-1);
    if (startTx < minX || startTx >= minX + spanX || startTy < minY || startTy >= minY + spanY) {
        return { minX, minY, spanX, spanY, dist, parent, count: 0 };
    }
    if (!isPassableGroundTile(tileMap, startTx, startTy, { kind })) {
        return { minX, minY, spanX, spanY, dist, parent, count: 0 };
    }

    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    const sLocal = (startTy - minY) * spanX + (startTx - minX);
    dist[sLocal] = 0;
    parent[sLocal] = sLocal;
    queue[tail++] = sLocal;

    while (head < tail) {
        const cur = queue[head++];
        const lx = cur % spanX;
        const ly = (cur - lx) / spanX;
        const cx = minX + lx;
        const cy = minY + ly;
        const nextD = dist[cur] + 1;

        for (let i = 0; i < 4; i++) {
            const nx = cx + CARDINAL_DIRS[i][0];
            const ny = cy + CARDINAL_DIRS[i][1];
            const nlx = nx - minX;
            const nly = ny - minY;
            if (nlx < 0 || nlx >= spanX || nly < 0 || nly >= spanY) continue;
            const nLocal = nly * spanX + nlx;
            if (dist[nLocal] !== -1) continue;
            if (!canStepBetweenTiles(tileMap, cx, cy, nx, ny, { kind })) continue;
            dist[nLocal] = nextD;
            parent[nLocal] = cur;
            queue[tail++] = nLocal;
        }
    }

    return { minX, minY, spanX, spanY, dist, parent, count: tail };
}

function bfsPathTo(bfs, tx, ty) {
    const lx = tx - bfs.minX;
    const ly = ty - bfs.minY;
    if (lx < 0 || lx >= bfs.spanX || ly < 0 || ly >= bfs.spanY) return null;
    const goal = ly * bfs.spanX + lx;
    if (bfs.dist[goal] < 0) return null;
    const path = [];
    let at = goal;
    while (true) {
        const alx = at % bfs.spanX;
        const aly = (at - alx) / bfs.spanX;
        const gx = bfs.minX + alx;
        const gy = bfs.minY + aly;
        path.push({ tx: gx, ty: gy, x: gx + 0.5, y: gy + 0.5 });
        if (bfs.parent[at] === at) break;
        at = bfs.parent[at];
    }
    path.reverse();
    return path;
}

function localDistAt(bfs, tx, ty) {
    const lx = tx - bfs.minX;
    const ly = ty - bfs.minY;
    if (lx < 0 || lx >= bfs.spanX || ly < 0 || ly >= bfs.spanY) return -1;
    return bfs.dist[ly * bfs.spanX + lx];
}

function townSizeKey(town) {
    const raw = String(town?.size || town?.tier || "small-town").toLowerCase();
    if (raw === "major-city" || raw === "big-town" || raw === "small-town" || raw === "village") return raw;
    const n = town?.layout?.buildings?.length ?? 0;
    if (n >= 60) return "major-city";
    if (n >= 20) return "big-town";
    if (n >= 12) return "small-town";
    return "village";
}

function pickBestHub(tileMap, sqX, sqY, doors, minX, minY, spanX, spanY, kind) {
    const candidates = [];
    const seen = new Set();
    const addCand = (tx, ty) => {
        if (!isPassableGroundTile(tileMap, tx, ty, { kind })) return;
        const k = `${tx},${ty}`;
        if (seen.has(k)) return;
        seen.add(k);
        candidates.push({ tx, ty, x: tx + 0.5, y: ty + 0.5 });
    };

    for (let r = 0; r <= 3; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                addCand(sqX + dx, sqY + dy);
            }
        }
    }
    for (let i = 0; i < doors.length; i++) addCand(doors[i].tx, doors[i].ty);

    let bestHub = null;
    let bestBfs = null;
    const tried = new Set();
    for (let i = 0; i < candidates.length && tried.size < 10; i++) {
        const c = candidates[i];
        if (bestBfs && localDistAt(bestBfs, c.tx, c.ty) >= 0) continue;
        tried.add(`${c.tx},${c.ty}`);
        const bfs = buildLocalBfs(tileMap, minX, minY, spanX, spanY, c.tx, c.ty, kind);
        if (!bestBfs || bfs.count > bestBfs.count) {
            bestBfs = bfs;
            bestHub = c;
            if (bfs.count >= 40) break;
        }
    }
    return { hub: bestHub, bfs: bestBfs };
}

function buildConnectedVehicleLoop(tileMap, town, vehHub, vehBfs) {
    if (!vehHub || !vehBfs || vehBfs.count < 2) return [];
    const half = townSizeKey(town) === "major-city" ? 10 : townSizeKey(town) === "big-town" ? 7 : 5;
    const cx = vehHub.tx;
    const cy = vehHub.ty;

    // Sample candidate anchors in 4 quadrants around the hub (clockwise)
    const dirSets = [
        [[-1, -1], [1, -1], [1, 1], [-1, 1]],
        [[0, -1], [1, 0], [0, 1], [-1, 0]]
    ];

    let chosenAnchors = [];
    for (const dirs of dirSets) {
        const found = [];
        for (const [dx, dy] of dirs) {
            let picked = null;
            for (let r = half; r >= 2 && !picked; r--) {
                // Search exact corner first, then small ring around it preferring road/bridge
                let fallback = null;
                for (let oy = -1; oy <= 1; oy++) {
                    for (let ox = -1; ox <= 1; ox++) {
                        const tx = cx + dx * r + ox;
                        const ty = cy + dy * r + oy;
                        if (localDistAt(vehBfs, tx, ty) < 0) continue;
                        if (!isPassableGroundTile(tileMap, tx, ty, { kind: "town-vehicle" })) continue;
                        const t = tileMap.getTerrain(tx, ty);
                        if (t === TERRAIN.ROAD || t === TERRAIN.BRIDGE) {
                            picked = { tx, ty, x: tx + 0.5, y: ty + 0.5 };
                            break;
                        }
                        if (!fallback) fallback = { tx, ty, x: tx + 0.5, y: ty + 0.5 };
                    }
                    if (picked) break;
                }
                if (!picked && fallback) picked = fallback;
            }
            if (picked && !found.some((p) => p.tx === picked.tx && p.ty === picked.ty)) {
                found.push(picked);
            }
        }
        if (found.length >= 2) {
            chosenAnchors = found;
            break;
        }
    }

    if (chosenAnchors.length < 2) {
        // Fallback: pick any 2 farthest mutually reachable tiles from vehHub
        let farA = vehHub;
        let maxD = 0;
        for (let i = 0; i < vehBfs.dist.length; i++) {
            const d = vehBfs.dist[i];
            if (d > maxD && d <= 12) {
                maxD = d;
                const lx = i % vehBfs.spanX;
                const ly = (i - lx) / vehBfs.spanX;
                farA = { tx: vehBfs.minX + lx, ty: vehBfs.minY + ly, x: vehBfs.minX + lx + 0.5, y: vehBfs.minY + ly + 0.5 };
            }
        }
        if (farA.tx === vehHub.tx && farA.ty === vehHub.ty) return [];
        chosenAnchors = [vehHub, farA];
    }

    // Splice exact 4-connected cardinal tile-center paths between consecutive anchors
    const loop = [];
    const anchorSet = new Set(chosenAnchors.map((a) => `${a.tx},${a.ty}`));
    for (let i = 0; i < chosenAnchors.length; i++) {
        const a = chosenAnchors[i];
        const b = chosenAnchors[(i + 1) % chosenAnchors.length];
        const seg = computeGroundWayUncached(tileMap, a.tx, a.ty, b.tx, b.ty, { kind: "town-vehicle", maxVisited: 2048 });
        if (!seg || seg.length === 0) return [];
        // Append all points except the last (which is start of the next segment)
        for (let j = 0; j < seg.length - 1; j++) {
            const pt = seg[j];
            loop.push({
                tx: pt.tx,
                ty: pt.ty,
                x: pt.x,
                y: pt.y,
                crossing: anchorSet.has(`${pt.tx},${pt.ty}`) || tileMap.getTerrain(pt.tx, pt.ty) === TERRAIN.ROAD
            });
        }
    }
    return loop.length >= 2 ? loop : [];
}

/**
 * Compute and cache all door anchors, curb parking spots beside houses,
 * connected dry-land BFS components, and vehicle driving loop for `town`.
 * Automatically invalidates when terrain/flags/occupancy/buildings change or
 * any bridge in the town's neighborhood collapses.
 */
export function getTownWayGraph(tileMap, town, allTowns = null) {
    if (!tileMap || !town) return null;
    const cache = getCacheForMap(tileMap);
    const townId = town.id || `${town.x},${town.y}`;
    const bSig = buildingSignature(town);
    const existing = cache.byTownId.get(townId);
    if (existing && existing.buildingSig === bSig && bridgesIntact(tileMap, existing.bridgeIndices)) {
        return existing;
    }

    const sqX = Math.round(Number(town.squarePos?.x ?? town.layout?.center?.x ?? town.x) || 0);
    const sqY = Math.round(Number(town.squarePos?.y ?? town.layout?.center?.y ?? town.y) || 0);
    const rad = Math.max(26, Math.round(Number(town.radius) || 8) + 20);
    const minX = Math.max(0, sqX - rad);
    const minY = Math.max(0, sqY - rad);
    const maxX = Math.min((tileMap.width || 1) - 1, sqX + rad);
    const maxY = Math.min((tileMap.height || 1) - 1, sqY + rad);
    const spanX = Math.max(1, maxX - minX + 1);
    const spanY = Math.max(1, maxY - minY + 1);

    // Record every bridge tile in the town window so direct terrain edits invalidate immediately
    const bridgeIndices = [];
    if (tileMap.terrain) {
        const w = tileMap.width;
        for (let y = minY; y <= maxY; y++) {
            const row = y * w;
            for (let x = minX; x <= maxX; x++) {
                if (tileMap.terrain[row + x] === TERRAIN.BRIDGE) {
                    bridgeIndices.push(row + x);
                }
            }
        }
    }

    const buildings = Array.isArray(town.layout?.buildings)
        ? town.layout.buildings.filter((b) => b && !(typeof b.health === "number" && b.health <= 0))
        : [];

    const footDoorsByBuildingId = new Map();
    const footDoors = [];
    const vehDoorsHomes = [];
    const vehDoorsOther = [];
    const seenFootDoor = new Set();
    const seenParking = new Set();

    for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        const fDoors = findBuildingDoors(tileMap, b, { kind: "foot" });
        if (b.id != null) footDoorsByBuildingId.set(b.id, fDoors);
        for (let j = 0; j < fDoors.length; j++) {
            const d = fDoors[j];
            const k = `${d.tx},${d.ty}`;
            if (!seenFootDoor.has(k)) {
                seenFootDoor.add(k);
                footDoors.push(d);
            }
        }
        const vDoors = findBuildingDoors(tileMap, b, { kind: "town-vehicle" });
        const target = b.category === "homes" ? vehDoorsHomes : vehDoorsOther;
        for (let j = 0; j < vDoors.length; j++) {
            const d = vDoors[j];
            const k = `${d.tx},${d.ty}`;
            if (!seenParking.has(k)) {
                seenParking.add(k);
                target.push(d);
            }
        }
    }

    const allVehDoors = [...vehDoorsHomes, ...vehDoorsOther];
    const { hub: footHub, bfs: footBfs } = pickBestHub(tileMap, sqX, sqY, footDoors, minX, minY, spanX, spanY, "foot");
    const { hub: vehHub, bfs: vehBfs } = pickBestHub(tileMap, sqX, sqY, allVehDoors, minX, minY, spanX, spanY, "town-vehicle");

    // Parking spots strictly beside houses/buildings (preferring those connected to vehHub)
    const connectedParking = vehBfs
        ? allVehDoors.filter((d) => localDistAt(vehBfs, d.tx, d.ty) >= 0)
        : [];
    let parkingSpots = connectedParking.length > 0 ? connectedParking : allVehDoors;
    if (parkingSpots.length === 0) {
        const fallback = findNearestDoor(tileMap, sqX + 0.5, sqY + 0.5, town, allTowns, { kind: "town-vehicle" });
        if (fallback) parkingSpots = [fallback];
    }

    const vehLoop = buildConnectedVehicleLoop(tileMap, town, vehHub, vehBfs);
    const stamp = `${cache.vKey}|${bSig}|${bridgeIndices.length}`;

    const graph = {
        stamp,
        townId,
        buildingSig: bSig,
        bridgeIndices,
        footHub,
        vehHub,
        footBfs,
        vehBfs,
        footDoorsByBuildingId,
        footDoors,
        parkingSpots,
        vehLoop,
        doorWays: new Map()
    };
    cache.byTownId.set(townId, graph);
    return graph;
}

/**
 * Look up (and cache in `graph.doorWays`) a 4-connected foot way between two
 * doors inside `town`. Returns `null` if no valid dry/bridge/ford path exists.
 */
export function getTownDoorWay(tileMap, town, fromDoor, toDoor, allTowns = null) {
    if (!tileMap || !town || !fromDoor || !toDoor) return null;
    const graph = getTownWayGraph(tileMap, town, allTowns);
    if (!graph) return null;
    const key = `${fromDoor.tx},${fromDoor.ty}>${toDoor.tx},${toDoor.ty}`;
    if (graph.doorWays.has(key)) return graph.doorWays.get(key);

    let way = null;
    if (graph.footHub && fromDoor.tx === graph.footHub.tx && fromDoor.ty === graph.footHub.ty) {
        way = bfsPathTo(graph.footBfs, toDoor.tx, toDoor.ty);
    } else if (graph.footHub && toDoor.tx === graph.footHub.tx && toDoor.ty === graph.footHub.ty) {
        const rev = bfsPathTo(graph.footBfs, fromDoor.tx, fromDoor.ty);
        way = rev ? [...rev].reverse() : null;
    } else {
        way = findGroundWay(tileMap, fromDoor, toDoor, { kind: "foot", maxVisited: 8192 });
    }
    graph.doorWays.set(key, way);
    if (graph.doorWays.size > MAX_DOOR_WAY_CACHE) {
        const oldest = graph.doorWays.keys().next().value;
        graph.doorWays.delete(oldest);
    }
    return way;
}

/**
 * Sample a point along a 4-connected cardinal tile-center `way` at `t in [0, 1]`.
 * Never interpolates diagonally off the tiles of `way`.
 */
export function sampleWayAt(way, t) {
    if (!Array.isArray(way) || way.length === 0) return null;
    if (way.length === 1) return { x: way[0].x, y: way[0].y, headingRad: 0 };
    const clamped = t <= 0 ? 0 : (t >= 1 ? 1 : t);
    const maxSeg = way.length - 1;
    const scaled = clamped * maxSeg;
    const segIdx = Math.min(maxSeg - 1, Math.floor(scaled));
    const localT = scaled - segIdx;
    const a = way[segIdx];
    const b = way[segIdx + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return {
        x: a.x + dx * localT,
        y: a.y + dy * localT,
        headingRad: Math.atan2(dy, dx)
    };
}

/**
 * Advance an actor along a 4-connected cardinal `way` by up to `stepTiles`,
 * starting from the nearest segment to `(curX, curY)`. Never cuts corners.
 */
export function advanceAlongWay(way, curX, curY, stepTiles) {
    if (!Array.isArray(way) || way.length === 0) {
        return { x: curX, y: curY, arrived: true, headingRad: 0, segIdx: 0 };
    }
    if (way.length === 1) {
        const last = way[0];
        const d = Math.hypot(last.x - curX, last.y - curY);
        if (d <= stepTiles) return { x: last.x, y: last.y, arrived: true, headingRad: 0, segIdx: 0 };
        const r = stepTiles / (d || 1);
        return {
            x: curX + (last.x - curX) * r,
            y: curY + (last.y - curY) * r,
            arrived: false,
            headingRad: Math.atan2(last.y - curY, last.x - curX),
            segIdx: 0
        };
    }

    // Find closest tile index on `way` to current position
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < way.length; i++) {
        const d2 = (way[i].x - curX) ** 2 + (way[i].y - curY) ** 2;
        if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = i;
        }
    }

    let rem = Math.max(0, Number(stepTiles) || 0);
    let x = curX;
    let y = curY;
    let nextIdx = Math.min(way.length - 1, bestIdx + 1);
    if (bestIdx > 0 && bestIdx < way.length - 1) {
        const curTx = Math.floor(curX);
        const curTy = Math.floor(curY);
        const nxt = way[nextIdx];
        if (curTx !== nxt.tx && curTy !== nxt.ty) {
            nextIdx = bestIdx;
        }
    }
    let headingRad = Math.atan2(way[nextIdx].y - y, way[nextIdx].x - x);

    while (rem > 0 && nextIdx < way.length) {
        const target = way[nextIdx];
        const dx = target.x - x;
        const dy = target.y - y;
        const d = Math.hypot(dx, dy);
        if (d <= 1e-6) {
            x = target.x;
            y = target.y;
            if (nextIdx === way.length - 1) return { x, y, arrived: true, headingRad, segIdx: nextIdx };
            nextIdx++;
            continue;
        }
        headingRad = Math.atan2(dy, dx);
        if (d <= rem) {
            x = target.x;
            y = target.y;
            rem -= d;
            if (nextIdx === way.length - 1) return { x, y, arrived: true, headingRad, segIdx: nextIdx };
            nextIdx++;
        } else {
            const ratio = rem / d;
            x += dx * ratio;
            y += dy * ratio;
            rem = 0;
        }
    }

    const last = way[way.length - 1];
    return {
        x,
        y,
        arrived: Math.hypot(last.x - x, last.y - y) <= 0.05,
        headingRad,
        segIdx: nextIdx
    };
}
