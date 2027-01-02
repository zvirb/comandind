/**
 * Gate tests for SB-W14 to SB-W18, SB-W23 and SB-W25 to SB-W32:
 * the last fourteen Faction B (NALF) buildings in buildings.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../gameData.js";
import { resolveForFaction, rosterForFaction } from "../capabilities.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { BuildingComponent } from "../../ecs/Component.js";
import { isHiddenAmbushDefence } from "../../ecs/building/baseDefences.js";
import { isOpenCrewDefence } from "../../ecs/combat/indirectDefences.js";
import { resolveSuperweaponKind } from "../../ecs/combat/SuperweaponSystem.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const raw = Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));
const buildings = normalizeDefinitions(raw.buildings);

const LOCKED = {
    1: ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"],
    2: ["plastics", "helium"],
    4: []
};
const idsOf = (faction) => rosterForFaction(buildings, faction, "buildings").map((b) => b.id);

describe("Stats: the Front's walls, airstrip, clean power and new defences", () => {
    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["rubble-barricade", 1, 1, 1, ["hq"]],
        ["barricade-gate", 3, 1, 1, ["hq"]],
        ["decoy-site", 3, 3, 2, ["factory"]],
        ["smugglers-airstrip", 6, 3, 2, ["radar"]],
        ["buried-cache", 2, 2, 2, ["refinery"]],
        ["gas-rocket-site", 5, 3, 4, ["tech"]],
        ["council-tent", 2, 2, 2, ["barracks"]],
        ["wind-charger", 1, 1, 1, ["hq"]],
        ["stream-turbine", 2, 2, 2, ["power"]],
        ["mortar-nest", 1, 1, 1, ["barracks"]],
        ["log-bunker", 1, 1, 1, ["barracks"]],
        ["crate-rockets", 1, 1, 2, ["barracks"]],
        ["fuel-drum-trap", 1, 1, 2, ["barracks"]],
        ["torpedo-boathouse", 2, 3, 2, ["barracks"]],
        ["buried-tank", 2, 2, 2, ["factory"]]
    ])("%s is the Front's alone, %ix%i, tier %i, and spawns", (id, width, height, tier, prerequisites) => {
        const def = buildings.get(id);
        expect(def).toMatchObject({ width, height, tier, prerequisites, factions: ["factionB"] });
        expect(def.name).toMatch(/^NALF /);
        expect(def.buildTime).toBeGreaterThanOrEqual(3);
        expect(def.buildTime).toBeLessThanOrEqual(35);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip.role).toBeTruthy();
        for (const r of LOCKED[tier]) expect(def.costs[r] ?? 0).toBe(0);
        expect(idsOf("factionB")).toContain(id);
        expect(idsOf("factionA")).not.toContain(id);
        expect(idsOf("factionC")).not.toContain(id);

        const world = new World();
        const factory = new EntityFactory(world, {
            units: normalizeDefinitions(raw.units),
            buildings,
            rules: raw.rules,
            getUnitInfo: () => null,
            getBuildingInfo: (key) => buildings.get(key) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0xd97706,
            getTileSize: () => 48
        });
        const entity = factory.createBuilding(id, 240, 240, "factionB");
        expect(entity.getComponent(BuildingComponent).buildingType).toBe(id);
    });

    test("the barricade takes the place of the shared wall, and the airstrip and rocket site their shared roles", () => {
        expect(idsOf("factionB")).not.toContain("wall");
        expect(idsOf("factionB")).not.toContain("airfield");
        expect(idsOf("factionB")).not.toContain("superweapon");
        expect(resolveForFaction("wall", "buildings", "factionB", buildings)).toBe("rubble-barricade");
        expect(resolveForFaction("airfield", "buildings", "factionB", buildings)).toBe("smugglers-airstrip");
        const wall = buildings.get("rubble-barricade");
        expect(wall.effects).toMatchObject({ wallFamily: "rubble-barricade", maxWallSpanTiles: 8, gateId: "barricade-gate" });
        expect(wall.effects.sectionCosts.concrete).toBeLessThan(wall.effects.cornerPostCosts.concrete);
        expect(buildings.get("barricade-gate").effects).toMatchObject({ isGate: true, wallFamily: "rubble-barricade", alternateFootprint: [1, 3] });
        for (const other of ["blast-wall", "perimeter-fence"]) {
            expect(wall.cost).toBeLessThan(buildings.get(other).cost);
            expect(wall.health).toBeLessThan(buildings.get(other).health);
        }
    });

    test("effects that matches already read have the fields they look for", () => {
        for (const id of ["buried-cache", "stream-turbine", "log-bunker", "fuel-drum-trap", "torpedo-boathouse", "buried-tank"]) {
            expect(isHiddenAmbushDefence(buildings.get(id), id)).toBe(true);
        }
        expect(isOpenCrewDefence(buildings.get("mortar-nest"), "mortar-nest")).toBe(true);
        expect(buildings.get("mortar-nest").weapon).toBe("mortar-nest-shell");
        expect(resolveSuperweaponKind({ buildingType: "gas-rocket-site", faction: "factionB" }, buildings)).toBe("crystal-gas-rocket");
        expect(buildings.get("buried-cache").stores.crystal).toBeGreaterThan(0);
        for (const id of ["wind-charger", "stream-turbine"]) {
            expect(buildings.get(id)).toMatchObject({ energyType: "clean", powerRequired: 0, pollutionRate: 0 });
            expect(buildings.get(id).power).toBeGreaterThan(0);
        }
    });

    test("the one-shot defences are very cheap, wreck what they catch and blow up with their neighbours", () => {
        const weaponOf = (id) => raw.weapons[buildings.get(id).effects.singleUse.weapon];
        const versus = (weapon, armour) => weapon.versus?.[armour] ?? raw.warheads[weapon.warhead].versus[armour];
        const hit = (id, armour) => weaponOf(id).damage * versus(weaponOf(id), armour);
        expect([150, 50, 200]).toEqual(["crate-rockets", "fuel-drum-trap", "torpedo-boathouse"].map((id) => buildings.get(id).cost));
        const factory = buildings.get("desert-workshop");
        expect(3 * hit("crate-rockets", factory.armour)).toBeGreaterThanOrEqual(factory.health);
        const tank = raw.units["line-tank"];
        expect(hit("fuel-drum-trap", tank.armour)).toBeGreaterThanOrEqual(tank.health);
        expect(hit("torpedo-boathouse", "naval")).toBeGreaterThanOrEqual(raw.units.frigate.health);
        expect(hit("torpedo-boathouse", "naval")).toBeLessThan(raw.units.cruiser.health);
        expect(2 * hit("torpedo-boathouse", "naval")).toBeGreaterThanOrEqual(raw.units.cruiser.health);
        for (const id of ["crate-rockets", "fuel-drum-trap", "torpedo-boathouse"]) {
            const def = buildings.get(id);
            expect(def.volatility.deathRadius).toBe(3);
            // No code uses them up yet (AB25, AB29), so they fire nothing and stay out of the build menu until then.
            expect(def.weapon).toBeNull();
            expect(def.buildMenu).toBe(false);
        }
    });
});
