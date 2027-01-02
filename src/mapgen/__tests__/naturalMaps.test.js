/**
 * Gate tests for M41: land without a mirror, and starts that are fair because
 * they are measured. Six maps per player count are made here; all 200 with
 * `MAP_SEEDS=200 npx jest naturalMaps`.
 */
import { LARGEST_VEHICLE_WIDTH } from "../../map/growMap.js";
import { TileMap } from "../../map/TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { FAIRNESS_LIMIT_PCT } from "../mapFairness.js";
import { SKIRMISH_BIOMES, createCompetitiveGenerator, measureMapFairness } from "../index.js";

const SEEDS = Number(process.env.MAP_SEEDS || 6);

beforeEach(() => jest.spyOn(console, "log").mockImplementation(() => {}));

const generate = (players, tiles, seed, options = {}) => createCompetitiveGenerator(players, {
    width: tiles, height: tiles, seed, layout: "natural", ...options
}).generateMap({ seed });
const startsOf = (map) => map.startingPositions.map(({ x, y }) => `${x},${y}`).join(" ");

describe.each([[2, 256], [3, 384], [4, 384]])("%i players on %i tiles", (players, tiles) => {
    test(`on ${SEEDS} maps the starts differ by 10% at most, and the largest vehicle reaches every seam and field`, async () => {
        for (let seed = 1; seed <= SEEDS; seed++) {
            const map = await generate(players, tiles, seed, { biome: SKIRMISH_BIOMES[seed % SKIRMISH_BIOMES.length] });
            expect(map.metadata.layout).toBe("natural");
            expect(map.startingPositions).toHaveLength(players);
            expect(map.validation.overall.valid).toBe(true);
            expect({ seed, connected: map.fairness.connected }).toEqual({ seed, connected: true });
            for (const [figure, pct] of Object.entries(map.fairness.spreads)) {
                expect({ seed, figure, within: pct <= FAIRNESS_LIMIT_PCT }).toEqual({ seed, figure, within: true });
            }
            for (const start of map.fairness.starts) {
                for (const figure of ["firstSeams", "metal40", "metal80", "crystal40", "crystal80", "ground", "waysIn"]) {
                    expect(start[figure]).toBeGreaterThan(0);
                }
            }

            // The same by the game's own way finding, with the pits dug
            const layer = new NavMap(TileMap.fromTileGrid(mapDataToTileGrid(map, 48))).layer("tracked", LARGEST_VEHICLE_WIDTH);
            const areaAt = ({ x, y }) => layer.componentOf((y - 1) * tiles + x - 1);
            const main = areaAt(map.startingPositions[0]);
            expect(main).toBeGreaterThanOrEqual(0);
            for (const start of map.startingPositions) expect(areaAt(start)).toBe(main);
            for (const field of map.resources) expect({ seed, area: areaAt(field[Math.floor(field.length / 2)]) }).toEqual({ seed, area: main });
            for (const site of map.stripMines) {
                expect({ seed, id: site.id, reached: site.seamTiles.some((tile) => areaAt(tile) === main) }).toEqual({ seed, id: site.id, reached: true });
            }
        }
    }, 30000 + SEEDS * 8000);
});

test("the same seed gives the same map, and every seed puts the starts elsewhere", async () => {
    const [a, b] = [await generate(2, 192, 11), await generate(2, 192, 11)];
    for (const part of ["terrain", "startingPositions", "stripMines", "resources", "terrainHeight", "rampAxes"]) expect(b[part]).toEqual(a[part]);

    const places = new Set();
    const sides = new Set();
    for (let seed = 1; seed <= 8; seed++) {
        const map = await generate(2, 192, seed);
        places.add(startsOf(map));
        const { x, y } = map.startingPositions[0];
        sides.add(`${x > 96 ? "east" : "west"}${y > 96 ? "south" : "north"}`);
    }
    expect(places.size).toBe(8);
    expect(sides.size).toBeGreaterThanOrEqual(3);
});

test("the land has no mirror, water comes in rivers and lakes, and a road leads from start to start", async () => {
    const tiles = 256;
    const { terrain, startingPositions } = await generate(2, tiles, 7);
    const kind = (x, y) => terrain[y][x].split("-")[0];
    let same = 0;
    let water = 0;
    for (let y = 0; y < tiles; y++) {
        for (let x = 0; x < tiles; x++) {
            if (kind(x, y) !== "water") continue;
            water++;
            if (kind(tiles - 1 - x, y) === "water" || kind(x, tiles - 1 - y) === "water") same++;
        }
    }
    expect(water).toBeGreaterThan(1000);
    expect(same / water).toBeLessThan(0.4);

    // Along the road, over bridges, within the cleared ground of the two headquarters
    const road = (x, y) => ["road", "bridge"].includes(kind(x, y))
        || startingPositions.some((s) => (x - s.x) ** 2 + (y - s.y) ** 2 < 30);
    const [from, to] = startingPositions;
    const seen = new Set([from.y * tiles + from.x]);
    for (const i of seen) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const x = (i % tiles) + dx;
            const y = Math.floor(i / tiles) + dy;
            if (x >= 0 && y >= 0 && x < tiles && y < tiles && road(x, y)) seen.add(y * tiles + x);
        }
    }
    expect(seen.has(to.y * tiles + to.x)).toBe(true);
});

test("the mirrored land stays as it was, and sea maps and small maps still use it", async () => {
    const plain = await createCompetitiveGenerator(2, { width: 192, height: 192, seed: 3 }).generateMap({ seed: 3 });
    const mirrored = await generate(2, 192, 3, { layout: "mirrored" });
    expect(mirrored.terrain).toEqual(plain.terrain);
    expect(mirrored.metadata.layout).toBe("mirrored");
    expect((await generate(2, 64, 3)).metadata.layout).toBe("mirrored");
    expect((await generate(2, 192, 3, { waterMode: "coast" })).metadata.layout).toBe("mirrored");
});

test("the measure sees an unfair map", async () => {
    const map = await generate(2, 192, 4);
    expect(measureMapFairness(map).fair).toBe(true);
    const [first] = map.startingPositions;

    const poor = { ...map, stripMines: map.stripMines.filter((site) => site.id !== "steel-p0") };
    expect(measureMapFairness(poor)).toMatchObject({ fair: false });
    expect(measureMapFairness(poor).spreads.metal40).toBeGreaterThan(10);

    const island = { ...map, terrain: map.terrain.map((row, y) => row.map((tile, x) => {
        const d = (x - first.x) ** 2 + (y - first.y) ** 2;
        return d > 30 ** 2 && d < 34 ** 2 ? "water-1" : tile;
    })) };
    expect(measureMapFairness(island)).toMatchObject({ connected: false, fair: false });
});
