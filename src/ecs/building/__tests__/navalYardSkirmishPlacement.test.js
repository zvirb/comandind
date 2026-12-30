/** @jest-environment node */

import fs from "node:fs";
import path from "node:path";
import AdvancedMapGenerator from "../../../mapgen/AdvancedMapGenerator.js";
import { mapDataToTileGrid } from "../../../rendering/terrainChunkMath.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../../map/TileMap.js";
import { hasSea } from "../../../data/matchArt.js";
import { World } from "../../World.js";
import { BuildingComponent, TransformComponent } from "../../Component.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";
import {
    COAST_REASONS,
    evaluateCoastalPlacement,
    isNearFriendlyBuilding
} from "../placementRules.js";
import { createMatchState } from "../../../game/matchState.js";

const TILE = 48;
const DATA_DIR = path.join(process.cwd(), "public", "assets", "data");
const RAW_BUILDINGS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "buildings.json"), "utf8"));
const RAW_UNITS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "units.json"), "utf8"));
const RULES = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "rules.json"), "utf8"));

function makeDefs(raw) {
    return new Map(Object.entries(raw).map(([id, def]) => [id, { id, ...def }]));
}

function makeHeadlessFactory(world, buildingDefs, unitDefs) {
    return {
        gameData: {
            buildings: buildingDefs,
            units: unitDefs,
            getTileSize: () => TILE
        },
        createBuilding(buildingType, x, y, faction) {
            const def = buildingDefs.get(buildingType);
            const e = world.createEntity();
            e.addComponent(new TransformComponent(x, y));
            const b = new BuildingComponent(buildingType, faction, def?.cost || 0);
            b.footprintWidth = (def?.width || 1) * TILE;
            b.footprintHeight = (def?.height || 1) * TILE;
            b.isHeadquarters = buildingType === "hq";
            b.blocksGround = def?.blocksGround !== false;
            e.addComponent(b);
            return world.refreshEntity(e);
        },
        createUnit() {
            return null;
        }
    };
}

describe("Naval yard and pier placement on skirmish maps", () => {
    const buildingDefs = makeDefs(RAW_BUILDINGS);
    const unitDefs = makeDefs(RAW_UNITS);
    const navalYardDef = buildingDefs.get("naval-yard");
    const pierDef = buildingDefs.get("pier");

    test("sea detection follows water mode and terrain edits after a cached land result", () => {
        const tileMap = new TileMap({ width: 12, height: 12 });
        const world = new World();
        const match = createMatchState({ factions: ["factionA"] });
        const base = new BaseBuildingSystem(world, {
            match, tileMap, buildingDefs, unitDefs, rules: RULES,
            entityFactory: makeHeadlessFactory(world, buildingDefs, unitDefs)
        });
        world.addSystem(base);
        expect(base.hasMapSea()).toBe(false);
        match.acrossWaterKind = "two-shores";
        expect(base.hasMapSea()).toBe(true);
        match.acrossWaterKind = null;
        expect(base.hasMapSea()).toBe(false);
        for (let x = 0; x < tileMap.width; x++) tileMap.setTerrain(x, 4, TERRAIN.WATER);
        expect(base.hasMapSea()).toBe(true);
        world.destroy();
    });

    test("isNearFriendlyBuilding honors larger candidate buildDistance over HQ default radius 6", () => {
        const hq = [{ id: 1, buildingType: "hq", tx: 10, ty: 10, width: 3, height: 3, buildRadiusTiles: 6 }];
        expect(isNearFriendlyBuilding({
            tx: 40,
            ty: 10,
            width: 6,
            height: 4,
            friendlyBuildings: hq,
            buildRadiusTiles: 45
        })).toBe(true);
        expect(isNearFriendlyBuilding({
            tx: 40,
            ty: 10,
            width: 6,
            height: 4,
            friendlyBuildings: hq,
            buildRadiusTiles: 6
        })).toBe(false);
    });

    test("allows SHORE on the inner water transition row while requiring WATER on the outermost row", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
        // Land rows 0..15, inner shore row 16, open water rows 17..31.
        for (let x = 0; x < 32; x++) {
            map.setTerrain(x, 16, TERRAIN.SHORE);
            for (let y = 17; y < 32; y++) map.setTerrain(x, y, TERRAIN.WATER);
        }
        const okRes = evaluateCoastalPlacement({
            tileMap: map,
            tx: 10,
            ty: 14, // land: 14-15 (GROUND), inner water row: 16 (SHORE), outer water row: 17 (WATER)
            def: navalYardDef,
            facing: 2,
            allowInitialBase: true
        });
        expect(okRes.valid).toBe(true);

        // Shift up by 1 so the outermost row (ty=16) is SHORE instead of WATER -> must reject.
        const badRes = evaluateCoastalPlacement({
            tileMap: map,
            tx: 10,
            ty: 13,
            def: navalYardDef,
            facing: 2,
            allowInitialBase: true
        });
        expect(badRes.valid).toBe(false);
        expect(badRes.reason).toBe(COAST_REASONS.BAD_WATER_SIDE);
    });

    test("BaseBuildingSystem places rotated naval yards and piers with deck flags", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
        for (let y = 0; y < 32; y++) {
            for (let x = 16; x < 32; x++) map.setTerrain(x, y, TERRAIN.WATER);
        }
        const world = new World();
        const match = createMatchState({ players: [{ id: "factionA", faction: "factionA" }] });
        const factory = makeHeadlessFactory(world, buildingDefs, unitDefs);
        const base = new BaseBuildingSystem(world, {
            match,
            tileMap: map,
            entityFactory: factory,
            buildingDefs,
            unitDefs,
            rules: RULES,
            playerId: "factionA",
            playerFaction: "factionA"
        });
        world.addSystem(base);
        const hq = factory.createBuilding("hq", 10 * TILE, 12 * TILE, "factionA");
        map.setBuildingOccupancy(hq.id, 8, 10, 4, 4);

        const yard = base.yardOf("factionA");
        yard.ready.push("naval-yard", "pier");
        yard.readyEntries.push(
            { itemId: "naval-yard", payer: hq.id, paid: {} },
            { itemId: "pier", payer: hq.id, paid: {} }
        );

        // East-facing 6x4 naval yard rotates to 4x6 (land cols 14-15, water cols 16-17).
        const yardCheck = base.evaluate("factionA", "naval-yard", 14, 10, hq.id);
        expect(yardCheck.valid).toBe(true);
        expect(yardCheck.facing).toBe(1);
        expect(yardCheck.footprint).toEqual({ tx: 14, ty: 10, width: 4, height: 6 });
        expect(base.placeBuilding("factionA", "naval-yard", 14, 10, hq.id)).toBe(true);

        const placedYard = [...world.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "naval-yard");
        expect(placedYard).toBeTruthy();
        expect(placedYard.getComponent(BuildingComponent).footprintWidth).toBe(4 * TILE);
        expect(placedYard.getComponent(BuildingComponent).footprintHeight).toBe(6 * TILE);
        expect(placedYard.getComponent(BuildingComponent).facing).toBe(1);
        expect(placedYard.getComponent(BuildingComponent).coastFacing).toBe(1);
        expect(map.getBuildingAt(17, 15)).toBe(placedYard.id);

        // East-facing 2x6 pier rotates to 6x2 (land cols 14-15, water cols 16-19).
        const pierCheck = base.evaluate("factionA", "pier", 14, 20, hq.id);
        expect(pierCheck.valid).toBe(true);
        expect(pierCheck.footprint).toEqual({ tx: 14, ty: 20, width: 6, height: 2 });
        expect(base.placeBuilding("factionA", "pier", 14, 20, hq.id)).toBe(true);
        expect(map.hasFlag(18, 20, TILE_FLAGS.DECK)).toBe(true);
        expect(pierDef.width).toBe(2);

        const alias = "test-pier";
        buildingDefs.set(alias, { ...pierDef, id: alias, capabilities: ["pier"] });
        const aliasPier = base.putUp(alias, "factionA", { tx: 20, ty: 25, width: 2, height: 2 });
        expect(map.hasFlag(20, 25, TILE_FLAGS.DECK)).toBe(true);
        base.clearPartFootprint(aliasPier);
        expect(map.hasFlag(20, 25, TILE_FLAGS.DECK)).toBe(false);
        buildingDefs.delete(alias);
    });

    test.each([
        { label: "coast", waterMode: "coast", acrossWaterKind: null },
        { label: "islands", waterMode: "islands", acrossWaterKind: null },
        { label: "two-shores", waterMode: "land", acrossWaterKind: "two-shores" },
        { label: "atw-islands", waterMode: "land", acrossWaterKind: "islands" },
        { label: "great-river", waterMode: "land", acrossWaterKind: "great-river" }
    ])("generated skirmish map ($label) offers and allows placing a naval-yard from HQ", async ({ waterMode, acrossWaterKind }) => {
        const gen = new AdvancedMapGenerator();
        const data = await gen.generateMap({
            width: 128,
            height: 128,
            algorithm: "skirmish",
            climate: "temperate",
            playerCount: 2,
            seed: 42,
            waterMode,
            acrossWaterKind
        });
        const grid = mapDataToTileGrid(data, TILE);
        const map = TileMap.fromTileGrid(grid);
        expect(hasSea({ tiles: map.terrain, width: map.width, acrossWaterKind: map.acrossWaterKind })).toBe(true);

        const world = new World();
        const match = createMatchState({ players: [{ id: "factionA", faction: "factionA" }] });
        const factory = makeHeadlessFactory(world, buildingDefs, unitDefs);
        const base = new BaseBuildingSystem(world, {
            match,
            tileMap: map,
            entityFactory: factory,
            buildingDefs,
            unitDefs,
            rules: RULES,
            playerId: "factionA",
            playerFaction: "factionA"
        });
        world.addSystem(base);
        expect(base.hasMapSea()).toBe(true);
        expect(base.optionsOf("factionA").some((o) => o.id === "naval-yard")).toBe(true);

        const start = data.startingPositions[0];
        const hq = factory.createBuilding("hq", start.x * TILE, start.y * TILE, "factionA");
        map.setBuildingOccupancy(hq.id, start.x - 1, start.y - 1, 3, 3);

        let validSpot = null;
        for (let y = Math.max(0, start.y - 50); y < Math.min(128, start.y + 50) && !validSpot; y++) {
            for (let x = Math.max(0, start.x - 50); x < Math.min(128, start.x + 50); x++) {
                const check = base.evaluate("factionA", "naval-yard", x, y, hq.id);
                if (check.valid) {
                    validSpot = { x, y, check };
                    break;
                }
            }
        }
        expect(validSpot).not.toBeNull();

        const yard = base.yardOf("factionA");
        yard.ready.push("naval-yard");
        yard.readyEntries.push({ itemId: "naval-yard", payer: hq.id, paid: {} });
        expect(base.placeBuilding("factionA", "naval-yard", validSpot.x, validSpot.y, hq.id)).toBe(true);
    }, 30000);
});
