/** @jest-environment node */
import fs from "node:fs";
import path from "node:path";
import AdvancedMapGenerator from "../../mapgen/AdvancedMapGenerator.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../map/TileMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { layoutForCheck } from "../../mapgen/townLayout.js";
import { checkTown } from "../../mapgen/townRules.js";
import { createTownRecord } from "../neutralTowns.js";
import { settleTowns } from "../townBuildUp.js";
import { LEVEL_MAX_TILES, TOWN_START_CLEAR, levelTownGround } from "../townGround.js";
import { evaluateTownPlot } from "../townPlotRules.js";

const rules = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/assets/data/town-rules.json"), "utf8"));
const check = (town) => checkTown(town, rules);

function ground(width, height = width, paint = () => {}) {
    const map = new TileMap({ width, height, tileSize: 48 });
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) map.setTerrain(x, y, TERRAIN.GROUND);
    paint(map);
    return map;
}
const fill = (map, x, y, w, h, set) => {
    for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) set(map, tx, ty);
};
const water = (map, x, y) => map.setTerrain(x, y, TERRAIN.WATER);
const STARTS = [{ x: 12, y: 48 }, { x: 84, y: 48 }];
const given = (x, y) => [createTownRecord({ id: "m", name: "M", x, y, climate: "temperate", mapW: 96, mapH: 96 })];

/** Every building in turn, as `spawnSkirmishCivilianAssets` puts them up. Returns what it would leave out. */
function leftOut(map, layouts, startPositions) {
    const out = [];
    let id = 70000;
    for (const l of layouts) {
        for (const b of l.buildings) {
            const { valid, reason } = evaluateTownPlot(map, b.x, b.y, b.w, b.h, { role: b.role, squarePos: l.center, startPositions, minStartDist: TOWN_START_CLEAR });
            if (valid) map.setBuildingOccupancy(id++, b.x, b.y, b.w, b.h);
            else out.push(`${b.buildingType} at ${b.x},${b.y}: ${reason}`);
        }
    }
    return out;
}

describe("towns that stand whole (TW51)", () => {
    for (const climate of ["temperate", "desert", "winter", "wetland"]) {
        test(`${climate}: 5 seeds on land, coast and islands for 2 and 4 players: whole towns that pass checkTown`, async () => {
            const faults = [];
            let planned = 0;
            let stand = 0;
            let towns = 0;
            let whole = 0;
            for (const waterMode of ["land", "coast", "islands"]) {
                for (const players of [2, 4]) {
                    for (const seed of [1, 2, 3, 4, 5]) {
                        const size = players === 2 ? 128 : 192;
                        const data = await new AdvancedMapGenerator().generateMap({
                            width: size, height: size, algorithm: "skirmish", climate, playerCount: players, seed, waterMode,
                            enableValidation: false, maxGenerationAttempts: 1
                        });
                        const map = TileMap.fromTileGrid(mapDataToTileGrid(data));
                        const startPositions = data.startingPositions;
                        const label = `${waterMode} ${players}p seed ${seed}`;
                        const { layouts } = settleTowns({ tileMap: map, startPositions, climate, seed, check });
                        if (layouts.length === 0) faults.push(`${label}: no town`);
                        for (const layout of layouts) {
                            const { missing, tooMuch, placementViolations } = check(layoutForCheck(layout));
                            for (const m of [...missing, ...tooMuch, ...placementViolations]) faults.push(`${label} ${layout.townId}: ${m.message}`);
                            planned += layout.planned;
                            stand += layout.buildings.length;
                            towns++;
                            if (layout.size === "small-town") whole++;
                        }
                        faults.push(...leftOut(map, layouts, startPositions).map((l) => `${label}: ${l}`));
                    }
                }
            }
            expect(faults).toEqual([]);
            expect(stand / planned).toBeGreaterThanOrEqual(0.95);
            expect(whole / towns).toBeGreaterThanOrEqual(0.9);
        }, 180000);
    }

    test("a building whose plot is wet gets another one along the same streets", () => {
        const dry = settleTowns({ tileMap: ground(96), towns: given(48, 48), check }).layouts[0];
        const pond = { x: 41, y: 42, w: 4, h: 3 };
        const map = ground(96, 96, (m) => fill(m, pond.x, pond.y, pond.w, pond.h, water));
        const wet = settleTowns({ tileMap: map, towns: given(48, 48), check }).layouts[0];
        expect(wet.center).toEqual(dry.center);
        expect(wet.buildings).toHaveLength(16);
        expect(wet.buildings.map((b) => b.buildingType).sort()).toEqual(dry.buildings.map((b) => b.buildingType).sort());
        expect(wet.buildings.map((b) => [b.x, b.y])).not.toEqual(dry.buildings.map((b) => [b.x, b.y]));
        expect(leftOut(map, [wet], [])).toEqual([]);
    });

    test("trees go from plots, square and streets, and the wood beside them stays", () => {
        const map = ground(96, 96, (m) => fill(m, 0, 0, 96, 96, (t, x, y) => t.setTerrain(x, y, TERRAIN.TREES)));
        const { layouts: [layout], changed } = settleTowns({ tileMap: map, towns: given(48, 48), check });
        for (const r of [...layout.buildings, layout.square, ...layout.streets]) {
            fill(map, r.x, r.y, r.w, r.h, (m, x, y) => expect(m.getTerrain(x, y)).toBe(TERRAIN.GROUND));
        }
        expect(changed.length).toBeGreaterThan(50);
        expect(map.terrain.filter((t) => t === TERRAIN.GROUND)).toHaveLength(changed.length);
    });

    test("small steps are levelled; hills, pits and ramps stay", () => {
        const raise = (x, y, w, h, level) => (m) => fill(m, x, y, w, h, (t, tx, ty) => t.setHeight(tx, ty, level));
        const bump = ground(96, 96, raise(50, 50, 4, 4, 1));
        expect(levelTownGround(bump, 48, 48)).toHaveLength(16);
        expect(bump.getHeight(51, 51)).toBe(0);

        const big = Math.ceil(Math.sqrt(LEVEL_MAX_TILES + 1));
        const hill = ground(96, 96, raise(50, 50, big, big, 1));
        expect(levelTownGround(hill, 48, 48)).toEqual([]);
        const pit = ground(96, 96, raise(50, 50, 3, 3, -1));
        expect(levelTownGround(pit, 48, 48)).toEqual([]);
        const climb = ground(96, 96, (m) => {
            raise(50, 50, 4, 4, 1)(m);
            m.setFlag(49, 51, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
        });
        expect(levelTownGround(climb, 48, 48)).toEqual([]);
    });

    test("where no whole town fits, a smaller one stands that is whole in its own way", () => {
        // Ground that carries houses only in a small round clearing
        const clearing = (radius) => ground(96, 96, (m) => fill(m, 0, 0, 96, 96, (t, x, y) => {
            if (Math.hypot(x - 48, y - 48) > radius) t.setFlag(x, y, TILE_FLAGS.UNBUILDABLE);
        }));
        const sizes = new Set();
        for (const radius of [5, 4.5]) {
            const map = clearing(radius);
            const { layouts } = settleTowns({ tileMap: map, startPositions: STARTS, seed: 4, check });
            for (const l of layouts) {
                sizes.add(l.size);
                const { missing, tooMuch, placementViolations } = check(layoutForCheck(l));
                expect([...missing, ...tooMuch, ...placementViolations]).toEqual([]);
            }
            expect(leftOut(map, layouts, STARTS)).toEqual([]);
        }
        expect([...sizes].sort()).toEqual(["hamlet", "village"]);
    });

    test("trying places leaves no trace: same seed, same towns, no stand-in buildings", () => {
        const make = () => ground(128, 128, (m) => {
            fill(m, 30, 30, 20, 9, water);
            fill(m, 70, 60, 4, 4, (t, x, y) => t.setHeight(x, y, 1));
        });
        const starts = [{ x: 20, y: 64 }, { x: 108, y: 64 }];
        const a = make();
        const b = make();
        const first = settleTowns({ tileMap: a, startPositions: starts, seed: 5, check });
        expect(settleTowns({ tileMap: b, startPositions: starts, seed: 5, check })).toEqual(first);
        expect(Array.from(a.terrainHeight)).toEqual(Array.from(b.terrainHeight));
        expect(a.buildingFootprints.size).toBe(0);
        expect(a.buildingGrid.some((id) => id !== 0)).toBe(false);
    });
});
