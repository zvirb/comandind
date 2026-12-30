/** @jest-environment node */
/**
 * Gate tests for M37: A wetland and jungle region.
 */
import fs from "fs";
import path from "path";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import {
    WETLAND_RULES,
    getClimateFireSpreadMultiplier,
    getClimateRainMultiplier,
    getMorningMistOpacity,
    isBoatNavigableInland,
    isJungleConcealed
} from "../../map/wetlandRegion.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { BIOME_LABELS, SKIRMISH_BIOMES, createCompetitiveGenerator } from "../index.js";
import { EDITOR_BIOMES, MapEditorModel } from "../../editor/MapEditorModel.js";
import { TOWN_CLIMATES, computeTownTargets } from "../townRules.js";
import { layoutTown } from "../townLayout.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { OilFireComponent, OilFireSystem } from "../../ecs/combat/OilFireSystem.js";
import { HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { runHeadlessMatch } from "../../ai/headless/HeadlessMatchRunner.js";
import { suitsShared, matchClimate } from "../../data/matchArt.js";

const townRules = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../public/assets/data/town-rules.json"), "utf8")
);

describe("M37: Wetland and jungle region", () => {
    const SEEDS = [101, 202, 303, 404, 505];

    test("joins skirmish setup, map editor, town rules, town Coastal Stone kit, and art matching", () => {
        expect(SKIRMISH_BIOMES).toContain("wetland");
        expect(BIOME_LABELS.wetland).toBe("Wetland & Jungle");
        expect(EDITOR_BIOMES).toContain("wetland");
        expect(TOWN_CLIMATES).toContain("wetland");

        const editor = new MapEditorModel({ width: 32, height: 32, biome: "wetland" });
        expect(editor.biome).toBe("wetland");

        const targets = computeTownTargets({ size: "small-town", climate: "wetland", coastal: true }, townRules);
        expect(targets.climate).toBe("wetland");
        expect(targets.storyResidents).toBeGreaterThan(0);

        const town = layoutTown({ town: { id: "w1", name: "Bayou", x: 32, y: 32 }, climate: "wetland", seed: 12, coastal: true });
        expect(town.climate).toBe("wetland");
        expect(town.buildings.length).toBeGreaterThanOrEqual(8);

        expect(matchClimate({ mapData: { biome: "wetland" } })).toBe("jungle");
        expect(suitsShared("terrain-wetland", { climate: "jungle" })).toBe(true);
        expect(suitsShared("n-trees-wetland", { climate: "jungle" })).toBe(true);
        expect(suitsShared("n-ground-wetland", { climate: "jungle" })).toBe(true);
        expect(suitsShared("n-trees-wetland", { climate: "winter" })).toBe(false);
    });

    test("swamp speeds slow wheels most and tracks less, soldiers wade, roads stay fast", () => {
        const map = new TileMap({ width: 16, height: 16, biome: "wetland", defaultTerrain: TERRAIN.GROUND });
        map.setTerrain(4, 4, TERRAIN.ROAD);
        map.setTerrain(5, 5, TERRAIN.TREES);
        map.setTerrain(8, 8, TERRAIN.WATER);

        const wheeledSwamp = map.getGroundSpeedMultiplier(2, 2, "wheeled");
        const trackedSwamp = map.getGroundSpeedMultiplier(2, 2, "tracked");
        const infantrySwamp = map.getGroundSpeedMultiplier(2, 2, "infantry");
        expect(wheeledSwamp).toBeLessThan(infantrySwamp);
        expect(wheeledSwamp).toBeLessThan(trackedSwamp);
        expect(wheeledSwamp).toBeCloseTo(WETLAND_RULES.swampSpeedMultiplier.wheeled, 2);
        expect(map.getGroundSpeedMultiplier(4, 4, "wheeled")).toBe(1);

        // Thick jungle: soldiers hide, tanks push through slowly, wheeled blocked
        expect(isJungleConcealed(map, 5, 5, "infantry")).toBe(true);
        expect(isJungleConcealed(map, 5, 5, "tracked")).toBe(false);
        expect(map.isPassable(5, 5, "tracked")).toBe(true);
        expect(map.getMovementCost(5, 5, "tracked")).toBeCloseTo(WETLAND_RULES.jungleTrackedCost, 2);
        expect(map.isPassable(5, 5, "wheeled")).toBe(false);

        const nav = new NavMap(map);
        expect(nav.layer("tracked", 1).cost[5 * 16 + 5]).toBeGreaterThan(nav.layer("tracked", 1).cost[2 * 16 + 2]);
        expect(isBoatNavigableInland(map, 8, 8)).toBe(true);
        expect(isBoatNavigableInland(map, 2, 2)).toBe(false);
    });

    test("rains more, shows morning mist over water, and suppresses fire spread", () => {
        expect(getClimateRainMultiplier("wetland")).toBeGreaterThan(getClimateRainMultiplier("temperate"));
        expect(getMorningMistOpacity(7, "wetland")).toBeGreaterThan(0.3);
        expect(getMorningMistOpacity(12, "wetland")).toBe(0);
        expect(getMorningMistOpacity(7, "desert")).toBe(0);
        expect(getClimateFireSpreadMultiplier("wetland")).toBeLessThan(getClimateFireSpreadMultiplier("temperate"));

        const runBurn = (biome) => {
            const world = new World();
            world.simTimeMs = 0;
            const fire = world.createEntity();
            fire.addComponent(new TransformComponent(100, 100));
            fire.addComponent(new OilFireComponent({ seconds: 10, radius: 3, damagePerSecond: 100, edgeDamage: 0.25, startMs: 0 }));
            world.refreshEntity(fire);

            const victim = world.createEntity();
            victim.addComponent(new TransformComponent(100, 100));
            const hp = new HealthComponent(500);
            victim.addComponent(hp);
            victim.addComponent(new UnitComponent({ faction: "factionA" }));
            world.refreshEntity(victim);

            const sys = new OilFireSystem(world, { tileSize: 48, biome });
            world.addSystem(sys);
            world.simTimeMs = 600;
            sys.update();
            return 500 - hp.currentHealth;
        };

        const tempDmg = runBurn("temperate");
        const wetDmg = runBurn("wetland");
        expect(wetDmg).toBeLessThan(tempDmg * 0.5);
    });

    test("builder route (3x3) connects all starts and boats reach inland on 5 seeds", async () => {
        for (const seed of SEEDS) {
            const gen = createCompetitiveGenerator(2, { width: 64, height: 64, seed, biome: "wetland", enableValidation: false });
            const mapData = await gen.generateMap({ seed });
            expect(mapData.metadata.climate).toBe("wetland");

            const grid = mapDataToTileGrid(mapData, 48);
            const tileMap = TileMap.fromTileGrid(grid);
            const nav = new NavMap(tileMap);
            const builderLayer = nav.layer("tracked", 3);

            const [s0, s1] = mapData.startingPositions;
            const comp0 = builderLayer.componentOf(s0.y * 64 + s0.x);
            const comp1 = builderLayer.componentOf(s1.y * 64 + s1.x);
            expect(comp0).toBeGreaterThanOrEqual(0);
            expect(comp1).toBe(comp0);

            // Count navigable inland river water tiles
            let waterCount = 0;
            for (let y = 0; y < 64; y++) {
                for (let x = 0; x < 64; x++) {
                    if (isBoatNavigableInland(tileMap, x, y)) waterCount++;
                }
            }
            expect(waterCount).toBeGreaterThan(20);
        }
    });

    test("runs a deterministic headless match on a 64x64 wetland map", async () => {
        const gen = createCompetitiveGenerator(2, { width: 64, height: 64, seed: 101, biome: "wetland", enableValidation: false });
        const mapData = await gen.generateMap({ seed: 101 });
        const result = runHeadlessMatch({
            mapData,
            seed: 101,
            maxSeconds: 20,
            players: [
                { id: "p1", faction: "factionA", ai: true },
                { id: "p2", faction: "factionB", ai: true }
            ]
        });
        expect(result).toBeDefined();
        expect(result.ticks).toBeGreaterThan(0);
    });
});
