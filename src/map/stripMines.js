/**
 * Strip mine sites and concrete quarries on maps (HM01).
 *
 * A strip mine site is an 8x8 stepped excavation pit with a ramp exit wide
 * enough for the metal truck (HM04), a blocked pit floor, a level rim with
 * space for a 2x2 Mine within 3-tile reach (EC13), and a metal/concrete amount.
 * Concrete quarries reuse the same pit layout; diesel stays a seep.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

export const STRIP_MINE_SIZE = 8;
export const MINE_FOOTPRINT = 2;
export const MINE_REACH_TILES = 3;
export const RAMP_WIDTH_TILES = 2;

export const STRIP_MINE_RESOURCES = Object.freeze(["steel", "concrete", "copper"]);

export const STRIP_MINE_DEFAULTS = Object.freeze({
    steel: Object.freeze({ amount: 250, value: 1250, color: 0x6e9bb8, label: "Steel Strip Mine" }),
    concrete: Object.freeze({ amount: 250, value: 1250, color: 0x94a3b8, label: "Concrete Quarry" }),
    copper: Object.freeze({ amount: 180, value: 1440, color: 0xd97b4f, label: "Copper Strip Mine" })
});

const CARDINAL_DIRS = Object.freeze(["north", "south", "east", "west"]);

function clampInt(val, min, max) {
    return Math.max(min, Math.min(max, Math.trunc(val)));
}

function symRound(value) {
    return Math.sign(value) * Math.round(Math.abs(value));
}

function pickRampDirection(fromX, fromY, toX, toY) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    if (Math.abs(dx) >= Math.abs(dy)) {
        return dx >= 0 ? "east" : "west";
    }
    return dy >= 0 ? "south" : "north";
}

function computeRampTiles(x, y, size, direction) {
    const mid = x + Math.floor((size - RAMP_WIDTH_TILES) / 2);
    const midY = y + Math.floor((size - RAMP_WIDTH_TILES) / 2);
    const tiles = [];
    if (direction === "south") {
        for (let r = y + size - 3; r <= y + size - 1; r++) {
            tiles.push({ x: mid, y: r }, { x: mid + 1, y: r });
        }
    } else if (direction === "north") {
        for (let r = y; r <= y + 2; r++) {
            tiles.push({ x: mid, y: r }, { x: mid + 1, y: r });
        }
    } else if (direction === "east") {
        for (let c = x + size - 3; c <= x + size - 1; c++) {
            tiles.push({ x: c, y: midY }, { x: c, y: midY + 1 });
        }
    } else {
        for (let c = x; c <= x + 2; c++) {
            tiles.push({ x: c, y: midY }, { x: c, y: midY + 1 });
        }
    }
    return tiles;
}

function computeMinePad(x, y, size, direction) {
    // Place the recommended 2x2 Mine pad on the level rim adjacent to the ramp
    // so it sits cleanly within 3-tile reach of the pit ore seam center.
    if (direction === "south") {
        return { x: x + 1, y: y + size - 1, width: MINE_FOOTPRINT, height: MINE_FOOTPRINT };
    }
    if (direction === "north") {
        return { x: x + 1, y: y - 1, width: MINE_FOOTPRINT, height: MINE_FOOTPRINT };
    }
    if (direction === "east") {
        return { x: x + size - 1, y: y + 1, width: MINE_FOOTPRINT, height: MINE_FOOTPRINT };
    }
    return { x: x - 1, y: y + 1, width: MINE_FOOTPRINT, height: MINE_FOOTPRINT };
}

/**
 * Create a canonical 8x8 stepped strip mine or concrete quarry site.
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
    size = STRIP_MINE_SIZE
}) {
    const type = STRIP_MINE_RESOURCES.includes(resourceType) ? resourceType : "steel";
    const def = STRIP_MINE_DEFAULTS[type];
    const dir = CARDINAL_DIRS.includes(rampDirection) ? rampDirection : "south";
    const maxAmount = amount !== undefined ? Math.max(1, Math.trunc(amount)) : (rich ? Math.round(def.amount * 1.6) : def.amount);
    const value = rich ? Math.round(def.value * 1.6) : def.value;
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    const centerX = tx + Math.floor(size / 2);
    const centerY = ty + Math.floor(size / 2);

    return {
        id: id || `mine-${type}-${tx}-${ty}`,
        resourceType: type,
        kind: type === "concrete" ? "quarry" : "strip-mine",
        x: tx,
        y: ty,
        width: size,
        height: size,
        centerX,
        centerY,
        rampDirection: dir,
        rampWidth: RAMP_WIDTH_TILES,
        rampTiles: computeRampTiles(tx, ty, size, dir),
        minePad: computeMinePad(tx, ty, size, dir),
        pitBounds: { x: tx + 1, y: ty + 1, width: size - 2, height: size - 2 },
        coreBounds: { x: tx + 2, y: ty + 2, width: size - 4, height: size - 4 },
        amount: maxAmount,
        maxAmount,
        value,
        rich: Boolean(rich),
        depleted: false,
        ownerPlayerId,
        expansion: Boolean(expansion),
        discoveredBy: []
    };
}

/** The same site after the map grew (see MapShift). */
export function shiftStripMineSite(site, shift) {
    return {
        ...shift.tile(site),
        centerX: site.centerX + shift.dx,
        centerY: site.centerY + shift.dy,
        rampTiles: site.rampTiles.map((tile) => shift.tile(tile)),
        minePad: shift.tile(site.minePad),
        pitBounds: shift.tile(site.pitBounds),
        coreBounds: shift.tile(site.coreBounds)
    };
}

/** True iff world tile `(tx, ty)` lies inside the blocked pit floor. */
export function isPitFloorTile(site, tx, ty) {
    const p = site.pitBounds;
    if (tx < p.x || ty < p.y || tx >= p.x + p.width || ty >= p.y + p.height) {
        return false;
    }
    // Ramp tiles stay passable for the metal truck
    for (const rt of site.rampTiles) {
        if (rt.x === tx && rt.y === ty) return false;
    }
    return true;
}

/**
 * True iff a 2x2 Mine placed at `(mineX, mineY)` fits without overlapping the
 * blocked pit floor and sits within `MINE_REACH_TILES` of the pit center/seam.
 */
export function canPlaceMineAtStripMine(site, mineX, mineY, reachTiles = MINE_REACH_TILES) {
    if (!site || site.depleted) return false;
    for (let dy = 0; dy < MINE_FOOTPRINT; dy++) {
        for (let dx = 0; dx < MINE_FOOTPRINT; dx++) {
            if (isPitFloorTile(site, mineX + dx, mineY + dy)) return false;
        }
    }
    // Distance from mine footprint center to nearest pit floor/core seam edge
    const mcx = mineX + MINE_FOOTPRINT / 2;
    const mcy = mineY + MINE_FOOTPRINT / 2;
    const c = site.pitBounds;
    const nearX = Math.max(c.x, Math.min(mcx, c.x + c.width));
    const nearY = Math.max(c.y, Math.min(mcy, c.y + c.height));
    return Math.hypot(mcx - nearX, mcy - nearY) <= reachTiles;
}

/**
 * Stamp a strip mine site's stepped pit, haul road ramp, and clear rim onto
 * an M04 string-grid `terrain[y][x]` using valid TileIds.
 */
export function applyStripMineToTerrain(terrain, site) {
    const height = terrain.length;
    const width = height > 0 ? terrain[0].length : 0;
    const setTile = (tx, ty, tile) => {
        if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
            terrain[ty][tx] = tile;
        }
    };

    // 1. Level buildable outer margin (+1 halo around the 8x8 pit for the 2x2 Mine rim)
    for (let ty = site.y - 1; ty <= site.y + site.height; ty++) {
        for (let tx = site.x - 1; tx <= site.x + site.width; tx++) {
            setTile(tx, ty, "sand-1");
        }
    }

    // 2. Outer stepped pit terrace (blocks building)
    const p = site.pitBounds;
    for (let ty = p.y; ty < p.y + p.height; ty++) {
        for (let tx = p.x; tx < p.x + p.width; tx++) {
            setTile(tx, ty, "dirt-6");
        }
    }

    // 3. Inner recessed pit core (impassable ore excavation floor)
    const c = site.coreBounds;
    for (let ty = c.y; ty < c.y + c.height; ty++) {
        for (let tx = c.x; tx < c.x + c.width; tx++) {
            setTile(tx, ty, "rock-1");
        }
    }

    // 4. Carve the 2-tile-wide haul ramp for the metal truck
    for (const rt of site.rampTiles) {
        setTile(rt.x, rt.y, "dirt-2");
    }

    // 5. Ensure recommended 2x2 Mine pad on the level rim is clear buildable ground
    const mp = site.minePad;
    for (let ty = mp.y; ty < mp.y + mp.height; ty++) {
        for (let tx = mp.x; tx < mp.x + mp.width; tx++) {
            setTile(tx, ty, "sand-1");
        }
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
 * Place fair strip mine sites on a generated map (HM01 / Q59):
 * - Near every player start: 1 `steel` strip mine + 1 `concrete` quarry
 * - Further out (mid-map ring): equidistant `copper` expansion strip mines
 */
export function placeStripMineSites(terrain, startingPositions = [], options = {}) {
    const height = options.height ?? terrain.length;
    const width = options.width ?? (terrain[0]?.length || 0);
    const size = options.size ?? STRIP_MINE_SIZE;
    const resources = options.resources || [];
    const margin = 1;
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const sites = [];

    // Avoid stamping a strip mine pit over any placed crystal resource tile (plus 1-tile halo).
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

    const maxX = Math.max(margin, width - size - margin);
    const maxY = Math.max(margin, height - size - margin);
    const distFromStart = Math.max(7, Math.min(11, Math.floor(Math.min(width, height) * 0.2)));

    const tryPlace = (idealCenterX, idealCenterY, resourceType, meta) => {
        let bestX = clampInt(idealCenterX - Math.floor(size / 2), margin, maxX);
        let bestY = clampInt(idealCenterY - Math.floor(size / 2), margin, maxY);
        let found = false;

        for (let r = 0; r <= 12 && !found; r++) {
            for (let oy = -r; oy <= r && !found; oy++) {
                for (let ox = -r; ox <= r && !found; ox++) {
                    if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
                    const cx = clampInt(idealCenterX - Math.floor(size / 2) + ox, margin, maxX);
                    const cy = clampInt(idealCenterY - Math.floor(size / 2) + oy, margin, maxY);
                    const cand = { x: cx, y: cy, width: size, height: size };
                    if (sites.some((s) => rectsOverlap(s, cand, 1))) continue;
                    if (overlapsResource(cand)) continue;
                    bestX = cx;
                    bestY = cy;
                    found = true;
                }
            }
        }

        const dir = pickRampDirection(
            bestX + Math.floor(size / 2),
            bestY + Math.floor(size / 2),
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
            size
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
        tryPlace(steelCx, steelCy, "steel", {
            id: `steel-p${playerId}`,
            ownerPlayerId: playerId,
            rampTargetX: pos.x,
            rampTargetY: pos.y
        });

        const concreteCx = pos.x + symRound(Math.cos(perpAngleB) * distFromStart);
        const concreteCy = pos.y + symRound(Math.sin(perpAngleB) * distFromStart);
        tryPlace(concreteCx, concreteCy, "concrete", {
            id: `concrete-p${playerId}`,
            ownerPlayerId: playerId,
            rampTargetX: pos.x,
            rampTargetY: pos.y
        });
    }

    // 2. Further-out copper expansion strip mines equidistant around center
    if (startingPositions.length >= 2) {
        // One between every two starts, or every other two with eight players
        const expCount = startingPositions.length === 8 ? 4 : startingPositions.length;
        const expRadius = Math.floor(Math.min(width, height) * 0.28);
        const phaseOffset = Math.PI / startingPositions.length;
        for (let i = 0; i < expCount; i++) {
            const angle = (i * 2 * Math.PI) / expCount + phaseOffset;
            const ex = centerX + symRound(Math.cos(angle) * expRadius);
            const ey = centerY + symRound(Math.sin(angle) * expRadius);
            tryPlace(ex, ey, "copper", {
                id: `copper-exp-${i}`,
                rich: i === 0 && startingPositions.length === 2 ? false : false,
                expansion: true,
                rampTargetX: centerX,
                rampTargetY: centerY
            });
        }
    }

    return sites;
}

/**
 * BFS reachability check from a player start tile to a site's ramp entry tile.
 * Treats water, rocks, and cliffs as impassable for the metal truck.
 */
export function isStripMineReachable(terrain, startPos, site) {
    if (!terrain || terrain.length === 0 || !site || !site.rampTiles.length) return false;
    const height = terrain.length;
    const width = terrain[0].length;
    const walkable = (x, y) => {
        if (x < 0 || x >= width || y < 0 || y >= height) return false;
        const tile = terrain[y][x];
        if (!tile) return false;
        return !tile.startsWith("water-") && !tile.startsWith("rock-") && !tile.startsWith("tree-");
    };

    // Pick ramp exit tile on the rim edge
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
        // Accept any ramp tile reached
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
 * Evaluate strip mine fairness across all player starting positions.
 * Each player's assigned steel + concrete value must be equal within `tolerancePct` (5%).
 */
export function computeStripMineFairness(sites = [], startingPositions = [], tolerancePct = 5) {
    const perPlayer = startingPositions.map((pos) => {
        const pid = pos.playerId ?? pos.id ?? 0;
        const owned = sites.filter((s) => s.ownerPlayerId === pid);
        const steel = owned.filter((s) => s.resourceType === "steel");
        const concrete = owned.filter((s) => s.resourceType === "concrete");
        const value = owned.reduce((sum, s) => sum + (s.value || 0), 0);
        return {
            playerId: pid,
            steelCount: steel.length,
            concreteCount: concrete.length,
            totalValue: value
        };
    });

    const values = perPlayer.map((p) => p.totalValue);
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
 * explored tile (`exploredMask[y * mapWidth + x] > 0`). Used by the minimap (HM01).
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
