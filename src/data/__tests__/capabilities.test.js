import {
    buildingCapabilitiesOf,
    canEndLine,
    dropoffTypesForFaction,
    economyComponentKind,
    findBuildingForFaction,
    findUnitForFaction,
    hasBuildingCapability,
    hasUnitCapability,
    headquartersIdForFaction,
    replacedIdsForFaction,
    resolveForFaction,
    roleOf,
    rosterForFaction,
    startingLoadoutForFaction,
    unitCapabilitiesOf
} from "../capabilities.js";
import { validateGameData } from "../dataValidation.js";
import { matchSpriteIds } from "../gameData.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { ownedBuildings, buildOptions } from "../../ecs/building/techTree.js";
import { deployMcvToYard, isConstructionYardEntity, isMcvEntity, packUpYardToMcv } from "../../ecs/deploy/McvDeploySystem.js";
import { getProducerForUnit, computeDesiredComposition } from "../../ai/army/ArmyComposer.js";
import { BuildOrderExecutor, selectBuildOrder } from "../../ai/buildOrders/buildOrders.js";
import { runHeadlessMatch } from "../../ai/headless/HeadlessMatchRunner.js";
import { createMatchState, addFactionResource } from "../../game/matchState.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { TileMap } from "../../map/TileMap.js";
import * as PIXI from "pixi.js";
import unitsRaw from "../../../public/assets/data/units.json";
import buildingsRaw from "../../../public/assets/data/buildings.json";
import weaponsRaw from "../../../public/assets/data/weapons.json";
import warheadsRaw from "../../../public/assets/data/warheads.json";
import armourRaw from "../../../public/assets/data/armour.json";
import factionsRaw from "../../../public/assets/data/factions.json";
import rulesRaw from "../../../public/assets/data/rules.json";
import emotionsRaw from "../../../public/assets/data/emotions.json";
import townRulesRaw from "../../../public/assets/data/town-rules.json";
import buildOrdersRaw from "../../../public/assets/data/buildOrders.json";

function toMap(raw) {
    const map = new Map();
    for (const [id, value] of Object.entries(raw)) {
        if (id.startsWith("_")) continue;
        map.set(id, { ...value, id });
    }
    return map;
}

function makeFakeGameData(units, buildings) {
    return {
        units,
        buildings,
        rules: rulesRaw,
        getUnitInfo: (id) => units.get(id) ?? null,
        getBuildingInfo: (id) => buildings.get(id) ?? null,
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getFactionColor: () => 0x3b82f6,
        getTileSize: () => 48
    };
}

function makeFactionA1950Defs(baseUnits, baseBuildings) {
    const units = new Map(baseUnits);
    units.set("containment-rifleman", {
        ...baseUnits.get("rifle"),
        id: "containment-rifleman",
        name: "Containment Rifleman",
        factions: ["factionA"]
    });
    units.set("line-tank", {
        ...baseUnits.get("main-tank"),
        id: "line-tank",
        name: "Line Tank",
        factions: ["factionA"]
    });

    const buildings = new Map(baseBuildings);
    buildings.set("command-post", {
        ...baseBuildings.get("hq"),
        id: "command-post",
        name: "Sector Command Post",
        factions: ["factionA"],
        capabilities: ["headquarters", "dropoff", "supply", "air-drop"]
    });
    buildings.set("ore-works", {
        ...baseBuildings.get("refinery"),
        id: "ore-works",
        name: "Cherenkovite Works",
        factions: ["factionA"],
        capabilities: ["dropoff", "supply"]
    });
    buildings.set("hut-camp", {
        ...baseBuildings.get("barracks"),
        id: "hut-camp",
        name: "Nissen Hut Camp",
        width: 3,
        height: 2,
        factions: ["factionA"],
        capabilities: ["build-infantry"]
    });
    buildings.set("tank-works", {
        ...baseBuildings.get("factory"),
        id: "tank-works",
        name: "Tank Works",
        factions: ["factionA"],
        capabilities: ["build-vehicles", "supply"]
    });
    return { units, buildings };
}

describe("F19 capabilities and per-faction rosters", () => {
    const baseUnits = toMap(unitsRaw);
    const baseBuildings = toMap(buildingsRaw);

    test("current game data passes schema validation with zero errors", () => {
        const errors = validateGameData({
            units: unitsRaw,
            buildings: buildingsRaw,
            weapons: weaponsRaw,
            warheads: warheadsRaw,
            armour: armourRaw,
            factions: factionsRaw,
            rules: rulesRaw,
            emotions: emotionsRaw,
            "town-rules": townRulesRaw
        });
        expect(errors).toEqual([]);
    });

    test("current data replaces only shipped faction-specific stand-ins and keeps default starting loadouts", () => {
        expect(new Set(replacedIdsForFaction(baseUnits, "factionA", "units"))).toEqual(
            new Set(["rifle", "rocket", "engineer", "scout", "apc", "main-tank", "special-1", "heavy-tank", "artillery", "aa", "special-2", "air", "bomber"])
        );
        expect(startingLoadoutForFaction(baseUnits, "factionA")).toEqual(["builder", "mobile-mine", "mine-truck"]);
        expect(new Set(replacedIdsForFaction(baseUnits, "factionB", "units"))).toEqual(
            new Set(["rifle", "rocket", "engineer", "scout", "light-tank", "apc", "main-tank", "heavy-tank", "special-1", "artillery", "aa", "special-2", "air", "bomber"])
        );
        expect(startingLoadoutForFaction(baseUnits, "factionB")).toEqual(["builder", "mobile-mine", "mine-truck"]);
        expect(new Set(replacedIdsForFaction(baseUnits, "factionC", "units"))).toEqual(
            new Set(["rifle", "rocket", "engineer", "scout", "light-tank", "apc", "main-tank", "heavy-tank", "special-1", "artillery", "aa", "special-2", "air", "bomber"])
        );
        expect(startingLoadoutForFaction(baseUnits, "factionC")).toEqual(["builder", "mobile-mine", "mine-truck"]);
        expect(new Set(replacedIdsForFaction(baseBuildings, "factionA", "buildings"))).toEqual(new Set(["hq", "power", "refinery", "barracks", "factory", "repair", "radar", "tech", "turret", "aa-site", "wall", "airfield", "silo", "superweapon"]));
        expect(headquartersIdForFaction(baseBuildings, "factionA")).toBe("command-post");
        expect(dropoffTypesForFaction(baseBuildings, "factionA")).toEqual(["ore-works", "supply-dump", "command-post"]);
        expect(new Set(replacedIdsForFaction(baseBuildings, "factionB", "buildings"))).toEqual(new Set(["hq", "power", "refinery", "barracks", "factory", "repair", "radar", "tech", "turret", "aa-site", "wall", "airfield", "silo", "superweapon"]));
        expect(headquartersIdForFaction(baseBuildings, "factionB")).toBe("command-trailer");
        expect(dropoffTypesForFaction(baseBuildings, "factionB")).toEqual(["crushing-yard", "supply-dump", "command-trailer"]);
        expect(new Set(replacedIdsForFaction(baseBuildings, "factionC", "buildings"))).toEqual(new Set(["hq", "power", "power-adv", "refinery", "barracks", "factory", "repair", "radar", "tech", "turret", "aa-site", "wall", "airfield", "silo", "superweapon"]));
        expect(headquartersIdForFaction(baseBuildings, "factionC")).toBe("assay-institute");
        expect(dropoffTypesForFaction(baseBuildings, "factionC")).toEqual(["assay-smelter", "supply-dump", "assay-institute"]);
        expect(baseUnits.get("train").buildMenu).toBe(false);
    });

    test("size-mismatched 1950s buildings map back to shared stand-in roles", () => {
        expect(roleOf("hut-camp", null, "factionA", "buildings")).toBe("barracks");
        expect(hasBuildingCapability({ id: "hut-camp", factions: ["factionA"] }, "build-infantry")).toBe(true);
        expect(roleOf("generator-pit", null, "factionB", "buildings")).toBe("power");
        expect(roleOf("cave-arsenal", null, "factionB", "buildings")).toBe("tech");
        expect(hasBuildingCapability({ id: "airbase", factions: ["factionA"] }, "air-drop")).toBe(true);
        expect(canEndLine({ buildingType: "command-post", faction: "factionA", isDropoff: true, isHeadquarters: true }, ["hq", "refinery"])).toBe(true);
        expect(resolveForFaction("barracks", "buildings", "factionA", new Map([...baseBuildings, ["hut-camp", { id: "hut-camp", factions: ["factionA"] }]]))).toBe("hut-camp");
    });

    test("faction-specific unit replaces its stand-in for that faction only", () => {
        const { units } = makeFactionA1950Defs(baseUnits, baseBuildings);

        const aIds = rosterForFaction(units, "factionA", "units").map((d) => d.id);
        const bIds = rosterForFaction(units, "factionB", "units").map((d) => d.id);
        const cIds = rosterForFaction(units, "factionC", "units").map((d) => d.id);

        expect(aIds).toContain("line-tank");
        expect(aIds).toContain("containment-rifleman");
        expect(aIds).not.toContain("main-tank");
        expect(aIds).not.toContain("rifle");
        expect(bIds).not.toContain("line-tank");
        expect(bIds).toContain("salvaged-tank");
        expect(bIds).not.toContain("main-tank");
        expect(cIds).not.toContain("line-tank");
        expect(cIds).toContain("precision-tank");
        expect(cIds).not.toContain("main-tank");
    });

    test("faction-specific building & unit production works only for its own faction", () => {
        const { units, buildings } = makeFactionA1950Defs(baseUnits, baseBuildings);
        const gameData = makeFakeGameData(units, buildings);
        const world = new World();
        const match = createMatchState({
            startingResources: { food: 100, concrete: 100, steel: 100, diesel: 100, copper: 100, crystal: 100, "dirty-energy": 100, "clean-energy": 100 },
            researchedTiers: [1, 2]
        });
        match.instantBuild = true;
        const entityFactory = new EntityFactory(world, gameData);
        const tileMap = new TileMap({ width: 40, height: 40, tileSize: 48 });
        const system = new BaseBuildingSystem(world, {
            match,
            tileMap,
            entityFactory,
            buildingDefs: buildings,
            unitDefs: units,
            rules: rulesRaw
        });
        world.addSystem(system);

        // Menus reflect per-faction replacement
        const aMenu = system.optionsOf("factionA").map((o) => o.id);
        const bMenu = system.optionsOf("factionB").map((o) => o.id);
        expect(aMenu).toContain("ore-works");
        expect(aMenu).toContain("tank-works");
        expect(aMenu).toContain("hut-camp");
        expect(aMenu).not.toContain("refinery");
        expect(aMenu).not.toContain("factory");
        expect(aMenu).not.toContain("barracks");
        expect(aMenu).not.toContain("command-post");
        expect(bMenu).toContain("crushing-yard");
        expect(bMenu).toContain("desert-workshop");
        expect(bMenu).toContain("tent-camp");
        expect(bMenu).not.toContain("factory");
        expect(bMenu).not.toContain("refinery");
        expect(bMenu).not.toContain("barracks");
        expect(bMenu).not.toContain("ore-works");
        expect(bMenu).not.toContain("tank-works");
        expect(bMenu).not.toContain("hut-camp");

        // factionA builds hut-camp and trains containment-rifleman & line-tank
        const yardA = entityFactory.createBuilding("command-post", 240, 240, "factionA");
        const powerA = entityFactory.createBuilding("power", 480, 240, "factionA");
        const oreA = entityFactory.createBuilding("ore-works", 240, 480, "factionA");
        const tankWorksA = entityFactory.createBuilding("tank-works", 480, 480, "factionA");
        expect(yardA && powerA && oreA && tankWorksA).toBeTruthy();
        expect(system.yardsOf("factionA").map((e) => e.id)).toEqual([yardA.id]);

        const ownedA = ownedBuildings(world.entities, "factionA", buildings);
        expect(ownedA.has("hq")).toBe(true);
        expect(ownedA.has("refinery")).toBe(true);
        expect(ownedA.has("factory")).toBe(true);
        expect(buildOptions([baseBuildings.get("radar")], rulesRaw.techTiers, ownedA, [1, 2])[0].unlocked).toBe(true);

        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionA", itemId: "hut-camp", category: "building" })).toBe(true);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionB", itemId: "hut-camp", category: "building" })).toBe(false);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionC", itemId: "hut-camp", category: "building" })).toBe(false);

        const hutA = entityFactory.createBuilding("hut-camp", 720, 240, "factionA");
        expect(hutA).toBeTruthy();
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionA", itemId: "containment-rifleman", category: "unit" })).toBe(true);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionA", itemId: "line-tank", category: "unit" })).toBe(true);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionA", itemId: "rifle", category: "unit" })).toBe(false);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionA", itemId: "main-tank", category: "unit" })).toBe(false);

        // factionB can still build its shared stand-ins and cannot train factionA's units
        entityFactory.createBuilding("hq", 1200, 240, "factionB");
        entityFactory.createBuilding("power", 1440, 240, "factionB");
        entityFactory.createBuilding("barracks", 1200, 480, "factionB");
        entityFactory.createBuilding("refinery", 1440, 480, "factionB");
        entityFactory.createBuilding("factory", 1200, 720, "factionB");
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionB", itemId: "containment-rifleman", category: "unit" })).toBe(false);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionB", itemId: "line-tank", category: "unit" })).toBe(false);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionB", itemId: "rifle", category: "unit" })).toBe(false);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionB", itemId: "militia-fighter", category: "unit" })).toBe(true);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionB", itemId: "main-tank", category: "unit" })).toBe(false);
        expect(system.handleCommand({ type: COMMAND_TYPES.BUILD, playerId: "factionB", itemId: "gun-jeep", category: "unit" })).toBe(true);

        system.update(1);
        const unitTypes = (faction) => [...world.entities]
            .map((e) => e.getComponent(UnitComponent))
            .filter((u) => u && u.faction === faction)
            .map((u) => u.unitType);
        expect(unitTypes("factionA")).toEqual(expect.arrayContaining(["containment-rifleman", "line-tank"]));
        expect(unitTypes("factionB")).toEqual(expect.arrayContaining(["militia-fighter", "gun-jeep"]));
        expect(system.yardOf("factionA").ready).toContain("hut-camp");
    });

    test("starting loadout, MCV deploy/pack into faction HQ, and 2050 sprite fallback", () => {
        const { units, buildings } = makeFactionA1950Defs(baseUnits, baseBuildings);
        units.set("crawler", {
            ...baseUnits.get("builder"),
            id: "crawler",
            name: "Crawler",
            factions: ["factionA"],
            covers: "builder",
            deploysTo: "command-post"
        });
        const gameData = makeFakeGameData(units, buildings);
        expect(startingLoadoutForFaction(units, "factionA")).toEqual(["crawler", "mobile-mine", "mine-truck"]);
        expect(startingLoadoutForFaction(units, "factionB")).toEqual(["builder", "mobile-mine", "mine-truck"]);

        expect(matchSpriteIds("factionA", "line-tank", units.get("line-tank"))).toContain("a-main-tank");
        expect(matchSpriteIds("factionA", "command-post", buildings.get("command-post"))).toContain("a-hq");

        const world = new World();
        const tileMap = new TileMap({ width: 30, height: 30, tileSize: 48 });
        const entityFactory = new EntityFactory(world, gameData);
        const mcv = entityFactory.createUnit("crawler", 10.5 * 48, 10.5 * 48, "factionA");
        expect(isMcvEntity(mcv, units)).toBe(true);
        const deployed = deployMcvToYard({ world, entity: mcv, tileMap, entityFactory });
        expect(deployed.ok).toBe(true);
        expect(deployed.yard.getComponent(BuildingComponent).buildingType).toBe("command-post");
        expect(isConstructionYardEntity(deployed.yard, buildings)).toBe(true);
        const packed = packUpYardToMcv({ world, entity: deployed.yard, tileMap, entityFactory });
        expect(packed.ok).toBe(true);
        expect(packed.mcv.getComponent(UnitComponent).unitType).toBe("crawler");
    });

    test("computer players resolve build orders, army composition, and headless matches to faction ids", () => {
        const { units, buildings } = makeFactionA1950Defs(baseUnits, baseBuildings);
        const opening = selectBuildOrder("factionA", { buildOrders: buildOrdersRaw, openingId: "fortified-economy" });
        const executor = new BuildOrderExecutor({
            faction: "factionA",
            opening,
            buildingDefs: buildings,
            unitDefs: units,
            techTiers: rulesRaw.techTiers
        });

        expect(executor.getNextStep({ ownedCounts: { "command-post": 1 }, completedBuildings: new Set(["command-post"]) }))
            .toMatchObject({ itemId: "coal-power-station", producer: "command-post" });
        expect(executor.getNextStep({
            ownedCounts: { "command-post": 1, "coal-power-station": 1 },
            completedBuildings: new Set(["command-post", "coal-power-station"])
        })).toMatchObject({ itemId: "ore-works", producer: "command-post" });

        // Omit barracks for factionA -> executor skips rifle step instead of blocking forever
        const noBarracksBuildings = new Map(buildings);
        noBarracksBuildings.delete("hut-camp");
        noBarracksBuildings.set("barracks", { ...baseBuildings.get("barracks"), factions: ["factionB", "factionC"] });
        const skipExecutor = new BuildOrderExecutor({
            faction: "factionA",
            opening,
            buildingDefs: noBarracksBuildings,
            unitDefs: units,
            techTiers: rulesRaw.techTiers
        });
        expect(skipExecutor.getNextStep({
            ownedCounts: { "command-post": 1, "coal-power-station": 1, "ore-works": 1 },
            completedBuildings: new Set(["command-post", "coal-power-station", "ore-works"])
        })).toMatchObject({ itemId: "tank-works", producer: "command-post" });

        // ArmyComposer chooses factionA's own units and producers
        expect(getProducerForUnit("line-tank", units, buildings, "factionA")).toBe("tank-works");
        expect(getProducerForUnit("main-tank", units, buildings, "factionB")).toBe("desert-workshop");
        const mixA = computeDesiredComposition({
            faction: "factionA",
            completedBuildings: new Set(["command-post", "coal-power-station", "ore-works", "hut-camp", "tank-works"]),
            unitDefs: units,
            buildingDefs: buildings,
            techTiers: rulesRaw.techTiers
        });
        expect(mixA["line-tank"]).toBeGreaterThan(0);
        expect(mixA["containment-rifleman"]).toBeGreaterThan(0);
        expect(mixA["main-tank"]).toBeUndefined();

        const result = runHeadlessMatch({
            seed: 42,
            maxGameMinutes: 2,
            buildingDefs: buildings,
            unitDefs: units,
            buildOrders: buildOrdersRaw,
            rules: rulesRaw
        });
        expect(result.stats.factionA.buildingsBuilt).toBeGreaterThan(0);
    });

    test("legacy pre-F19 save deserializes cleanly under faction-specific definitions", () => {
        const { units, buildings } = makeFactionA1950Defs(baseUnits, baseBuildings);
        const oldWorld = new World();
        const oldMatch = createMatchState({ startingResources: { steel: 50, concrete: 50, food: 50, "dirty-energy": 20 } });
        const oldHq = oldWorld.createEntity();
        oldHq.addComponent(new BuildingComponent("hq", "factionA", 2500));
        oldHq.addComponent(new TransformComponent(240, 240));
        const oldRef = oldWorld.createEntity();
        oldRef.addComponent(new BuildingComponent("refinery", "factionA", 2000));
        oldRef.addComponent(new TransformComponent(480, 240));
        const oldBuilder = oldWorld.createEntity();
        oldBuilder.addComponent(new UnitComponent("builder", "factionA", 1500));
        oldBuilder.addComponent(new TransformComponent(100, 100));
        const oldHarv = oldWorld.createEntity();
        oldHarv.addComponent(new UnitComponent("harvester", "factionA", 1000));
        oldHarv.addComponent(new HarvesterComponent());
        oldHarv.addComponent(new TransformComponent(500, 240));
        oldWorld.refreshEntity(oldHq);
        oldWorld.refreshEntity(oldRef);
        oldWorld.refreshEntity(oldBuilder);
        oldWorld.refreshEntity(oldHarv);
        oldMatch.construction = { factionA: { queue: { faction: "factionA", producerType: "hq", items: [] }, ready: [] } };

        const json = serializeMatch({ world: oldWorld, match: oldMatch });

        const freshWorld = new World();
        const restored = deserializeMatch(json, { world: freshWorld });
        const gameData = makeFakeGameData(units, buildings);
        const factory = new EntityFactory(freshWorld, gameData);
        for (const entity of [...freshWorld.entities]) factory.addSprite(entity);

        const stocks = new BaseStockSystem(freshWorld, { match: restored.match, tileSize: 48, buildingDefs: buildings });
        const base = new BaseBuildingSystem(freshWorld, {
            match: restored.match,
            tileMap: new TileMap({ width: 30, height: 30, tileSize: 48 }),
            entityFactory: factory,
            buildingDefs: buildings,
            unitDefs: units,
            rules: rulesRaw
        });
        freshWorld.addSystem(stocks);
        freshWorld.addSystem(base);
        stocks.refresh();

        expect(restored.match.bases.factionA).toHaveLength(1);
        expect(base.yardsOf("factionA")).toHaveLength(1);
        expect(isMcvEntity(freshWorld.getEntityById(oldBuilder.id), units)).toBe(true);
        expect(freshWorld.getEntityById(oldHarv.id).getComponent(HarvesterComponent).acceptsDropoff(freshWorld.getEntityById(oldRef.id).getComponent(BuildingComponent))).toBe(true);
        addFactionResource(restored.match, "factionA", "steel", 5);
        expect(base.unitQueueOf("factionA", "build-vehicles").length).toBe(0);
    });

    test("capability helpers handle both explicit capabilities and legacy role ids", () => {
        expect(hasBuildingCapability("hq", "headquarters")).toBe(true);
        expect(hasBuildingCapability("refinery", "dropoff")).toBe(true);
        expect(hasBuildingCapability("refinery", "headquarters")).toBe(false);
        expect(buildingCapabilitiesOf({ id: "custom-bay", capabilities: ["repair"] })).toEqual(["repair"]);
        expect(hasUnitCapability("builder", "builder")).toBe(true);
        expect(unitCapabilitiesOf({ id: "custom-harv", capabilities: ["harvester"] })).toEqual(["harvester"]);
        expect(economyComponentKind({ id: "custom-mine", capabilities: ["mobile-mine"] })).toBe("mobile-mine");
        expect(findBuildingForFaction(baseBuildings, "factionC", "repair")?.id).toBe("calibration-bay");
        expect(findUnitForFaction(baseUnits, "factionB", "builder")?.id).toBe("builder");
    });

    test("McvDeploySystem recognizes faction-specific and legacy saved entities", () => {
        const world = new World();
        const legacyBuilder = world.createEntity();
        legacyBuilder.addComponent(new UnitComponent("builder", "factionA", 1500));
        expect(isMcvEntity(legacyBuilder)).toBe(true);

        const legacyHq = world.createEntity();
        legacyHq.addComponent(new BuildingComponent("hq", "factionA", 2500));
        expect(isConstructionYardEntity(legacyHq)).toBe(true);

        const customBuilder = world.createEntity();
        const customUnit = new UnitComponent("custom-mcv", "factionA", 1500);
        customUnit.isBuilder = true;
        customBuilder.addComponent(customUnit);
        expect(isMcvEntity(customBuilder)).toBe(true);

        const customYard = world.createEntity();
        const customBuilding = new BuildingComponent("command-post", "factionA", 2500);
        customBuilding.isHeadquarters = true;
        customYard.addComponent(customBuilding);
        expect(isConstructionYardEntity(customYard)).toBe(true);
    });
});
