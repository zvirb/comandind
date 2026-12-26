/**
 * Unit tests for M01: TileMap model, terrain types, elevation/cliffs,
 * passability per movement class, occupancy layers, buildability, and
 * deterministic serialization/hashing.
 */
import {
    BIOMES,
    DEFAULT_TILE_SIZE,
    MOVEMENT_CLASSES,
    TERRAIN,
    TILE_FLAGS,
    TileMap
} from "../index.js";

describe("TileMap construction and coordinates (M01)", () => {
    test("initializes defaults per DS15 (48 px tileSize, temperate biome)", () => {
        const map = new TileMap({ width: 10, height: 8 });
        expect(map.width).toBe(10);
        expect(map.height).toBe(8);
        expect(map.tileSize).toBe(DEFAULT_TILE_SIZE);
        expect(map.tileSize).toBe(48);
        expect(map.biome).toBe("temperate");
        expect(map.getTerrain(0, 0)).toBe(TERRAIN.GROUND);
        expect(map.getElevation(0, 0)).toBe(0);
    });

    test("converts between world coordinates and tile indices accurately", () => {
        const map = new TileMap({ width: 10, height: 10, tileSize: 48 });
        expect(map.worldToTile(0, 0)).toEqual({ tx: 0, ty: 0 });
        expect(map.worldToTile(47.9, 96)).toEqual({ tx: 0, ty: 2 });
        expect(map.tileToWorld(2, 3)).toEqual({ x: 120, y: 168 });
    });

    test("rejects invalid dimensions and biome names", () => {
        expect(() => new TileMap({ width: 0, height: 4 })).toThrow();
        expect(() => new TileMap({ width: 4, height: -2 })).toThrow();
        expect(() => new TileMap({ width: 4, height: 4, biome: "mars" })).toThrow();
    });
});

describe("Passability matrix per movement class (M01)", () => {
    test("water, shore, ground, trees, cliff, road, crystal and bridge rules match each class", () => {
        const map = new TileMap({ width: 10, height: 1 });
        map.setTerrain(0, 0, TERRAIN.WATER);
        map.setTerrain(1, 0, TERRAIN.SHORE);
        map.setTerrain(2, 0, TERRAIN.GROUND);
        map.setTerrain(3, 0, TERRAIN.EARTH);
        map.setTerrain(4, 0, TERRAIN.ROAD);
        map.setTerrain(5, 0, TERRAIN.CLIFF);
        map.setTerrain(6, 0, TERRAIN.TREES);
        map.setTerrain(7, 0, TERRAIN.CRYSTAL);
        map.setTerrain(8, 0, TERRAIN.BRIDGE);

        // Infantry: walks land + trees + crystal + bridge, blocked by water & cliff
        expect(map.isPassable(0, 0, "infantry")).toBe(false);
        expect(map.isPassable(1, 0, "infantry")).toBe(true);
        expect(map.isPassable(5, 0, "infantry")).toBe(false);
        expect(map.isPassable(6, 0, "infantry")).toBe(true);
        expect(map.isPassable(8, 0, "infantry")).toBe(true);
        expect(map.getMovementCost(4, 0, "infantry")).toBeLessThan(map.getMovementCost(2, 0, "infantry"));

        // Wheeled & tracked: blocked by water, cliff, trees; allowed on bridge/road/crystal
        for (const cls of ["wheeled", "tracked"]) {
            expect(map.isPassable(0, 0, cls)).toBe(false);
            expect(map.isPassable(5, 0, cls)).toBe(false);
            expect(map.isPassable(6, 0, cls)).toBe(false);
            expect(map.isPassable(7, 0, cls)).toBe(true);
            expect(map.isPassable(8, 0, cls)).toBe(true);
        }
        expect(map.getMovementCost(4, 0, "wheeled")).toBeLessThan(map.getMovementCost(3, 0, "wheeled"));

        // Naval: water only
        expect(map.isPassable(0, 0, "naval")).toBe(true);
        for (let x = 1; x <= 8; x++) {
            expect(map.isPassable(x, 0, "naval")).toBe(false);
        }

        // Air: flies over every valid tile regardless of terrain
        for (let x = 0; x <= 8; x++) {
            expect(map.isPassable(x, 0, "air")).toBe(true);
        }
        expect(map.isPassable(-1, 0, "air")).toBe(false);
    });

    test("IMPASSABLE flag blocks ground/naval units but not air", () => {
        const map = new TileMap({ width: 3, height: 3 });
        map.setFlag(1, 1, TILE_FLAGS.IMPASSABLE);
        expect(map.isPassable(1, 1, "infantry")).toBe(false);
        expect(map.isPassable(1, 1, "tracked")).toBe(false);
        expect(map.isPassable(1, 1, "wheeled")).toBe(false);
        expect(map.isPassable(1, 1, "air")).toBe(true);
    });

    test("biomes never change passability or movement costs", () => {
        const masks = BIOMES.map((biome) => {
            const m = new TileMap({ width: 5, height: 5, biome });
            m.setTerrain(0, 0, "water");
            m.setTerrain(2, 2, "trees");
            m.setTerrain(4, 4, "road");
            return MOVEMENT_CLASSES.map((cls) => ({
                mask: Array.from(m.buildPassabilityMask(cls)),
                roadCost: m.getMovementCost(4, 4, cls)
            }));
        });
        expect(masks[1]).toEqual(masks[0]);
        expect(masks[2]).toEqual(masks[0]);
    });
});

describe("Elevation, cliffs, ramps, and diagonal corner cutting (M01)", () => {
    test("ground units cannot climb cliffs without a ramp; air ignores elevation", () => {
        const map = new TileMap({ width: 5, height: 5 });
        map.setElevation(2, 2, 1);

        expect(map.isCliffEdge(1, 2, 2, 2)).toBe(true);
        expect(map.canMoveBetween(1, 2, 2, 2, "tracked")).toBe(false);
        expect(map.canMoveBetween(1, 2, 2, 2, "infantry")).toBe(false);
        expect(map.canMoveBetween(1, 2, 2, 2, "air")).toBe(true);

        // Ramp opens the transition
        map.setFlag(2, 2, TILE_FLAGS.RAMP);
        expect(map.isCliffEdge(1, 2, 2, 2)).toBe(false);
        expect(map.canMoveBetween(1, 2, 2, 2, "tracked")).toBe(true);
        expect(map.canMoveBetween(1, 2, 2, 2, "infantry")).toBe(true);
    });

    test("prevents ground diagonal corner-cutting across blocked neighbours", () => {
        const map = new TileMap({ width: 3, height: 3 });
        map.setTerrain(1, 0, TERRAIN.CLIFF);
        expect(map.canMoveBetween(0, 0, 1, 1, "tracked")).toBe(false);
        expect(map.canMoveBetween(0, 0, 1, 1, "air")).toBe(true);

        map.setTerrain(1, 0, TERRAIN.GROUND);
        expect(map.canMoveBetween(0, 0, 1, 1, "tracked")).toBe(true);
    });
});

describe("Occupancy layers and buildability (M01)", () => {
    test("building footprint blocks ground/naval but not air, and clears cleanly", () => {
        const map = new TileMap({ width: 6, height: 6 });
        expect(map.isBuildable(1, 1, 2, 2)).toBe(true);

        map.setBuildingOccupancy(101, 1, 1, 2, 2);
        expect(map.getBuildingAt(1, 1)).toBe(101);
        expect(map.getBuildingAt(2, 2)).toBe(101);
        expect(map.isPassable(1, 1, "tracked")).toBe(false);
        expect(map.isPassable(1, 1, "tracked", { ignoreOccupancy: true })).toBe(true);
        expect(map.isPassable(1, 1, "air")).toBe(true);
        expect(map.isBuildable(1, 1, 2, 2)).toBe(false);

        map.clearBuildingOccupancy(101);
        expect(map.getBuildingAt(1, 1)).toBe(0);
        expect(map.isBuildable(1, 1, 2, 2)).toBe(true);
    });

    test("unit occupancy is layered per ground/air/naval and supports ignoreEntityId", () => {
        const map = new TileMap({ width: 4, height: 4 });
        map.setTerrain(2, 2, TERRAIN.WATER);

        map.setUnitOccupancy(1, 1, 1, "tracked");
        map.setUnitOccupancy(2, 1, 1, "air");
        map.setUnitOccupancy(3, 2, 2, "naval");

        expect(map.getUnitsAt(1, 1).sort()).toEqual([1, 2]);
        expect(map.isPassable(1, 1, "tracked")).toBe(false);
        expect(map.isPassable(1, 1, "tracked", { ignoreEntityId: 1 })).toBe(true);
        expect(map.isPassable(1, 1, "air", { ignoreEntityId: 2 })).toBe(true);
        expect(map.isPassable(2, 2, "naval")).toBe(false);
        expect(map.isPassable(2, 2, "naval", { ignoreEntityId: 3 })).toBe(true);

        expect(map.moveUnitOccupancy(1, 0, 1)).toBe(true);
        expect(map.isPassable(1, 1, "tracked")).toBe(true);
        expect(map.isPassable(0, 1, "tracked")).toBe(false);
    });

    test("isBuildable requires flat buildable terrain with no unit or UNBUILDABLE flag", () => {
        const map = new TileMap({ width: 5, height: 5 });
        map.setElevation(1, 1, 1);
        expect(map.isBuildable(0, 0, 2, 2)).toBe(false);
        map.setElevation(1, 1, 0);
        expect(map.isBuildable(0, 0, 2, 2)).toBe(true);

        map.setFlag(1, 1, TILE_FLAGS.UNBUILDABLE);
        expect(map.isBuildable(0, 0, 2, 2)).toBe(false);
        map.clearFlag(1, 1, TILE_FLAGS.UNBUILDABLE);

        map.setUnitOccupancy(7, 1, 1, "infantry");
        expect(map.isBuildable(0, 0, 2, 2)).toBe(false);
        map.clearUnitOccupancy(7);
        expect(map.isBuildable(0, 0, 2, 2)).toBe(true);
    });
});

describe("buildPassabilityMask, serialization, and deterministic hash (M01)", () => {
    test("buildPassabilityMask matches isPassable for every cell", () => {
        const map = new TileMap({ width: 6, height: 5 });
        map.setTerrain(0, 0, TERRAIN.WATER);
        map.setTerrain(3, 2, TERRAIN.CLIFF);
        map.setBuildingOccupancy(5, 4, 1, 1, 2);

        for (const cls of MOVEMENT_CLASSES) {
            const mask = map.buildPassabilityMask(cls);
            for (let y = 0; y < map.height; y++) {
                for (let x = 0; x < map.width; x++) {
                    expect(mask[map.index(x, y)] === 1).toBe(map.isPassable(x, y, cls));
                }
            }
        }
    });

    test("toJSON / fromJSON round-trips terrain, elevation, flags, biome and hash", () => {
        const map = new TileMap({ width: 4, height: 4, tileSize: 48, biome: "winter" });
        map.setTerrain(1, 2, TERRAIN.WATER);
        map.setElevation(2, 1, 2);
        map.setFlag(2, 1, TILE_FLAGS.RAMP | TILE_FLAGS.RESOURCE_RICH);

        const copy = TileMap.fromJSON(JSON.parse(JSON.stringify(map.toJSON())));
        expect(copy.biome).toBe("winter");
        expect(copy.getTerrain(1, 2)).toBe(TERRAIN.WATER);
        expect(copy.getElevation(2, 1)).toBe(2);
        expect(copy.hasFlag(2, 1, TILE_FLAGS.RAMP)).toBe(true);
        expect(copy.hasFlag(2, 1, TILE_FLAGS.RESOURCE_RICH)).toBe(true);
        expect(copy.hash()).toBe(map.hash());
    });
});
