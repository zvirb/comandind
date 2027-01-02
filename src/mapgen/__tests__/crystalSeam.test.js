/** Gate tests for M93: crystal fields are seams, no two alike, and as fair as the even fields were. */
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { MapEditorModel } from "../../editor/MapEditorModel.js";
import { START_CRYSTAL_CLEAR_RADIUS } from "../ResourcePlacer.js";
import { createCompetitiveGenerator } from "../index.js";
import { growSeam, roundness, seamAmounts, shapeKey, strikeAt, wayToField } from "../crystalSeam.js";
import { openWaysThroughWoods } from "../wayThroughWoods.js";

const diamond = (radius) => {
    const tiles = [];
    for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) if (Math.abs(x) + Math.abs(y) <= radius) tiles.push({ x, y });
    return tiles;
};
const sumOf = (tiles) => tiles.reduce((all, { size }) => all + size, 0);

beforeEach(() => jest.spyOn(console, "log").mockImplementation(() => {}));

test("the measure tells blocks from cracks", () => {
    expect(roundness(diamond(3))).toBeGreaterThan(0.9);
    expect(roundness([0, 1, 2].flatMap((x) => [0, 1, 2].map((y) => ({ x, y }))))).toBeGreaterThan(0.9);
    expect(shapeKey([{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }])).toBe(shapeKey([{ x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }]));
});

test("a seam is the same for the same seed, worth what was asked for, and has crystals of all sizes", () => {
    const at = { x: 60, y: 60, total: 25, reach: 8 };
    expect(growSeam({ ...at, seed: 4 })).toEqual(growSeam({ ...at, seed: 4 }));
    expect(growSeam({ ...at, seed: 4 })).not.toEqual(growSeam({ ...at, seed: 5 }));
    for (let seed = 1; seed <= 30; seed++) {
        const seam = growSeam({ ...at, seed });
        expect(Math.abs(sumOf(seam) - 25)).toBeLessThan(0.6);
        expect(seamAmounts(seam, 25, 100).reduce((a, b) => a + b, 0)).toBe(2500);
        expect(Math.min(...seam.map(({ size }) => size))).toBeLessThan(0.5);
        expect(Math.max(...seam.map(({ size }) => size))).toBeGreaterThan(0.8);
        expect(roundness(seam)).toBeLessThan(0.75);
        for (const { x, y } of seam) expect((x - 60) ** 2 + (y - 60) ** 2).toBeLessThanOrEqual(65);
    }
});

test("cracks near each other point the same way", () => {
    for (let seed = 1; seed <= 20; seed++) {
        const a = strikeAt(seed, 100, 100);
        const b = strikeAt(seed, 118, 96);
        expect(Math.abs(a.x * b.x + a.y * b.y)).toBeGreaterThan(0.9);
    }
});

test("a seam stays on ground where it may grow, and there is none without room", () => {
    const canGrow = (x, y) => x > 58 && y < 70;
    const seam = growSeam({ seed: 2, x: 62, y: 62, total: 25, reach: 8, canGrow });
    expect(seam.every(({ x, y }) => canGrow(x, y))).toBe(true);
    expect(growSeam({ seed: 2, x: 62, y: 62, total: 25, reach: 8, canGrow: (x, y) => x === 62 && y > 50 })).toBeNull();
});

test("10 maps: no two fields alike, also turned and mirrored, none a block, each worth and as far as before", async () => {
    const shapes = new Map();
    for (let seed = 1; seed <= 10; seed++) {
        const generator = createCompetitiveGenerator(2, { width: 256, height: 256, seed, layout: "natural", maxGenerationAttempts: 1 });
        const map = await generator.generateMap({ seed });
        const layer = new NavMap(TileMap.fromTileGrid(mapDataToTileGrid(map, 48))).layer("tracked", 2);
        const areaAt = (x, y) => layer.componentOf(y * 256 + x);
        const home = areaAt(map.startingPositions[0].x, map.startingPositions[0].y);
        map.resources.forEach((field, i) => {
            const key = shapeKey(field);
            expect(shapes.get(key)).toBeUndefined();
            shapes.set(key, `${seed}/${i}`);
            expect(roundness(field)).toBeLessThan(0.85);
            const full = field[0].type === "blue" ? 300 : 100;
            expect(field.reduce((all, { amount }) => all + amount, 0) % full).toBe(0);
            for (const { x, y } of field) {
                expect([-2, -1, 0, 1].some((dy) => [-2, -1, 0, 1].some((dx) => areaAt(x + dx, y + dy) === home))).toBe(true);
                for (const start of map.startingPositions) expect(Math.hypot(x - start.x, y - start.y)).toBeGreaterThanOrEqual(START_CRYSTAL_CLEAR_RADIUS);
            }
        });
        // The first field of each start: as much, and as far to drive, as the even one of 25 tiles at 14 tiles
        map.startingPositions.forEach((start, i) => {
            const way = wayToField(map.resources[i].map((tile) => ({ ...tile, size: tile.amount })), start);
            expect(way).toBeGreaterThan(14.15 * 0.95);
            expect(way).toBeLessThan(14.15 * 1.05);
        });
    }
});

test("a field that woods close in gets a way out, one behind water does not", () => {
    const row = (y) => Array.from({ length: 30 }, (_, x) => {
        if (x >= 24) return x === 24 ? "water-1" : "sand-1";
        return x > 9 && x < 20 && !(x > 12 && x < 17 && y > 12 && y < 17) ? "tree-1" : "dirt-1";
    });
    const terrain = Array.from({ length: 30 }, (_, y) => row(y));
    const inWoods = [{ x: 14, y: 14 }];
    const overWater = [{ x: 27, y: 14 }];
    expect(openWaysThroughWoods(terrain, [inWoods, overWater], [{ x: 4, y: 14 }])).toEqual([overWater]);
    expect(terrain[14].slice(1, 15).every((tile) => tile === "dirt-1")).toBe(true);
    expect(terrain.flat().filter((tile) => tile === "water-1")).toHaveLength(30);
});

test("the map editor's brush draws a seam, not over water", () => {
    const model = new MapEditorModel({ width: 48, height: 48 });
    for (let y = 0; y < 48; y++) model.tileMap.setTerrain(20, y, TERRAIN.WATER);
    expect(model.paintAt(28, 24, { tool: "seam-green", brushSize: 3 })).toBe(true);
    const seam = [...model.resources.values()];
    expect(seam.reduce((all, { amount }) => all + amount, 0)).toBe(25 * 120);
    expect(roundness(seam)).toBeLessThan(0.75);
    expect(seam.every(({ x, y }) => x > 20 && model.tileMap.getTerrain(x, y) === TERRAIN.CRYSTAL)).toBe(true);
    expect(model.paintAt(20, 24, { tool: "seam-blue", brushSize: 5 }) && model.tileMap.getTerrain(20, 24) !== TERRAIN.WATER).toBe(false);
});
