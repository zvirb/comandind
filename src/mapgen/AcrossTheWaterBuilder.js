/**
 * Large ocean-crossing skirmish maps: `two-shores` and `islands` (M66).
 *
 * Builds directly on `SeaMapBuilder.js` (NV08) and scales smoothly from
 * compact 96x96 test maps up to 768x768 full skirmish maps.
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { TILES, isBuildable, isRock, isWater, tileKind } from "./TileIds.js";
import {
    CRUISER_CHANNEL_WIDTH,
    MIN_STRAIGHT_SHORE_LEN,
    buildWaterClearanceAnchors,
    findStraightShoreNear
} from "./SeaMapBuilder.js";
import { createRngFn } from "../core/seededRandom.js";

export const ACROSS_WATER_KINDS = Object.freeze(["two-shores", "islands", "great-river"]);
export const BEACH_KINDS = Object.freeze(["wide", "narrow", "hidden"]);
export const BEACH_WIDTHS = Object.freeze({
    wide: 8,   // 4 landing craft side by side
    narrow: 4, // 2 landing craft
    hidden: 2  // 1 landing craft
});

const CARDINAL_DIRS = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);

/** Normalize an optional across-the-water map kind. */
export function normalizeAcrossWaterKind(kind) {
    return ACROSS_WATER_KINDS.includes(kind) ? kind : null;
}

/**
 * Derive open-sea crossing width in tiles from landing craft speed.
 * At default speed (`30 * 2.8 = 84 px/s`, `48 px/tile` -> `1.75 tiles/s`),
 * a 2.2-minute crossing is ~231 tiles (or ~120 tiles with `crossingMinutes = 1.15`).
 * Uses `crossingMinutes` clamped to stay proportional to map size on smaller maps.
 */
export function computeSeaWidthTiles({
    landingCraftSpeed = 30,
    unitSpeedScale = 2.8,
    tileSize = 48,
    crossingMinutes = 2.2,
    mapWidth = null
} = {}) {
    const tilesPerSec = (landingCraftSpeed * unitSpeedScale) / Math.max(1, tileSize);
    const derived = Math.round(tilesPerSec * Math.max(0.5, crossingMinutes) * 60);
    // Keep roughly 120 tiles minimum on full 384+ maps; scale proportionally on smaller test maps.
    if (Number.isFinite(mapWidth) && mapWidth > 0) {
        return Math.max(12, Math.min(Math.floor(mapWidth * 0.42), derived));
    }
    return Math.max(60, derived);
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

function carveWideCorridor(terrain, width, height, x0, y0, x1, y1, halfWidth = 2) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = Math.round(x0 + (x1 - x0) * t);
        const cy = Math.round(y0 + (y1 - y0) * t);
        fillRect(terrain, width, height, cx - halfWidth, cy - halfWidth, cx + halfWidth, cy + halfWidth, TILES.SAND);
    }
}

function isSameTeam(alliances, i, j) {
    if (!Array.isArray(alliances) || alliances.length <= Math.max(i, j)) return false;
    const a = alliances[i];
    const b = alliances[j];
    return a !== null && a !== undefined && a !== "none" && a === b;
}

/**
 * Assign starts onto west (0) or east (1) shore while keeping allies together
 * and balancing non-allied sides evenly across both shores.
 */
function assignCoasts(count, alliances = null) {
    const sides = new Array(count).fill(0);
    if (!Array.isArray(alliances) || alliances.length < count) {
        for (let i = 0; i < count; i++) sides[i] = i % 2;
        return sides;
    }
    const groups = new Map();
    for (let i = 0; i < count; i++) {
        const key = alliances[i] !== null && alliances[i] !== undefined && alliances[i] !== "none"
            ? `team:${alliances[i]}`
            : `solo:${i}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(i);
    }
    const sorted = [...groups.values()].sort((a, b) => b.length - a.length || a[0] - b[0]);
    let wCount = 0;
    let eCount = 0;
    for (const members of sorted) {
        const coast = wCount <= eCount ? 0 : 1;
        for (const idx of members) sides[idx] = coast;
        if (coast === 0) wCount += members.length;
        else eCount += members.length;
    }
    // If all players share one alliance label, keep at least one on each coast for testability.
    if (count > 1 && (wCount === 0 || eCount === 0)) {
        for (let i = 0; i < count; i++) sides[i] = i % 2;
    }
    return sides;
}

function placeMiddleIslands(terrain, width, height, count, radius, xCenter, ySpread) {
    const islands = [];
    for (let i = 0; i < count; i++) {
        const cy = count === 1
            ? Math.floor(height / 2)
            : Math.round(height * 0.5 + ((i / (count - 1)) - 0.5) * ySpread);
        const cx = Math.floor(xCenter);
        for (let y = Math.max(4, cy - radius); y <= Math.min(height - 5, cy + radius); y++) {
            for (let x = Math.max(4, cx - radius); x <= Math.min(width - 5, cx + radius); x++) {
                if (Math.hypot(x - cx, y - cy) <= radius) {
                    terrain[y][x] = TILES.SAND;
                }
            }
        }
        islands.push({ id: i, x: cx, y: cy, radius });
    }
    return islands;
}

/**
 * Build a `two-shores` map: two facing coasts separated by an open sea with
 * middle islands, rocky coastlines broken by 4–6 beaches per home shore, and
 * straight deep-water dock stretches for every start.
 */
export function buildTwoShoresMap(terrain, startingPositions, width, height, {
    alliances = null,
    seed = 1,
    seaWidthTiles = null
} = {}) {
    const rng = createRngFn((seed ?? 1) + 6601);
    const starts = Array.isArray(startingPositions) ? startingPositions : [];
    const n = Math.max(2, starts.length);
    const seaWidth = Number.isFinite(seaWidthTiles) && seaWidthTiles > 0
        ? Math.max(12, Math.min(Math.floor(width * 0.44), Math.floor(seaWidthTiles)))
        : computeSeaWidthTiles({ mapWidth: width });

    const centerX = Math.floor(width / 2);
    const westShoreX = Math.max(16, centerX - Math.floor(seaWidth / 2));
    const eastShoreX = Math.min(width - 17, westShoreX + seaWidth);

    // Base fill: open sea in the middle, buildable land on both shores.
    fillRect(terrain, width, height, 0, 0, width - 1, height - 1, TILES.WATER);
    fillRect(terrain, width, height, 0, 0, westShoreX, height - 1, TILES.SAND);
    fillRect(terrain, width, height, eastShoreX, 0, width - 1, height - 1, TILES.SAND);

    // Line both coast edges with rocky cliffs (carved open at beaches & dock stretches below).
    fillRect(terrain, width, height, westShoreX, 0, westShoreX, height - 1, TILES.ROCK);
    fillRect(terrain, width, height, eastShoreX, 0, eastShoreX, height - 1, TILES.ROCK);

    // Middle islands large enough for a second base, strictly inside the open sea.
    const midCount = width >= 384 ? 3 : (seaWidth >= 32 ? 2 : 1);
    const midRadius = Math.max(5, Math.min(18, Math.floor((seaWidth - CRUISER_CHANNEL_WIDTH * 2 - 4) / 2)));
    const middleIslands = midRadius >= 5
        ? placeMiddleIslands(terrain, width, height, midCount, midRadius, centerX, Math.floor(height * 0.48))
        : [];

    // Assign starts to coasts and spread them evenly vertically on their coast.
    const coastOf = assignCoasts(n, alliances);
    const coastMembers = [[], []];
    for (let i = 0; i < n; i++) coastMembers[coastOf[i]].push(i);

    const beaches = [];
    let beachId = 0;
    const updatedStarts = new Array(n);

    for (let coast = 0; coast < 2; coast++) {
        const members = coastMembers[coast];
        const shoreX = coast === 0 ? westShoreX : eastShoreX;
        const inlandDir = coast === 0 ? -1 : 1;
        const waterFacing = coast === 0 ? 1 : 3;
        const baseInset = Math.max(7, Math.min(18, Math.floor(shoreX * 0.28)));
        const bandH = Math.max(16, Math.floor((height - 16) / Math.max(1, members.length)));

        for (let m = 0; m < members.length; m++) {
            const sideIndex = members[m];
            const sy = Math.max(10, Math.min(height - 11, 8 + Math.floor((m + 0.5) * bandH)));
            const sx = Math.max(6, Math.min(width - 7, coast === 0 ? shoreX - baseInset : shoreX + baseInset));
            updatedStarts[sideIndex] = {
                ...(starts[sideIndex] || { playerId: sideIndex, team: sideIndex }),
                x: sx,
                y: sy
            };

            // Clear a generous HQ pad around the start.
            fillRect(terrain, width, height, sx - 4, sy - 4, sx + 4, sy + 4, TILES.SAND);

            // Straight deep-water dock stretch right along the shore beside this start.
            const dockHalf = Math.floor(MIN_STRAIGHT_SHORE_LEN / 2);
            const dy0 = Math.max(3, sy - dockHalf);
            const dy1 = Math.min(height - 4, sy + dockHalf - 1);
            fillRect(terrain, width, height, shoreX, dy0, shoreX + inlandDir * 3, dy1, TILES.SAND);
            fillRect(terrain, width, height, shoreX - inlandDir, dy0, shoreX - inlandDir * CRUISER_CHANNEL_WIDTH, dy1, TILES.WATER);

            // Carve 4 beaches along this side's shore band (2 wide? 1 wide, 2 narrow, 1 hidden — plus optional 5th).
            const kinds = members.length <= 2 && bandH >= 40
                ? ["wide", "narrow", "hidden", "narrow", "wide"]
                : ["wide", "narrow", "hidden", "narrow"];
            const yTop = Math.max(3, sy - Math.floor(bandH * 0.42));
            const yBot = Math.min(height - 4, sy + Math.floor(bandH * 0.42));
            const span = Math.max(1, yBot - yTop);
            const step = span / kinds.length;

            for (let b = 0; b < kinds.length; b++) {
                const kind = kinds[b];
                const bw = Math.min(BEACH_WIDTHS[kind], Math.max(2, Math.floor(step) - 1));
                const by = Math.max(3, Math.min(height - 4 - bw, Math.floor(yTop + b * step + (rng() * 0.5))));
                // Open cliff strip to buildable sand beach.
                fillRect(terrain, width, height, shoreX, by, shoreX + inlandDir * 2, by + bw - 1, TILES.SAND);
                // Ensure clear water directly outside the beach.
                fillRect(terrain, width, height, shoreX - inlandDir, by, shoreX - inlandDir * 2, by + bw - 1, TILES.WATER);

                const midY = by + Math.floor(bw / 2);
                const inlandX = shoreX + inlandDir * 3;
                const inlandY = midY;

                // Ensure >= 3-tile-wide clear road inland from wide beaches to the home base.
                if (kind === "wide") {
                    carveWideCorridor(terrain, width, height, inlandX, inlandY, sx, sy, 2);
                } else {
                    carveWideCorridor(terrain, width, height, inlandX, inlandY, sx, sy, 1);
                }

                beaches.push({
                    id: beachId++,
                    sideIndex,
                    kind,
                    width: bw,
                    tx: shoreX,
                    ty: by,
                    facing: waterFacing,
                    inlandX,
                    inlandY
                });
            }
        }
    }

    // Mutate startingPositions in-place so caller references stay in sync.
    if (Array.isArray(startingPositions)) {
        startingPositions.length = 0;
        for (const s of updatedStarts) startingPositions.push(s);
    }

    return {
        terrain,
        startingPositions: updatedStarts,
        beaches,
        middleIslands,
        coastOf,
        seaWidthTiles: eastShoreX - westShoreX
    };
}

/**
 * Build an `islands` ocean map: one large home island per start arranged evenly
 * around a shared open sea with 1–3 middle islands and 4 beaches per home island.
 */
export function buildOceanIslandsMap(terrain, startingPositions, width, height, {
    seed = 1,
    seaWidthTiles = null
} = {}) {
    void seed;
    const starts = Array.isArray(startingPositions) ? startingPositions : [];
    const n = Math.max(2, starts.length);
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const minDim = Math.min(width, height);

    fillRect(terrain, width, height, 0, 0, width - 1, height - 1, TILES.WATER);

    const ringRadius = Math.floor(minDim * 0.34);
    const chord = 2 * ringRadius * Math.sin(Math.PI / n);
    const minGap = Number.isFinite(seaWidthTiles) && seaWidthTiles > 0
        ? Math.max(CRUISER_CHANNEL_WIDTH + 4, Math.min(Math.floor(chord * 0.48), Math.floor(seaWidthTiles * 0.55)))
        : Math.max(CRUISER_CHANNEL_WIDTH + 4, Math.floor(chord * 0.32));

    const maxIslandR = Math.max(8, Math.floor((chord - minGap) / 2));
    const islandR = Math.max(8, Math.min(Math.floor(minDim * 0.14), maxIslandR));

    const beaches = [];
    let beachId = 0;
    const updatedStarts = [];

    for (let i = 0; i < n; i++) {
        const angle = (i * 2 * Math.PI) / n;
        const ix = Math.round(centerX + Math.cos(angle) * ringRadius);
        const iy = Math.round(centerY + Math.sin(angle) * ringRadius);

        // Stamp square-rounded island plateau with rocky rim.
        const x0 = Math.max(3, ix - islandR);
        const x1 = Math.min(width - 4, ix + islandR);
        const y0 = Math.max(3, iy - islandR);
        const y1 = Math.min(height - 4, iy + islandR);
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const d = Math.hypot(x - ix, y - iy);
                if (d <= islandR - 0.5) {
                    terrain[y][x] = d >= islandR - 1.5 ? TILES.ROCK : TILES.SAND;
                }
            }
        }
        // Clear HQ pad around island center.
        fillRect(terrain, width, height, ix - 4, iy - 4, ix + 4, iy + 4, TILES.SAND);

        // Carve 4 beaches at N/E/S/W of the island rim so every side has >= 4 landing spots.
        const cardinals = [
            { facing: 0, kind: "wide", bx: ix - 4, by: y0 + 1, horiz: true },
            { facing: 1, kind: "narrow", bx: x1 - 1, by: iy - 2, horiz: false },
            { facing: 2, kind: "wide", bx: ix - 4, by: y1 - 1, horiz: true },
            { facing: 3, kind: "hidden", bx: x0 + 1, by: iy - 1, horiz: false }
        ];
        for (const c of cardinals) {
            const bw = Math.min(BEACH_WIDTHS[c.kind], Math.max(2, islandR - 2));
            if (c.horiz) {
                const sx0 = Math.max(x0 + 1, Math.min(x1 - bw, c.bx));
                fillRect(terrain, width, height, sx0, c.by - 1, sx0 + bw - 1, c.by + 1, TILES.SAND);
                const outY = c.facing === 0 ? c.by - 2 : c.by + 2;
                fillRect(terrain, width, height, sx0, outY, sx0 + bw - 1, outY, TILES.WATER);
                const inX = sx0 + Math.floor(bw / 2);
                const inY = c.facing === 0 ? c.by + 2 : c.by - 2;
                carveWideCorridor(terrain, width, height, inX, inY, ix, iy, c.kind === "wide" ? 2 : 1);
                beaches.push({ id: beachId++, sideIndex: i, kind: c.kind, width: bw, tx: sx0, ty: c.by, facing: c.facing, inlandX: inX, inlandY: inY });
            } else {
                const sy0 = Math.max(y0 + 1, Math.min(y1 - bw, c.by));
                fillRect(terrain, width, height, c.bx - 1, sy0, c.bx + 1, sy0 + bw - 1, TILES.SAND);
                const outX = c.facing === 3 ? c.bx - 2 : c.bx + 2;
                fillRect(terrain, width, height, outX, sy0, outX, sy0 + bw - 1, TILES.WATER);
                const inX = c.facing === 3 ? c.bx + 2 : c.bx - 2;
                const inY = sy0 + Math.floor(bw / 2);
                carveWideCorridor(terrain, width, height, inX, inY, ix, iy, 1);
                beaches.push({ id: beachId++, sideIndex: i, kind: c.kind, width: bw, tx: c.bx, ty: sy0, facing: c.facing, inlandX: inX, inlandY: inY });
            }
        }

        // Flatten the side facing the central sea into a straight >= 8-tile dock shore.
        const dx = centerX - ix;
        const dy = centerY - iy;
        const halfDock = Math.floor(MIN_STRAIGHT_SHORE_LEN / 2);
        if (Math.abs(dx) >= Math.abs(dy)) {
            const stepX = dx >= 0 ? 1 : -1;
            const dockX = stepX > 0 ? Math.min(width - 6, ix + islandR - 2) : Math.max(5, ix - islandR + 2);
            const dy0 = Math.max(4, iy - halfDock);
            const dy1 = Math.min(height - 5, iy + halfDock - 1);
            fillRect(terrain, width, height, dockX - stepX * 2, dy0, dockX, dy1, TILES.SAND);
            fillRect(terrain, width, height, dockX + stepX, dy0, dockX + stepX * (CRUISER_CHANNEL_WIDTH + 2), dy1, TILES.WATER);
        } else {
            const stepY = dy >= 0 ? 1 : -1;
            const dockY = stepY > 0 ? Math.min(height - 6, iy + islandR - 2) : Math.max(5, iy - islandR + 2);
            const dx0 = Math.max(4, ix - halfDock);
            const dx1 = Math.min(width - 5, ix + halfDock - 1);
            fillRect(terrain, width, height, dx0, dockY - stepY * 2, dx1, dockY, TILES.SAND);
            fillRect(terrain, width, height, dx0, dockY + stepY, dx1, dockY + stepY * (CRUISER_CHANNEL_WIDTH + 2), TILES.WATER);
        }

        updatedStarts.push({
            ...(starts[i] || { playerId: i, team: i }),
            x: ix,
            y: iy
        });
    }

    // Place 1 central middle island (large enough for a second base) if it leaves cruiser room.
    const innerRoom = ringRadius - islandR - CRUISER_CHANNEL_WIDTH - 4;
    const middleIslands = innerRoom >= 6
        ? placeMiddleIslands(terrain, width, height, 1, Math.min(14, innerRoom), centerX, 0)
        : [];

    if (Array.isArray(startingPositions)) {
        startingPositions.length = 0;
        for (const s of updatedStarts) startingPositions.push(s);
    }

    return {
        terrain,
        startingPositions: updatedStarts,
        beaches,
        middleIslands,
        seaWidthTiles: minGap
    };
}

function floodLandComponent(terrain, width, height, sx, sy) {
    const seen = new Uint8Array(width * height);
    const startIdx = sy * width + sx;
    if (sx < 0 || sy < 0 || sx >= width || sy >= height) return seen;
    const queue = [startIdx];
    seen[startIdx] = 1;
    for (let head = 0; head < queue.length; head++) {
        const cur = queue[head];
        const x = cur % width;
        const y = (cur - x) / width;
        for (const [dx, dy] of CARDINAL_DIRS) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const idx = ny * width + nx;
            if (seen[idx]) continue;
            const t = terrain[ny][nx];
            if (isWater(t) || isRock(t)) continue;
            seen[idx] = 1;
            queue.push(idx);
        }
    }
    return seen;
}

function hasWideLandPath(terrain, width, height, x0, y0, x1, y1, clearSize = 3) {
    const ok = new Uint8Array(width * height);
    const sum = new Int32Array((width + 1) * (height + 1));
    const stride = width + 1;
    for (let y = 0; y < height; y++) {
        const row = terrain[y];
        for (let x = 0; x < width; x++) {
            const k = tileKind(row[x]);
            const pass = k && k !== "water" && k !== "rock" ? 1 : 0;
            sum[(y + 1) * stride + (x + 1)] = pass + sum[y * stride + (x + 1)] + sum[(y + 1) * stride + x] - sum[y * stride + x];
        }
    }
    const target = clearSize * clearSize;
    for (let y = 0; y <= height - clearSize; y++) {
        for (let x = 0; x <= width - clearSize; x++) {
            const area = sum[(y + clearSize) * stride + (x + clearSize)]
                - sum[y * stride + (x + clearSize)]
                - sum[(y + clearSize) * stride + x]
                + sum[y * stride + x];
            if (area === target) ok[y * width + x] = 1;
        }
    }
    const snap = (px, py) => {
        for (let r = 0; r <= 4; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    const ax = px - 1 + dx;
                    const ay = py - 1 + dy;
                    if (ax >= 0 && ay >= 0 && ax <= width - clearSize && ay <= height - clearSize && ok[ay * width + ax]) {
                        return ay * width + ax;
                    }
                }
            }
        }
        return -1;
    };
    const startIdx = snap(x0, y0);
    const goalIdx = snap(x1, y1);
    if (startIdx < 0 || goalIdx < 0) return false;
    if (startIdx === goalIdx) return true;

    const seen = new Uint8Array(width * height);
    const queue = [startIdx];
    seen[startIdx] = 1;
    for (let head = 0; head < queue.length; head++) {
        const cur = queue[head];
        const x = cur % width;
        const y = (cur - x) / width;
        for (const [dx, dy] of CARDINAL_DIRS) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const idx = ny * width + nx;
            if (seen[idx] || !ok[idx]) continue;
            if (idx === goalIdx) return true;
            seen[idx] = 1;
            queue.push(idx);
        }
    }
    return false;
}

/**
 * Validate an M66 ocean-crossing skirmish map:
 *  - No land path connects any two rival (non-allied) starts.
 *  - Every home shore/island has >= 4 beaches including at least one `wide`.
 *  - Every `wide` beach has a >= 3-tile-wide land route to its home start.
 *  - Crossing distances between rival starts differ by at most 10%.
 *  - Every start has a straight dock shore connected to the shared cruiser sea.
 */
export function validateAcrossTheWaterMap(mapData, { alliances = null } = {}) {
    const terrain = mapData?.terrain;
    const starts = mapData?.startingPositions || [];
    const beaches = mapData?.beaches || [];
    const height = terrain?.length || 0;
    const width = terrain?.[0]?.length || 0;
    const issues = [];

    if (width === 0 || height === 0 || starts.length < 2) {
        return { valid: false, issues: [{ type: "invalid_map", severity: "critical", message: "Missing terrain or starts" }] };
    }

    // 1. No land path between rivals on different coasts (or between any rivals on islands).
    const coastOf = Array.isArray(mapData?.coastOf) ? mapData.coastOf : null;
    const onSameCoast = (i, j) => Boolean(coastOf && coastOf[i] === coastOf[j]);
    const comps = starts.map((s) => floodLandComponent(terrain, width, height, s.x, s.y));
    for (let i = 0; i < starts.length; i++) {
        for (let j = i + 1; j < starts.length; j++) {
            if (isSameTeam(alliances, i, j) || onSameCoast(i, j)) continue;
            const pj = starts[j];
            if (comps[i][pj.y * width + pj.x]) {
                issues.push({
                    type: "rival_land_route",
                    severity: "critical",
                    message: `Rival starts ${i} and ${j} are connected by land`,
                    pair: [i, j]
                });
            }
        }
    }

    // 2. Beach counts and wide-beach inland access.
    for (let i = 0; i < starts.length; i++) {
        const mine = beaches.filter((b) => b.sideIndex === i);
        if (mine.length < 4) {
            issues.push({
                type: "too_few_beaches",
                severity: "critical",
                message: `Start ${i} has ${mine.length} beaches (need >= 4)`,
                playerId: i
            });
        }
        const wideBeaches = mine.filter((b) => b.kind === "wide");
        if (wideBeaches.length === 0) {
            issues.push({
                type: "missing_wide_beach",
                severity: "critical",
                message: `Start ${i} has no wide beach`,
                playerId: i
            });
        }
        for (const wb of wideBeaches) {
            if (!hasWideLandPath(terrain, width, height, wb.inlandX, wb.inlandY, starts[i].x, starts[i].y, 3)) {
                issues.push({
                    type: "blocked_wide_beach",
                    severity: "critical",
                    message: `Wide beach ${wb.id} for start ${i} has no 3-tile-wide land route to base`,
                    playerId: i,
                    beachId: wb.id
                });
            }
        }
    }

    // 3. Crossing distance parity (<= 10% spread from each start to its nearest cross-sea rival).
    const minDists = [];
    for (let i = 0; i < starts.length; i++) {
        let nearest = Infinity;
        for (let j = 0; j < starts.length; j++) {
            if (i === j || isSameTeam(alliances, i, j) || onSameCoast(i, j)) continue;
            const d = coastOf
                ? Math.abs(starts[i].x - starts[j].x)
                : Math.hypot(starts[i].x - starts[j].x, starts[i].y - starts[j].y);
            if (d < nearest) nearest = d;
        }
        if (Number.isFinite(nearest)) minDists.push(nearest);
    }
    let crossingSpread = 0;
    if (minDists.length >= 2) {
        const lo = Math.min(...minDists);
        const hi = Math.max(...minDists);
        crossingSpread = hi > 0 ? (hi - lo) / hi : 0;
        if (crossingSpread > 0.1) {
            issues.push({
                type: "unfair_crossing_distance",
                severity: "high",
                message: `Rival crossing distances differ by ${(crossingSpread * 100).toFixed(1)}% (> 10%)`,
                value: crossingSpread
            });
        }
    }

    // 4. Every start has a straight dock shore connected to the shared cruiser sea.
    const anchors = buildWaterClearanceAnchors(terrain, width, height, CRUISER_CHANNEL_WIDTH);
    let mainSea = null;
    for (let i = 0; i < starts.length; i++) {
        const shore = findStraightShoreNear(terrain, starts[i], {
            maxDist: Math.max(40, Math.floor(width * 0.25)),
            minLength: MIN_STRAIGHT_SHORE_LEN,
            minWaterDepth: CRUISER_CHANNEL_WIDTH
        });
        if (!shore) {
            issues.push({
                type: "missing_dock_shore",
                severity: "critical",
                message: `Start ${i} has no straight dock shore for naval yard/pier`,
                playerId: i
            });
            continue;
        }
        const { x: ax, y: ay } = shore.waterAnchor;
        const idx = ay * width + ax;
        if (!anchors[idx]) {
            issues.push({
                type: "narrow_dock_water",
                severity: "critical",
                message: `Start ${i} dock water cannot fit a ${CRUISER_CHANNEL_WIDTH}x${CRUISER_CHANNEL_WIDTH} cruiser`,
                playerId: i
            });
            continue;
        }
        if (!mainSea) {
            mainSea = new Uint8Array(width * height);
            const q = [idx];
            mainSea[idx] = 1;
            for (let h = 0; h < q.length; h++) {
                const cur = q[h];
                const cx = cur % width;
                const cy = (cur - cx) / width;
                for (const [dx, dy] of CARDINAL_DIRS) {
                    const nx = cx + dx;
                    const ny = cy + dy;
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    const nIdx = ny * width + nx;
                    if (mainSea[nIdx] || !anchors[nIdx]) continue;
                    mainSea[nIdx] = 1;
                    q.push(nIdx);
                }
            }
        } else if (!mainSea[idx]) {
            issues.push({
                type: "disconnected_dock_sea",
                severity: "critical",
                message: `Start ${i} dock water is disconnected from the shared sea`,
                playerId: i
            });
        }
    }

    // Sanity check: confirm HQ pads remain buildable.
    for (let i = 0; i < starts.length; i++) {
        if (!isBuildable(terrain[starts[i].y]?.[starts[i].x])) {
            issues.push({
                type: "blocked_start_tile",
                severity: "critical",
                message: `Start ${i} is not on buildable land`,
                playerId: i
            });
        }
    }

    return {
        valid: issues.length === 0,
        issues,
        crossingSpread
    };
}
