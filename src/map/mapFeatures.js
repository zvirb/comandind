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

import { facingAngle } from "./stripMines.js";
import { DEFAULT_TILE_SIZE } from "./TileMap.js";

export const DIESEL_SEEP_DEFAULTS = Object.freeze({
    resourceType: "diesel",
    size: 1,
    levelRadius: 1,
    amount: 220,
    value: 1100,
    regrows: false
});

export const DEFAULT_SEEP_MINING_RULES = Object.freeze({
    digRate: 90,
    referenceSeepAmount: 220,
    minRichness: 0.45,
    maxRichness: 2.5
});

/** Convert an oil seep's richness amount into output per minute around `rules.digRate` (90). */
export function computeSeepYieldPerMinute(amount, rules = DEFAULT_SEEP_MINING_RULES) {
    const base = Number(rules?.digRate) > 0 ? Number(rules.digRate) : DEFAULT_SEEP_MINING_RULES.digRate;
    const ref = Number(rules?.referenceSeepAmount) > 0 ? Number(rules.referenceSeepAmount) : DEFAULT_SEEP_MINING_RULES.referenceSeepAmount;
    const minR = Number.isFinite(rules?.minRichness) ? rules.minRichness : DEFAULT_SEEP_MINING_RULES.minRichness;
    const maxR = Number.isFinite(rules?.maxRichness) ? rules.maxRichness : DEFAULT_SEEP_MINING_RULES.maxRichness;
    const richness = Math.max(minR, Math.min(maxR, Math.max(0, Number(amount) || 0) / ref));
    return Math.max(1, Math.round(base * richness));
}

/** Effective diesel yield per minute for a land or marine oil seep (EC23). */
export function getOilSeepYieldPerMinute(seep, rules = DEFAULT_SEEP_MINING_RULES) {
    if (!seep) return 0;
    if (Number.isFinite(seep.yieldPerMinute) && seep.yieldPerMinute > 0 && rules === DEFAULT_SEEP_MINING_RULES) {
        return Math.max(1, Math.round(seep.yieldPerMinute));
    }
    const amt = Math.max(Number(seep.maxAmount) || 0, Number(seep.amount) || 0);
    if (amt <= 0 && Number.isFinite(seep.yieldPerMinute) && seep.yieldPerMinute > 0) {
        return Math.max(1, Math.round(seep.yieldPerMinute));
    }
    return computeSeepYieldPerMinute(amt, rules);
}

/**
 * Pump up to `requestedAmount` from a land or marine oil seep.
 * Endless seeps (EC23 default) take nothing away and heal legacy depletion flags.
 * Scripted `finite: true` seeps deduct down to 0 and mark `depleted: true`.
 */
export function pumpOilSeep(seep, requestedAmount) {
    if (!seep || requestedAmount <= 0) {
        return { pumped: 0, remaining: Math.max(0, seep?.amount ?? 0), depleted: false };
    }
    if (seep.finite !== true) {
        seep.depleted = false;
        if (!(seep.amount > 0)) seep.amount = Math.max(1, seep.maxAmount || DIESEL_SEEP_DEFAULTS.amount);
        return { pumped: requestedAmount, remaining: seep.amount, depleted: false };
    }
    if (seep.depleted || seep.amount <= 0) {
        return { pumped: 0, remaining: 0, depleted: true };
    }
    const pumped = Math.min(seep.amount, requestedAmount);
    seep.amount -= pumped;
    if (seep.amount <= 0) {
        seep.amount = 0;
        seep.depleted = true;
    }
    return { pumped, remaining: seep.amount, depleted: Boolean(seep.depleted) };
}

export const WILD_HERD_DEFAULTS = Object.freeze({
    resourceType: "food",
    animalCount: 6,
    foodAmount: 600,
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

export const BOLIDE_CRATER_DEFAULTS = Object.freeze({
    resourceType: "crystal",
    floorRadius: 4.5,
    rimOuterRadius: 6.6,
    rimElevation: 1,
    anomalyRadiusTiles: 5,
    starterClearanceTiles: 16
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
 * Create a single level (non-pit) diesel seep tile that an oil rig unpacks on,
 * surrounded by clear level ground (HM06, EC23). Endless by default unless `finite: true`.
 */
export function createDieselSeep({
    id,
    x,
    y,
    ownerPlayerId = null,
    amount = DIESEL_SEEP_DEFAULTS.amount,
    finite = false,
    yieldPerMinute = null
}) {
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    const r = DIESEL_SEEP_DEFAULTS.levelRadius;
    const amt = Math.max(1, Math.trunc(amount));
    const ypm = Number.isFinite(yieldPerMinute) && yieldPerMinute > 0
        ? Math.max(1, Math.round(yieldPerMinute))
        : computeSeepYieldPerMinute(amt);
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
        amount: amt,
        maxAmount: amt,
        yieldPerMinute: ypm,
        value: DIESEL_SEEP_DEFAULTS.value,
        regrows: false,
        finite: Boolean(finite),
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
 * EC13 / EC23 query: check whether world tile `(tx, ty)` is a free diesel seep tile.
 */
export function queryFreeDieselSeepTile(seeps = [], tx, ty, isOccupied = null) {
    const list = Array.isArray(seeps) ? seeps : (seeps ? [seeps] : []);
    for (const seep of list) {
        if (!seep) continue;
        const sx = seep.seepTile ? seep.seepTile.x : seep.x;
        const sy = seep.seepTile ? seep.seepTile.y : seep.y;
        if (sx !== tx || sy !== ty) continue;
        const finite = seep.finite === true;
        if (finite && (seep.depleted || seep.amount <= 0)) {
            return { free: false, resourceType: "diesel", seep, reason: "depleted" };
        }
        if (typeof isOccupied === "function" && isOccupied(tx, ty, seep)) {
            return { free: false, resourceType: "diesel", seep, reason: "occupied" };
        }
        return {
            free: true,
            resourceType: "diesel",
            seep,
            amount: seep.amount,
            maxAmount: seep.maxAmount,
            yieldPerMinute: getOilSeepYieldPerMinute(seep),
            finite,
            reason: null
        };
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
export function createBlossomTree({ id, x, y, fieldIndex, tileSize = DEFAULT_TILE_SIZE, spreadTiles = 0, seed = 0 }) {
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
        ...(spreadTiles > 0 ? { spreadTiles, seed } : {}), // the crystal grows along its seam (EC83)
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
    discovered = true,
    finite = false,
    yieldPerMinute = null
}) {
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    const w = Math.max(1, Math.trunc(width));
    const h = Math.max(1, Math.trunc(height));
    const amt = Math.max(1, Math.trunc(amount));
    const ypm = Number.isFinite(yieldPerMinute) && yieldPerMinute > 0
        ? Math.max(1, Math.round(yieldPerMinute))
        : computeSeepYieldPerMinute(amt);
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
        yieldPerMinute: ypm,
        value: MARINE_OIL_SEEP_DEFAULTS.value,
        heliumMultiplier,
        regrows: false,
        finite: Boolean(finite),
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
        const finite = seep.finite === true;
        if (finite && (seep.depleted || seep.amount <= 0)) {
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
            yieldPerMinute: getOilSeepYieldPerMinute(seep),
            finite,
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
    const compactBay = minDim < 96;
    const baySize = compactBay
        ? 7
        : Math.min(MARINE_OIL_SEEP_DEFAULTS.baySize, Math.max(9, Math.floor(minDim * 0.14) | 1));
    const half = Math.floor(baySize / 2);
    const seepW = MARINE_OIL_SEEP_DEFAULTS.width;
    const seepH = MARINE_OIL_SEEP_DEFAULTS.height;
    const seepOffsetX = Math.floor((baySize - seepW) / 2);
    const seepOffsetY = Math.floor((baySize - seepH) / 2);
    const margin = 2;
    const maxBx = Math.max(margin, width - baySize - margin);
    const maxBy = Math.max(margin, height - baySize - margin);
    const waterR2 = compactBay ? 2.4 * 2.4 : 4.3 * 4.3;
    const shoreR2 = compactBay ? 3.4 * 3.4 : 5.4 * 5.4;
    const startPad = minDim < 56 ? 3 : (minDim < 96 ? 5 : 7);
    const startRects = startingPositions.map((p) => ({
        x: p.x - startPad,
        y: p.y - startPad,
        width: startPad * 2 + 1,
        height: startPad * 2 + 1
    }));

    const avoidRoads = Boolean(options.avoidRoads);
    const minStartDist = Number.isFinite(options.minStartDist) && options.minStartDist > 0 ? options.minStartDist : 0;
    const targetStartDist = Number.isFinite(options.targetStartDist) && options.targetStartDist > 0 ? options.targetStartDist : 22;
    const overlapsRoadTile = (rect, pad = 0) => {
        if (!avoidRoads || !Array.isArray(terrain) || terrain.length === 0) return false;
        const y0 = Math.max(0, rect.y - pad);
        const y1 = Math.min(height - 1, rect.y + rect.height - 1 + pad);
        const x0 = Math.max(0, rect.x - pad);
        const x1 = Math.min(width - 1, rect.x + rect.width - 1 + pad);
        for (let ty = y0; ty <= y1; ty++) {
            const row = terrain[ty];
            if (!row) continue;
            for (let tx = x0; tx <= x1; tx++) {
                const t = row[tx];
                if (typeof t === "string" && (t.startsWith("road-") || t.startsWith("bridge-"))) {
                    return true;
                }
            }
        }
        return false;
    };

    const isClear = (rect, pad = 1, rejectRoads = false) => {
        if (rect.x < margin || rect.y < margin || rect.x + rect.width > width - margin || rect.y + rect.height > height - margin) {
            return false;
        }
        if (startRects.some((r) => rectsOverlap(r, rect, 1))) return false;
        if (occupiedRects.some((r) => rectsOverlap(r, rect, pad))) return false;
        if (overlapsAnyResource(rect, resources, pad)) return false;
        if (rejectRoads && overlapsRoadTile(rect, 1)) return false;
        return true;
    };

    const marineOilSeeps = [];
    const maxSearch = Math.max(width, height);
    const roadPasses = avoidRoads ? [true, false] : [false];

    for (const pos of startingPositions) {
        const pid = pos.playerId ?? pos.id ?? 0;
        const baseAngle = Math.atan2(pos.y - centerY, pos.x - centerX);
        const startRadius = Math.hypot(pos.x - centerX, pos.y - centerY);
        const bayRadius = Math.min(Math.floor(minDim / 2) - half - margin - 2, Math.round(startRadius) + targetStartDist);

        const idealCx = centerX + symRound(Math.cos(baseAngle) * bayRadius);
        const idealCy = centerY + symRound(Math.sin(baseAngle) * bayRadius);
        const bx0 = clampInt(idealCx - half, margin, maxBx);
        const by0 = clampInt(idealCy - half, margin, maxBy);

        let bx = bx0;
        let by = by0;
        let found = false;
        for (const rejectRoads of roadPasses) {
            for (const pad of [1, 0]) {
                for (let r = 0; r <= maxSearch && !found; r++) {
                    let best = null;
                    let bestStartDistErr = Infinity;
                    let bestCenterDist = Infinity;
                    for (let oy = -r; oy <= r; oy++) {
                        for (let ox = -r; ox <= r; ox++) {
                            if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
                            const cx = clampInt(bx0 + ox, margin, maxBx);
                            const cy = clampInt(by0 + oy, margin, maxBy);
                            const distFromStart = Math.hypot(cx + half - pos.x, cy + half - pos.y);
                            if (minStartDist > 0 && distFromStart < minStartDist) continue;
                            const cand = { x: cx, y: cy, width: baySize, height: baySize };
                            if (!isClear(cand, pad, rejectRoads)) continue;
                            if (!avoidRoads) {
                                best = { x: cx, y: cy };
                                break;
                            }
                            const startDistErr = Math.abs(distFromStart - targetStartDist);
                            const centerDist = Math.hypot(cx + half - centerX, cy + half - centerY);
                            if (
                                startDistErr < bestStartDistErr - 1e-6
                                || (Math.abs(startDistErr - bestStartDistErr) <= 1e-6 && centerDist < bestCenterDist - 1e-6)
                            ) {
                                bestStartDistErr = startDistErr;
                                bestCenterDist = centerDist;
                                best = { x: cx, y: cy };
                            }
                        }
                        if (best && !avoidRoads) break;
                    }
                    if (best) {
                        bx = best.x;
                        by = best.y;
                        found = true;
                    }
                }
                if (found) break;
            }
            if (found) break;
        }
        if (!found) continue;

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
 * Create a 4-way symmetric bolide impact crater record centered at `(centerX, centerY)`
 * with a level floor, 3-tile-wide cardinal vehicle breaches, ramped rim shoulders,
 * and raised limestone/basalt rim firing positions (M17).
 */
export function createBolideCrater({
    id,
    centerX,
    centerY,
    fieldIndex = -1,
    coreValue = 0,
    coreAmount = 0,
    coreTileCount = 0,
    floorRadius = BOLIDE_CRATER_DEFAULTS.floorRadius,
    rimOuterRadius = BOLIDE_CRATER_DEFAULTS.rimOuterRadius,
    rimElevation = BOLIDE_CRATER_DEFAULTS.rimElevation,
    anomalyRadiusTiles = BOLIDE_CRATER_DEFAULTS.anomalyRadiusTiles,
    rimMaterial = "limestone",
    ownerPlayerId = null,
    contested = false
}) {
    const cx = Math.trunc(centerX);
    const cy = Math.trunc(centerY);
    const half = Math.ceil(rimOuterRadius);
    const floorTiles = [];
    const breachTiles = [];
    const rampTiles = [];
    const rimTiles = [];

    for (let oy = -half; oy <= half; oy++) {
        for (let ox = -half; ox <= half; ox++) {
            const d = Math.hypot(ox, oy);
            if (d <= floorRadius) {
                floorTiles.push({ x: cx + ox, y: cy + oy });
            } else if (d <= rimOuterRadius) {
                const ax = Math.abs(ox);
                const ay = Math.abs(oy);
                if (ax <= 1 || ay <= 1) {
                    breachTiles.push({ x: cx + ox, y: cy + oy });
                } else if (ax === 2 || ay === 2) {
                    rampTiles.push({ x: cx + ox, y: cy + oy });
                } else {
                    rimTiles.push({ x: cx + ox, y: cy + oy, elevation: rimElevation });
                }
            }
        }
    }

    return {
        id: id || `bolide-${cx}-${cy}`,
        resourceType: "crystal",
        x: cx - half,
        y: cy - half,
        width: half * 2 + 1,
        height: half * 2 + 1,
        centerX: cx,
        centerY: cy,
        fieldIndex,
        coreValue,
        coreAmount,
        coreTileCount,
        floorRadius,
        rimOuterRadius,
        rimElevation,
        anomalyRadiusTiles,
        rimMaterial,
        ownerPlayerId,
        contested: Boolean(contested),
        regrows: false,
        floorTiles,
        rimTiles,
        rampTiles,
        breachTiles
    };
}

/** Shift a bolide crater record after the map grew (LM02 / M17). */
export function shiftBolideCrater(crater, shift) {
    return {
        ...shift.tile(crater),
        centerX: crater.centerX + shift.dx,
        centerY: crater.centerY + shift.dy,
        floorTiles: Array.isArray(crater.floorTiles) ? crater.floorTiles.map((t) => shift.tile(t)) : [],
        rimTiles: Array.isArray(crater.rimTiles) ? crater.rimTiles.map((t) => ({ ...shift.tile(t), elevation: t.elevation })) : [],
        rampTiles: Array.isArray(crater.rampTiles) ? crater.rampTiles.map((t) => shift.tile(t)) : [],
        breachTiles: Array.isArray(crater.breachTiles) ? crater.breachTiles.map((t) => shift.tile(t)) : []
    };
}

function overlapsOtherResource(rect, resources, skipFieldIndex, pad = 0) {
    for (let i = 0; i < resources.length; i++) {
        if (i === skipFieldIndex) continue;
        const field = resources[i];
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
 * Sculpt symmetric bolide impact basins around rich non-regrowing blue
 * Cherenkovite deposits, clear of starter bases, strip mines, and other fields (M17).
 */
export function placeBolideCraters(terrain, resources = [], startingPositions = [], options = {}) {
    if (!Array.isArray(resources) || resources.length === 0) return [];
    const height = options.height ?? (terrain?.length || 0);
    const width = options.width ?? (terrain?.[0]?.length || 0);
    const stripMines = options.stripMines || [];
    const climate = options.climate || options.biome || "temperate";
    const isWinter = climate === "winter" || climate === "arctic";
    const isDesert = climate === "desert";
    const rimMaterial = isWinter ? "basalt" : "limestone";
    const rimTile = isDesert ? "dirt-5" : isWinter ? "sand-8" : "dirt-1";
    const floorTile = isDesert ? "sand-5" : isWinter ? "sand-7" : "dirt-1";
    const compact = Math.min(width, height) < 64;
    const floorRadius = compact ? 3.2 : BOLIDE_CRATER_DEFAULTS.floorRadius;
    const rimOuterRadius = compact ? 4.6 : BOLIDE_CRATER_DEFAULTS.rimOuterRadius;
    const rimElevation = BOLIDE_CRATER_DEFAULTS.rimElevation;
    const anomalyRadiusTiles = options.anomalyRadiusTiles ?? (compact ? 3.6 : BOLIDE_CRATER_DEFAULTS.anomalyRadiusTiles);
    const starterClearance = compact ? 9 : BOLIDE_CRATER_DEFAULTS.starterClearanceTiles;
    const half = Math.ceil(rimOuterRadius);
    const margin = 1;

    const crystalKeys = new Set();
    for (const field of resources) {
        if (!Array.isArray(field)) continue;
        for (const t of field) {
            if (t) crystalKeys.add(`${Math.trunc(t.x)},${Math.trunc(t.y)}`);
        }
    }

    const allDisjoint = (list) => {
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                if (rectsOverlap(list[i].box, list[j].box, 0)) return false;
            }
        }
        return true;
    };

    const candidates = [];
    for (let f = 0; f < resources.length; f++) {
        const field = resources[f];
        if (!Array.isArray(field) || field.length === 0) continue;
        const isBlue = field.some((t) => t && (t.type === "blue" || t.rich));
        const isGreen = field.some((t) => t && t.type === "green");
        if (!isBlue || isGreen) continue;

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let coreValue = 0;
        let coreAmount = 0;
        for (const t of field) {
            if (!t) continue;
            const tx = Math.trunc(t.x);
            const ty = Math.trunc(t.y);
            if (tx < minX) minX = tx;
            if (tx > maxX) maxX = tx;
            if (ty < minY) minY = ty;
            if (ty > maxY) maxY = ty;
            coreValue += t.value || 0;
            coreAmount += t.amount ?? t.maxAmount ?? 0;
        }
        const cx = Math.round((minX + maxX) / 2);
        const cy = Math.round((minY + maxY) / 2);
        const box = { x: cx - half, y: cy - half, width: half * 2 + 1, height: half * 2 + 1 };

        if (width > 0 && height > 0) {
            if (box.x < margin || box.y < margin || box.x + box.width > width - margin || box.y + box.height > height - margin) {
                continue;
            }
        }
        if (startingPositions.some((pos) => Math.hypot(cx - pos.x, cy - pos.y) < starterClearance)) continue;
        if (stripMines.some((mine) => rectsOverlap(box, mine, 1))) continue;
        if (overlapsOtherResource(box, resources, f, 0)) continue;

        let ownerPlayerId = null;
        let contested = false;
        if (startingPositions.length > 0) {
            const ranked = startingPositions
                .map((pos) => ({ pid: pos.playerId ?? pos.id ?? 0, d: Math.hypot(cx - pos.x, cy - pos.y) }))
                .sort((a, b) => a.d - b.d);
            if (ranked.length >= 2 && Math.abs(ranked[1].d - ranked[0].d) <= 1.5) {
                contested = true;
                ownerPlayerId = null;
            } else {
                ownerPlayerId = ranked[0].pid;
            }
        }

        candidates.push({
            fieldIndex: f,
            cx,
            cy,
            box,
            coreValue,
            coreAmount,
            coreTileCount: field.length,
            ownerPlayerId,
            contested
        });
    }

    const selected = [];
    const contestedCandidates = candidates.filter((c) => c.contested || c.ownerPlayerId === null);
    for (const cand of contestedCandidates) {
        if (!selected.some((s) => rectsOverlap(cand.box, s.box, 0))) {
            selected.push(cand);
        }
    }

    const ownedCandidates = candidates.filter(
        (c) => !c.contested && c.ownerPlayerId !== null && !selected.some((s) => rectsOverlap(c.box, s.box, 0))
    );

    if (startingPositions.length === 0) {
        for (const cand of ownedCandidates) {
            if (!selected.some((s) => rectsOverlap(cand.box, s.box, 0))) {
                selected.push(cand);
            }
        }
    } else if (ownedCandidates.length > 0) {
        const allCandidateSet = [...selected, ...ownedCandidates];
        if (allDisjoint(ownedCandidates) && computeBolideCraterFairness(allCandidateSet, startingPositions, 5).ok) {
            selected.push(...ownedCandidates);
        } else {
            const pids = startingPositions.map((pos) => pos.playerId ?? pos.id ?? 0);
            const byOwner = new Map(pids.map((pid) => [pid, []]));
            for (const cand of ownedCandidates) {
                if (byOwner.has(cand.ownerPlayerId)) {
                    byOwner.get(cand.ownerPlayerId).push(cand);
                }
            }
            for (const list of byOwner.values()) {
                list.sort((a, b) => a.fieldIndex - b.fieldIndex);
            }
            const maxRounds = Math.min(...pids.map((pid) => byOwner.get(pid).length));
            for (let round = 0; round < maxRounds; round++) {
                const ring = pids.map((pid) => byOwner.get(pid)[round]);
                const overlapsExisting = ring.some((cand) => selected.some((s) => rectsOverlap(cand.box, s.box, 0)));
                if (overlapsExisting || !allDisjoint(ring)) continue;
                if (computeBolideCraterFairness([...selected, ...ring], startingPositions, 5).ok) {
                    selected.push(...ring);
                }
            }
        }
    }

    const craters = [];
    for (const cand of selected) {
        const crater = createBolideCrater({
            id: `bolide-${cand.contested ? "center" : `p${cand.ownerPlayerId}`}-f${cand.fieldIndex}`,
            centerX: cand.cx,
            centerY: cand.cy,
            fieldIndex: cand.fieldIndex,
            coreValue: cand.coreValue,
            coreAmount: cand.coreAmount,
            coreTileCount: cand.coreTileCount,
            floorRadius,
            rimOuterRadius,
            rimElevation,
            anomalyRadiusTiles,
            rimMaterial,
            ownerPlayerId: cand.ownerPlayerId,
            contested: cand.contested
        });
        craters.push(crater);

        if (Array.isArray(terrain) && terrain.length > 0) {
            const paint = (tiles, tileId) => {
                for (const t of tiles) {
                    if (t.y < 0 || t.y >= height || t.x < 0 || t.x >= width) continue;
                    if (crystalKeys.has(`${t.x},${t.y}`)) continue;
                    const existing = terrain[t.y][t.x];
                    if (existing && existing.startsWith("road-")) continue;
                    terrain[t.y][t.x] = tileId;
                }
            };
            paint(crater.floorTiles, floorTile);
            paint(crater.breachTiles, floorTile);
            paint(crater.rimTiles, rimTile);
            paint(crater.rampTiles, rimTile);
        }
    }

    return craters;
}

/** New tiles that a seam gets in a match, as many as the square ring round a tree used to (EC83). */
const SEAM_SPREAD_TILES = Object.freeze({ home: 16, outer: 4 });
/** A field whose tree is this near to a start belongs to that start. */
const HOME_FIELD_TILES = 22;

/** Whether a field is a seam (M93), whose crystals differ in size. Maps made by hand have even fields. */
const isSeam = (field) => field.some((tile) => tile.amount !== undefined && tile.amount !== field[0].amount);

/**
 * Pick the anchor tile for a green crystal field's Blossom Tree (M55):
 * on a starter field (centroid <= 20 tiles from a start), place it on the far
 * side away from the base so regrowth leans away from the HQ; otherwise center it.
 * In a seam, whose tiles differ in size, it stands in the thickest knot (M93).
 */
function pickBlossomTreeAnchor(field, startingPositions) {
    const amountOf = (tile) => tile.amount ?? 0;
    if (isSeam(field)) {
        // A seam (M93): the tree stands in its thickest knot, where the oldest crystal is
        let knot = field[0];
        let most = -1;
        for (const tile of field) {
            let around = 0;
            for (const other of field) if (Math.abs(other.x - tile.x) + Math.abs(other.y - tile.y) <= 2) around += amountOf(other);
            if (around > most) {
                most = around;
                knot = tile;
            }
        }
        return knot;
    }
    let fcx = 0;
    let fcy = 0;
    for (const tile of field) {
        fcx += tile.x;
        fcy += tile.y;
    }
    fcx /= field.length;
    fcy /= field.length;

    let nearestStart = null;
    let nearestDist = Infinity;
    for (const pos of startingPositions || []) {
        const d = Math.hypot(fcx - pos.x, fcy - pos.y);
        if (d < nearestDist) {
            nearestDist = d;
            nearestStart = pos;
        }
    }

    if (nearestStart && nearestDist > 1e-6 && nearestDist <= 20) {
        const ux = (fcx - nearestStart.x) / nearestDist;
        const uy = (fcy - nearestStart.y) / nearestDist;
        let best = field[0];
        let bestProj = -Infinity;
        let bestPerp = Infinity;
        for (const tile of field) {
            const proj = (tile.x - nearestStart.x) * ux + (tile.y - nearestStart.y) * uy;
            const perp = Math.abs((tile.x - fcx) * (-uy) + (tile.y - fcy) * ux);
            if (proj > bestProj + 1e-6 || (Math.abs(proj - bestProj) <= 1e-6 && perp < bestPerp)) {
                bestProj = proj;
                bestPerp = perp;
                best = tile;
            }
        }
        return best;
    }

    return field[Math.floor(field.length / 2)];
}

function isPassableGroundForHerd(terrain, x, y) {
    if (!Array.isArray(terrain) || !terrain[y] || terrain[y][x] === undefined) return true;
    const t = String(terrain[y][x]).toLowerCase();
    return !(
        t.includes("water")
        || t.includes("cliff")
        || t.includes("rock")
        || t.includes("road")
        || t.includes("bridge")
        || t.includes("crystal")
    );
}

/**
 * Deterministically scatter neutral roaming wilderness herds across open
 * passable ground away from player starts, mines, seeps, crystal fields and
 * water. Kept separate from `map.wildHerds` so HM05 per-player fairness stays
 * exact while skirmish maps teem with wildlife.
 */
export function placeWildernessHerds(terrain, startingPositions = [], {
    width = 64,
    height = 64,
    occupiedRects = [],
    resources = [],
    stripMines = [],
    seed = 1,
    animalCount = WILD_HERD_DEFAULTS.animalCount,
    minStartDistTiles = 16,
    minHerdSpacingTiles = 8
} = {}) {
    const mapW = Math.max(24, Math.trunc(Number(width) || 64));
    const mapH = Math.max(24, Math.trunc(Number(height) || 64));
    const starts = Array.isArray(startingPositions) ? startingPositions : [];
    const targetCount = Math.max(4, Math.min(16, Math.round((mapW * mapH) / 6000) + starts.length));
    const margin = 4;
    let s = (Math.trunc(Number(seed)) >>> 0) || 1;
    const nextRand = () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };

    const blocked = [...occupiedRects];
    for (const mine of stripMines || []) {
        blocked.push({ x: mine.x, y: mine.y, width: mine.width, height: mine.height });
    }
    const roaming = [];
    const maxAttempts = targetCount * 60;

    for (let attempt = 0; attempt < maxAttempts && roaming.length < targetCount; attempt++) {
        const hx = clampInt(margin + Math.floor(nextRand() * Math.max(1, mapW - margin * 2 - 2)), margin, Math.max(margin, mapW - margin - 2));
        const hy = clampInt(margin + Math.floor(nextRand() * Math.max(1, mapH - margin * 2 - 2)), margin, Math.max(margin, mapH - margin - 2));
        const rect = { x: hx, y: hy, width: 2, height: 2 };

        if (starts.some((p) => Math.hypot(hx + 1 - p.x, hy + 1 - p.y) < minStartDistTiles)) continue;
        if (roaming.some((h) => Math.hypot(hx - h.x, hy - h.y) < minHerdSpacingTiles)) continue;
        if (blocked.some((r) => rectsOverlap(r, rect, 1))) continue;
        if (overlapsAnyResource(rect, resources, 1)) continue;

        let passable = true;
        for (let dy = 0; dy < 2 && passable; dy++) {
            for (let dx = 0; dx < 2; dx++) {
                if (!isPassableGroundForHerd(terrain, hx + dx, hy + dy)) {
                    passable = false;
                    break;
                }
            }
        }
        if (!passable) continue;

        roaming.push(createWildHerd({
            id: `wild-herd-${roaming.length + 1}`,
            x: hx,
            y: hy,
            ownerPlayerId: null,
            animalCount
        }));
        blocked.push(rect);
    }

    return roaming;
}

/**
 * Place fair bolide craters, diesel seeps (tier 2), wild herds, green-field
 * Blossom Trees, and offshore marine oil seeps clear of each other (HM05 / HM08 / M17).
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

    // Base pads around each player start (keep HQ + surrounding building ring clear of seeps/herds/bays)
    const minDim = Math.min(width, height);
    const startPad = minDim < 56 ? 3 : (minDim < 96 ? 5 : 7);
    for (const pos of startingPositions) {
        occupiedRects.push({
            x: pos.x - startPad,
            y: pos.y - startPad,
            width: startPad * 2 + 1,
            height: startPad * 2 + 1
        });
    }
    for (const mine of stripMines) {
        occupiedRects.push({ x: mine.x, y: mine.y, width: mine.width, height: mine.height });
    }

    // 0. Sculpt bolide impact craters around rich blue Cherenkovite cores first (M17)
    const bolideCraters = options.placeBolideCraters !== false
        ? placeBolideCraters(terrain, resources, startingPositions, {
            width,
            height,
            stripMines,
            climate: options.climate ?? options.biome,
            anomalyRadiusTiles: options.anomalyRadiusTiles
        })
        : [];
    for (const crater of bolideCraters) {
        occupiedRects.push({ x: crater.x, y: crater.y, width: crater.width, height: crater.height });
    }

    const avoidRoads = Boolean(options.avoidRoads);
    const overlapsRoad = (rect, pad = 0) => {
        if (!avoidRoads || !Array.isArray(terrain) || terrain.length === 0) return false;
        const y0 = Math.max(0, rect.y - pad);
        const y1 = Math.min(height - 1, rect.y + rect.height - 1 + pad);
        const x0 = Math.max(0, rect.x - pad);
        const x1 = Math.min(width - 1, rect.x + rect.width - 1 + pad);
        for (let ty = y0; ty <= y1; ty++) {
            const row = terrain[ty];
            if (!row) continue;
            for (let tx = x0; tx <= x1; tx++) {
                const t = row[tx];
                if (typeof t === "string" && (t.startsWith("road-") || t.startsWith("bridge-"))) {
                    return true;
                }
            }
        }
        return false;
    };

    const isClear = (rect, rejectRoads = false, roadPad = 0) => {
        if (rect.x < margin || rect.y < margin || rect.x + rect.width > width - margin || rect.y + rect.height > height - margin) {
            return false;
        }
        if (occupiedRects.some((r) => rectsOverlap(r, rect, 1))) return false;
        if (overlapsAnyResource(rect, resources, 1)) return false;
        if (rejectRoads && overlapsRoad(rect, roadPad)) return false;
        return true;
    };

    const findFreeSpot = (idealX, idealY, w, h, refPos = null, targetDist = null, roadPad = 0) => {
        const bx = clampInt(idealX, margin, Math.max(margin, width - w - margin));
        const by = clampInt(idealY, margin, Math.max(margin, height - h - margin));
        const localMaxX = Math.max(margin, width - w - margin);
        const localMaxY = Math.max(margin, height - h - margin);
        const passes = avoidRoads ? [true, false] : [false];
        for (const rejectRoads of passes) {
            for (let r = 0; r <= 18; r++) {
                let best = null;
                let bestDistErr = Infinity;
                let bestIdealDist = Infinity;
                let bestCenterDist = Infinity;
                for (let oy = -r; oy <= r; oy++) {
                    for (let ox = -r; ox <= r; ox++) {
                        if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
                        const cx = clampInt(bx + ox, margin, localMaxX);
                        const cy = clampInt(by + oy, margin, localMaxY);
                        const rect = { x: cx, y: cy, width: w, height: h };
                        if (!isClear(rect, rejectRoads, roadPad)) continue;
                        const idealDist = Math.hypot(cx - idealX, cy - idealY);
                        const distErr = refPos && Number.isFinite(targetDist)
                            ? Math.abs(Math.hypot(cx + (w - 1) / 2 - refPos.x, cy + (h - 1) / 2 - refPos.y) - targetDist)
                            : idealDist;
                        const centerDist = Math.hypot(cx + (w - 1) / 2 - centerX, cy + (h - 1) / 2 - centerY);
                        if (
                            distErr < bestDistErr - 1e-6
                            || (Math.abs(distErr - bestDistErr) <= 1e-6 && idealDist < bestIdealDist - 1e-6)
                            || (Math.abs(distErr - bestDistErr) <= 1e-6 && Math.abs(idealDist - bestIdealDist) <= 1e-6 && centerDist < bestCenterDist - 1e-6)
                        ) {
                            bestDistErr = distErr;
                            bestIdealDist = idealDist;
                            bestCenterDist = centerDist;
                            best = { x: cx, y: cy };
                        }
                    }
                }
                if (best) return best;
            }
        }
        return { x: bx, y: by };
    };

    // Starter pits sit on +-90° flanks (12..16 tiles), crystal field sits inward (14 tiles).
    // Place the diesel seep (16 tiles) and wild herd on opposite inward flanks so all four
    // stay on distinct sides, symmetric for every start, even near the map's edge (M55).
    const dieselDist = minDim < 96 ? Math.max(9, Math.floor(minDim * 0.16)) : 16;
    const herdDist = minDim < 96 ? 7 : 11;

    for (const pos of startingPositions) {
        const pid = pos.playerId ?? pos.id ?? 0;
        const baseAngle = facingAngle(pos, centerX, centerY);

        // 1. Diesel seep (single tile centered inside a 3x3 level clearing)
        const dAngle = baseAngle + Math.PI * 0.78;
        const dIdealX = pos.x + symRound(Math.cos(dAngle) * dieselDist) - 1;
        const dIdealY = pos.y + symRound(Math.sin(dAngle) * dieselDist) - 1;
        const dPos = findFreeSpot(dIdealX, dIdealY, 3, 3, pos, dieselDist);
        const seep = createDieselSeep({ id: `diesel-p${pid}`, x: dPos.x + 1, y: dPos.y + 1, ownerPlayerId: pid });
        dieselSeeps.push(seep);
        occupiedRects.push({ x: dPos.x, y: dPos.y, width: 3, height: 3 });
        clearRect(terrain, { x: dPos.x, y: dPos.y, width: 3, height: 3 }, "sand-1");

        // 2. Wild herd (2x2 open passable grazing spot, 1-tile clear margin around it)
        const hAngle = baseAngle - Math.PI * 0.78;
        const hIdealX = pos.x + symRound(Math.cos(hAngle) * herdDist) - 1;
        const hIdealY = pos.y + symRound(Math.sin(hAngle) * herdDist) - 1;
        const hPos = findFreeSpot(hIdealX, hIdealY, 2, 2, pos, herdDist, 1);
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
        const anchor = pickBlossomTreeAnchor(field, startingPositions);
        const isHome = startingPositions.some((pos) => Math.hypot(anchor.x - pos.x, anchor.y - pos.y) <= HOME_FIELD_TILES);
        blossomTrees.push(createBlossomTree({
            spreadTiles: isSeam(field) ? (isHome ? SEAM_SPREAD_TILES.home : SEAM_SPREAD_TILES.outer) : 0,
            seed: options.seed ?? 1,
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
            occupiedRects,
            avoidRoads
        })
        : [];

    // 5. Extra neutral roaming wilderness herds across open ground
    const roamingHerds = options.placeWildernessHerds !== false
        ? placeWildernessHerds(terrain, startingPositions, {
            width,
            height,
            occupiedRects,
            resources,
            stripMines,
            seed: options.seed ?? 1
        })
        : [];

    return { dieselSeeps, wildHerds, roamingHerds, blossomTrees, marineOilSeeps, bolideCraters };
}

/** Check whether any diesel seep, wild herd, marine oil seep, or bolide crater overlaps a strip mine, crystal field, or another feature. */
export function checkFeatureOverlaps({
    dieselSeeps = [],
    wildHerds = [],
    marineOilSeeps = [],
    bolideCraters = [],
    stripMines = [],
    resources = [],
    startingPositions = []
}) {
    const issues = [];
    const boxes = [];
    for (const s of dieselSeeps) {
        const area = s.levelArea || { x: s.x - 1, y: s.y - 1, width: 3, height: 3 };
        boxes.push({ id: s.id, x: area.x, y: area.y, width: area.width, height: area.height, skipFieldIndex: -1 });
    }
    for (const h of wildHerds) {
        boxes.push({ id: h.id, x: h.x, y: h.y, width: h.width, height: h.height, skipFieldIndex: -1 });
    }
    for (const m of marineOilSeeps) {
        const wb = m.waterBody || { x: m.x, y: m.y, width: m.width, height: m.height };
        boxes.push({ id: m.id, x: wb.x, y: wb.y, width: wb.width, height: wb.height, skipFieldIndex: -1 });
    }
    for (const c of bolideCraters) {
        boxes.push({
            id: c.id,
            x: c.x,
            y: c.y,
            width: c.width,
            height: c.height,
            skipFieldIndex: Number.isInteger(c.fieldIndex) ? c.fieldIndex : -1
        });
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
        for (const pos of startingPositions) {
            const hqPad = { x: pos.x - 2, y: pos.y - 2, width: 5, height: 5 };
            if (rectsOverlap(a, hqPad, 0)) {
                issues.push(`${a.id} overlaps player start (${pos.x},${pos.y})`);
            }
        }
        const overlapsCrystal = a.skipFieldIndex >= 0
            ? overlapsOtherResource(a, resources, a.skipFieldIndex, 0)
            : overlapsAnyResource(a, resources, 0);
        if (overlapsCrystal) {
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

/** Compute per-player bolide crater core value fairness (<= tolerancePct), splitting shared contested cores evenly. */
export function computeBolideCraterFairness(bolideCraters = [], startingPositions = [], tolerancePct = 5) {
    if (startingPositions.length === 0 || bolideCraters.length === 0) {
        return { values: [], average: 0, maxDiffPct: 0, ok: bolideCraters.length === 0 };
    }
    const shared = bolideCraters
        .filter((c) => c.contested || c.ownerPlayerId === null)
        .reduce((sum, c) => sum + (c.coreValue || 0), 0) / startingPositions.length;
    const vals = startingPositions.map((pos) => {
        const pid = pos.playerId ?? pos.id ?? 0;
        const owned = bolideCraters
            .filter((c) => !c.contested && c.ownerPlayerId === pid)
            .reduce((sum, c) => sum + (c.coreValue || 0), 0);
        return owned + shared;
    });
    const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const maxDiffPct = avg > 0 ? ((Math.max(...vals) - Math.min(...vals)) / avg) * 100 : 0;
    return { values: vals, average: avg, maxDiffPct, ok: vals.every((v) => v > 0) && maxDiffPct <= tolerancePct };
}

/** Compute per-player diesel (by yield/min), food, marine oil (by yield/min), and bolide crater fairness (<= tolerancePct). */
export function computeMapFeatureFairness(
    { dieselSeeps = [], wildHerds = [], marineOilSeeps = [], bolideCraters = [] },
    startingPositions = [],
    tolerancePct = 5,
    options = {}
) {
    const terrain = options?.terrain ?? null;
    const miningRules = options?.miningRules ?? DEFAULT_SEEP_MINING_RULES;
    const calc = (items, valueOf, reachable = null) => {
        const vals = startingPositions.map((pos) => {
            const pid = pos.playerId ?? pos.id ?? 0;
            return items
                .filter((it) => it.ownerPlayerId === pid && (!reachable || !terrain || reachable(terrain, pos, it)))
                .reduce((sum, it) => sum + valueOf(it), 0);
        });
        const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        const maxDiffPct = avg > 0 ? ((Math.max(...vals) - Math.min(...vals)) / avg) * 100 : 0;
        return { values: vals, average: avg, maxDiffPct, ok: vals.every((v) => v > 0) && maxDiffPct <= tolerancePct };
    };
    const diesel = calc(dieselSeeps, (s) => getOilSeepYieldPerMinute(s, miningRules), isTileReachableByGround);
    const food = calc(wildHerds, (h) => h.value || 0);
    const marine = marineOilSeeps.length > 0
        ? calc(marineOilSeeps, (m) => getOilSeepYieldPerMinute(m, miningRules), isMarineSeepAmphibiouslyReachable)
        : { values: [], average: 0, maxDiffPct: 0, ok: true };
    const craters = bolideCraters.length > 0
        ? computeBolideCraterFairness(bolideCraters, startingPositions, tolerancePct)
        : { values: [], average: 0, maxDiffPct: 0, ok: true };
    return { diesel, food, marine, craters, fair: diesel.ok && food.ok && marine.ok && craters.ok };
}
