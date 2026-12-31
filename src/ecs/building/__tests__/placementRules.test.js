/**
 * Tests for B02: Building placement rules and DS12 footprint ghost.
 */

import { TERRAIN, TILE_FLAGS, TileMap } from "../../../map/TileMap.js";
import { BuildingComponent, TransformComponent } from "../../Component.js";
import { World } from "../../World.js";
import {
    DEFAULT_BUILD_RADIUS_TILES,
    PLACEMENT_REASONS,
    evaluateBuildingPlacement,
    extractFriendlyBuildingFootprints,
    footprintDistanceTiles
} from "../placementRules.js";
import { GHOST_ALPHA, PlacementGhost } from "../../../ui/PlacementGhost.js";

function createMockGraphics() {
    const mock = {
        clear: jest.fn(() => mock),
        rect: jest.fn(() => mock),
        circle: jest.fn(() => mock),
        arc: jest.fn(() => mock),
        ellipse: jest.fn(() => mock),
        fill: jest.fn(() => mock),
        stroke: jest.fn(() => mock),
        moveTo: jest.fn(() => mock),
        lineTo: jest.fn(() => mock)
    };
    return mock;
}

describe("placementRules (B02)", () => {
    const friendlyHq = [{ id: 1, buildingType: "hq", tx: 10, ty: 10, width: 3, height: 3, buildRadiusTiles: DEFAULT_BUILD_RADIUS_TILES }];

    test("allows clear passable ground near friendly buildings", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        const res = evaluateBuildingPlacement({
            tileMap: map,
            tx: 15,
            ty: 10,
            width: 3,
            height: 2,
            friendlyBuildings: friendlyHq
        });
        expect(res.valid).toBe(true);
        expect(res.reason).toBe(PLACEMENT_REASONS.OK);
        expect(res.nearBase).toBe(true);
        expect(res.cells).toEqual([
            [true, true, true],
            [true, true, true]
        ]);
        expect(res.blockedTiles).toHaveLength(0);
    });

    test("rejects placement too far from friendly buildings", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        const res = evaluateBuildingPlacement({
            tileMap: map,
            tx: 24,
            ty: 24,
            width: 2,
            height: 2,
            friendlyBuildings: friendlyHq
        });
        expect(res.valid).toBe(false);
        expect(res.nearBase).toBe(false);
        expect(res.reason).toBe(PLACEMENT_REASONS.TOO_FAR_FROM_BASE);
        expect(res.cells).toEqual([
            [false, false],
            [false, false]
        ]);
    });

    test("marks individual blocked tiles red while free tiles stay green", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        map.setTerrain(16, 11, TERRAIN.WATER);
        map.setFlag(15, 10, TILE_FLAGS.UNBUILDABLE);

        const res = evaluateBuildingPlacement({
            tileMap: map,
            tx: 15,
            ty: 10,
            width: 2,
            height: 2,
            friendlyBuildings: friendlyHq
        });
        expect(res.valid).toBe(false);
        expect(res.reason).toBe(PLACEMENT_REASONS.BLOCKED_TERRAIN);
        expect(res.cells).toEqual([
            [false, true],
            [true, false]
        ]);
        expect(res.blockedTiles).toHaveLength(2);
    });

    test("rejects elevation mismatches, buildings, and ground kept free for another building", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        map.setElevation(16, 10, 2);
        const elevRes = evaluateBuildingPlacement({
            tileMap: map, tx: 15, ty: 10, width: 2, height: 1, friendlyBuildings: friendlyHq
        });
        expect(elevRes.valid).toBe(false);
        expect(elevRes.reason).toBe(PLACEMENT_REASONS.ELEVATION_MISMATCH);

        const map2 = new TileMap({ width: 32, height: 32, tileSize: 48 });
        map2.setBuildingOccupancy(99, 15, 10, 1, 1);
        const bRes = evaluateBuildingPlacement({
            tileMap: map2, tx: 15, ty: 10, width: 2, height: 1, friendlyBuildings: friendlyHq
        });
        expect(bRes.valid).toBe(false);
        expect(bRes.reason).toBe(PLACEMENT_REASONS.OCCUPIED_BUILDING);

        const map3 = new TileMap({ width: 32, height: 32, tileSize: 48 });
        map3.reserveSites("building", new Map([["mine", { tx: 15, ty: 10, width: 1, height: 1 }]]));
        expect(evaluateBuildingPlacement({
            tileMap: map3, tx: 15, ty: 10, width: 1, height: 1, friendlyBuildings: friendlyHq
        }).reason).toBe(PLACEMENT_REASONS.OCCUPIED_SITE);

        // The site that asks doesn't stand in its own way
        expect(evaluateBuildingPlacement({
            tileMap: map3, tx: 15, ty: 10, width: 1, height: 1, friendlyBuildings: friendlyHq, site: "mine"
        }).valid).toBe(true);
    });

    test("uses live expansion dimensions and falls back to civilian tile dimensions", () => {
        const world = new World();
        const add = (type, dimensions) => {
            const entity = world.createEntity();
            entity.addComponent(Object.assign(new BuildingComponent(type, "factionA"), dimensions));
            entity.addComponent(new TransformComponent(10 * 48, 10 * 48));
        };
        add("airfield", { footprintWidth: 6 * 48, footprintHeight: 4 * 48 });
        add("town-home", { width: 4, height: 2 });
        const footprints = extractFriendlyBuildingFootprints(world, "factionA", 48, {
            airfield: { width: 3, height: 3 }
        });
        expect(footprints).toMatchObject([
            { buildingType: "airfield", tx: 7, ty: 8, width: 6, height: 4 },
            { buildingType: "town-home", tx: 8, ty: 9, width: 4, height: 2 }
        ]);
    });

    test("rejects out-of-bounds footprints and extracts friendly footprints only", () => {
        const map = new TileMap({ width: 20, height: 20, tileSize: 48 });
        const res = evaluateBuildingPlacement({
            tileMap: map,
            tx: 19,
            ty: 19,
            width: 2,
            height: 2,
            friendlyBuildings: [{ tx: 15, ty: 15, width: 2, height: 2 }]
        });
        expect(res.valid).toBe(false);
        expect(res.reason).toBe(PLACEMENT_REASONS.OUT_OF_BOUNDS);
        expect(footprintDistanceTiles({ tx: 0, ty: 0, width: 2, height: 2 }, { tx: 5, ty: 0, width: 2, height: 2 })).toBe(3);

        const world = new World();
        const a = world.createEntity();
        a.addComponent(new BuildingComponent("hq", "factionA"));
        a.addComponent(new TransformComponent(3 * 48, 3 * 48));
        const b = world.createEntity();
        b.addComponent(new BuildingComponent("hq", "factionB"));
        b.addComponent(new TransformComponent(10 * 48, 10 * 48));
        const footprints = extractFriendlyBuildingFootprints(world, "factionA", 48, { hq: { width: 3, height: 3 } });
        expect(footprints).toHaveLength(1);
        expect(footprints[0].buildingType).toBe("hq");
    });
});

describe("PlacementGhost (B02, DS12)", () => {
    test("retains extended build reach and switches to part-specific evaluation", () => {
        const map = new TileMap({ width: 64, height: 32, tileSize: 48 });
        const ghost = new PlacementGhost({ tileMap: map });
        const friendly = [{ tx: 2, ty: 10, width: 3, height: 3, buildRadiusTiles: 6 }];
        ghost.begin("turret", { width: 2, height: 2, buildRadiusTiles: 30 });
        expect(ghost.updateAtTile(25, 10, friendly).valid).toBe(true);

        const partResult = { valid: false, footprint: { tx: 25, ty: 10, width: 1, height: 1 }, cells: [] };
        const evaluatePart = jest.fn(() => partResult);
        ghost.begin("runway-piece", {
            partDef: { partOf: ["airfield"], partKind: "runway" },
            evaluatePart,
            buildRadiusTiles: 30
        });
        expect(ghost.updateAtTile(25, 10, friendly)).toBe(partResult);
        expect(evaluatePart).toHaveBeenCalledWith(25, 10, null);
    });

    test("uses 72% alpha, draws grid + range circles, and gates confirm/refuse", () => {
        expect(GHOST_ALPHA).toBe(0.72);
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        map.setTerrain(15, 10, TERRAIN.CLIFF);
        const graphics = createMockGraphics();
        const rangeGraphics = createMockGraphics();
        const onConfirm = jest.fn();
        const onRefused = jest.fn();
        const friendly = [{ tx: 10, ty: 10, width: 3, height: 3 }];

        const ghost = new PlacementGhost({
            tileMap: map,
            graphics,
            rangeGraphics,
            onConfirm,
            onRefused
        });
        ghost.begin("turret", { width: 2, height: 2, weaponRangeTiles: 5 });

        // Blocked tile at (15, 10) -> refusal
        ghost.updateAtTile(15, 10, friendly);
        expect(rangeGraphics.arc).toHaveBeenCalled();
        expect(graphics.rect).toHaveBeenCalled();
        expect(ghost.tryPlace()).toBe(false);
        expect(onRefused).toHaveBeenCalledTimes(1);
        expect(onConfirm).not.toHaveBeenCalled();

        // Valid clear area at (15, 12) -> confirm
        ghost.updateAtTile(15, 12, friendly);
        expect(ghost.tryPlace()).toBe(true);
        expect(onConfirm).toHaveBeenCalledTimes(1);

        ghost.cancel();
        expect(ghost.tryPlace()).toBe(false);
    });
});
