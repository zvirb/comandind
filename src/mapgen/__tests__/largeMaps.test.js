/** Gate tests for LM01: very large maps, 10 seeds per size. */
import fs from "fs";
import path from "path";
import { World } from "../../ecs/World.js";
import { MovementSystem, UnitMovementSystem } from "../../ecs/System.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { MovementComponent, TransformComponent, VelocityComponent } from "../../ecs/Component.js";
import { TileMap } from "../../map/TileMap.js";
import { LARGEST_VEHICLE_WIDTH } from "../../map/growMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { SKIRMISH_BIOMES, createCompetitiveGenerator, getMapSizeForPlayers } from "../index.js";
import { expansionFields } from "../SkirmishTerrain.js";

const { mapSizes } = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../public/assets/data/rules.json"), "utf8")
);
const T = 48;

beforeEach(() => jest.spyOn(console, "log").mockImplementation(() => {}));

const generate = (playerCount, seed, biome = "temperate") => {
    const size = getMapSizeForPlayers(playerCount, mapSizes);
    return createCompetitiveGenerator(playerCount, { ...size, seed, biome }).generateMap({ seed });
};
const tileMap = (map) => TileMap.fromTileGrid(mapDataToTileGrid(map, T));

test("one size per player count, from rules.json", () => {
    const tiles = [1, 2, 3, 4, 5, 6, 8].map((players) => getMapSizeForPlayers(players, mapSizes).width);
    expect(tiles).toEqual([256, 256, 384, 384, 512, 512, 512]);
});

describe.each([[2, 256], [4, 384], [6, 512], [8, 512]])("%i players, %i tiles", (playerCount, tiles) => {
    // Six and eight players share a size: five seeds each
    const seeds = Array.from({ length: tiles === 512 ? 5 : 10 }, (_, i) => 1000 * playerCount + 37 * i);

    test.each(seeds)("seed %i is valid, and the largest vehicle can reach everything", async (seed) => {
        const map = await generate(playerCount, seed, SKIRMISH_BIOMES[seed % 3]);
        expect(map.validation.overall.valid).toBe(true);
        for (const part of ["terrain", "resources", "accessibility", "balance", "stripMines"]) {
            expect(map.validation[part].valid).toBe(true);
        }
        expect([map.metadata.width, map.metadata.height]).toEqual([tiles, tiles]);
        expect(map.startingPositions).toHaveLength(playerCount);

        const width = LARGEST_VEHICLE_WIDTH;
        const layer = new NavMap(tileMap(map)).layer("tracked", width);
        const areaAt = (x, y) => layer.componentOf((y - 1) * tiles + x - 1);
        const main = areaAt(map.startingPositions[0].x, map.startingPositions[0].y);
        expect(main).toBeGreaterThanOrEqual(0);
        const far = tiles - 3;
        const places = [
            ...map.startingPositions, ...map.resources.map((field) => field[Math.floor(field.length / 2)]),
            { x: 2, y: 2 }, { x: far, y: 2 }, { x: 2, y: far }, { x: far, y: far }
        ];
        for (const { x, y } of places) expect({ x, y, area: areaAt(x, y) }).toEqual({ x, y, area: main });
    });
});

test("every player has the same fields at the same distances, the first ones close by", async () => {
    for (const playerCount of [2, 4, 6, 8]) {
        const map = await generate(playerCount, 5);
        const distances = map.startingPositions.map((start) => map.resources
            .map((field) => {
                const { x, y } = field[Math.floor(field.length / 2)];
                return { size: field.length, distance: Math.sqrt((x - start.x) ** 2 + (y - start.y) ** 2) };
            })
            .sort((a, b) => a.distance - b.distance || a.size - b.size));
        for (const list of distances) {
            expect(list[0].distance).toBeGreaterThanOrEqual(13);
            expect(list[0].distance).toBeLessThan(16);
            // M56: the second ring lies 28 to 34 tiles out
            expect(list[2].distance).toBeGreaterThanOrEqual(28);
            expect(list[2].distance).toBeLessThan(35);
            // Starts and fields are rounded to whole tiles
            list.forEach(({ distance }, i) => expect(Math.abs(distance - distances[0][i].distance)).toBeLessThan(3));
        }
    }
});

test("expansion fields never overlap", () => {
    for (const [playerCount, size] of [[2, 256], [4, 384], [6, 512], [8, 512]]) {
        const fields = expansionFields(size, size, playerCount);
        expect(fields.length).toBeGreaterThanOrEqual(playerCount * 4);
        for (const a of fields) {
            for (const b of fields) {
                if (a !== b) expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBeGreaterThan(a.radius + b.radius);
            }
        }
    }
});

test("the ground is the same for all four players", async () => {
    const { terrain, stripMines } = await generate(4, 11);
    const size = terrain.length;
    // Not the mines and the room round them: each player's lie on the same hand, so they turn instead of mirroring
    const atMine = (x, y) => stripMines.some((site) => x >= site.x - 5 && x < site.x + site.width + 5
        && y >= site.y - 5 && y < site.y + site.height + 5);
    let different = 0;
    for (let y = 1; y < size; y++) {
        for (let x = 1; x < size; x++) {
            if (terrain[y][x] !== terrain[size - y][x] && !atMine(x, y) && !atMine(x, size - y)) different++;
        }
    }
    expect(different / (size * size)).toBeLessThan(0.005);
});

test("a wide vehicle drives from one corner of a 512x512 map to the other", async () => {
    const map = tileMap(await generate(8, 21));
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, map));
    world.addSystem(new UnitMovementSystem(world));
    const entity = world.createEntity();
    const position = new TransformComponent(2.5 * T, 2.5 * T);
    const movement = new MovementComponent();
    Object.assign(movement, { speed: 1200, navWidth: 3 });
    for (const component of [position, new VelocityComponent(0, 0, 1200), movement]) entity.addComponent(component);
    world.refreshEntity(entity);
    movement.setTarget(509.5 * T, 509.5 * T);
    for (let tick = 0; tick < 1200 && movement.isMoving; tick++) {
        world.update(1 / 15);
        for (const side of [-1, 1]) {
            const { tx, ty } = map.worldToTile(position.x + side * 1.4 * T, position.y + side * 1.4 * T);
            expect(map.isPassable(tx, ty, "tracked")).toBe(true);
        }
    }
    expect(map.worldToTile(position.x, position.y)).toEqual({ tx: 509, ty: 509 });
});

test("progress rises from 0 to 1", async () => {
    const generator = createCompetitiveGenerator(2, { seed: 3 });
    const seen = [];
    generator.onProgress = (done) => seen.push(done);
    await generator.generateMap({ seed: 3 });
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen[0]).toBeLessThan(0.05);
    expect(seen[seen.length - 1]).toBe(1);
});
