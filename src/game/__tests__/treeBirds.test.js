/**
 * @jest-environment node
 */
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { EMPTY_MS, birdsIn, createTreeBirds, disturbBirds, placeOfFlock, seesBirdsAt, settleBirds } from "../treeBirds.js";

const wood = () => new TileMap({ width: 48, height: 48, tileSize: 48, biome: "temperate", defaultTerrain: TERRAIN.TREES });
const all = (state, map) => {
    const found = [];
    for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if (birdsIn(state, map, x, y)) found.push({ x, y, ...birdsIn(state, map, x, y) });
    return found;
};

describe("M34: birds in the trees", () => {
    test("the match seed alone says which trees have them", () => {
        const map = wood();
        const birds = all(createTreeBirds(7), map);
        expect(all(createTreeBirds(7), map)).toEqual(birds);
        expect(all(createTreeBirds(8), map)).not.toEqual(birds);
        expect(birds.length / 48 ** 2).toBeGreaterThan(0.06);
        expect(birds.length / 48 ** 2).toBeLessThan(0.18);
        expect(birds.every(({ count, big }) => (big ? count === 1 : count >= 3 && count <= 12))).toBe(true);
        expect(birds.some(({ big }) => big)).toBe(true);
    });

    test("a burnt tree has none until it is green again, and a felled one none at all", () => {
        const map = wood();
        const state = createTreeBirds(7);
        const [{ x, y }] = all(state, map);
        map.ground.setBurnt(x, y, 200);
        expect(birdsIn(state, map, x, y)).toBeNull();
        map.ground.setBurnt(x, y, 0);
        expect(birdsIn(state, map, x, y)).not.toBeNull();
        map.setTerrain(x, y, TERRAIN.GROUND);
        expect(birdsIn(state, map, x, y)).toBeNull();
    });

    test("they circle, settle in other trees, and the wood stays empty for 90 seconds", () => {
        const map = wood();
        const state = createTreeBirds(7);
        const tree = all(state, map).find(({ x, y }) => Math.hypot(x - 24, y - 24) < 8);
        const near = { x: tree.x + 0.5, y: tree.y + 0.5, reach: 2 };
        const [flock] = disturbBirds(state, map, near, 1000);
        expect(flock).toMatchObject({ x: tree.x, y: tree.y, count: tree.count });
        expect(Math.hypot(flock.toX - flock.x, flock.toY - flock.y)).toBeGreaterThan(8);
        expect(map.getTerrain(flock.toX, flock.toY)).toBe(TERRAIN.TREES);
        expect(placeOfFlock(flock, 1000).lift).toBe(0);
        expect(placeOfFlock(flock, 3000).lift).toBeGreaterThan(1);
        const end = placeOfFlock(flock, flock.until);
        expect(Math.hypot(end.x - flock.toX - 0.5, end.y - flock.toY - 0.5)).toBeLessThan(0.1);

        expect(disturbBirds(state, map, near, 1000 + EMPTY_MS - 1)).toEqual([]);
        settleBirds(state, 1000 + EMPTY_MS);
        expect(state).toMatchObject({ flocks: [], empty: [] });
        expect(disturbBirds(state, map, near, 1000 + EMPTY_MS)).toHaveLength(1);
    });

    test("a flock never jumps from one picture to the next", () => {
        const map = wood();
        const state = createTreeBirds(7);
        const flocks = all(state, map).slice(20, 60).flatMap(({ x, y }) => disturbBirds(state, map, { x: x + 0.5, y: y + 0.5, reach: 1 }, 0));
        expect(flocks.length).toBeGreaterThan(5);
        for (const flock of flocks) {
            let before = placeOfFlock(flock, 0);
            for (let now = 50; now <= flock.until; now += 50) {
                const at = placeOfFlock(flock, now);
                expect(Math.hypot(at.x - before.x, at.y - before.y)).toBeLessThan(0.4);
                before = at;
            }
        }
    });

    test("they are seen from six tiles further than the ground below, by each side for itself", () => {
        const grid = new VisibilityGrid(48, 48);
        grid.addSource("guard", "factionA", 20, 20, 4);
        expect(grid.isTileVisible("factionA", 30, 20)).toBe(false);
        expect(seesBirdsAt(grid, ["factionA"], 30, 20)).toBe(true);
        expect(seesBirdsAt(grid, ["factionA"], 32, 20)).toBe(false);
        expect(seesBirdsAt(grid, ["factionB"], 20, 20)).toBe(false);
    });
});
