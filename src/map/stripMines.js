/**
 * Strip mine sites and concrete quarries on maps (HM01, HM06).
 *
 * A strip mine site is a 10x10 stepped excavation pit built into the terrain
 * with bands of steel, copper, or concrete seam tiles along its back bench and
 * floor. A mobile mine (2x) unpacks directly onto an undepleted seam tile so
 * metal trucks can drive down the wide haul ramp and pass each other on the
 * pit floor (Q55, Q62). Ordinary buildings remain refused inside the pit.
 * Exhausted seam tiles stay as bare rock.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

export const STRIP_MINE_SIZE = 10;
export const RAMP_WIDTH_TILES = 4;
export const MOBILE_MINE_WIDTH = 2;
export const METAL_TRUCK_WIDTH = 2;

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

function symBoxStart(idealCenter, boxSize, mapCenter) {
    const half = Math.floor(boxSize / 2);
    if (boxSize % 2 === 0 && idealCenter < mapCenter) {
        return idealCenter - half + 1;
    }
    return idealCenter - half;
}

function pickRampDirection(fromX, fromY, toX, toY) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    if (Math.abs(dx) >= Math.abs(dy)) {
        return dx >= 0 ? "east" : "west";
    }
    return dy >= 0 ? "south" : "north";
}

function computeRampTiles(x, y, size, direction, rampWidth = RAMP_WIDTH_TILES) {
    const w = Math.min(rampWidth, Math.max(2, size - 4));
    const mid = x + Math.floor((size - w) / 2);
    const midY = y + Math.floor((size - w) / 2);
    const tiles = [];
    if (direction === "south") {
        for (let r = y + size - 3; r <= y + size - 1; r++) {
            for (let c = mid; c < mid + w; c++) tiles.push({ x: c, y: r });
        }
    } else if (direction === "north") {
        for (let r = y; r <= y + 2; r++) {
            for (let c = mid; c < mid + w; c++) tiles.push({ x: c, y: r });
        }
    } else if (direction === "east") {
        for (let c = x + size - 3; c <= x + size - 1; c++) {
            for (let r = midY; r < midY + w; r++) tiles.push({ x: c, y: r });
        }
    } else {
        for (let c = x; c <= x + 2; c++) {
            for (let r = midY; r < midY + w; r++) tiles.push({ x: c, y: r });
        }
    }
    return tiles;
}

/**
 * Compute seam bands along the back bench (outer terrace) and back pit floor
 * opposite the ramp, splitting `maxAmount` evenly with exact integer sum.
 */
function computeSeamTiles(x, y, size, direction, resourceType, maxAmount) {
    const coords = [];
    const spanStart = 2;
    const spanEnd = Math.max(spanStart, size - 3);
    if (direction === "south") {
        for (let c = spanStart; c <= spanEnd; c++) coords.push({ x: x + c, y: y + 1, band: "bench" });
        for (let c = spanStart; c <= spanEnd; c++) coords.push({ x: x + c, y: y + 2, band: "floor" });
    } else if (direction === "north") {
        for (let c = spanStart; c <= spanEnd; c++) coords.push({ x: x + c, y: y + size - 2, band: "bench" });
        for (let c = spanStart; c <= spanEnd; c++) coords.push({ x: x + c, y: y + size - 3, band: "floor" });
    } else if (direction === "east") {
        for (let r = spanStart; r <= spanEnd; r++) coords.push({ x: x + 1, y: y + r, band: "bench" });
        for (let r = spanStart; r <= spanEnd; r++) coords.push({ x: x + 2, y: y + r, band: "floor" });
    } else {
        for (let r = spanStart; r <= spanEnd; r++) coords.push({ x: x + size - 2, y: y + r, band: "bench" });
        for (let r = spanStart; r <= spanEnd; r++) coords.push({ x: x + size - 3, y: y + r, band: "floor" });
    }

    const base = Math.floor(maxAmount / coords.length);
    let rem = maxAmount - base * coords.length;
    return coords.map((pos) => {
        const tileAmount = base + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
        return {
            x: pos.x,
            y: pos.y,
            resourceType,
            band: pos.band,
            amount: tileAmount,
            maxAmount: tileAmount,
            depleted: tileAmount <= 0,
            surface: tileAmount <= 0 ? "rock" : resourceType
        };
    });
}

/**
 * Create a canonical 10x10 stepped strip mine or concrete quarry site with
 * ore/stone seam tiles along its benches and floor (HM06).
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
    const maxAmount = amount !== undefined
        ? Math.max(1, Math.trunc(amount))
        : (rich ? Math.round(def.amount * 1.6) : def.amount);
    const value = rich ? Math.round(def.value * 1.6) : def.value;
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    const centerX = tx + Math.floor(size / 2);
    const centerY = ty + Math.floor(size / 2);
    const rampWidth = Math.min(RAMP_WIDTH_TILES, Math.max(2, size - 4));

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
        rampWidth,
        rampTiles: computeRampTiles(tx, ty, size, dir, rampWidth),
        pitBounds: { x: tx + 1, y: ty + 1, width: size - 2, height: size - 2 },
        coreBounds: { x: tx + 2, y: ty + 2, width: size - 4, height: size - 4 },
        seamTiles: computeSeamTiles(tx, ty, size, dir, type, maxAmount),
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
        pitBounds: shift.tile(site.pitBounds),
        coreBounds: shift.tile(site.coreBounds),
        seamTiles: Array.isArray(site.seamTiles)
            ? site.seamTiles.map((tile) => shift.tile(tile))
            : []
    };
}

/** True iff world tile `(tx, ty)` lies inside the pit footprint (unbuildable for ordinary buildings). */
export function isPitFloorTile(site, tx, ty) {
    const p = site.pitBounds;
    if (tx < p.x || ty < p.y || tx >= p.x + p.width || ty >= p.y + p.height) {
        return false;
    }
    for (const rt of site.rampTiles) {
        if (rt.x === tx && rt.y === ty) return false;
    }
    return true;
}

/** True iff world tile `(tx, ty)` is anywhere inside the unbuildable pit bounds. */
export function isPitUnbuildableTile(site, tx, ty) {
    const p = site.pitBounds;
    return tx >= p.x && ty >= p.y && tx < p.x + p.width && ty < p.y + p.height;
}

/** Return `{ site, seam }` if world tile `(tx, ty)` is a seam tile, or `null`. */
export function getSeamAtTile(siteOrSites, tx, ty) {
    const list = Array.isArray(siteOrSites) ? siteOrSites : (siteOrSites ? [siteOrSites] : []);
    for (const site of list) {
        if (!site || !Array.isArray(site.seamTiles)) continue;
        for (const seam of site.seamTiles) {
            if (seam.x === tx && seam.y === ty) {
                return { site, seam };
            }
        }
    }
    return null;
}

/**
 * EC13 query: check whether world tile `(tx, ty)` is a free (undepleted and
 * unoccupied) seam tile for a mobile mine to unpack on.
 * Returns `{ free: true, resourceType, site, seam, amount, maxAmount }` or
 * `{ free: false, resourceType: null, site: null, seam: null, reason }`.
 */
export function queryFreeSeamTile(siteOrSites, tx, ty, isOccupied = null) {
    const hit = getSeamAtTile(siteOrSites, tx, ty);
    if (!hit) {
        return { free: false, resourceType: null, site: null, seam: null, reason: "not-a-seam" };
    }
    const { site, seam } = hit;
    if (seam.depleted || seam.amount <= 0) {
        return { free: false, resourceType: seam.resourceType, site, seam, reason: "depleted" };
    }
    if (typeof isOccupied === "function" && isOccupied(tx, ty, site, seam)) {
        return { free: false, resourceType: seam.resourceType, site, seam, reason: "occupied" };
    }
    return {
        free: true,
        resourceType: seam.resourceType,
        site,
        seam,
        amount: seam.amount,
        maxAmount: seam.maxAmount,
        reason: null
    };
}

/**
 * Harvest up to `requestedAmount` from the seam tile at `(tx, ty)`.
 * Exhausted seam tiles stay as bare rock (`surface = "rock"`).
 */
export function harvestSeamTile(site, tx, ty, requestedAmount) {
    if (!site || !Array.isArray(site.seamTiles) || requestedAmount <= 0) {
        return { harvested: 0, remaining: 0, depleted: true, siteDepleted: Boolean(site?.depleted) };
    }
    const seam = site.seamTiles.find((s) => s.x === tx && s.y === ty);
    if (!seam || seam.depleted || seam.amount <= 0) {
        return { harvested: 0, remaining: seam?.amount ?? 0, depleted: true, siteDepleted: Boolean(site.depleted) };
    }
    const harvested = Math.min(seam.amount, requestedAmount);
    seam.amount -= harvested;
    if (seam.amount <= 0) {
        seam.amount = 0;
        seam.depleted = true;
        seam.surface = "rock";
    }
    site.amount = site.seamTiles.reduce((sum, s) => sum + s.amount, 0);
    site.depleted = site.amount <= 0;
    return {
        harvested,
        remaining: seam.amount,
        depleted: seam.depleted,
        siteDepleted: site.depleted
    };
}

/**
 * Stamp a strip mine site's stepped pit, drivable floor, and wide haul ramp
 * onto an M04 string-grid `terrain[y][x]` using valid walkable TileIds so
 * vehicles can drive down the ramp and across the pit floor while TileMap
 * marks `pitBounds` as `UNBUILDABLE` (HM06).
 */
export function applyStripMineToTerrain(terrain, site) {
    const height = terrain.length;
    const width = height > 0 ? terrain[0].length : 0;
    const setTile = (tx, ty, tile) => {
        if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
            terrain[ty][tx] = tile;
        }
    };

    // 1. Level buildable outer rim around the pit
    for (let ty = site.y - 1; ty <= site.y + site.height; ty++) {
        for (let tx = site.x - 1; tx <= site.x + site.width; tx++) {
            setTile(tx, ty, "sand-1");
        }
    }

    // 2. Outer stepped pit bench terrace (drivable, flagged unbuildable in TileMap)
    const p = site.pitBounds;
    for (let ty = p.y; ty < p.y + p.height; ty++) {
        for (let tx = p.x; tx < p.x + p.width; tx++) {
            setTile(tx, ty, "dirt-6");
        }
    }

    // 3. Inner excavated pit floor (drivable so mobile mine + passing trucks fit)
    const c = site.coreBounds;
    for (let ty = c.y; ty < c.y + c.height; ty++) {
        for (let tx = c.x; tx < c.x + c.width; tx++) {
            setTile(tx, ty, "dirt-2");
        }
    }

    // 4. Carve the wide haul ramp connecting rim to floor
    for (const rt of site.rampTiles) {
        setTile(rt.x, rt.y, "dirt-2");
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
 * Place fair strip mine sites on a generated map (HM01, HM06 / Q59, Q62):
 * - Near every player start: 1 `steel` strip mine + 1 `concrete` quarry
 * - Mid-map ring: equidistant `copper` expansion strip mines
 * - On maps wider than 256 tiles: additional symmetric outer copper ring so
 *   total sites grow with map size while keeping 2p at 6 sites on both 48x36
 *   and 256x256 maps.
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

    const overlapsStart = (rect) => {
        for (const pos of startingPositions) {
            if (
                pos.x >= rect.x - 1 && pos.x < rect.x + rect.width + 1 &&
                pos.y >= rect.y - 1 && pos.y < rect.y + rect.height + 1
            ) {
                return true;
            }
        }
        return false;
    };

    const maxX = Math.max(margin, width - size - margin);
    const maxY = Math.max(margin, height - size - margin);
    const minDim = Math.min(width, height);
    const distFromStart = Math.max(8, Math.min(13, Math.floor(minDim * 0.24)));

    const tryPlace = (idealCenterX, idealCenterY, resourceType, meta) => {
        const baseX = symBoxStart(idealCenterX, size, centerX);
        const baseY = symBoxStart(idealCenterY, size, centerY);
        let bestX = clampInt(baseX, margin, maxX);
        let bestY = clampInt(baseY, margin, maxY);
        let found = false;

        for (let r = 0; r <= 18 && !found; r++) {
            for (let oy = -r; oy <= r && !found; oy++) {
                for (let ox = -r; ox <= r && !found; ox++) {
                    if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
                    const cx = clampInt(baseX + ox, margin, maxX);
                    const cy = clampInt(baseY + oy, margin, maxY);
                    const cand = { x: cx, y: cy, width: size, height: size };
                    if (sites.some((s) => rectsOverlap(s, cand, 1))) continue;
                    if (overlapsResource(cand)) continue;
                    if (overlapsStart(cand)) continue;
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
        const expCount = startingPositions.length === 8 ? 4 : startingPositions.length;
        const expRadius = Math.floor(minDim * 0.28);
        const phaseOffset = Math.PI / startingPositions.length;
        for (let i = 0; i < expCount; i++) {
            const angle = (i * 2 * Math.PI) / expCount + phaseOffset;
            const ex = centerX + symRound(Math.cos(angle) * expRadius);
            const ey = centerY + symRound(Math.sin(angle) * expRadius);
            tryPlace(ex, ey, "copper", {
                id: `copper-exp-${i}`,
                expansion: true,
                rampTargetX: centerX,
                rampTargetY: centerY
            });
        }

        // Extra symmetric outer copper ring only on maps larger than 256x256
        if (minDim > 256) {
            const outerCount = minDim >= 512 ? 4 : 4;
            const outerRadius = Math.floor(minDim * 0.36);
            for (let i = 0; i < outerCount; i++) {
                const angle = (i * 2 * Math.PI) / outerCount + Math.PI / 4;
                const ex = centerX + symRound(Math.cos(angle) * outerRadius);
                const ey = centerY + symRound(Math.sin(angle) * outerRadius);
                tryPlace(ex, ey, "copper", {
                    id: `copper-outer-${i}`,
                    expansion: true,
                    rampTargetX: centerX,
                    rampTargetY: centerY
                });
            }
        }
    }

    return sites;
}

/**
 * BFS reachability check from a player start tile to a site's ramp and seam tiles.
 * Treats water, rocks, and trees as impassable for the metal truck.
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
