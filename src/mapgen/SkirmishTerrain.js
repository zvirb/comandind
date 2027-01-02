/**
 * Terrain for very large skirmish maps (LM01).
 *
 * The map is one wedge, mirrored round the centre like a kaleidoscope, so every
 * player gets the same ground. Each tile is folded into that wedge and its
 * terrain is read from noise there: lakes with a shore, groves and patches of
 * earth. High ground is a stepped height field (`skirmishHeights`, M70), not
 * rock strips: every cliff is a step between a plateau and lower ground. Roads run from the centre through every start,
 * between the starts and to the corners, with a lane
 * kept clear that is wide enough for the largest vehicle, so everything on the map can be reached.
 *
 * Only plain arithmetic and square roots decide a tile, no sines or cosines:
 * those may differ in the last digit between browsers, and players in one match
 * must get the same map from the same seed.
 */

import { terrainHeightBoundsForMapSize } from "../map/terrainHeight.js";
import { chebyshevDistance, closeLowGaps, ensurePlateauAccess, keepWideGroundReachable, limitHeightSteps, openHeightLevels, quantizeHeight } from "../map/heightField.js";

const { sqrt, abs, max, min } = Math;

/** Mirror lines that fold the quarter x, y >= 0 into the wedge, and the wedge's far edge, by player count. */
const HALF = sqrt(0.5);
const COS_22 = sqrt(2 + sqrt(2)) / 2;
const SIN_22 = sqrt(2 - sqrt(2)) / 2;
const COS_30 = sqrt(3) / 2;
const WEDGES = {
    2: { mirrors: [], edge: [0, 1] },
    4: { mirrors: [[HALF, HALF]], edge: [HALF, HALF] },
    6: { mirrors: [[0.5, COS_30], [COS_30, 0.5]], edge: [COS_30, 0.5] },
    8: { mirrors: [[HALF, HALF], [COS_22, SIN_22]], edge: [COS_22, SIN_22] }
};

const START_CLEARING = 18;
const FIELD_CLEARING = 8;
const LANE = 3.5; // tiles kept clear on each side of a road's middle
const ROAD = 1.3;
/** How far beside the road a crystal field lies. */
const FIELD_OFFSET = 10;

/** Distance of the starts from the centre, as a share of the map's shorter side. */
export const START_DISTANCE = 0.35;

/** Fold a position relative to the centre into the wedge between the first start's axis and its far edge. */
function fold(x, y, mirrors) {
    let u = abs(x);
    let v = abs(y);
    for (const [c, s] of mirrors) {
        const beyond = c * v - s * u;
        if (beyond > 0) {
            u += 2 * s * beyond;
            v -= 2 * c * beyond;
        }
    }
    return [u, v];
}

/**
 * Where roads and crystal fields go. Fields are { r, along, type, radius }:
 * `r` tiles from the centre, beside the road in direction `along`.
 */
function layout(width, height, playerCount) {
    const size = min(width, height);
    const { mirrors, edge } = WEDGES[playerCount];
    const axis = [1, 0];
    const corner = fold(HALF, HALF, mirrors);
    const start = Math.floor(size * START_DISTANCE);
    const directions = [axis, edge];
    const fields = [
        { along: axis, r: start + 24, type: "green", radius: 3 }, // safe, behind the base
        { along: edge, r: size * 0.4, type: "green", radius: 3 }, // shared with the neighbour
        { along: axis, r: size * 0.12, type: "blue", radius: 2 } // rich, out in the middle
    ];
    const isNew = directions.every(([c, s]) => abs(c - corner[0]) + abs(s - corner[1]) > 0.01);
    if (isNew) {
        directions.push(corner);
        fields.push({ along: corner, r: size * 0.5, type: "green", radius: 3 });
    }
    return { size, mirrors, edge, start, directions, fields };
}

/** Which way, seen from a road's direction, the wedge lies: 1 left, -1 right. */
const inward = (along, edge) => (along === edge ? -1 : 1);

/** Middle of a field inside the wedge, relative to the centre. */
function fieldPosition({ along: [c, s], r }, side) {
    return [c * r - s * FIELD_OFFSET * side, s * r + c * FIELD_OFFSET * side];
}

/** Every crystal field away from the starts, for all players: [{ x, y, type, radius }] in tiles. */
export function expansionFields(width, height, playerCount) {
    const { fields, edge, size, start } = layout(width, height, playerCount);
    const cx = Math.floor(width / 2);
    const cy = Math.floor(height / 2);
    const starts = [];
    for (let j = 0; j < playerCount; j++) {
        const angle = (2 * Math.PI * j) / playerCount;
        const dx = Math.cos(angle) * start;
        const dy = Math.sin(angle) * start;
        starts.push([cx + Math.sign(dx) * Math.round(abs(dx)), cy + Math.sign(dy) * Math.round(abs(dy))]);
    }
    const out = [];
    for (const field of fields) {
        const [u, v] = fieldPosition(field, inward(field.along, edge));
        const ws = v === 0 ? [0] : [v, -v];
        const margin = field.radius + 1;
        const minStartClear = size >= 128
            ? START_CLEARING + field.radius + 3
            : max(12, Math.floor(size * 0.18));
        for (const w of ws) {
            const orbit = [];
            let valid = true;
            for (let k = 0; k < playerCount; k++) {
                const angle = (2 * Math.PI * k) / playerCount;
                const c = Math.cos(angle);
                const s = Math.sin(angle);
                // Half tiles round away from the centre, the same on both sides
                const dx = c * u - s * w;
                const dy = s * u + c * w;
                const x = cx + Math.sign(dx) * Math.round(abs(dx));
                const y = cy + Math.sign(dy) * Math.round(abs(dy));
                if (x < margin || y < margin || x >= width - margin || y >= height - margin) {
                    valid = false;
                    break;
                }
                if (starts.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < minStartClear)) {
                    valid = false;
                    break;
                }
                orbit.push({ x, y, type: field.type, radius: field.radius });
            }
            if (valid) out.push(...orbit);
        }
    }
    return out;
}

const CLIMATES = {
    temperate: { ground: "sand-2", earth: "dirt-1", water: 0.42, trees: 0.4 },
    desert: { ground: "sand-5", earth: "dirt-5", water: 0.62, trees: 0.65 },
    arctic: { ground: "sand-7", earth: "sand-8", water: 0.42, trees: 0.45 },
    wetland: { ground: "sand-2", earth: "dirt-1", water: 0.42, trees: 0.36 }
};

/**
 * Build the terrain as rows of tile ids. `noise` holds four seeded 2D noise
 * functions, and `onRow` hears how far along it is, from 0 to 1.
 */
export function skirmishTerrain({ width, height, playerCount, climate, noise, onRow = () => {} }) {
    const plan = layout(width, height, playerCount);
    const { mirrors, edge, start, size } = plan;
    const look = CLIMATES[climate] || CLIMATES.temperate;
    const cx = Math.floor(width / 2);
    const cy = Math.floor(height / 2);
    const ringRadius = size * 0.22;
    const cornerDistance = sqrt(cx * cx + cy * cy);

    // Roads wander, but run straight past everything that lies beside them
    const roads = plan.directions.map((along, i) => ({
        along,
        side: inward(along, edge),
        lane: 1000 * (i + 1),
        // Only the way from the centre through a start is paved; the others are open lanes that begin at the ring
        paved: i === 0,
        from: i === 0 ? 0 : ringRadius,
        to: i === 0 ? min(cornerDistance - 10, start + 22) : Infinity,
        stops: [0, ringRadius, start, size * 0.28, cornerDistance,
            ...plan.fields.filter((field) => field.along === along).map(({ r }) => r)]
    }));
    const wander = ({ lane, stops }, r) => {
        let calm = 1;
        for (const stop of stops) calm = min(calm, (abs(r - stop) - 12) / 16);
        if (calm <= 0) return 0;
        return max(0, noise.detail(r / 45, lane)) * calm * 16;
    };
    const clearings = [
        [start, 0, START_CLEARING],
        [edge[0] * size * 0.28, edge[1] * size * 0.28, 12], // the copper mines
        ...plan.fields.map((field) => [...fieldPosition(field, inward(field.along, edge)), FIELD_CLEARING])
    ];
    const layered = (f, u, v, scale) => (f(u / scale, v / scale) + 0.5 * f(2 * u / scale, 2 * v / scale + 50)) / 1.5;

    const terrain = [];
    const roadDist = new Float32Array(width * height);
    const clearingMask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        const row = new Array(width);
        for (let x = 0; x < width; x++) {
            const [u, v] = fold(x - cx, y - cy, mirrors);
            const r = sqrt(u * u + v * v);

            let road = abs(r - ringRadius - noise.detail(u / 40, v / 40 + 300) * 5);
            let unpavedLane = Infinity;
            for (const way of roads) {
                const [c, s] = way.along;
                if (r < way.from || c * u + s * v < 0) continue;
                const distance = abs((c * v - s * u) * way.side - wander(way, r));
                if (way.paved && r <= way.to) road = min(road, distance);
                else unpavedLane = min(unpavedLane, distance);
            }
            const lane = min(road, unpavedLane);
            const lakes = layered(noise.elevation, u, v, 70);
            const inClearing = clearings.some(([a, b, radius]) => (u - a) ** 2 + (v - b) ** 2 < radius * radius);
            const unpavedOpen = unpavedLane < LANE;
            const waterHere = !inClearing && !unpavedOpen && lakes > look.water;
            const shoreHere = !inClearing && !unpavedOpen && lakes > look.water - 0.07;
            const open = lane < LANE || inClearing;
            roadDist[y * width + x] = road;
            if (inClearing) clearingMask[y * width + x] = 1;
            if (road < ROAD) row[x] = waterHere ? "bridge-1" : "road-1";
            else if (waterHere) row[x] = "water-1";
            else if (shoreHere) row[x] = "shore-1";
            else if (!open && layered(noise.temperature, u, v, 34) > look.trees) row[x] = "tree-1";
            else row[x] = layered(noise.temperature, u + 900, v, 40) > 0.15 ? look.earth : look.ground;
        }
        terrain.push(row);
        onRow((y + 1) / height);
    }
    const origBridge = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (terrain[y][x] === "bridge-1") origBridge[y * width + x] = 1;
        }
    }
    const isCenter = new Uint8Array(width * height);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            let ok = 1;
            for (let dy = -1; dy <= 1 && ok; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (terrain[y + dy][x + dx] === "water-1") {
                        ok = 0;
                        break;
                    }
                }
            }
            isCenter[y * width + x] = ok;
        }
    }
    const throughCovered = new Uint8Array(width * height);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            if (!isCenter[y * width + x]) continue;
            const horiz = x > 1 && x < width - 2 && isCenter[y * width + (x - 1)] && isCenter[y * width + (x + 1)];
            const vert = y > 1 && y < height - 2 && isCenter[(y - 1) * width + x] && isCenter[(y + 1) * width + x];
            if (horiz) {
                throughCovered[(y - 1) * width + x] = 1;
                throughCovered[y * width + x] = 1;
                throughCovered[(y + 1) * width + x] = 1;
            }
            if (vert) {
                throughCovered[y * width + (x - 1)] = 1;
                throughCovered[y * width + x] = 1;
                throughCovered[y * width + (x + 1)] = 1;
            }
        }
    }
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const idx = y * width + x;
            if (!origBridge[idx] || throughCovered[idx] || clearingMask[idx] || roadDist[idx] >= 0.95) continue;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (terrain[y + dy][x + dx] === "water-1") {
                        terrain[y + dy][x + dx] = "bridge-1";
                    }
                }
            }
        }
    }
    // Convert any isolated single water tile left by a diagonal bridge shoulder into shore
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            if (terrain[y][x] !== "water-1") continue;
            if (terrain[y - 1][x] !== "water-1" && terrain[y + 1][x] !== "water-1"
                && terrain[y][x - 1] !== "water-1" && terrain[y][x + 1] !== "water-1") {
                terrain[y][x] = "shore-1";
            }
        }
    }
    return terrain;
}

/** Tiles high ground may rise on: plain ground and earth, 3 tiles clear of woods so corridors stay wide. */
const RAISABLE = /^(sand|dirt)-/;
const BLOCKING = /^(water|rock|cliff|tree)-/;
/** Flat margin kept round roads, water, fields and other placed things. */
const FLAT_MARGIN = 3;
/** Flat ground kept round each start, beyond its clearing. */
const START_FLAT = START_CLEARING + 4;
/** Flat band round the map's edge, the same on both sides of the centre. */
const EDGE_FLAT = 6;
/** Footprint of the widest ground vehicle, in tiles. */
const LARGEST_VEHICLE = 3;

// A short, tapered spur alongside a landing, never a freestanding wall.
// Require a continuous low bank, a dry back and open water in front.
// The usual plateau pass below then adds a ramp or removes the spur.
function raiseHeadlands(terrain, heights, flat, beaches) {
    const width = terrain[0].length;
    const heads = [];
    const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (const b of beaches) {
        const [dx, dy] = directions[b.facing];
        const tx = abs(dy), ty = abs(dx);
        const length = b.kind === "wide" ? 10 : 7;
        for (const sign of [1, -1]) {
            const offset = sign === 1 ? b.width + 9 : -length - 9;
            const x = b.tx + tx * offset, y = b.ty + ty * offset;
            const tiles = [];
            let clear = true;
            for (let t = -2; t < length + 2 && clear; t++) {
                const u = x + tx * t, v = y + ty * t;
                if (terrain[v + dy]?.[u + dx] !== "water-1") {
                    clear = false;
                    break;
                }
                for (let d = 0; d <= 7; d++) {
                    const i = (v - dy * d) * width + u - dx * d;
                    if (!RAISABLE.test(terrain[v - dy * d]?.[u - dx * d]) || flat[i] || heights[i] > (d < 4 ? 0 : 1)) {
                        clear = false;
                        break;
                    }
                    if (t >= 0 && t < length && d < 4 + min(2, t, length - 1 - t)) tiles.push(i);
                }
            }
            if (!clear) continue;
            heads.push(tiles);
            for (const i of tiles) heights[i] = 1;
            break;
        }
    }
    return heads;
}

/**
 * Stepped, wedge-symmetric height field for a finished skirmish map (M70, Q89, Q90).
 *
 * Each tile is folded into the wedge like the terrain, so every player gets the
 * same high ground. Plateaus (`+1`, and stepped terraces up to the map size's
 * cap) rise from noise only on open ground, away from starts, woods, roads,
 * water, crystal and placed features. Slivers thinner than 3 tiles are removed,
 * then every plateau gets a 4-tile ramp (or is flattened) so trucks and
 * builders can reach it. Strip-mine pits are stamped below `0` later, by
 * `stampStripMineOnTileMap`.
 *
 * `terrain` is the rows of tile ids; `keepFlat` is `[{ x, y, radius }]`.
 * Returns `{ terrainHeight: Int8Array, rampAxes: Uint8Array, ramps, flattened }`.
 */
export function skirmishHeights({ width, height, playerCount, terrain, noise, startingPositions = [], keepFlat = [], beaches = [] }) {
    const n = width * height;
    const { mirrors } = WEDGES[playerCount] || WEDGES[2];
    const bounds = terrainHeightBoundsForMapSize(width, height);
    const cx = Math.floor(width / 2);
    const cy = Math.floor(height / 2);
    const size = min(width, height);
    const heights = new Int8Array(n);
    const rampAxes = new Uint8Array(n);
    const fixed = new Uint8Array(n);
    const blocked = new Uint8Array(n);
    const bridge = new Uint8Array(n);
    for (let y = 0; y < height; y++) {
        const row = terrain[y] || [];
        for (let x = 0; x < width; x++) {
            const t = String(row[x] ?? "");
            const i = y * width + x;
            if (!RAISABLE.test(t)) fixed[i] = 1;
            if (BLOCKING.test(t)) blocked[i] = 1;
            if (t.startsWith("bridge-")) bridge[i] = 1;
        }
    }
    // Fold the masks over both mirror axes, so small clean-ups in the terrain
    // (bridge shoulders, lone water tiles) cannot make the heights lopsided
    // The two banks can differ by a tile, so mirroring the sea mask
    // can falsely block an entire strip of land on the opposite bank.
    for (const mask of beaches.length ? [] : [fixed, blocked]) {
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * width + x;
                if (mask[i]) continue;
                const mx = 2 * cx - x;
                const my = 2 * cy - y;
                const inX = mx >= 0 && mx < width;
                const inY = my >= 0 && my < height;
                if ((inX && mask[y * width + mx]) || (inY && mask[my * width + x])
                    || (inX && inY && mask[my * width + mx])) mask[i] = 2;
            }
        }
        for (let i = 0; i < n; i++) if (mask[i]) mask[i] = 1;
    }
    const nearFixed = chebyshevDistance(fixed, width, height, FLAT_MARGIN + 1);
    // Starts and features round to whole tiles a little differently on each
    // side; their mirror images keep the flat ground and the ramps symmetric
    const mirrored = (p) => beaches.length ? [p] : [p, { ...p, x: 2 * cx - p.x }, { ...p, y: 2 * cy - p.y }, { ...p, x: 2 * cx - p.x, y: 2 * cy - p.y }];
    const flatSpots = [
        ...startingPositions.map((p) => ({ x: p.x, y: p.y, radius: min(START_FLAT, max(10, Math.floor(size * 0.18))) })),
        ...keepFlat
    ].flatMap(mirrored);
    const flat = new Uint8Array(n);
    for (const s of flatSpots) {
        const r = Math.ceil(s.radius);
        for (let y = max(0, Math.floor(s.y) - r); y <= min(height - 1, Math.floor(s.y) + r); y++) {
            for (let x = max(0, Math.floor(s.x) - r); x <= min(width - 1, Math.floor(s.x) + r); x++) {
                if ((x - s.x) ** 2 + (y - s.y) ** 2 < s.radius * s.radius) flat[y * width + x] = 1;
            }
        }
    }
    const scale = max(24, min(90, size / 6));
    const layered = (u, v) => (noise.elevation(u / scale, v / scale)
        + 0.5 * noise.elevation(2 * u / scale + 37, 2 * v / scale - 11)) / 1.5;
    const canRaise = new Uint8Array(n);
    const classOf = new Int32Array(n);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const [u, v] = fold(x - cx, y - cy, mirrors);
            // Changes are copied to the tile's exact mirror images across both axes
            const mx = 2 * cx - x;
            const my = 2 * cy - y;
            let c = i;
            if (mx >= 0 && mx < width) c = min(c, y * width + mx);
            if (my >= 0 && my < height) c = min(c, my * width + x);
            if (mx >= 0 && mx < width && my >= 0 && my < height) c = min(c, my * width + mx);
            classOf[i] = c;
            if (fixed[i] || nearFixed[i] <= FLAT_MARGIN) continue;
            // The map's edge stays flat, so the height field mirrors exactly
            if (x < EDGE_FLAT || y < EDGE_FLAT || x > width - EDGE_FLAT || y > height - EDGE_FLAT) continue;
            if (flat[i]) continue;
            canRaise[i] = 1;
            heights[i] = quantizeHeight(layered(u + 2000, v - 1300), { maxHeight: bounds.maxHeight });
        }
    }
    limitHeightSteps(heights, width, height);
    openHeightLevels(heights, width, height);
    closeLowGaps(heights, width, height, canRaise);
    limitHeightSteps(heights, width, height);
    const heads = raiseHeadlands(terrain, heights, flat, beaches);
    const access = {
        width,
        height,
        heights,
        ramp: rampAxes,
        passable: (i) => !blocked[i],
        isBridge: (i) => bridge[i] === 1,
        anchors: startingPositions.flatMap(mirrored)
            .filter((p) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height),
        // Across-water banks and their ramps need not mirror the land wedge.
        classOf: beaches.length ? null : classOf
    };
    let ramps = 0;
    let flattened = 0;
    for (let round = 0; round < 12; round++) {
        const done = ensurePlateauAccess(access);
        ramps += done.ramps;
        flattened += done.flattened;
        // The largest vehicle must still reach all the low ground it reached on flat ground
        let changed = keepWideGroundReachable({ ...access, vehicleWidth: LARGEST_VEHICLE }) > 0;
        // A detour for a wide vehicle may cut away the back of a spur.
        // Lower the whole piece together and recalculate its access.
        for (const tiles of heads) {
            if (tiles.some(i => heights[i]) && tiles.some(i => !heights[i])) {
                for (const i of tiles) heights[i] = 0;
                changed = true;
            }
        }
        if (!changed) break;
        if (heads.length) rampAxes.fill(0);
        limitHeightSteps(heights, width, height);
        if (round === 11) {
            // Out of rounds: drop every plateau rather than leave one unreachable
            heights.fill(0);
            rampAxes.fill(0);
        }
    }
    return { terrainHeight: heights, rampAxes, ramps, flattened };
}
