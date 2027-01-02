/**
 * Birds that sit in some trees and fly up when somebody walks by or shoots
 * (M34). Which trees have them follows from the match seed alone. The state is
 * plain data in tiles, lies on the match and is saved with it.
 */
import { TERRAIN } from "../map/TileMap.js";
import { BURN_GREY_ASH_MIN } from "../map/shelledAndBurntGround.js";
import { tileRandom } from "../rendering/terrainVariety.js";

/** How near, in tiles, a soldier or vehicle and a shot or blast wake them. */
export const STEP_REACH = 2;
export const SHOT_REACH = 8;
/** Birds in the air are seen from this many tiles further than the troops below. */
export const SEEN_FURTHER_TILES = 6;
/** How long a wood stays empty, and how far around the tree they left. */
export const EMPTY_MS = 90000;
const EMPTY_TILES = 6;

const SHARE_OF_TREES = 0.12;
const RISE_MS = 900;
const CIRCLE_MS = 5000;
const TILES_PER_SECOND = 3.5;
const AWAY_TILES = [9, 17];
const SALT = 340;

export const createTreeBirds = (seed) => ({ seed, nextId: 1, checkedAt: 0, shift: [0, 0], flocks: [], empty: [] });

/** The birds in the tree on a tile, as `{ count, big }`, or null. */
export function birdsIn(state, map, x, y) {
    if (!map.inBounds(x, y) || map.getTerrain(x, y) !== TERRAIN.TREES) return null;
    const random = (n) => tileRandom(x - state.shift[0], y - state.shift[1], SALT + n, state.seed);
    if (random(0) >= SHARE_OF_TREES || (map.ground?.getBurnt(x, y) ?? 0) >= BURN_GREY_ASH_MIN) return null;
    return random(1) < 0.1 ? { count: 1, big: true } : { count: 3 + Math.floor(random(2) * 10), big: false };
}

const isEmpty = (state, x, y, now) => state.empty.some((e) => e.until > now && Math.hypot(e.x - x, e.y - y) <= EMPTY_TILES);

/** Trees further away for them to settle in, or a place to fly off to. */
function placeToSettle(state, map, x, y, now) {
    const random = (n) => tileRandom(x - state.shift[0], y - state.shift[1], SALT + 10 + n, state.seed + state.nextId);
    let away = null;
    for (let i = 0; i < 24; i++) {
        const angle = random(i * 2) * Math.PI * 2;
        const far = AWAY_TILES[0] + random(i * 2 + 1) * (AWAY_TILES[1] - AWAY_TILES[0]);
        const to = { x: Math.round(x + Math.cos(angle) * far), y: Math.round(y + Math.sin(angle) * far) };
        away ??= to;
        if (map.inBounds(to.x, to.y) && map.getTerrain(to.x, to.y) === TERRAIN.TREES && !isEmpty(state, to.x, to.y, now)) return to;
    }
    return away;
}

/** Lets the birds near a place fly up. Returns the flocks that did, nearest tree first. */
export function disturbBirds(state, map, { x, y, reach }, now) {
    const trees = [];
    for (let ty = Math.floor(y - reach); ty <= y + reach; ty++) {
        for (let tx = Math.floor(x - reach); tx <= x + reach; tx++) {
            const far = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
            if (far > reach || !map.inBounds(tx, ty) || map.getTerrain(tx, ty) !== TERRAIN.TREES) continue;
            const birds = birdsIn(state, map, tx, ty);
            if (birds) trees.push({ tx, ty, far, birds });
        }
    }
    trees.sort((a, b) => a.far - b.far || a.ty - b.ty || a.tx - b.tx);
    const up = [];
    for (const { tx, ty, birds } of trees) {
        if (isEmpty(state, tx, ty, now)) continue;
        const to = placeToSettle(state, map, tx, ty, now);
        const flight = Math.hypot(to.x - tx, to.y - ty) / TILES_PER_SECOND;
        const flock = { id: state.nextId++, x: tx, y: ty, toX: to.x, toY: to.y, ...birds, from: now, until: now + CIRCLE_MS + Math.round(flight * 1000) };
        state.flocks.push(flock);
        state.empty.push({ x: tx, y: ty, until: now + EMPTY_MS });
        up.push(flock);
    }
    return up;
}

/** Forgets flocks that have settled and woods where birds sit again. */
export function settleBirds(state, now) {
    if (state.flocks.some((f) => f.until <= now)) state.flocks = state.flocks.filter((f) => f.until > now);
    if (state.empty.some((e) => e.until <= now)) state.empty = state.empty.filter((e) => e.until > now);
}

/** Where the middle of a flock is, as `{ x, y, lift, spread, heading }` in tiles. `lift` is the height above the ground. */
export function placeOfFlock(flock, now) {
    const since = Math.max(0, now - flock.from);
    const rise = Math.min(1, since / RISE_MS);
    const turn = (flock.id % 2 ? 1 : -1) * (since / 1000) * 1.7 + flock.id;
    const circle = Math.min(1, since / (RISE_MS * 2)) * 1.6;
    const at = { x: flock.x + 0.5 + Math.cos(turn) * circle, y: flock.y + 0.5 + Math.sin(turn) * circle };
    const heading = turn + (flock.id % 2 ? Math.PI / 2 : -Math.PI / 2);
    if (since <= CIRCLE_MS) return { ...at, lift: rise * 2.2, spread: 0.3 + rise * 0.7, heading };
    const leave = { x: flock.x + 0.5, y: flock.y + 0.5 };
    const part = Math.min(1, (since - CIRCLE_MS) / Math.max(1, flock.until - flock.from - CIRCLE_MS));
    // The circle opens into the way to the other trees within its first part
    const straight = Math.min(1, part * 4);
    const along = { x: leave.x + (flock.toX + 0.5 - leave.x) * part, y: leave.y + (flock.toY + 0.5 - leave.y) * part };
    return {
        x: along.x + (at.x - leave.x) * (1 - straight),
        y: along.y + (at.y - leave.y) * (1 - straight),
        lift: 2.2 * Math.min(1, (1 - part) * 5),
        spread: 1,
        heading: straight < 0.5 ? heading : Math.atan2(flock.toY - flock.y, flock.toX - flock.x)
    };
}

const AROUND = [];
for (let y = -SEEN_FURTHER_TILES; y <= SEEN_FURTHER_TILES; y++) {
    for (let x = -SEEN_FURTHER_TILES; x <= SEEN_FURTHER_TILES; x++) {
        if (Math.hypot(x, y) <= SEEN_FURTHER_TILES) AROUND.push([x, y]);
    }
}
AROUND.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** Whether a side sees birds above a tile: it sees ground that is at most 6 tiles away. People and computer players share this rule. */
export function seesBirdsAt(grid, sides, x, y) {
    const [tx, ty] = [Math.floor(x), Math.floor(y)];
    return AROUND.some(([dx, dy]) => sides.some((side) => grid.isTileVisible(side, tx + dx, ty + dy)));
}
