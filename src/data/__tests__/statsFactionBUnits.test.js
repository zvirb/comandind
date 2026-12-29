/**
 * Gate tests for SB-U23, SB-V24, SB-U24, SB-U25, SB-U26, SB-U30, SB-U33, SB-U34:
 * Faction B (NALF) 1950s economy vehicles, scrap truck, train and coastal lighter stats in units.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, definitionForFaction, normalizeDefinitions } from "../gameData.js";
import { rosterForFaction } from "../capabilities.js";
import { ROSTER_1950 } from "../roster1950.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { UnitComponent } from "../../ecs/Component.js";
import { TransportComponent } from "../../ecs/transport/UnitTransportSystem.js";
import { FoodHarvesterComponent } from "../../ecs/economy/FoodHarvesterSystem.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { SupplySourceComponent } from "../../ecs/supply/fuel.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

const TIER_1_LOCKED_RESOURCES = ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"];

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
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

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
        ["train", "NALF Patched Goods Train", 1, 3, 1, "b-train", "nalf-logistics"]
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

    test("all 7 NALF shared vehicles spawn with their expected role components", () => {
        const { factory } = makeFactory(units, buildings, raw.weapons);
        expect(factory.createUnit("food-harvester", 240, 240, "factionB").hasComponent(FoodHarvesterComponent)).toBe(true);
        expect(factory.createUnit("mine-truck", 240, 240, "factionB").hasComponent(MetalTruckComponent)).toBe(true);
        expect(factory.createUnit("mobile-mine", 240, 240, "factionB").hasComponent(MobileMineComponent)).toBe(true);
        expect(factory.createUnit("oil-rig", 240, 240, "factionB").hasComponent(MobileMineComponent)).toBe(true);
        expect(factory.createUnit("landing-craft", 240, 240, "factionB").hasComponent(TransportComponent)).toBe(true);
        expect(factory.createUnit("supply-truck", 240, 240, "factionB").hasComponent(SupplySourceComponent)).toBe(true);
        expect(factory.createUnit("train", 240, 240, "factionB").getComponent(UnitComponent).unitType).toBe("train");
    });
});
