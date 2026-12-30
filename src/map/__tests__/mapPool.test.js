/**
 * @jest-environment node
 *
 * Tests for M11: Curated skirmish map pool and M09 RLE round-trip loading.
 */

import { runHeadlessMatch } from "../../ai/headless/HeadlessMatchRunner.js";
import {
    MAP_POOL,
    RANDOM_MAP_ID,
    buildHandmadeMapJson,
    getMapPickerOptions,
    getMapPoolEntry,
    loadHandmadeMapData
} from "../mapPool.js";
import { MAP_FORMAT_VERSION } from "../mapFormat.js";
import { checkFeatureOverlaps, computeMapFeatureFairness } from "../mapFeatures.js";
import { computeStripMineFairness } from "../stripMines.js";
import { TERRAIN, TileMap } from "../TileMap.js";
import {
    DEFAULT_FAIRNESS_RADIUS,
    START_CRYSTAL_CLEAR_RADIUS,
    computePlayerResourceFairness
} from "../../mapgen/ResourcePlacer.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";

describe("mapPool (M11)", () => {
    test("lists Random (seed) first followed by hand-made maps with previews", () => {
        expect(MAP_POOL[0].id).toBe(RANDOM_MAP_ID);
        expect(MAP_POOL[0].name).toBe("Random (seed)");
        const handmade = MAP_POOL.filter((m) => m.kind === "handmade");
        expect(handmade.length).toBeGreaterThanOrEqual(4);
        for (const entry of handmade) {
            expect(entry.startingPositions.length).toBe(entry.maxPlayers);
            expect(entry.preview).not.toBeNull();
            expect(entry.width).toBeGreaterThanOrEqual(256);
            expect(entry.height).toBeGreaterThanOrEqual(256);
        }

        const options = getMapPickerOptions();
        expect(options[0]).toEqual({ id: RANDOM_MAP_ID, label: "Random (seed)" });
        expect(options.length).toBe(MAP_POOL.length);
        expect(getMapPoolEntry("does-not-exist").id).toBe(RANDOM_MAP_ID);
    });

    test("serializes and loads every hand-made map via M09 RLE format and TileGrid", () => {
        const handmade = MAP_POOL.filter((m) => m.kind === "handmade");
        for (const entry of handmade) {
            const json = buildHandmadeMapJson(entry.id);
            const parsed = JSON.parse(json);
            expect(parsed.version).toBe(MAP_FORMAT_VERSION);

            const mapData = loadHandmadeMapData(entry.id);
            expect(mapData.width).toBe(entry.width);
            expect(mapData.height).toBe(entry.height);
            expect(mapData.biome).toBe(entry.biome);
            expect(mapData.startingPositions).toHaveLength(entry.maxPlayers);

            // Start positions sit on clear buildable ground
            for (const sp of mapData.startingPositions) {
                expect(mapData.terrain[sp.y * mapData.width + sp.x]).toBe(TERRAIN.GROUND);
            }

            // Compatible with GameScene / ChunkedTerrainRenderer
            const grid = mapDataToTileGrid(mapData);
            expect(grid.width).toBe(entry.width);
            expect(grid.height).toBe(entry.height);
            expect(grid.biome).toBe(entry.biome);
            expect(grid.richMask.some((v) => v === 1)).toBe(true);
        }
    });

    test("throws when attempting to build the random entry as a hand-made map", () => {
        expect(() => buildHandmadeMapJson(RANDOM_MAP_ID)).toThrow(/not a hand-made/i);
    });

    test("every pre-generated map includes complete, fair, reachable resources for all players", () => {
        const isGroundPassable = (tileMap, tx, ty) => {
            if (!tileMap.inBounds(tx, ty)) return false;
            const t = tileMap.getTerrain(tx, ty);
            return t !== TERRAIN.WATER && t !== TERRAIN.CLIFF && t !== TERRAIN.TREES;
        };

        const bfsReachableSet = (tileMap, sx, sy) => {
            const seen = new Uint8Array(tileMap.width * tileMap.height);
            if (!isGroundPassable(tileMap, sx, sy)) return seen;
            const queue = [sx, sy];
            seen[sy * tileMap.width + sx] = 1;
            let head = 0;
            while (head < queue.length) {
                const cx = queue[head++];
                const cy = queue[head++];
                const neighbors = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
                for (const [nx, ny] of neighbors) {
                    if (!isGroundPassable(tileMap, nx, ny)) continue;
                    const idx = ny * tileMap.width + nx;
                    if (seen[idx]) continue;
                    seen[idx] = 1;
                    queue.push(nx, ny);
                }
            }
            return seen;
        };

        const handmade = MAP_POOL.filter((m) => m.kind === "handmade");
        for (const entry of handmade) {
            const mapData = loadHandmadeMapData(entry.id);
            const grid = mapDataToTileGrid(mapData);
            const tileMap = TileMap.fromTileGrid(grid);
            const playerCount = entry.maxPlayers;

            // Distinct playerIds 0..N-1 so per-player sites never collide on id
            expect(mapData.startingPositions.map((p) => p.playerId)).toEqual(
                Array.from({ length: playerCount }, (_, i) => i)
            );

            // Crystal fields: starter fields for every player + expansion/vault fields, clear of base ring
            expect(mapData.resources.length).toBeGreaterThanOrEqual(playerCount + 1);
            const crystalFairness = computePlayerResourceFairness(
                mapData.resources,
                mapData.startingPositions,
                DEFAULT_FAIRNESS_RADIUS,
                5
            );
            expect(crystalFairness.minValue).toBeGreaterThan(0);
            expect(crystalFairness.fair).toBe(true);
            for (const field of mapData.resources) {
                for (const node of field) {
                    for (const sp of mapData.startingPositions) {
                        expect(Math.hypot(node.x - sp.x, node.y - sp.y)).toBeGreaterThanOrEqual(START_CRYSTAL_CLEAR_RADIUS);
                    }
                    expect(grid.tiles[node.y * grid.width + node.x]).toBe(TERRAIN.CRYSTAL);
                }
            }

            // Strip mines: steel, concrete, and copper present, unique ids, and fair across starts
            expect(grid.stripMines.length).toBeGreaterThanOrEqual(playerCount * 2 + 2);
            const mineIds = new Set(grid.stripMines.map((s) => s.id));
            expect(mineIds.size).toBe(grid.stripMines.length);
            const mineTypes = new Set(grid.stripMines.map((s) => s.resourceType));
            expect(mineTypes).toEqual(new Set(["steel", "concrete", "copper"]));
            const mineFairness = computeStripMineFairness(grid.stripMines, mapData.startingPositions, 5);
            expect(mineFairness.allHaveStarterPair).toBe(true);
            expect(mineFairness.fair).toBe(true);

            // Diesel seeps, marine oil seeps, wild herds, blossom trees, bolide craters
            // Starter deposits have ownerPlayerId = 0..N-1; expansion orbits add extra ownerPlayerId = null deposits.
            expect(grid.dieselSeeps.length).toBeGreaterThanOrEqual(playerCount);
            expect(new Set(grid.dieselSeeps.map((s) => s.id)).size).toBe(grid.dieselSeeps.length);
            expect(grid.wildHerds.length).toBeGreaterThanOrEqual(playerCount);
            expect(new Set(grid.wildHerds.map((h) => h.id)).size).toBe(grid.wildHerds.length);
            expect(grid.marineOilSeeps).toHaveLength(playerCount);
            expect(grid.blossomTrees.length).toBeGreaterThanOrEqual(playerCount);
            expect(grid.bolideCraters.length).toBeGreaterThanOrEqual(1);

            // Balanced mid-map expansion deposits for steel, concrete, copper, diesel, and wild herds
            expect(grid.stripMines.some((s) => s.ownerPlayerId === null && s.resourceType === "steel" && s.expansion)).toBe(true);
            expect(grid.stripMines.some((s) => s.ownerPlayerId === null && s.resourceType === "concrete" && s.expansion)).toBe(true);
            expect(grid.stripMines.some((s) => s.ownerPlayerId === null && s.resourceType === "copper" && s.expansion)).toBe(true);
            expect(grid.dieselSeeps.some((s) => s.ownerPlayerId === null)).toBe(true);
            expect(grid.wildHerds.some((h) => h.ownerPlayerId === null)).toBe(true);

            const featureFairness = computeMapFeatureFairness(
                {
                    dieselSeeps: grid.dieselSeeps,
                    wildHerds: grid.wildHerds,
                    marineOilSeeps: grid.marineOilSeeps,
                    bolideCraters: grid.bolideCraters
                },
                mapData.startingPositions,
                5
            );
            expect(featureFairness.fair).toBe(true);

            const overlaps = checkFeatureOverlaps({
                dieselSeeps: grid.dieselSeeps,
                wildHerds: grid.wildHerds,
                marineOilSeeps: grid.marineOilSeeps,
                bolideCraters: grid.bolideCraters,
                stripMines: grid.stripMines,
                resources: mapData.resources,
                startingPositions: mapData.startingPositions
            });
            expect(overlaps).toEqual([]);

            // Ground vehicle reachability from every start to its starter crystal, steel, concrete, copper, diesel, and herd
            for (const sp of mapData.startingPositions) {
                const reach = bfsReachableSet(tileMap, sp.x, sp.y);
                const pid = sp.playerId;
                const steel = grid.stripMines.find((s) => s.ownerPlayerId === pid && s.resourceType === "steel");
                const concrete = grid.stripMines.find((s) => s.ownerPlayerId === pid && s.resourceType === "concrete");
                const copper = grid.stripMines.filter((s) => s.resourceType === "copper");
                const seep = grid.dieselSeeps.find((s) => s.ownerPlayerId === pid);
                const herd = grid.wildHerds.find((h) => h.ownerPlayerId === pid);

                expect(steel && steel.rampTiles.some((rt) => reach[rt.y * tileMap.width + rt.x] === 1)).toBe(true);
                expect(concrete && concrete.rampTiles.some((rt) => reach[rt.y * tileMap.width + rt.x] === 1)).toBe(true);
                expect(copper.some((site) => site.rampTiles.some((rt) => reach[rt.y * tileMap.width + rt.x] === 1))).toBe(true);
                const nearestCopperDist = Math.min(...copper.map((site) => Math.hypot(site.centerX - sp.x, site.centerY - sp.y)));
                expect(nearestCopperDist).toBeLessThanOrEqual(34);
                expect(seep && reach[seep.y * tileMap.width + seep.x] === 1).toBe(true);
                expect(herd && reach[herd.y * tileMap.width + herd.x] === 1).toBe(true);
            }
        }
    });

    test("pre-generated maps are playable end-to-end in a headless skirmish match", () => {
        const res = runHeadlessMatch({
            mapData: loadHandmadeMapData("four-corners"),
            factions: ["factionA", "factionB"],
            maxGameMinutes: 8,
            attackThreshold: 999,
            stopWhen: ({ statsByFaction }) => ["factionA", "factionB"].every((f) => {
                const st = statsByFaction.get(f);
                return st?.hasHeadquarters
                    && st.refineryBuilt
                    && st.crystalGathered > 0
                    && st.resourcesGathered > st.crystalGathered;
            })
        });
        for (const faction of ["factionA", "factionB"]) {
            expect(res.stats[faction].hasHeadquarters).toBe(true);
            expect(res.stats[faction].refineryBuilt).toBe(true);
            expect(res.stats[faction].crystalGathered).toBeGreaterThan(0);
            expect(res.stats[faction].resourcesGathered).toBeGreaterThan(res.stats[faction].crystalGathered);
        }
    });
});
