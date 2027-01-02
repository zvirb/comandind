/** @jest-environment node */
import AdvancedMapGenerator from "../../mapgen/AdvancedMapGenerator.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { placeNeutralTowns, townCountForPlayers } from "../neutralTowns.js";
import { TOWN_SITE_RULES, buildTownSiteFields, evaluateTownSite, findTownSites } from "../townSites.js";

const CLIMATES = ["temperate", "desert", "winter", "wetland"];
const KINDS = ["land", "coast", "islands"];
const SEEDS = [1, 2, 3, 4, 5];

function groundMap(width, height) {
    return new TileMap({ width, height, tileSize: 48, biome: "temperate", baseTerrain: TERRAIN.GROUND });
}

function fill(tileMap, x0, y0, w, h, terrain) {
    for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
            if (tileMap.inBounds(x, y)) tileMap.terrain[tileMap.index(x, y)] = terrain;
        }
    }
}

/** Check one placed town against the TW50 gate and return a reason, or null. */
function gateFault(tileMap, fields, town, starts) {
    const idx = tileMap.index(town.x, town.y);
    const t = tileMap.terrain[idx];
    if (t === TERRAIN.WATER || t === TERRAIN.CRYSTAL || t === TERRAIN.CLIFF) return `stands on terrain ${t}`;
    if (fields.hazardDist[idx] <= 6) return `within ${fields.hazardDist[idx]} tiles of crystal, pit or crater`;
    const ev = evaluateTownSite(tileMap, fields, town.x, town.y, {});
    if (fields.waterDist[idx] <= 6 && !ev.harbour) return `water ${fields.waterDist[idx]} tiles away on more than its harbour side`;
    const comp = fields.comp[idx];
    const startComps = new Set(starts.map((s) => fields.comp[tileMap.index(Math.round(s.x), Math.round(s.y))]));
    if (comp < 0) return "not reachable by vehicle";
    if (!startComps.has(comp) && fields.compSize[comp] < TOWN_SITE_RULES.minIslandTiles) return "on an island too small";
    return null;
}

function setSpreadPct(towns, starts) {
    const totals = starts.map((s) => towns.reduce((sum, t) => sum + Math.hypot(t.x - s.x, t.y - s.y), 0) / towns.length);
    const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
    return ((Math.max(...totals) - Math.min(...totals)) / avg) * 100;
}

describe("TW50 towns look for a good place on the map", () => {
    test("a town keeps clear of crystal and never stands in the water", () => {
        const tm = groundMap(96, 96);
        fill(tm, 44, 44, 8, 8, TERRAIN.CRYSTAL); // crystal in the middle, where towns used to go
        fill(tm, 0, 0, 96, 14, TERRAIN.WATER); // sea along the north
        const starts = [{ x: 20, y: 60 }, { x: 76, y: 60 }];
        const towns = placeNeutralTowns({ width: 96, height: 96, startPositions: starts, seed: 7, tileMap: tm });
        expect(towns.length).toBeGreaterThan(0);
        const fields = buildTownSiteFields(tm);
        for (const t of towns) {
            expect(gateFault(tm, fields, t, starts)).toBeNull();
            expect(Math.max(Math.abs(t.x - 47.5), Math.abs(t.y - 47.5))).toBeGreaterThan(6);
        }
    });

    test("a sea with one small islet gets no town, and the town count follows the land", () => {
        const sea = groundMap(96, 96);
        fill(sea, 0, 0, 96, 96, TERRAIN.WATER);
        fill(sea, 40, 40, 14, 14, TERRAIN.GROUND);
        const starts = [{ x: 47, y: 47 }];
        expect(findTownSites({ tileMap: sea, starts, maxCount: 5, seed: 3 })).toEqual([]);

        const small = groundMap(96, 96);
        fill(small, 0, 0, 96, 96, TERRAIN.WATER);
        fill(small, 8, 8, 80, 40, TERRAIN.GROUND); // 3,200 tiles of land
        const big = groundMap(160, 160);
        const s2 = [{ x: 20, y: 28 }, { x: 76, y: 28 }];
        const smallSites = findTownSites({ tileMap: small, starts: s2, maxCount: 11, seed: 3, minStartClear: 10 });
        const bigSites = findTownSites({ tileMap: big, starts: [{ x: 30, y: 80 }, { x: 130, y: 80 }], maxCount: 11, seed: 3, minStartClear: 10 });
        expect(smallSites.length).toBeLessThanOrEqual(Math.floor(3200 / TOWN_SITE_RULES.landTilesPerTown));
        expect(bigSites.length).toBeGreaterThan(smallSites.length);
    });

    test("same map and seed give the same towns", () => {
        const a = groundMap(128, 128);
        const b = groundMap(128, 128);
        const starts = [{ x: 24, y: 64 }, { x: 104, y: 64 }];
        const ta = placeNeutralTowns({ width: 128, height: 128, startPositions: starts, seed: 9, tileMap: a });
        const tb = placeNeutralTowns({ width: 128, height: 128, startPositions: starts, seed: 9, tileMap: b });
        expect(ta.map((t) => [t.x, t.y])).toEqual(tb.map((t) => [t.x, t.y]));
    });

    for (const climate of CLIMATES) {
        test(`${climate}: 5 seeds on land, coast and islands for 2 and 4 players keep every town on good ground and fair`, async () => {
            const faults = [];
            for (const waterMode of KINDS) {
                for (const players of [2, 4]) {
                    const size = players === 2 ? 128 : 192;
                    for (const seed of SEEDS) {
                        const data = await new AdvancedMapGenerator().generateMap({
                            width: size,
                            height: size,
                            algorithm: "skirmish",
                            climate,
                            playerCount: players,
                            seed,
                            waterMode,
                            enableValidation: false,
                            maxGenerationAttempts: 1
                        });
                        const tm = TileMap.fromTileGrid(mapDataToTileGrid(data));
                        const starts = data.startingPositions;
                        const towns = placeNeutralTowns({ width: size, height: size, startPositions: starts, seed, climate, tileMap: tm });
                        const label = `${climate} ${waterMode} ${players}p seed ${seed}`;
                        if (towns.length === 0) faults.push(`${label}: no town`);
                        if (towns.length > townCountForPlayers(players)) faults.push(`${label}: ${towns.length} towns`);
                        const fields = buildTownSiteFields(tm);
                        for (const t of towns) {
                            const fault = gateFault(tm, fields, t, starts);
                            if (fault) faults.push(`${label}: ${t.id} at ${t.x},${t.y} ${fault}`);
                        }
                        for (let i = 0; i < towns.length; i++) {
                            for (let j = i + 1; j < towns.length; j++) {
                                const d = Math.hypot(towns[i].x - towns[j].x, towns[i].y - towns[j].y);
                                if (d < TOWN_SITE_RULES.minTownSpacing) faults.push(`${label}: ${towns[i].id} and ${towns[j].id} only ${d.toFixed(1)} tiles apart`);
                            }
                        }
                        if (towns.length > 0) {
                            const spread = setSpreadPct(towns, starts);
                            if (spread > 10) faults.push(`${label}: players' town distances differ by ${spread.toFixed(1)}%`);
                        }
                    }
                }
            }
            expect(faults).toEqual([]);
        }, 180000);
    }
});
