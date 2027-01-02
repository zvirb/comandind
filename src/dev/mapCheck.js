/**
 * Finds the faults of docs/gameplay/map-quality.md on a finished map by itself (M73).
 *
 * Reads a generated map or the `TileMap` of a running match and returns a list
 * of faults `{ kind, x, y, size, note }`, each at the tile where it shows. It
 * changes nothing. `npm run maps:check` runs it over many seeds, and
 * `?debug=mapcheck` paints the faults on the map in a match.
 *
 * Pure: no DOM, PIXI, timers or Math.random.
 */

import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";
import { mapTileStringToTerrain, normalizeBiome } from "../rendering/terrainChunkMath.js";
import { detailsOn, treesOn } from "../rendering/terrainVariety.js";
import { validateAutotileGridSockets } from "../mapgen/tileSockets.js";

const { WATER, SHORE, GROUND, EARTH, ROAD, CLIFF, TREES, CRYSTAL, BRIDGE } = TERRAIN;

/** What each fault means, and the queue row that mends it. */
export const MAP_FAULTS = Object.freeze({
    "crystal-in-water": { row: "M74", text: "Crystals or a spore tree stand in the water, or on an islet with no other land" },
    "crystal-blocked": { row: "M76", text: "Crystals or a spore tree stand on a road, in a wood, on rock, in a pit or at the edge of the map" },
    "copied-field": { row: "M93", text: "A crystal field has the same shape as another one, also turned or mirrored" },
    "even-field": { row: "M93", text: "Every crystal of a field has the same size at the start" },
    "pit-in-water": { row: "M75", text: "A pit, its ramp or the 4 tiles round it lie in water" },
    "pit-on-something": { row: "M75", text: "A pit lies on a road or in a wood" },
    "no-shore": { row: "M78", text: "Water touches land with neither a bank nor a cliff between them" },
    "straight-shore": { row: "M78", text: "The edge of the water runs straight for more than 4 tiles" },
    "stepped-shore": { row: "M78", text: "The edge of the water goes down in equal steps" },
    "copied-water": { row: "M78", text: "A pond or lake has the same shape as another one, also turned or mirrored" },
    "river-stops": { row: "M79", text: "A river ends in the land" },
    "road-scrap": { row: "M80", text: "A piece of road shorter than 30 tiles, joined to nothing" },
    "road-end": { row: "M80", text: "A road ends at nothing" },
    "bridge-on-land": { row: "M81", text: "A bridge with no water beside it" },
    "step-without-face": { row: "M83", text: "A step in height that vehicles can't pass, with no rock drawn on it" },
    "straight-step": { row: "M83", text: "A step in height runs straight for more than 5 tiles" },
    "cliff-socket": { row: "M52", text: "Two cliff tiles side by side whose edges don't fit" },
    "cliff-end": { row: "M83", text: "A cliff stops in flat ground" },
    "confetti": { row: "M84", text: "A patch of 1 or 2 tiles of one kind of ground" },
    "same-plant": { row: "M85", text: "The same picture of a plant or stone twice within 4 tiles" },
    "plants-in-rows": { row: "M85", text: "Plants and stones stand in the middle of their tiles, in rows" },
    "wallpaper": { row: "M85", text: "The same pictures of plain ground come back at a fixed distance" },
    "herd-blocked": { row: "M88", text: "A herd starts in the water, in a wood, on a road or across a step" },
    "seep-blocked": { row: "M74", text: "An oil seep lies under something else" },
    "town-blocked": { row: "TW50", text: "The middle of a town lies in water, in a wood, in a pit or in a crater" },
    "colour-jump": { row: "M85", text: "Two ground tiles side by side differ too much in colour along their edge" }
});

/** Farthest two equal plant pictures have to be apart, in tiles. */
const SAME_PICTURE_TILES = 4;
/** A road shorter than this is a scrap. */
const SHORT_ROAD = 30;
/** Land with less room than this beside its crystals is an islet, where nobody could harvest. */
const ISLET_TILES = 200;
const CONFETTI_KINDS = new Set([WATER, SHORE, EARTH, ROAD, CLIFF]);
const CARDINALS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** A generated map or a running match's map, in one form. */
export function readMap(source, extras = {}) {
    const isGrid = source.terrain instanceof Uint8Array;
    const width = isGrid ? source.width : (source.metadata?.width ?? source.terrain[0].length);
    const height = isGrid ? source.height : (source.metadata?.height ?? source.terrain.length);
    const size = width * height;
    const terrain = new Uint8Array(size);
    const crystal = new Uint8Array(size);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const t = isGrid ? source.terrain[i] : mapTileStringToTerrain(source.terrain[y][x]);
            if (t === CRYSTAL) crystal[i] = 1;
            terrain[i] = t === CRYSTAL ? GROUND : t;
        }
    }
    const from = { ...source, ...extras };
    const fields = (from.resources || [])
        .map((field) => (Array.isArray(field) ? field.filter(Boolean).map((n) => ({ ...n, x: Math.trunc(n.x), y: Math.trunc(n.y) })) : []))
        .filter((field) => field.length > 0);
    for (const field of fields) for (const { x, y } of field) if (x >= 0 && y >= 0 && x < width && y < height) crystal[y * width + x] = 1;
    const pit = new Uint8Array(size);
    const pitRamp = new Uint8Array(size);
    const stamp = (tiles, mask) => {
        for (const { x, y } of tiles || []) if (x >= 0 && y >= 0 && x < width && y < height) mask[y * width + x] = 1;
    };
    for (const site of from.stripMines || []) {
        stamp(site.pitTiles, pit);
        stamp(site.rampTiles, pitRamp);
    }
    const ramp = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
        if (source.rampAxes?.[i] || ((source.flags?.[i] ?? 0) & TILE_FLAGS.RAMP)) ramp[i] = 1;
    }
    return {
        width,
        height,
        terrain,
        crystal,
        pit,
        pitRamp,
        ramp,
        heights: source.terrainHeight?.length === size ? source.terrainHeight : new Int8Array(size),
        biome: normalizeBiome(from.metadata?.climate ?? from.biome),
        seed: from.metadata?.seed ?? from.seed ?? 1,
        fields,
        starts: from.startingPositions || [],
        mines: from.stripMines || [],
        seeps: from.dieselSeeps || [],
        herds: [...(from.wildHerds || []), ...(from.roamingHerds || [])],
        sporeTrees: from.blossomTrees || [],
        craters: from.bolideCraters || [],
        beaches: from.beaches || [],
        towns: from.towns || []
    };
}

/** Connected pieces of the tiles where `is(i)` holds: `[{ tiles: [i], x0, y0, x1, y1 }]`. */
export function pieces(width, height, is, { diagonal = true } = {}) {
    const seen = new Uint8Array(width * height);
    const found = [];
    for (let start = 0; start < seen.length; start++) {
        if (seen[start] || !is(start)) continue;
        seen[start] = 1;
        const tiles = [start];
        let [x0, y0, x1, y1] = [width, height, 0, 0];
        for (let k = 0; k < tiles.length; k++) {
            const x = tiles[k] % width;
            const y = (tiles[k] - x) / width;
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if ((dx === 0 && dy === 0) || (!diagonal && dx !== 0 && dy !== 0)) continue;
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    const n = ny * width + nx;
                    if (!seen[n] && is(n)) {
                        seen[n] = 1;
                        tiles.push(n);
                    }
                }
            }
        }
        found.push({ tiles, x0, y0, x1, y1 });
    }
    return found;
}

/** One text for a shape, the same when it is moved, turned or mirrored. */
export function shapeKey(tiles) {
    let best = null;
    for (let turn = 0; turn < 8; turn++) {
        const turned = tiles.map(({ x, y }) => {
            let [u, v] = turn & 1 ? [-x, y] : [x, y];
            if (turn & 2) v = -v;
            return turn & 4 ? [v, u] : [u, v];
        });
        const minU = Math.min(...turned.map(([u]) => u));
        const minV = Math.min(...turned.map(([, v]) => v));
        const key = turned.map(([u, v]) => (v - minV) * 4096 + (u - minU)).sort((a, b) => a - b).join();
        if (best === null || key < best) best = key;
    }
    return best;
}


const isWet = (t) => t === WATER;

function checkCrystals(map, add) {
    const { width, height, terrain, pit, pitRamp, fields, sporeTrees } = map;
    const keys = new Map();
    const landSize = new Int32Array(terrain.length);
    for (const { tiles } of pieces(width, height, (i) => !isWet(terrain[i]))) for (const i of tiles) landSize[i] = tiles.length;
    for (const field of fields) {
        const middle = field[Math.floor(field.length / 2)];
        let wet = 0;
        let blocked = 0;
        for (const { x, y } of field) {
            if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) {
                blocked++;
                continue;
            }
            const i = y * width + x;
            if (isWet(terrain[i])) wet++;
            else if (terrain[i] !== GROUND && terrain[i] !== EARTH) blocked++;
            else if (pit[i] || pitRamp[i]) blocked++;
        }
        const land = landSize[middle.y * width + middle.x] ?? 0;
        if (wet > 0 || (land > 0 && land < field.length + ISLET_TILES)) add("crystal-in-water", middle, field.length, `${wet} crystals in the water, ${land} tiles of land`);
        if (blocked > 0) add("crystal-blocked", middle, blocked);
        if (field.length > 3) {
            const key = shapeKey(field);
            if (keys.has(key)) add("copied-field", middle, field.length, `same shape as the field at ${keys.get(key)}`);
            else keys.set(key, `${middle.x},${middle.y}`);
            const amounts = new Set(field.map(({ density, amount }) => `${density},${amount}`));
            if (amounts.size === 1) add("even-field", middle, field.length);
        }
    }
    for (const { x, y } of sporeTrees) {
        const t = terrain[Math.trunc(y) * width + Math.trunc(x)];
        if (isWet(t)) add("crystal-in-water", { x, y }, 1, "spore tree");
        else if (t !== GROUND && t !== EARTH) add("crystal-blocked", { x, y }, 1, "spore tree");
    }
}

function checkPits(map, add) {
    const { width, height, terrain, mines } = map;
    for (const site of mines) {
        const own = [...(site.pitTiles || []), ...(site.rampTiles || [])];
        const round = new Set();
        let on = 0;
        for (const { x, y } of own) {
            for (let ny = Math.max(0, y - 4); ny <= Math.min(height - 1, y + 4); ny++) {
                for (let nx = Math.max(0, x - 4); nx <= Math.min(width - 1, x + 4); nx++) round.add(ny * width + nx);
            }
            const t = terrain[y * width + x];
            if (t === TREES || t === ROAD || t === BRIDGE) on++;
        }
        const wet = [...round].filter((i) => isWet(terrain[i])).length;
        const at = { x: site.centerX, y: site.centerY };
        if (wet > 0) add("pit-in-water", at, wet, `${site.id}: ${wet} tiles of water`);
        if (on > 0) add("pit-on-something", at, on, site.id);
    }
}

/** Runs of `is` along one line: `cb(start, length)`. */
function runs(length, is, cb) {
    let from = -1;
    for (let k = 0; k <= length; k++) {
        const on = k < length && is(k);
        if (on && from < 0) from = k;
        if (!on && from >= 0) {
            cb(from, k - from);
            from = -1;
        }
    }
}

/** Straight borders longer than `longest`: `differ(a, b, way)` says whether one lies between tiles a and b, for each of its two sides. Calls `cb(x, y, length)`. */
function straightBorders(map, differ, longest, cb) {
    const { width, height } = map;
    for (let y = 0; y + 1 < height; y++) {
        for (const way of [0, 1]) runs(width, (x) => differ(y * width + x, (y + 1) * width + x, way), (x, length) => {
            if (length > longest) cb(x + (length >> 1), y, length);
        });
    }
    for (let x = 0; x + 1 < width; x++) {
        for (const way of [0, 1]) runs(height, (y) => differ(y * width + x, y * width + x + 1, way), (y, length) => {
            if (length > longest) cb(x, y + (length >> 1), length);
        });
    }
}

function checkWater(map, add) {
    const { width, height, terrain } = map;
    const size = width * height;
    for (let i = 0; i < size; i++) {
        if (!isWet(terrain[i])) continue;
        const x = i % width;
        const y = (i - x) / width;
        for (const [dx, dy] of CARDINALS) {
            const [nx, ny] = [x + dx, y + dy];
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const t = terrain[ny * width + nx];
            if (t !== WATER && t !== SHORE && t !== BRIDGE && t !== CLIFF) add("no-shore", { x: nx, y: ny }, 1);
        }
    }
    // The drawn edge: water against anything but a bridge, whose sides are straight
    const water = (i) => isWet(terrain[i]) || terrain[i] === BRIDGE;
    straightBorders(map, (a, b, way) => (way ? water(a) && !water(b) : !water(a) && water(b)) && terrain[a] !== BRIDGE && terrain[b] !== BRIDGE, 4,
        (x, y, length) => add("straight-shore", { x, y }, length));
    checkEqualSteps(map, water, add);

    const keys = new Map();
    for (const piece of pieces(width, height, water, { diagonal: false })) {
        const count = piece.tiles.length;
        const at = { x: piece.tiles[count >> 1] % width, y: Math.floor(piece.tiles[count >> 1] / width) };
        const spanX = piece.x1 - piece.x0 + 1;
        const spanY = piece.y1 - piece.y0 + 1;
        const atEdge = piece.x0 === 0 || piece.y0 === 0 || piece.x1 === width - 1 || piece.y1 === height - 1;
        if (count >= 12 && count <= 1500) {
            const key = shapeKey(piece.tiles.map((i) => ({ x: i % width, y: Math.floor(i / width) })));
            if (keys.has(key)) add("copied-water", at, count, `same shape as the water at ${keys.get(key)}`);
            else keys.set(key, `${at.x},${at.y}`);
        }
        const long = Math.max(spanX, spanY);
        if (!atEdge && long >= 16 && count / long < long / 6) add("river-stops", at, count);
    }
}

/** A diagonal edge of `is` made of the same step again and again: more than 5 steps of one size. */
function checkEqualSteps(map, is, add) {
    const { width, height } = map;
    for (const turned of [false, true]) {
        const [lines, cells] = turned ? [width, height] : [height, width];
        const at = (line, k) => (turned ? k * width + line : line * width + k);
        // For each line, where does the edge lie; follow it from line to line
        let open = new Map(); // edge position -> { step, count }
        for (let line = 0; line < lines; line++) {
            const next = new Map();
            for (let k = 0; k + 1 < cells; k++) {
                const a = is(at(line, k));
                if (a === is(at(line, k + 1))) continue;
                let chain = { step: 0, count: 0 };
                for (const [before, old] of open) {
                    const step = k - before;
                    if (old.side !== a || step === 0 || Math.abs(step) > 3) continue;
                    const same = old.step === step ? old.count + 1 : 1;
                    if (same > chain.count) chain = { step, count: same };
                }
                chain.side = a;
                next.set(k, chain);
                if (chain.count === 6) add("stepped-shore", turned ? { x: line, y: k } : { x: k, y: line }, 6);
            }
            open = next;
        }
    }
}

/** Places a road may lead to, as circles in tiles. */
function roadGoals(map) {
    const box = (item, pad) => ({
        x: item.centerX ?? item.x + (item.width || 0) / 2,
        y: item.centerY ?? item.y + (item.height || 0) / 2,
        r: Math.hypot(item.width || 0, item.height || 0) / 2 + pad
    });
    return [
        ...map.starts.map(({ x, y }) => ({ x, y, r: 24 })),
        ...map.mines.map((site) => box(site, 6)),
        ...map.seeps.map(({ x, y }) => ({ x, y, r: 8 })),
        ...map.beaches.map((b) => ({ x: b.x, y: b.y, r: 12 })),
        ...map.towns.map((town) => ({ x: town.x, y: town.y, r: (town.radius || 8) + 8 }))
    ];
}

function checkRoads(map, add) {
    const { width, height, terrain } = map;
    const isRoad = (i) => terrain[i] === ROAD || terrain[i] === BRIDGE;
    const goals = roadGoals(map);
    for (const piece of pieces(width, height, isRoad)) {
        const count = piece.tiles.length;
        const place = (i) => ({ x: i % width, y: Math.floor(i / width) });
        if (count < SHORT_ROAD) {
            add("road-scrap", place(piece.tiles[0]), count);
            continue;
        }
        // An end: everything of the road within 6 tiles leaves that square in one place only
        const ends = [];
        for (const i of piece.tiles) {
            const { x, y } = place(i);
            if (x < 6 || y < 6 || x > width - 7 || y > height - 7) continue;
            if (!isEnd(map, isRoad, x, y, 6)) continue;
            if (goals.some((g) => Math.hypot(g.x - x, g.y - y) <= g.r)) continue;
            ends.push(i);
        }
        const endSet = new Set(ends);
        for (const end of pieces(width, height, (i) => endSet.has(i))) add("road-end", place(end.tiles[0]), count);
    }
    for (const piece of pieces(width, height, (i) => terrain[i] === BRIDGE)) {
        const beside = piece.tiles.some((i) => CARDINALS.some(([dx, dy]) => isWet(terrain[i + dy * width + dx])));
        if (!beside) add("bridge-on-land", { x: piece.x0, y: piece.y0 }, piece.tiles.length);
    }
}

/** Whether the road at (x, y) ends here: within `reach` tiles it goes on in one narrow direction only. */
function isEnd(map, is, x, y, reach) {
    const { width } = map;
    const side = reach * 2 + 1;
    const seen = new Uint8Array(side * side);
    const queue = [[0, 0]];
    seen[reach * side + reach] = 1;
    const exits = [];
    while (queue.length > 0) {
        const [dx, dy] = queue.pop();
        if (Math.max(Math.abs(dx), Math.abs(dy)) === reach) {
            exits.push([dx, dy]);
            continue;
        }
        for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
                const k = (dy + oy + reach) * side + dx + ox + reach;
                if (seen[k] || !is((y + dy + oy) * width + x + dx + ox)) continue;
                seen[k] = 1;
                queue.push([dx + ox, dy + oy]);
            }
        }
    }
    if (exits.length === 0) return true;
    // All ways on lie within a third of a turn
    const sumX = exits.reduce((s, [a]) => s + a, 0);
    const sumY = exits.reduce((s, [, b]) => s + b, 0);
    const length = Math.hypot(sumX, sumY);
    return length > 0 && exits.every(([a, b]) => (a * sumX + b * sumY) / (length * Math.hypot(a, b)) > 0.5);
}

function checkHeights(map, add) {
    const { width, height, terrain, heights, ramp, pit, pitRamp } = map;
    const wall = (a, b) => {
        if (pit[a] || pit[b] || pitRamp[a] || pitRamp[b]) return false;
        const step = Math.abs(heights[a] - heights[b]);
        return step > 1 || (step === 1 && !ramp[a] && !ramp[b]);
    };
    for (let i = 0; i < terrain.length; i++) {
        const x = i % width;
        const y = (i - x) / width;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
            if (x + dx >= width || y + dy >= height) continue;
            const n = i + dy * width + dx;
            if (wall(i, n) && terrain[i] !== CLIFF && terrain[n] !== CLIFF) add("step-without-face", { x, y }, 1);
        }
    }
    straightBorders(map, (a, b, way) => wall(a, b) && (way ? heights[a] > heights[b] : heights[a] < heights[b]), 5,
        (x, y, length) => add("straight-step", { x, y }, length));

    const isCliff = (i) => terrain[i] === CLIFF;
    for (const piece of pieces(width, height, isCliff)) {
        if (piece.tiles.length < 3) continue;
        for (const i of piece.tiles) {
            const x = i % width;
            const y = (i - x) / width;
            if (x === 0 || y === 0 || x === width - 1 || y === height - 1) continue;
            let beside = 0;
            let held = false;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    const n = i + dy * width + dx;
                    if (isCliff(n)) beside++;
                    else if (terrain[n] === WATER || ramp[n] || pit[n] || heights[n] !== heights[i]) held = true;
                }
            }
            if (beside <= 1 && !held) add("cliff-end", { x, y }, piece.tiles.length);
        }
    }
    const { mismatches } = validateAutotileGridSockets({ width, height, tiles: terrain, flags: ramp.map((r) => (r ? TILE_FLAGS.RAMP : 0)) });
    for (const m of mismatches) add("cliff-socket", m, 1, `${m.tileA} beside ${m.tileB}`);
}

function checkConfetti(map, add) {
    const { width, height, terrain } = map;
    for (const kind of CONFETTI_KINDS) {
        for (const piece of pieces(width, height, (i) => terrain[i] === kind)) {
            if (piece.tiles.length <= 2) add("confetti", { x: piece.x0, y: piece.y0 }, piece.tiles.length, `kind ${kind}`);
        }
    }
}

function checkThings(map, add) {
    const { width, height, terrain, heights, pit, pitRamp, crystal, seeps, herds, towns, craters } = map;
    const open = (x, y) => {
        if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return false;
        const i = y * width + x;
        return (terrain[i] === GROUND || terrain[i] === EARTH) && !pit[i] && !pitRamp[i];
    };
    for (const herd of herds) {
        const [x, y, w, h] = [Math.trunc(herd.x), Math.trunc(herd.y), Math.trunc(herd.width || 2), Math.trunc(herd.height || 2)];
        let bad = 0;
        const levels = new Set();
        for (let ty = y; ty < y + h; ty++) {
            for (let tx = x; tx < x + w; tx++) {
                if (!open(tx, ty) || crystal[ty * width + tx]) bad++;
                else levels.add(heights[ty * width + tx]);
            }
        }
        if (bad > 0 || levels.size > 1) add("herd-blocked", { x, y }, Math.max(1, bad), levels.size > 1 ? "across a step" : "");
    }
    for (const seep of seeps) {
        const [x, y] = [Math.trunc(seep.x), Math.trunc(seep.y)];
        if (!open(x, y) || crystal[y * width + x]) add("seep-blocked", { x, y }, 1);
    }
    for (const town of towns) {
        const [x, y] = [Math.trunc(town.x), Math.trunc(town.y)];
        const inCrater = craters.some((c) => Math.hypot(c.centerX - x, c.centerY - y) <= (c.rimOuterRadius || 3) + 2);
        const t = terrain[y * width + x];
        if (inCrater || t === WATER || t === TREES || t === CLIFF || pit[y * width + x]) add("town-blocked", { x, y }, 1, inCrater ? "on a crater" : "");
    }
}

/** How many of these points `{ x, y }`, in tiles, lie near the middle of their tile. By chance it is 0.16. */
export function middleShare(points) {
    if (points.length === 0) return 0;
    const isMiddle = (v) => Math.abs(v - Math.floor(v) - 0.5) < 0.2;
    return points.filter(({ x, y }) => isMiddle(x) && isMiddle(y)).length / points.length;
}

/** Pairs of points with the same `picture` less than `reach` tiles apart; each later one counts once. */
export function samePictureNearby(points, reach = SAME_PICTURE_TILES) {
    const cells = new Map();
    const found = [];
    for (const point of points) {
        const [cx, cy] = [Math.floor(point.x / reach), Math.floor(point.y / reach)];
        let twin = false;
        for (let y = cy - 1; y <= cy + 1 && !twin; y++) {
            for (let x = cx - 1; x <= cx + 1 && !twin; x++) {
                twin = (cells.get(`${x},${y}`) || []).some((p) => p.picture === point.picture && Math.hypot(p.x - point.x, p.y - point.y) < reach);
            }
        }
        if (twin) found.push(point);
        const key = `${cx},${cy}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(point);
    }
    return found;
}

/**
 * Distance at which a grid of picture numbers repeats itself: `{ shift, axis, excess }`,
 * the share of equal tiles at that distance above what chance gives, for 1 to `longest` tiles.
 * Tiles with the number -1 don't count.
 */
export function strongestRepeat(ids, width, height, longest = 16) {
    const counts = new Map();
    let counted = 0;
    for (const id of ids) {
        if (id < 0) continue;
        counts.set(id, (counts.get(id) || 0) + 1);
        counted++;
    }
    let chance = 0;
    for (const n of counts.values()) chance += (n / counted) ** 2;
    let best = { shift: 0, axis: "x", excess: 0 };
    for (let shift = 1; shift <= longest; shift++) {
        for (const axis of ["x", "y"]) {
            let same = 0;
            let total = 0;
            const [dx, dy] = axis === "x" ? [shift, 0] : [0, shift];
            for (let y = 0; y + dy < height; y++) {
                for (let x = 0; x + dx < width; x++) {
                    if (ids[y * width + x] < 0 || ids[(y + dy) * width + x + dx] < 0) continue;
                    total++;
                    if (ids[y * width + x] === ids[(y + dy) * width + x + dx]) same++;
                }
            }
            const excess = total ? same / total - chance : 0;
            if (excess > best.excess) best = { shift, axis, excess };
        }
    }
    return best;
}

/** Everything small that stands on the map, as the renderer would place it: `[{ x, y, picture }]`. */
export function plantsOf(map, versions = () => 4) {
    const { width, height, terrain, biome, seed } = map;
    const terrainAt = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? CLIFF : terrain[y * width + x]);
    const out = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const list = terrain[y * width + x] === TREES ? treesOn(x, y, biome, seed) : detailsOn(x, y, biome, terrainAt, { seed });
            for (const plant of list) {
                out.push({ x: plant.x, y: plant.y, picture: `${plant.animation}-${Math.floor(plant.pick * versions(plant.animation))}`, wood: terrain[y * width + x] === TREES });
            }
        }
    }
    return out;
}

function checkPlants(map, add, versions) {
    // Trees of a wood grow into each other; the eye finds the single things on open ground
    const plants = plantsOf(map, versions).filter((plant) => !plant.wood);
    for (const plant of samePictureNearby(plants)) add("same-plant", { x: Math.floor(plant.x), y: Math.floor(plant.y) }, 1, plant.picture);
    const share = middleShare(plants);
    if (plants.length > 50 && share > 0.3) add("plants-in-rows", plants[0], plants.length, `${Math.round(share * 100)}% in the middle of their tile`);
}

function checkWallpaper({ width, height }, tileAt, add) {
    const ids = new Int32Array(width * height).fill(-1);
    for (let i = 0; i < ids.length; i++) {
        const [animation, frame] = (tileAt(i % width, Math.floor(i / width)) ?? "").split("/");
        if (animation === "ground") ids[i] = Number(frame);
    }
    const { shift, axis, excess } = strongestRepeat(ids, width, height);
    if (excess > 0.1) add("wallpaper", { x: 0, y: 0 }, shift, `every ${shift} tiles along ${axis}`);
}

/** Mean difference (0 to 255) of two RGBA pictures of `size` px along the edge where b lies `"east"` or `"south"` of a. */
export function edgeColourJump(a, b, size, direction) {
    let sum = 0;
    for (let k = 0; k < size; k++) {
        const [i, j] = direction === "east" ? [(k * size + size - 1) * 4, k * size * 4] : [((size - 1) * size + k) * 4, k * 4];
        for (let c = 0; c < 3; c++) sum += Math.abs(a[i + c] - b[j + c]);
    }
    return sum / (size * 3);
}

/**
 * Ground tiles whose colours jump along a shared edge. `tileAt(x, y)` names the
 * picture drawn there (or null), and `pixels(name)` gives its RGBA bytes.
 */
export function findColourJumps({ width, height }, tileAt, pixels, { size = 48, limit = 6 } = {}) {
    const known = new Map();
    const found = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const here = tileAt(x, y);
            if (here === null) continue;
            for (const [direction, nx, ny] of [["east", x + 1, y], ["south", x, y + 1]]) {
                if (nx >= width || ny >= height) continue;
                const there = tileAt(nx, ny);
                if (there === null) continue;
                const key = `${here}|${there}|${direction}`;
                let jump = known.get(key);
                if (jump === undefined) {
                    const [a, b] = [pixels(here), pixels(there)];
                    jump = a && b ? edgeColourJump(a, b, size, direction) : 0;
                    known.set(key, jump);
                }
                if (jump > limit) found.push({ x, y, jump, note: `${here} beside ${there}` });
            }
        }
    }
    return found;
}

/**
 * All faults of a map: `{ faults: [{ kind, x, y, size, note }], counts: { kind: n } }`.
 * `versions(animation)` tells how many pictures a plant has; `tileAt` and `pixels`
 * (see `findColourJumps`) add the check of the colours.
 */
export function checkMap(source, { extras = {}, versions, tileAt = null, pixels = null } = {}) {
    const map = readMap(source, extras);
    const faults = [];
    const add = (kind, { x, y }, size = 1, note = "") => faults.push({ kind, x: Math.trunc(x), y: Math.trunc(y), size, note });
    checkCrystals(map, add);
    checkPits(map, add);
    checkWater(map, add);
    checkRoads(map, add);
    checkHeights(map, add);
    checkConfetti(map, add);
    checkThings(map, add);
    checkPlants(map, add, versions);
    if (tileAt) checkWallpaper(map, tileAt, add);
    if (tileAt && pixels) for (const { x, y, jump, note } of findColourJumps(map, tileAt, pixels)) add("colour-jump", { x, y }, Math.round(jump), note);
    const counts = Object.fromEntries(Object.keys(MAP_FAULTS).map((kind) => [kind, 0]));
    for (const { kind } of faults) counts[kind]++;
    return { faults, counts, map };
}
