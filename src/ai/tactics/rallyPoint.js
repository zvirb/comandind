/**
 * Where the army of a computer player gathers (AI42): open ground at the edge of its base, on the side
 * the enemy comes from, and off the crystal fields and mines where the trucks and harvesters work.
 *
 * Pure deterministic module: no DOM, PIXI, clock or Math.random.
 */

/** Turns away from the straight line to the enemy that are tried, in radians. */
const TURNS = Object.freeze([0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3]);
/** Tiles beyond the outermost building on that side. */
const BEYOND = Object.freeze([5, 8, 11]);
/** Buildings further from the headquarters than this are outposts, such as farms: the army doesn't stand behind them. */
const BASE_TILES = 22;
/** Room an army needs around the place, in tiles each way. */
const ROOM = 3;
/** This close to crystals, mines or their ramps it stands in the way. */
const CLEAR_TILES = 6;
/** Tiles of open ground that a turn of one radian, or a tile further out, is worth. */
const TURN_COST = 8;
const FAR_COST = 0.5;
const IN_THE_WAY_COST = 30;
/** In the crystals themselves soldiers get sick (U87): worse than in the way, and worst in their middle. */
const IN_CRYSTALS_COST = 60;
const IN_CRYSTALS_TILES = 3;

/**
 * @param {object} base
 * @param {{x: number, y: number}} base.yard - the headquarters, in pixels like all places here
 * @param {{x: number, y: number}[]} base.buildings - the side's buildings
 * @param {{x: number, y: number}} base.enemy - where the enemy is believed to be
 * @param {{x: number, y: number}[]} base.keepClear - crystals
 * @param {object[]} base.stripMines - sites with `x, y, width, height` in tiles
 * @returns {{x: number, y: number}}
 */
export function findRallyPoint({ yard, buildings = [], enemy, keepClear = [], stripMines = [], tileMap, nav = null }) {
    const { tileSize } = tileMap;
    const towards = Math.atan2(enemy.y - yard.y, enemy.x - yard.x);
    const layer = nav?.layer("tracked", 2);
    const areaAt = (tx, ty) => (layer.fits(tx, ty) ? layer.componentOf(ty * tileMap.width + tx) : -1);
    const homeTile = layer ? layer.nearestFit(Math.floor(yard.x / tileSize), Math.floor(yard.y / tileSize), -1, 8) : -1;
    const homeArea = homeTile >= 0 ? layer.componentOf(homeTile) : -1;

    let best = null;
    for (const turn of TURNS) {
        const dx = Math.cos(towards + turn);
        const dy = Math.sin(towards + turn);
        let edge = 3 * tileSize;
        for (const { x, y } of buildings) {
            const ox = x - yard.x;
            const oy = y - yard.y;
            const along = ox * dx + oy * dy;
            // Only what stands on this side, in a lane as wide as the army
            if (Math.hypot(ox, oy) <= BASE_TILES * tileSize && Math.abs(ox * dy - oy * dx) <= 5 * tileSize) edge = Math.max(edge, along);
        }
        for (const beyond of BEYOND) {
            const x = yard.x + dx * (edge + beyond * tileSize);
            const y = yard.y + dy * (edge + beyond * tileSize);
            const tx = Math.floor(x / tileSize);
            const ty = Math.floor(y / tileSize);
            if (!tileMap.inBounds(tx, ty) || !tileMap.isPassable(tx, ty, "tracked")) continue;
            if (homeArea >= 0 && areaAt(tx, ty) !== homeArea) continue;
            let open = 0;
            for (let oy = -ROOM; oy <= ROOM; oy++) {
                for (let ox = -ROOM; ox <= ROOM; ox++) if (tileMap.isPassable(tx + ox, ty + oy, "tracked")) open++;
            }
            let nearest = Infinity;
            for (const at of keepClear) nearest = Math.min(nearest, Math.hypot(at.x - x, at.y - y) / tileSize);
            const isInTheWay = nearest < CLEAR_TILES
                || stripMines.some((site) => tx >= site.x - CLEAR_TILES && tx < site.x + site.width + CLEAR_TILES
                    && ty >= site.y - CLEAR_TILES && ty < site.y + site.height + CLEAR_TILES);
            const score = open - Math.abs(turn) * TURN_COST - beyond * FAR_COST - (isInTheWay ? IN_THE_WAY_COST : 0)
                - Math.max(0, 1 - nearest / IN_CRYSTALS_TILES) * IN_CRYSTALS_COST;
            if (!best || score > best.score) best = { x, y, score };
        }
    }
    return best ? { x: best.x, y: best.y } : { x: yard.x, y: yard.y };
}
