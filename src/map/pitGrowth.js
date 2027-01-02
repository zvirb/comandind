/**
 * A pit that grows round one of its patches (EC46): to go a bench deeper, the edge first moves outwards.
 *
 * A new ring of about two tiles becomes the highest step, and what was the highest step there goes down to the floor.
 * It keeps clear of buildings, roads, water, cliffs, other pits and the ways up, so it grows only to the sides that
 * have room. The floor under the patches stays as deep as it is: whoever takes the patch over has to get down to it.
 *
 * Pure and deterministic: no DOM, PIXI, wall-clock timers or Math.random.
 */

import { TERRAIN, stampStripMineOnTileMap } from "./TileMap.js";

/** How far out a ring reaches, squared: two tiles, with the corners taken off. */
const RING_REACH = 5;
/** Ground left free between a pit and whatever stands in its way, so that the widest vehicle still gets by. */
const ROOM_BESIDE = 3;
/** A ring of fewer tiles than this is no ring: the mine only goes down. */
export const SMALLEST_RING = 8;
const NEIGHBOURS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

const keyOf = (x, y) => `${x},${y}`;
const OUT = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };

/** Tiles in front of a way up, as far out as a pit can ever grow: they stay as they are. */
function isBeforeRamp(site, x, y) {
    const ramps = site.ramps?.length ? site.ramps : [{ direction: site.rampDirection, tiles: site.rampTiles }];
    return ramps.some(({ direction, tiles = [] }) => {
        const [ox, oy] = OUT[direction] ?? [0, 0];
        return tiles.some((tile) => {
            const along = (x - tile.x) * ox + (y - tile.y) * oy;
            const aside = Math.abs((x - tile.x) * oy) + Math.abs((y - tile.y) * ox);
            return along >= 0 && along <= 12 && aside <= 1;
        });
    });
}

const middleOf = (tiles) => ({
    x: tiles.reduce((sum, t) => sum + t.x, 0) / tiles.length,
    y: tiles.reduce((sum, t) => sum + t.y, 0) / tiles.length
});

/** Whether `(x, y)` lies nearer to this patch than to the pit's others. */
function isBesidePatch(site, pocketId, x, y) {
    let best = null;
    let bestDistance = Infinity;
    for (const { id, tiles } of site.seamPockets) {
        if (!tiles?.length) continue;
        const middle = middleOf(tiles);
        const distance = (x - middle.x) ** 2 + (y - middle.y) ** 2;
        if (distance < bestDistance) [best, bestDistance] = [id, distance];
    }
    return best === pocketId;
}

/**
 * @param {TileMap} tileMap
 * @param {object} site the pit
 * @param {string} pocketId the patch whose mine digs deeper
 * @param {object} [options]
 * @param {object[]} [options.sites] every pit of the map
 * @param {(x: number, y: number) => boolean} [options.isTaken] tiles of things that the map doesn't know, such as posts
 * @returns {{ring: {x: number, y: number}[], lowered: {x: number, y: number}[]}}
 */
export function planPitRing(tileMap, site, pocketId, { sites = [], isTaken = () => false } = {}) {
    const pit = new Map(site.pitTiles.map((tile) => [keyOf(tile.x, tile.y), tile]));
    const ramp = new Set(site.rampTiles.map(({ x, y }) => keyOf(x, y)));
    const mine = new Set([...pit.keys(), ...ramp]);
    const others = new Set(sites.filter(({ id }) => id !== site.id)
        .flatMap((other) => [...(other.pitTiles ?? []), ...(other.rampTiles ?? [])].map(({ x, y }) => keyOf(x, y))));

    const blocks = (x, y) => {
        const key = keyOf(x, y);
        if (mine.has(key)) return false;
        if (!tileMap.inBounds(x, y) || others.has(key) || isTaken(x, y)) return true;
        const terrain = tileMap.terrain[tileMap.index(x, y)];
        return terrain === TERRAIN.WATER || terrain === TERRAIN.ROAD || terrain === TERRAIN.BRIDGE || terrain === TERRAIN.CLIFF
            || terrain === TERRAIN.CRYSTAL || tileMap.getHeight(x, y) !== 0 || tileMap.isOccupied(x, y, "wheeled");
    };
    const hasRoom = (x, y) => {
        for (let dy = -ROOM_BESIDE; dy <= ROOM_BESIDE; dy++) {
            for (let dx = -ROOM_BESIDE; dx <= ROOM_BESIDE; dx++) if (blocks(x + dx, y + dy)) return false;
        }
        return true;
    };

    const ring = new Map();
    for (const { x, y } of site.pitTiles) {
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                const [tx, ty] = [x + dx, y + dy];
                const key = keyOf(tx, ty);
                if (dx * dx + dy * dy > RING_REACH || mine.has(key) || ring.has(key)) continue;
                const fits = isBesidePatch(site, pocketId, tx, ty) && !isBeforeRamp(site, tx, ty)
                    && tileMap.isBuildable(tx, ty) && hasRoom(tx, ty);
                ring.set(key, fits ? { x: tx, y: ty } : null);
            }
        }
    }
    const dug = [...ring.values()].filter(Boolean).sort((a, b) => a.y - b.y || a.x - b.x);
    if (dug.length < SMALLEST_RING) return { ring: [], lowered: [] };

    const after = new Set([...mine, ...dug.map(({ x, y }) => keyOf(x, y))]);
    const seams = new Set(site.seamTiles.map(({ x, y }) => keyOf(x, y)));
    const lowered = site.pitTiles.filter(({ x, y, depth }) => depth === 1 && !ramp.has(keyOf(x, y))
        && !seams.has(keyOf(x, y)) && isBesidePatch(site, pocketId, x, y)
        && NEIGHBOURS.every(([dx, dy]) => {
            const key = keyOf(x + dx, y + dy);
            return after.has(key) && !ramp.has(key) && !seams.has(key);
        })).map(({ x, y }) => ({ x, y }));
    return { ring: dug, lowered };
}

/** Dig what `planPitRing` found, in the site and on the map. */
export function digPitRing(tileMap, site, { ring, lowered }) {
    if (ring.length === 0) return;
    const down = new Set(lowered.map(({ x, y }) => keyOf(x, y)));
    // A pit that was given back to nature opens again as it was on the first day (pitRecovery.js)
    const { x, y, width, height, pitBounds } = site;
    site.firstBounds ??= { x, y, width, height, pitBounds };
    for (const tile of site.pitTiles) if (down.has(keyOf(tile.x, tile.y))) Object.assign(tile, { depth: 2, wasBench: true });
    site.pitTiles.push(...ring.map((tile) => ({ x: tile.x, y: tile.y, depth: 1, ring: true })));
    const all = [...site.pitTiles, ...site.rampTiles];
    const left = Math.min(site.x, ...all.map(({ x }) => x - 1));
    const top = Math.min(site.y, ...all.map(({ y }) => y - 1));
    site.width = Math.max(site.x + site.width, ...all.map(({ x }) => x + 2)) - left;
    site.height = Math.max(site.y + site.height, ...all.map(({ y }) => y + 2)) - top;
    site.x = left;
    site.y = top;
    site.pitBounds = { x: left + 1, y: top + 1, width: site.width - 2, height: site.height - 2 };
    stampStripMineOnTileMap(tileMap, site);
}

/** The nearest tile to `(x, y)` on open ground at least `gap` tiles from the pit, or null. */
export function groundBesidePit(tileMap, site, x, y, { gap = 1, reach = 16, isTaken = () => false } = {}) {
    const pit = new Set([...site.pitTiles, ...site.rampTiles].map((tile) => keyOf(tile.x, tile.y)));
    let best = null;
    for (let ty = Math.floor(y) - reach; ty <= y + reach; ty++) {
        for (let tx = Math.floor(x) - reach; tx <= x + reach; tx++) {
            const distance = (tx - x) ** 2 + (ty - y) ** 2;
            if (best && distance >= best.distance) continue;
            if (!tileMap.inBounds(tx, ty) || tileMap.getHeight(tx, ty) !== 0 || !tileMap.isPassable(tx, ty, "wheeled") || isTaken(tx, ty)) continue;
            let clear = true;
            for (let dy = -gap; dy <= gap && clear; dy++) {
                for (let dx = -gap; dx <= gap && clear; dx++) clear = !pit.has(keyOf(tx + dx, ty + dy)) && tileMap.isPassable(tx + dx, ty + dy, "wheeled");
            }
            if (clear) best = { x: tx, y: ty, distance };
        }
    }
    return best && { x: best.x, y: best.y };
}
