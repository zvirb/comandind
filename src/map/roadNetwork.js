/**
 * Deterministic road spur & water-bridge connector (M30).
 *
 * Connects strip mine entrances and towns to the nearest existing road with
 * 2-tile-wide curved spurs (crossing water via `bridge-1`), and guarantees
 * dry-climate skirmish maps include at least one natural water channel with
 * a road bridge so players see bridges beside water in every climate.
 *
 * Pure deterministic logic: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { isResource, tileKind } from "../mapgen/TileIds.js";
import { pieces } from "../mapgen/tilePieces.js";

const DEFAULT_MAX_SPUR_DIST = 56;
const HQ_PAD_RADIUS = 3.2;

function isRoadId(tile) {
    return typeof tile === "string" && tile.startsWith("road-");
}

function isBridgeId(tile) {
    return typeof tile === "string" && tile.startsWith("bridge-");
}

function isWaterId(tile) {
    return typeof tile === "string" && tile.startsWith("water-");
}

function isShoreId(tile) {
    return typeof tile === "string" && tile.startsWith("shore-");
}

function isRockId(tile) {
    return typeof tile === "string" && (tile.startsWith("rock-") || tile.startsWith("cliff-"));
}

function hashSeed(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function directionVec(dir) {
    if (dir === "north") return [0, -1];
    if (dir === "south") return [0, 1];
    if (dir === "west") return [-1, 0];
    return [1, 0];
}

function findMineEntrance(site, width, height) {
    const ramps = Array.isArray(site.ramps) && site.ramps.length > 0
        ? site.ramps
        : (Array.isArray(site.rampTiles) && site.rampTiles.length > 0
            ? [{ direction: site.rampDirection || "south", tiles: site.rampTiles }]
            : []);
    if (ramps.length === 0) return null;
    const ramp = ramps[0];
    const tiles = ramp.tiles || [];
    if (tiles.length === 0) return null;
    const [ox, oy] = directionVec(ramp.direction || "south");
    let maxProj = -Infinity;
    for (const t of tiles) {
        const proj = t.x * ox + t.y * oy;
        if (proj > maxProj) maxProj = proj;
    }
    const outer = tiles.filter((t) => Math.abs(t.x * ox + t.y * oy - maxProj) < 0.01);
    let sx = 0;
    let sy = 0;
    for (const t of outer) {
        sx += t.x;
        sy += t.y;
    }
    const ex = Math.max(2, Math.min(width - 3, Math.round(sx / outer.length + ox * 2)));
    const ey = Math.max(2, Math.min(height - 3, Math.round(sy / outer.length + oy * 2)));
    return { x: ex, y: ey };
}

function buildBlockedSet(
    terrain,
    width,
    height,
    startingPositions,
    stripMines,
    resources,
    {
        dieselSeeps = [],
        wildHerds = [],
        blossomTrees = [],
        marineOilSeeps = [],
        bolideCraters = []
    } = {}
) {
    const blocked = new Set();
    const mark = (x, y) => {
        if (x >= 0 && x < width && y >= 0 && y < height) blocked.add(y * width + x);
    };

    for (const field of resources || []) {
        if (!Array.isArray(field)) continue;
        for (const node of field) {
            if (!node) continue;
            const nx = Math.trunc(node.x);
            const ny = Math.trunc(node.y);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) mark(nx + dx, ny + dy);
            }
        }
    }

    for (const site of stripMines || []) {
        for (const pt of site.pitTiles || []) mark(pt.x, pt.y);
        for (const st of site.seamTiles || []) mark(st.x, st.y);
        const ramps = Array.isArray(site.ramps) && site.ramps.length > 0
            ? site.ramps
            : [{ direction: site.rampDirection || "south", tiles: site.rampTiles || [] }];
        for (const ramp of ramps) {
            for (const rt of ramp.tiles || []) mark(rt.x, rt.y);
        }
    }

    for (const sp of startingPositions || []) {
        if (!sp) continue;
        const r = Math.ceil(HQ_PAD_RADIUS);
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.hypot(dx, dy) <= HQ_PAD_RADIUS) mark(Math.round(sp.x) + dx, Math.round(sp.y) + dy);
            }
        }
    }

    for (const seep of marineOilSeeps || []) {
        if (!seep) continue;
        const wb = seep.waterBody;
        if (wb && Number.isFinite(wb.x) && Number.isFinite(wb.y)) {
            const x0 = wb.x - 2;
            const x1 = wb.x + (wb.width || 0) + 1;
            const y0 = wb.y - 2;
            const y1 = wb.y + (wb.height || 0) + 1;
            for (let y = y0; y <= y1; y++) {
                for (let x = x0; x <= x1; x++) mark(x, y);
            }
        }
        const sx0 = seep.x - 4;
        const sx1 = seep.x + (seep.width || 4) + 3;
        const sy0 = seep.y - 4;
        const sy1 = seep.y + (seep.height || 4) + 3;
        for (let y = sy0; y <= sy1; y++) {
            for (let x = sx0; x <= sx1; x++) mark(x, y);
        }
        if (seep.shoreLanding) {
            const lx = Math.round(seep.shoreLanding.x);
            const ly = Math.round(seep.shoreLanding.y);
            for (let dy = -3; dy <= 3; dy++) {
                for (let dx = -3; dx <= 3; dx++) mark(lx + dx, ly + dy);
            }
        }
    }

    for (const crater of bolideCraters || []) {
        if (!crater) continue;
        const rad = Math.ceil((crater.anomalyRadiusTiles || 10) + 5);
        const cx = Math.round(crater.centerX);
        const cy = Math.round(crater.centerY);
        for (let dy = -rad; dy <= rad; dy++) {
            for (let dx = -rad; dx <= rad; dx++) {
                if (Math.hypot(dx, dy) <= rad) mark(cx + dx, cy + dy);
            }
        }
        for (const rt of crater.rimTiles || []) {
            for (let dy = -2; dy <= 2; dy++) {
                for (let dx = -2; dx <= 2; dx++) mark(rt.x + dx, rt.y + dy);
            }
        }
        for (const rt of crater.rampTiles || []) {
            for (let dy = -2; dy <= 2; dy++) {
                for (let dx = -2; dx <= 2; dx++) mark(rt.x + dx, rt.y + dy);
            }
        }
    }

    for (const seep of dieselSeeps || []) {
        if (!seep) continue;
        const x0 = seep.x - 2;
        const x1 = seep.x + (seep.width || 3) + 1;
        const y0 = seep.y - 2;
        const y1 = seep.y + (seep.height || 3) + 1;
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) mark(x, y);
        }
    }

    for (const herd of wildHerds || []) {
        if (!herd) continue;
        const hx = Math.round(herd.x);
        const hy = Math.round(herd.y);
        for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) mark(hx + dx, hy + dy);
        }
    }

    for (const tree of blossomTrees || []) {
        if (!tree) continue;
        const tx = Math.round(tree.x);
        const ty = Math.round(tree.y);
        for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) mark(tx + dx, ty + dy);
        }
    }

    for (let y = 0; y < height; y++) {
        const row = terrain[y];
        for (let x = 0; x < width; x++) {
            const tile = row[x];
            if (isResource(tile) || isRockId(tile)) mark(x, y);
        }
    }

    return blocked;
}

function carveSpur(terrain, width, height, from, to, blocked, seed) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.5) return 0;

    // Mirror-friendly gentle deterministic curve offset perpendicular to the straight segment
    const perpX = -dy / dist;
    const perpY = dx / dist;
    const cross = (from.x - width * 0.5) * (to.y - height * 0.5) - (from.y - height * 0.5) * (to.x - width * 0.5);
    const curveSign = Math.abs(cross) > 1 ? Math.sign(cross) : (hashSeed(from.x + to.x, from.y + to.y, seed) < 0.5 ? -1 : 1);
    const curveAmp = Math.min(3.0, dist * 0.10) * curveSign;
    const ctrlX = (from.x + to.x) * 0.5 + perpX * curveAmp;
    const ctrlY = (from.y + to.y) * 0.5 + perpY * curveAmp;

    const steps = Math.max(2, Math.ceil(dist * 2));
    const candidates = [];
    const seen = new Set();
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const inv = 1 - t;
        const cx = inv * inv * from.x + 2 * inv * t * ctrlX + t * t * to.x;
        const cy = inv * inv * from.y + 2 * inv * t * ctrlY + t * t * to.y;
        const rx = Math.round(cx);
        const ry = Math.round(cy);
        // 2-tile-wide road spur: paint 2x2 neighborhood snapped by fractional position
        const ox = cx - rx >= 0 ? 1 : -1;
        const oy = cy - ry >= 0 ? 1 : -1;
        for (const [px, py] of [[rx, ry], [rx + ox, ry], [rx, ry + oy]]) {
            if (px < 1 || px >= width - 1 || py < 1 || py >= height - 1) continue;
            const key = py * width + px;
            if (seen.has(key)) continue;
            seen.add(key);
            // Land spurs to mines/towns must never bisect lakes
            if (isWaterId(terrain[py][px])) return 0;
            candidates.push([px, py, key]);
        }
    }

    let painted = 0;
    for (const [px, py, key] of candidates) {
        if (blocked.has(key)) continue;
        const cur = terrain[py][px];
        if (isRoadId(cur) || isBridgeId(cur)) continue;
        terrain[py][px] = "road-1";
        painted++;
    }
    return painted;
}

function hasBridgeBesideWater(terrain, width, height) {
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            if (!isBridgeId(terrain[y][x])) continue;
            if (isWaterId(terrain[y - 1][x]) || isWaterId(terrain[y + 1][x])
                || isWaterId(terrain[y][x - 1]) || isWaterId(terrain[y][x + 1])) {
                return true;
            }
        }
    }
    return false;
}

function roadTangentAt(terrain, width, height, cx, cy) {
    let sx = 0;
    let sy = 0;
    for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            if (isRoadId(terrain[ny][nx]) || isBridgeId(terrain[ny][nx])) {
                const w = 1 / (dx * dx + dy * dy);
                if (Math.abs(dx) >= Math.abs(dy)) sx += Math.sign(dx) * w;
                else sy += Math.sign(dy) * w;
            }
        }
    }
    // Check aligned line orientation using second-moment axis
    let cxx = 0;
    let cyy = 0;
    let cxy = 0;
    for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            if (isRoadId(terrain[ny][nx]) || isBridgeId(terrain[ny][nx])) {
                cxx += dx * dx;
                cyy += dy * dy;
                cxy += dx * dy;
            }
        }
    }
    const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    if (!Number.isFinite(theta) || (cxx === 0 && cyy === 0)) {
        return Math.abs(sx) >= Math.abs(sy) ? [1, 0] : [0, 1];
    }
    return [Math.cos(theta), Math.sin(theta)];
}

function ensureDryClimateBridge(terrain, width, height, roadTiles, startingPositions, stripMines, blocked, seed) {
    if (width < 64 || height < 64 || roadTiles.length === 0) return false;
    if (hasBridgeBesideWater(terrain, width, height)) return true;

    const minDim = Math.min(width, height);
    const halfLen = minDim >= 128 ? 9.5 : 4.5;
    const span = Math.ceil(halfLen + 3);
    const minStartClear = minDim >= 128 ? Math.max(16, Math.floor(minDim * 0.14)) : 5;
    const minePad = minDim >= 128 ? 8 : 2;
    const edgePad = minDim >= 128 ? 9 : 4;
    const blockPad = minDim >= 128 ? span : 2;
    const crossPad = minDim >= 128 ? 6 : 2;
    const isBaseClear = (x, y) => {
        if (x < edgePad || x >= width - edgePad || y < edgePad || y >= height - edgePad) return false;
        if (startingPositions.some((sp) => sp && Math.hypot(x - sp.x, y - sp.y) < minStartClear)) return false;
        if (stripMines.some((site) => (
            x >= site.x - minePad && x <= site.x + site.width + minePad &&
            y >= site.y - minePad && y <= site.y + site.height + minePad
        ))) return false;
        return true;
    };
    const isBoxClear = (x, y, rx, ry) => {
        for (let dy = -ry; dy <= ry; dy++) {
            for (let dx = -rx; dx <= rx; dx++) {
                if (blocked.has((y + dy) * width + (x + dx))) return false;
            }
        }
        return true;
    };

    const straightCandidates = [];
    for (const { x, y } of roadTiles) {
        if (x < 5 || x >= width - 5 || y < 5 || y >= height - 5) continue;
        if (!isBaseClear(x, y)) continue;
        let horiz = true;
        let vert = true;
        for (let d = -3; d <= 3; d++) {
            if (!isRoadId(terrain[y - 1][x + d]) || !isRoadId(terrain[y][x + d]) || !isRoadId(terrain[y + 1][x + d])
                || isRoadId(terrain[y - 2][x + d]) || isRoadId(terrain[y + 2][x + d])) {
                horiz = false;
            }
            if (!isRoadId(terrain[y + d][x - 1]) || !isRoadId(terrain[y + d][x]) || !isRoadId(terrain[y + d][x + 1])
                || isRoadId(terrain[y + d][x - 2]) || isRoadId(terrain[y + d][x + 2])) {
                vert = false;
            }
        }
        // Horizontal road -> N-S wadi (crossPad x span); vertical road -> E-W wadi (span x crossPad)
        if (horiz && isBoxClear(x, y, crossPad, blockPad)) straightCandidates.push({ x, y, axis: [1, 0] });
        else if (vert && isBoxClear(x, y, blockPad, crossPad)) straightCandidates.push({ x, y, axis: [0, 1] });
    }

    let pool = straightCandidates;
    if (pool.length === 0) {
        pool = roadTiles.filter(({ x, y }) => isBaseClear(x, y) && isBoxClear(x, y, blockPad, blockPad));
    }
    if (pool.length === 0) return false;

    const pickIdx = Math.floor(hashSeed(width, height, seed + 307) * pool.length) % pool.length;
    const center = pool[pickIdx];
    const [tx, ty] = center.axis || roadTangentAt(terrain, width, height, center.x, center.y);
    // Perpendicular channel axis across the road
    const nx = -ty;
    const ny = tx;
    const halfWaterW = minDim >= 128 ? 2.1 : 1.5;
    const shorePad = 1.2;
    const phase = hashSeed(center.x, center.y, seed + 613) * Math.PI * 2;
    const smooth01 = (v) => {
        const c = Math.max(0, Math.min(1, v));
        return c * c * (3 - 2 * c);
    };
    const lowFreqWobble = (x, y) => {
        const gx = x * 0.35;
        const gy = y * 0.35;
        const ix = Math.floor(gx);
        const iy = Math.floor(gy);
        const fx = smooth01(gx - ix);
        const fy = smooth01(gy - iy);
        const a = hashSeed(ix, iy, seed + 911);
        const b = hashSeed(ix + 1, iy, seed + 911);
        const c = hashSeed(ix, iy + 1, seed + 911);
        const d = hashSeed(ix + 1, iy + 1, seed + 911);
        const top = a + (b - a) * fx;
        const bot = c + (d - c) * fx;
        return (top + (bot - top) * fy - 0.5) * 0.9;
    };

    // Record centerline road tiles (all 4 cardinal neighbors are road/bridge) before carving
    const centerlineRoad = [];
    if (!center.axis) {
        for (let dy = -(span + 1); dy <= span + 1; dy++) {
            for (let dx = -(span + 1); dx <= span + 1; dx++) {
                const px = center.x + dx;
                const py = center.y + dy;
                if (px < 1 || px >= width - 1 || py < 1 || py >= height - 1) continue;
                const isRB = (x, y) => isRoadId(terrain[y][x]) || isBridgeId(terrain[y][x]);
                if (isRB(px, py) && isRB(px - 1, py) && isRB(px + 1, py) && isRB(px, py - 1) && isRB(px, py + 1)) {
                    centerlineRoad.push([px, py]);
                }
            }
        }
    }

    for (let dy = -span; dy <= span; dy++) {
        for (let dx = -span; dx <= span; dx++) {
            const px = center.x + dx;
            const py = center.y + dy;
            if (px < 1 || px >= width - 1 || py < 1 || py >= height - 1) continue;
            if (blocked.has(py * width + px)) continue;
            const alongChan = dx * nx + dy * ny;
            const acrossChan = dx * tx + dy * ty;
            if (Math.abs(alongChan) > halfLen) continue;
            const cur = terrain[py][px];
            const isRoadOrBridge = isRoadId(cur) || isBridgeId(cur);
            if (isRoadOrBridge) {
                // Keep all road lanes on the exact same clean perpendicular bridge span
                if (Math.abs(acrossChan) <= halfWaterW) {
                    terrain[py][px] = "bridge-1";
                }
                continue;
            }
            const meander = Math.sin(alongChan * 0.42 + phase) * 1.5 * smooth01(Math.abs(alongChan) / 2.2);
            const endTaper = Math.cos((Math.abs(alongChan) / halfLen) * (Math.PI * 0.5)) ** 0.75;
            const poolWiden = 1 + 0.25 * Math.sin(Math.min(1, Math.abs(alongChan) / 3.5) * Math.PI);
            const localHalfW = halfWaterW * endTaper * poolWiden + lowFreqWobble(px, py) * 0.55;
            const dist = Math.abs(acrossChan - meander);
            if (dist <= localHalfW) {
                terrain[py][px] = "water-1";
            } else if (dist <= localHalfW + shorePad && !isWaterId(cur)) {
                terrain[py][px] = "shore-1";
            }
        }
    }

    // Guarantee 3x3 tracked-vehicle passability across angled dry-climate bridges
    if (!center.axis) {
        for (const [px, py] of centerlineRoad) {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const nx2 = px + dx;
                    const ny2 = py + dy;
                    if (nx2 < 1 || nx2 >= width - 1 || ny2 < 1 || ny2 >= height - 1) continue;
                    if (terrain[ny2][nx2] === "water-1") {
                        terrain[ny2][nx2] = "bridge-1";
                    }
                }
            }
        }
    }

    // Eliminate isolated single water tiles left at the rim of the carved wadi
    for (let dy = -(span + 1); dy <= span + 1; dy++) {
        for (let dx = -(span + 1); dx <= span + 1; dx++) {
            const px = center.x + dx;
            const py = center.y + dy;
            if (px < 1 || px >= width - 1 || py < 1 || py >= height - 1) continue;
            if (terrain[py][px] !== "water-1") continue;
            if (terrain[py - 1][px] !== "water-1" && terrain[py + 1][px] !== "water-1"
                && terrain[py][px - 1] !== "water-1" && terrain[py][px + 1] !== "water-1") {
                terrain[py][px] = "shore-1";
            }
        }
    }

    return hasBridgeBesideWater(terrain, width, height);
}

/** A piece of road with fewer tiles than this leads nowhere, on a map of 256 tiles a side or more; on a smaller one less is enough. */
const SHORT_ROAD = 30;

/** Take away roads that lie about as scraps, because a pit, a field or the sea lies over the rest of them. */
export function dropRoadScraps(terrain, earth = "dirt-1") {
    const height = terrain.length;
    const width = terrain[0]?.length ?? 0;
    const kindAt = (i) => tileKind(terrain[Math.floor(i / width)][i % width]);
    for (const { tiles } of pieces(width, height, (i) => kindAt(i) === "road" || kindAt(i) === "bridge")) {
        if (tiles.length >= SHORT_ROAD * Math.min(1, width / 256)) continue;
        for (const i of tiles) {
            const x = i % width;
            const y = Math.floor(i / width);
            const isWet = kindAt(i) === "bridge" && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tileKind(terrain[y + dy]?.[x + dx]) === "water");
            terrain[y][x] = isWet ? "water-1" : earth;
        }
    }
}

/**
 * Connect strip mine entrances and towns to existing roads with curved 2-tile
 * spurs, and ensure skirmish maps >= 64x64 contain at least one water bridge.
 */
export function connectMapRoads(terrain, {
    startingPositions = [],
    stripMines = [],
    towns = [],
    dieselSeeps = [],
    wildHerds = [],
    blossomTrees = [],
    marineOilSeeps = [],
    bolideCraters = [],
    resources = [],
    seed = 1,
    maxSpurDistance = DEFAULT_MAX_SPUR_DIST
} = {}) {
    if (!Array.isArray(terrain) || terrain.length === 0) return { spurs: 0, ensuredBridge: false };
    const height = terrain.length;
    const width = terrain[0].length;
    const blocked = buildBlockedSet(terrain, width, height, startingPositions, stripMines, resources, {
        dieselSeeps,
        wildHerds,
        blossomTrees,
        marineOilSeeps,
        bolideCraters
    });

    const roadTiles = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (isRoadId(terrain[y][x])) roadTiles.push({ x, y });
        }
    }
    if (roadTiles.length === 0) return { spurs: 0, ensuredBridge: false };

    const targets = [];
    for (const site of stripMines || []) {
        const entrance = findMineEntrance(site, width, height);
        if (entrance) targets.push(entrance);
    }
    for (const town of towns || []) {
        if (town && Number.isFinite(town.x) && Number.isFinite(town.y)) {
            targets.push({ x: Math.round(town.x), y: Math.round(town.y) });
        }
    }

    let spurs = 0;
    for (const goal of targets) {
        let best = null;
        let bestDist = maxSpurDistance;
        for (const r of roadTiles) {
            const d = Math.hypot(r.x - goal.x, r.y - goal.y);
            if (d >= 2 && d < bestDist) {
                bestDist = d;
                best = r;
            }
        }
        if (!best) continue;
        if (carveSpur(terrain, width, height, goal, best, blocked, seed) > 0) spurs++;
    }

    // Prefer original main road tiles (3-wide) for dry-climate bridge placement
    let ensuredBridge = ensureDryClimateBridge(
        terrain,
        width,
        height,
        roadTiles,
        startingPositions || [],
        stripMines || [],
        blocked,
        seed
    );
    if (!ensuredBridge) {
        const finalRoadTiles = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (isRoadId(terrain[y][x])) finalRoadTiles.push({ x, y });
            }
        }
        ensuredBridge = ensureDryClimateBridge(
            terrain,
            width,
            height,
            finalRoadTiles,
            startingPositions || [],
            stripMines || [],
            blocked,
            seed
        );
    }
    return { spurs, ensuredBridge };
}
