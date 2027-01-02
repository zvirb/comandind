/**
 * A pit that nobody digs any more goes back to nature (EC91), one step after the other: the edge is made gentle, soil
 * is spread, grass comes in from the edge, then bushes and young trees, and in a wet climate a lake at the bottom.
 *
 * The seams stay below. While a pit is filled its tiles lie in `site.filled`, so that nothing takes it for a hole, and
 * no building can stand on them. `reopenPit` digs it out again, as small as on the first day.
 *
 * Pure and deterministic: no DOM, PIXI, wall-clock timers or Math.random.
 */

import { borderHash2D, seedSalt } from "./groundBorder.js";
import { TERRAIN, TILE_FLAGS, stampStripMineOnTileMap } from "./TileMap.js";

/** What is done at the end of each step, in order. */
export const RECOVERY_STEPS = Object.freeze(["edge", "soil", "grass", "meadow", "bushes", "saplings", "wood"]);
/** From this step on something grows that wheels and shells can hurt. */
export const YOUNG_FROM = RECOVERY_STEPS.indexOf("grass");
/** How tall the trees stand after a step, beside grown ones. */
const TREE_SIZE = { saplings: 0.5, wood: 0.8 };
const LAKE_CLIMATES = new Set(["wetland"]);
const SMALLEST_LAKE = 6;
/** How far a lake reaches from its middle, squared. */
const LAKE_REACH = 7;
const PIT_FLAGS = TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW;
const AROUND = [[0, -1], [-1, 0], [1, 0], [0, 1]];

const keyOf = (x, y) => `${x},${y}`;
const keysOf = (tiles = []) => new Set(tiles.map(({ x, y }) => keyOf(x, y)));
const isNear = (tiles, x, y, reach) => tiles.some((t) => Math.max(Math.abs(t.x - x), Math.abs(t.y - y)) <= reach);

/** The tiles of a pit, open or filled: `{ pitTiles, rampTiles }`. */
export const pitAreaOf = (site) => site.filled ?? site;

/** Every tile of a pit once, in the order of the map. */
export function tilesOfPit(site) {
    const { pitTiles, rampTiles = [] } = pitAreaOf(site);
    const tiles = new Map([...pitTiles, ...rampTiles].map(({ x, y }) => [keyOf(x, y), { x, y }]));
    return [...tiles.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}

/** How many steps of the recovery are done: 0 for a pit that is open. */
export const recoveredSteps = (site) => site.recovery?.step ?? 0;

/** Tiles counted from the edge of the pit, 1 at the edge. */
function depthIntoPit(tiles) {
    const inside = keysOf(tiles);
    const far = new Map();
    let edge = tiles.filter(({ x, y }) => AROUND.some(([dx, dy]) => !inside.has(keyOf(x + dx, y + dy))));
    for (let n = 1; edge.length > 0; n++) {
        for (const { x, y } of edge) far.set(keyOf(x, y), n);
        const next = new Map();
        for (const { x, y } of edge) {
            for (const [dx, dy] of AROUND) {
                const key = keyOf(x + dx, y + dy);
                if (inside.has(key) && !far.has(key)) next.set(key, { x: x + dx, y: y + dy });
            }
        }
        edge = [...next.values()];
    }
    return far;
}

/** The largest piece of `tiles` that hangs together. */
function largestPiece(tiles) {
    const left = new Map(tiles.map((t) => [keyOf(t.x, t.y), t]));
    let best = [];
    for (const tile of tiles) {
        if (!left.delete(keyOf(tile.x, tile.y))) continue;
        const piece = [tile];
        for (let i = 0; i < piece.length; i++) {
            for (const [dx, dy] of AROUND) {
                const key = keyOf(piece[i].x + dx, piece[i].y + dy);
                const next = left.get(key);
                if (next && left.delete(key)) piece.push(next);
            }
        }
        if (piece.length > best.length) best = piece;
    }
    return best;
}

/** Whether every tile of the pit that is not in `blocked` can still be reached from the ground around it. */
function hangsTogether(tiles, blocked) {
    const all = new Map(tiles.map((t) => [keyOf(t.x, t.y), t]));
    for (const { x, y } of tiles) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) all.set(keyOf(x + dx, y + dy), { x: x + dx, y: y + dy });
    }
    const open = [...all.values()].filter(({ x, y }) => !blocked.has(keyOf(x, y)));
    return largestPiece(open).length === open.length;
}

/** A round lake on the old floor where it has most room, clear of the seams and the old ways in; empty without room for one. */
function planLake(site, tiles) {
    const { pitTiles, rampTiles = [] } = pitAreaOf(site);
    const floor = pitTiles.filter(({ x, y, depth }) => depth >= 2 && !isNear(site.seamTiles ?? [], x, y, 1) && !isNear(rampTiles, x, y, 1));
    let best = [];
    for (const middle of floor) {
        const lake = largestPiece(floor.filter(({ x, y }) => (x - middle.x) ** 2 + (y - middle.y) ** 2 <= LAKE_REACH));
        if (lake.length > best.length && hangsTogether(tiles, keysOf(lake))) best = lake;
    }
    return best.length < SMALLEST_LAKE ? [] : best.map(({ x, y }) => ({ x, y })).sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * What will grow in a pit: `{ lake, shore, plants }`, the same for the same seed. Trees stand in small groups, clear of
 * the seams and the old ways in, so that a mine still gets to every seam.
 */
export function planNature(site, { biome = "temperate", seed = 1 } = {}) {
    const { rampTiles = [] } = pitAreaOf(site);
    const tiles = tilesOfPit(site);
    const salt = seedSalt(seed, 9100);
    const chance = ({ x, y }, n) => borderHash2D(x, y, salt + n);
    const seams = site.seamTiles ?? [];

    const lake = LAKE_CLIMATES.has(biome) ? planLake(site, tiles) : [];
    const wet = keysOf(lake);
    const shore = tiles.filter(({ x, y }) => !wet.has(keyOf(x, y)) && isNear(lake, x, y, 1));

    const canPlant = ({ x, y }) => !isNear(lake, x, y, 1) && !isNear(seams, x, y, 1) && !isNear(rampTiles, x, y, 1);
    const canStand = (t) => canPlant(t) && !isNear(lake, t.x, t.y, 2);
    const standing = keysOf(tiles.filter(canStand));
    const middles = [];
    const trees = new Map();
    for (const tile of tiles.filter(canStand).sort((a, b) => chance(a, 1) - chance(b, 1))) {
        if (isNear(middles, tile.x, tile.y, 5)) continue;
        const group = [tile, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: tile.x + dx, y: tile.y + dy }))
            .filter((t) => standing.has(keyOf(t.x, t.y)) && chance(t, 2) < 0.7)];
        if (!hangsTogether(tiles, new Set([...wet, ...trees.keys(), ...keysOf(group)]))) continue;
        middles.push(tile);
        for (const { x, y } of group) trees.set(keyOf(x, y), { x, y, kind: "tree" });
    }
    const bushes = tiles.filter((t) => canPlant(t) && !trees.has(keyOf(t.x, t.y)) && chance(t, 3) < 0.42)
        .map(({ x, y }) => ({ x, y, kind: "bush" }));
    return { lake, shore, plants: [...trees.values(), ...bushes].sort((a, b) => a.y - b.y || a.x - b.x) };
}

/** Change open ground only: a crystal, a road or whatever else came there since stays. */
function turn(tileMap, { x, y }, terrain, from) {
    if (!tileMap.inBounds(x, y) || !from.includes(tileMap.getTerrain(x, y))) return;
    tileMap.setTerrain(x, y, terrain);
}

const OPEN = [TERRAIN.GROUND, TERRAIN.EARTH];

/**
 * Do what belongs to the end of the next step, on the map and in the site, and count it in `site.recovery.step`.
 * @returns {{x: number, y: number}[]} the tiles that look different now
 */
export function finishRecoveryStep(tileMap, site) {
    const { recovery } = site;
    const step = RECOVERY_STEPS[recovery.step];
    const tiles = tilesOfPit(site);
    if (step === "edge") {
        for (const { x, y } of tiles) if (tileMap.getHeight(x, y) < -1) tileMap.setHeight(x, y, -1);
        for (const tile of site.pitTiles) {
            if (tile.depth < 2) continue;
            tile.depth = 1;
            tile.wasFloor = true;
        }
    } else if (step === "soil") {
        const { pitTiles, rampTiles, ramps } = site;
        site.filled = { pitTiles, rampTiles, ramps };
        Object.assign(site, { pitTiles: [], rampTiles: [], ramps: [] });
        for (const tile of tiles) {
            tileMap.setHeight(tile.x, tile.y, 0);
            tileMap.clearFlag(tile.x, tile.y, PIT_FLAGS);
            tileMap.setFlag(tile.x, tile.y, TILE_FLAGS.UNBUILDABLE);
            turn(tileMap, tile, TERRAIN.EARTH, OPEN);
        }
        for (const tile of recovery.lake) turn(tileMap, tile, TERRAIN.WATER, OPEN);
        for (const tile of recovery.shore) turn(tileMap, tile, TERRAIN.SHORE, OPEN);
    } else if (step === "grass" || step === "meadow") {
        // From the edge inwards: first as far as half of the way, then everywhere
        const far = depthIntoPit(tiles);
        const reach = step === "meadow" ? Infinity : Math.ceil(Math.max(...far.values()) / 2);
        for (const tile of tiles) if (far.get(keyOf(tile.x, tile.y)) <= reach) turn(tileMap, tile, TERRAIN.GROUND, OPEN);
    } else if (step === "saplings") {
        for (const tile of recovery.plants) if (tile.kind === "tree") turn(tileMap, tile, TERRAIN.TREES, OPEN);
    }
    recovery.step++;
    site.shape = (site.shape ?? 0) + 1;
    return tiles;
}

/**
 * Dig a pit that was on its way back out again. What its mines had added to it is gone: the ring, and how deep they were.
 * @returns {{x: number, y: number}[]} the tiles that look different now
 */
export function reopenPit(tileMap, site) {
    const { recovery } = site;
    delete site.recovery;
    for (const patch of site.seamPockets) delete patch.closedBy;
    if (!recovery?.step) return [];
    const tiles = tilesOfPit(site);
    const ours = keysOf([...recovery.lake, ...recovery.shore, ...recovery.plants.filter(({ kind }) => kind === "tree")]);
    if (site.filled) Object.assign(site, site.filled);
    delete site.filled;
    const grown = site.pitTiles.filter(({ ring }) => ring);
    site.pitTiles = site.pitTiles.filter(({ ring }) => !ring).map(({ wasFloor, wasBench, ...tile }) => ({
        ...tile, depth: wasBench ? 1 : wasFloor ? 2 : tile.depth
    }));
    for (const { x, y } of tiles) {
        if (ours.has(keyOf(x, y))) turn(tileMap, { x, y }, TERRAIN.GROUND, [TERRAIN.WATER, TERRAIN.SHORE, TERRAIN.TREES]);
        tileMap.setHeight(x, y, 0);
        tileMap.clearFlag(x, y, PIT_FLAGS);
    }
    for (const { x, y } of site.pitTiles) turn(tileMap, { x, y }, TERRAIN.EARTH, OPEN);
    for (const patch of site.seamPockets) {
        delete patch.cramped;
        delete patch.rim;
        patch.level = 1;
    }
    site.level = 1;
    if (grown.length > 0 && site.firstBounds) Object.assign(site, site.firstBounds);
    delete site.firstBounds;
    stampStripMineOnTileMap(tileMap, site);
    site.shape = (site.shape ?? 0) + 1;
    return tiles;
}

/** A number that changes whenever one of these pits has another shape, for whoever keeps something worked out from them. */
export const shapeOfPits = (sites) => (sites ?? []).reduce((sum, site) => sum + (site?.shape ?? 0) * 4099 + (site?.pitTiles?.length ?? 0), 0);

/** What stands on recovered ground, by tile index: `{ kind, size }`. */
export function youngPlants(sites, width) {
    const plants = new Map();
    for (const { recovery } of sites ?? []) {
        const size = TREE_SIZE[RECOVERY_STEPS[(recovery?.step ?? 0) - 1]];
        if (!recovery || recovery.step <= RECOVERY_STEPS.indexOf("bushes")) continue;
        for (const { x, y, kind } of recovery.plants) {
            // Before its time a tree is still a bush among the others
            plants.set(y * width + x, kind === "tree" && size ? { kind, size } : { kind: "bush", size: kind === "tree" ? 0.5 : 0.8 });
        }
    }
    return plants;
}
