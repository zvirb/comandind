/**
 * Gate tests for SC-W14 to SC-W17, SC-W22 and SC-W24 to SC-W31:
 * the last thirteen Faction C (GEC) buildings in buildings.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../gameData.js";
import { resolveForFaction, rosterForFaction } from "../capabilities.js";
import { ROSTER_1950 } from "../roster1950.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { BuildingComponent } from "../../ecs/Component.js";
import { doesDefenceRequireBasePower, isHiddenAmbushDefence } from "../../ecs/building/baseDefences.js";
import { resolveSuperweaponKind } from "../../ecs/combat/SuperweaponSystem.js";
import { isWireGuidedWeapon } from "../../ecs/combat/squashHeadAndWireMissile.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const raw = Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));
const buildings = normalizeDefinitions(raw.buildings);

const LOCKED = {
    1: ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"],
    2: ["plastics", "helium"],
    3: [],
    4: []
};
const idsOf = (faction) => rosterForFaction(buildings, faction, "buildings").map((b) => b.id);
const weaponOf = (id) => raw.weapons[buildings.get(id).weapon];

describe("Stats: Geneva's airfield, stores, superweapon, clean power and new defences", () => {
    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["tactical-airfield", 3, ["radar"]],
        ["reagent-silo", 2, ["refinery"]],
        ["hypergolic-casemate", 3, ["tech"]],
        ["splinter-missile-site", 4, ["tech"]],
        ["power-tower", 4, ["tech"]],
        ["mountain-station", 2, ["refinery"]],
        ["steam-well-station", 3, ["refinery"]],
        ["observation-post", 1, ["barracks"]],
        ["disguised-gun-house", 2, ["barracks"]],
        ["wire-guided-post", 3, ["tech"]],
        ["upright-missile-battery", 3, ["tech"]],
        ["harbour-mine-station", 2, ["barracks"]],
        ["rising-turret", 3, ["tech"]]
    ])("%s is Geneva's alone, tier %i, and spawns", (id, tier, prerequisites) => {
        const def = buildings.get(id);
        const { name, width, height } = ROSTER_1950.c.buildings[id];
        expect(def).toMatchObject({ name: `GEC ${name}`, width, height, tier, prerequisites, factions: ["factionC"] });
        expect(def.buildTime).toBeGreaterThanOrEqual(3);
        expect(def.buildTime).toBeLessThanOrEqual(35);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip.role).toBeTruthy();
        for (const r of LOCKED[tier]) expect(def.costs[r] ?? 0).toBe(0);
        expect(idsOf("factionC")).toContain(id);
        expect(idsOf("factionA")).not.toContain(id);
        expect(idsOf("factionB")).not.toContain(id);

        const factory = new EntityFactory(new World(), {
            units: normalizeDefinitions(raw.units),
            buildings,
            rules: raw.rules,
            getUnitInfo: () => null,
            getBuildingInfo: (key) => buildings.get(key) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0x0891b2,
            getTileSize: () => 48
        });
        const entity = factory.createBuilding(id, 240, 240, "factionC");
        expect(entity.getComponent(BuildingComponent).buildingType).toBe(id);
    });

    test("airfield, silo and superweapon take the place of the shared ones", () => {
        expect(resolveForFaction("airfield", "buildings", "factionC", buildings)).toBe("tactical-airfield");
        expect(buildings.get("tactical-airfield").capabilities).toEqual(["build-air", "air-drop"]);
        expect(idsOf("factionC")).not.toContain("airfield");
        expect(idsOf("factionC")).not.toContain("superweapon");
        expect(resolveSuperweaponKind({ buildingType: "splinter-missile-site", faction: "factionC" }, buildings)).toBe("splinter-missile");
        expect(buildings.get("reagent-silo").stores.crystal).toBeGreaterThan(buildings.get("buried-cache").stores.crystal);
    });

    test("clean power: the tower makes more than any other building", () => {
        for (const id of ["power-tower", "mountain-station", "steam-well-station"]) {
            expect(buildings.get(id)).toMatchObject({ energyType: "clean", powerRequired: 0 });
            expect(buildings.get(id).pollutionRate).toBeLessThanOrEqual(0);
        }
        const others = [...buildings.values()].filter((b) => b.id !== "power-tower").map((b) => b.power ?? 0);
        expect(buildings.get("power-tower").power).toBeGreaterThan(Math.max(...others));
        expect(buildings.get("steam-well-station").power).toBeGreaterThan(buildings.get("mountain-station").power);
    });

    test("defences: the ranges of the design, in the data's 1.6 times larger tiles, and who needs power", () => {
        for (const [id, range, minRange, powered] of [
            ["disguised-gun-house", 7, 0, false],
            ["wire-guided-post", 8, 1.5, false],
            ["upright-missile-battery", 16, 5, true],
            ["rising-turret", 9, 1, true]
        ]) {
            expect(weaponOf(id).range).toBeCloseTo(range * 1.6, 5);
            expect(weaponOf(id).minRange).toBeCloseTo(minRange * 1.6, 5);
            expect(doesDefenceRequireBasePower(buildings.get(id), id)).toBe(powered);
        }
        expect(doesDefenceRequireBasePower(buildings.get("hypergolic-casemate"), "hypergolic-casemate")).toBe(true);
        expect(buildings.get("observation-post").weapon).toBeNull();
        expect(isHiddenAmbushDefence(buildings.get("disguised-gun-house"), "disguised-gun-house")).toBe(true);
        expect(isWireGuidedWeapon(weaponOf("wire-guided-post"))).toBe(true);
        for (const id of ["hypergolic-casemate", "wire-guided-post", "rising-turret"]) {
            expect(buildings.get(id).effects).toMatchObject({ wallAnchor: true, abutmentSockets: ["N", "E", "S", "W"] });
        }
    });
});
