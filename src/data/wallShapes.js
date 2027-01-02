/**
 * How a piece of wall links up with the pieces around it (B06, docs/gameplay/walls-and-gates.md). Every drawing of a wall
 * shows one of these shapes, and the game picks it from what stands next to the piece, so a wall always joins up.
 *
 * Pure, so the drawing scripts use the same list: row `i` of a wall's sheet is `WALL_SHAPES[i]`.
 */

/** The eight ways out of a tile, clockwise from north. Direction `i` is bit `1 << i` of a mask. */
export const WALL_DIRECTIONS = Object.freeze([
    ["N", 0, -1], ["NE", 1, -1], ["E", 1, 0], ["SE", 1, 1], ["S", 0, 1], ["SW", -1, 1], ["W", -1, 0], ["NW", -1, -1]
].map(([id, dx, dy]) => Object.freeze({ id, dx, dy })));

const bit = (direction) => 1 << (direction & 7);
const isDiagonal = (direction) => direction % 2 === 1;
const directionsOf = (mask) => WALL_DIRECTIONS.map((_, i) => i).filter((i) => mask & bit(i));

/** A wall goes the short way round: no diagonal link beside a straight one, which would leave a sliver between them. */
const isPossible = (mask) => directionsOf(mask).every((i) => !isDiagonal(i) || !(mask & (bit(i - 1) | bit(i + 1))));

function kindOf(directions) {
    if (directions.length === 0) return "post";
    if (directions.length === 1) return "end";
    if (directions.length === 3) return "tee";
    if (directions.length > 3) return "cross";
    const turn = (directions[1] - directions[0]) % 8;
    if (turn === 4) return "straight";
    return turn === 2 || turn === 6 ? "corner" : "bend";
}

/**
 * All 47 shapes, in the order of their masks. `links` are the directions the wall leaves in, and `kind` is `straight`
 * (a plain section), `corner` (90 degrees), `bend` (135), `tee`, `cross`, `end`, or `post` for one that stands alone.
 */
export const WALL_SHAPES = Object.freeze(Array.from({ length: 256 }, (_, mask) => mask).filter(isPossible).map((mask) => {
    const directions = directionsOf(mask);
    return Object.freeze({ mask, kind: kindOf(directions), links: Object.freeze(directions.map((i) => WALL_DIRECTIONS[i].id)) });
}));

const INDEX_OF = new Map(WALL_SHAPES.map(({ mask }, index) => [mask, index]));

/** The place of a mask in `WALL_SHAPES`, which is also the row of its picture. */
export const wallShapeIndex = (mask) => INDEX_OF.get(mask) ?? 0;

/** A plain section between two posts. Everything else carries a post. */
export const isStraightWall = (mask) => WALL_SHAPES[wallShapeIndex(mask)].kind === "straight";

/**
 * Which ways a piece links up.
 *
 * @param {(dx: number, dy: number) => boolean} joinsAt whether the tile that lies `dx`, `dy` further holds something to join
 */
export function wallMask(joinsAt) {
    let mask = 0;
    WALL_DIRECTIONS.forEach(({ dx, dy }, i) => {
        if (!isDiagonal(i) && joinsAt(dx, dy)) mask |= bit(i);
    });
    const straight = mask;
    WALL_DIRECTIONS.forEach(({ dx, dy }, i) => {
        if (isDiagonal(i) && !(straight & (bit(i - 1) | bit(i + 1))) && joinsAt(dx, dy)) mask |= bit(i);
    });
    return mask;
}

/** A wall's own drawing with all shapes stands beside its old one-picture drawing: `a-1950-blast-wall-joined`. */
export const joinedSpriteId = (spriteId) => `${spriteId}-joined`;
