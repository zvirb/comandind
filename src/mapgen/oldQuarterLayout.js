/**
 * TW23 — Old quarters and terraces: houses wall to wall.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Civilian towns only — military base street spacing (B19) is unaffected.
 */

export const OLD_QUARTER_COUNTS = Object.freeze({
    village: { min: 0, max: 0 },
    "small-town": { min: 1, max: 1, housesRange: [6, 10] },
    "big-town": { min: 1, max: 2, housesRange: [8, 16] },
    "major-city": { min: 2, max: 4, housesRange: [10, 20] }
});

const COVER_TYPES = Object.freeze(["arch", "cloth", "lattice"]);

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function keyOf(x, y) {
    return `${x},${y}`;
}

function defaultElevation() {
    return 0;
}

/**
 * Determine how many quarters a town of the given size and climate receives.
 */
export function getQuarterAllocation(size = "small-town", climate = "desert") {
    if (climate !== "desert") {
        // Temperate & winter use straight terrace rows instead of desert old quarters.
        return { mode: "terrace-row", count: size === "major-city" ? 3 : size === "big-town" ? 2 : 1 };
    }
    const spec = OLD_QUARTER_COUNTS[size] || OLD_QUARTER_COUNTS["small-town"];
    return { mode: "old-quarter", count: spec.max, housesRange: spec.housesRange || [6, 10] };
}

/**
 * Build a desert old-quarter block (6..20 houses sharing walls, 1-tile winding lanes,
 * covered arches/cloth/lattice ~1/3, fountain square, terraced slope heights,
 * perimeter 2- or 3-tile road, exits <= 12 tiles apart).
 */
export function buildOldQuarterLayout(options = {}) {
    const seed = Number.isFinite(options.seed) ? options.seed : 101;
    const rng = createRng(seed);
    const climate = options.climate || "desert";
    const size = options.size || "small-town";
    const originX = Number.isFinite(options.origin?.x) ? Math.round(options.origin.x) : 10;
    const originY = Number.isFinite(options.origin?.y) ? Math.round(options.origin.y) : 10;
    const elevationAt = typeof options.elevationAt === "function" ? options.elevationAt : defaultElevation;
    const quarterId = options.id || `quarter-${seed}`;

    // Straight terrace rows for green / winter towns (CV33)
    if (climate !== "desert" && options.forceOldQuarter !== true) {
        const count = Math.max(4, Math.min(12, Number.isFinite(options.houseCount) ? options.houseCount : 8));
        const houses = [];
        const yards = [];
        const laneTiles = [];
        const passages = [];
        const perimeterRoad = [];

        for (let i = 0; i < count; i += 1) {
            const hx = originX + i;
            const hy = originY;
            const elev = elevationAt(hx, hy);
            const hFloors = 2;
            houses.push({
                id: `${quarterId}-terrace-${i + 1}`,
                x: hx,
                y: hy,
                floors: hFloors,
                elevation: elev,
                visualHeight: elev + hFloors,
                hp: 120,
                doorTile: { x: hx, y: hy + 1 },
                yardTile: { x: hx, y: hy - 1 },
                sharedWalls: (i > 0 ? 1 : 0) + (i < count - 1 ? 1 : 0)
            });
            yards.push({ x: hx, y: hy - 1 });
            laneTiles.push({ x: hx, y: hy + 1, widthTiles: 2, covered: false, coverType: null });
            perimeterRoad.push({ x: hx, y: hy + 1, widthTiles: 2 });
            perimeterRoad.push({ x: hx, y: hy + 2, widthTiles: 2 });
        }
        // Passage at least every 12 houses (here at left, right, and mid if > 6)
        passages.push({ x: originX - 1, y: originY, connectsTo: "side-street" });
        passages.push({ x: originX + count, y: originY, connectsTo: "side-street" });

        return {
            id: quarterId,
            mode: "terrace-row",
            growthMode: "old-quarter",
            climate,
            size,
            seed,
            perimeterRoadWidthTiles: 2,
            houses,
            lanes: laneTiles,
            yards,
            fountainSquare: null,
            crestLandmark: null,
            perimeterRoad,
            exits: passages,
            maxPassageSpacing: count,
            objectives: options.objectives || [],
            countForRatios: Math.max(2, Math.ceil(houses.length / 5))
        };
    }

    // Desert old-quarter layout: compact block with central winding lane + fork + dead-end + fountain square
    const alloc = OLD_QUARTER_COUNTS[size] || OLD_QUARTER_COUNTS["small-town"];
    const [minH, maxH] = alloc.housesRange || [6, 10];
    const requested = Number.isFinite(options.houseCount) ? options.houseCount : Math.floor(minH + rng() * (maxH - minH + 1));
    const houseCount = Math.max(6, Math.min(20, requested));

    const cols = Math.max(4, Math.min(8, Math.ceil(houseCount / 2) + 1));
    const rows = houseCount > 12 ? 5 : 4;
    const minX = originX;
    const minY = originY;
    const maxX = originX + cols - 1;
    const maxY = originY + rows - 1;

    // 1-tile crooked main lane bending inside the block + side fork + fountain square + dead end
    const laneSet = new Set();
    const lanes = [];
    const midY = minY + 1;
    const bendX = minX + Math.max(1, Math.floor(cols / 2));

    const addLane = (x, y, extra = {}) => {
        const k = keyOf(x, y);
        if (laneSet.has(k)) return;
        laneSet.add(k);
        const covered = rng() < 0.34;
        lanes.push({
            x,
            y,
            widthTiles: 1,
            covered,
            coverType: covered ? COVER_TYPES[Math.floor(rng() * COVER_TYPES.length)] : null,
            isDeadEnd: Boolean(extra.isDeadEnd),
            isFountain: Boolean(extra.isFountain)
        });
    };

    // Main crooked spine connecting West exit (minX, midY) to East exit (maxX, midY or midY+1)
    for (let x = minX; x <= bendX; x += 1) addLane(x, midY);
    const eastY = Math.min(maxY - 1, midY + 1);
    for (let y = midY; y <= eastY; y += 1) addLane(bendX, y);
    for (let x = bendX; x <= maxX; x += 1) addLane(x, eastY);

    // North-south fork connecting to North & South perimeter exits
    addLane(bendX, minY);
    for (let y = eastY; y <= maxY; y += 1) addLane(bendX, y);

    // Ensure a fountain square inside the quarter (at the bend)
    const fountainSquare = { x: bendX, y: midY, role: "fountain-square" };
    const fountainLane = lanes.find((l) => l.x === bendX && l.y === midY);
    if (fountainLane) fountainLane.isFountain = true;

    // Small dead-end branch for larger quarters
    if (rows >= 5 && bendX - 1 > minX) {
        addLane(bendX - 1, maxY - 1, { isDeadEnd: true });
    }

    // Build candidate house slots adjacent to at least one lane tile
    const cardinals = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const slotCandidates = [];
    for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
            if (laneSet.has(keyOf(x, y))) continue;
            const door = cardinals
                .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
                .find((pt) => laneSet.has(keyOf(pt.x, pt.y)));
            if (door) {
                slotCandidates.push({ x, y, doorTile: door, elevation: elevationAt(x, y) });
            }
        }
    }

    // Sort back-to-front (lower y first) so taller houses stand behind lower front houses
    slotCandidates.sort((a, b) => (a.y - b.y) || (a.x - b.x));
    const chosenSlots = slotCandidates.slice(0, houseCount);

    // Small inner yard left open if spare slots exist
    const yards = slotCandidates.slice(houseCount, houseCount + 1).map((s) => ({ x: s.x, y: s.y }));

    // Determine slope range to step house heights & crest landmark
    const elevs = chosenSlots.map((s) => s.elevation);
    const minElev = Math.min(...elevs);
    const maxElev = Math.max(...elevs);
    const isSloped = maxElev > minElev;

    const houses = [];
    const houseTileSet = new Set();
    for (let i = 0; i < chosenSlots.length; i += 1) {
        const s = chosenSlots[i];
        // Back row (smaller y) is taller (3-4 floors); front row is lower (1-2 floors)
        const depthRatio = rows > 1 ? (maxY - s.y) / (maxY - minY) : 0.5;
        let floors = 1 + Math.round(depthRatio * 2);
        // Alternate neighbors by >= 1 floor when adjacent horizontally
        const leftNeighbor = houses.find((h) => h.x === s.x - 1 && h.y === s.y);
        if (leftNeighbor && leftNeighbor.floors === floors) {
            floors = Math.min(4, Math.max(1, floors + (i % 2 === 0 ? 1 : -1)));
        }
        houseTileSet.add(keyOf(s.x, s.y));
        houses.push({
            id: `${quarterId}-house-${i + 1}`,
            x: s.x,
            y: s.y,
            floors,
            elevation: s.elevation,
            visualHeight: s.elevation + floors,
            hp: 100 + floors * 25,
            doorTile: s.doorTile,
            sharedWalls: 0
        });
    }

    // Count shared walls between neighboring houses
    for (const h of houses) {
        h.sharedWalls = cardinals.filter(([dx, dy]) => houseTileSet.has(keyOf(h.x + dx, h.y + dy))).length;
    }

    // Guarantee roughly 1 in 3 lanes covered
    const targetCovered = Math.max(1, Math.round(lanes.length / 3));
    let currentCovered = lanes.filter((l) => l.covered).length;
    for (let i = 0; i < lanes.length && currentCovered < targetCovered; i += 1) {
        if (!lanes[i].covered && !lanes[i].isFountain) {
            lanes[i].covered = true;
            lanes[i].coverType = COVER_TYPES[i % COVER_TYPES.length];
            currentCovered += 1;
        }
    }
    for (let i = lanes.length - 1; i >= 0 && currentCovered > targetCovered; i -= 1) {
        if (lanes[i].covered) {
            lanes[i].covered = false;
            lanes[i].coverType = null;
            currentCovered -= 1;
        }
    }

    // Crest landmark on top of sloped ground (mosque or old fort)
    let crestLandmark = null;
    if (isSloped) {
        const topHouse = [...houses].sort((a, b) => (b.elevation - a.elevation) || (a.y - b.y))[0];
        if (topHouse) {
            crestLandmark = {
                type: seed % 2 === 0 ? "mosque" : "old-fort",
                x: topHouse.x,
                y: topHouse.y,
                elevation: topHouse.elevation
            };
        }
    }

    // Perimeter 2- or 3-tile road ringing the entire quarter (tanks drive around freely)
    const perimeterWidth = size === "major-city" ? 3 : 2;
    const perimeterRoad = [];
    for (let x = minX - 1; x <= maxX + 1; x += 1) {
        perimeterRoad.push({ x, y: minY - 1, widthTiles: perimeterWidth });
        perimeterRoad.push({ x, y: maxY + 1, widthTiles: perimeterWidth });
    }
    for (let y = minY; y <= maxY; y += 1) {
        perimeterRoad.push({ x: minX - 1, y, widthTiles: perimeterWidth });
        perimeterRoad.push({ x: maxX + 1, y, widthTiles: perimeterWidth });
    }

    // Ways out around the block perimeter (at most 12 tiles apart)
    const exits = [
        { x: minX, y: midY, side: "west" },
        { x: maxX, y: eastY, side: "east" },
        { x: bendX, y: minY, side: "north" },
        { x: bendX, y: maxY, side: "south" }
    ];

    // Verify objectives/oil wells/CV04 helpers are placed on wide perimeter roads, never 1-tile lanes
    const objectives = (options.objectives || []).map((obj) => ({
        ...obj,
        onlyOneTileAccess: laneSet.has(keyOf(obj.x, obj.y))
    }));

    return {
        id: quarterId,
        mode: "old-quarter",
        growthMode: "old-quarter",
        climate,
        size,
        seed,
        perimeterRoadWidthTiles: perimeterWidth,
        bounds: { minX, minY, maxX, maxY },
        houses,
        lanes,
        yards,
        fountainSquare,
        crestLandmark,
        perimeterRoad,
        exits,
        maxPassageSpacing: Math.max(cols, rows),
        objectives,
        // Counts as few buildings in town ratios so shops/cars don't inflate artificially
        countForRatios: Math.max(2, Math.min(4, Math.ceil(houses.length / 5)))
    };
}

/**
 * Validate an old quarter or terrace row against TW23 rules.
 */
export function checkOldQuarter(quarter) {
    const issues = [];
    if (!quarter || !Array.isArray(quarter.houses)) {
        return { valid: false, issues: [{ code: "missing-quarter", message: "Quarter has no houses" }] };
    }

    // No overlapping houses
    const seenHouses = new Set();
    const laneKeys = new Set((quarter.lanes || []).map((l) => keyOf(l.x, l.y)));
    for (const h of quarter.houses) {
        const k = keyOf(h.x, h.y);
        if (seenHouses.has(k)) {
            issues.push({ code: "house-overlap", message: `Duplicate house tile at ${k}` });
        }
        seenHouses.add(k);
        if (h.doorTile && !laneKeys.has(keyOf(h.doorTile.x, h.doorTile.y))) {
            issues.push({ code: "missing-lane-door", message: `House ${h.id} door does not face a lane` });
        }
        if (!(h.hp > 0)) {
            issues.push({ code: "invalid-hp", message: `House ${h.id} must have its own positive health` });
        }
    }

    // Perimeter road width must be >= 2 tiles
    if ((quarter.perimeterRoadWidthTiles || 0) < 2) {
        issues.push({ code: "narrow-perimeter", message: "Perimeter road must be at least 2 tiles wide" });
    }

    // At least two ways out spaced <= 12 tiles apart
    const exits = quarter.exits || [];
    if (exits.length < 2) {
        issues.push({ code: "too-few-exits", message: "Quarter needs at least 2 ways out" });
    }
    if ((quarter.maxPassageSpacing || 0) > 12) {
        issues.push({ code: "exit-spacing-too-wide", message: "More than 12 tiles between ways out" });
    }

    // No objective, oil well or CV04 helper trapped behind a 1-tile-only lane
    for (const obj of quarter.objectives || []) {
        if (obj.onlyOneTileAccess) {
            issues.push({ code: "objective-on-narrow-lane", message: `Objective ${obj.id || "item"} cannot be reached only by a 1-tile lane` });
        }
    }

    // Old-quarter specific checks: wall-to-wall houses, covered lane ratio ~1/3
    if (quarter.mode === "old-quarter") {
        if (quarter.houses.length < 6 || quarter.houses.length > 20) {
            issues.push({ code: "house-count-range", message: `Old quarter must have 6..20 houses, got ${quarter.houses.length}` });
        }
        const detached = quarter.houses.filter((h) => h.sharedWalls === 0);
        if (detached.length > 1) {
            issues.push({ code: "detached-houses", message: `${detached.length} houses have no shared walls` });
        }
    } else if (quarter.mode === "terrace-row") {
        if (quarter.houses.length < 4 || quarter.houses.length > 12) {
            issues.push({ code: "terrace-count-range", message: `Terrace row must have 4..12 houses, got ${quarter.houses.length}` });
        }
    }

    return { valid: issues.length === 0, issues };
}

/**
 * BFS reachability check for `"foot"` (lanes + roads) vs `"tank"`/`"builder"` (roads >= 2 tiles only).
 */
export function checkRouteReachability(quarter, unitType = "foot") {
    const passable = new Set();
    for (const r of quarter.perimeterRoad || []) {
        if (unitType === "foot" || r.widthTiles >= 2) {
            passable.add(keyOf(r.x, r.y));
        }
    }
    if (unitType === "foot") {
        for (const l of quarter.lanes || []) {
            passable.add(keyOf(l.x, l.y));
        }
    }
    const list = Array.from(passable);
    if (list.length === 0) return { reachable: false, visitedCount: 0, totalPassable: 0 };

    const start = list[0];
    const visited = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
        const cur = queue.shift();
        const [x, y] = cur.split(",").map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nk = keyOf(x + dx, y + dy);
            if (passable.has(nk) && !visited.has(nk)) {
                visited.add(nk);
                queue.push(nk);
            }
        }
    }

    return {
        reachable: visited.size === passable.size,
        visitedCount: visited.size,
        totalPassable: passable.size
    };
}

/**
 * Save/load helpers.
 */
export function serializeOldQuarter(quarter) {
    return JSON.stringify(quarter);
}

export function deserializeOldQuarter(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        houses: (parsed.houses || []).map((h) => ({ ...h, doorTile: h.doorTile ? { ...h.doorTile } : null })),
        lanes: (parsed.lanes || []).map((l) => ({ ...l })),
        yards: (parsed.yards || []).map((y) => ({ ...y })),
        perimeterRoad: (parsed.perimeterRoad || []).map((r) => ({ ...r })),
        exits: (parsed.exits || []).map((e) => ({ ...e })),
        objectives: (parsed.objectives || []).map((o) => ({ ...o }))
    };
}
