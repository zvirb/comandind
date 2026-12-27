/**
 * Gate tests for HM08: Offshore water bodies and Marine Oil Seeps on maps.
 *
 * - 10 seeds across 2, 4, 6 and 8 players and all 3 biomes:
 *   - Fair 4x4 Marine Oil Seeps (`resourceType: "diesel"`, `isMarine: true`,
 *     `amount: 360`, `heliumMultiplier: 2`) within 5% per start
 *   - Zero overlaps with strip mines, crystal fields, land seeps, herds, or bays
 *   - Amphibious reachability from every player start shore
 *   - Ground routes between all bases stay >= 3 tiles wide
 * - Persistence across mapFormat, SaveLoad, and growMap (`shiftMarineOilSeep`)
 * - Minimap stamps discovered marine oil seeps and hides undiscovered ones
 */

import {
    MARINE_OIL_SEEP_DEFAULTS,
    checkFeatureOverlaps,
    computeMapFeatureFairness,
    createMarineOilSeep,
    isMarineSeepAmphibiouslyReachable,
    queryFreeMarineOilSeepTile
} from "../../map/mapFeatures.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { loadMapFile, saveMapFile } from "../../map/mapFormat.js";
import { growMap } from "../../map/growMap.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { World } from "../../ecs/World.js";
import { rasterizeTerrainToRGBA } from "../../ui/minimapMath.js";
import fs from "fs";
import path from "path";
import { createCompetitiveGenerator, getMapSizeForPlayers } from "../index.js";

const { mapSizes } = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "public/assets/data/rules.json"), "utf8")
);

describe("Offshore water bodies and Marine Oil Seeps (HM08 gate)", () => {
    const TEN_SEEDS = [
        104201, 208402, 312603, 416804, 521005,
        625206, 729407, 833608, 937809, 141592
    ];

    test("10 seeds across 2/4/6/8 players pass fairness, amphibious reachability, overlap, and >=3-wide route gates", async () => {
        for (let i = 0; i < TEN_SEEDS.length; i++) {
            const seed = TEN_SEEDS[i];
            const playerCount = [2, 4, 6, 8][i % 4];
            const biome = ["temperate", "desert", "winter"][i % 3];
            const size = getMapSizeForPlayers(playerCount, mapSizes);
            const gen = createCompetitiveGenerator(playerCount, { seed, biome, ...size });
            const map = await gen.generateMap({ seed });

            expect(Array.isArray(map.marineOilSeeps)).toBe(true);
            expect(map.marineOilSeeps.length).toBe(playerCount);

            const fairness = computeMapFeatureFairness(
                { dieselSeeps: map.dieselSeeps, marineOilSeeps: map.marineOilSeeps, wildHerds: map.wildHerds },
                map.startingPositions,
                5
            );
            expect(fairness.marine.ok).toBe(true);
            expect(fairness.marine.maxDiffPct).toBeLessThanOrEqual(5);

            const overlaps = checkFeatureOverlaps({
                dieselSeeps: map.dieselSeeps,
                marineOilSeeps: map.marineOilSeeps,
                wildHerds: map.wildHerds,
                stripMines: map.stripMines,
                resources: map.resources
            });
            expect(overlaps).toEqual([]);

            const grid = mapDataToTileGrid(map);
            const tileMap = TileMap.fromTileGrid(grid);
            const wideLayer = new NavMap(tileMap).layer("tracked", 3);
            const baseComp = wideLayer.componentOf(tileMap.index(map.startingPositions[0].x, map.startingPositions[0].y));
            expect(baseComp).toBeGreaterThanOrEqual(0);

            for (const pos of map.startingPositions) {
                const pid = pos.playerId ?? pos.id ?? 0;
                const seep = map.marineOilSeeps.find((s) => s.ownerPlayerId === pid);
                expect(seep).toBeDefined();
                expect(seep.resourceType).toBe("diesel");
                expect(seep.isMarine).toBe(true);
                expect(seep.width).toBe(MARINE_OIL_SEEP_DEFAULTS.width);
                expect(seep.height).toBe(MARINE_OIL_SEEP_DEFAULTS.height);
                expect(seep.amount).toBe(360);
                expect(seep.heliumMultiplier).toBe(2);

                expect(queryFreeMarineOilSeepTile(map.marineOilSeeps, seep.centerX, seep.centerY)).toMatchObject({
                    free: true,
                    resourceType: "diesel",
                    isMarine: true,
                    heliumMultiplier: 2
                });
                expect(isMarineSeepAmphibiouslyReachable(map.terrain, pos, seep)).toBe(true);
                expect(wideLayer.componentOf(tileMap.index(pos.x, pos.y))).toBe(baseComp);
            }

            expect(map.validation.mapFeatures.valid).toBe(true);
            expect(map.validation.overall.valid).toBe(true);
        }
    });

    test("marineOilSeeps persist across mapFormat, SaveLoad, and growMap", () => {
        const seep = createMarineOilSeep({
            id: "marine-oil-p0",
            x: 12,
            y: 14,
            waterBody: { x: 9, y: 11, width: 11, height: 11 },
            shoreLanding: { x: 14, y: 20 },
            ownerPlayerId: 0
        });
        const tileMap = new TileMap({ width: 32, height: 32, biome: "temperate" });
        tileMap.terrain.fill(TERRAIN.GROUND);

        const savedMap = saveMapFile({ tileMap, marineOilSeeps: [seep] });
        const loadedMap = loadMapFile(savedMap);
        expect(loadedMap.marineOilSeeps).toEqual([seep]);

        const world = new World();
        const savedMatch = serializeMatch({ world, tileMap, marineOilSeeps: [seep] });
        const restored = deserializeMatch(savedMatch, { world: new World() });
        expect(restored.marineOilSeeps).toEqual([seep]);

        const shift = growMap(tileMap, "northwest", null, { marineOilSeeps: [seep] });
        expect(shift.marineOilSeeps).toHaveLength(1);
        expect(shift.marineOilSeeps[0].x).toBe(44);
        expect(shift.marineOilSeeps[0].centerX).toBe(seep.centerX + 32);
        expect(shift.marineOilSeeps[0].waterBody.x).toBe(41);
        expect(shift.marineOilSeeps[0].shoreLanding.x).toBe(46);
    });

    test("minimap stamps discovered marine oil seeps and hides undiscovered ones", () => {
        const gridBase = {
            width: 64,
            height: 64,
            biome: "temperate",
            tiles: new Uint8Array(64 * 64).fill(TERRAIN.WATER),
            richMask: new Uint8Array(64 * 64)
        };
        const visible = createMarineOilSeep({ id: "vis", x: 16, y: 16, discovered: true });
        const hidden = createMarineOilSeep({ id: "hid", x: 40, y: 40, discovered: false });

        const without = rasterizeTerrainToRGBA(gridBase, 64, 64);
        const withSeeps = rasterizeTerrainToRGBA({ ...gridBase, marineOilSeeps: [visible, hidden] }, 64, 64);

        const pxVis = (18 * 64 + 18) * 4;
        const pxHid = (42 * 64 + 42) * 4;
        expect(withSeeps[pxVis]).not.toBe(without[pxVis]);
        expect(withSeeps[pxHid]).toBe(without[pxHid]);
        expect(withSeeps[pxHid + 1]).toBe(without[pxHid + 1]);
        expect(withSeeps[pxHid + 2]).toBe(without[pxHid + 2]);
    });
});
