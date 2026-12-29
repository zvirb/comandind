/**
 * Tactical base building placement helpers for AI41:
 * - `findDefenceSpot`: forward perimeter turret / AA placement facing attacks, spaced apart.
 * - `findWallSpot`: short wall segments ahead of turrets/perimeter leaving wide vehicle gaps.
 * - `findSpreadSpot`: spreads non-defence buildings apart for factions like NALF.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 */

import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { TERRAIN } from "../../map/TileMap.js";
import { findBuildingPlacementNearBase } from "../logistics/LineNetworkController.js";

const DEFAULT_TILE_SIZE = 48;

function isAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent(HealthComponent);
    return !hp || !hp.isDead;
}

function baseCenter(targetBase) {
    const depots = targetBase?.depots || [];
    if (depots.length === 0) return { x: 0, y: 0 };
    let sx = 0;
    let sy = 0;
    for (const d of depots) {
        sx += d.x;
        sy += d.y;
    }
    return { x: sx / depots.length, y: sy / depots.length };
}

function collectBaseContext(baseSystem, side, tileSize) {
    const aprons = [];
    const farmBuffers = [];
    const unitTiles = [];
    const buildings = [];
    for (const entity of baseSystem.world?.entities || []) {
        if (!isAlive(entity)) continue;
        const tr = entity.getComponent(TransformComponent);
        if (!tr) continue;
        if (entity.hasComponent(UnitComponent)) {
            unitTiles.push({ tx: Math.floor(tr.x / tileSize), ty: Math.floor(tr.y / tileSize) });
            continue;
        }
        const b = entity.getComponent(BuildingComponent);
        if (!b || (b.playerId ?? b.faction) !== side) continue;
        const w = Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize));
        const h = Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize));
        const tx = Math.round(tr.x / tileSize - w / 2);
        const ty = Math.round(tr.y / tileSize - h / 2);
        buildings.push({ type: b.buildingType, x: tr.x, y: tr.y, tx, ty, w, h });
        if (b.buildingType === "farm") {
            farmBuffers.push({ x0: tx - 1, y0: ty - 1, x1: tx + w + 1, y1: ty + h + 1 });
            continue;
        }
        if (b.buildingType === "hq" || b.buildingType === "factory") {
            // Keep wide exit margins in front of HQs and vehicle factories clear of walls.
            aprons.push({ x0: tx - 1, y0: ty + h, x1: tx + w + 1, y1: ty + h + 3, isExit: true });
        }
        if (!(b.buildingType === "refinery" || (b.isDropoff && !b.isHeadquarters))) continue;
        const dir = b.dockApproachDir || "south";
        if (dir === "west") aprons.push({ x0: tx - 6, y0: ty - 1, x1: tx, y1: ty + h + 1, isExit: false });
        else if (dir === "east") aprons.push({ x0: tx + w, y0: ty - 1, x1: tx + w + 6, y1: ty + h + 1, isExit: false });
        else if (dir === "north") aprons.push({ x0: tx - 1, y0: ty - 6, x1: tx + w + 1, y1: ty, isExit: false });
        else aprons.push({ x0: tx - 1, y0: ty + h, x1: tx + w + 1, y1: ty + h + 6, isExit: false });
    }
    return { aprons, farmBuffers, unitTiles, buildings };
}

function overlapsRect(tx, ty, w, h, rect) {
    return tx < rect.x1 && tx + w > rect.x0 && ty < rect.y1 && ty + h > rect.y0;
}

function rectGapTiles(ax, ay, aw, ah, bx, by, bw, bh) {
    const dx = Math.max(0, bx - (ax + aw), ax - (bx + bw));
    const dy = Math.max(0, by - (ay + ah), ay - (by + bh));
    return Math.hypot(dx, dy);
}

/**
 * Place a defensive gun (`turret` or `aa-site`) on the perimeter facing
 * `towardPoint`, spaced at least `minGunSpacing` tiles from existing guns.
 */
export function findDefenceSpot(baseSystem, side, buildingType, targetBase, {
    towardPoint = null,
    existingGuns = [],
    yardId = null,
    maxRadius = 11,
    minGunSpacing = 4
} = {}) {
    if (!baseSystem?.tileMap || !baseSystem?.buildingDefs) return null;
    const def = baseSystem.buildingDefs.get(buildingType);
    if (!def) return null;
    const tileSize = baseSystem.tileMap.tileSize || DEFAULT_TILE_SIZE;
    const w = Math.max(1, Math.trunc(Number(def.width) || 1));
    const h = Math.max(1, Math.trunc(Number(def.height) || 1));
    const center = baseCenter(targetBase);
    const cx = Math.floor(center.x / tileSize);
    const cy = Math.floor(center.y / tileSize);
    const ctx = collectBaseContext(baseSystem, side, tileSize);

    const guns = existingGuns.length > 0
        ? existingGuns
        : ctx.buildings.filter((b) => b.type === "turret" || b.type === "aa-site");

    const hasDir = Boolean(towardPoint && Number.isFinite(towardPoint.x) && Number.isFinite(towardPoint.y));
    const dirX = hasDir ? towardPoint.x - center.x : 0;
    const dirY = hasDir ? towardPoint.y - center.y : 0;
    const dirLen = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / dirLen;
    const uy = dirY / dirLen;

    let best = null;
    const rMax = Math.max(6, Math.trunc(maxRadius));
    for (let r = 3; r <= rMax; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const tx = cx + dx - Math.floor(w / 2);
                const ty = cy + dy - Math.floor(h / 2);
                if (baseSystem.failedLately?.(side, tx, ty)) continue;
                const check = baseSystem.evaluate(side, buildingType, tx, ty, yardId);
                if (!check?.valid) continue;

                const px = (tx + w / 2) * tileSize;
                const py = (ty + h / 2) * tileSize;
                const distTiles = Math.hypot(px - center.x, py - center.y) / tileSize;

                // Prefer the forward perimeter band (5-11 tiles from base center).
                let score = distTiles >= 5 && distTiles <= rMax ? 0 : Math.abs(distTiles - 6) * 2.5;
                if (hasDir) {
                    const dot = ((px - center.x) * ux + (py - center.y) * uy) / tileSize;
                    const alongNorm = distTiles > 0.1 ? dot / distTiles : 0;
                    score -= alongNorm * 10;
                    const perp = Math.abs((px - center.x) * (-uy) + (py - center.y) * ux) / tileSize;
                    score += Math.max(0, perp - 7) * 0.6;
                }

                for (const g of guns) {
                    const gd = Math.hypot((g.x ?? (g.tx + 0.5) * tileSize) - px, (g.y ?? (g.ty + 0.5) * tileSize) - py) / tileSize;
                    if (gd < minGunSpacing) score += (minGunSpacing - gd) * 14;
                }

                if (ctx.aprons.some((a) => !a.isExit && overlapsRect(tx, ty, w, h, a))) score += 80;
                if (ctx.unitTiles.some((u) => u.tx >= tx && u.tx < tx + w && u.ty >= ty && u.ty < ty + h)) score += 100;
                if (ctx.farmBuffers.some((fb) => overlapsRect(tx, ty, w, h, fb))) score += 40;

                if (!best || score < best.score - 1e-6 || (Math.abs(score - best.score) <= 1e-6 && (ty < best.ty || (ty === best.ty && tx < best.tx)))) {
                    best = { tx, ty, x: px, y: py, score };
                }
            }
        }
    }
    if (best) return { tx: best.tx, ty: best.ty, x: best.x, y: best.y };
    return findBuildingPlacementNearBase(baseSystem, side, buildingType, targetBase, { towardPoint, yardId, maxRadius: rMax });
}

/**
 * Place a wall tile 1-2 tiles ahead of existing turrets or extend a short
 * 2-4 tile segment perpendicular to `towardPoint`, never blocking roads,
 * refinery aprons, or HQ/factory exits.
 */
export function findWallSpot(baseSystem, side, buildingType, targetBase, {
    towardPoint = null,
    existingWalls = [],
    existingGuns = [],
    yardId = null,
    maxRadius = 11
} = {}) {
    if (!baseSystem?.tileMap || !baseSystem?.buildingDefs) return null;
    const def = baseSystem.buildingDefs.get(buildingType);
    if (!def) return null;
    const tileMap = baseSystem.tileMap;
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const w = Math.max(1, Math.trunc(Number(def.width) || 1));
    const h = Math.max(1, Math.trunc(Number(def.height) || 1));
    const center = baseCenter(targetBase);
    const ctx = collectBaseContext(baseSystem, side, tileSize);

    const guns = existingGuns.length > 0
        ? existingGuns
        : ctx.buildings.filter((b) => b.type === "turret" || b.type === "aa-site");
    const walls = existingWalls.length > 0
        ? existingWalls
        : ctx.buildings.filter((b) => b.type === "wall");
    const wallSet = new Set(walls.map((wl) => `${wl.tx ?? Math.floor(wl.x / tileSize)},${wl.ty ?? Math.floor(wl.y / tileSize)}`));

    const hasDir = Boolean(towardPoint && Number.isFinite(towardPoint.x) && Number.isFinite(towardPoint.y));
    const rawX = hasDir ? towardPoint.x - center.x : 1;
    const rawY = hasDir ? towardPoint.y - center.y : 0;
    const len = Math.hypot(rawX, rawY) || 1;
    const ux = rawX / len;
    const uy = rawY / len;
    // Perpendicular axis for short shielding segments.
    const perpSteps = Math.abs(ux) >= Math.abs(uy) ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
    const fwdStep = Math.abs(ux) >= Math.abs(uy)
        ? [ux >= 0 ? 1 : -1, 0]
        : [0, uy >= 0 ? 1 : -1];

    const isBlockedWallTile = (tx, ty) => {
        if (!tileMap.inBounds(tx, ty)) return true;
        if (tileMap.getTerrain(tx, ty) === TERRAIN.ROAD) return true;
        if (ctx.aprons.some((a) => overlapsRect(tx, ty, w, h, a))) return true;
        if (ctx.farmBuffers.some((fb) => overlapsRect(tx, ty, w, h, fb))) return true;
        if (ctx.unitTiles.some((u) => u.tx >= tx && u.tx < tx + w && u.ty >= ty && u.ty < ty + h)) return true;
        return false;
    };

    const segmentLengthThrough = (tx, ty) => {
        let count = 1;
        for (const [sx, sy] of perpSteps) {
            for (let step = 1; step <= 6; step++) {
                if (!wallSet.has(`${tx + sx * step},${ty + sy * step}`)) break;
                count++;
            }
        }
        return count;
    };

    const candidates = new Map();
    const pushCandidate = (tx, ty, bonus) => {
        const key = `${tx},${ty}`;
        if (wallSet.has(key) || isBlockedWallTile(tx, ty)) return;
        const prev = candidates.get(key);
        if (!prev || bonus < prev.bonus) candidates.set(key, { tx, ty, bonus });
    };

    // 1. Extend existing short wall segments perpendicular to the threat direction (max 4 tiles long).
    for (const wl of walls) {
        const wx = wl.tx ?? Math.floor(wl.x / tileSize);
        const wy = wl.ty ?? Math.floor(wl.y / tileSize);
        for (const [sx, sy] of perpSteps) {
            const nx = wx + sx;
            const ny = wy + sy;
            if (segmentLengthThrough(nx, ny) <= 4) {
                pushCandidate(nx, ny, -18);
            }
        }
    }

    // 2. Anchor new wall tiles 1-2 tiles ahead of existing turrets.
    for (const g of guns) {
        const gx = g.tx ?? Math.floor(g.x / tileSize);
        const gy = g.ty ?? Math.floor(g.y / tileSize);
        for (const distFwd of [2, 1]) {
            const ax = gx + fwdStep[0] * distFwd;
            const ay = gy + fwdStep[1] * distFwd;
            // Leave gaps between separate turret segments so vehicles pass freely.
            const nearOtherWall = walls.some((wl) => {
                const wx = wl.tx ?? Math.floor(wl.x / tileSize);
                const wy = wl.ty ?? Math.floor(wl.y / tileSize);
                const d = Math.hypot(wx - ax, wy - ay);
                return d >= 1.5 && d < 3.5;
            });
            if (!nearOtherWall) {
                pushCandidate(ax, ay, distFwd === 2 ? -14 : -10);
            }
        }
    }

    let best = null;
    for (const cand of candidates.values()) {
        const { tx, ty, bonus } = cand;
        const dBase = Math.hypot((tx + 0.5) * tileSize - center.x, (ty + 0.5) * tileSize - center.y) / tileSize;
        if (dBase > maxRadius + 3) continue;
        if (baseSystem.failedLately?.(side, tx, ty)) continue;
        const check = baseSystem.evaluate(side, buildingType, tx, ty, yardId);
        if (!check?.valid) continue;
        const score = bonus + dBase * 0.2;
        if (!best || score < best.score - 1e-6 || (Math.abs(score - best.score) <= 1e-6 && (ty < best.ty || (ty === best.ty && tx < best.tx)))) {
            best = { tx, ty, x: (tx + w / 2) * tileSize, y: (ty + h / 2) * tileSize, score };
        }
    }
    if (best) return { tx: best.tx, ty: best.ty, x: best.x, y: best.y };

    // Fallback: avoid blocking roads/exits if no ideal turret anchor is free.
    return findBuildingPlacementNearBase(baseSystem, side, buildingType, targetBase, { towardPoint, yardId, maxRadius });
}

/**
 * Place a standard base building, optionally spreading it with >= 2-tile
 * clearance from neighbouring buildings (used by NALF / `factionB`).
 */
export function findSpreadSpot(baseSystem, side, buildingType, targetBase, {
    towardPoint = null,
    yardId = null,
    maxRadius = 11,
    spreadFactor = 0
} = {}) {
    if (!spreadFactor || spreadFactor <= 0) {
        return findBuildingPlacementNearBase(baseSystem, side, buildingType, targetBase, { towardPoint, yardId, maxRadius });
    }
    if (!baseSystem?.tileMap || !baseSystem?.buildingDefs) return null;
    const def = baseSystem.buildingDefs.get(buildingType);
    if (!def) return null;
    const tileSize = baseSystem.tileMap.tileSize || DEFAULT_TILE_SIZE;
    const w = Math.max(1, Math.trunc(Number(def.width) || 1));
    const h = Math.max(1, Math.trunc(Number(def.height) || 1));
    const centers = targetBase?.depots?.length ? targetBase.depots : [baseCenter(targetBase)];
    const ctx = collectBaseContext(baseSystem, side, tileSize);
    const searchRadius = Math.max(maxRadius, (w >= 3 || h >= 3) ? 13 : maxRadius);

    const checked = new Set();
    let best = null;
    for (const center of centers) {
        const cx = Math.floor(center.x / tileSize);
        const cy = Math.floor(center.y / tileSize);
        for (let r = 2; r <= searchRadius; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    const tx = cx + dx - Math.floor(w / 2);
                    const ty = cy + dy - Math.floor(h / 2);
                    const key = `${tx},${ty}`;
                    if (checked.has(key)) continue;
                    checked.add(key);

                    if (baseSystem.failedLately?.(side, tx, ty)) continue;
                    const check = baseSystem.evaluate(side, buildingType, tx, ty, yardId);
                    if (!check?.valid) continue;

                    const px = (tx + w / 2) * tileSize;
                    const py = (ty + h / 2) * tileSize;
                    let score = Math.hypot(px - center.x, py - center.y) / tileSize * 0.7;

                    let minGap = Infinity;
                    for (const b of ctx.buildings) {
                        minGap = Math.min(minGap, rectGapTiles(tx, ty, w, h, b.tx, b.ty, b.w, b.h));
                    }
                    if (minGap < 2) score += (2 - minGap) * 5 * spreadFactor;

                    if (ctx.aprons.some((a) => !a.isExit && overlapsRect(tx, ty, w, h, a))) score += 60;
                    if (ctx.unitTiles.some((u) => u.tx >= tx && u.tx < tx + w && u.ty >= ty && u.ty < ty + h)) score += 120;
                    if (ctx.farmBuffers.some((fb) => overlapsRect(tx, ty, w, h, fb))) score += 35;

                    if (!best || score < best.score - 1e-6 || (Math.abs(score - best.score) <= 1e-6 && (ty < best.ty || (ty === best.ty && tx < best.tx)))) {
                        best = { tx, ty, x: px, y: py, score };
                    }
                }
            }
        }
    }
    if (best) return { tx: best.tx, ty: best.ty, x: best.x, y: best.y };
    const fallback = findBuildingPlacementNearBase(baseSystem, side, buildingType, targetBase, { towardPoint, yardId, maxRadius: Math.max(searchRadius, 16) });
    if (fallback) return fallback;
    const reachPx = 20 * tileSize;
    for (const b of ctx.buildings) {
        if (!centers.some((c) => Math.hypot(b.x - c.x, b.y - c.y) <= reachPx)) continue;
        const spot = findBuildingPlacementNearBase(baseSystem, side, buildingType, targetBase, {
            anchorPoint: { x: b.x, y: b.y },
            yardId,
            maxRadius: Math.max(searchRadius, 16)
        });
        if (spot) return spot;
    }
    return null;
}
