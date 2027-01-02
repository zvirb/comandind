/** Ten bases as a computer player puts them up, on uneven ground (B19): streets between all buildings, a way out for every vehicle. */

import fs from "node:fs";
import { Entity } from "../../ecs/Entity.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { World } from "../../ecs/World.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { findUnitExit } from "../../ecs/building/unitExit.js";
import { extractFriendlyBuildingFootprints } from "../../ecs/building/placementRules.js";
import { laneBetween, missingStreet, sendsOutVehicles } from "../../ecs/building/streets.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { movementClassOf, navWidthOf, normalizeDefinitions } from "../../data/gameData.js";
import { basesOf } from "../../game/baseStocks.js";
import { createMatchState } from "../../game/matchState.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { findBuildingPlacementNearBase } from "../logistics/LineNetworkController.js";
import { findExpandedBasePlacement } from "../SkirmishMatchAI.js";

const T = 48;
const SIZE = 72;
const ORDER = ["power", "refinery", "barracks", "factory", "power", "radar", "crystal-vault", "factory", "power", "repair", "tech", "barracks", "power", "crystal-vault", "factory", "power"];
const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const units = normalizeDefinitions(read("units"), "units");
const buildings = normalizeDefinitions(read("buildings"), "buildings");
const rules = read("rules");
const gameData = {
    units, buildings, rules,
    getUnitInfo: (id) => units.get(id) ?? null,
    getBuildingInfo: (id) => buildings.get(id) ?? null,
    getWeaponInfo: () => null,
    getArmourInfo: () => null,
    getFactionColor: () => 0xff0000,
    getTileSize: () => T
};

/** A base on a map with lakes that differ from seed to seed. */
function putUpBase(seed) {
    Entity.nextId = 1;
    const tileMap = new TileMap({ width: SIZE, height: SIZE, tileSize: T });
    const home = { tx: 22 + seed * 3 % 20, ty: 24 + seed * 7 % 18 };
    let n = seed * 7919;
    const random = (limit) => (n = (n * 1103515245 + 12345) % 2147483648) % limit;
    for (let lake = 0; lake < 7; lake++) {
        const [lx, ly] = [random(SIZE - 6), random(SIZE - 6)];
        if (laneBetween({ ...home, width: 5, height: 5 }, { tx: lx, ty: ly, width: 5, height: 4 }) < 5) continue;
        for (let y = ly; y < ly + 4; y++) for (let x = lx; x < lx + 5; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
    }
    const world = new World();
    const match = createMatchState({ startingCredits: 5000, startingResources: rules.startingResources, factions: ["factionA"] });
    const entityFactory = new EntityFactory(world, gameData, null, { headless: true });
    const pathfinding = new PathfindingSystem(world, tileMap);
    world.addSystem(pathfinding);
    world.addSystem(new BaseStockSystem(world, { match, tileSize: T, buildingDefs: buildings }));
    const power = new PowerSystem(world, { buildingDefs: buildings, tileSize: T, match, rules });
    world.addSystem(power);
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs: buildings, unitDefs: units, rules, power, pathfinding });
    world.addSystem(base);
    entityFactory.createBuilding("hq", (home.tx + 2.5) * T, (home.ty + 2.5) * T, "factionA");
    world.update(1 / 15);
    const unplaced = [];
    for (const type of ORDER) {
        const at = basesOf(match, "factionA")[0];
        const spot = findBuildingPlacementNearBase(base, "factionA", type, at) ?? findExpandedBasePlacement(base, "factionA", type, at);
        if (spot) entityFactory.createBuilding(type, spot.x, spot.y, "factionA");
        else unplaced.push(type);
        world.update(1 / 15);
    }
    const footprints = extractFriendlyBuildingFootprints(world, "factionA", T, buildings);
    return { nav: pathfinding.nav, footprints, unplaced, world, base, tileMap, home: basesOf(match, "factionA")[0] };
}

test.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])("base %i has room for everything, a street round each building and a way out for each vehicle", (seed) => {
    const { nav, footprints, unplaced, world } = putUpBase(seed);
    expect(unplaced).toEqual([]);
    expect(footprints).toHaveLength(ORDER.length + 1);
    const tight = footprints.filter((one, i) => missingStreet(one, one.buildingType, footprints.slice(i + 1), buildings) > 0);
    expect(tight.map(({ buildingType }) => buildingType)).toEqual([]);
    const vehicles = [...units.values()].filter((unit) => ["tracked", "wheeled"].includes(movementClassOf(unit)));
    expect(vehicles.length).toBeGreaterThan(5);
    for (const building of footprints.filter(({ buildingType }) => sendsOutVehicles(buildingType, buildings) || buildingType === "hq" || buildingType === "repair")) {
        for (const unit of vehicles) {
            const movement = { movementClass: movementClassOf(unit), navWidth: navWidthOf(unit) };
            expect([building.buildingType, unit.id, findUnitExit({ nav, building, movement }) !== null]).toEqual([building.buildingType, unit.id, true]);
        }
    }
    world.destroy();
});

test("the search round every building of a full base finds a spot, rather beside a road than on it (B51)", () => {
    const { base, tileMap, home, world } = putUpBase(1);
    const roadsUnder = ({ tx, ty }) => {
        let count = 0;
        for (let y = ty; y < ty + 3; y++) for (let x = tx; x < tx + 3; x++) if (tileMap.getTerrain(x, y) === TERRAIN.ROAD) count++;
        return count;
    };
    const before = findExpandedBasePlacement(base, "factionA", "power", home);
    expect(before).toEqual({ tx: expect.any(Number), ty: expect.any(Number), x: expect.any(Number), y: expect.any(Number) });
    for (let y = before.ty; y < before.ty + 3; y++) for (let x = before.tx; x < before.tx + 3; x++) tileMap.setTerrain(x, y, TERRAIN.ROAD);
    expect(roadsUnder(findExpandedBasePlacement(base, "factionA", "power", home))).toBeLessThan(9);
    world.destroy();
});
