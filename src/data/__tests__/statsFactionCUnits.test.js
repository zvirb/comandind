/**
 * Gate tests for SC-U21 to SC-U24, SC-U28, SC-U31, SC-U32, SC-U34, SC-U35 and
 * SC-V01 to SC-V27: Geneva's (GEC) working vehicles, soldiers, tanks and aircraft in units.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError, resolveWeapons } from "../dataValidation.js";
import { resolveWarheads } from "../../ecs/combat/damage.js";
import { DATA_FILES, definitionForFaction, normalizeDefinitions } from "../gameData.js";
import { replacedIdsForFaction, resolveForFaction, rosterForFaction } from "../capabilities.js";
import { ROSTER_1950 } from "../roster1950.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { CombatComponent, UnitComponent } from "../../ecs/Component.js";
import { TransportComponent } from "../../ecs/transport/UnitTransportSystem.js";
import { CrystalBatteryComponent } from "../../ecs/supply/crystalBattery.js";
import { ALPINE_MARKSMAN_HERO_SPEC } from "../../ecs/combat/soldierTactics.js";
import { isAutoloaderGunner, isComputingTruckEntity, isRangefinderGunner, isRangefinderSpotter } from "../../ecs/combat/rangefinderFireControl.js";
import { isWireGuidedWeapon } from "../../ecs/combat/squashHeadAndWireMissile.js";
import { VolatileComponent } from "../../ecs/combat/volatility.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const raw = Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));
const weapons = resolveWarheads(normalizeDefinitions(raw.weapons), normalizeDefinitions(raw.warheads));
const units = resolveWeapons(normalizeDefinitions(raw.units), weapons);
const buildings = resolveWeapons(normalizeDefinitions(raw.buildings), weapons);

const LOCKED = {
    1: ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"],
    2: ["plastics", "helium"],
    3: [],
    4: []
};
const idsOf = (faction) => rosterForFaction(units, faction, "units").map((u) => u.id);

function spawn(id) {
    const factory = new EntityFactory(new World(), {
        units,
        buildings,
        weapons: raw.weapons,
        rules: raw.rules,
        getUnitInfo: (key) => units.get(key) ?? null,
        getBuildingInfo: (key) => buildings.get(key) ?? null,
        getWeaponInfo: (key) => raw.weapons[key] ?? null,
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getFactionColor: () => 0x0891b2,
        getTileSize: () => 48
    });
    return factory.createUnit(id, 240, 240, "factionC");
}

/** Damage a second for 100 credits. */
const value = (def) => (def.weaponInfo.damage / def.weaponInfo.reload / def.cost) * 100;

describe("Stats: Geneva's units (SC-U21 to SC-V27)", () => {
    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["builder", "c-1950-builder", 1500, 600, 20],
        ["harvester", "c-1950-harvester", 1000, 700, 18],
        ["food-harvester", "c-food-harvester", 650, 500, 22],
        ["mine-truck", "c-mine-truck", 700, null, null],
        ["mobile-mine", "c-mobile-mine", 1200, null, null],
        ["oil-rig", "c-oil-rig", 1500, null, null],
        ["oil-tanker", "c-oil-tanker", null, null, null],
        ["supply-truck", "c-supply-truck", null, null, null],
        ["cargo-truck", "c-cargo-truck", null, null, null],
        ["train", "c-train", 500, 500, 60],
        ["landing-craft", "c-landing-craft", null, null, null]
    ])("shared %s has Geneva's own stats: dearer, lighter and no slower than the shared one", (id, spriteId) => {
        const base = units.get(id);
        const def = definitionForFaction(base, "factionC");
        expect(def.name).toMatch(/^GEC /);
        expect(def).toMatchObject({ tier: base.tier, size: base.size, spriteId });
        expect(def.cost).toBeGreaterThan(base.cost);
        expect(def.cost).toBeLessThanOrEqual(base.cost * 1.15);
        expect(def.health).toBeLessThan(base.health);
        expect(def.health).toBeGreaterThanOrEqual(base.health * 0.75);
        expect(def.speed).toBeGreaterThanOrEqual(base.speed);
        expect(def.tooltip.role).toBeTruthy();
        for (const r of LOCKED[base.tier]) expect(def.costs[r] ?? 0).toBe(0);
        for (const other of ["factionA", "factionB"]) expect(definitionForFaction(base, other).name).not.toBe(def.name);
    });

    test.each([
        ["alpine-guard", 1, "rifle"],
        ["recoilless-guard", 1, "rocket"],
        ["survey-engineer", 1, "engineer"],
        ["alpine-marksman", 4, null],
        ["rangefinder-car", 1, "scout"],
        ["alpine-halftrack", 2, "apc"],
        ["oscillating-light-tank", 2, "light-tank"],
        ["precision-tank", 2, "main-tank"],
        ["oerlikon-flak-track", 2, "aa"],
        ["casemate-destroyer", 3, "special-1"],
        ["chemical-mortar", 3, "artillery"],
        ["twin-drum-tank", 4, "heavy-tank"],
        ["turboprop-strike", 3, "air"],
        ["helium-airship", 4, "bomber"],
        ["squash-head-tank", 3, null],
        ["missile-carrier", 3, null],
        ["foam-tender", 3, null],
        ["computing-truck", 3, null],
        ["alloy-reclaimer", 1, null],
        ["light-helicopter", 2, null],
        ["four-rotor-lifter", 3, null]
    ])("%s is Geneva's alone, tier %i, stands in for %s and spawns", (id, tier, covers) => {
        const def = units.get(id);
        const roster = ROSTER_1950.c.units[id];
        expect(def).toMatchObject({ name: `GEC ${roster.name}`, tier, factions: ["factionC"], spriteId: `c-1950-${id}` });
        expect(def.covers ?? null).toBe(covers);
        expect(roster.covers).toBe(covers);
        for (const field of ["buildTime", "turnRate", "sight"]) expect(def[field]).toBeGreaterThan(0);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip.role).toBeTruthy();
        if (def.class === "vehicle") expect(def.fuel.shots === undefined).toBe(def.weapon === null);
        for (const r of LOCKED[tier]) expect(def.costs[r] ?? 0).toBe(0);
        expect(idsOf("factionC")).toContain(id);
        expect(idsOf("factionA")).not.toContain(id);
        expect(idsOf("factionB")).not.toContain(id);
        if (covers) {
            expect(replacedIdsForFaction(units, "factionC", "units")).toContain(covers);
            expect(resolveForFaction(covers, "units", "factionC", units)).toBe(id);
        }
        const entity = spawn(id);
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
        expect(Boolean(entity.getComponent(CombatComponent))).toBe(def.weapon !== null);
    });

    test.each([
        ["precision-tank", ["line-tank", "salvaged-tank"]],
        ["oscillating-light-tank", ["gun-jeep"]],
        ["twin-drum-tank", ["heavy-gun-tank"]],
        ["casemate-destroyer", ["ambush-gun"]],
        ["oerlikon-flak-track", ["twin-flak-tank", "quad-gun-truck"]],
        ["recoilless-guard", ["bazooka-soldier", "recoilless-gunner"]],
        ["alpine-guard", ["containment-rifleman", "militia-fighter"]]
    ])("%s costs more than its rivals, and is the one that hits from further away", (id, rivals) => {
        const def = units.get(id);
        for (const rival of rivals.map((key) => units.get(key))) {
            expect(def.cost).toBeGreaterThan(rival.cost);
            if (id !== "twin-drum-tank") expect(def.weaponInfo.range).toBeGreaterThan(rival.weaponInfo.range);
        }
    });

    test("damage for the price stays in the DS20 bands", () => {
        const bands = {
            "alpine-halftrack": [1.8, 2.8],
            "oscillating-light-tank": [2.8, 4.2],
            "precision-tank": [1.8, 3],
            "casemate-destroyer": [1.8, 2.8],
            "squash-head-tank": [1.8, 2.8],
            "missile-carrier": [1.8, 2.8],
            "twin-drum-tank": [1.4, 2.2],
            "turboprop-strike": [1.8, 2.8],
            "helium-airship": [1.4, 2.2]
        };
        for (const [id, [low, high]] of Object.entries(bands)) {
            expect(value(units.get(id))).toBeGreaterThanOrEqual(low);
            expect(value(units.get(id))).toBeLessThanOrEqual(high);
        }
    });

    test("special abilities that matches already run find what they look for", () => {
        for (const id of ["precision-tank", "oscillating-light-tank", "casemate-destroyer", "chemical-mortar", "twin-drum-tank", "squash-head-tank"]) {
            expect(isRangefinderGunner(spawn(id))).toBe(true);
            expect(spawn(id).getComponent(VolatileComponent)).toBeTruthy();
        }
        for (const id of ["oscillating-light-tank", "twin-drum-tank"]) expect(isAutoloaderGunner(spawn(id))).toBe(true);
        expect(isRangefinderSpotter(spawn("rangefinder-car"))).toBe(true);
        expect(isComputingTruckEntity(spawn("computing-truck"))).toBe(true);
        expect(spawn("alpine-halftrack").getComponent(CrystalBatteryComponent)).toBeTruthy();
        expect(isWireGuidedWeapon(units.get("missile-carrier").weaponInfo)).toBe(true);
        expect(units.get("squash-head-tank").weaponInfo.squashHead).toBe(true);

        const marksman = units.get("alpine-marksman");
        expect(marksman.abilities).toMatchObject({ heroLimit: 1, uniquePerPlayer: true });
        expect(marksman.weaponInfo.range).toBeGreaterThanOrEqual(ALPINE_MARKSMAN_HERO_SPEC.minRangeTiles);
        expect(marksman.weaponInfo.reload).toBeLessThanOrEqual(ALPINE_MARKSMAN_HERO_SPEC.maxReloadSeconds);
        expect(marksman.weaponInfo.damage).toBeGreaterThanOrEqual(ALPINE_MARKSMAN_HERO_SPEC.minDamage);
    });

    test("carriers, helicopters and the airship", () => {
        expect(spawn("alpine-halftrack").getComponent(TransportComponent)).toBeTruthy();
        expect(spawn("light-helicopter").getComponent(TransportComponent)).toBeTruthy();
        expect(units.get("light-helicopter").transport.capacity).toBe(4);
        expect(units.get("four-rotor-lifter").transport.sling).toBe("light");
        for (const id of ["light-helicopter", "four-rotor-lifter", "helium-airship"]) {
            expect(units.get(id)).toMatchObject({ flightMode: "hover", runwayLength: 0 });
        }
        expect(units.get("alloy-reclaimer").abilities.wreckSalvage.salvageRatio)
            .toBeGreaterThan(units.get("wreck-cutter").abilities.wreckSalvage.salvageRatio);
    });
});
