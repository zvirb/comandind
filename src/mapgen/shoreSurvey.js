import { WATER_DEPTH } from "../map/waterDepth.js";
import { isBuildable, isRock, isShore, isWater } from "./TileIds.js";

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// Only the largest water body allows coastal construction (NV03).
function mainWater(terrain, width, height) {
    const labels = new Int32Array(width * height);
    let largest = 0, best = 0;
    for (let i = 0; i < labels.length; i++) {
        if (labels[i] || !isWater(terrain[Math.floor(i / width)][i % width])) continue;
        const queue = [i];
        labels[i] = i + 1;
        for (let k = 0; k < queue.length; k++) {
            const u = queue[k] % width, v = Math.floor(queue[k] / width);
            for (const [dx, dy] of DIRS) {
                const j = (v + dy) * width + u + dx;
                if (!labels[j] && isWater(terrain[v + dy]?.[u + dx])) {
                    labels[j] = i + 1;
                    queue.push(j);
                }
            }
        }
        if (queue.length > best) {
            best = queue.length;
            largest = i + 1;
        }
    }
    return i => labels[i] === largest;
}

// Count cardinal land/water borders, including both edges of a corner.
// Flood out from all starts together so a shared bank is split between
// neighbours and uninhabited islands cannot improve a home's score.
export function surveyHomeShores({ terrain, terrainHeight, waterDepth, startingPositions, resources = [], rampAxes }) {
    const width = terrain[0].length;
    const height = terrain.length;
    const sea = mainWater(terrain, width, height);
    const reserved = new Set();
    for (const field of resources) {
        for (const { x, y } of field) reserved.add(y * width + x);
    }
    const owner = new Int16Array(width * height).fill(-1);
    const queue = [];
    const homes = startingPositions.map(({ x, y }, side) => {
        owner[y * width + x] = side;
        queue.push(y * width + x);
        return { seaOpen: 0, seaBorders: 0, borders: 0, open: 0, cliffs: 0, flatRocks: 0, badHeads: 0, berth: 0, nearest: Infinity, sites: [] };
    });
    const low = (x, y) => {
        const tile = terrain[y]?.[x];
        return (isBuildable(tile) || isShore(tile)) && !terrainHeight?.[y * width + x];
    };
    const clearLand = (x, y) => low(x, y) && !reserved.has(y * width + x) && !rampAxes?.[y * width + x];
    const covered = new Set();
    for (let k = 0; k < queue.length; k++) {
        const i = queue[k];
        const x = i % width, y = Math.floor(i / width);
        const side = owner[i], home = homes[side];
        for (const [facing, [dx, dy]] of DIRS.entries()) {
            const nx = x + dx, ny = y + dy, j = ny * width + nx;
            if (!terrain[ny]?.[nx]) continue;
            if (!isWater(terrain[ny][nx])) {
                if (owner[j] === -1) {
                    owner[j] = side;
                    queue.push(j);
                }
                continue;
            }
            home.borders++;
            if (sea(j)) home.seaBorders++;
            if (isRock(terrain[y][x]) && !terrainHeight?.[i]) home.flatRocks++;
            if (terrainHeight?.[i] > 0 || isRock(terrain[y][x])) {
                home.cliffs++;
                // A headland must have a raised back, not a high lip.
                const high = (a, b) => terrain[b]?.[a] && terrainHeight?.[b * width + a] > 0;
                if (!high(x - dx, y - dy) || !high(x - 2 * dx, y - 2 * dy)) home.badHeads++;
                if (!high(x - dy, y - dx)) {
                    let span = 1;
                    while (high(x + dy * span, y + dx * span)
                        && isWater(terrain[y + dy + dx * span]?.[x + dx + dy * span])) span++;
                    if (span < 6 || span > 20) home.badHeads++;
                }
            }
            if (!low(x, y)) continue;
            home.open++;
            if (!sea(j)) continue;
            home.seaOpen++;

            // A common footprint for the 8x5 quay (three land rows),
            // yard, station and pier. Leave twelve clear tiles beyond the
            // quay face for a container ship and check its deep approach.
            const strip = [];
            let deep = 0;
            for (let t = 0; t < 8; t++) {
                const u = x + t * Math.abs(dy), v = y + t * Math.abs(dx);
                if (![0, 1, 2].every(d => clearLand(u - dx * d, v - dy * d))) break;
                let clear = 0, hasDepth = false;
                for (let d = 1; d <= 14; d++) {
                    const a = u + dx * d, b = v + dy * d;
                    if (!isWater(terrain[b]?.[a]) || reserved.has(b * width + a)) break;
                    if (d >= 3 && d <= 12 && waterDepth[b * width + a] === WATER_DEPTH.DEEP) hasDepth = true;
                    clear++;
                }
                if (clear < 14) break;
                if (hasDepth) deep++;
                strip.push(v * width + u);
            }
            if (strip.length < 8 || deep < 4) continue;
            const start = startingPositions[side];
            const distance = Math.hypot(x + 3.5 * Math.abs(dy) - start.x, y + 3.5 * Math.abs(dx) - start.y);
            home.nearest = Math.min(home.nearest, distance);
            if (distance <= 40) home.sites.push({ x, y, dx, dy, facing, distance });
            for (const idx of strip) {
                const key = idx * 4 + facing;
                covered.add(key);
            }
        }
    }
    for (const key of covered) {
        const idx = Math.floor(key / 4);
        homes[owner[idx]].berth++;
    }
    return homes;
}
