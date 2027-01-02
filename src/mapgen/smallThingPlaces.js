/**
 * Where the small things of a town stand (M102): gardens with fences in front of the homes, lamps along the streets, and
 * stalls, benches and the rest around the square. All towns of a match get them from the seed, so that every computer
 * puts them in the same places.
 */
import { createSeededRng } from "../core/seededRandom.js";

/** How long one panel of a fence is, in tiles. Four of them go along the front of a garden, whose plot is 3 tiles wide. */
export const PANEL = 0.75;
/** How near two things may stand that don't belong to one fence. */
const ROOM = 0.55;
const GARDEN_DEPTH = 0.95; // stays on the row of tiles right in front of the house
/** How a corner piece is turned: the two ways its fence runs. */
const CORNER = { left: 1, right: 2 }; // north and east, north and west
const GARDEN_THINGS = ["washing-line", "shed", "bicycle", "barrel", "bench", "crate", "water-trough"];
const SQUARE_THINGS = [
    ["market-stall", -2.1, 2.3, 0], ["market-stall", -0.8, 2.3, 0], ["market-stall", 0.6, 2.3, 0], ["cart", 2.0, 2.4, 0],
    ["bench", -1.6, -1.7, 0], ["bench", 1.4, -1.7, 0], ["cafe-table", -3.0, 1.9, 0], ["cafe-table", -3.0, 2.9, 1],
    ["letter-box", 2.8, 1.8, 0], ["hydrant", 2.8, -1.7, 0], ["dustbin", -2.4, -1.6, 0], ["dustbin", 3.3, 2.5, 0], ["crate", -1.4, 3.1, 0]
];
const LAMP_EVERY = 4;
const STREET_REACH = 11;

const round = (value) => Math.round(value * 100) / 100;

/**
 * The fences in front of a town's homes, as `{ home, row, left, right, front, pieces }`. Homes side by side form a row:
 * their fences are of one kind, run on one line and share the piece between two gardens. Every piece ends where the next
 * one begins, and a garden's corners are pieces of their own.
 */
export function layGardens(homes) {
    const rows = new Map(); // by the home it starts with
    const startOf = (home) => {
        const before = homes.find((other) => other !== home && other.y === home.y && other.x < home.x && other.x + plotWidth(other) === home.x);
        return before ? startOf(before) : home;
    };
    for (const home of homes) {
        const start = startOf(home);
        rows.set(start, [...(rows.get(start) ?? []), home]);
    }
    return homes.map((home) => {
        const row = startOf(home);
        const left = home.x;
        const right = home.x + plotWidth(home);
        const front = Math.max(...rows.get(row).map(({ y, h }) => y + h)) + GARDEN_DEPTH;
        const pieces = [];
        for (const [x, corner, isBesideHouse] of [[left, CORNER.left, false], [right, CORNER.right, right > home.x + home.w]]) {
            pieces.push(["fence-corner", x, front, corner]);
            // Up to the front of the house, or along its side where there is ground beside it
            const count = Math.ceil((front - home.y - home.h) / PANEL - 0.5 - 1e-6) + Number(isBesideHouse);
            for (let i = 1; i <= count; i++) pieces.push(["fence", x, front - i * PANEL, 1]);
        }
        const gate = (left + right) / 2;
        for (let x = left + PANEL; x < right - PANEL / 2; x += PANEL) pieces.push([Math.abs(x - gate) < PANEL / 2 ? "gate" : "fence", x, front, 0]);
        return { home, row, left, right, front, pieces };
    });
}

/** A plot is 3 tiles wide, or more for a wide house: a whole, even number of panels, so that the gate is in the middle. */
function plotWidth({ w }) {
    return Math.max(2, Math.ceil(w / (2 * PANEL))) * 2 * PANEL;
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
        if (!isPanel && !isFree(Math.floor(x), Math.floor(y))) return false;
        if (!isPanel && taken.some((other) => Math.hypot(other.x - x, other.y - y) < ROOM)) return false;
        taken.push({ x, y });
        places.push([type, round(x), round(y), facing, town.id, look]);
        return true;
    };
    // A piece that runs away from the street stands on the line between two tiles, and may touch a house on one side of it
    const hasRoom = ([, x, y, facing]) => (facing === 0 ? [x] : [x - 0.1, x + 0.1]).some((side) => isFree(Math.floor(side), Math.floor(y)));
    const looks = new Map();
    const fenced = new Set(); // where a piece stands already, which the neighbour shares
    const gardens = layGardens((town.layout?.buildings ?? []).filter(({ category }) => category === "homes"));
    // A fence with a hole in it looks broken, so a garden without room for all of it has none
    const lastWithRoom = gardens.findLast(({ pieces }) => pieces.every(hasRoom));
    for (const garden of gardens) {
        const { row, left, right, front, pieces } = garden;
        if (!looks.has(row)) looks.set(row, random.nextInt(0, 2));
        const thing = random.pick(GARDEN_THINGS);
        const isLeft = random.chance(0.5);
        // Not everybody has a fence, but somebody in every town
        if (random.chance(0.2) && (garden !== lastWithRoom || fenced.size > 0)) continue;
        if (pieces.every(hasRoom)) {
            for (const [type, x, y, facing] of pieces) {
                const key = `${round(x)},${round(y)},${facing}`;
                if (fenced.has(key)) continue;
                fenced.add(key);
                // What stands on a building's tile is gone when the building goes up, so it keeps to the free side of the line
                const isOnFreeSide = facing === 0 || isFree(Math.floor(x), Math.floor(y));
                put(type, isOnFreeSide ? x : x - 0.02, y, facing, looks.get(row), true);
            }
        }
        put(thing, isLeft ? left + 0.6 : right - 0.6, front - 0.5, 0, 0);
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
