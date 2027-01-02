/** Gate tests for SB-V34 and SC-V32: the Front's Generator Trailer and Geneva's Crystal Battery Van in units.json. */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../gameData.js";
import { rosterForFaction } from "../capabilities.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { CombatComponent, UnitComponent } from "../../ecs/Component.js";
import { VolatileComponent } from "../../ecs/combat/volatility.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const raw = Object.fromEntries(DATA_FILES.map((name) => [name, JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"))]));
const units = normalizeDefinitions(raw.units);
const buildings = normalizeDefinitions(raw.buildings);
const trailer = units.get("generator-trailer");
const van = units.get("crystal-battery-van");

describe("Stats: vehicles that bring power to a building (SB-V34, SC-V32)", () => {
    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([["generator-trailer", "factionB"], ["crystal-battery-van", "factionC"]])("%s is built by %s only and spawns unarmed", (id, owner) => {
        for (const faction of ["factionA", "factionB", "factionC"]) {
            expect(rosterForFaction(units, faction, "units").some((u) => u.id === id)).toBe(faction === owner);
        }
        const factory = new EntityFactory(new World(), {
            units,
            buildings,
            weapons: raw.weapons,
            rules: raw.rules,
            getUnitInfo: (key) => units.get(key) ?? null,
            getBuildingInfo: () => null,
            getWeaponInfo: (key) => raw.weapons[key] ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0x8f7d5c,
            getTileSize: () => 48
        });
        const entity = factory.createUnit(id, 240, 240, owner);
        expect(entity.getComponent(UnitComponent)).toMatchObject({ unitType: id, faction: owner });
        expect(entity.getComponent(CombatComponent)).toBeFalsy();
        expect(entity.getComponent(VolatileComponent)).toBeTruthy();
    });

    test("each feeds one building within two tiles for three minutes, with about a third of a basic power plant", () => {
        const plant = buildings.get("power-plant").power;
        for (const def of [trailer, van]) {
            const power = def.abilities.powersBuilding;
            expect(power).toMatchObject({ withinTiles: 2, seconds: 180 });
            expect(power.output / plant).toBeGreaterThan(0.25);
            expect(power.output / plant).toBeLessThan(0.45);
        }
    });

    test("the trailer is cheap and loud, the van is dear, silent and bursts harder", () => {
        expect(trailer.tier).toBe(1);
        expect(trailer.costs.diesel).toBe(0);
        expect(van.tier).toBe(2);
        expect(trailer.cost).toBeLessThan(van.cost);
        expect(trailer.abilities.powersBuilding.heardWithinTiles).toBeGreaterThan(0);
        expect(van.abilities.powersBuilding.silent).toBe(true);
        expect(van.volatility.deathDamage).toBeGreaterThan(trailer.volatility.deathDamage);
    });
});
