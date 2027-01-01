/**
 * @jest-environment node
 *
 * M53 gate: mining districts. Ores lie together by the kind of country:
 * ironstone round every start, copper mountains and oil basins further out.
 */
import { describe, expect, test } from "@jest/globals";
import {
    MINING_DISTRICT_DATA,
    assignDistrictPockets,
    buildMiningDistricts,
    byproductOf,
    checkDistrictMaterials,
    computeDistrictFairness,
    districtAt,
    materialAmounts,
    planOilBasins,
    shiftMiningDistrict,
    tintDistrictsRGBA
} from "../../map/miningDistricts.js";
import { MOBILE_MINE_WIDTH, createStripMineSite, shiftStripMineSite } from "../../map/stripMines.js";
import { shiftDieselSeep } from "../../map/mapFeatures.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { World } from "../../ecs/World.js";
import { TileMap } from "../../map/TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { loadMapFile, saveMapFile } from "../../map/mapFormat.js";
import { createCompetitiveGenerator } from "../index.js";
import districtJson from "../../../public/assets/data/mining-districts.json";

const TEN_SEEDS = [101010, 202020, 303030, 404040, 505050, 606060, 707070, 808080, 909090, 123456];
// The skirmish sizes (rules.json mapSizes): 256 for two, 384 for four, 512 for up to eight
const SIZES = [256, 384, 512];
const smallestFor = (players) => (players <= 2 ? 256 : (players <= 4 ? 384 : 512));

describe("Mining districts (M53)", () => {
    test("the shares come from the data file and every kind has a tint", () => {
        expect(MINING_DISTRICT_DATA).toEqual(districtJson);
        for (const kind of ["ironstone", "copper", "oil"]) {
            const def = MINING_DISTRICT_DATA.kinds[kind];
            const sum = Object.values(def.shares).reduce((a, b) => a + b, 0);
            expect(sum).toBeCloseTo(1, 6);
            expect(def.tint).toMatch(/^#[0-9a-f]{6}$/i);
        }
        expect(byproductOf("steel")).toEqual({ material: "concrete", share: 0.1 });
        expect(byproductOf("copper")).toEqual({ material: "steel", share: 0.1 });
        expect(byproductOf("concrete")).toBeNull();
    });

    test("patches of one district follow its shares; every pit keeps its own material first", () => {
        const steel = createStripMineSite({ id: "steel-p0", x: 0, y: 0, resourceType: "steel", pocketCount: 3, width: 16, height: 14 });
        const concrete = createStripMineSite({ id: "concrete-p0", x: 30, y: 0, resourceType: "concrete", pocketCount: 3, width: 16, height: 14 });
        const totals = assignDistrictPockets([steel, concrete], "ironstone");
        const all = totals.steel + totals.concrete;
        expect(totals.steel / all).toBeGreaterThan(0.55);
        expect(totals.steel / all).toBeLessThan(0.8);
        expect(steel.seamPockets[0].resourceType).toBe("steel");
        expect(concrete.seamPockets[0].resourceType).toBe("concrete");
        // Seam tiles follow their patch, and a by-product comes with iron ore
        for (const pocket of [...steel.seamPockets, ...concrete.seamPockets]) {
            for (const tile of pocket.tiles) expect(tile.resourceType).toBe(pocket.resourceType);
            if (pocket.resourceType === "steel") expect(pocket.byproduct).toEqual({ material: "concrete", share: 0.1 });
        }
        expect(checkDistrictMaterials([steel, concrete])).toEqual([]);

        const copper = createStripMineSite({ id: "copper-exp-0", x: 0, y: 30, resourceType: "copper", pocketCount: 4, width: 20, height: 18 });
        assignDistrictPockets([copper], "copper");
        const amounts = materialAmounts([copper]);
        expect(amounts.copper).toBeGreaterThan(amounts.steel);
        expect(new Set(copper.seamPockets.map((p) => p.resourceType))).toEqual(new Set(["copper", "steel", "concrete"]));

        const limestone = createStripMineSite({ id: "oil-limestone-0", x: 40, y: 30, resourceType: "concrete", pocketCount: 2 });
        assignDistrictPockets([limestone], "oil");
        expect(limestone.seamPockets.every((p) => p.resourceType === "concrete")).toBe(true);
        // A metal patch in an oil basin is caught
        limestone.seamPockets[1].resourceType = "steel";
        expect(checkDistrictMaterials([limestone]).some((m) => m.includes("metal in an oil basin"))).toBe(true);
    });

    test("oil basins: one per start, the same way from each, away from copper", () => {
        const starts = [{ x: 40, y: 40, playerId: 0 }, { x: 215, y: 215, playerId: 1 }];
        const copper = [{ x: 128, y: 60 }, { x: 128, y: 196 }];
        const basins = planOilBasins(256, 256, starts, copper);
        expect(basins).toHaveLength(2);
        const ways = basins.map((b) => Math.hypot(b.centerX - starts[b.startIndex].x, b.centerY - starts[b.startIndex].y));
        expect(Math.abs(ways[0] - ways[1])).toBeLessThanOrEqual(1.5);
        expect(planOilBasins(40, 40, starts, copper)).toEqual([]);
    });

    test("districtAt, tint and map growth", () => {
        const d = { id: "ironstone-0", kind: "ironstone", centerX: 10, centerY: 10, radius: 5 };
        expect(districtAt([d], 12, 11)).toBe(d);
        expect(districtAt([d], 30, 30)).toBeNull();
        expect(shiftMiningDistrict(d, { dx: 4, dy: 2, tile: (t) => ({ ...t, x: t.x + 4, y: t.y + 2 }) })).toMatchObject({ centerX: 14, centerY: 12 });
        const rgba = new Uint8ClampedArray(20 * 20 * 4).fill(0);
        tintDistrictsRGBA(rgba, 20, 20, 20, 20, [d], 0.5);
        const o = (10 * 20 + 10) * 4;
        expect(rgba[o]).toBeGreaterThan(0);
        expect(rgba[0]).toBe(0);
    });

    test("10 seeds, 2/4/6/8 players, three map sizes: allowed neighbours, fair, reachable, no metal in oil", async () => {
        for (let i = 0; i < TEN_SEEDS.length; i++) {
            const seed = TEN_SEEDS[i];
            const playerCount = [2, 4, 6, 8][i % 4];
            const size = Math.max(SIZES[i % 3], smallestFor(playerCount));
            const map = await createCompetitiveGenerator(playerCount, { seed, width: size, height: size }).generateMap({ seed });
            const label = `seed ${seed}, ${playerCount} players, ${size}x${size}`;

            expect(Array.isArray(map.miningDistricts)).toBe(true);
            const kinds = map.miningDistricts.map((d) => d.kind);
            expect(kinds.filter((k) => k === "ironstone")).toHaveLength(playerCount);
            expect(kinds.filter((k) => k === "oil")).toHaveLength(playerCount);
            expect(kinds.filter((k) => k === "copper").length).toBeGreaterThanOrEqual(1);

            // Only allowed neighbours, no metal in an oil basin
            expect({ label, problems: checkDistrictMaterials(map.stripMines) }).toEqual({ label, problems: [] });
            for (const district of map.miningDistricts.filter((d) => d.kind === "oil")) {
                expect(district.seepIds.length).toBe(MINING_DISTRICT_DATA.oilBasin.seeps);
                for (const site of map.stripMines) {
                    if (!["steel", "copper"].includes(site.resourceType)) continue;
                    const inside = Math.hypot(site.centerX - district.centerX, site.centerY - district.centerY) <= district.radius;
                    expect({ label, site: site.id, inside }).toEqual({ label, site: site.id, inside: false });
                }
            }
            // An oil basin keeps away from copper: 40 tiles on large maps, less on small ones
            const minCopper = size >= 192
                ? MINING_DISTRICT_DATA.oilBasin.minFromCopperLargeTiles
                : Math.round(size * MINING_DISTRICT_DATA.oilBasin.minFromCopperShare);
            for (const oil of map.miningDistricts.filter((d) => d.kind === "oil")) {
                for (const cu of map.miningDistricts.filter((d) => d.kind === "copper")) {
                    expect(Math.hypot(oil.centerX - cu.centerX, oil.centerY - cu.centerY)).toBeGreaterThanOrEqual(minCopper);
                }
            }

            // Value per material and the way to it, per start, equal within 5 percent
            const fairness = computeDistrictFairness(map);
            for (const [key, pct] of Object.entries(fairness.maxDiffPct)) {
                expect({ label, key, fair: pct <= 5, pct }).toMatchObject({ label, key, fair: true });
            }

            // Every patch and seep in a district can be driven to from every start
            const tileMap = TileMap.fromTileGrid(mapDataToTileGrid(map, 48));
            const nav = new NavMap(tileMap).layer("tracked", MOBILE_MINE_WIDTH);
            const startComps = new Set(map.startingPositions.map((p) => nav.componentOf(tileMap.index(p.x, p.y))));
            expect(startComps.size).toBe(1);
            const comp = [...startComps][0];
            for (const site of map.stripMines) {
                for (const seam of site.seamTiles) {
                    expect({ label, site: site.id, ok: nav.componentOf(tileMap.index(seam.x, seam.y)) === comp }).toEqual({ label, site: site.id, ok: true });
                }
            }
            for (const seep of map.dieselSeeps.filter((s) => s.districtId)) {
                const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => nav.componentOf(tileMap.index(seep.x + dx, seep.y + dy)) === comp);
                expect({ label, seep: seep.id, near }).toEqual({ label, seep: seep.id, near: true });
            }
        }
    }, 240000);

    test("saves and grown maps: districts rebuild from the pits and seeps they keep", async () => {
        const map = await createCompetitiveGenerator(2, { seed: 4242, width: 128, height: 128 }).generateMap({ seed: 4242 });
        const tileMap = TileMap.fromTileGrid(mapDataToTileGrid(map, 48));
        // Match save
        const saved = deserializeMatch(serializeMatch({ world: new World(), tileMap, stripMines: map.stripMines, dieselSeeps: map.dieselSeeps }), { world: new World() });
        expect(saved.stripMines.map((s) => s.seamPockets.map((p) => p.resourceType))).toEqual(map.stripMines.map((s) => s.seamPockets.map((p) => p.resourceType)));
        expect(buildMiningDistricts({ ...saved, startingPositions: map.startingPositions })).toEqual(map.miningDistricts);
        // Map file
        const loaded = loadMapFile(saveMapFile({ tileMap, stripMines: map.stripMines, dieselSeeps: map.dieselSeeps, startingPositions: map.startingPositions }));
        expect(buildMiningDistricts(loaded)).toEqual(map.miningDistricts);
        // The tile grid the game draws carries them
        expect(mapDataToTileGrid(map, 48).miningDistricts).toEqual(map.miningDistricts);
        // A grown map: everything moves together
        const shift = tileMap.grow("northeast");
        const grown = buildMiningDistricts({
            stripMines: map.stripMines.map((s) => shiftStripMineSite(s, shift)),
            dieselSeeps: map.dieselSeeps.map((s) => shiftDieselSeep(s, shift)),
            startingPositions: map.startingPositions.map((p) => shift.tile(p))
        });
        expect(grown).toEqual(map.miningDistricts.map((d) => shiftMiningDistrict(d, shift)));
    }, 60000);
});
