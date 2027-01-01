/**
 * Terrain for very large skirmish maps (LM01).
 *
 * The map is one wedge, mirrored round the centre like a kaleidoscope, so every
 * player gets the same ground. Each tile is folded into that wedge and its
 * terrain is read from noise there: lakes with a shore, cliff ridges with gaps,
 * groves and patches of earth. Roads run from the centre through every start,
 * between the starts and to the corners, with a lane
 * kept clear that is wide enough for the largest vehicle, so everything on the map can be reached.
 *
 * Only plain arithmetic and square roots decide a tile, no sines or cosines:
 * those may differ in the last digit between browsers, and players in one match
 * must get the same map from the same seed.
 */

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
    // Rings round each start (M56): second fields about 31 tiles out, third ones about 52,
    // shared ones between neighbours; the further out, the bigger (25, 37 and 49 tiles). Rich crystal only from the third ring on.
    const fields = [
        { along: axis, r: start + 5, offset: 30, type: "green", radius: 3, ring: "second" },
        { along: axis, r: start - 14, offset: 50, type: "green", radius: 4, disc: 10, ring: "third" },
        { along: edge, r: size * 0.4, type: "green", radius: 4, disc: 16, ring: "shared" },
    ];
    // Rich, out in the middle, but never nearer a start than the third ring
    const richR = min(size * 0.12, start - 48);
    if (richR >= 6) fields.push({ along: axis, r: richR, type: "blue", radius: 2, ring: "third" });
    if (size >= 384) {
        // Large maps: one more third-ring field, on the side towards the middle
        fields.push({ along: axis, r: start - 40, offset: 33, type: "green", radius: 4, disc: 10, ring: "third" });
    }
    const isNew = directions.every(([c, s]) => abs(c - corner[0]) + abs(s - corner[1]) > 0.01);
    if (isNew) {
        directions.push(corner);
        fields.push({ along: corner, r: size * 0.5, type: "green", radius: 4, disc: 10, ring: "outer" });
    }
    return { size, mirrors, edge, start, directions, fields };
}

/** Which way, seen from a road's direction, the wedge lies: 1 left, -1 right. */
const inward = (along, edge) => (along === edge ? -1 : 1);

/** Middle of a field inside the wedge, relative to the centre. */
function fieldPosition({ along: [c, s], r, offset = FIELD_OFFSET }, side) {
    return [c * r - s * offset * side, s * r + c * offset * side];
}

/** Open ground kept round a field: room for a refinery, its dock and a few guards (M56). */
const fieldClearing = (field) => max(FIELD_CLEARING, field.radius + 8);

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
        // Keep each field inside its own wedge, so neighbours' copies never meet
        if (edge[1] * u - edge[0] * v < field.radius + 2) continue;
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
                if (out.some((f) => Math.abs(f.x - x) + Math.abs(f.y - y) <= f.radius + field.radius + 2)) {
                    valid = false;
                    break;
                }
                orbit.push({ x, y, type: field.type, radius: field.radius, ...(field.disc ? { disc: field.disc } : {}), ring: field.ring });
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
        ...plan.fields.map((field) => [...fieldPosition(field, inward(field.along, edge)), fieldClearing(field)])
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
            else if (!open && abs(noise.moisture(u / 60, v / 60)) < 0.05
                && noise.moisture(u / 35 + 700, v / 35) > 0) row[x] = "rock-1";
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
