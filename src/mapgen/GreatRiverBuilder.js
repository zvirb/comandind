/**
 * Great river skirmish map generator and validator (M67).
 *
 * Cuts the map edge-to-edge with a wide navigable river (with bends, river
 * islands, and a cross fork for 3+ sides), 2–3 steel bridge spans, 3–5 pontoon
 * narrows (<= 8 tiles), landing beaches, and straight bank stretches for docks.
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { TILES, isBuildable, isWater } from "./TileIds.js";
import { MIN_STRAIGHT_SHORE_LEN, findStraightShoreNear } from "./SeaMapBuilder.js";
import { createRngFn } from "../core/seededRandom.js";

const CARDINAL_DIRS = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);

function fillRect(terrain, width, height, x0, y0, x1, y1, tile) {
    const minX = Math.max(0, Math.floor(Math.min(x0, x1)));
    const maxX = Math.min(width - 1, Math.floor(Math.max(x0, x1)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1)));
    const maxY = Math.min(height - 1, Math.floor(Math.max(y0, y1)));
    for (let y = minY; y <= maxY; y++) {
        const row = terrain[y];
        for (let x = minX; x <= maxX; x++) {
            row[x] = tile;
        }
    }
}

function riverCenterAt(y, width, height, seedPhase) {
    const amp = Math.max(2, Math.min(8, Math.floor(width * 0.04)));
    // Keep bends but give a quay a ship-length of straight bank at a time.
    const reach = height >= 256 ? 32 : 1;
    const mid = Math.floor(y / reach) * reach + Math.floor(reach / 2);
    return Math.floor(width / 2 + Math.sin((mid / Math.max(1, height)) * Math.PI * 2 + seedPhase) * amp);
}

/**
 * Build a `great-river` map cut edge-to-edge from north to south with optional
 * fork for 3+ sides, 2–3 bridge spans, 3–5 pontoon narrows (<= 8 tiles),
 * river islands, beaches, and straight bank dock stretches.
 */
export function buildGreatRiverMap(terrain, startingPositions, width, height, { seed = 1 } = {}) {
    const rng = createRngFn((seed ?? 1) + 6701);
    const starts = Array.isArray(startingPositions) ? startingPositions : [];
    const n = Math.max(2, starts.length);
    const seedPhase = rng() * Math.PI * 2;

    const riverWidth = width >= 256
        ? Math.max(26, Math.min(30, Math.floor(width * 0.06)))
        : Math.max(10, Math.min(16, Math.floor(width * 0.11)));
    const halfW = Math.floor(riverWidth / 2);

    // Base fill: buildable ground everywhere.
    fillRect(terrain, width, height, 0, 0, width - 1, height - 1, TILES.SAND);

    // Carve main north-to-south river edge to edge.
    const centers = new Int32Array(height);
    for (let y = 0; y < height; y++) {
        const cx = riverCenterAt(y, width, height, seedPhase);
        centers[y] = cx;
        fillRect(terrain, width, height, cx - halfW, y, cx + halfW, y, TILES.WATER);
    }

    // For 3+ sides, carve a west-east fork so every side sits on its own bank.
    const hasFork = n >= 3;
    const forkY = Math.floor(height / 2);
    const forkHalfW = Math.max(width >= 256 ? 12 : 4, Math.floor(riverWidth * 0.4));
    if (hasFork) {
        fillRect(terrain, width, height, 0, forkY - forkHalfW, width - 1, forkY + forkHalfW, TILES.WATER);
    }

    // Place 2–3 steel bridge spans along the main river (never 1 alone), spanning
    // bank-to-island while keeping the east channel open for boats!
    const bridgeCount = height >= 256 ? 3 : 2;
    const bridges = [];
    const middleIslands = [];
    for (let b = 0; b < bridgeCount; b++) {
        const by = height >= 256 && b === 1
            ? Math.floor(height * 0.59)
            : Math.floor(((b + 0.5) / bridgeCount) * (height - 24) + 12);
        const cx = centers[by];
        const westBank = cx - halfW - 1;
        const eastBank = cx + halfW + 1;
        // Put a small river island inside the west side so the east arm stays open for ships.
        const islandCx = Math.max(westBank + 3, cx - 2);
        const islandR = Math.max(2, Math.min(4, Math.floor(halfW * 0.45)));
        fillRect(terrain, width, height, islandCx - 1, by - islandR, islandCx + 1, by + islandR, TILES.SAND);
        middleIslands.push({ id: b, x: islandCx, y: by, radius: islandR });

        // Bridge connects west bank -> river island (leaving east channel open for boats).
        fillRect(terrain, width, height, westBank, by - 1, islandCx - 1, by + 1, TILES.BRIDGE);
        bridges.push({ id: b, x0: westBank, y0: by - 1, x1: islandCx - 1, y1: by + 1, width: 3 });

        // Guarantee >= 4-tile-wide open water channel east of the island for edge-to-edge boats.
        fillRect(terrain, width, height, islandCx + 2, by - islandR - 2, Math.max(eastBank, islandCx + 6), by + islandR + 2, TILES.WATER);
    }

    // Carve 3–5 pontoon narrows (width <= 8 tiles) between the bridges.
    const narrowCount = height >= 256 ? 5 : 3;
    const narrows = [];
    for (let k = 0; k < narrowCount; k++) {
        // Keep narrows clear of the bridge islands and the central docks.
        const ny = height >= 256
            ? Math.floor(height * [0.08, 0.28, 0.4, 0.69, 0.92][k])
            : Math.floor(((k + 1) / (narrowCount + 1)) * height);
        const cx = centers[ny];
        // Narrow width <= 8 tiles (strictly 6 tiles wide so both pontoons and gunboats fit!).
        const nw = 6;
        const nHalf = Math.floor(nw / 2);
        fillRect(terrain, width, height, cx - halfW - 2, ny - 1, cx - nHalf - 1, ny + 1, TILES.SAND);
        fillRect(terrain, width, height, cx + nHalf + 1, ny - 1, cx + halfW + 2, ny + 1, TILES.SAND);
        fillRect(terrain, width, height, cx - nHalf, ny - 1, cx + nHalf - 1, ny + 1, TILES.WATER);
        narrows.push({ id: k, x0: cx - nHalf, y0: ny - 1, x1: cx + nHalf - 1, y1: ny + 1, width: nw });
    }

    // Place starting positions balanced across west & east banks (and quadrants when forked).
    const updatedStarts = [];
    const beaches = [];
    let beachId = 0;
    const westCount = Math.ceil(n / 2);
    const eastCount = n - westCount;

    for (let i = 0; i < n; i++) {
        const onWest = i < westCount;
        const slotIdx = onWest ? i : i - westCount;
        const slotCount = onWest ? westCount : eastCount;
        let sy = Math.max(12, Math.min(height - 13, Math.floor(((slotIdx + 0.5) / Math.max(1, slotCount)) * height)));
        // Keep away from fork centerline when forked.
        if (hasFork && Math.abs(sy - forkY) < forkHalfW + 8) {
            sy = sy < forkY ? Math.max(12, forkY - forkHalfW - 9) : Math.min(height - 13, forkY + forkHalfW + 9);
        }
        const riverX = centers[sy];
        const bankDist = Math.max(8, Math.min(18, Math.floor(width * 0.14)));
        const sx = onWest
            ? Math.max(6, riverX - halfW - bankDist)
            : Math.min(width - 7, riverX + halfW + bankDist);

        // HQ pad.
        fillRect(terrain, width, height, sx - 4, sy - 4, sx + 4, sy + 4, TILES.SAND);

        // Straight dock bank facing the main river (within 40 tiles, length >= 8, water depth >= 4).
        const stepToRiver = onWest ? 1 : -1;
        const shoreX = onWest ? riverX - halfW - 1 : riverX + halfW + 1;
        const dockHalf = Math.floor(MIN_STRAIGHT_SHORE_LEN / 2);
        const dy0 = Math.max(3, sy - dockHalf);
        const dy1 = Math.min(height - 4, sy + dockHalf - 1);
        fillRect(terrain, width, height, shoreX - stepToRiver * 2, dy0, shoreX, dy1, TILES.SAND);
        fillRect(terrain, width, height, shoreX + stepToRiver, dy0, shoreX + stepToRiver * 4, dy1, TILES.WATER);

        beaches.push({
            id: beachId++,
            sideIndex: i,
            kind: "wide",
            width: 8,
            tx: shoreX,
            ty: dy0,
            facing: onWest ? 1 : 3,
            inlandX: shoreX - stepToRiver * 3,
            inlandY: sy
        });

        updatedStarts.push({
            ...(starts[i] || { playerId: i, team: i }),
            x: sx,
            y: sy
        });
    }

    if (Array.isArray(startingPositions)) {
        startingPositions.length = 0;
        for (const s of updatedStarts) startingPositions.push(s);
    }

    return {
        terrain,
        startingPositions: updatedStarts,
        bridges,
        narrows,
        beaches,
        middleIslands,
        riverWidth
    };
}

/**
 * Validate an M67 great-river map with bridges intact or destroyed.
 */
export function validateGreatRiverMap(mapData, { bridgesDestroyed = false } = {}) {
    const terrain = mapData?.terrain;
    const starts = mapData?.startingPositions || [];
    const bridges = mapData?.bridges || [];
    const narrows = mapData?.narrows || [];
    const height = terrain?.length || 0;
    const width = terrain?.[0]?.length || 0;
    const issues = [];

    if (width === 0 || height === 0 || starts.length < 2) {
        return { valid: false, issues: [{ type: "invalid_map", severity: "critical", message: "Missing terrain or starts" }] };
    }

    if (bridges.length < 2 || bridges.length > 3) {
        issues.push({
            type: "invalid_bridge_count",
            severity: "critical",
            message: `Expected 2-3 steel bridges, got ${bridges.length}`
        });
    }

    if (narrows.length < 3 || narrows.length > 5) {
        issues.push({
            type: "invalid_narrows_count",
            severity: "critical",
            message: `Expected 3-5 pontoon narrows, got ${narrows.length}`
        });
    }
    for (const nr of narrows) {
        if (nr.width > 8) {
            issues.push({
                type: "narrow_too_wide",
                severity: "critical",
                message: `Pontoon narrow ${nr.id} is ${nr.width} tiles wide (> 8)`
            });
        }
    }

    // Check edge-to-edge water navigability (north edge -> south edge) for boats.
    const isBoatTile = (x, y) => {
        const t = terrain[y][x];
        if (isWater(t)) return true;
        if (bridgesDestroyed && typeof t === "string" && t.startsWith("bridge-")) return true;
        return false;
    };

    const seen = new Uint8Array(width * height);
    const queue = [];
    for (let x = 0; x < width; x++) {
        if (isBoatTile(x, 0)) {
            const idx = x;
            seen[idx] = 1;
            queue.push(idx);
        }
    }
    let reachesSouth = false;
    for (let head = 0; head < queue.length; head++) {
        const cur = queue[head];
        const x = cur % width;
        const y = (cur - x) / width;
        if (y === height - 1) {
            reachesSouth = true;
            break;
        }
        for (const [dx, dy] of CARDINAL_DIRS) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const idx = ny * width + nx;
            if (seen[idx] || !isBoatTile(nx, ny)) continue;
            seen[idx] = 1;
            queue.push(idx);
        }
    }
    if (!reachesSouth) {
        issues.push({
            type: "river_not_navigable",
            severity: "critical",
            message: "Ships cannot sail the river from north edge to south edge"
        });
    }

    // Every start has a buildable HQ pad and a straight dock bank.
    for (let i = 0; i < starts.length; i++) {
        if (!isBuildable(terrain[starts[i].y]?.[starts[i].x])) {
            issues.push({
                type: "blocked_start_tile",
                severity: "critical",
                message: `Start ${i} is not on buildable land`,
                playerId: i
            });
        }
        const shore = findStraightShoreNear(terrain, starts[i], {
            maxDist: Math.max(40, Math.floor(width * 0.3)),
            minLength: MIN_STRAIGHT_SHORE_LEN,
            minWaterDepth: 4
        });
        if (!shore) {
            issues.push({
                type: "missing_river_dock",
                severity: "critical",
                message: `Start ${i} has no straight bank stretch for a naval yard and pier`,
                playerId: i
            });
        }
    }

    return {
        valid: issues.length === 0,
        issues
    };
}
