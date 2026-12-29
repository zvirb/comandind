/**
 * Gate tests for SB-W24, SB-B18, SB-B19, SB-B20, SB-B21, SB-B22, SB-B23, SB-B24:
 * Faction B (NALF) building stats and config in buildings.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, definitionForFaction, normalizeDefinitions } from "../gameData.js";
import { dropoffTypesForFaction, headquartersIdForFaction, rosterForFaction } from "../capabilities.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { BuildingComponent } from "../../ecs/Component.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

const TIER_1_LOCKED_RESOURCES = ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"];

describe("Stats: Faction B buildings (SB-W24, SB-B18, SB-B19, SB-B20, SB-B21, SB-B22, SB-B23, SB-B24)", () => {
    const raw = loadAll();
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test("print-shop (SB-W24) is NALF-only, 2x2, Tier 1, empty capabilities, trains street-speaker and spawns", () => {
        const shop = buildings.get("print-shop");
        expect(shop).toBeDefined();
        expect(shop.name).toBe("NALF Hidden Print Shop");
        expect(shop.factions).toEqual(["factionB"]);
        expect(shop.width).toBe(2);
        expect(shop.height).toBe(2);
        expect(shop.tier).toBe(1);
        expect(shop.prerequisites).toEqual(["hq"]);
        expect(shop.capabilities).toEqual([]);
        expect(shop.trains).toContain("street-speaker");
        expect(shop.effects?.printsLeaflets?.airDropPropaganda).toBe(true);
        expect(shop.buildTime).toBe(4);
        expect(shop.sight).toBe(5);
        expect(shop.tooltip?.role).toBeTruthy();
        for (const r of TIER_1_LOCKED_RESOURCES) expect(shop.costs[r] ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).toContain("print-shop");
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain("print-shop");
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain("print-shop");

        const world = new World();
        const factory = new EntityFactory(world, {
            units: normalizeDefinitions(raw.units),
            buildings,
            rules: raw.rules,
            getUnitInfo: () => null,
            getBuildingInfo: (id) => buildings.get(id) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0xd97706,
            getTileSize: () => 48
        });
        const entity = factory.createBuilding("print-shop", 240, 240, "factionB");
        expect(entity.getComponent(BuildingComponent).buildingType).toBe("print-shop");
    });

    test.each([
        ["farm", "NALF Oasis Farm", "UNCC Ration Farm", 3, 3, 1, 5, ["food-harvester"]],
        ["petrochem", "NALF Oil Still", "UNCC Oil Refinery", 3, 3, 3, 18, []],
        ["naval-yard", "NALF Hidden Boatyard", "UNCC Naval Dockyard", 6, 4, 1, 16, ["gunboat"]],
        ["pier", "NALF Wooden Jetty", "UNCC Concrete Pier", 2, 6, 2, 8, []],
        ["substation", "NALF Pole Transformers", "UNCC Transformer Yard", 2, 2, 2, 4, []],
        ["pylon", "NALF Timber Pole", "UNCC Steel Pylon", 1, 1, 2, 3, []],
        ["rail-station", "NALF Timber Halt", "UNCC Freight Siding", 3, 2, 1, 7, ["train"]]
    ])("shared building %s exposes Faction B override (%s) and preserves Faction A (%s)", (id, bName, aName, w, h, tier, bBuildTime, trains) => {
        const base = buildings.get(id);
        expect(base).toBeDefined();
        expect(base.width).toBe(w);
        expect(base.height).toBe(h);
        expect(base.tier).toBe(tier);
        expect(base.factions).toEqual(expect.arrayContaining(["factionA", "factionB", "factionC"]));
        const bDef = definitionForFaction(base, "factionB");
        const aDef = definitionForFaction(base, "factionA");
        expect(bDef.name).toBe(bName);
        expect(aDef.name).toBe(aName);
        expect(bDef.factionOverrides).toBeUndefined();
        expect(bDef.buildTime).toBe(bBuildTime);
        expect(bDef.sight).toBeGreaterThan(0);
        expect(bDef.tooltip?.role).toBeTruthy();
        for (const u of trains) expect(bDef.trains).toContain(u);
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(bDef.costs[r] ?? 0).toBe(0);
        }
        expect(bDef.costs.plastics ?? 0).toBe(0);
        expect(bDef.costs.helium ?? 0).toBe(0);
    });

    test.each([
        ["container-quay", "NALF Breakers' Wharf", 8, 5, 3, 21, "coast"],
        ["trade-depot", "NALF Night Market", 3, 3, 2, 10, "clear"],
        ["supply-depot", "NALF Convoy Staging Yard", 3, 3, 1, 7, "clear"]
    ])("shared logistics building %s exposes Faction B override (%s)", (id, bName, w, h, tier, bBuildTime, terrain) => {
        const base = buildings.get(id);
        expect(base).toBeDefined();
        expect(base.width).toBe(w);
        expect(base.height).toBe(h);
        expect(base.tier).toBe(tier);
        expect(base.terrain).toContain(terrain);
        const bDef = definitionForFaction(base, "factionB");
        expect(bDef.name).toBe(bName);
        expect(bDef.buildTime).toBe(bBuildTime);
        expect(bDef.sight).toBeGreaterThan(0);
        expect(bDef.tooltip?.role).toBeTruthy();
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(bDef.costs[r] ?? 0).toBe(0);
        }
        expect(bDef.costs.plastics ?? 0).toBe(0);
        expect(bDef.costs.helium ?? 0).toBe(0);
    });

    test.each([
        ["command-trailer", "NALF Mobile Command Trailers", 5, 5, 1, "hq", "none", 0, 31],
        ["generator-pit", "NALF Generator Pit", 1, 1, 1, "power", "dirty", 100, 3],
        ["blueglass-boiler", "NALF Blueglass Boiler", 2, 2, 2, null, "dirty", 210, 9],
        ["crushing-yard", "NALF Crushing Yard", 4, 4, 1, "refinery", "dirty", 0, 25],
        ["tent-camp", "NALF Training Camp", 3, 2, 1, "barracks", "none", 0, 3]
    ])("NALF 1950s building %s (%s) is factionB-only and spawns", (id, name, w, h, tier, covers, energyType, power, buildTime) => {
        const def = buildings.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionB"]);
        expect(def.width).toBe(w);
        expect(def.height).toBe(h);
        expect(def.tier).toBe(tier);
        expect(def.energyType).toBe(energyType);
        expect(def.power).toBe(power);
        expect(def.buildTime).toBe(buildTime);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();
        if (covers) {
            expect(def.covers).toBe(covers);
            expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain(covers);
        }
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).toContain(id);
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain(id);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain(id);

        const world = new World();
        const factory = new EntityFactory(world, {
            units: normalizeDefinitions(raw.units),
            buildings,
            rules: raw.rules,
            getUnitInfo: () => null,
            getBuildingInfo: (bid) => buildings.get(bid) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0xd97706,
            getTileSize: () => 48
        });
        const entity = factory.createBuilding(id, 240, 240, "factionB");
        expect(entity.getComponent(BuildingComponent).buildingType).toBe(id);
    });

    test("SB-W01..SB-W05 update factionB HQ/dropoff resolution and keep blueglass-boiler dirty", () => {
        expect(headquartersIdForFaction(buildings, "factionB")).toBe("command-trailer");
        expect(dropoffTypesForFaction(buildings, "factionB")).toEqual(["crushing-yard", "supply-dump", "command-trailer"]);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).toContain("power-adv");
        expect(buildings.get("blueglass-boiler").energyType).toBe("dirty");
        expect(buildings.get("crushing-yard").bringsUnit).toBe("harvester");
        expect(buildings.get("tent-camp").trains).toContain("militia-fighter");
    });

    test.each([
        ["desert-workshop", "NALF Desert Workshop", 5, 5, 1, "factory", 23],
        ["scrapyard", "NALF Breaker's Yard", 5, 5, 2, "repair", 14],
        ["listening-post", "NALF Radio Listening Post", 2, 2, 2, "radar", 11],
        ["cave-arsenal", "NALF Cave Arsenal", 3, 3, 3, "tech", 17],
        ["dug-in-gun", "NALF Dug-in Gun", 1, 1, 1, "turret", 7],
        ["quad-gun-pit", "NALF Quad Gun Pit", 1, 1, 2, "aa-site", 9],
        ["tunnel-entrance", "NALF Tunnel Entrance", 1, 1, 2, null, 5],
        ["minefield", "NALF Minefield", 1, 1, 2, null, 3]
    ])("NALF building %s (%s) is factionB-only and configured (SB-W06..SB-W13)", (id, name, w, h, tier, roleOrCovers, buildTime) => {
        const def = buildings.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionB"]);
        expect(def.width).toBe(w);
        expect(def.height).toBe(h);
        expect(def.tier).toBe(tier);
        expect(def.buildTime).toBe(buildTime);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();
        if (roleOrCovers) {
            expect(def.role).toBe(roleOrCovers);
            expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain(roleOrCovers);
        }
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).toContain(id);
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain(id);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain(id);

        const world = new World();
        const factory = new EntityFactory(world, {
            units: normalizeDefinitions(raw.units),
            buildings,
            rules: raw.rules,
            getUnitInfo: () => null,
            getBuildingInfo: (bid) => buildings.get(bid) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0xd97706,
            getTileSize: () => 48
        });
        const entity = factory.createBuilding(id, 240, 240, "factionB");
        expect(entity.getComponent(BuildingComponent).buildingType).toBe(id);
    });

    test("SB-W08..SB-W13 wire listening-post intercept, cave-arsenal armour, wall anchors, tunnels and minefield", () => {
        expect(buildings.get("listening-post").effects?.radioIntercept?.showsEnemyOrders).toBe(true);
        expect(buildings.get("cave-arsenal").armour).toBe("concrete");
        expect(buildings.get("cave-arsenal").capabilities).toEqual([]);
        expect(buildings.get("dug-in-gun").powerRequired).toBe(0);
        expect(buildings.get("dug-in-gun").effects?.stealthUntilFiring).toBe(true);
        expect(buildings.get("dug-in-gun").effects?.wallAnchor).toBe(true);
        expect(buildings.get("quad-gun-pit").effects?.wallAnchor).toBe(true);
        expect(buildings.get("tunnel-entrance").effects?.infantryTunnelNetwork?.linksOwnedEntrances).toBe(true);
        expect(buildings.get("minefield").blocksGround).toBe(false);
        expect(buildings.get("minefield").effects?.hiddenMinefield?.revealedBy).toContain("mine-detector");
    });
});
