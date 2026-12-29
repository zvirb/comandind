/**
 * Gate tests for SC-W23, SC-B18, SC-B19, SC-B20, SC-B21, SC-B22, SC-B23, SC-B24:
 * Faction C (GEC) building stats and config in buildings.json.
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

describe("Stats: Faction C buildings (SC-W23, SC-B18, SC-B19, SC-B20, SC-B21, SC-B22, SC-B23, SC-B24)", () => {
    const raw = loadAll();
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test("exhibition-pavilion (SC-W23) is GEC-only, 2x2, Tier 1, empty capabilities, trains sales-representative and spawns", () => {
        const pavilion = buildings.get("exhibition-pavilion");
        expect(pavilion).toBeDefined();
        expect(pavilion.name).toBe("GEC Exhibition Pavilion");
        expect(pavilion.factions).toEqual(["factionC"]);
        expect(pavilion.width).toBe(2);
        expect(pavilion.height).toBe(2);
        expect(pavilion.tier).toBe(1);
        expect(pavilion.prerequisites).toEqual(["hq"]);
        expect(pavilion.capabilities).toEqual([]);
        expect(pavilion.trains).toContain("sales-representative");
        expect(pavilion.effects?.powerExhibition?.attractsTownVisitors).toBe(true);
        expect(pavilion.buildTime).toBe(5);
        expect(pavilion.sight).toBe(5);
        expect(pavilion.tooltip?.role).toBeTruthy();
        for (const r of TIER_1_LOCKED_RESOURCES) expect(pavilion.costs[r] ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).toContain("exhibition-pavilion");
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain("exhibition-pavilion");
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain("exhibition-pavilion");

        const world = new World();
        const factory = new EntityFactory(world, {
            units: normalizeDefinitions(raw.units),
            buildings,
            rules: raw.rules,
            getUnitInfo: () => null,
            getBuildingInfo: (id) => buildings.get(id) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0x0ea5e9,
            getTileSize: () => 48
        });
        const entity = factory.createBuilding("exhibition-pavilion", 240, 240, "factionC");
        expect(entity.getComponent(BuildingComponent).buildingType).toBe("exhibition-pavilion");
    });

    test.each([
        ["farm", "GEC Terraced Greenhouses", "NALF Oasis Farm", "UNCC Ration Farm", 3, 3, 1, 7, ["food-harvester"]],
        ["petrochem", "GEC Basel Petrochemical & Propellant Works", "NALF Oil Still", "UNCC Oil Refinery", 3, 3, 3, 21, []],
        ["naval-yard", "GEC Marine Test Slipway", "NALF Hidden Boatyard", "UNCC Naval Dockyard", 6, 4, 1, 19, ["gunboat"]],
        ["pier", "GEC Precision Loading Quay", "NALF Wooden Jetty", "UNCC Concrete Pier", 2, 6, 2, 10, []],
        ["substation", "GEC Switchgear Yard", "NALF Pole Transformers", "UNCC Transformer Yard", 2, 2, 2, 6, []],
        ["pylon", "GEC Alpine Lattice Mast", "NALF Timber Pole", "UNCC Steel Pylon", 1, 1, 2, 3, []],
        ["rail-station", "GEC Ordnance Rail Terminal", "NALF Timber Halt", "UNCC Freight Siding", 3, 2, 1, 8, ["train"]]
    ])("shared building %s exposes Faction C override (%s) and preserves A and B", (id, cName, bName, aName, w, h, tier, cBuildTime, trains) => {
        const base = buildings.get(id);
        expect(base).toBeDefined();
        expect(base.width).toBe(w);
        expect(base.height).toBe(h);
        expect(base.tier).toBe(tier);
        expect(base.factions).toEqual(expect.arrayContaining(["factionA", "factionB", "factionC"]));
        const cDef = definitionForFaction(base, "factionC");
        const bDef = definitionForFaction(base, "factionB");
        const aDef = definitionForFaction(base, "factionA");
        expect(cDef.name).toBe(cName);
        expect(bDef.name).toBe(bName);
        expect(aDef.name).toBe(aName);
        expect(cDef.factionOverrides).toBeUndefined();
        expect(cDef.buildTime).toBe(cBuildTime);
        expect(cDef.sight).toBeGreaterThan(0);
        expect(cDef.tooltip?.role).toBeTruthy();
        for (const u of trains) expect(cDef.trains).toContain(u);
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(cDef.costs[r] ?? 0).toBe(0);
        }
        expect(cDef.costs.plastics ?? 0).toBe(0);
        expect(cDef.costs.helium ?? 0).toBe(0);
    });
});
