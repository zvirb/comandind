/**
 * The small map before a match (UI99): the radar's own picture of a generated map, with the starts and the
 * towns where the match will put them. Runs on the map worker; no DOM or PIXI.
 */
import { townGroundTest } from "../game/townGround.js";
import { findMatchTownSites } from "../game/townSites.js";
import { TileMap } from "../map/TileMap.js";
import { mapDataToTileGrid } from "../rendering/terrainChunkMath.js";
import { applyVarietyBlockers } from "../rendering/terrainVariety.js";
import { rasterizeTerrainToRGBA } from "../ui/minimapMath.js";
import { checkTown } from "./townRules.js";

/**
 * `{ rgba, width, height, mapWidth, mapHeight, starts, towns }`: the picture in pixels, the places in tiles.
 * With `townRules` (town-rules.json) a town has to pass the same check as in the match.
 */
export function paintMapPicture(mapData, { width, height, townRules = null }) {
    const grid = mapDataToTileGrid(mapData);
    const starts = mapData.startingPositions.map(({ x, y }) => ({ x, y }));
    const tileMap = TileMap.fromTileGrid(grid);
    const { stripMines, dieselSeeps, marineOilSeeps, bolideCraters, blossomTrees } = grid;
    // Rocks that stand in the way first, and the same numbers as GameScene, so that the towns come out the same
    applyVarietyBlockers(tileMap, {
        biome: grid.biome, seed: grid.seed ?? 0, keepClear: starts, towns: [], stripMines, dieselSeeps, marineOilSeeps, bolideCraters, blossomTrees
    });
    const match = { seed: mapData.metadata?.seed ?? 1, width: grid.width, height: grid.height };
    const carries = townGroundTest(tileMap, { ...match, climate: tileMap.biome, startPositions: starts, ...(townRules?.sizes ? { check: (town) => checkTown(town, townRules) } : {}) });
    const towns = findMatchTownSites({ tileMap, starts, ...match, carries }).map(({ x, y }) => ({ x, y }));
    return { rgba: rasterizeTerrainToRGBA(grid, width, height), width, height, mapWidth: grid.width, mapHeight: grid.height, starts, towns };
}
