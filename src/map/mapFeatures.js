/**
 * Map feature placement: diesel seeps, wild herds, and Blossom Trees (HM05).
 *
 * - Diesel seep: single level (non-pit) seep tile (`resourceType: "diesel"`)
 *   that a mobile mine unpacks on, surrounded by clear level ground (HM06).
 *   Placed further out than the starter steel/concrete strip mines (tier 2 per Q59).
 * - Wild herd: open passable grazing spot with animal count, food amount, and
 *   regrowth settings (place data only; moving herds belong to EC14).
 * - Blossom Tree: one centered at each green crystal field matching EC01's
 *   `BlossomTreeComponent` config shape; blue rich fields receive none (Q08).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { DEFAULT_TILE_SIZE } from "./TileMap.js";

export const DIESEL_SEEP_DEFAULTS = Object.freeze({
    resourceType: "diesel",
    size: 1,
    levelRadius: 1,
    amount: 220,
    value: 1100,
    regrows: false
});

export const WILD_HERD_DEFAULTS = Object.freeze({
    resourceType: "food",
    animalCount: 4,
    foodAmount: 400,
    value: 400,
    regrows: true,
    regrowRate: 1,
    radiusTiles: 2
});

export const BLOSSOM_TREE_DEFAULTS = Object.freeze({
    seedIntervalMs: 5000,
    seedAmount: 25,
    regrowBoostPerSecond: 3,
    radiusTiles: 2
});

function clampInt(val, min, max) {
    return Math.max(min, Math.min(max, Math.trunc(val)));
}

function symRound(value) {
    return Math.sign(value) * Math.round(Math.abs(value));
}

function rectsOverlap(a, b, pad = 0) {
    return !(
        a.x + a.width + pad <= b.x ||
        b.x + b.width + pad <= a.x ||
        a.y + a.height + pad <= b.y ||
        b.y + b.height + pad <= a.y
    );
}

/**
 * Create a single level (non-pit) diesel seep tile that a mobile mine unpacks
 * on, surrounded by clear level ground (HM06).
 */
export function createDieselSeep({ id, x, y, ownerPlayerId = null, amount = DIESEL_SEEP_DEFAULTS.amount }) {
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    const r = DIESEL_SEEP_DEFAULTS.levelRadius;
    return {
        id: id || `diesel-${tx}-${ty}`,
        resourceType: "diesel",
        isPit: false,
        x: tx,
        y: ty,
        width: 1,
        height: 1,
        centerX: tx,
        centerY: ty,
        seepTile: { x: tx, y: ty },
        levelArea: { x: tx - r, y: ty - r, width: r * 2 + 1, height: r * 2 + 1 },
        amount: Math.max(1, Math.trunc(amount)),
        maxAmount: Math.max(1, Math.trunc(amount)),
        value: DIESEL_SEEP_DEFAULTS.value,
        regrows: false,
        depleted: false,
        ownerPlayerId
    };
}

/** Shift a diesel seep after the map grew (LM02 / HM06). */
export function shiftDieselSeep(seep, shift) {
    return {
        ...shift.tile(seep),
        centerX: seep.centerX + shift.dx,
        centerY: seep.centerY + shift.dy,
        seepTile: seep.seepTile ? shift.tile(seep.seepTile) : { x: seep.x + shift.dx, y: seep.y + shift.dy },
        levelArea: seep.levelArea ? shift.tile(seep.levelArea) : null
    };
}

/**
 * EC13 query: check whether world tile `(tx, ty)` is a free diesel seep tile
 * for a mobile mine to unpack on.
 */
export function queryFreeDieselSeepTile(seeps = [], tx, ty, isOccupied = null) {
    const list = Array.isArray(seeps) ? seeps : (seeps ? [seeps] : []);
    for (const seep of list) {
        if (!seep) continue;
        const sx = seep.seepTile ? seep.seepTile.x : seep.x;
        const sy = seep.seepTile ? seep.seepTile.y : seep.y;
        if (sx !== tx || sy !== ty) continue;
        if (seep.depleted || seep.amount <= 0) {
            return { free: false, resourceType: "diesel", seep, reason: "depleted" };
        }
        if (typeof isOccupied === "function" && isOccupied(tx, ty, seep)) {
            return { free: false, resourceType: "diesel", seep, reason: "occupied" };
        }
        return { free: true, resourceType: "diesel", seep, amount: seep.amount, maxAmount: seep.maxAmount, reason: null };
    }
    return { free: false, resourceType: null, seep: null, reason: "not-a-seep" };
}

/** Create a wild herd data record on open passable ground. */
export function createWildHerd({
    id,
    x,
    y,
    ownerPlayerId = null,
    animalCount = WILD_HERD_DEFAULTS.animalCount,
    foodAmount = WILD_HERD_DEFAULTS.foodAmount
}) {
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    return {
        id: id || `herd-${tx}-${ty}`,
        resourceType: "food",
        x: tx,
        y: ty,
        width: 2,
        height: 2,
        animalCount: Math.max(1, Math.trunc(animalCount)),
        foodAmount: Math.max(1, Math.trunc(foodAmount)),
        maxFoodAmount: Math.max(1, Math.trunc(foodAmount)),
        value: WILD_HERD_DEFAULTS.value,
        regrows: WILD_HERD_DEFAULTS.regrows,
        regrowRate: WILD_HERD_DEFAULTS.regrowRate,
        radiusTiles: WILD_HERD_DEFAULTS.radiusTiles,
        depleted: false,
        ownerPlayerId
    };
}

/** Create a Blossom Tree record matching EC01's `BlossomTreeComponent` options. */
export function createBlossomTree({ id, x, y, fieldIndex, tileSize = DEFAULT_TILE_SIZE }) {
    return {
        id: id || `blossom-${fieldIndex}-${Math.trunc(x)}-${Math.trunc(y)}`,
        x: Math.trunc(x),
        y: Math.trunc(y),
        fieldIndex,
        variant: "green",
        seedIntervalMs: BLOSSOM_TREE_DEFAULTS.seedIntervalMs,
        seedAmount: BLOSSOM_TREE_DEFAULTS.seedAmount,
        regrowBoostPerSecond: BLOSSOM_TREE_DEFAULTS.regrowBoostPerSecond,
        radiusTiles: BLOSSOM_TREE_DEFAULTS.radiusTiles,
        tileSize
    };
}

function clearRect(terrain, rect, tile = "sand-1") {
    if (!terrain || terrain.length === 0) return;
    const h = terrain.length;
    const w = terrain[0].length;
    for (let ty = rect.y; ty < rect.y + rect.height; ty++) {
        if (ty < 0 || ty >= h) continue;
        for (let tx = rect.x; tx < rect.x + rect.width; tx++) {
            if (tx < 0 || tx >= w) continue;
            terrain[ty][tx] = tile;
        }
    }
}

function overlapsAnyResource(rect, resources, pad = 1) {
    for (const field of resources) {
        if (!Array.isArray(field)) continue;
        for (const tile of field) {
            if (
                tile.x >= rect.x - pad && tile.x < rect.x + rect.width + pad &&
                tile.y >= rect.y - pad && tile.y < rect.y + rect.height + pad
            ) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Place fair diesel seeps (tier 2), wild herds, and green-field Blossom Trees
 * clear of strip mines, crystal fields, bases, and each other (HM05).
 */
export function placeMapFeatures(terrain, startingPositions = [], options = {}) {
    const height = options.height ?? terrain.length;
    const width = options.width ?? (terrain[0]?.length || 0);
    const resources = options.resources || [];
    const stripMines = options.stripMines || [];
    const tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);

    const dieselSeeps = [];
    const wildHerds = [];
    const blossomTrees = [];
    const occupiedRects = [];

    const margin = 2;
    const maxX = Math.max(margin, width - 5);
    const maxY = Math.max(margin, height - 4);

    // Base pads around each player start (keep clear of seeps/herds)
    for (const pos of startingPositions) {
        occupiedRects.push({ x: pos.x - 2, y: pos.y - 2, width: 4, height: 4 });
    }
    for (const mine of stripMines) {
        occupiedRects.push({ x: mine.x, y: mine.y, width: mine.width, height: mine.height });
    }

    const isClear = (rect) => {
        if (rect.x < margin || rect.y < margin || rect.x + rect.width > width - margin || rect.y + rect.height > height - margin) {
            return false;
        }
        if (occupiedRects.some((r) => rectsOverlap(r, rect, 1))) return false;
        if (overlapsAnyResource(rect, resources, 1)) return false;
        return true;
    };

    const findFreeSpot = (idealX, idealY, w, h) => {
        const bx = clampInt(idealX, margin, Math.max(margin, width - w - margin));
        const by = clampInt(idealY, margin, Math.max(margin, height - h - margin));
        for (let r = 0; r <= 18; r++) {
            for (let oy = -r; oy <= r; oy++) {
                for (let ox = -r; ox <= r; ox++) {
                    if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
                    const cx = clampInt(bx + ox, margin, maxX);
                    const cy = clampInt(by + oy, margin, maxY);
                    const rect = { x: cx, y: cy, width: w, height: h };
                    if (isClear(rect)) return { x: cx, y: cy };
                }
            }
        }
        return { x: bx, y: by };
    };

    // Starter steel/concrete mines sit around 8..13 tiles from start; put diesel further out (tier 2)
    const starterMineDist = Math.max(8, Math.min(13, Math.floor(Math.min(width, height) * 0.24)));
    const dieselDist = starterMineDist + 4;
    const herdDist = Math.max(5, Math.min(8, starterMineDist - 2));

    for (const pos of startingPositions) {
        const pid = pos.playerId ?? pos.id ?? 0;
        const baseAngle = Math.atan2(pos.y - centerY, pos.x - centerX);

        // 1. Diesel seep (single tile centered inside a 3x3 level clearing)
        const dAngle = baseAngle + Math.PI * 0.35;
        const dIdealX = pos.x + symRound(Math.cos(dAngle) * dieselDist) - 1;
        const dIdealY = pos.y + symRound(Math.sin(dAngle) * dieselDist) - 1;
        const dPos = findFreeSpot(dIdealX, dIdealY, 3, 3);
        const seep = createDieselSeep({ id: `diesel-p${pid}`, x: dPos.x + 1, y: dPos.y + 1, ownerPlayerId: pid });
        dieselSeeps.push(seep);
        occupiedRects.push({ x: dPos.x, y: dPos.y, width: 3, height: 3 });
        clearRect(terrain, { x: dPos.x, y: dPos.y, width: 3, height: 3 }, "sand-1");

        // 2. Wild herd (2x2 open passable grazing spot)
        const hAngle = baseAngle - Math.PI * 0.35;
        const hIdealX = pos.x + symRound(Math.cos(hAngle) * herdDist) - 1;
        const hIdealY = pos.y + symRound(Math.sin(hAngle) * herdDist) - 1;
        const hPos = findFreeSpot(hIdealX, hIdealY, 2, 2);
        const herd = createWildHerd({ id: `herd-p${pid}`, x: hPos.x, y: hPos.y, ownerPlayerId: pid });
        wildHerds.push(herd);
        occupiedRects.push({ x: hPos.x, y: hPos.y, width: 2, height: 2 });
        clearRect(terrain, { x: hPos.x - 1, y: hPos.y - 1, width: 4, height: 4 }, "sand-1");
    }

    // 3. One Blossom Tree at every green crystal field (never on blue rich fields)
    for (let i = 0; i < resources.length; i++) {
        const field = resources[i];
        if (!Array.isArray(field) || field.length === 0) continue;
        const isGreen = field.some((t) => t && t.type === "green");
        const isBlue = field.some((t) => t && t.type === "blue");
        if (!isGreen || isBlue) continue;
        // Center tile is the first tile in our symmetric diamond generator
        const anchor = field[0];
        blossomTrees.push(createBlossomTree({
            id: `blossom-f${i}`,
            x: anchor.x,
            y: anchor.y,
            fieldIndex: i,
            tileSize
        }));
    }

    return { dieselSeeps, wildHerds, blossomTrees };
}

/** Check whether any diesel seep or wild herd overlaps a strip mine, crystal field, or another feature. */
export function checkFeatureOverlaps({ dieselSeeps = [], wildHerds = [], stripMines = [], resources = [] }) {
    const issues = [];
    const boxes = [];
    for (const s of dieselSeeps) {
        const area = s.levelArea || { x: s.x - 1, y: s.y - 1, width: 3, height: 3 };
        boxes.push({ id: s.id, x: area.x, y: area.y, width: area.width, height: area.height });
    }
    for (const h of wildHerds) {
        boxes.push({ id: h.id, x: h.x, y: h.y, width: h.width, height: h.height });
    }
    for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i];
        for (let j = i + 1; j < boxes.length; j++) {
            if (rectsOverlap(a, boxes[j], 0)) {
                issues.push(`${a.id} overlaps ${boxes[j].id}`);
            }
        }
        for (const mine of stripMines) {
            if (rectsOverlap(a, mine, 0)) {
                issues.push(`${a.id} overlaps strip mine ${mine.id}`);
            }
        }
        if (overlapsAnyResource(a, resources, 0)) {
            issues.push(`${a.id} overlaps crystal field`);
        }
    }
    return issues;
}

/** Local bounding-box ground BFS reachability between two tile coordinates. */
export function isTileReachableByGround(terrain, fromPos, toPos, pad = 32) {
    if (!terrain || terrain.length === 0) return false;
    const height = terrain.length;
    const width = terrain[0].length;
    const walkable = (x, y) => {
        if (x < 0 || x >= width || y < 0 || y >= height) return false;
        const tile = terrain[y][x];
        if (!tile) return false;
        return !tile.startsWith("water-") && !tile.startsWith("rock-") && !tile.startsWith("tree-");
    };
    const sx = clampInt(fromPos.x, 0, width - 1);
    const sy = clampInt(fromPos.y, 0, height - 1);
    const tx = clampInt(toPos.x, 0, width - 1);
    const ty = clampInt(toPos.y, 0, height - 1);
    if (!walkable(tx, ty)) return false;

    const minX = Math.max(0, Math.min(sx, tx) - pad);
    const maxX = Math.min(width - 1, Math.max(sx, tx) + pad);
    const minY = Math.max(0, Math.min(sy, ty) - pad);
    const maxY = Math.min(height - 1, Math.max(sy, ty) + pad);
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;

    const visited = new Uint8Array(bw * bh);
    const queue = [[sx, sy]];
    visited[(sy - minY) * bw + (sx - minX)] = 1;
    let head = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length) {
        const [cx, cy] = queue[head++];
        if (cx === tx && cy === ty) return true;
        for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
            const idx = (ny - minY) * bw + (nx - minX);
            if (visited[idx] || !walkable(nx, ny)) continue;
            visited[idx] = 1;
            queue.push([nx, ny]);
        }
    }
    return false;
}

/** Compute per-player diesel and food fairness (<= tolerancePct). */
export function computeMapFeatureFairness({ dieselSeeps = [], wildHerds = [] }, startingPositions = [], tolerancePct = 5) {
    const calc = (items) => {
        const vals = startingPositions.map((pos) => {
            const pid = pos.playerId ?? pos.id ?? 0;
            return items.filter((it) => it.ownerPlayerId === pid).reduce((sum, it) => sum + (it.value || 0), 0);
        });
        const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        const maxDiffPct = avg > 0 ? ((Math.max(...vals) - Math.min(...vals)) / avg) * 100 : 0;
        return { values: vals, average: avg, maxDiffPct, ok: vals.every((v) => v > 0) && maxDiffPct <= tolerancePct };
    };
    const diesel = calc(dieselSeeps);
    const food = calc(wildHerds);
    return { diesel, food, fair: diesel.ok && food.ok };
}
