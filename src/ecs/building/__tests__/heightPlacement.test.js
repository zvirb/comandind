/** Base building across height levels (B39, Q89, Q90). */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { createMatchState } from "../../../game/matchState.js";
import { TILE_FLAGS, TileMap } from "../../../map/TileMap.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { PowerSystem } from "../../economy/PowerSystem.js";
import { World } from "../../World.js";
import { BUILD_MESSAGES, BaseBuildingSystem } from "../BaseBuildingSystem.js";
import { CLIFF_SETBACK_TILES, PLACEMENT_REASONS, evaluateBuildingPlacement, evaluateHeightRules, guardsRim } from "../placementRules.js";
import { VisibilityGrid } from "../../../fog/VisibilityGrid.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

/** Raise (or lower) a rectangle of tiles to `level`. */
function raise(tileMap, x0, y0, x1, y1, level) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tileMap.setHeight(x, y, level);
}

function setUp() {
    const world = new World();
    const tileMap = new TileMap({ width: 90, height: 40, tileSize: T });
    const match = createMatchState({ startingResources: { concrete: 99, steel: 99, copper: 99 } });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs, rules, power, pathfinding });
    for (const system of [pathfinding, power, base]) world.addSystem(system);
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) world.update(1 / 15);
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, "factionA", { tx, ty, width, height });
    };
    const evaluate = (type, tx, ty) => base.evaluate("factionA", type, tx, ty);
    return { world, tileMap, base, pathfinding, run, put, evaluate };
}

describe("plateaus and pits (pure rules)", () => {
    test.each([1, 2, 3, 4, 5, 6])("a building stands on a level +%i plateau, back from its rim", (level) => {
        const map = new TileMap({ width: 30, height: 30, tileSize: T });
        raise(map, 5, 5, 20, 20, level);
        const inside = evaluateBuildingPlacement({ tileMap: map, tx: 8, ty: 8, width: 3, height: 3, allowInitialBase: true });
        expect(inside.valid).toBe(true);
        expect(evaluateHeightRules({ tileMap: map, footprint: inside.footprint }).reason).toBe(PLACEMENT_REASONS.OK);
        expect(map.getElevation(8, 8)).toBe(level);
    });

    test("a footprint across two levels is refused, tile by tile", () => {
        const map = new TileMap({ width: 30, height: 30, tileSize: T });
        raise(map, 10, 0, 29, 29, 2);
        const check = evaluateBuildingPlacement({ tileMap: map, tx: 8, ty: 8, width: 4, height: 2, allowInitialBase: true });
        expect(check).toMatchObject({ valid: false, reason: PLACEMENT_REASONS.ELEVATION_MISMATCH });
        expect(check.cells[0]).toEqual([true, true, false, false]);
    });

    test("one tile of flat ground must lie between a building and a sheer drop", () => {
        const map = new TileMap({ width: 30, height: 30, tileSize: T });
        raise(map, 5, 5, 20, 20, 3);
        expect(CLIFF_SETBACK_TILES).toBe(1);
        const at = (tx, ty, w = 2, h = 2) => evaluateHeightRules({ tileMap: map, footprint: { tx, ty, width: w, height: h } });
        // Right on the rim (west edge at tile 5)
        const rim = at(5, 10);
        expect(rim.reason).toBe(PLACEMENT_REASONS.CLIFF_RIM);
        expect(rim.cells).toEqual([[false, true], [false, true]]);
        // One tile back: the drop is two tiles away
        expect(at(6, 10).reason).toBe(PLACEMENT_REASONS.OK);
        // A corner: the diagonal drop counts too
        expect(at(19, 19).reason).toBe(PLACEMENT_REASONS.CLIFF_RIM);
        expect(at(18, 18).reason).toBe(PLACEMENT_REASONS.OK);
        // Walls and defences guard the rim
        expect(evaluateHeightRules({ tileMap: map, footprint: { tx: 5, ty: 10, width: 1, height: 1 }, guardsRim: true }).reason).toBe(PLACEMENT_REASONS.OK);
    });

    test("a ramp down is no drop, and the foot of a cliff is no rim", () => {
        const map = new TileMap({ width: 30, height: 30, tileSize: T });
        raise(map, 5, 5, 20, 20, 1);
        for (let y = 10; y <= 12; y++) map.setFlag(4, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
        const by = (tx, ty) => evaluateHeightRules({ tileMap: map, footprint: { tx, ty, width: 1, height: 1 } }).reason;
        expect(by(5, 11)).toBe(PLACEMENT_REASONS.OK); // the ramp tile west of it is lower but drivable
        expect(by(5, 15)).toBe(PLACEMENT_REASONS.CLIFF_RIM);
        expect(by(3, 15)).toBe(PLACEMENT_REASONS.OK); // down below, the cliff rises: nothing to fall from
    });

    test("pit floors are refused, whatever is built", () => {
        const map = new TileMap({ width: 30, height: 30, tileSize: T });
        raise(map, 5, 5, 20, 20, -2);
        const pit = evaluateHeightRules({ tileMap: map, footprint: { tx: 10, ty: 10, width: 2, height: 2 } });
        expect(pit.reason).toBe(PLACEMENT_REASONS.PIT_FLOOR);
        expect(pit.cells.flat().every((free) => free === false)).toBe(true);
        expect(evaluateHeightRules({ tileMap: map, footprint: { tx: 10, ty: 10, width: 1, height: 1 }, guardsRim: true }).reason).toBe(PLACEMENT_REASONS.PIT_FLOOR);
    });

    test("walls, fences and defences guard rims; factories and yards do not", () => {
        for (const type of ["wall", "blast-wall", "perimeter-fence", "turret", "pillbox", "guard-tower", "searchlight-tower"]) {
            expect(guardsRim(type, buildingDefs.get(type))).toBe(true);
        }
        for (const type of ["hq", "factory", "barracks", "refinery", "power", "control-tower"]) {
            expect(guardsRim(type, buildingDefs.get(type))).toBe(false);
        }
    });
});

describe("in a match (B39)", () => {
    test("an outpost on a +3 plateau: inside yes, on the rim no, a tower on the rim yes", () => {
        const game = setUp();
        game.put("hq", 2, 10);
        raise(game.tileMap, 8, 5, 40, 30, 3);
        for (let y = 14; y <= 16; y++) game.tileMap.setFlag(8, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
        game.run(0.2);
        expect(game.evaluate("power", 10, 8)).toMatchObject({ valid: true });
        // The north rim of the plateau is row 5: row 4 below it is a sheer drop
        const rim = game.evaluate("power", 10, 5);
        expect(rim).toMatchObject({ valid: false, reason: PLACEMENT_REASONS.CLIFF_RIM });
        expect(BUILD_MESSAGES[rim.reason]).toMatch(/cliff edge/);
        expect(rim.cells[0].every((free) => free === false)).toBe(true);
        expect(game.evaluate("power", 10, 7)).toMatchObject({ valid: true }); // one flat tile back
        expect(game.evaluate("turret", 10, 5)).toMatchObject({ valid: true });
        expect(game.evaluate("wall", 9, 5)).toMatchObject({ reason: "ok", valid: true });
    });

    test("a pit floor refuses a base building with the pit message", () => {
        const game = setUp();
        game.put("hq", 2, 10);
        raise(game.tileMap, 9, 4, 30, 30, -2);
        game.run(0.2);
        const pit = game.evaluate("power", 12, 12);
        expect(pit).toMatchObject({ valid: false, reason: PLACEMENT_REASONS.PIT_FLOOR });
        expect(BUILD_MESSAGES[pit.reason]).toBe("Pit floors are for mobile mines; build on flat ground or a plateau.");
        expect(pit.cells.flat().every((free) => free === false)).toBe(true);
    });

    test("a far farm on a plateau needs a ramp up for the harvesters", () => {
        const game = setUp();
        game.put("hq", 2, 10);
        raise(game.tileMap, 20, 0, 89, 39, 1);
        game.pathfinding.nav.refresh(0, 0, 89, 39);
        game.run(0.2);
        expect(game.evaluate("farm", 30, 10)).toMatchObject({ valid: false, reason: PLACEMENT_REASONS.NO_WAY_FROM_BASE });
        for (let y = 18; y <= 21; y++) game.tileMap.setFlag(20, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
        game.pathfinding.nav.refresh(0, 0, 89, 39);
        game.run(0.2);
        expect(game.evaluate("farm", 30, 10)).toMatchObject({ reason: "ok" });
    });
});

describe("high ground sees further the deeper the ground drops (B39)", () => {
    /** An observer on a tower of `level` in the middle of flat ground at 0. */
    const reachFrom = (level, { maxLevels = 3 } = {}) => {
        const map = new TileMap({ width: 41, height: 41, tileSize: T });
        raise(map, 19, 19, 21, 21, level);
        const grid = new VisibilityGrid(41, 41, { tileMap: map, highGroundBonusTiles: 1, highGroundMaxLevels: maxLevels });
        const { offsets } = grid._offsetsFor ? grid._offsetsFor(20, 20, 6) : { offsets: grid._findOffsets(20, 20, 6) };
        let most = 0;
        for (let i = 0; i < offsets.length; i += 2) if (offsets[i + 1] === 0) most = Math.max(most, Math.abs(offsets[i]));
        return most;
    };

    test("one more tile for each level, up to the cap from rules.json", () => {
        expect(reachFrom(0)).toBe(6);
        expect(reachFrom(1)).toBe(7);
        expect(reachFrom(2)).toBe(8);
        expect(reachFrom(3)).toBe(9);
        expect(reachFrom(6)).toBe(9);
        expect(reachFrom(6, { maxLevels: 1 })).toBe(7); // the flat C16 bonus, still the grid's default
        expect(new VisibilityGrid(4, 4).highGroundMaxLevels).toBe(1);
        expect(rules.dayNight.highGroundMaxLevels).toBe(3);
    });
});
