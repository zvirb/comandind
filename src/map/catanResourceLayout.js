/**
 * Interlocking Catan hex-board resource layout for curated skirmish maps (M11).
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 *
 * Phase A — Per-player starter 6-hex ring (distinct 60° bearings around HQ):
 *   1. Green Cherenkovite (25-tile diamond, ~14t inward, >= 10t clear of HQ)
 *   2. Steel strip mine (14x14 organic pit, ~18t, ownerPlayerId = pid)
 *   3. Concrete quarry (14x14 organic pit, ~18t, ownerPlayerId = pid)
 *   4. Copper strip mine (14x14 organic pit, ~25t, expansion / ownerPlayerId = null)
 *   5. Diesel oil seep (3x3 level pad, ~18t, ownerPlayerId = pid)
 *   6. Wild herd / Food (2x2 grazing spot, ~15t, ownerPlayerId = pid)
 *
 * Phase B — Curated crystal vaults, bolide craters, Blossom Trees, and offshore
 *   Marine Oil Seeps (avoiding authored highways).
 *
 * Phase C — Symmetric Catan expansion hex orbits across contested mid-map:
 *   Non-adjacent orbits cycling ["copper", "steel", "concrete", "diesel", "food"],
 *   placed all-or-nothing across all 4 rotational symmetry slots so extra
 *   resources remain balanced across the whole map and >= 28t from every start.
 */

import { DEFAULT_TILE_SIZE } from "./TileMap.js";
import { applyStripMineToTerrain, createStripMineSite } from "./stripMines.js";
import {
    createBlossomTree,
    createDieselSeep,
    createWildHerd,
    placeBolideCraters,
    placeMarineOilSeeps
} from "./mapFeatures.js";
import {
    STARTER_FIELD_STEP,
    START_CRYSTAL_CLEAR_RADIUS,
    createResourceTile
} from "../mapgen/ResourcePlacer.js";
import { baseTile, tileKind } from "../mapgen/TileIds.js";

/** Exported minimum center-to-start clearances (tiles) for starter deposits. */
export const CATAN_STARTER_MIN_DIST = Object.freeze({
    crystal: 14,
    food: 14,
    steel: 17,
    concrete: 17,
    diesel: 18,
    copper: 24,
    marine: 24
});

/** No mid-map expansion deposit may sit closer than this to any player start. */
export const CATAN_EXPANSION_MIN_START_DIST = 28;

/** Axial hex lattice spacing for compact (<= 256) and large (> 256) maps. */
export const CATAN_HEX_SPACING_SMALL = 34;
export const CATAN_HEX_SPACING_LARGE = 42;

/** Deterministic Catan expansion resource cycle. */
export const CATAN_EXPANSION_CYCLE = Object.freeze([
    "copper",
    "steel",
    "concrete",
    "diesel",
    "food"
]);

const BIOME_GROUND_TILE = Object.freeze({
    temperate: "sand-2",
    desert: "sand-5",
    winter: "sand-7"
});

const MINE_CLEAR_MARGIN = 4;
const MAP_EDGE_MARGIN = 3;
const STARTER_RING_SEARCH_RADIUS = 24;
const EXPANSION_ORBIT_NUDGE_RADIUS = 6;
const SQRT3 = Math.sqrt(3);

function makeDiamondOffsets(radius) {
    const offsets = [];
    for (let oy = -radius; oy <= radius; oy++) {
        const reach = radius - Math.abs(oy);
        for (let ox = -reach; ox <= reach; ox++) {
            offsets.push([ox, oy]);
        }
    }
    return offsets;
}

const DIAMOND_RADIUS_3 = makeDiamondOffsets(3);

function inBounds(width, height, x, y) {
    return x >= 0 && x < width && y >= 0 && y < height;
}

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

function pickRampDirection(fromX, fromY, toX, toY) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    if (Math.abs(dx) >= Math.abs(dy)) {
        return dx >= 0 ? "east" : "west";
    }
    return dy >= 0 ? "south" : "north";
}

function isBlockingTerrain(tileId, allowRoad = false) {
    if (!tileId || typeof tileId !== "string") return false;
    if (tileId.startsWith("water-") || tileId.startsWith("shore-") || tileId.startsWith("rock-") || tileId.startsWith("cliff-") || tileId.startsWith("tree-")) {
        return true;
    }
    if (!allowRoad && (tileId.startsWith("road-") || tileId.startsWith("bridge-"))) {
        return true;
    }
    return false;
}

function rectTouchesBlockedTerrain(terrain2d, width, height, rect, pad = 0, allowRoad = false) {
    const y0 = Math.max(0, rect.y - pad);
    const y1 = Math.min(height - 1, rect.y + rect.height - 1 + pad);
    const x0 = Math.max(0, rect.x - pad);
    const x1 = Math.min(width - 1, rect.x + rect.width - 1 + pad);
    for (let y = y0; y <= y1; y++) {
        const row = terrain2d[y];
        if (!row) continue;
        for (let x = x0; x <= x1; x++) {
            if (isBlockingTerrain(row[x], allowRoad)) return true;
        }
    }
    return false;
}

function overlapsAnyCrystal(rect, resources, pad = 1) {
    for (const field of resources) {
        if (!Array.isArray(field)) continue;
        for (const node of field) {
            if (!node) continue;
            if (
                node.x >= rect.x - pad && node.x < rect.x + rect.width + pad &&
                node.y >= rect.y - pad && node.y < rect.y + rect.height + pad
            ) {
                return true;
            }
        }
    }
    return false;
}

function clearRect(terrain2d, width, height, rect, tileId) {
    for (let y = rect.y; y < rect.y + rect.height; y++) {
        if (y < 0 || y >= height) continue;
        for (let x = rect.x; x < rect.x + rect.width; x++) {
            if (x < 0 || x >= width) continue;
            if (terrain2d[y][x] !== "road-1" && terrain2d[y][x] !== "bridge-1") {
                terrain2d[y][x] = tileId;
            }
        }
    }
}

function clearAroundMine(terrain2d, site, groundTile) {
    const inPit = (x, y) => (
        x >= site.x - 1 && x <= site.x + site.width &&
        y >= site.y - 1 && y <= site.y + site.height
    );
    const clearTile = baseTile("dirt") || groundTile;
    for (let y = site.y - MINE_CLEAR_MARGIN; y < site.y + site.height + MINE_CLEAR_MARGIN; y++) {
        for (let x = site.x - MINE_CLEAR_MARGIN; x < site.x + site.width + MINE_CLEAR_MARGIN; x++) {
            const cur = terrain2d[y]?.[x];
            if (!cur || cur === "road-1" || cur === "bridge-1") continue;
            const kind = tileKind(cur);
            if ((kind === "water" || kind === "rock" || kind === "tree") && !inPit(x, y)) {
                terrain2d[y][x] = clearTile;
            }
        }
    }
}

function ensureDryBuildableUnderCrystal(terrain2d, tx, ty, groundTile) {
    const cur = terrain2d[ty][tx];
    const kind = tileKind(cur);
    if (kind === "water" || kind === "shore" || kind === "rock" || kind === "tree" || cur === "bridge-1") {
        terrain2d[ty][tx] = groundTile;
    }
}

function pickBlossomTreeAnchor(field, startingPositions) {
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

/** Convert world offset `(dx, dy)` relative to map center to nearest axial hex `(q, r)`. */
function worldToAxialHex(dx, dy, spacing) {
    const qf = ((SQRT3 / 3) * dx - (1 / 3) * dy) / spacing;
    const rf = ((2 / 3) * dy) / spacing;
    const sf = -qf - rf;

    let q = Math.round(qf);
    let r = Math.round(rf);
    const s = Math.round(sf);
    const dq = Math.abs(q - qf);
    const dr = Math.abs(r - rf);
    const ds = Math.abs(s - sf);

    if (dq > dr && dq > ds) q = -r - s;
    else if (dr > ds) r = -q - s;

    return { q, r };
}

function axialHexToWorld(q, r, centerX, centerY, spacing) {
    return {
        x: centerX + Math.round(spacing * (SQRT3 * q + (SQRT3 / 2) * r)),
        y: centerY + Math.round(spacing * (1.5 * r))
    };
}

/**
 * Lay out interlocking Catan hex-board resources on a pre-generated map.
 *
 * Returns `{ resources, stripMines, dieselSeeps, marineOilSeeps, wildHerds, blossomTrees, bolideCraters, hexCells }`.
 */
export function layoutCatanBoardResources(terrain2d, startingPositions = [], options = {}) {
    const height = options.height ?? terrain2d.length;
    const width = options.width ?? (terrain2d[0]?.length || 0);
    const biome = options.biome ?? options.climate ?? "temperate";
    const previewCrystals = options.previewCrystals || [];
    const tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
    const groundTile = BIOME_GROUND_TILE[biome] || BIOME_GROUND_TILE.temperate;
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const minDim = Math.min(width, height);
    const hexSpacing = minDim > 256 ? CATAN_HEX_SPACING_LARGE : CATAN_HEX_SPACING_SMALL;

    const resources = [];
    const stripMines = [];
    const dieselSeeps = [];
    const wildHerds = [];
    const blossomTrees = [];
    const hexCells = [];
    const occupiedRects = [];
    const occupiedCrystalKeys = new Set();

    // Reserve a clear 10-tile-radius base pad (21x21 bounding box) around each start for starter ring placement
    // Wait: steel/concrete/food/diesel sit at 15..18t away, so base inner clearing box is radius 7 (15x15)
    // while min center distance checks enforce exact CATAN_STARTER_MIN_DIST clearances.
    const startPad = minDim >= 96 ? 7 : 5;
    const startRects = startingPositions.map((p) => ({
        x: p.x - startPad,
        y: p.y - startPad,
        width: startPad * 2 + 1,
        height: startPad * 2 + 1
    }));

    const isRectFree = (rect, {
        pad = 1,
        minStartCenterDist = 0,
        allowRoad = false,
        allowWater = false,
        roadPad = 0,
        checkCrystal = true
    } = {}) => {
        if (
            rect.x < MAP_EDGE_MARGIN ||
            rect.y < MAP_EDGE_MARGIN ||
            rect.x + rect.width > width - MAP_EDGE_MARGIN ||
            rect.y + rect.height > height - MAP_EDGE_MARGIN
        ) {
            return false;
        }
        if (startRects.some((r) => rectsOverlap(r, rect, 0))) return false;
        if (occupiedRects.some((r) => rectsOverlap(r, rect, pad))) return false;
        if (checkCrystal && overlapsAnyCrystal(rect, resources, Math.max(1, pad))) return false;

        if (minStartCenterDist > 0) {
            const rcx = rect.x + (rect.width - 1) / 2;
            const rcy = rect.y + (rect.height - 1) / 2;
            for (const sp of startingPositions) {
                if (Math.hypot(rcx - sp.x, rcy - sp.y) < minStartCenterDist) {
                    return false;
                }
            }
        }

        if (!allowWater && rectTouchesBlockedTerrain(terrain2d, width, height, rect, roadPad, allowRoad)) {
            return false;
        }
        return true;
    };

    const findSpotAround = (idealCx, idealCy, w, h, {
        refPos = null,
        targetDist = null,
        minDist = 0,
        maxSearch = STARTER_RING_SEARCH_RADIUS,
        pad = 1,
        roadPad = 0,
        allowRoad = false,
        minStartCenterDist = 0
    } = {}) => {
        const localMaxX = Math.max(MAP_EDGE_MARGIN, width - w - MAP_EDGE_MARGIN);
        const localMaxY = Math.max(MAP_EDGE_MARGIN, height - h - MAP_EDGE_MARGIN);
        const baseX = clampInt(Math.round(idealCx - (w - 1) / 2), MAP_EDGE_MARGIN, localMaxX);
        const baseY = clampInt(Math.round(idealCy - (h - 1) / 2), MAP_EDGE_MARGIN, localMaxY);

        for (let r = 0; r <= maxSearch; r++) {
            let best = null;
            let bestDistErr = Infinity;
            let bestIdealDist = Infinity;
            let bestCenterDist = Infinity;
            for (let oy = -r; oy <= r; oy++) {
                for (let ox = -r; ox <= r; ox++) {
                    if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
                    const x = baseX + ox;
                    const y = baseY + oy;
                    if (x < MAP_EDGE_MARGIN || x > localMaxX || y < MAP_EDGE_MARGIN || y > localMaxY) continue;
                    const rect = { x, y, width: w, height: h };
                    const cx = x + (w - 1) / 2;
                    const cy = y + (h - 1) / 2;
                    if (refPos && minDist > 0 && Math.hypot(cx - refPos.x, cy - refPos.y) < minDist) continue;
                    if (!isRectFree(rect, { pad, allowRoad, roadPad, minStartCenterDist })) continue;
                    const distErr = refPos && Number.isFinite(targetDist)
                        ? Math.abs(Math.hypot(cx - refPos.x, cy - refPos.y) - targetDist)
                        : Math.hypot(cx - idealCx, cy - idealCy);
                    const idealDist = Math.hypot(cx - idealCx, cy - idealCy);
                    const centerDist = Math.hypot(cx - centerX, cy - centerY);
                    if (
                        distErr < bestDistErr - 1e-6 ||
                        (Math.abs(distErr - bestDistErr) <= 1e-6 && idealDist < bestIdealDist - 1e-6) ||
                        (Math.abs(distErr - bestDistErr) <= 1e-6 && Math.abs(idealDist - bestIdealDist) <= 1e-6 && centerDist < bestCenterDist - 1e-6)
                    ) {
                        bestDistErr = distErr;
                        bestIdealDist = idealDist;
                        bestCenterDist = centerDist;
                        best = { x, y, cx, cy };
                    }
                }
            }
            if (best) return best;
        }
        return null;
    };

    const placeStripMineAt = ({ id, x, y, width: mw, height: mh, resourceType, ownerPlayerId, expansion, rampTargetX, rampTargetY, lobeMode, rampCount, pocketCount }) => {
        const cx = x + (mw - 1) / 2;
        const cy = y + (mh - 1) / 2;
        const dir = pickRampDirection(cx, cy, rampTargetX, rampTargetY);
        const site = createStripMineSite({
            id,
            x,
            y,
            resourceType,
            rampDirection: dir,
            ownerPlayerId,
            expansion,
            width: mw,
            height: mh,
            shapeId: `catan-${resourceType}-${mw}x${mh}`,
            lobeMode,
            rampCount,
            pocketCount,
            mirrorSecondary: (dir === "east" || dir === "west") && (cy > centerY)
        });
        stripMines.push(site);
        occupiedRects.push({ x, y, width: mw, height: mh });
        applyStripMineToTerrain(terrain2d, site);
        clearAroundMine(terrain2d, site, groundTile);
        return site;
    };

    const recordHexCell = (x, y, resourceType, ring) => {
        const { q, r } = worldToAxialHex(x - centerX, y - centerY, hexSpacing);
        hexCells.push({ q, r, x: Math.round(x), y: Math.round(y), resourceType, ring });
    };

    // ------------------------------------------------------------------
    // Phase A: Per-player starter Catan 6-hex ring
    // ------------------------------------------------------------------
    const crystalClearRadius = minDim >= 96
        ? START_CRYSTAL_CLEAR_RADIUS
        : Math.min(START_CRYSTAL_CLEAR_RADIUS, Math.max(4, Math.floor(minDim * 0.1)));
    const isInsideCrystalClear = (tx, ty) => startingPositions.some((p) => (
        Math.hypot(tx - p.x, ty - p.y) < crystalClearRadius
    ));

    // A.1 Starter green Cherenkovite fields (25-tile diamond, ~14t inward)
    for (const pos of startingPositions) {
        const baseAngle = Math.atan2(pos.y - centerY, pos.x - centerX);
        const cAngle = baseAngle + Math.PI;
        const targetDist = STARTER_FIELD_STEP;
        const baseFx = pos.x + symRound(Math.cos(cAngle) * targetDist);
        const baseFy = pos.y + symRound(Math.sin(cAngle) * targetDist);
        let fx = clampInt(baseFx, 4, width - 5);
        let fy = clampInt(baseFy, 4, height - 5);
        let bestErr = Infinity;
        let bestCenterDist = Infinity;
        for (let oy = -2; oy <= 2; oy++) {
            for (let ox = -2; ox <= 2; ox++) {
                const cx = clampInt(baseFx + ox, 4, width - 5);
                const cy = clampInt(baseFy + oy, 4, height - 5);
                const err = Math.abs(Math.hypot(cx - pos.x, cy - pos.y) - targetDist);
                const cd = Math.hypot(cx - centerX, cy - centerY);
                if (err < bestErr - 1e-6 || (Math.abs(err - bestErr) <= 1e-6 && cd < bestCenterDist)) {
                    bestErr = err;
                    bestCenterDist = cd;
                    fx = cx;
                    fy = cy;
                }
            }
        }
        const field = [];
        for (const [ox, oy] of DIAMOND_RADIUS_3) {
            const tx = fx + ox;
            const ty = fy + oy;
            if (!inBounds(width, height, tx, ty) || isInsideCrystalClear(tx, ty)) continue;
            const key = `${tx},${ty}`;
            if (occupiedCrystalKeys.has(key)) continue;
            occupiedCrystalKeys.add(key);
            ensureDryBuildableUnderCrystal(terrain2d, tx, ty, groundTile);
            field.push(createResourceTile(tx, ty, "green", "resource-1", 1.0));
        }
        if (field.length > 0) {
            resources.push(field);
            recordHexCell(fx, fy, "crystal", 0);
        }
    }

    // A.2 Starter Steel, Concrete, Copper, Diesel, and Wild Herd (Food) on 6 distinct bearings
    const STARTER_SPECS = [
        { key: "steel", type: "steel", angle: Math.PI / 3, targetDist: 18, minDist: CATAN_STARTER_MIN_DIST.steel, w: 14, h: 14, owner: true },
        { key: "concrete", type: "concrete", angle: -Math.PI / 3, targetDist: 18, minDist: CATAN_STARTER_MIN_DIST.concrete, w: 14, h: 14, owner: true },
        { key: "copper", type: "copper", angle: (2 * Math.PI) / 3, targetDist: 25, minDist: CATAN_STARTER_MIN_DIST.copper, w: 14, h: 14, owner: false },
        { key: "diesel", type: "diesel", angle: -(2 * Math.PI) / 3, targetDist: 18, minDist: CATAN_STARTER_MIN_DIST.diesel, w: 3, h: 3, owner: true },
        { key: "food", type: "food", angle: -(5 * Math.PI) / 6, targetDist: 15, minDist: CATAN_STARTER_MIN_DIST.food, w: 2, h: 2, owner: true }
    ];

    for (const pos of startingPositions) {
        const pid = pos.playerId ?? pos.id ?? 0;
        const baseAngle = Math.atan2(pos.y - centerY, pos.x - centerX);

        for (const spec of STARTER_SPECS) {
            const bearing = baseAngle + spec.angle;
            const idealCx = pos.x + symRound(Math.cos(bearing) * spec.targetDist);
            const idealCy = pos.y + symRound(Math.sin(bearing) * spec.targetDist);
            const roadPad = spec.type === "food" ? 1 : 0;
            const safeMinDist = spec.w >= 12 ? spec.minDist + 1 : spec.minDist;

            let spot = findSpotAround(idealCx, idealCy, spec.w, spec.h, {
                refPos: pos,
                targetDist: spec.targetDist,
                minDist: safeMinDist,
                maxSearch: STARTER_RING_SEARCH_RADIUS,
                pad: 1,
                roadPad,
                allowRoad: false
            });
            // Fallback allowing road adjacency (still never on road tiles) if tight corner
            if (!spot && roadPad > 0) {
                spot = findSpotAround(idealCx, idealCy, spec.w, spec.h, {
                    refPos: pos,
                    targetDist: spec.targetDist,
                    minDist: safeMinDist,
                    maxSearch: STARTER_RING_SEARCH_RADIUS + 8,
                    pad: 1,
                    roadPad: 0,
                    allowRoad: false
                });
            }
            // Final fallback expanding search radius further (preserving minDist & zero overlaps)
            if (!spot) {
                spot = findSpotAround(idealCx, idealCy, spec.w, spec.h, {
                    refPos: pos,
                    targetDist: spec.targetDist,
                    minDist: safeMinDist,
                    maxSearch: Math.max(40, Math.floor(minDim * 0.3)),
                    pad: 0,
                    allowRoad: false
                });
            }
            if (!spot) continue;

            if (spec.type === "steel" || spec.type === "concrete" || spec.type === "copper") {
                const isCopper = spec.type === "copper";
                const site = placeStripMineAt({
                    id: isCopper ? `copper-near-${pid}` : `${spec.type}-p${pid}`,
                    x: spot.x,
                    y: spot.y,
                    width: spec.w,
                    height: spec.h,
                    resourceType: spec.type,
                    ownerPlayerId: spec.owner ? pid : null,
                    expansion: !spec.owner,
                    rampTargetX: pos.x,
                    rampTargetY: pos.y,
                    lobeMode: spec.type === "concrete" ? "canyon" : "wings",
                    rampCount: 1,
                    pocketCount: 2
                });
                recordHexCell(site.centerX, site.centerY, spec.type, 0);
            } else if (spec.type === "diesel") {
                const sx = spot.x + 1;
                const sy = spot.y + 1;
                const seep = createDieselSeep({
                    id: `diesel-p${pid}`,
                    x: sx,
                    y: sy,
                    ownerPlayerId: pid
                });
                dieselSeeps.push(seep);
                occupiedRects.push({ x: spot.x, y: spot.y, width: 3, height: 3 });
                clearRect(terrain2d, width, height, { x: spot.x, y: spot.y, width: 3, height: 3 }, groundTile);
                recordHexCell(sx, sy, "diesel", 0);
            } else if (spec.type === "food") {
                const herd = createWildHerd({
                    id: `herd-p${pid}`,
                    x: spot.x,
                    y: spot.y,
                    ownerPlayerId: pid
                });
                wildHerds.push(herd);
                occupiedRects.push({ x: spot.x, y: spot.y, width: 2, height: 2 });
                clearRect(terrain2d, width, height, { x: spot.x - 1, y: spot.y - 1, width: 4, height: 4 }, groundTile);
                recordHexCell(spot.x + 0.5, spot.y + 0.5, "food", 0);
            }
        }
    }

    // ------------------------------------------------------------------
    // Phase B: Curated crystal vaults, bolide craters, Blossom Trees, marine oil seeps
    // ------------------------------------------------------------------
    for (const crystal of previewCrystals) {
        const cx = Math.round(crystal.x * width);
        const cy = Math.round(crystal.y * height);
        const type = crystal.rich ? "blue" : "green";
        const tileId = crystal.rich ? "resource-rich-1" : "resource-1";
        const cluster = [];
        for (const [ox, oy] of DIAMOND_RADIUS_3) {
            const tx = cx + ox;
            const ty = cy + oy;
            if (!inBounds(width, height, tx, ty) || isInsideCrystalClear(tx, ty)) continue;
            const key = `${tx},${ty}`;
            if (occupiedCrystalKeys.has(key)) continue;
            const nodeRect = { x: tx, y: ty, width: 1, height: 1 };
            if (occupiedRects.some((r) => rectsOverlap(r, nodeRect, 1))) continue;
            occupiedCrystalKeys.add(key);
            ensureDryBuildableUnderCrystal(terrain2d, tx, ty, groundTile);
            const node = createResourceTile(tx, ty, type, tileId, 1.0);
            if (crystal.rich) node.rich = true;
            cluster.push(node);
        }
        if (cluster.length > 0) {
            resources.push(cluster);
        }
    }

    const bolideCraters = placeBolideCraters(terrain2d, resources, startingPositions, {
        width,
        height,
        stripMines,
        climate: biome
    });
    for (const crater of bolideCraters) {
        occupiedRects.push({ x: crater.x, y: crater.y, width: crater.width, height: crater.height });
    }

    for (let i = 0; i < resources.length; i++) {
        const field = resources[i];
        if (!Array.isArray(field) || field.length === 0) continue;
        const isGreen = field.some((t) => t && t.type === "green");
        const isBlue = field.some((t) => t && t.type === "blue");
        if (!isGreen || isBlue) continue;
        const anchor = pickBlossomTreeAnchor(field, startingPositions);
        blossomTrees.push(createBlossomTree({
            id: `blossom-f${i}`,
            x: anchor.x,
            y: anchor.y,
            fieldIndex: i,
            tileSize
        }));
    }

    const marineOilSeeps = placeMarineOilSeeps(terrain2d, startingPositions, {
        width,
        height,
        resources,
        occupiedRects,
        avoidRoads: true,
        minStartDist: CATAN_STARTER_MIN_DIST.marine,
        targetStartDist: 26
    });
    for (const seep of marineOilSeeps) {
        const wb = seep.waterBody || { x: seep.x, y: seep.y, width: seep.width, height: seep.height };
        occupiedRects.push(wb);
        recordHexCell(seep.centerX, seep.centerY, "marine-oil", 0);
    }

    // ------------------------------------------------------------------
    // Phase C: Interlocking Catan expansion hex orbits across contested mid-map
    // ------------------------------------------------------------------
    const orbitQueue = minDim > 256
        ? ["copper", "steel", "concrete", "diesel", "food", "copper"]
        : ["copper", "steel", "concrete", "diesel", "food"];

    // Generate candidate 4-fold rotationally symmetric orbits seeded from an axial hex lattice
    const maxLatticeRing = Math.ceil((minDim * 0.46) / hexSpacing);
    const orbitCandidates = [];
    const seenOrbitKeys = new Set();

    for (let r = -maxLatticeRing; r <= maxLatticeRing; r++) {
        for (let q = -maxLatticeRing; q <= maxLatticeRing; q++) {
            if (q === 0 && r === 0) continue;
            const pt = axialHexToWorld(q, r, centerX, centerY, hexSpacing);
            const dx = pt.x - centerX;
            const dy = pt.y - centerY;
            // Canonicalize into first quadrant (dx > 0, dy >= 0) so each 4-fold orbit appears once
            if (dx <= 0 || dy < 0) continue;
            const rad = Math.hypot(dx, dy);
            if (rad < hexSpacing * 0.7 || rad > minDim * 0.44) continue;
            const key = `${Math.round(dx / 12)},${Math.round(dy / 12)}`;
            if (seenOrbitKeys.has(key)) continue;
            seenOrbitKeys.add(key);

            orbitCandidates.push({
                q,
                r,
                rad,
                angle: Math.atan2(dy, dx),
                slots: [
                    { x: centerX + dx, y: centerY + dy },
                    { x: centerX - dy, y: centerY + dx },
                    { x: centerX - dx, y: centerY - dy },
                    { x: centerX + dy, y: centerY - dx }
                ]
            });
        }
    }

    // Add mid-axis / diagonal ring fallbacks so tight maps with central lakes/cliffs still fit every orbit
    const fallbackRadii = [
        Math.round(minDim * 0.22),
        Math.round(minDim * 0.28),
        Math.round(minDim * 0.34),
        Math.round(minDim * 0.39)
    ];
    const fallbackAngles = [Math.PI / 4, Math.PI / 8, (3 * Math.PI) / 8, 0.08, Math.PI / 2 - 0.08];
    for (const rad of fallbackRadii) {
        for (const ang of fallbackAngles) {
            const dx = Math.round(Math.cos(ang) * rad);
            const dy = Math.round(Math.sin(ang) * rad);
            if (dx <= 0 || dy < 0) continue;
            orbitCandidates.push({
                q: worldToAxialHex(dx, dy, hexSpacing).q,
                r: worldToAxialHex(dx, dy, hexSpacing).r,
                rad: Math.hypot(dx, dy),
                angle: ang,
                slots: [
                    { x: centerX + dx, y: centerY + dy },
                    { x: centerX - dy, y: centerY + dx },
                    { x: centerX - dx, y: centerY - dy },
                    { x: centerX + dy, y: centerY - dx }
                ]
            });
        }
    }

    orbitCandidates.sort((a, b) => a.rad - b.rad || a.angle - b.angle);

    const expMineSize = minDim > 256 ? 16 : 14;
    const expansionCells = [];
    const expCounters = { copper: 0, steel: 0, concrete: 0, diesel: 0, food: 0 };
    const usedOrbitIdx = new Set();

    const adjacencyDist = hexSpacing * 1.45;
    const isAdjacentToSameType = (x, y, resourceType) => expansionCells.some((cell) => (
        cell.resourceType === resourceType && Math.hypot(cell.x - x, cell.y - y) < adjacencyDist
    ));

    const footprintFor = (resourceType) => {
        if (resourceType === "copper" || resourceType === "steel" || resourceType === "concrete") {
            return { w: expMineSize, h: expMineSize, pad: 2, roadPad: 0 };
        }
        if (resourceType === "diesel") {
            return { w: 3, h: 3, pad: 2, roadPad: 0 };
        }
        return { w: 2, h: 2, pad: 2, roadPad: 1 };
    };

    for (let oi = 0; oi < orbitQueue.length; oi++) {
        const resourceType = orbitQueue[oi];
        const { w, h, pad, roadPad } = footprintFor(resourceType);

        // Try strict non-adjacent orbit first, then relaxed spacing if the map is tight
        for (const enforceNonAdjacent of [true, false]) {
            let placedOrbit = false;
            for (let ci = 0; ci < orbitCandidates.length; ci++) {
                if (usedOrbitIdx.has(ci)) continue;
                const cand = orbitCandidates[ci];

                // All 4 slots must fit atomically (all-or-nothing)
                const slotSpots = [];
                let allValid = true;
                for (let si = 0; si < cand.slots.length; si++) {
                    const raw = cand.slots[si];
                    const spot = findSpotAround(raw.x, raw.y, w, h, {
                        maxSearch: EXPANSION_ORBIT_NUDGE_RADIUS,
                        pad,
                        roadPad,
                        allowRoad: false,
                        minStartCenterDist: CATAN_EXPANSION_MIN_START_DIST
                    });
                    if (!spot) {
                        allValid = false;
                        break;
                    }
                    // Ensure no overlap between sibling slots in the same orbit
                    const rect = { x: spot.x, y: spot.y, width: w, height: h };
                    if (slotSpots.some((prev) => rectsOverlap(prev.rect, rect, Math.max(1, pad)))) {
                        allValid = false;
                        break;
                    }
                    if (enforceNonAdjacent && isAdjacentToSameType(spot.cx, spot.cy, resourceType)) {
                        allValid = false;
                        break;
                    }
                    slotSpots.push({ ...spot, rect });
                }

                if (!allValid) continue;

                // Commit the entire 4-slot expansion orbit
                usedOrbitIdx.add(ci);
                for (const spot of slotSpots) {
                    const idx = expCounters[resourceType]++;
                    if (resourceType === "copper" || resourceType === "steel" || resourceType === "concrete") {
                        const site = placeStripMineAt({
                            id: `${resourceType}-exp-${idx}`,
                            x: spot.x,
                            y: spot.y,
                            width: w,
                            height: h,
                            resourceType,
                            ownerPlayerId: null,
                            expansion: true,
                            rampTargetX: centerX,
                            rampTargetY: centerY,
                            lobeMode: resourceType === "copper" ? "cross" : (resourceType === "concrete" ? "canyon" : "wings"),
                            rampCount: 2,
                            pocketCount: minDim > 256 ? 3 : 2
                        });
                        expansionCells.push({ x: site.centerX, y: site.centerY, resourceType });
                        recordHexCell(site.centerX, site.centerY, resourceType, 1 + Math.floor(oi / CATAN_EXPANSION_CYCLE.length));
                    } else if (resourceType === "diesel") {
                        const sx = spot.x + 1;
                        const sy = spot.y + 1;
                        dieselSeeps.push(createDieselSeep({
                            id: `diesel-exp-${idx}`,
                            x: sx,
                            y: sy,
                            ownerPlayerId: null
                        }));
                        occupiedRects.push(spot.rect);
                        clearRect(terrain2d, width, height, spot.rect, groundTile);
                        expansionCells.push({ x: sx, y: sy, resourceType });
                        recordHexCell(sx, sy, resourceType, 1 + Math.floor(oi / CATAN_EXPANSION_CYCLE.length));
                    } else {
                        wildHerds.push(createWildHerd({
                            id: `herd-exp-${idx}`,
                            x: spot.x,
                            y: spot.y,
                            ownerPlayerId: null
                        }));
                        occupiedRects.push(spot.rect);
                        clearRect(terrain2d, width, height, { x: spot.x - 1, y: spot.y - 1, width: 4, height: 4 }, groundTile);
                        expansionCells.push({ x: spot.x + 0.5, y: spot.y + 0.5, resourceType });
                        recordHexCell(spot.x + 0.5, spot.y + 0.5, resourceType, 1 + Math.floor(oi / CATAN_EXPANSION_CYCLE.length));
                    }
                }
                placedOrbit = true;
                break;
            }
            if (placedOrbit) break;
        }
    }

    return {
        resources,
        stripMines,
        dieselSeeps,
        marineOilSeeps,
        wildHerds,
        blossomTrees,
        bolideCraters,
        hexCells
    };
}
