/**
 * Where the small things of a town stand (M102): gardens with fences in front of the homes, lamps along the streets, and
 * stalls, benches and the rest around the square. All towns of a match get them from the seed, so that every computer
 * puts them in the same places.
 */
import { createSeededRng } from "../core/seededRandom.js";

/** How long one panel of a fence is drawn, in tiles. */
export const PANEL = 0.69;
/** How near two things may stand that don't belong to one fence. */
const ROOM = 0.55;
const GARDEN_DEPTH = 1.05;
const GARDEN_THINGS = ["washing-line", "shed", "bicycle", "barrel", "bench", "crate", "water-trough"];
const SQUARE_THINGS = [
    ["market-stall", -2.1, 2.3, 0], ["market-stall", -0.8, 2.3, 0], ["market-stall", 0.6, 2.3, 0], ["cart", 2.0, 2.4, 0],
    ["bench", -1.6, -1.7, 0], ["bench", 1.4, -1.7, 0], ["cafe-table", -3.0, 1.9, 0], ["cafe-table", -3.0, 2.9, 1],
    ["letter-box", 2.8, 1.8, 0], ["hydrant", 2.8, -1.7, 0], ["dustbin", -2.4, -1.6, 0], ["dustbin", 3.3, 2.5, 0], ["crate", -1.4, 3.1, 0]
];
const LAMP_EVERY = 4;
const STREET_REACH = 11;

const round = (value) => Math.round(value * 100) / 100;

/** Panels from one corner to another, as `[x, y]` of their middles. */
function panelsBetween(ax, ay, bx, by) {
    const count = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / PANEL));
    return Array.from({ length: count }, (_, i) => [ax + (bx - ax) * (i + 0.5) / count, ay + (by - ay) * (i + 0.5) / count]);
}

/**
 * @param {{town: object, seed: number, isFree: (tx: number, ty: number) => boolean}} options - `isFree` says whether a
 * tile is dry, flat ground without a building or trees
 * @returns {Array[]} places as in map/smallThings.js
 */
export function placeTownThings({ town, seed = 1, isFree = () => true }) {
    const random = createSeededRng((Math.trunc(seed) ^ Math.imul(Math.round(town.x), 73856093) ^ Math.imul(Math.round(town.y), 19349663)) >>> 0);
    const places = [];
    const taken = [];
    const put = (type, x, y, facing, look, isPanel = false) => {
        if (!isFree(Math.floor(x), Math.floor(y))) return false;
        if (!isPanel && taken.some((other) => Math.hypot(other.x - x, other.y - y) < ROOM)) return false;
        taken.push({ x, y });
        places.push([type, round(x), round(y), facing, town.id, look]);
        return true;
    };
    for (const home of (town.layout?.buildings ?? []).filter(({ category }) => category === "homes")) {
        const look = random.nextInt(0, 2);
        const thing = random.pick(GARDEN_THINGS);
        const isLeft = random.chance(0.5);
        if (random.chance(0.2)) continue; // not everybody has a fence
        const side = Math.min(0.55, Math.max(0.1, (2.9 - home.w) / 2));
        const [left, right] = [home.x - side, home.x + home.w + side];
        const back = home.y + home.h - 0.35;
        const front = home.y + home.h + GARDEN_DEPTH;
        const gate = (left + right) / 2;
        for (const x of [left, right]) for (const [px, py] of panelsBetween(x, back, x, front)) put("fence", px, py, 1, look, true);
        for (const [from, to] of [[left, gate - PANEL / 2], [gate + PANEL / 2, right]]) {
            for (const [px, py] of panelsBetween(from, front, to, front)) put("fence", px, py, 0, look, true);
        }
        put("gate", gate, front, 0, look, true);
        put(thing, isLeft ? left + 0.5 : right - 0.5, front - 0.5, 0, 0);
    }
    const { x: cx, y: cy } = town.layout?.center ?? town;
    const [mx, my] = [cx + 0.5, cy + 0.5];
    for (const [type, dx, dy, facing] of SQUARE_THINGS) if (random.chance(0.85)) put(type, mx + dx, my + dy, facing, 0);
    for (let at = -STREET_REACH + 1, i = 0; at <= STREET_REACH; at += LAMP_EVERY, i++) {
        const side = i % 2 === 0 ? -1.75 : 1.75;
        put("lamp-post", mx + at, my + side, side < 0 ? 3 : 1, 0);
        put("lamp-post", mx + side, my + at, side < 0 ? 0 : 2, 0);
    }
    for (const [dx, dy] of [[STREET_REACH, 2], [-STREET_REACH, -2], [-2, STREET_REACH], [2, -STREET_REACH]]) put("signpost", mx + dx, my + dy, 0, 0);
    return places;
}

export const placeSmallThings = ({ towns, seed, isFree }) => towns.flatMap((town) => placeTownThings({ town, seed, isFree }));
