/**
 * M58 — Town buildings turn to the street they stand on.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Facings run 0..7 clockwise from East:
 *   0: E, 1: SE, 2: S, 3: SW, 4: W, 5: NW, 6: N, 7: NE
 */

export const FACING_VECTORS = Object.freeze([
    { dx: 1, dy: 0 },   // 0 E
    { dx: 1, dy: 1 },   // 1 SE
    { dx: 0, dy: 1 },   // 2 S
    { dx: -1, dy: 1 },  // 3 SW
    { dx: -1, dy: 0 },  // 4 W
    { dx: -1, dy: -1 }, // 5 NW
    { dx: 0, dy: -1 },  // 6 N
    { dx: 1, dy: -1 }   // 7 NE
]);

export function normalizeFacing(facing) {
    const n = Number.isFinite(facing) ? Math.round(facing) : 0;
    return ((n % 8) + 8) % 8;
}

/**
 * Migrate legacy building records from old maps/saves to facing 0.
 */
export function migrateBuildingFacing(building) {
    if (!building || typeof building !== "object") return building;
    return {
        ...building,
        facing: Number.isFinite(building.facing) ? normalizeFacing(building.facing) : 0
    };
}

/**
 * Rotate a building facing by `steps` (editor hotkey helper).
 */
export function rotateBuildingFacing(building, steps = 1) {
    return {
        ...building,
        facing: normalizeFacing((building?.facing || 0) + steps)
    };
}

/**
 * Convert a direction vector (dx, dy) into the nearest 8-way facing (0..7).
 */
export function vectorToFacing(dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return 0;
    const angle = Math.atan2(dy, dx);
    return normalizeFacing(Math.round((angle / (Math.PI * 2)) * 8));
}

/**
 * Return the oriented footprint and exact list of covered tiles for a building
 * at origin `(x, y)` with base `(width, depth)` and `facing` `0..7`.
 * - Quarter turns (2, 6): swaps width and depth.
 * - Diagonals (1, 3, 5, 7): computes rotated wall-covered tiles for collisions,
 *   pathing, shots, and click hit-testing.
 */
export function getOrientedFootprint(width = 1, depth = 1, facing = 0, originX = 0, originY = 0) {
    const f = normalizeFacing(facing);
    const w = Math.max(1, Math.round(width));
    const d = Math.max(1, Math.round(depth));
    const isDiagonal = f % 2 === 1;
    const isQuarter = f === 2 || f === 6;

    const effW = isQuarter ? d : w;
    const effD = isQuarter ? w : d;

    const tiles = [];
    if (!isDiagonal) {
        for (let dy = 0; dy < effD; dy += 1) {
            for (let dx = 0; dx < effW; dx += 1) {
                tiles.push({ x: originX + dx, y: originY + dy });
            }
        }
        return { width: effW, depth: effD, isDiagonal: false, facing: f, tiles };
    }

    // Rotated bounding raster covering the tiles touched by the diagonal building walls
    const theta = (f * Math.PI) / 4;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const cx = originX + (w - 1) / 2;
    const cy = originY + (d - 1) / 2;
    const halfSpan = Math.ceil(Math.hypot(w, d) / 2);
    const seen = new Set();

    for (let y = Math.floor(cy - halfSpan); y <= Math.ceil(cy + halfSpan); y += 1) {
        for (let x = Math.floor(cx - halfSpan); x <= Math.ceil(cx + halfSpan); x += 1) {
            const rx = (x - cx) * cos + (y - cy) * sin;
            const ry = -(x - cx) * sin + (y - cy) * cos;
            if (Math.abs(rx) <= w / 2 + 0.01 && Math.abs(ry) <= d / 2 + 0.01) {
                const k = `${x},${y}`;
                if (!seen.has(k)) {
                    seen.add(k);
                    tiles.push({ x, y });
                }
            }
        }
    }

    // Ensure at least origin is covered for 1x1 buildings
    if (tiles.length === 0) tiles.push({ x: originX, y: originY });

    const xs = tiles.map((t) => t.x);
    const ys = tiles.map((t) => t.y);
    return {
        width: Math.max(...xs) - Math.min(...xs) + 1,
        depth: Math.max(...ys) - Math.min(...ys) + 1,
        isDiagonal: true,
        facing: f,
        tiles
    };
}

/**
 * Hit-test whether world tile `(tx, ty)` hits an oriented building footprint
 * (used for clicking, shots, and builder routing).
 */
export function hitTestOrientedBuilding(building, tx, ty) {
    const fp = getOrientedFootprint(building.width || 1, building.depth || 1, building.facing || 0, building.x || 0, building.y || 0);
    return fp.tiles.some((t) => t.x === tx && t.y === ty);
}

/**
 * Pick the facing for a building based on town rules:
 * - Church faces East (0); mosque faces Mecca (context.qiblaFacing, default 2/SE).
 * - Square plots look inward toward square center.
 * - Waterfront plots face the quay/water.
 * - Corner plots face the wider street.
 * - Otherwise door faces the assigned street vector/tile.
 */
export function pickBuildingFacing(building = {}, context = {}) {
    const role = building.role || "";
    if (role === "church") return 0; // East
    if (role === "mosque") return normalizeFacing(context.qiblaFacing ?? 2);

    const bx = building.x || 0;
    const by = building.y || 0;

    if (context.squareCenter) {
        return vectorToFacing(context.squareCenter.x - bx, context.squareCenter.y - by);
    }
    if (context.quayTarget) {
        return vectorToFacing(context.quayTarget.x - bx, context.quayTarget.y - by);
    }
    if (Array.isArray(context.adjacentStreets) && context.adjacentStreets.length > 0) {
        // Pick the wider road on corners
        const best = [...context.adjacentStreets].sort((a, b) => (b.width || 2) - (a.width || 2))[0];
        return vectorToFacing(best.x - bx, best.y - by);
    }
    if (context.streetTarget) {
        return vectorToFacing(context.streetTarget.x - bx, context.streetTarget.y - by);
    }
    return normalizeFacing(building.facing || 0);
}

/**
 * Compute door, window sides, loading dock, and rear-view marker flags from facing.
 */
export function getBuildingAccessPoints(building) {
    const f = normalizeFacing(building.facing || 0);
    const vec = FACING_VECTORS[f];
    const x = building.x || 0;
    const y = building.y || 0;
    const backFacing = (f + 4) % 8;
    const isViewedFromBack = f === 6 || f === 5 || f === 7; // Facing away from southern camera
    return {
        facing: f,
        doorTile: { x: x + vec.dx, y: y + vec.dy },
        loadingDockTile: { x: x + FACING_VECTORS[backFacing].dx, y: y + FACING_VECTORS[backFacing].dy },
        windowFacings: [f, (f + 2) % 8, (f + 4) % 8, (f + 6) % 8],
        showsRearSignOrFlag: isViewedFromBack || Boolean(building.isHelperCV04)
    };
}

/**
 * Pick the nearest available sprite facing when exact angle art is missing.
 */
export function pickNearestFacingSprite(availableFacings = [0], targetFacing = 0) {
    if (!Array.isArray(availableFacings) || availableFacings.length === 0) return 0;
    const target = normalizeFacing(targetFacing);
    let best = normalizeFacing(availableFacings[0]);
    let bestDist = 99;
    for (const raw of availableFacings) {
        const f = normalizeFacing(raw);
        const diff = Math.abs(f - target);
        const circ = Math.min(diff, 8 - diff);
        if (circ < bestDist) {
            bestDist = circ;
            best = f;
        }
    }
    return best;
}

/**
 * Plan town street axes including diagonal streets (1-2 in small town, star around square in city)
 * and wedge-garden plots along diagonal corners.
 */
export function planTownStreetsWithDiagonals({ size = "small-town", center = { x: 20, y: 20 }, radius = 8 } = {}) {
    const streets = [
        { id: "main-ew", x1: center.x - radius, y1: center.y, x2: center.x + radius, y2: center.y, widthTiles: 3, diagonal: false },
        { id: "side-ns", x1: center.x, y1: center.y - radius, x2: center.x, y2: center.y + radius, widthTiles: 2, diagonal: false }
    ];

    if (size === "small-town" || size === "big-town") {
        streets.push({
            id: "diag-nw-se",
            x1: center.x - Math.floor(radius * 0.7),
            y1: center.y - Math.floor(radius * 0.7),
            x2: center.x + Math.floor(radius * 0.7),
            y2: center.y + Math.floor(radius * 0.7),
            widthTiles: 3, // Wide enough for a 3x3 builder
            diagonal: true
        });
    }
    if (size === "major-city") {
        // Star of radial streets around the central square
        for (const [id, dx, dy] of [
            ["star-ne", 1, -1],
            ["star-se", 1, 1],
            ["star-sw", -1, 1],
            ["star-nw", -1, -1]
        ]) {
            streets.push({
                id,
                x1: center.x,
                y1: center.y,
                x2: center.x + dx * radius,
                y2: center.y + dy * radius,
                widthTiles: 3,
                diagonal: true
            });
        }
    }

    const wedgeGardens = streets
        .filter((s) => s.diagonal)
        .map((s, idx) => ({
            id: `wedge-garden-${idx + 1}`,
            x: Math.round((s.x1 + s.x2) / 2) + (idx % 2 === 0 ? 1 : -1),
            y: Math.round((s.y1 + s.y2) / 2) + (idx % 2 === 0 ? -1 : 1),
            isWedgeGarden: true
        }));

    return { size, center, streets, wedgeGardens };
}

/**
 * Validate M58 rules for `checkTown`:
 * - Every building door sits on a street or square tile.
 * - No more than half of the town looks the exact same direction.
 */
export function checkTownFacings(town) {
    const issues = [];
    const buildings = Array.isArray(town?.buildings) ? town.buildings : [];
    if (buildings.length === 0) return { ok: true, issues, facingCounts: {} };

    const streetSet = new Set(
        (town.streetTiles || []).map((t) => `${t.x},${t.y}`)
    );
    const facingCounts = {};

    for (const b of buildings) {
        const f = normalizeFacing(b.facing || 0);
        facingCounts[f] = (facingCounts[f] || 0) + 1;
        if (streetSet.size > 0) {
            const access = getBuildingAccessPoints(b);
            const dk = `${access.doorTile.x},${access.doorTile.y}`;
            if (!streetSet.has(dk)) {
                issues.push({
                    code: "door-not-on-street",
                    buildingId: b.id,
                    message: `Building ${b.id} door (${dk}) does not touch a street or square`
                });
            }
        }
    }

    if (buildings.length >= 4) {
        const maxCount = Math.max(...Object.values(facingCounts));
        if (maxCount * 2 > buildings.length) {
            issues.push({
                code: "too-many-same-facing",
                message: `${maxCount}/${buildings.length} buildings face the same direction (max 50%)`
            });
        }
    }

    return { ok: issues.length === 0, issues, facingCounts };
}

export function serializeBuildingFacings(buildings) {
    return JSON.stringify(buildings.map((b) => migrateBuildingFacing(b)));
}

export function deserializeBuildingFacings(raw) {
    const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
    return arr.map((b) => migrateBuildingFacing(b));
}
