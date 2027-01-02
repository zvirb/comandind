/**
 * How fair a finished map is, measured instead of copied (M41).
 *
 * For every start: the way the widest vehicle drives to the first seams, the
 * metal and crystal within 40 and within 80 tiles, the open level ground to
 * build on, and how much of the ring round the base is a way in. Each figure
 * may differ by 10% of the average between the best and the worst start, and
 * every start must reach every other.
 *
 * Plain arithmetic only, so all players in a match measure the same.
 */

import { DEFAULT_MINING_RULES, getSiteYieldPerMinute } from "../map/stripMines.js";

const { sqrt, abs, max, min, floor, round } = Math;

/** Most the starts may differ, in percent of their average. */
export const FAIRNESS_LIMIT_PCT = 10;
/** Tiles round a start that count as its building ground, and the ring where ways in are counted. */
const BUILD_RADIUS = 30;
const RING_RADIUS = 33;

const BLOCKS = /^(water|rock|cliff|tree)-/;
const FAR = 0x7fffffff;

const spread = (values) => {
    const average = values.reduce((a, b) => a + b, 0) / values.length;
    return average > 0 ? ((max(...values) - min(...values)) / average) * 100 : 0;
};

/** Driving distance in tenths of a tile from one tile to all others for a vehicle three tiles wide. */
function driveFrom({ width, height, fits, heights, ramps }, start) {
    const way = new Int32Array(width * height).fill(FAR);
    // Steps cost 10 or 14, so 15 buckets in a circle hold every open tile in order
    const buckets = Array.from({ length: 15 }, () => []);
    way[start] = 0;
    buckets[0].push(start);
    let open = 1;
    for (let cost = 0; open > 0; cost++) {
        const bucket = buckets[cost % 15];
        for (let k = 0; k < bucket.length; k++) {
            const i = bucket[k];
            open--;
            if (way[i] !== cost) continue;
            const x = i % width;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx;
                    const j = i + dy * width + dx;
                    if (nx < 0 || nx >= width || j < 0 || j >= width * height || !fits[j]) continue;
                    if (heights && heights[i] !== heights[j] && !ramps[i] && !ramps[j]) continue;
                    const next = cost + (dx && dy ? 14 : 10);
                    if (next >= way[j]) continue;
                    way[j] = next;
                    buckets[next % 15].push(j);
                    open++;
                }
            }
        }
        bucket.length = 0;
    }
    return way;
}

/** Shortest drive to any tile within `reach` of a place, in tiles. */
function driveTo(way, width, height, x, y, reach) {
    let best = FAR;
    for (let ty = max(0, round(y) - reach); ty <= min(height - 1, round(y) + reach); ty++) {
        for (let tx = max(0, round(x) - reach); tx <= min(width - 1, round(x) + reach); tx++) best = min(best, way[ty * width + tx]);
    }
    return best === FAR ? Infinity : best / 10;
}

/**
 * Measure a generated map. Returns `{ starts, spreads, worstPct, connected, fair }`:
 * the figures per start, their spread in percent, and whether all are within `limitPct`.
 */
export function measureMapFairness(map, { limitPct = FAIRNESS_LIMIT_PCT, miningRules = DEFAULT_MINING_RULES } = {}) {
    const { terrain, startingPositions, stripMines = [], resources = [], dieselSeeps = [] } = map;
    const height = terrain.length;
    const width = terrain[0].length;
    const scale = min(1, min(width, height) / 256);
    const n = width * height;
    const heights = map.terrainHeight ?? null;
    const ramps = map.rampAxes ?? new Uint8Array(n);
    const shut = new Uint8Array(n);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (BLOCKS.test(terrain[y][x])) shut[y * width + x] = 1;
    const fits = new Uint8Array(n);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const i = y * width + x;
            fits[i] = shut[i] || shut[i - 1] || shut[i + 1] || shut[i - width] || shut[i + width]
                || shut[i - width - 1] || shut[i - width + 1] || shut[i + width - 1] || shut[i + width + 1] ? 0 : 1;
        }
    }
    const grid = { width, height, fits, heights, ramps };

    const starts = startingPositions.map((start) => {
        const owner = start.playerId;
        const way = driveFrom(grid, start.y * width + start.x);
        const away = (x, y) => sqrt((x - start.x) * (x - start.x) + (y - start.y) * (y - start.y));
        const drives = stripMines.filter((site) => site.ownerPlayerId === owner).map((site) => {
            // Any way into the pit counts; its ramps lead down from the rim
            const tiles = site.ramps?.length ? site.ramps.flatMap((ramp) => ramp.tiles) : site.rampTiles;
            return min(...tiles.map((t) => way[t.y * width + t.x])) / 10;
        });
        const field = resources.reduce((best, tiles) => {
            const d = min(...tiles.map((t) => away(t.x, t.y)));
            return d < best.d ? { d, tiles } : best;
        }, { d: Infinity, tiles: [] });
        if (field.tiles.length) drives.push(min(...field.tiles.map((t) => way[t.y * width + t.x])) / 10);
        const seep = dieselSeeps.find((s) => s.ownerPlayerId === owner);
        if (seep) drives.push(driveTo(way, width, height, seep.x, seep.y, 2));

        const within = (radius) => {
            let metal = 0;
            let crystal = 0;
            for (const site of stripMines) {
                if (away(site.x + site.width / 2, site.y + site.height / 2) <= radius) metal += getSiteYieldPerMinute(site, miningRules);
            }
            for (const tiles of resources) {
                const cx = tiles.reduce((sum, t) => sum + t.x, 0) / tiles.length;
                const cy = tiles.reduce((sum, t) => sum + t.y, 0) / tiles.length;
                if (away(cx, cy) <= radius) crystal += tiles.reduce((sum, t) => sum + (t.value || 0), 0);
            }
            return { metal, crystal };
        };
        const near = within(40 * scale);
        const far = within(80 * scale);

        let ground = 0;
        let ring = 0;
        let ringOpen = 0;
        const reach = (RING_RADIUS + 1) * scale;
        for (let y = max(0, floor(start.y - reach)); y <= min(height - 1, start.y + reach); y++) {
            for (let x = max(0, floor(start.x - reach)); x <= min(width - 1, start.x + reach); x++) {
                const i = y * width + x;
                const d = away(x, y);
                if (d <= BUILD_RADIUS * scale && !shut[i] && !ramps[i] && (!heights || heights[i] === heights[start.y * width + start.x])) ground++;
                if (abs(d - RING_RADIUS * scale) <= 1) {
                    ring++;
                    if (way[i] < FAR) ringOpen++;
                }
            }
        }
        return {
            playerId: owner,
            firstSeams: drives.reduce((a, b) => a + b, 0) / max(1, drives.length),
            metal40: near.metal,
            metal80: far.metal,
            crystal40: near.crystal,
            crystal80: far.crystal,
            ground,
            waysIn: ringOpen / max(1, ring),
            reaches: startingPositions.every((other) => way[other.y * width + other.x] < FAR)
        };
    });

    const spreads = {};
    for (const key of ["firstSeams", "metal40", "metal80", "crystal40", "crystal80", "ground", "waysIn"]) {
        spreads[key] = spread(starts.map((s) => s[key]));
    }
    const worstPct = max(...Object.values(spreads).map((v) => (Number.isFinite(v) ? v : 1000)));
    const connected = starts.every((s) => s.reaches);
    return { starts, spreads, worstPct, connected, fair: connected && worstPct <= limitPct };
}
