import { WALL_DIRECTIONS, WALL_SHAPES, isStraightWall, joinedSpriteId, wallMask, wallShapeIndex } from "../wallShapes.js";

const maskOf = (...names) => wallMask((dx, dy) => WALL_DIRECTIONS.some((way) => names.includes(way.id) && way.dx === dx && way.dy === dy));

test("there are 47 shapes of wall, one for every way its neighbours can stand", () => {
    expect(WALL_SHAPES).toHaveLength(47);
    const seen = new Set();
    for (let bits = 0; bits < 256; bits++) {
        const mask = wallMask((dx, dy) => Boolean(bits >> WALL_DIRECTIONS.findIndex((way) => way.dx === dx && way.dy === dy) & 1));
        const index = wallShapeIndex(mask);
        expect(WALL_SHAPES[index].mask).toBe(mask);
        seen.add(index);
    }
    expect(seen.size).toBe(47);
});

test("a corner, a straight piece, an end and a lone post are four different pictures", () => {
    const kinds = [maskOf("E", "S"), maskOf("E", "W"), maskOf("E"), maskOf()].map((mask) => WALL_SHAPES[wallShapeIndex(mask)].kind);
    expect(kinds).toEqual(["corner", "straight", "end", "post"]);
});

test("a slanted neighbour joins only where no straight one stands beside it", () => {
    expect(wallMask((dx, dy) => (dx === 1 && dy === -1) || (dx === 1 && dy === 0))).toBe(maskOf("E"));
    expect(isStraightWall(maskOf("NE", "SW"))).toBe(true);
    expect(isStraightWall(maskOf("NE", "S"))).toBe(false);
});

test("the joined pictures of a wall have an id of their own", () => {
    expect(joinedSpriteId("a-1950-blast-wall")).toBe("a-1950-blast-wall-joined");
});
