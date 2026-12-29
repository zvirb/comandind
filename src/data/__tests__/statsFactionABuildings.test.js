/**
 * Gate tests for SA-W25, SA-B18, SA-B19, SA-B22, SA-B23, SA-B24, SA-B26, SA-W01:
 * Faction A (UNCC) building stats and config in buildings.json.
 */

import fs from "node:fs";
import path from "node:path";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, definitionForFaction, normalizeDefinitions } from "../gameData.js";
import { rosterForFaction, headquartersIdForFaction } from "../capabilities.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

const TIER_1_ONLY_RESOURCES = ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"];

describe("Stats: Faction A buildings (SA-W25, SA-B18, SA-B19, SA-B22, SA-B23, SA-B24, SA-B26, SA-W01)", () => {
    const raw = loadAll();
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test("command-post (SA-W01) is UNCC-only, 5x5, covers hq, and uses Tier 1 resources only", () => {
        const cp = buildings.get("command-post");
        expect(cp).toBeDefined();
        expect(cp.factions).toEqual(["factionA"]);
        expect(cp.width).toBe(5);
        expect(cp.height).toBe(5);
        expect(cp.tier).toBe(1);
        expect(cp.covers).toBe("hq");
        expect(cp.armour).toBe("concrete");
        expect(cp.sight).toBeGreaterThan(0);
        for (const r of TIER_1_ONLY_RESOURCES) expect(cp.costs[r] ?? 0).toBe(0);
        expect(headquartersIdForFaction(buildings, "factionA")).toBe("command-post");
        expect(headquartersIdForFaction(buildings, "factionB")).toBe("command-trailer");
        expect(headquartersIdForFaction(buildings, "factionC")).toBe("assay-institute");
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).toContain("command-post");
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain("hq");
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain("command-post");
    });

    test.each([
        ["coal-power-station", "UNCC Coal Power Station", 2, 2, 1, "power", "dirty", 100],
        ["crystal-power-station", "UNCC Cherenkovite Power Station", 3, 3, 2, null, "dirty", 240],
        ["ore-works", "UNCC Cherenkovite Works", 4, 4, 1, "refinery", "dirty", 0],
        ["hut-camp", "UNCC Nissen Hut Camp", 3, 2, 1, "barracks", "none", 0]
    ])("UNCC 1950s building %s (%s) is factionA-only and configured correctly", (id, name, w, h, tier, covers, energyType, power) => {
        const def = buildings.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionA"]);
        expect(def.width).toBe(w);
        expect(def.height).toBe(h);
        expect(def.tier).toBe(tier);
        expect(def.energyType).toBe(energyType);
        expect(def.power).toBe(power);
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();
        if (covers) {
            expect(def.covers).toBe(covers);
            expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain(covers);
        }
        if (tier === 1) {
            for (const r of TIER_1_ONLY_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).toContain(id);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain(id);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain(id);
    });

    test("docks and supply-depot expose Faction A overrides (SA-B20, SA-B21, SA-B25, SA-B27)", () => {
        const cases = [
            ["naval-yard", "UNCC Naval Dockyard", 6, 4, 1, "coast"],
            ["pier", "UNCC Concrete Pier", 2, 6, 2, "coast"],
            ["container-quay", "UNCC Army Port", 8, 5, 3, "coast"],
            ["supply-depot", "UNCC Quartermaster Supply Depot", 3, 3, 1, "clear"]
        ];
        for (const [id, name, w, h, tier, terrain] of cases) {
            const base = buildings.get(id);
            expect(base).toBeDefined();
            expect(base.width).toBe(w);
            expect(base.height).toBe(h);
            expect(base.tier).toBe(tier);
            expect(base.terrain).toContain(terrain);
            const aDef = definitionForFaction(base, "factionA");
            expect(aDef.name).toBe(name);
            expect(aDef.buildTime).toBeGreaterThan(0);
            expect(aDef.sight).toBeGreaterThan(0);
            expect(aDef.tooltip?.role).toBeTruthy();
            if (tier === 1) {
                for (const r of TIER_1_ONLY_RESOURCES) expect(aDef.costs[r] ?? 0).toBe(0);
            }
        }
        expect(buildings.get("container-quay").capabilities).not.toContain("dropoff");
        expect(buildings.get("supply-depot").unlocks).toHaveLength(4);
    });

    test("civil-affairs-office (SA-W25) is UNCC-only, 2x2, Tier 1, trains liaison-officer", () => {
        const cao = buildings.get("civil-affairs-office");
        expect(cao).toBeDefined();
        expect(cao.factions).toEqual(["factionA"]);
        expect(cao.width).toBe(2);
        expect(cao.height).toBe(2);
        expect(cao.tier).toBe(1);
        expect(cao.prerequisites).toEqual(["hq"]);
        expect(cao.trains).toContain("liaison-officer");
        expect(cao.effects?.reliefParcels?.trustBonus).toBeGreaterThan(0);
        for (const r of TIER_1_ONLY_RESOURCES) expect(cao.costs[r] ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).toContain("civil-affairs-office");
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain("civil-affairs-office");
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain("civil-affairs-office");
    });

    test.each([
        ["farm", "UNCC Ration Farm", 3, 3, 1, ["food-harvester"]],
        ["petrochem", "UNCC Oil Refinery", 3, 3, 3, []],
        ["substation", "UNCC Transformer Yard", 2, 2, 2, []],
        ["pylon", "UNCC Steel Pylon", 1, 1, 2, []],
        ["rail-station", "UNCC Freight Siding", 3, 2, 1, ["train"]],
        ["trade-depot", "UNCC Relief Supply Exchange", 3, 3, 2, ["cargo-truck"]]
    ])("shared building %s exposes Faction A stats override (%s)", (id, expectedName, w, h, tier, trains) => {
        const base = buildings.get(id);
        expect(base).toBeDefined();
        expect(base.width).toBe(w);
        expect(base.height).toBe(h);
        expect(base.tier).toBe(tier);
        expect(base.factions).toEqual(expect.arrayContaining(["factionA", "factionB", "factionC"]));
        const aDef = definitionForFaction(base, "factionA");
        expect(aDef.name).toBe(expectedName);
        expect(aDef.factionOverrides).toBeUndefined();
        expect(aDef.buildTime).toBeGreaterThan(0);
        expect(aDef.sight).toBeGreaterThan(0);
        expect(aDef.tooltip?.role).toBeTruthy();
        for (const u of trains) expect(aDef.trains).toContain(u);
        if (tier === 1) {
            for (const r of TIER_1_ONLY_RESOURCES) expect(aDef.costs[r] ?? 0).toBe(0);
        }
        expect(aDef.costs.plastics ?? 0).toBe(0);
        expect(aDef.costs.helium ?? 0).toBe(0);
    });

    test("petrochem, substation, pylon, and trade-depot preserve contract fields", () => {
        expect(buildings.get("substation").powerRange).toBe(8);
        expect(buildings.get("pylon").buildMenu).toBe(false);
        expect(buildings.get("farm").buildDistance).toBe(40);
        expect(buildings.get("petrochem").unlocks).toHaveLength(6);
        expect(buildings.get("trade-depot").powerRequired).toBeGreaterThan(0);
        expect(buildings.get("trade-depot").costs.food).toBeGreaterThan(0);
        expect(buildings.get("trade-depot").costs.concrete).toBeGreaterThan(0);
        expect(buildings.get("trade-depot").costs.steel).toBeGreaterThan(0);
        expect(buildings.get("trade-depot").effects?.autoTrade).toBe(true);
    });

    test.each([
        ["tank-works", "UNCC Tank Works", 5, 5, 1, "factory", null, 25, 30],
        ["field-workshop", "UNCC Field Workshop", 5, 5, 2, "repair", null, 15, 30],
        ["radar-station", "UNCC Radar Station", 2, 2, 2, "radar", null, 13, 40],
        ["ordnance-office", "UNCC Ordnance Design Office", 3, 3, 3, null, null, 19, 100],
        ["pillbox", "UNCC Pillbox", 1, 1, 1, "turret", "machine-gun", 7, 0],
        ["twin-gun-battery", "UNCC Twin Gun Battery", 2, 2, 2, null, "heavy-cannon", 14, 25],
        ["flak-pit", "UNCC 40 mm Flak Pit", 1, 1, 2, "aa-site", "flak", 9, 20],
        ["searchlight-tower", "UNCC Searchlight Tower", 1, 1, 1, null, null, 4, 10]
    ])("UNCC building %s (%s) is factionA-only and configured (SA-W06..SA-W13)", (id, name, w, h, tier, covers, weapon, buildTime, powerRequired) => {
        const def = buildings.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionA"]);
        expect(def.width).toBe(w);
        expect(def.height).toBe(h);
        expect(def.tier).toBe(tier);
        expect(def.buildTime).toBe(buildTime);
        expect(def.powerRequired).toBe(powerRequired);
        if (weapon) expect(def.weapon).toBe(weapon);
        if (covers) {
            expect(def.covers).toBe(covers);
            expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain(covers);
        }
        if (tier === 1) {
            for (const r of TIER_1_ONLY_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).toContain(id);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain(id);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain(id);
    });

    test.each([
        ["blast-wall", "UNCC Concrete Blast Wall", 1, 1, 1, "wall", 3],
        ["blast-gate", "UNCC Steel Blast Gate", 3, 1, 1, null, 3],
        ["wire-fence", "UNCC Barbed Wire", 1, 1, 1, null, 3],
        ["wire-gate", "UNCC Chain-Link Gate", 3, 1, 1, null, 3],
        ["airbase", "UNCC Concrete Airbase", 6, 3, 3, "airfield", 26],
        ["crystal-vault", "UNCC Lead-Lined Vault", 2, 2, 2, "silo", 6],
        ["atomic-bomber-field", "UNCC Atomic Bomber Field", 6, 4, 4, "superweapon", 35],
        ["railway-siege-gun", "UNCC Stratospheric Railway Gun", 5, 3, 4, null, 35],
        ["field-hospital", "UNCC Field Hospital", 3, 2, 2, null, 9],
        ["river-station", "UNCC River Power Station", 5, 3, 2, null, 14]
    ])("UNCC building %s (%s) is factionA-only and configured (SA-W14..SA-W26)", (id, name, w, h, tier, roleOrCovers, buildTime) => {
        const def = buildings.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionA"]);
        expect(def.width).toBe(w);
        expect(def.height).toBe(h);
        expect(def.tier).toBe(tier);
        expect(def.buildTime).toBe(buildTime);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();
        if (roleOrCovers) {
            expect(def.role).toBe(roleOrCovers);
            if (["wall", "airfield", "superweapon"].includes(roleOrCovers)) {
                expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).not.toContain(roleOrCovers);
            }
        }
        if (tier === 1) {
            for (const r of TIER_1_ONLY_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).toContain(id);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain(id);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain(id);
    });

    test("SA-W14..SA-W26 wire B06/B37 walls & gates, vault containment, hospital, railway gun and river hydro", () => {
        expect(buildings.get("blast-wall").effects?.maxWallSpanTiles).toBe(8);
        expect(buildings.get("blast-wall").effects?.gateId).toBe("blast-gate");
        expect(buildings.get("blast-gate").effects?.isGate).toBe(true);
        expect(buildings.get("wire-fence").effects?.crushableByVehicles).toBe(true);
        expect(buildings.get("wire-fence").effects?.idleRepairCost?.steel).toBe(1);
        expect(buildings.get("wire-gate").effects?.isGate).toBe(true);
        expect(buildings.get("crystal-vault").stores?.crystal).toBeGreaterThan(0);
        expect(buildings.get("crystal-vault").effects?.crystalContainment?.preventsLeakOnDestroy).toBe(true);
        expect(buildings.get("atomic-bomber-field").effects?.superweapon?.interceptableByAa).toBe(true);
        expect(buildings.get("railway-siege-gun").effects?.stratosphericSiegeGun?.requiresSpotter).toBe(true);
        expect(buildings.get("field-hospital").capabilities).toEqual([]);
        expect(buildings.get("field-hospital").trains).toContain("un-doctor");
        expect(buildings.get("river-station").energyType).toBe("clean");
        expect(buildings.get("river-station").power).toBe(280);
    });

    test.each([
        ["ridge-turbine", "UNCC Ridge Wind Turbine", 2, 2, 2, 7],
        ["garrison-blockhouse", "UNCC Garrison Blockhouse", 2, 2, 1, 8],
        ["barrage-battery", "UNCC Rocket Barrage Battery", 2, 2, 2, 14],
        ["counter-battery-post", "UNCC Counter-Battery Post", 3, 2, 3, 21],
        ["air-defence-missile-site", "UNCC Air Defence Missile Site", 3, 3, 3, 20],
        ["battleship-turret", "UNCC Battleship Turret", 3, 3, 3, 30],
        ["dragons-teeth", "UNCC Dragon's Teeth", 1, 1, 1, 3]
    ])("UNCC building %s (%s) is factionA-only and configured (SA-W27..SA-W33)", (id, name, w, h, tier, buildTime) => {
        const def = buildings.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionA"]);
        expect(def.width).toBe(w);
        expect(def.height).toBe(h);
        expect(def.tier).toBe(tier);
        expect(def.buildTime).toBe(buildTime);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();
        if (tier === 1) {
            for (const r of TIER_1_ONLY_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);
        expect(rosterForFaction(buildings, "factionA", "buildings").map((b) => b.id)).toContain(id);
        expect(rosterForFaction(buildings, "factionB", "buildings").map((b) => b.id)).not.toContain(id);
        expect(rosterForFaction(buildings, "factionC", "buildings").map((b) => b.id)).not.toContain(id);
    });

    test("SA-W27..SA-W33 wire wind turbine, garrison blockhouse, rocket barrage, counter-battery, SAM, battleship turret and dragons-teeth", () => {
        expect(buildings.get("ridge-turbine").energyType).toBe("clean");
        expect(buildings.get("ridge-turbine").effects?.windPower?.shutsDownInStorm).toBe(true);
        expect(buildings.get("garrison-blockhouse").effects?.infantryGarrison?.maxSlots).toBe(6);
        expect(buildings.get("garrison-blockhouse").effects?.wallAnchor).toBe(true);
        expect(buildings.get("barrage-battery").effects?.rocketBarrage?.rocketsPerSalvo).toBe(24);
        expect(buildings.get("counter-battery-post").effects?.counterBatteryRadar?.dualHowitzerReply).toBe(true);
        expect(buildings.get("air-defence-missile-site").effects?.highAltitudeSam?.targetsHighAirOnly).toBe(true);
        expect(buildings.get("battleship-turret").effects?.salvagedNavalTurret?.barrels).toBe(3);
        expect(buildings.get("dragons-teeth").effects?.blocksVehiclesOnly).toBe(true);
        expect(buildings.get("dragons-teeth").effects?.maxWallSpanTiles).toBe(8);
    });
});
