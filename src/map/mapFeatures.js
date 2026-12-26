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

export const MARINE_OIL_SEEP_DEFAULTS = Object.freeze({
    resourceType: "diesel",
    isMarine: true,
    width: 4,
    height: 4,
    amount: 360,
    value: 1800,
    heliumMultiplier: 2,
    regrows: false,
    baySize: 11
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

/**
 * Create a rich offshore Marine Oil Seep (~4x4 tiles, 2x helium bonus per Q68)
 * inside a navigable coastal bay or deep lake.
 */
export function createMarineOilSeep({
    id,
    x,
    y,
    width = MARINE_OIL_SEEP_DEFAULTS.width,
    height = MARINE_OIL_SEEP_DEFAULTS.height,
    waterBody = null,
    shoreLanding = null,
    ownerPlayerId = null,
    amount = MARINE_OIL_SEEP_DEFAULTS.amount,
    heliumMultiplier = MARINE_OIL_SEEP_DEFAULTS.heliumMultiplier,
    discovered = true
}) {
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    const w = Math.max(1, Math.trunc(width));
    const h = Math.max(1, Math.trunc(height));
    const amt = Math.max(1, Math.trunc(amount));
    return {
        id: id || `marine-oil-${tx}-${ty}`,
        resourceType: "diesel",
        isMarine: true,
        isPit: false,
        x: tx,
        y: ty,
        width: w,
        height: h,
        centerX: tx + Math.floor(w / 2),
        centerY: ty + Math.floor(h / 2),
        waterBody: waterBody ? { ...waterBody } : null,
        shoreLanding: shoreLanding ? { ...shoreLanding } : null,
        amount: amt,
        maxAmount: amt,
        value: MARINE_OIL_SEEP_DEFAULTS.value,
        heliumMultiplier,
        regrows: false,
        depleted: false,
        discovered: discovered !== false,
        ownerPlayerId
    };
}

/** Shift a Marine Oil Seep after the map grew (LM02 / HM08). */
export function shiftMarineOilSeep(seep, shift) {
    return {
        ...shift.tile(seep),
        centerX: seep.centerX + shift.dx,
        centerY: seep.centerY + shift.dy,
        waterBody: seep.waterBody ? shift.tile(seep.waterBody) : null,
        shoreLanding: seep.shoreLanding ? shift.tile(seep.shoreLanding) : null
    };
}

/**
 * EC13 / Q68 query: check whether world tile `(tx, ty)` lies inside a free
 * offshore Marine Oil Seep for an amphibious Hover-Barge Rig.
 */
export function queryFreeMarineOilSeepTile(seeps = [], tx, ty, isOccupied = null) {
    const list = Array.isArray(seeps) ? seeps : (seeps ? [seeps] : []);
    for (const seep of list) {
        if (!seep) continue;
        if (tx < seep.x || tx >= seep.x + seep.width || ty < seep.y || ty >= seep.y + seep.height) {
            continue;
        }
        if (seep.depleted || seep.amount <= 0) {
            return {
                free: false,
                resourceType: "diesel",
                isMarine: true,
                seep,
                reason: "depleted"
            };
        }
        if (typeof isOccupied === "function" && isOccupied(tx, ty, seep)) {
            return {
                free: false,
                resourceType: "diesel",
                isMarine: true,
                seep,
                reason: "occupied"
            };
        }
        return {
            free: true,
            resourceType: "diesel",
            isMarine: true,
            seep,
            amount: seep.amount,
            maxAmount: seep.maxAmount,
            heliumMultiplier: seep.heliumMultiplier,
            reason: null
        };
    }
    return { free: false, resourceType: null, isMarine: false, seep: null, reason: "not-a-seep" };
}

/**
 * Carve symmetric navigable coastal bays/deep lakes and place one fair 4x4
 * Marine Oil Seep per player start without blocking >=3-wide land routes (HM08).
 */
export function placeMarineOilSeeps(terrain, startingPositions = [], options = {}) {
    const height = options.height ?? terrain.length;
    const width = options.width ?? (terrain[0]?.length || 0);
    const resources = options.resources || [];
    const occupiedRects = options.occupiedRects ? [...options.occupiedRects] : [];
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const minDim = Math.min(width, height);
    if (minDim < 20 || startingPositions.length === 0) return [];

    // Odd bay size ensures exact vertical symmetry under y -> size - y
    const baySize = Math.min(MARINE_OIL_SEEP_DEFAULTS.baySize, Math.max(9, Math.floor(minDim * 0.14) | 1));
    const half = Math.floor(baySize / 2);
    const seepW = MARINE_OIL_SEEP_DEFAULTS.width;
    const seepH = MARINE_OIL_SEEP_DEFAULTS.height;
    const seepOffsetX = Math.floor((baySize - seepW) / 2);
    const seepOffsetY = Math.floor((baySize - seepH) / 2);
    const margin = 2;
    const maxBx = Math.max(margin, width - baySize - margin);
    const maxBy = Math.max(margin, height - baySize - margin);
    const waterR2 = 4.3 * 4.3;
    const shoreR2 = 5.4 * 5.4;

    const isClear = (rect) => {
        if (rect.x < margin || rect.y < margin || rect.x + rect.width > width - margin || rect.y + rect.height > height - margin) {
            return false;
        }
        if (occupiedRects.some((r) => rectsOverlap(r, rect, 1))) return false;
        if (overlapsAnyResource(rect, resources, 1)) return false;
        return true;
    };

    const marineOilSeeps = [];

    for (const pos of startingPositions) {
        const pid = pos.playerId ?? pos.id ?? 0;
        const baseAngle = Math.atan2(pos.y - centerY, pos.x - centerX);
        const startRadius = Math.hypot(pos.x - centerX, pos.y - centerY);
        const bayRadius = Math.min(Math.floor(minDim / 2) - half - margin - 2, Math.round(startRadius) + 22);

        const idealCx = centerX + symRound(Math.cos(baseAngle) * bayRadius);
        const idealCy = centerY + symRound(Math.sin(baseAngle) * bayRadius);
        const bx0 = clampInt(idealCx - half, margin, maxBx);
        const by0 = clampInt(idealCy - half, margin, maxBy);

        let bx = bx0;
        let by = by0;
        let found = false;
        for (let r = 0; r <= 36 && !found; r++) {
            for (let oy = -r; oy <= r && !found; oy++) {
                for (let ox = -r; ox <= r && !found; ox++) {
                    if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
                    const cx = clampInt(bx0 + ox, margin, maxBx);
                    const cy = clampInt(by0 + oy, margin, maxBy);
                    const cand = { x: cx, y: cy, width: baySize, height: baySize };
                    if (isClear(cand)) {
                        bx = cx;
                        by = cy;
                        found = true;
                    }
                }
            }
        }

        const bayCx = bx + half;

        // Carve symmetric oval navigable bay (water core surrounded by shore rim)
        let shoreLanding = { x: bayCx, y: by };
        let bestDist = Infinity;
        for (let ly = 0; ly < baySize; ly++) {
            for (let lx = 0; lx < baySize; lx++) {
                const tx = bx + lx;
                const ty = by + ly;
                const dx = lx - half;
                const dy = ly - half;
                const d2 = dx * dx + dy * dy;
                const inSeepCore = lx >= seepOffsetX && lx < seepOffsetX + seepW && ly >= seepOffsetY && ly < seepOffsetY + seepH;
                if (inSeepCore || d2 <= waterR2) {
                    terrain[ty][tx] = "water-1";
                } else if (d2 <= shoreR2) {
                    terrain[ty][tx] = "shore-1";
                    const dStart = Math.hypot(tx - pos.x, ty - pos.y);
                    if (dStart < bestDist) {
                        bestDist = dStart;
                        shoreLanding = { x: tx, y: ty };
                    }
                }
            }
        }

        // Clear a 3x3 shore apron facing the player base so amphibious rigs deploy cleanly
        const apronDirX = Math.sign(pos.x - shoreLanding.x);
        const apronDirY = Math.sign(pos.y - shoreLanding.y);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const ax = shoreLanding.x + apronDirX + dx;
                const ay = shoreLanding.y + apronDirY + dy;
                if (ax < 0 || ax >= width || ay < 0 || ay >= height) continue;
                const t = terrain[ay][ax];
                if (t && (t.startsWith("rock-") || t.startsWith("tree-"))) {
                    terrain[ay][ax] = "sand-1";
                }
            }
        }

        // Guarantee clear rock/tree-free straight approach path from shoreLanding to player start
        const steps = Math.max(1, Math.ceil(Math.hypot(pos.x - shoreLanding.x, pos.y - shoreLanding.y)));
        for (let s = 0; s <= steps; s++) {
            const px = Math.round(shoreLanding.x + ((pos.x - shoreLanding.x) * s) / steps);
            const py = Math.round(shoreLanding.y + ((pos.y - shoreLanding.y) * s) / steps);
            for (let oy = -1; oy <= 1; oy++) {
                for (let ox = -1; ox <= 1; ox++) {
                    const ax = px + ox;
                    const ay = py + oy;
                    if (ax < 0 || ax >= width || ay < 0 || ay >= height) continue;
                    const t = terrain[ay][ax];
                    if (t && (t.startsWith("rock-") || t.startsWith("tree-"))) {
                        terrain[ay][ax] = "sand-1";
                    }
                }
            }
        }

        const waterBody = { x: bx, y: by, width: baySize, height: baySize };
        const seep = createMarineOilSeep({
            id: `marine-oil-p${pid}`,
            x: bx + seepOffsetX,
            y: by + seepOffsetY,
            width: seepW,
            height: seepH,
            waterBody,
            shoreLanding,
            ownerPlayerId: pid,
            discovered: true
        });
        marineOilSeeps.push(seep);
        occupiedRects.push(waterBody);
    }

    return marineOilSeeps;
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

    // 4. Navigable offshore coastal bays & Marine Oil Seeps (HM08)
    const marineOilSeeps = options.placeMarineSeeps !== false
        ? placeMarineOilSeeps(terrain, startingPositions, {
            width,
            height,
            resources,
            occupiedRects
        })
        : [];

    return { dieselSeeps, wildHerds, blossomTrees, marineOilSeeps };
}

/** Check whether any diesel seep, wild herd, or marine oil seep overlaps a strip mine, crystal field, or another feature. */
export function checkFeatureOverlaps({
    dieselSeeps = [],
    wildHerds = [],
    marineOilSeeps = [],
    stripMines = [],
    resources = []
}) {
    const issues = [];
    const boxes = [];
    for (const s of dieselSeeps) {
        const area = s.levelArea || { x: s.x - 1, y: s.y - 1, width: 3, height: 3 };
        boxes.push({ id: s.id, x: area.x, y: area.y, width: area.width, height: area.height });
    }
    for (const h of wildHerds) {
        boxes.push({ id: h.id, x: h.x, y: h.y, width: h.width, height: h.height });
    }
    for (const m of marineOilSeeps) {
        const wb = m.waterBody || { x: m.x, y: m.y, width: m.width, height: m.height };
        boxes.push({ id: m.id, x: wb.x, y: wb.y, width: wb.width, height: wb.height });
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

/**
 * Verify amphibious reachability from a player start shore to a Marine Oil Seep:
 *  1. Every tile of the seep footprint sits in `water-*`.
 *  2. Its `shoreLanding` (or bay rim) is reachable by ground from `startPos`.
 *  3. Amphibious BFS across `water-*` / `shore-*` reaches `(seep.centerX, seep.centerY)`.
 */
export function isMarineSeepAmphibiouslyReachable(terrain, startPos, seep, pad = 48) {
    if (!terrain || terrain.length === 0 || !seep || !startPos) return false;
    const height = terrain.length;
    const width = terrain[0].length;

    for (let y = seep.y; y < seep.y + seep.height; y++) {
        if (y < 0 || y >= height) return false;
        for (let x = seep.x; x < seep.x + seep.width; x++) {
            if (x < 0 || x >= width) return false;
            const tile = terrain[y][x];
            if (!tile || !tile.startsWith("water-")) return false;
        }
    }

    const landing = seep.shoreLanding || { x: seep.x - 1, y: seep.centerY };
    if (!isTileReachableByGround(terrain, startPos, landing, pad)) return false;

    const amphibious = (x, y) => {
        if (x < 0 || x >= width || y < 0 || y >= height) return false;
        const t = terrain[y][x];
        return Boolean(t && (t.startsWith("water-") || t.startsWith("shore-")));
    };

    const sx = clampInt(landing.x, 0, width - 1);
    const sy = clampInt(landing.y, 0, height - 1);
    const tx = clampInt(seep.centerX, 0, width - 1);
    const ty = clampInt(seep.centerY, 0, height - 1);
    if (!amphibious(sx, sy) || !amphibious(tx, ty)) return false;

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
            if (visited[idx] || !amphibious(nx, ny)) continue;
            visited[idx] = 1;
            queue.push([nx, ny]);
        }
    }
    return false;
}

/** Compute per-player diesel, food, and marine oil fairness (<= tolerancePct). */
export function computeMapFeatureFairness({ dieselSeeps = [], wildHerds = [], marineOilSeeps = [] }, startingPositions = [], tolerancePct = 5) {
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
    const marine = marineOilSeeps.length > 0
        ? calc(marineOilSeeps)
        : { values: [], average: 0, maxDiffPct: 0, ok: true };
    return { diesel, food, marine, fair: diesel.ok && food.ok && marine.ok };
}
