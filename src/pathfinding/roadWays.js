/**
 * How long the way is that a vehicle has to drive to each of several places (EC34).
 *
 * One search from the vehicle over the sector borders of its NavLayer answers for all places
 * at once, near ones first, so a caller that only wants the best one can stop early.
 * Ways are in world pixels of open ground: one over mud counts longer, one along a road shorter.
 */
import { COST_SCALE } from "./NavMap.js";
import { TileHeap } from "./RoutePlanner.js";

/** A place the vehicle doesn't fit on counts as reached when it gets this near, in tiles. */
const BESIDE = 4;

const heap = new TileHeap();

/**
 * @param {{x: number, y: number, movementClass: string, navWidth: number}} vehicle
 * @param {Array<{x: number, y: number}>} places - world pixels
 * @param {NavMap|null} nav - without it, and for aircraft, ways are straight lines
 * @param {Array<number>|null} extra - what to add to the way to each place to compare them. With it
 *   the search ends at the best place, and places behind that one count as out of reach.
 * @returns {Array<number>} the way to each place, Infinity where there is none
 */
export function roadWays({ x, y, movementClass, navWidth }, places, nav, extra = null) {
    if (!nav || movementClass === "air") return places.map((place) => Math.hypot(place.x - x, place.y - y));
    const ways = places.map(() => Infinity);
    const layer = nav.layer(movementClass, navWidth);
    const { tileSize } = nav.map;
    const anchor = (pixels) => Math.round(pixels / tileSize - navWidth / 2);
    const start = layer.nearestFit(anchor(x), anchor(y));
    if (start < 0) return ways;

    const component = layer.componentOf(start);
    const perPixel = (2 * COST_SCALE) / tileSize;
    const waiting = new Map(); // sector -> places in it that are still to be reached
    places.forEach((place, index) => {
        const tile = layer.nearestFit(anchor(place.x), anchor(place.y), component, BESIDE);
        if (tile < 0) return;
        const sector = layer.sectorOf(tile);
        if (!waiting.has(sector)) waiting.set(sector, []);
        waiting.get(sector).push({ index, tile, fromBorder: null, cost: Infinity });
    });
    if (waiting.size === 0) return ways;

    const least = extra ? Math.max(0, Math.min(...extra)) * perPixel : 0;
    let best = Infinity; // way and extra of the best place so far
    let open = 0; // places that no way was found to yet
    for (const list of waiting.values()) open += list.length;
    const settle = (target, cost) => {
        if (cost >= target.cost) return;
        if (target.cost === Infinity) open--;
        target.cost = cost;
        ways[target.index] = cost / perPixel;
        if (extra) best = Math.min(best, cost + extra[target.index] * perPixel);
    };

    // With nothing in between it drives straight, and not by way of the middle of each border
    const w = layer.mapWidth;
    const [sx, sy] = [start % w, Math.floor(start / w)];
    for (const list of waiting.values()) {
        for (const target of list) {
            const [tx, ty] = [target.tile % w, Math.floor(target.tile / w)];
            const cost = layer.lineCost(sx, sy, tx, ty);
            if (cost > 0) settle(target, 2 * cost * Math.hypot(tx - sx, ty - sy));
        }
    }

    const dist = new Map();
    const done = new Set();
    const reach = (tile, cost) => {
        const known = dist.get(tile);
        if (known !== undefined && known <= cost) return;
        dist.set(tile, cost);
        heap.push(cost, tile);
    };

    heap.clear();
    const home = layer.sectorOf(start);
    layer.flood(home, start);
    for (const target of waiting.get(home) ?? []) {
        const cost = layer.localDist[layer.localIndex(target.tile)];
        if (cost >= 0) settle(target, cost);
    }
    for (const tile of layer.sectors[home].nodes) {
        const cost = layer.localDist[layer.localIndex(tile)];
        if (cost >= 0) reach(tile, cost);
    }

    let farthest = Infinity; // every place has a way at most this long
    while (heap.size > 0) {
        const { key, tile } = heap.pop();
        if (done.has(tile)) continue;
        if (extra ? key + least >= best : key >= farthest) break;
        done.add(tile);
        const sector = layer.sectorOf(tile);
        const { nodes, links, dist: between } = layer.sectors[sector];
        const own = nodes.indexOf(tile);
        for (const target of waiting.get(sector) ?? []) {
            if (!target.fromBorder) {
                layer.flood(sector, target.tile);
                target.fromBorder = nodes.map((node) => layer.localDist[layer.localIndex(node)]);
            }
            if (target.fromBorder[own] >= 0) settle(target, key + target.fromBorder[own]);
        }
        if (!extra && open === 0) {
            farthest = 0;
            for (const list of waiting.values()) for (const { cost } of list) farthest = Math.max(farthest, cost);
        }
        for (let other = 0; other < nodes.length; other++) {
            const cost = between[own * nodes.length + other];
            if (other !== own && cost >= 0 && !done.has(nodes[other])) reach(nodes[other], key + cost);
        }
        for (const other of links[own]) {
            if (!done.has(other)) reach(other, key + layer.stepCost(tile, other, 0));
        }
    }
    return ways;
}
