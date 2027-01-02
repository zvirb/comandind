/** @jest-environment node */
/**
 * Gate tests for HM08: Offshore water bodies and Marine Oil Seeps on maps.
 *
 * - 10 seeds across 2, 4, 6 and 8 players and all 3 biomes:
 *   - Fair 4x4 Marine Oil Seeps (`resourceType: "diesel"`, `isMarine: true`,
 *     `amount: 360`, `heliumMultiplier: 2`) within 5% per start
 *   - Zero overlaps with strip mines, crystal fields, land seeps, herds, or bays
 *   - Marine oil only on naval maps, reachable by water from a real yard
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
import { surveyHomeShores } from "../shoreSurvey.js";
import { evaluateCoastalPlacement } from "../../ecs/building/coastalPlacement.js";
import { createCompetitiveGenerator, getMapSizeForPlayers } from "../index.js";

const { mapSizes } = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "public/assets/data/rules.json"), "utf8")
);

describe("Offshore water bodies and Marine Oil Seeps (HM08 gate)", () => {
    const TEN_SEEDS = [
        104201, 208402, 312603, 416804, 521005,
        625206, 729407, 833608, 937809, 141592
    ];

    test("10 land seeds across 2/4/6/8 players keep land routes and never dig oil ponds", async () => {
        for (let i = 0; i < TEN_SEEDS.length; i++) {
            const seed = TEN_SEEDS[i];
            const playerCount = [2, 4, 6, 8][i % 4];
            const biome = ["temperate", "desert", "winter"][i % 3];
            const size = getMapSizeForPlayers(playerCount, mapSizes);
            const gen = createCompetitiveGenerator(playerCount, { seed, biome, ...size });
            const map = await gen.generateMap({ seed });

            expect(Array.isArray(map.marineOilSeeps)).toBe(true);
            expect(map.marineOilSeeps).toEqual([]);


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
                expect(wideLayer.componentOf(tileMap.index(pos.x, pos.y))).toBe(baseComp);
            }
            expect(map.validation.mapFeatures.valid).toBe(true);
            expect(map.validation.overall.valid).toBe(true);
        }
    });

    test("an operating yard can reach the rig site by water alone", async () => {
        const buildings = JSON.parse(fs.readFileSync("public/assets/data/buildings.json", "utf8"));
        const map = await createCompetitiveGenerator(2, {
            width: 256, height: 256, seed: 1, waterMode: "coast", enableValidation: false
        }).generateMap();
        const shores = surveyHomeShores(map);
        expect(map.marineOilSeeps).toHaveLength(2);
        expect(checkFeatureOverlaps(map)).toEqual([]);
        expect(computeMapFeatureFairness(map, map.startingPositions, 5, { terrain: map.terrain }).marine.ok).toBe(true);
        for (const [i, pos] of map.startingPositions.entries()) {
            const seep = map.marineOilSeeps.find(s => s.ownerPlayerId === pos.playerId);
            expect(seep).toMatchObject({
                resourceType: "diesel", isMarine: true, amount: 360, heliumMultiplier: 2,
                width: MARINE_OIL_SEEP_DEFAULTS.width, height: MARINE_OIL_SEEP_DEFAULTS.height
            });
            expect(queryFreeMarineOilSeepTile(map.marineOilSeeps, seep.centerX, seep.centerY).free).toBe(true);
            expect(isMarineSeepAmphibiouslyReachable(map.terrain, pos, seep)).toBe(true);
            const site = shores[i].sites.find(({ x, y, dx, dy }) =>
                x + 3 * Math.abs(dy) === seep.shoreLanding.x && y + 3 * Math.abs(dx) === seep.shoreLanding.y);
            expect(site).toBeDefined();
            const { dx, dy, facing } = site;
            const tileMap = TileMap.fromTileGrid(mapDataToTileGrid(map));
            for (const id of ["pier", "river-station", "container-quay", "naval-yard"]) {
                const def = buildings[id];
                const land = def.effects?.landRows ?? (id === "river-station" ? 1 : 2);
                const back = land - 1, front = def.height - land;
                const tx = site.x - (dx < 0 ? front : dx * back);
                const ty = site.y - (dy < 0 ? front : dy * back);
                const check = evaluateCoastalPlacement({ tileMap, tx, ty, def, facing, allowInitialBase: true });
                expect([id, check.valid, check.reason]).toEqual([id, true, "ok"]);
                if (id === "naval-yard") {
                    tileMap.setBuildingOccupancy(1, tx, ty, check.footprint.width, check.footprint.height);
                }
            }
            const layer = new NavMap(tileMap).layer("naval", 3);
            const approach = tileMap.index(seep.shoreLanding.x + 4 * dx - 1, seep.shoreLanding.y + 4 * dy - 1);
            const component = layer.componentOf(approach);
            expect(component).toBeGreaterThanOrEqual(0);
            expect(layer.componentOf(tileMap.index(seep.centerX - 1, seep.centerY - 1))).toBe(component);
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
