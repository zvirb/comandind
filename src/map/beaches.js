/**
 * Where landing craft can put an army ashore (UI88): open ground at the water that a craft can sail to. Read from the
 * ground itself, so it holds on every map, after it has grown, and for a bank that somebody has built on.
 */
import { TERRAIN } from "./TileMap.js";

const OPEN = new Set([TERRAIN.SHORE, TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD]);
/** From the middle of a craft to the ground its ramp falls on, in tiles. */
export const RAMP_TILES = 3.5;
/** How far from the click a landing may be, in tiles. */
const SEARCH_TILES = 8;
/** As far along the coast as the craft of one landing may lie apart, in tiles. */
const SPREAD_TILES = 14;
const INLAND_TILES = 8;
/** Tiles of coast from which a beach is wide, and narrow. */
const WIDE = 12;
const NARROW = 5;

export const berthWidth = (movement) => Math.max(1, Math.ceil(movement?.navWidth || 1));

/** Ground a craft can put somebody on. */
function isOpen(tileMap, tx, ty) {
    return tileMap.inBounds(tx, ty) && OPEN.has(tileMap.getTerrain(tx, ty)) && tileMap.getBuildingAt(tx, ty) === 0;
}

/** Ground at the water. */
function isCoast(tileMap, tx, ty) {
    if (!isOpen(tileMap, tx, ty)) return false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (tileMap.inBounds(tx + dx, ty + dy) && tileMap.getTerrain(tx + dx, ty + dy) === TERRAIN.WATER) return true;
    }
    return false;
}

/** The stretch of water that a ship floats on, or -1. */
export function watersOf(nav, movement, { x, y }, tileSize) {
    const width = berthWidth(movement);
    const layer = nav.layer(movement.movementClass, width);
    const tile = layer.nearestFit(Math.round(x / tileSize - width / 2), Math.round(y / tileSize - width / 2), -1, 6);
    return tile < 0 ? -1 : layer.componentOf(tile);
}

/** Every place around a point where a craft can lie and drop its ramp, the nearest first: [{ x, y, land }] in pixels. */
function berthsNear(tileMap, nav, { movement, waters, x, y, tiles }) {
    const { tileSize } = tileMap;
    const width = berthWidth(movement);
    const layer = nav.layer(movement.movementClass, width);
    const cx = Math.floor(x / tileSize);
    const cy = Math.floor(y / tileSize);
    const found = new Map();
    for (let ty = cy - tiles; ty <= cy + tiles; ty++) {
        for (let tx = cx - tiles; tx <= cx + tiles; tx++) {
            if ((tx - cx) ** 2 + (ty - cy) ** 2 > tiles * tiles || !isCoast(tileMap, tx, ty)) continue;
            const tile = layer.nearestFit(Math.round(tx + 0.5 - width / 2), Math.round(ty + 0.5 - width / 2), waters, 4);
            if (tile < 0) continue;
            const berth = { x: (tile % tileMap.width + width / 2) * tileSize, y: (Math.floor(tile / tileMap.width) + width / 2) * tileSize };
            const land = { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize };
            const ramp = Math.hypot(land.x - berth.x, land.y - berth.y);
            if (ramp > RAMP_TILES * tileSize) continue;
            const before = found.get(tile);
            if (!before || ramp < before.ramp) found.set(tile, { ...berth, land, ramp, far: Math.hypot(land.x - x, land.y - y) });
        }
    }
    return [...found.values()].sort((a, b) => a.far - b.far || a.y - b.y || a.x - b.x);
}

/** One berth for each craft, far enough from each other. Fewer come back where the beach has no room for all. */
export function berthsFor(tileMap, nav, { movement, waters, x, y, count }) {
    const apart = (berthWidth(movement) + 2) * tileMap.tileSize;
    const taken = [];
    for (const { x: bx, y: by, land } of berthsNear(tileMap, nav, { movement, waters, x, y, tiles: SPREAD_TILES })) {
        if (taken.some((other) => Math.hypot(other.x - bx, other.y - by) < apart)) continue;
        taken.push({ x: bx, y: by, land });
        if (taken.length === count) break;
    }
    return taken;
}

/** Which way is inland from a place at the water, as a vector of length 1. */
export function inlandFrom(tileMap, { x, y }) {
    const { tileSize } = tileMap;
    const cx = Math.floor(x / tileSize);
    const cy = Math.floor(y / tileSize);
    let dx = 0;
    let dy = 0;
    for (let oy = -6; oy <= 6; oy++) {
        for (let ox = -6; ox <= 6; ox++) {
            if (!tileMap.inBounds(cx + ox, cy + oy) || tileMap.getTerrain(cx + ox, cy + oy) !== TERRAIN.WATER) continue;
            dx -= ox;
            dy -= oy;
        }
    }
    const length = Math.hypot(dx, dy);
    return length > 0 ? { x: dx / length, y: dy / length } : { x: 0, y: 0 };
}

/** Where who has landed waits for the others, in pixels. */
export function inlandPlace(tileMap, nav, land, tiles = INLAND_TILES) {
    const { tileSize } = tileMap;
    const way = inlandFrom(tileMap, land);
    const layer = nav.layer("wheeled", 1);
    const start = layer.nearestFit(Math.floor(land.x / tileSize), Math.floor(land.y / tileSize), -1, 4);
    if (start < 0) return { x: land.x, y: land.y };
    const tile = layer.nearestFit(
        Math.floor(land.x / tileSize + way.x * tiles), Math.floor(land.y / tileSize + way.y * tiles), layer.componentOf(start), 12
    );
    return tile < 0 ? { x: land.x, y: land.y } : { x: (tile % tileMap.width + 0.5) * tileSize, y: (Math.floor(tile / tileMap.width) + 0.5) * tileSize };
}

const kindOf = (tiles) => tiles >= WIDE ? "wide" : tiles >= NARROW ? "narrow" : "hidden";

/** The landing nearest to a click, { x, y, kind, widthTiles }, or null where no craft can land. */
export function beachAt(tileMap, nav, { movement, waters, x, y }) {
    const [berth] = berthsNear(tileMap, nav, { movement, waters, x, y, tiles: SEARCH_TILES });
    if (!berth) return null;
    const near = berthsNear(tileMap, nav, { movement, waters, ...berth.land, tiles: SEARCH_TILES });
    return { ...berth.land, kind: kindOf(near.length), widthTiles: near.length };
}

/** All the coast that these craft can land on: [{ tx, ty, kind }]. For drawing while the player chooses. */
export function landableCoast(tileMap, nav, { movement, waters }) {
    const width = berthWidth(movement);
    const layer = nav.layer(movement.movementClass, width);
    const at = new Map();
    for (let ty = 0; ty < tileMap.height; ty++) {
        for (let tx = 0; tx < tileMap.width; tx++) {
            if (!isCoast(tileMap, tx, ty)) continue;
            const tile = layer.nearestFit(Math.round(tx + 0.5 - width / 2), Math.round(ty + 0.5 - width / 2), waters, 4);
            if (tile < 0) continue;
            const far = Math.hypot(tile % tileMap.width + width / 2 - tx - 0.5, Math.floor(tile / tileMap.width) + width / 2 - ty - 0.5);
            if (far <= RAMP_TILES) at.set(ty * tileMap.width + tx, null);
        }
    }
    const coast = [];
    for (const start of at.keys()) {
        if (at.get(start)) continue;
        const stretch = [start];
        at.set(start, true);
        for (let i = 0; i < stretch.length; i++) {
            const tx = stretch[i] % tileMap.width;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (tx + dx < 0 || tx + dx >= tileMap.width) continue;
                    const next = stretch[i] + dy * tileMap.width + dx;
                    if (at.get(next) !== null) continue;
                    at.set(next, true);
                    stretch.push(next);
                }
            }
        }
        const kind = kindOf(stretch.length);
        for (const tile of stretch) coast.push({ tx: tile % tileMap.width, ty: Math.floor(tile / tileMap.width), kind });
    }
    return coast;
}
