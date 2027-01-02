/**
 * Where the machines of a grown mine stand (EC46): the second shovel and the pump on the pit's floor against a wall,
 * the drill and the winding tower on the steps, where nobody drives, and the crusher beside the place at the rim where
 * the trucks load. Only for show: nothing here stands in anyone's way.
 *
 * Pure: no DOM, PIXI, wall-clock timers or Math.random.
 */

import { MINE_GROWTH_FACTIONS } from "../data/mineGrowthCatalog.js";

const SIDES = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
/** Tiles that machines keep from the mine and from each other. */
const APART = 2.2;
/** The crusher's belt ends this many tiles right of its middle, over the truck that loads there. */
const BELT_END = 1.15;

const keyOf = (x, y) => `${x},${y}`;

/** The picture of a side's machines, and the picture of the ground works of a climate. */
export const worksSpriteId = (faction) => `n-mine-growth-works-${MINE_GROWTH_FACTIONS.find(({ id }) => id === faction)?.prefix ?? "a"}`;
export const groundworkSpriteId = (biome) => `n-mine-growth-pit-${biome === "winter" || biome === "desert" ? biome : biome === "australia" ? "desert" : "temperate"}`;

/**
 * @param {object} site the pit
 * @param {object} mine MobileMineComponent
 * @param {{x: number, y: number}|null} rim where trucks load, from the third level on
 * @returns {{name: string, x: number, y: number}[]} middles of the machines, in tiles
 */
export function mineWorks(site, mine, rim) {
    if (mine.level < 2 || !site?.pitTiles) return [];
    const ramp = (site.rampTiles ?? []).map(({ x, y }) => keyOf(x, y));
    const closed = new Set(ramp);
    for (const { x, y } of site.rampTiles ?? []) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) closed.add(keyOf(x + dx, y + dy));
    }
    const depth = new Map(site.pitTiles.map(({ x, y, depth: d }) => [keyOf(x, y), d]));
    const taken = [{ x: mine.seamTileX, y: mine.seamTileY }];
    const works = [];
    const put = (name, suits) => {
        let best = null;
        for (const { x, y } of site.pitTiles) {
            if (closed.has(keyOf(x, y)) || !suits(x, y)) continue;
            if (taken.some((other) => Math.hypot(other.x - x, other.y - y) < APART)) continue;
            // Things to the south would stand before the mine
            const distance = Math.hypot(x - mine.seamTileX, y - mine.seamTileY) + (y > mine.seamTileY ? 1.5 : 0);
            if (!best || distance < best.distance - 1e-9) best = { x, y, distance };
        }
        if (!best) return;
        taken.push(best);
        works.push({ name, x: best.x + 0.5, y: best.y + 0.5 });
    };
    const isStep = (x, y) => depth.get(keyOf(x, y)) === 1;
    const isFoot = (x, y) => depth.get(keyOf(x, y)) >= 2
        && Object.values(SIDES).some(([dx, dy]) => (depth.get(keyOf(x + dx, y + dy)) ?? 0) < 2);

    put("shovel-2", isFoot);
    if (mine.level >= 3) {
        put("drill-rig", isStep);
        put("pump-raft", isFoot);
        if (rim) works.push({ name: "crusher-conveyor", x: rim.x + 0.5 - BELT_END, y: rim.y + 0.5 });
    }
    if (mine.level >= 4) put(mine.resourceType === "concrete" ? "quarry-face-2" : "winding-tower", isStep);
    return works;
}

/** While the edge is being cleared: a marked strip on each side where the new ring will be. */
export function clearingStrips(ring, mine) {
    const strips = [];
    for (const [side, [sx, sy]] of Object.entries(SIDES)) {
        let best = null;
        for (const { x, y } of ring) {
            const along = (x - mine.seamTileX) * sx + (y - mine.seamTileY) * sy;
            const aside = Math.abs((x - mine.seamTileX) * sy) + Math.abs((y - mine.seamTileY) * sx);
            if (along <= 0 || aside > along) continue;
            if (!best || aside < best.aside || (aside === best.aside && along < best.along)) best = { x, y, along, aside };
        }
        if (best) strips.push({ name: `edge-clearing-${side}`, x: best.x + 0.5 + sx / 2, y: best.y + 0.5 + sy / 2 });
    }
    return strips;
}
