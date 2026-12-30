/** @jest-environment node */

import {
    CRUISER_CHANNEL_WIDTH,
    DEFAULT_WATER_MODE,
    MIN_STRAIGHT_SHORE_LEN,
    WATER_MODES,
    WATER_MODE_LABELS,
    carveCoastSea,
    carveIslandsSea,
    findStraightShoreNear,
    normalizeWaterMode,
    validateSeaConnectivity
} from "../SeaMapBuilder.js";
import AdvancedMapGenerator from "../AdvancedMapGenerator.js";
import MapValidator from "../MapValidator.js";
import { TILES } from "../TileIds.js";
import { START_DISTANCE } from "../SkirmishTerrain.js";
import { createRngFn } from "../../core/seededRandom.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { growMap } from "../../map/growMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import {
    buildMatchLaunchParams,
    cloneSkirmishSetup,
    createDefaultSkirmishSetup
} from "../../ui/skirmishSetupModel.js";

function makeBaseTerrain(width, height) {
    return Array.from({ length: height }, () => Array(width).fill(TILES.SAND));
}

function makeStarts(width, height, playerCount) {
    const cx = Math.floor(width / 2);
    const cy = Math.floor(height / 2);
    const radius = Math.floor(Math.min(width, height) * START_DISTANCE);
    return Array.from({ length: playerCount }, (_, i) => {
        const angle = (i * 2 * Math.PI) / playerCount;
        const ox = Math.cos(angle) * radius;
        const oy = Math.sin(angle) * radius;
        return {
            playerId: i,
            x: cx + Math.sign(ox) * Math.round(Math.abs(ox)),
            y: cy + Math.sign(oy) * Math.round(Math.abs(oy)),
            team: i
        };
    });
}

describe("SeaMapBuilder (NV08)", () => {
    test("exports expected water modes and labels", () => {
        expect(WATER_MODES).toEqual(["land", "coast", "islands"]);
        expect(WATER_MODE_LABELS).toEqual({ land: "Land", coast: "Coast", islands: "Islands" });
        expect(DEFAULT_WATER_MODE).toBe("land");
        expect(normalizeWaterMode("coast")).toBe("coast");
        expect(normalizeWaterMode("islands")).toBe("islands");
        expect(normalizeWaterMode("invalid")).toBe("land");
    });

    describe.each([2, 4, 6, 8])("%i players", (playerCount) => {
        const size = playerCount <= 4 ? 64 : 96;

        test("10 seeds of coast maps pass sea connectivity and straight shore checks", () => {
            for (let seed = 1; seed <= 10; seed++) {
                const terrain = makeBaseTerrain(size, size);
                const starts = makeStarts(size, size, playerCount);
                carveCoastSea(terrain, starts, size, size, createRngFn(seed));
                const check = validateSeaConnectivity(terrain, starts, { waterMode: "coast" });
                expect(check.issues).toEqual([]);
                expect(check.valid).toBe(true);
                expect(check.seaComponentSize).toBeGreaterThan(0);
                for (const shore of check.shores) {
                    expect(shore).not.toBeNull();
                    expect(shore.length).toBeGreaterThanOrEqual(MIN_STRAIGHT_SHORE_LEN);
                    expect(shore.distance).toBeLessThanOrEqual(40);
                }
            }
        });

        test("10 seeds of islands maps separate starts by sea and pass cruiser connectivity", () => {
            for (let seed = 1; seed <= 10; seed++) {
                const terrain = makeBaseTerrain(size, size);
                const starts = makeStarts(size, size, playerCount);
                carveIslandsSea(terrain, starts, size, size, createRngFn(seed + 100));
                const check = validateSeaConnectivity(terrain, starts, { waterMode: "islands" });
                expect(check.issues).toEqual([]);
                expect(check.valid).toBe(true);
                expect(check.seaComponentSize).toBeGreaterThan(0);
            }
        });
    });

    test("MapValidator accepts islands without requiring a land path between starts", () => {
        const size = 64;
        const terrain = makeBaseTerrain(size, size);
        const starts = makeStarts(size, size, 2);
        carveIslandsSea(terrain, starts, size, size, createRngFn(7));
        const validator = new MapValidator({ validatePerformance: false, generateFixes: false });
        const result = validator.validateMap({
            terrain,
            resources: [],
            startingPositions: starts,
            metadata: { width: size, height: size, waterMode: "islands" }
        });
        expect(result.sea.valid).toBe(true);
        expect(result.accessibility.issues.filter((i) => i.type === "disconnected_starts")).toHaveLength(0);
    });

    test("AdvancedMapGenerator produces valid coast and islands maps with non-zero waterDepth", async () => {
        for (const waterMode of ["coast", "islands"]) {
            const gen = new AdvancedMapGenerator({
                width: 64,
                height: 64,
                algorithm: "skirmish",
                climate: "temperate",
                waterMode,
                playerCount: 2,
                seed: 42,
                enableAutoTiling: false,
                enableValidation: false,
                enableMLEvaluation: false,
                placeStripMines: false,
                placeMapFeatures: false
            });
            const mapData = await gen.generateMap({ seed: 42 });
            expect(mapData.metadata.waterMode).toBe(waterMode);
            expect(mapData.waterDepth.some((d) => d > 0)).toBe(true);
            const sea = validateSeaConnectivity(mapData.terrain, mapData.startingPositions, { waterMode });
            expect(sea.issues).toEqual([]);
            expect(sea.valid).toBe(true);
            const shore = findStraightShoreNear(mapData.terrain, mapData.startingPositions[0], {
                minLength: MIN_STRAIGHT_SHORE_LEN,
                minWaterDepth: CRUISER_CHANNEL_WIDTH
            });
            expect(shore).not.toBeNull();
        }
    });

    test("growMap keeps sea water connected across the grown border", () => {
        const map = new TileMap({ width: 24, height: 24, defaultTerrain: TERRAIN.GROUND });
        for (let y = 0; y < 10; y++) {
            for (let x = 10; x < 24; x++) {
                map.setTerrain(x, y, TERRAIN.WATER);
                map.setWaterDepth(x, y, 2);
            }
        }
        const shift = growMap(map, "east");
        expect(shift.waterSeam.open).toBe(true);
        const naval = new NavMap(map).layer("naval", CRUISER_CHANNEL_WIDTH);
        expect(naval.componentOf((shift.dy + 2) * map.width + (shift.dx + 12))).toBeGreaterThanOrEqual(0);
    });

    test("skirmishSetupModel carries waterMode into launch params and clones cleanly", () => {
        const setup = createDefaultSkirmishSetup({ seed: 12, biome: "desert", waterMode: "islands" });
        expect(setup.waterMode).toBe("islands");
        const cloned = cloneSkirmishSetup(setup);
        expect(cloned.waterMode).toBe("islands");
        const launch = buildMatchLaunchParams(setup, { mapSizes: [{ maxPlayers: 2, tiles: 64 }] });
        expect(launch.waterMode).toBe("islands");

        const fallback = createDefaultSkirmishSetup({ seed: 12, waterMode: "bogus" });
        expect(fallback.waterMode).toBe("land");
    });
});
