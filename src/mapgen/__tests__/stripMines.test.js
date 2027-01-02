/**
 * Gate tests for HM01 & HM06: Strip mine sites with drivable seams.
 * - 10x10 stepped pit with wide 4-tile haul ramp, drivable pit floor
 *   (room for a 2x mobile mine + two passing metal trucks per Q55),
 *   ordinary buildings refused inside the pit (`isBuildable === false`),
 *   no `minePad`
 * - Bands of steel, copper or concrete seam tiles along the bench and floor;
 *   exact split of site amount; depleted seam stays as bare rock
 * - EC13 query `queryFreeSeamTile` reports free / depleted / occupied / not-a-seam
 * - 10 seeds across 2, 4, 6 and 8 players: every seam reachable by widest vehicle
 *   that uses it, value per start equal within 5%, no steel/copper/concrete
 *   outside a strip mine
 * - `placeStripMineSites` gives 2 players 6 sites on 48x36 and 8 on 256x256, where copper lies near each start too
 * - Seams survive SaveLoad, mapFormat, and growMap (`shiftStripMineSite`)
 */

import {
    METAL_TRUCK_WIDTH,
    MOBILE_MINE_WIDTH,
    NEAR_COPPER_TILES,
    RAMP_WIDTH_TILES,
    STRIP_MINE_RESOURCES,
    STRIP_MINE_SIZE,
    computeStripMineFairness,
    createStripMineSite,
    getVisibleStripMineSites,
    harvestSeamTile,
    isPitFloorTile,
    isStripMineReachable,
    placeStripMineSites,
    queryFreeSeamTile,
    shiftStripMineSite
} from "../../map/stripMines.js";
import { TileMap } from "../../map/TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { loadMapFile, saveMapFile } from "../../map/mapFormat.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { World } from "../../ecs/World.js";
import { createCompetitiveGenerator } from "../index.js";

describe("Strip mine sites and seams (HM01 / HM06 gate)", () => {
    const TEN_SEEDS = [
        101010, 202020, 303030, 404040, 505050,
        606060, 707070, 808080, 909090, 123456
    ];

    test("10 seeds across 2/4/6/8 players: seams reachable, fair within 5%, no loose metal, pit unbuildable", async () => {
        for (let i = 0; i < TEN_SEEDS.length; i++) {
            const seed = TEN_SEEDS[i];
            const playerCount = [2, 4, 6, 8][i % 4];
            const biome = ["temperate", "desert", "winter"][i % 3];
            const gen = createCompetitiveGenerator(playerCount, { seed, biome });
            const map = await gen.generateMap({ seed });

            expect(Array.isArray(map.stripMines)).toBe(true);
            expect(map.stripMines.length).toBeGreaterThanOrEqual(playerCount * 2);

            // Fairness within 5%
            const fairness = computeStripMineFairness(map.stripMines, map.startingPositions, 5);
            expect(fairness.allHaveStarterPair).toBe(true);
            expect(fairness.maxDiffPct).toBeLessThanOrEqual(5);
            expect(fairness.fair).toBe(true);

            // MapValidator checks stripMines cleanly
            expect(map.validation.stripMines.valid).toBe(true);
            expect(map.validation.overall.valid).toBe(true);

            // Diesel is NOT placed as a strip mine (stays a seep)
            expect(map.stripMines.some((s) => s.resourceType === "diesel")).toBe(false);

            // Copper expansion sites exist further out
            expect(map.stripMines.some((s) => s.resourceType === "copper" && s.expansion)).toBe(true);

            // No steel, copper, or concrete lies outside a strip mine (Q62)
            for (const field of map.resources) {
                for (const tile of field) {
                    expect(STRIP_MINE_RESOURCES.includes(tile.type)).toBe(false);
                }
            }

            // Build TileMap + NavMap to check driveability vs building refusal
            const tileMap = TileMap.fromTileGrid(mapDataToTileGrid(map, 48));
            const width = Math.max(MOBILE_MINE_WIDTH, METAL_TRUCK_WIDTH);
            const navLayer = new NavMap(tileMap).layer("tracked", width);

            const seenShapeIds = new Set();
            for (const site of map.stripMines) {
                expect(site.width).toBeGreaterThanOrEqual(STRIP_MINE_SIZE);
                expect(site.height).toBeGreaterThanOrEqual(STRIP_MINE_SIZE);
                expect(site.width).toBeGreaterThanOrEqual(12);
                expect(site.height).toBeGreaterThanOrEqual(12);
                expect(site.rampWidth).toBeGreaterThanOrEqual(RAMP_WIDTH_TILES);
                expect(Array.isArray(site.ramps)).toBe(true);
                expect(site.ramps.length).toBeGreaterThanOrEqual(1);
                expect(site.ramps.length).toBeLessThanOrEqual(3);
                expect(Array.isArray(site.pitTiles)).toBe(true);
                expect(site.pitTiles.length).toBeGreaterThan(0);
                // Non-rectangular organic silhouette (fill ratio strictly below full inner box)
                const innerArea = (site.width - 2) * (site.height - 2);
                expect(site.pitTiles.length).toBeLessThan(innerArea);
                seenShapeIds.add(site.shapeId);
                expect("minePad" in site).toBe(false);
                expect(Array.isArray(site.seamPockets)).toBe(true);
                expect(site.seamPockets.length).toBeGreaterThanOrEqual(2);
                expect(site.seamPockets.length).toBeLessThanOrEqual(4);
                expect(Array.isArray(site.seamTiles)).toBe(true);
                expect(site.seamTiles.length).toBeGreaterThan(0);

                // Seam amounts split site maxAmount exactly
                const seamSum = site.seamTiles.reduce((sum, s) => sum + s.amount, 0);
                expect(seamSum).toBe(site.maxAmount);

                // Ordinary buildings are refused in the pit while vehicles can drive across
                expect(isPitFloorTile(site, site.centerX, site.centerY)).toBe(true);
                expect(tileMap.isBuildable(site.centerX, site.centerY, 1, 1)).toBe(false);
                expect(tileMap.isPassable(site.centerX, site.centerY, "tracked")).toBe(true);

                // Every seam tile is passable for a width-2 vehicle and inside the pit
                for (const seam of site.seamTiles) {
                    expect(tileMap.isBuildable(seam.x, seam.y, 1, 1)).toBe(false);
                    expect(tileMap.isPassable(seam.x, seam.y, "tracked")).toBe(true);
                    expect(navLayer.componentOf(tileMap.index(seam.x, seam.y))).toBeGreaterThanOrEqual(0);
                }
            }
            // Varied organic shapes across roles (not identical squares)
            expect(seenShapeIds.size).toBeGreaterThanOrEqual(2);

            // Every player start can reach all starter strip mines AND their seam tiles
            for (const pos of map.startingPositions) {
                const pid = pos.playerId ?? pos.id ?? 0;
                const starter = map.stripMines.filter((s) => s.ownerPlayerId === pid);
                expect(starter.length).toBe(2);
                const startComp = navLayer.componentOf(tileMap.index(pos.x, pos.y));
                expect(startComp).toBeGreaterThanOrEqual(0);
                for (const site of starter) {
                    expect(isStripMineReachable(map.terrain, pos, site)).toBe(true);
                    for (const seam of site.seamTiles) {
                        expect(navLayer.componentOf(tileMap.index(seam.x, seam.y))).toBe(startComp);
                    }
                }
            }
        }
    });

    test("every start has copper it can drive to about 40 tiles away, equally far for all, on the map sizes of a skirmish", async () => {
        for (const [playerCount, size, seed] of [[2, 256, 5], [2, 256, 77], [4, 384, 5], [6, 512, 5], [8, 512, 5]]) {
            const map = await createCompetitiveGenerator(playerCount, { seed, width: size, height: size }).generateMap({ seed });
            const tileMap = TileMap.fromTileGrid(mapDataToTileGrid(map, 48));
            const navLayer = new NavMap(tileMap).layer("tracked", MOBILE_MINE_WIDTH);
            const copper = map.stripMines.filter((site) => site.resourceType === "copper");
            const ways = map.startingPositions.map((pos) => {
                const start = navLayer.componentOf(tileMap.index(pos.x, pos.y));
                return Math.min(...copper
                    .filter((site) => site.seamTiles.every((seam) => navLayer.componentOf(tileMap.index(seam.x, seam.y)) === start))
                    .map((site) => Math.hypot(site.centerX - pos.x, site.centerY - pos.y)));
            });
            expect(Math.max(...ways)).toBeLessThanOrEqual(NEAR_COPPER_TILES + 4);
            expect(Math.max(...ways) - Math.min(...ways)).toBeLessThanOrEqual(3);
        }
    });

    test("EC13/EC23 queryFreeSeamTile, endless harvest, finite scripted depletion, and yield fairness", () => {
        const endless = createStripMineSite({ id: "steel-endless", x: 10, y: 10, resourceType: "steel", amount: 120 });
        const seam = endless.seamTiles[0];

        expect(queryFreeSeamTile([endless], 0, 0)).toMatchObject({ free: false, reason: "not-a-seam" });
        expect(queryFreeSeamTile([endless], seam.x, seam.y)).toMatchObject({
            free: true,
            resourceType: "steel",
            amount: seam.amount,
            finite: false
        });
        expect(queryFreeSeamTile([endless], seam.x, seam.y, () => true)).toMatchObject({
            free: false,
            resourceType: "steel",
            reason: "occupied"
        });
        // Endless harvest takes nothing away and heals legacy depletion flags
        const endlessRes = harvestSeamTile(endless, seam.x, seam.y, 999);
        expect(endlessRes.depleted).toBe(false);
        expect(seam.amount).toBe(seam.maxAmount);
        expect(seam.surface).toBe("steel");
        expect(endless.amount).toBe(120);

        seam.amount = 0;
        seam.depleted = true;
        seam.surface = "rock";
        expect(queryFreeSeamTile([endless], seam.x, seam.y).free).toBe(true);
        expect(harvestSeamTile(endless, seam.x, seam.y, 10).depleted).toBe(false);
        expect(seam.surface).toBe("steel");

        // Scripted finite site still depletes to bare rock
        const finite = createStripMineSite({ id: "steel-finite", x: 40, y: 10, resourceType: "steel", amount: 120, finite: true });
        const fSeam = finite.seamTiles[0];
        const fRes = harvestSeamTile(finite, fSeam.x, fSeam.y, 999);
        expect(fRes.depleted).toBe(true);
        expect(fSeam.amount).toBe(0);
        expect(fSeam.surface).toBe("rock");
        expect(queryFreeSeamTile([finite], fSeam.x, fSeam.y)).toMatchObject({
            free: false,
            resourceType: "steel",
            reason: "depleted"
        });
        expect(finite.amount).toBe(120 - fSeam.maxAmount);
    });

    test("placeStripMineSites gives 2 players 6 sites on 48x36, 8 and a limestone pit per oil basin on 256x256, and more above", () => {
        const makeTerrain = (w, h) => Array.from({ length: h }, () => Array(w).fill("sand-1"));

        const small = placeStripMineSites(
            makeTerrain(48, 36),
            [{ playerId: 0, x: 12, y: 18 }, { playerId: 1, x: 36, y: 18 }],
            { width: 48, height: 36 }
        );
        expect(small).toHaveLength(6);

        const medium = placeStripMineSites(
            makeTerrain(256, 256),
            [{ playerId: 0, x: 48, y: 128 }, { playerId: 1, x: 208, y: 128 }],
            { width: 256, height: 256 }
        );
        // 8 pits, and the limestone at the edge of each of the two oil basins (M53)
        expect(medium).toHaveLength(10);
        expect(medium.filter((s) => s.id.startsWith("oil-limestone-"))).toHaveLength(2);

        const large = placeStripMineSites(
            makeTerrain(384, 384),
            [{ playerId: 0, x: 64, y: 192 }, { playerId: 1, x: 320, y: 192 }],
            { width: 384, height: 384 }
        );
        expect(large.length).toBeGreaterThan(10);
    });

    test("seams survive SaveLoad, mapFormat (without minePad), and growMap shift", () => {
        const site = createStripMineSite({ id: "copper-save", x: 6, y: 5, resourceType: "copper", rampDirection: "east", finite: true });
        harvestSeamTile(site, site.seamTiles[0].x, site.seamTiles[0].y, 999);

        const tileMap = new TileMap({ width: 32, height: 32 });
        const world = new World();
        const saved = serializeMatch({ world, tileMap, stripMines: [site] });
        const loadedMatch = deserializeMatch(saved, { world: new World() });
        expect(loadedMatch.stripMines).toEqual([site]);
        expect("minePad" in loadedMatch.stripMines[0]).toBe(false);

        const mapJson = saveMapFile({ tileMap, stripMines: [site] });
        const loadedMap = loadMapFile(mapJson);
        expect(loadedMap.stripMines).toEqual([site]);
        expect("minePad" in loadedMap.stripMines[0]).toBe(false);

        const shift = tileMap.grow("northeast");
        const shifted = shiftStripMineSite(site, shift);
        expect(shifted.seamTiles[0].x).toBe(site.seamTiles[0].x);
        expect(shifted.seamTiles[0].y).toBe(site.seamTiles[0].y + 32);
        expect(shifted.seamTiles[0].surface).toBe("rock");
    });

    test("minimap helper reveals strip mines only after explored", async () => {
        const gen = createCompetitiveGenerator(2, { seed: 424242, biome: "temperate" });
        const map = await gen.generateMap({ seed: 424242 });
        const w = map.metadata.width;
        const h = map.metadata.height;
        const explored = new Uint8Array(w * h);

        expect(getVisibleStripMineSites(map.stripMines, explored, w)).toHaveLength(0);

        const target = map.stripMines[0];
        explored[target.y * w + target.x] = 1;
        const visible = getVisibleStripMineSites(map.stripMines, explored, w);
        expect(visible).toEqual([target]);
    });
});
