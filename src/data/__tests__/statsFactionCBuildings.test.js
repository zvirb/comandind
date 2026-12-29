/**
 * Gate tests for SC-W23, SC-B18, SC-B19, SC-B20, SC-B21, SC-B22, SC-B23, SC-B24:
 * Faction C (GEC) building stats and config in buildings.json.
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

    test.each([
        ["container-quay", "GEC Free Port Quay", 8, 5, 3, 24, "coast"],
        ["trade-depot", "GEC Commodity House", 3, 3, 2, 12, "clear"],
        ["supply-depot", "GEC Alpine Logistics Hub", 3, 3, 1, 9, "clear"]
    ])("shared logistics building %s exposes Faction C override (%s)", (id, cName, w, h, tier, cBuildTime, terrain) => {
        const base = buildings.get(id);
        expect(base).toBeDefined();
        expect(base.width).toBe(w);
        expect(base.height).toBe(h);
        expect(base.tier).toBe(tier);
        expect(base.terrain).toContain(terrain);
        const cDef = definitionForFaction(base, "factionC");
        expect(cDef.name).toBe(cName);
        expect(cDef.buildTime).toBe(cBuildTime);
        expect(cDef.sight).toBeGreaterThan(0);
        expect(cDef.tooltip?.role).toBeTruthy();
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(cDef.costs[r] ?? 0).toBe(0);
        }
        expect(cDef.costs.plastics ?? 0).toBe(0);
        expect(cDef.costs.helium ?? 0).toBe(0);
    });

    test.each([
        ["assay-institute", "GEC Central Assay Institute", 5, 5, 1, "hq", "none", 0, 31],
        ["boiler-turbine-house", "GEC Oil-Boiler Turbine House", 2, 2, 1, "power", "dirty", 100, 4],
        ["crystal-ring-station", "GEC Crystal Ring Power Station", 2, 3, 2, "power-adv", "clean", 260, 9],
        ["assay-smelter", "GEC Mineral Assay & Smelting Works", 4, 4, 1, "refinery", "dirty", 0, 25],
        ["guard-barracks", "GEC Alpine Guard Barracks", 2, 2, 1, "barracks", "none", 0, 4]
    ])("GEC 1950s building %s (%s) replaces %s for factionC only and spawns", (id, name, w, h, tier, covers, energyType, power, buildTime) => {
        const def = buildings.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionC"]);
        expect(def.width).toBe(w);
        expect(def.height).toBe(h);
        expect(def.tier).toBe(tier);
        expect(def.covers).toBe(covers);
        expect(def.energyType).toBe(energyType);
        expect(def.power).toBe(power);
        expect(def.buildTime).toBe(buildTime);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).toContain(id);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain(covers);
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain(id);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain(id);

        const world = new World();
        const factory = new EntityFactory(world, {
            units: normalizeDefinitions(raw.units),
            buildings,
            rules: raw.rules,
            getUnitInfo: () => null,
            getBuildingInfo: (bid) => buildings.get(bid) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0x0ea5e9,
            getTileSize: () => 48
        });
        const entity = factory.createBuilding(id, 240, 240, "factionC");
        expect(entity.getComponent(BuildingComponent).buildingType).toBe(id);
    });

    test("SC-W01..SC-W05 update factionC HQ/dropoff resolution and ring burst config", () => {
        expect(headquartersIdForFaction(buildings, "factionC")).toBe("assay-institute");
        expect(dropoffTypesForFaction(buildings, "factionC")).toEqual(["assay-smelter", "supply-dump", "assay-institute"]);
        expect(buildings.get("crystal-ring-station").effects?.storedRingBurst?.deathDamage).toBeGreaterThan(0);
        expect(buildings.get("assay-smelter").bringsUnit).toBe("harvester");
        expect(buildings.get("guard-barracks").trains).toContain("alpine-guard");
    });

    test.each([
        ["ordnance-hall", "GEC Precision Ordnance Hall", 5, 5, 1, "factory", 26],
        ["calibration-bay", "GEC Ordnance Calibration Bay", 5, 5, 2, "repair", 16],
        ["fire-control-station", "GEC Optical & Radar Fire-Control Station", 2, 2, 2, "radar", 13],
        ["crystal-laboratory", "GEC Crystal Electronics Laboratory", 2, 2, 3, "tech", 20],
        ["autocannon-pillbox", "GEC Autocannon Pillbox", 1, 1, 1, "turret", 8],
        ["oerlikon-flak-post", "GEC Oerlikon Radar Flak Post", 1, 1, 2, "aa-site", 10],
        ["perimeter-fence", "GEC Reinforced Perimeter Wall & Gate", 1, 1, 1, "wall", 3],
        ["perimeter-gate", "GEC Reinforced Perimeter Gate", 3, 1, 1, null, 3],
        ["rangefinder-balloon", "GEC Tethered Rangefinder Balloon", 1, 1, 2, null, 5]
    ])("GEC building %s (%s) is factionC-only and configured (SC-W06..SC-W13)", (id, name, w, h, tier, covers, buildTime) => {
        const def = buildings.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionC"]);
        expect(def.width).toBe(w);
        expect(def.height).toBe(h);
        expect(def.tier).toBe(tier);
        expect(def.buildTime).toBe(buildTime);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();
        if (covers) {
            expect(def.covers).toBe(covers);
            expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain(covers);
        }
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).toContain(id);
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain(id);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain(id);

        const world = new World();
        const factory = new EntityFactory(world, {
            units: normalizeDefinitions(raw.units),
            buildings,
            rules: raw.rules,
            getUnitInfo: () => null,
            getBuildingInfo: (bid) => buildings.get(bid) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0x0ea5e9,
            getTileSize: () => 48
        });
        const entity = factory.createBuilding(id, 240, 240, "factionC");
        expect(entity.getComponent(BuildingComponent).buildingType).toBe(id);
    });

    test("SC-W10..SC-W13 wire unpowered pillbox, B06 wall/gate metadata and rangefinder balloon", () => {
        expect(buildings.get("autocannon-pillbox").powerRequired).toBe(0);
        expect(buildings.get("autocannon-pillbox").effects?.wallAnchor).toBe(true);
        expect(buildings.get("oerlikon-flak-post").effects?.wallAnchor).toBe(true);
        expect(buildings.get("perimeter-fence").powerRequired).toBe(0);
        expect(buildings.get("perimeter-fence").effects?.maxWallSpanTiles).toBe(8);
        expect(buildings.get("perimeter-fence").effects?.gateId).toBe("perimeter-gate");
        expect(buildings.get("perimeter-gate").effects?.isGate).toBe(true);
        expect(buildings.get("perimeter-gate").effects?.wallFamily).toBe("perimeter-fence");
        expect(buildings.get("rangefinder-balloon").powerRequired).toBe(0);
        expect(buildings.get("rangefinder-balloon").effects?.highSpotter?.spotsOverHills).toBe(true);
    });
});
