import { readFileSync } from "node:fs";
import { NavMap } from "../../../pathfinding/NavMap.js";
import { TileMap } from "../../../map/TileMap.js";
import { PlacementGhost } from "../../../ui/PlacementGhost.js";
import { closedWaysOut, laneBetween, mayTouch, missingStreet, snapToLane, useOfPlace, wayOutOf } from "../streets.js";

const defs = new Map(Object.entries(JSON.parse(readFileSync("public/assets/data/buildings.json", "utf8"))));
const at = (buildingType, tx, ty) => ({ buildingType, tx, ty, width: defs.get(buildingType).width, height: defs.get(buildingType).height });

function newMap(size = 48) {
    const tileMap = new TileMap({ width: size, height: size });
    return { tileMap, build(type, tx, ty) {
        const building = at(type, tx, ty);
        tileMap.setBuildingOccupancy(this.next = (this.next ?? 0) + 1, tx, ty, building.width, building.height);
        return building;
    } };
}

describe("streets between buildings (B19)", () => {
    test("counts the free tiles between two footprints, also across a corner", () => {
        const a = { tx: 10, ty: 10, width: 2, height: 2 };
        expect(laneBetween(a, { tx: 12, ty: 10, width: 2, height: 2 })).toBe(0);
        expect(laneBetween(a, { tx: 12, ty: 12, width: 2, height: 2 })).toBe(0);
        expect(laneBetween(a, { tx: 5, ty: 9, width: 3, height: 3 })).toBe(2);
        expect(laneBetween(a, { tx: 13, ty: 16, width: 1, height: 1 })).toBe(4);
    });

    test("two tiles are a street, three in front of a factory, and walls and guns may touch", () => {
        const power = at("power", 10, 10);
        expect(missingStreet(at("power", 12, 10), "power", [power], defs)).toBe(2);
        expect(missingStreet(at("power", 14, 10), "power", [power], defs)).toBe(0);
        const factory = at("factory", 10, 10);
        expect(missingStreet(at("power", 11, 17), "power", [factory], defs)).toBeGreaterThan(0);
        expect(missingStreet(at("power", 11, 18), "power", [factory], defs)).toBe(0);
        expect(missingStreet(at("power", 17, 11), "power", [factory], defs)).toBe(0);
        for (const type of ["wall", "turret", "searchlight-tower"]) {
            expect(mayTouch(type, defs)).toBe(true);
            expect(missingStreet(at(type, 15, 11), type, [factory], defs)).toBe(0);
        }
    });

    test("power goes to the back of the base, factories to the side of the map's middle", () => {
        const { tileMap } = newMap();
        const T = tileMap.tileSize;
        const use = (buildingType, x) => useOfPlace({ buildingType, buildingDefs: defs, tileMap, center: { x: 8 * T, y: 24 * T }, x: x * T, y: 24 * T });
        expect(use("power", 2)).toBeLessThan(use("power", 14));
        expect(use("factory", 14)).toBeLessThan(use("factory", 2));
        expect(use("barracks", 14)).toBe(use("barracks", 2));
    });

    test("names the factory whose last way out a new building closes, and only then", () => {
        const map = newMap();
        const factory = map.build("factory", 20, 20);
        // Walls all round, two tiles off, with one opening to the south
        for (let i = 17; i <= 27; i++) {
            map.build("wall", i, 17);
            if (i > 17) map.build("wall", 17, i);
            if (i > 17) map.build("wall", 27, i);
        }
        const nav = new NavMap(map.tileMap);
        expect(wayOutOf(nav, factory)).toMatchObject({ dx: 0, dy: 1 });
        const closing = { tx: 18, ty: 26, width: 9, height: 2 };
        expect(closedWaysOut(nav, closing, "barracks", [factory], defs)).toEqual([factory]);
        expect(closedWaysOut(nav, { ...closing, ty: 32 }, "barracks", [factory], defs)).toEqual([]);
        expect(closedWaysOut(nav, { ...closing, tx: 38, ty: 26, width: 4 }, "barracks", [factory], defs)).toEqual([]);
    });

    test("the ghost leaves a lane of one tile, and goes wall to wall when asked", () => {
        const map = newMap();
        const power = map.build("power", 20, 20);
        const ghost = new PlacementGhost({ tileMap: map.tileMap });
        const T = map.tileMap.tileSize;
        ghost.begin("power", { width: 2, height: 2, streets: { neighbours: [power], buildingDefs: defs, nav: null } });
        const beside = [23 * T, 21 * T, [power]];
        expect(ghost.updateAtWorld(...beside)).toMatchObject({ valid: true, snapped: true, footprint: { tx: 23, ty: 20 } });
        expect(ghost.updateAtWorld(...beside, { wallToWall: true }).footprint).toMatchObject({ tx: 22, ty: 20 });
        expect(ghost.updateAtWorld(25 * T, 21 * T, [power])).toMatchObject({ snapped: false, footprint: { tx: 24, ty: 20 } });
        ghost.begin("wall", { streets: { neighbours: [power], buildingDefs: defs, nav: null } });
        expect(ghost.updateAtWorld(22.5 * T, 20.5 * T, [power]).footprint).toMatchObject({ tx: 22, ty: 20 });
    });

    test("without a lane in reach the building stays under the pointer", () => {
        const spot = at("power", 22, 20);
        expect(snapToLane(spot, "power", [at("power", 20, 20)], defs, () => false)).toEqual(spot);
    });

    test("the ghost says whose way out it closes, and may still be placed", () => {
        const map = newMap();
        const factory = map.build("factory", 20, 20);
        for (let i = 17; i <= 27; i++) {
            map.build("wall", i, 17);
            if (i > 17) map.build("wall", 17, i);
            if (i > 17) map.build("wall", 27, i);
        }
        const placed = jest.fn();
        const ghost = new PlacementGhost({ tileMap: map.tileMap, onConfirm: placed });
        ghost.begin("hq", { width: 9, height: 2, streets: { neighbours: [factory], buildingDefs: defs, nav: new NavMap(map.tileMap) } });
        const evaluation = ghost.updateAtTile(18, 26, [factory]);
        expect(evaluation.previewSummary).toContain(defs.get("factory").name);
        expect(ghost.tryPlace()).toBe(true);
        expect(placed).toHaveBeenCalled();
    });
});
