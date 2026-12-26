/**
 * Gate tests for M04: Hook the map generator into New Game.
 * - 10 distinct seeds generate valid maps via MapValidator
 * - Large map (8 players, 96x72) generates in under 2 seconds
 * - Same seed reproduces identical terrain, resources, and starting positions
 * - ML evaluation is disabled by default
 * - Q19 (one size per player count) and Q21 (temperate, desert, winter biomes)
 */

import {
    MAP_SIZES_BY_PLAYER_COUNT,
    SKIRMISH_BIOMES,
    createCompetitiveGenerator,
    getMapSizeForPlayers,
    normalizeSeed
} from "../index.js";

describe("createCompetitiveGenerator (M04 gate)", () => {
    const TEN_SEEDS = [
        100001, 204823, 314159, 420042, 555777,
        618033, 733109, 808080, 912345, 998877
    ];

    test("10 distinct seeds produce valid maps via MapValidator across biomes", async () => {
        for (let i = 0; i < TEN_SEEDS.length; i++) {
            const seed = TEN_SEEDS[i];
            const biome = SKIRMISH_BIOMES[i % SKIRMISH_BIOMES.length];
            const playerCount = i % 2 === 0 ? 2 : 4;
            const expectedSize = getMapSizeForPlayers(playerCount);

            const generator = createCompetitiveGenerator(playerCount, { seed, biome });
            expect(generator.config.enableMLEvaluation).toBe(false);
            expect(generator.mlEvaluator).toBeNull();

            const result = await generator.generateMap({ seed });
            expect(result.metadata.width).toBe(expectedSize.width);
            expect(result.metadata.height).toBe(expectedSize.height);
            expect(result.metadata.seed).toBe(seed);
            expect(result.startingPositions).toHaveLength(playerCount);
            expect(result.resources.length).toBeGreaterThanOrEqual(playerCount);
            expect(result.validation).toBeDefined();
            expect(result.validation.overall.valid).toBe(true);
            expect(result.validation.terrain.valid).toBe(true);
            expect(result.validation.resources.valid).toBe(true);
        }
    });

    test("reusing the same seed reproduces identical map terrain and resources", async () => {
        const seed = 424242;
        const genA = createCompetitiveGenerator(2, { seed, biome: "desert" });
        const genB = createCompetitiveGenerator(2, { seed, biome: "desert" });

        const mapA = await genA.generateMap({ seed });
        const mapB = await genB.generateMap({ seed });

        expect(mapA.terrain).toEqual(mapB.terrain);
        expect(mapA.startingPositions).toEqual(mapB.startingPositions);
        expect(mapA.resources).toEqual(mapB.resources);
        expect(mapA.metadata.seed).toBe(seed);
    });

    test("generates large 8-player map (96x72) in under 2000 ms", async () => {
        const size = MAP_SIZES_BY_PLAYER_COUNT[8];
        const generator = createCompetitiveGenerator(8, { seed: 888888, biome: "winter" });
        expect(generator.config.enableMLEvaluation).toBe(false);

        const start = performance.now();
        const result = await generator.generateMap({ seed: 888888 });
        const elapsedMs = performance.now() - start;

        expect(elapsedMs).toBeLessThan(2000);
        expect(result.metadata.width).toBe(size.width);
        expect(result.metadata.height).toBe(size.height);
        expect(result.startingPositions).toHaveLength(8);
        expect(result.validation.overall.valid).toBe(true);
    });

    test("supports Q19 player sizes, Q21 biomes, and deterministic seed normalization", () => {
        expect(Object.keys(MAP_SIZES_BY_PLAYER_COUNT).map(Number)).toEqual([2, 4, 6, 8]);
        expect(SKIRMISH_BIOMES).toEqual(["temperate", "desert", "winter"]);
        expect(normalizeSeed("123456")).toBe(123456);
        expect(normalizeSeed("alpha-seed")).toBe(normalizeSeed("alpha-seed"));
        expect(normalizeSeed("alpha-seed")).not.toBe(normalizeSeed("beta-seed"));
    });
});
