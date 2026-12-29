/**
 * Gate tests for SB-U23..U37, SB-V01..V06, SB-V24:
 * Faction B (NALF) 1950s economy vehicles, scrap truck, train, coastal lighter,
 * boiler/market lorries, builder, fast harvester and core infantry stats in units.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError, resolveWeapons } from "../dataValidation.js";
import { resolveWarheads } from "../../ecs/combat/damage.js";
import { DATA_FILES, definitionForFaction, normalizeDefinitions } from "../gameData.js";
import { rosterForFaction } from "../capabilities.js";
import { ROSTER_1950 } from "../roster1950.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { CombatComponent, UnitComponent } from "../../ecs/Component.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { TransportComponent } from "../../ecs/transport/UnitTransportSystem.js";
import { FoodHarvesterComponent } from "../../ecs/economy/FoodHarvesterSystem.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { SupplySourceComponent } from "../../ecs/supply/fuel.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

const TIER_1_LOCKED_RESOURCES = ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"];
const TIER_2_LOCKED_RESOURCES = ["crystal", "plastics", "helium", "clean-energy"];

function makeFactory(units, buildings, weapons = null) {
    const world = new World();
    const factory = new EntityFactory(world, {
        units,
        buildings,
        weapons,
        rules: readData("rules"),
        getUnitInfo: (id) => units.get(id) ?? null,
        getBuildingInfo: (id) => buildings.get(id) ?? null,
        getWeaponInfo: weapons ? (id) => weapons[id] ?? null : () => null,
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getFactionColor: () => 0xd97706,
        getTileSize: () => 48
    });
    return { world, factory };
}

describe("Stats: Faction B economy vehicles, scrap truck, train and coastal lighter (SB-U23..U34, SB-V24)", () => {
    const raw = loadAll();
    const warheads = normalizeDefinitions(raw.warheads);
    const weapons = resolveWarheads(normalizeDefinitions(raw.weapons), warheads);
    const units = resolveWeapons(normalizeDefinitions(raw.units), weapons);
    const buildings = resolveWeapons(normalizeDefinitions(raw.buildings), weapons);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test("scrap-truck (SB-V24) matches roster1950, obeys Q59 Tier 1 locks, is factionB-exclusive and spawns cleanly", () => {
        expect(ROSTER_1950.b.units["scrap-truck"]).toBeDefined();
        const def = units.get("scrap-truck");
        expect(def).toMatchObject({
            name: "NALF Scrap Truck",
            class: "vehicle",
            tier: 1,
            armour: "light",
            movementClass: "wheeled",
            weapon: null,
            factions: ["factionB"],
            spriteId: "b-1950-scrap-truck",
            size: { length: 1.8, width: 1.1 }
        });
        expect(def.fuel?.shots).toBeUndefined();
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.turnRate).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();
        expect(def.abilities?.wreckSalvage).toMatchObject({
            salvageRatio: 0.5,
            leavesRemainingHalf: true,
            fastStrip: true
        });
        for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);

        expect(rosterForFaction(units, "factionB", "units").map((u) => u.id)).toContain("scrap-truck");
        expect(rosterForFaction(units, "factionA", "units").map((u) => u.id)).not.toContain("scrap-truck");
        expect(rosterForFaction(units, "factionC", "units").map((u) => u.id)).not.toContain("scrap-truck");

        const { factory } = makeFactory(units, buildings, raw.weapons);
        expect(factory.createUnit("scrap-truck", 240, 240, "factionB").getComponent(UnitComponent).unitType).toBe("scrap-truck");
    });

    test.each([
        ["food-harvester", "NALF Farm Tractor and Cart", 1, 1.4, 1, "b-food-harvester", "nalf-logistics"],
        ["mine-truck", "NALF Overloaded Lorry", 1, 2.7, 1.7, "b-mine-truck", "nalf-logistics"],
        ["mobile-mine", "NALF Drill and Blast Truck", 1, 2.7, 1.7, "b-mobile-mine", "nalf-engineer-vehicle"],
        ["oil-rig", "NALF Wildcat Rig", 2, 2.7, 1.7, "b-oil-rig", "nalf-engineer-vehicle"],
        ["landing-craft", "NALF Coastal Lighter", 1, 5, 3, "b-landing-craft", "nalf-naval"],
        ["supply-truck", "NALF Jerrycan Pickup", 1, 1.5, 1, "b-supply-truck", "nalf-logistics"],
        ["train", "NALF Patched Goods Train", 1, 3, 1, "b-train", "nalf-logistics"],
        ["oil-tanker", "NALF Boiler Lorry", 2, 2.7, 1.7, "b-oil-tanker", "nalf-logistics"],
        ["cargo-truck", "NALF Market Lorry", 1, 2.1, 1.3, "b-cargo-truck", "nalf-logistics"],
        ["builder", "NALF Camouflaged Workshop Truck", 1, 4, 2.5, "b-1950-builder", "nalf-engineer-vehicle"],
        ["harvester", "NALF Fast Harvester", 2, 2, 1.5, "b-1950-harvester", "nalf-logistics"]
    ])("shared unit %s resolves Faction B override (%s) with size, voice, tooltip and tier cost locks", (id, name, tier, length, width, spriteId, voiceSet) => {
        const base = units.get(id);
        expect(base).toBeDefined();
        expect(base.factions).toEqual(["factionA", "factionB", "factionC"]);
        const bDef = definitionForFaction(base, "factionB");
        expect(bDef).toMatchObject({ name, tier, size: { length, width }, spriteId, voiceSet });
        expect(bDef.buildTime).toBeGreaterThan(0);
        expect(bDef.turnRate).toBeGreaterThan(0);
        expect(bDef.sight).toBeGreaterThan(0);
        expect(bDef.tooltip?.role).toBeTruthy();
        expect(bDef.costs.plastics ?? 0).toBe(0);
        expect(bDef.costs.helium ?? 0).toBe(0);
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(bDef.costs[r] ?? 0).toBe(0);
        }

        // Non-Faction-B spawns keep their own names unaffected.
        expect(definitionForFaction(base, "factionA").name).not.toBe(name);
        expect(definitionForFaction(base, "factionC").name).not.toBe(name);
    });

    test("NALF Coastal Lighter (SB-U30) sits inside NV01 bands and train (SB-U34) carries EC77 consist sprites", () => {
        const lighter = definitionForFaction(units.get("landing-craft"), "factionB");
        expect(lighter.movementClass).toBe("naval");
        expect(lighter.armour).toBe("naval");
        expect(lighter.cost).toBeGreaterThanOrEqual(650);
        expect(lighter.cost).toBeLessThanOrEqual(800);
        expect(lighter.health).toBeGreaterThanOrEqual(500);
        expect(lighter.health).toBeLessThanOrEqual(660);
        expect(lighter.speed).toBeGreaterThanOrEqual(13);
        expect(lighter.speed).toBeLessThanOrEqual(17);

        const train = definitionForFaction(units.get("train"), "factionB");
        expect(train.buildMenu).toBe(false);
        expect(train.abilities?.consist).toMatchObject({
            engineSpriteId: "b-train-engine",
            wagonSpriteId: "b-train-wagon"
        });
    });

    test("all 11 NALF shared vehicles spawn with their expected role components", () => {
        const { factory } = makeFactory(units, buildings, raw.weapons);
        expect(factory.createUnit("food-harvester", 240, 240, "factionB").hasComponent(FoodHarvesterComponent)).toBe(true);
        expect(factory.createUnit("mine-truck", 240, 240, "factionB").hasComponent(MetalTruckComponent)).toBe(true);
        expect(factory.createUnit("mobile-mine", 240, 240, "factionB").hasComponent(MobileMineComponent)).toBe(true);
        expect(factory.createUnit("oil-rig", 240, 240, "factionB").hasComponent(MobileMineComponent)).toBe(true);
        expect(factory.createUnit("landing-craft", 240, 240, "factionB").hasComponent(TransportComponent)).toBe(true);
        expect(factory.createUnit("supply-truck", 240, 240, "factionB").hasComponent(SupplySourceComponent)).toBe(true);
        expect(factory.createUnit("train", 240, 240, "factionB").getComponent(UnitComponent).unitType).toBe("train");
        expect(factory.createUnit("oil-tanker", 240, 240, "factionB").hasComponent(MetalTruckComponent)).toBe(true);
        expect(factory.createUnit("cargo-truck", 240, 240, "factionB").getComponent(UnitComponent).unitType).toBe("cargo-truck");

        const builder = factory.createUnit("builder", 240, 240, "factionB").getComponent(UnitComponent);
        expect(builder.isBuilder).toBe(true);
        expect(builder.deploysTo).toBe("command-trailer");

        const harvesterEntity = factory.createUnit("harvester", 240, 240, "factionB");
        expect(harvesterEntity.hasComponent(HarvesterComponent)).toBe(true);
        expect(definitionForFaction(units.get("harvester"), "factionB").speed)
            .toBeGreaterThan(definitionForFaction(units.get("harvester"), "factionA").speed);
    });

    test.each([
        ["militia-fighter", "NALF Militia Fighter", 1, "rifle", "militia-carbine", "b-1950-militia-fighter", "nalf-rifleman"],
        ["recoilless-gunner", "NALF Recoilless Gunner", 1, "rocket", "recoilless-57mm", "b-1950-recoilless-gunner", "nalf-rifleman"],
        ["salvage-mechanic", "NALF Salvage Mechanic", 1, "engineer", null, "b-1950-salvage-mechanic", "nalf-engineer"],
        ["saboteur", "NALF Saboteur", 2, undefined, null, "b-1950-saboteur", "nalf-saboteur"]
    ])("NALF core infantry %s (SB-V03..V06) matches roster1950, locks, faction exclusivity and role", (id, name, tier, covers, weapon, spriteId, voiceSet) => {
        expect(ROSTER_1950.b.units[id]).toBeDefined();
        const def = units.get(id);
        expect(def).toMatchObject({
            name,
            class: "infantry",
            tier,
            armour: "none",
            movementClass: "infantry",
            weapon,
            factions: ["factionB"],
            spriteId,
            voiceSet
        });
        if (covers) expect(def.covers).toBe(covers);
        else expect(def.covers).toBeUndefined();
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.turnRate).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.tooltip?.role).toBeTruthy();

        const locked = tier === 1 ? TIER_1_LOCKED_RESOURCES : TIER_2_LOCKED_RESOURCES;
        for (const r of locked) expect(def.costs[r] ?? 0).toBe(0);

        const bRoster = rosterForFaction(units, "factionB", "units").map((u) => u.id);
        const aRoster = rosterForFaction(units, "factionA", "units").map((u) => u.id);
        const cRoster = rosterForFaction(units, "factionC", "units").map((u) => u.id);
        expect(bRoster).toContain(id);
        expect(aRoster).not.toContain(id);
        expect(cRoster).not.toContain(id);
        if (covers) expect(bRoster).not.toContain(covers);

        const { factory } = makeFactory(units, buildings, raw.weapons);
        const entity = factory.createUnit(id, 240, 240, "factionB");
        const unit = entity.getComponent(UnitComponent);
        expect(unit.unitType).toBe(id);
        if (weapon) expect(entity.hasComponent(CombatComponent)).toBe(true);
        else expect(entity.hasComponent(CombatComponent)).toBe(false);
        if (id === "salvage-mechanic") expect(unit.isEngineer).toBe(true);
    });

    test("SB-V03 militia-fighter is the cheapest soldier and SB-V04 recoilless-gunner outranges super-bazooka", () => {
        const infantryCosts = [...units.values()].filter((u) => u.class === "infantry" && u.cost > 0).map((u) => u.cost);
        expect(units.get("militia-fighter").cost).toBe(Math.min(...infantryCosts));
        expect(units.get("militia-fighter").canHunt).toBe(true);

        const r57 = raw.weapons["recoilless-57mm"];
        const bazooka = raw.weapons["super-bazooka"];
        expect(r57.range).toBeGreaterThan(bazooka.range);
        expect(r57.range).toBeGreaterThan(raw.weapons.rocket.range);

        const militiaDps = (raw.weapons["militia-carbine"].damage / raw.weapons["militia-carbine"].reload) * 1.25;
        const militiaDpsPer100 = (militiaDps / units.get("militia-fighter").cost) * 100;
        expect(militiaDpsPer100).toBeGreaterThanOrEqual(5.0);
        expect(militiaDpsPer100).toBeLessThanOrEqual(7.5);

        const recoillessDps = (r57.damage / r57.reload) * r57.versus.heavy;
        const recoillessDpsPer100 = (recoillessDps / units.get("recoilless-gunner").cost) * 100;
        expect(recoillessDpsPer100).toBeGreaterThanOrEqual(4.0);
        expect(recoillessDpsPer100).toBeLessThanOrEqual(5.5);
    });
});
