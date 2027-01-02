/**
 * Shared coastal & island sea builders and connectivity validators (NV08).
 *
 * Designed to scale cleanly from compact 64x64 test maps up to 768x768+
 * ocean-crossing skirmish maps (M66, M67).
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { TILES, isBridge, isBuildable, isWater, tileKind } from "./TileIds.js";

export const WATER_MODES = Object.freeze(["land", "coast", "islands"]);

export const WATER_MODE_LABELS = Object.freeze({
    land: "Land",
    coast: "Coast",
    islands: "Islands"
});

export const DEFAULT_WATER_MODE = "land";
export const CRUISER_CHANNEL_WIDTH = 4;
export const MIN_STRAIGHT_SHORE_LEN = 8;
export const MAX_SHORE_DISTANCE = 40;

const CARDINAL_DIRS = Object.freeze([
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0]
]);

/** Normalize any water-mode input to one of WATER_MODES. */
export function normalizeWaterMode(mode) {
    return WATER_MODES.includes(mode) ? mode : DEFAULT_WATER_MODE;
}

function inBounds(x, y, width, height) {
    return x >= 0 && y >= 0 && x < width && y < height;
}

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

function clearBridgesOnWater(terrain, width, height) {
    for (let y = 0; y < height; y++) {
        const row = terrain[y];
        for (let x = 0; x < width; x++) {
            if (!isBridge(row[x])) continue;
            const touchesWater = CARDINAL_DIRS.some(([dx, dy]) => {
                const nx = x + dx;
                const ny = y + dy;
                return inBounds(nx, ny, width, height) && isWater(terrain[ny][nx]);
            });
            if (touchesWater) {
                row[x] = TILES.WATER;
            }
        }
    }
}

function ensureHqPad(terrain, width, height, pos, halfSize = 3) {
    fillRect(
        terrain,
        width,
        height,
        pos.x - halfSize,
        pos.y - halfSize,
        pos.x + halfSize,
        pos.y + halfSize,
        TILES.SAND
    );
}

/**
 * Carve a central connected sea shared by every starting position while
 * preserving outer land continuity around the perimeter (`coast` mode).
 */
export function carveCoastSea(terrain, startingPositions, width, height, rng = () => 0.5) {
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const minDim = Math.min(width, height);
    const seaRadius = Math.max(
        CRUISER_CHANNEL_WIDTH + 3,
        Math.floor(minDim * (0.17 + (typeof rng === "function" ? rng() * 0.04 : 0.02)))
    );

    // A walkable bank separates the sea from the incidental inland ponds.
    const bank = Math.ceil(seaRadius * 0.82);
    for (let y = 2; y < height - 2; y++) {
        for (let x = 2; x < width - 2; x++) {
            const dist = Math.hypot(x - centerX, y - centerY);
            const wobble = Math.sin((x + centerX) * 0.17) * 0.9 + Math.cos((y + centerY) * 0.19) * 0.9;
            const reach = Math.max(Math.abs(x - centerX), Math.abs(y - centerY));
            if (dist <= seaRadius + wobble && reach <= bank) {
                terrain[y][x] = TILES.WATER;
            } else if (dist <= seaRadius + wobble + 5 && reach <= bank + 4 && !isBuildable(terrain[y][x])) {
                terrain[y][x] = TILES.SAND;
            }
        }
    }

    // Pass 1: prepare buildable HQ pads and dock shore strips for every start.
    const docks = (startingPositions || []).map((pos) => {
        ensureHqPad(terrain, width, height, pos, 3);
        const distToCenter = Math.hypot(centerX - pos.x, centerY - pos.y);
        const shoreInset = Math.max(4, Math.min(10, Math.floor(distToCenter * 0.34)));
        const dx = centerX - pos.x;
        const dy = centerY - pos.y;
        const halfChan = Math.max(MIN_STRAIGHT_SHORE_LEN / 2, Math.min(23, Math.floor(minDim / 12)));
        if (Math.abs(dx) >= Math.abs(dy)) {
            const stepX = dx >= 0 ? 1 : -1;
            const shoreX = Math.max(4, Math.min(width - 5, pos.x + stepX * shoreInset));
            const minY = Math.max(2, pos.y - halfChan);
            const maxY = Math.min(height - 3, pos.y + halfChan - 1);
            fillRect(terrain, width, height, shoreX - stepX * 2, minY, shoreX, maxY, TILES.SAND);
            return { pos, shoreX, stepX, minY, maxY, horiz: true };
        }
        const stepY = dy >= 0 ? 1 : -1;
        const shoreY = Math.max(4, Math.min(height - 5, pos.y + stepY * shoreInset));
        const minX = Math.max(2, pos.x - halfChan);
        const maxX = Math.min(width - 3, pos.x + halfChan - 1);
        fillRect(terrain, width, height, minX, shoreY - stepY * 2, maxX, shoreY, TILES.SAND);
        return { pos, shoreY, stepY, minX, maxX, horiz: false };
    });

    // Leave a three-tile approach on either bank. Do this for all inlets
    // before cutting channels so overlapping docks cannot dam each other.
    for (const d of docks) {
        const edge = d.horiz ? d.shoreX : d.shoreY;
        const centre = d.horiz ? centerX : centerY;
        const step = d.horiz ? d.stepX : d.stepY;
        const lo = d.horiz ? d.minY : d.minX;
        const hi = d.horiz ? d.maxY : d.maxX;
        for (let a = edge + step; (centre - a) * step > bank; a += step) {
            for (let t = 1; t <= 3; t++) {
                for (const b of [lo - t, hi + t]) {
                    const x = d.horiz ? a : b, y = d.horiz ? b : a;
                    if (inBounds(x, y, width, height) && !isBuildable(terrain[y][x])) terrain[y][x] = TILES.SAND;
                }
            }
        }
    }

    // Pass 2: carve every dock water basin & channel after all land pads are placed.
    for (const d of docks) {
        if (d.horiz) {
            const waterStart = d.shoreX + d.stepX;
            fillRect(terrain, width, height, waterStart, d.minY, centerX + d.stepX * 2, d.maxY, TILES.WATER);
            fillRect(terrain, width, height, waterStart, d.minY, waterStart + d.stepX * Math.max(CRUISER_CHANNEL_WIDTH, 4), d.maxY, TILES.WATER);
        } else {
            const waterStart = d.shoreY + d.stepY;
            fillRect(terrain, width, height, d.minX, waterStart, d.maxX, centerY + d.stepY * 2, TILES.WATER);
            fillRect(terrain, width, height, d.minX, waterStart, d.maxX, waterStart + d.stepY * Math.max(CRUISER_CHANNEL_WIDTH, 4), TILES.WATER);
        }
    }

    // Re-open central water box so all dock channels merge cleanly.
    const coreHalf = Math.max(CRUISER_CHANNEL_WIDTH + 2, Math.floor(minDim * 0.14));
    fillRect(
        terrain,
        width,
        height,
        centerX - coreHalf,
        centerY - coreHalf,
        centerX + coreHalf,
        centerY + coreHalf,
        TILES.WATER
    );

    clearBridgesOnWater(terrain, width, height);
    return terrain;
}

/**
 * Compute pairwise minimum distance between starting positions.
 */
function minStartSeparation(startingPositions) {
    let minDist = Infinity;
    for (let i = 0; i < startingPositions.length; i++) {
        for (let j = i + 1; j < startingPositions.length; j++) {
            const d = Math.hypot(
                startingPositions[i].x - startingPositions[j].x,
                startingPositions[i].y - startingPositions[j].y
            );
            if (d < minDist) minDist = d;
        }
    }
    return minDist;
}

/**
 * Build one separate island per start around a shared open sea (`islands` mode).
 * Islands are spaced by open water wide enough for cruisers and have a flat
 * straight dock shore facing the central sea.
 */
export function carveIslandsSea(terrain, startingPositions, width, height, rng = () => 0.5) {
    const starts = Array.isArray(startingPositions) ? startingPositions : [];
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const minDim = Math.min(width, height);

    // Start with open sea everywhere.
    fillRect(terrain, width, height, 0, 0, width - 1, height - 1, TILES.WATER);

    if (starts.length === 0) return terrain;

    const minPair = starts.length > 1 ? minStartSeparation(starts) : minDim * 0.5;
    // Keep >= 6 tiles of open sea between neighboring islands so cruisers always pass.
    const minGap = Math.max(CRUISER_CHANNEL_WIDTH + 2, 6);
    const maxRadiusByGap = Math.max(5, Math.floor((minPair - minGap) / 2));
    const maxRadiusBySize = Math.floor(minDim * 0.24);
    const baseRadius = Math.max(6, Math.min(maxRadiusByGap, maxRadiusBySize));
    const halfShore = Math.max(MIN_STRAIGHT_SHORE_LEN / 2, Math.floor(baseRadius * 0.32));

    for (let i = 0; i < starts.length; i++) {
        const pos = starts[i];
        const edgeMargin = 3;
        const jitter = typeof rng === "function" ? Math.round((rng() - 0.5) * 1.2) : 0;
        const r = Math.max(5, Math.min(maxRadiusByGap, baseRadius + jitter));

        // Stamp island body (kept away from map borders so islands never connect along edges).
        const minX = Math.max(edgeMargin, pos.x - r);
        const maxX = Math.min(width - 1 - edgeMargin, pos.x + r);
        const minY = Math.max(edgeMargin, pos.y - r);
        const maxY = Math.min(height - 1 - edgeMargin, pos.y + r);
        for (let y = minY; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
                const dist = Math.hypot(x - pos.x, y - pos.y);
                const wobble = Math.sin((x + i * 7) * 0.35) * 0.45 + Math.cos((y + i * 11) * 0.35) * 0.45;
                if (dist <= r + wobble && Math.max(Math.abs(x - pos.x), Math.abs(y - pos.y)) <= Math.ceil(r * 0.84)) {
                    terrain[y][x] = TILES.SAND;
                }
            }
        }

        // Flatten the side facing the central sea into a straight >= 8-tile dock shore
        // and cut open water all the way past the island body into the central sea.
        const dx = centerX - pos.x;
        const dy = centerY - pos.y;
        if (Math.abs(dx) >= Math.abs(dy)) {
            const stepX = dx >= 0 ? 1 : -1;
            const shoreX = Math.max(edgeMargin + 4, Math.min(width - edgeMargin - 5, pos.x + stepX * Math.min(16, Math.max(4, Math.floor(r * 0.5)))));
            const y0 = Math.max(edgeMargin, pos.y - halfShore);
            const y1 = Math.min(height - 1 - edgeMargin, pos.y + halfShore - 1);
            // Land pad behind shore.
            fillRect(terrain, width, height, Math.min(pos.x - stepX * 2, shoreX), y0, Math.max(pos.x - stepX * 2, shoreX), y1, TILES.SAND);
            // Open water all the way past the island edge into the central sea.
            const clearEnd = shoreX + stepX * Math.max(CRUISER_CHANNEL_WIDTH + 2, r + 4);
            fillRect(terrain, width, height, shoreX + stepX, y0, clearEnd, y1, TILES.WATER);
        } else {
            const stepY = dy >= 0 ? 1 : -1;
            const shoreY = Math.max(edgeMargin + 4, Math.min(height - edgeMargin - 5, pos.y + stepY * Math.min(16, Math.max(4, Math.floor(r * 0.5)))));
            const x0 = Math.max(edgeMargin, pos.x - halfShore);
            const x1 = Math.min(width - 1 - edgeMargin, pos.x + halfShore - 1);
            fillRect(terrain, width, height, x0, Math.min(pos.y - stepY * 2, shoreY), x1, Math.max(pos.y - stepY * 2, shoreY), TILES.SAND);
            const clearEnd = shoreY + stepY * Math.max(CRUISER_CHANNEL_WIDTH + 2, r + 4);
            fillRect(terrain, width, height, x0, shoreY + stepY, x1, clearEnd, TILES.WATER);
        }

        // Guarantee a clean 5x5 buildable HQ pad around every start.
        ensureHqPad(terrain, width, height, pos, 2);
    }

    // Re-guarantee a clear cruiser-width moat between every pair of distinct islands.
    for (let i = 0; i < starts.length; i++) {
        for (let j = i + 1; j < starts.length; j++) {
            const a = starts[i];
            const b = starts[j];
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy);
            if (len < 1) continue;
            const nx = -dy / len;
            const ny = dx / len;
            const halfW = Math.ceil(CRUISER_CHANNEL_WIDTH / 2);
            const span = Math.max(4, Math.ceil(Math.min(baseRadius, len * 0.45)));
            for (let s = -span; s <= span; s++) {
                const cx = mx + nx * s;
                const cy = my + ny * s;
                fillRect(terrain, width, height, cx - halfW, cy - halfW, cx + halfW, cy + halfW, TILES.WATER);
            }
        }
    }

    clearBridgesOnWater(terrain, width, height);
    return terrain;
}

/**
 * Find a straight buildable shore segment of at least `minLength` tiles with
 * `minWaterDepth` tiles of open water immediately adjacent, within `maxDist`
 * tiles of `start`.
 *
 * Returns `{ tx, ty, length, facing, waterAnchor }` (`facing`: 0=N, 1=E, 2=S, 3=W) or `null`.
 */
export function findStraightShoreNear(terrain, start, {
    maxDist = MAX_SHORE_DISTANCE,
    minLength = MIN_STRAIGHT_SHORE_LEN,
    minWaterDepth = CRUISER_CHANNEL_WIDTH
} = {}) {
    const height = terrain.length;
    const width = terrain[0]?.length || 0;
    if (!start || width === 0 || height === 0) return null;

    const minX = Math.max(0, Math.floor(start.x - maxDist));
    const maxX = Math.min(width - 1, Math.ceil(start.x + maxDist));
    const minY = Math.max(0, Math.floor(start.y - maxDist));
    const maxY = Math.min(height - 1, Math.ceil(start.y + maxDist));

    let best = null;
    let bestDist = Infinity;

    const checkRun = (tx, ty, facing) => {
        const horiz = facing === 0 || facing === 2;
        const stepOutX = facing === 1 ? 1 : facing === 3 ? -1 : 0;
        const stepOutY = facing === 2 ? 1 : facing === 0 ? -1 : 0;

        for (let k = 0; k < minLength; k++) {
            const lx = horiz ? tx + k : tx;
            const ly = horiz ? ty : ty + k;
            if (!inBounds(lx, ly, width, height) || !isBuildable(terrain[ly][lx])) return;
            for (let d = 1; d <= minWaterDepth; d++) {
                const wx = lx + stepOutX * d;
                const wy = ly + stepOutY * d;
                if (!inBounds(wx, wy, width, height) || !isWater(terrain[wy][wx])) return;
            }
        }

        const midX = horiz ? tx + minLength / 2 : tx + 0.5;
        const midY = horiz ? ty + 0.5 : ty + minLength / 2;
        const dist = Math.hypot(midX - start.x, midY - start.y);
        if (dist > maxDist || dist >= bestDist) return;

        // Compute top-left anchor of a `minWaterDepth x minWaterDepth` open-water square adjacent to this shore.
        const ax = facing === 1
            ? tx + 1
            : facing === 3
                ? tx - minWaterDepth
                : tx + Math.floor((minLength - minWaterDepth) / 2);
        const ay = facing === 2
            ? ty + 1
            : facing === 0
                ? ty - minWaterDepth
                : ty + Math.floor((minLength - minWaterDepth) / 2);

        bestDist = dist;
        best = { tx, ty, length: minLength, facing, distance: dist, waterAnchor: { x: ax, y: ay } };
    };

    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            if (!isBuildable(terrain[y][x])) continue;
            if (x + minLength <= width) {
                checkRun(x, y, 0);
                checkRun(x, y, 2);
            }
            if (y + minLength <= height) {
                checkRun(x, y, 1);
                checkRun(x, y, 3);
            }
        }
    }

    return best;
}

/**
 * Build a Uint8Array marking every top-left `(x, y)` where a `size x size`
 * square consists solely of open water tiles (matching NavMap anchor rules).
 */
export function buildWaterClearanceAnchors(terrain, width, height, size = CRUISER_CHANNEL_WIDTH) {
    const anchors = new Uint8Array(width * height);
    if (size <= 0 || width < size || height < size) return anchors;

    const sum = new Int32Array((width + 1) * (height + 1));
    const stride = width + 1;
    for (let y = 0; y < height; y++) {
        const row = terrain[y];
        for (let x = 0; x < width; x++) {
            const w = isWater(row[x]) ? 1 : 0;
            sum[(y + 1) * stride + (x + 1)] = w
                + sum[y * stride + (x + 1)]
                + sum[(y + 1) * stride + x]
                - sum[y * stride + x];
        }
    }
    const target = size * size;
    for (let y = 0; y <= height - size; y++) {
        for (let x = 0; x <= width - size; x++) {
            const area = sum[(y + size) * stride + (x + size)]
                - sum[y * stride + (x + size)]
                - sum[(y + size) * stride + x]
                + sum[y * stride + x];
            if (area === target) anchors[y * width + x] = 1;
        }
    }
    return anchors;
}

function findConnectedComponent(grid, width, height, startX, startY) {
    if (!inBounds(startX, startY, width, height) || !grid[startY * width + startX]) {
        return new Set();
    }
    const visited = new Set([startY * width + startX]);
    const queue = [[startX, startY]];
    for (let head = 0; head < queue.length; head++) {
        const [x, y] = queue[head];
        for (const [dx, dy] of CARDINAL_DIRS) {
            const nx = x + dx;
            const ny = y + dy;
            if (!inBounds(nx, ny, width, height)) continue;
            const idx = ny * width + nx;
            if (!grid[idx] || visited.has(idx)) continue;
            visited.add(idx);
            queue.push([nx, ny]);
        }
    }
    return visited;
}

/**
 * Validate NV08 coastal / island sea rules:
 *  - Every start has a straight buildable shore >= `minShoreLen` within `maxShoreDist`.
 *  - Every start's dock water connects in one cruiser-navigable water component.
 *  - No bridge sits on water cutting the sea.
 *  - On `"islands"`, no land path connects two distinct starts.
 */
export function validateSeaConnectivity(terrain, startingPositions, {
    waterMode = "coast",
    cruiserWidth = CRUISER_CHANNEL_WIDTH,
    maxShoreDist = MAX_SHORE_DISTANCE,
    minShoreLen = MIN_STRAIGHT_SHORE_LEN
} = {}) {
    const height = terrain?.length || 0;
    const width = terrain?.[0]?.length || 0;
    const starts = Array.isArray(startingPositions) ? startingPositions : [];
    const issues = [];
    const shores = [];

    if (width === 0 || height === 0 || starts.length === 0) {
        return { valid: false, issues: [{ type: "invalid_sea_map", severity: "critical", message: "Empty map or missing starts" }], shores, seaComponentSize: 0 };
    }

    // Check bridges cutting water.
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!isBridge(terrain[y][x])) continue;
            const touchesWater = CARDINAL_DIRS.some(([dx, dy]) => {
                const nx = x + dx;
                const ny = y + dy;
                return inBounds(nx, ny, width, height) && isWater(terrain[ny][nx]);
            });
            if (touchesWater) {
                issues.push({
                    type: "bridge_cuts_sea",
                    severity: "critical",
                    message: `Bridge cuts sea at (${x}, ${y})`,
                    position: { x, y }
                });
                break;
            }
        }
        if (issues.length > 0) break;
    }

    const anchors = buildWaterClearanceAnchors(terrain, width, height, cruiserWidth);
    let mainSea = null;

    for (let i = 0; i < starts.length; i++) {
        const pos = starts[i];
        const shore = findStraightShoreNear(terrain, pos, {
            maxDist: maxShoreDist,
            minLength: minShoreLen,
            minWaterDepth: cruiserWidth
        });
        shores.push(shore);
        if (!shore) {
            issues.push({
                type: "missing_straight_shore",
                severity: "critical",
                message: `Start ${i} at (${pos.x}, ${pos.y}) has no straight shore of length ${minShoreLen} within ${maxShoreDist} tiles`,
                playerId: i
            });
            continue;
        }
        const { x: ax, y: ay } = shore.waterAnchor;
        const idx = ay * width + ax;
        if (!anchors[idx]) {
            issues.push({
                type: "narrow_shore_water",
                severity: "critical",
                message: `Start ${i} shore water at (${ax}, ${ay}) cannot fit a ${cruiserWidth}x${cruiserWidth} cruiser`,
                playerId: i
            });
            continue;
        }
        if (!mainSea) {
            mainSea = findConnectedComponent(anchors, width, height, ax, ay);
        } else if (!mainSea.has(idx)) {
            issues.push({
                type: "disconnected_sea",
                severity: "critical",
                message: `Start ${i} shore water is disconnected from the shared cruiser-navigable sea`,
                playerId: i
            });
        }
    }

    // On islands maps, no ground-passable path may connect two distinct starts.
    if (waterMode === "islands" && starts.length > 1) {
        const land = new Uint8Array(width * height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const kind = tileKind(terrain[y][x]);
                land[y * width + x] = kind && kind !== "water" && kind !== "rock" ? 1 : 0;
            }
        }
        const start0 = starts[0];
        const comp0 = findConnectedComponent(land, width, height, start0.x, start0.y);
        for (let i = 1; i < starts.length; i++) {
            const p = starts[i];
            if (comp0.has(p.y * width + p.x)) {
                issues.push({
                    type: "islands_connected_by_land",
                    severity: "critical",
                    message: `Island start ${i} at (${p.x}, ${p.y}) is reachable by land from start 0`,
                    playerId: i
                });
            }
        }
    }

    return {
        valid: issues.length === 0,
        issues,
        shores,
        seaComponentSize: mainSea ? mainSea.size : 0
    };
}
