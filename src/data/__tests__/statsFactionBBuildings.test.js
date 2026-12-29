/**
 * Gate tests for SB-W24, SB-B18, SB-B19, SB-B20, SB-B21, SB-B22, SB-B23, SB-B24:
 * Faction B (NALF) building stats and config in buildings.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, definitionForFaction, normalizeDefinitions } from "../gameData.js";
import { rosterForFaction } from "../capabilities.js";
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
});
