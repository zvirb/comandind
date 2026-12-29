/**
 * Gate tests for SA-V23, SA-U28, SA-U29, SA-U30, SA-U33, SA-U35, SA-U36, SA-V24:
 * Faction A (UNCC) unit and ship stats and config in units.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, definitionForFaction, normalizeDefinitions } from "../gameData.js";
import { replacedIdsForFaction, rosterForFaction } from "../capabilities.js";
import { ROSTER_1950 } from "../roster1950.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { UnitComponent } from "../../ecs/Component.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { TransportComponent } from "../../ecs/transport/UnitTransportSystem.js";
import { FoodHarvesterComponent } from "../../ecs/economy/FoodHarvesterSystem.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { SupplySourceComponent } from "../../ecs/supply/fuel.js";
import { resolveCarrierDeckSpec } from "../../ecs/air/CarrierSystem.js";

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
        getFactionColor: () => 0x3b82f6,
        getTileSize: () => 48
    });
    return { world, factory };
}

describe("Stats: Faction A units and ships (SA-V23, SA-U28, SA-U29, SA-U30, SA-U33, SA-U35, SA-U36, SA-V24)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["liaison-officer", "UNCC Liaison Officer", "infantry", "none", 1, null],
        ["wreck-cutter", "UNCC Wreck Cutter", "vehicle", "heavy", 1, null]
    ])("UNCC-exclusive unit %s spawns for factionA only and uses Tier 1 resources", (id, name, cls, armour, tier, weapon) => {
        const def = units.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionA"]);
        expect(def.class).toBe(cls);
        expect(def.armour).toBe(armour);
        expect(def.tier).toBe(tier);
        expect(def.weapon).toBe(weapon);
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();
        for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        expect(rosterForFaction(units, "factionA", "units").map((u) => u.id)).toContain(id);
        expect(rosterForFaction(units, "factionB", "units").map((u) => u.id)).not.toContain(id);
        expect(rosterForFaction(units, "factionC", "units").map((u) => u.id)).not.toContain(id);

        const { factory } = makeFactory(units, buildings);
        const entity = factory.createUnit(id, 240, 240, "factionA");
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
    });

    test("cargo-truck (SA-U35) is 1.5x wheeled hauler with UNCC Army Six-Wheeler override", () => {
        const truck = units.get("cargo-truck");
        expect(truck).toMatchObject({
            tier: 1,
            movementClass: "wheeled",
            armour: "light",
            size: { length: 2.1, width: 1.3 },
            weapon: null
        });
        expect(truck.abilities?.modularBodies).toHaveLength(7);
        expect(truck.factionOverrides?.factionA?.name).toBe("UNCC Army Six-Wheeler");
        for (const r of TIER_1_LOCKED_RESOURCES) expect(truck.costs[r] ?? 0).toBe(0);
    });

    test.each([
        ["landing-craft", "UNCC Tank Landing Ship", 1, 5, 3, "landing-craft-gun"],
        ["frigate", "UNCC Flak Frigate", 3, 5, 2, "frigate-gun"],
        ["cruiser", "UNCC Gun Cruiser", 4, 8, 3, "cruiser-gun"],
        ["aircraft-carrier", "UNCC Fleet Carrier", 4, 10, 3, "carrier-defence-gun"],
        ["container-ship", "UNCC Converted Tanker", 3, 12, 3, null]
    ])("ship %s preserves NV01 specs and adds Faction A override (%s)", (id, expectedName, tier, length, width, weapon) => {
        const ship = units.get(id);
        expect(ship).toMatchObject({
            tier,
            movementClass: "naval",
            armour: "naval",
            prerequisites: ["naval-yard"],
            size: { length, width },
            weapon
        });
        expect(ship.buildTime).toBeGreaterThan(0);
        expect(ship.sight).toBeGreaterThan(0);
        expect(ship.tooltip?.role).toBeTruthy();
        expect(ship.costs.plastics ?? 0).toBe(0);
        expect(ship.costs.helium ?? 0).toBe(0);
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(ship.costs[r] ?? 0).toBe(0);
        }
        expect(ship.factionOverrides?.factionA?.name).toBe(expectedName);
    });
});

describe("Stats: UNCC builder and economy vehicles (SA-V01, SA-U21..24, SA-U31..32, SA-U34)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["builder", "UNCC Construction Crawler", 1, 4, 2.5, "a-1950-builder", "uncc-builder"],
        ["food-harvester", "UNCC Combine Harvester", 1, 1.4, 1, "a-food-harvester", "uncc-logistics"],
        ["mine-truck", "UNCC Quarry Dump Truck", 1, 2.7, 1.7, "a-mine-truck", "uncc-logistics"],
        ["mobile-mine", "UNCC Steam Shovel", 1, 2.7, 1.7, "a-mobile-mine", "uncc-engineer-vehicle"],
        ["oil-rig", "UNCC Crawler Drilling Rig", 2, 2.7, 1.7, "a-oil-rig", "uncc-engineer-vehicle"],
        ["supply-truck", "UNCC Fuel Bowser", 1, 1.5, 1, "a-supply-truck", "uncc-logistics"],
        ["train", "UNCC Supply Train", 1, 3, 1, "a-train", "uncc-logistics"],
        ["oil-tanker", "UNCC Fuel Semi-Trailer", 2, 2.7, 1.7, "a-oil-tanker", "uncc-logistics"]
    ])("shared unit %s resolves Faction A override (%s) with size, voice, tooltip and tier cost locks", (id, name, tier, length, width, spriteId, voiceSet) => {
        const base = units.get(id);
        expect(base).toBeDefined();
        expect(base.factions).toEqual(["factionA", "factionB", "factionC"]);
        const aDef = definitionForFaction(base, "factionA");
        expect(aDef).toMatchObject({ name, tier, size: { length, width }, spriteId, voiceSet });
        expect(aDef.buildTime).toBeGreaterThan(0);
        expect(aDef.turnRate).toBeGreaterThan(0);
        expect(aDef.sight).toBeGreaterThan(0);
        expect(aDef.tooltip?.role).toBeTruthy();
        expect(aDef.costs.plastics ?? 0).toBe(0);
        expect(aDef.costs.helium ?? 0).toBe(0);
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(aDef.costs[r] ?? 0).toBe(0);
        }

        // Non-Faction-A spawns keep shared base name unaffected.
        expect(definitionForFaction(base, "factionB").name).not.toBe(name);
        expect(definitionForFaction(base, "factionC").name).not.toBe(name);
    });

    test("all 8 UNCC economy vehicles spawn with their expected role components and EC77 train consist", () => {
        const { factory } = makeFactory(units, buildings);
        expect(factory.createUnit("builder", 240, 240, "factionA").getComponent(UnitComponent).isBuilder).toBe(true);
        expect(factory.createUnit("food-harvester", 240, 240, "factionA").hasComponent(FoodHarvesterComponent)).toBe(true);
        expect(factory.createUnit("mine-truck", 240, 240, "factionA").hasComponent(MetalTruckComponent)).toBe(true);
        expect(factory.createUnit("mobile-mine", 240, 240, "factionA").hasComponent(MobileMineComponent)).toBe(true);
        expect(factory.createUnit("oil-rig", 240, 240, "factionA").hasComponent(MobileMineComponent)).toBe(true);
        expect(factory.createUnit("supply-truck", 240, 240, "factionA").hasComponent(SupplySourceComponent)).toBe(true);
        expect(factory.createUnit("train", 240, 240, "factionA").hasComponent(SupplySourceComponent)).toBe(true);
        expect(factory.createUnit("oil-tanker", 240, 240, "factionA").hasComponent(MetalTruckComponent)).toBe(true);

        const trainBase = units.get("train");
        expect(trainBase.buildMenu).toBe(false);
        const trainA = definitionForFaction(trainBase, "factionA");
        expect(trainA.abilities?.consist).toMatchObject({
            lengthTiles: 3,
            bogieSpacingTiles: 0.95,
            couplerGapTiles: 0.25,
            wagonCount: 2,
            engineSpriteId: "a-train-engine",
            wagonSpriteId: "a-train-wagon"
        });
    });
});

describe("Stats: UNCC 1950s harvester, infantry, scout, carrier, line tank and breaching tank (SA-V02..V05, SA-V07..V10)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("harvester (SA-V02) preserves shared base stats and adds UNCC Armoured Harvester override", () => {
        const base = units.get("harvester");
        expect(base).toMatchObject({
            tier: 2,
            size: { length: 2, width: 1.5 },
            armour: "heavy",
            speed: 18,
            turnRate: 140,
            factions: ["factionA", "factionB", "factionC"]
        });
        const aDef = definitionForFaction(base, "factionA");
        expect(aDef).toMatchObject({
            name: "UNCC Armoured Harvester",
            spriteId: "a-1950-harvester",
            voiceSet: "uncc-logistics",
            speed: 18,
            turnRate: 126,
            health: 820
        });
        expect(aDef.costs.plastics ?? 0).toBe(0);
        expect(aDef.costs.helium ?? 0).toBe(0);
        expect(definitionForFaction(base, "factionB").name).not.toBe("UNCC Armoured Harvester");

        const { factory } = makeFactory(units, buildings, raw.weapons);
        expect(factory.createUnit("harvester", 240, 240, "factionA").hasComponent(HarvesterComponent)).toBe(true);
    });

    test.each([
        ["containment-rifleman", "UNCC Containment Rifleman", "infantry", "none", 1, "rifle", "rifle"],
        ["bazooka-soldier", "UNCC Bazooka Soldier", "infantry", "none", 1, "super-bazooka", "rocket"],
        ["field-engineer", "UNCC Field Engineer", "infantry", "none", 1, null, "engineer"],
        ["patrol-car", "UNCC Six-Wheel Patrol Car", "vehicle", "light", 1, "machine-gun", "scout"],
        ["troop-carrier", "UNCC Tracked Troop Carrier", "vehicle", "light", 2, "light-gun", "apc"],
        ["line-tank", "UNCC Line Tank", "vehicle", "heavy", 2, "main-cannon", "main-tank"],
        ["breaching-tank", "UNCC Breaching Tank", "vehicle", "heavy", 3, "demolition-petard", "special-1"]
    ])("%s matches roster1950, obeys Q59 locks, replaces %s for factionA only and spawns cleanly", (id, name, cls, armour, tier, weapon, covers) => {
        expect(ROSTER_1950.a.units[id]).toBeDefined();
        const def = units.get(id);
        expect(def).toMatchObject({
            name,
            class: cls,
            armour,
            tier,
            weapon,
            covers,
            factions: ["factionA"],
            spriteId: `a-1950-${id}`
        });
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.turnRate).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);
        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }

        const aRoster = rosterForFaction(units, "factionA", "units").map((u) => u.id);
        const bRoster = rosterForFaction(units, "factionB", "units").map((u) => u.id);
        const cRoster = rosterForFaction(units, "factionC", "units").map((u) => u.id);
        const bReplaced = new Set(replacedIdsForFaction(units, "factionB", "units"));
        const cReplaced = new Set(replacedIdsForFaction(units, "factionC", "units"));
        expect(aRoster).toContain(id);
        expect(aRoster).not.toContain(covers);
        expect(bRoster).not.toContain(id);
        if (!bReplaced.has(covers)) expect(bRoster).toContain(covers);
        expect(cRoster).not.toContain(id);
        if (!cReplaced.has(covers)) expect(cRoster).toContain(covers);

        const { factory } = makeFactory(units, buildings, raw.weapons);
        const entity = factory.createUnit(id, 240, 240, "factionA");
        const unit = entity.getComponent(UnitComponent);
        expect(unit.unitType).toBe(id);
        if (id === "field-engineer") expect(unit.isEngineer).toBe(true);
        if (id === "troop-carrier") {
            expect(entity.hasComponent(TransportComponent)).toBe(true);
            expect(entity.getComponent(TransportComponent).capacity).toBe(6);
        }
    });

    test("super-bazooka and demolition-petard weapons match authentic 1950s roles", () => {
        const bazooka = raw.weapons["super-bazooka"];
        expect(bazooka).toMatchObject({
            targets: ["ground"],
            warhead: "armour-piercing",
            projectile: { type: "ballistic" }
        });
        expect(bazooka.versus.heavy).toBeGreaterThan(1);

        const petard = raw.weapons["demolition-petard"];
        expect(petard).toMatchObject({
            targets: ["ground"],
            warhead: "high-explosive",
            projectile: { type: "ballistic" }
        });
        expect(petard.splash?.radius).toBeGreaterThan(0);
        expect(petard.splash?.edgeDamage).toBeGreaterThan(0);
        expect(petard.versus.concrete).toBeGreaterThan(1.5);
        expect(petard.versus.wood).toBeGreaterThan(1.5);
    });
});

describe("Stats: UNCC 1950s heavy, support and air units (SA-V11..SA-V18)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test.each([
        ["heavy-gun-tank", "UNCC Heavy Gun Tank", "vehicle", "heavy", 4, "conqueror-120mm", "heavy-tank"],
        ["siege-howitzer", "UNCC Siege Howitzer", "vehicle", "light", 3, "howitzer-shell", "artillery"],
        ["twin-flak-tank", "UNCC Twin Flak Tank", "vehicle", "light", 2, "twin-40mm-flak", "aa"],
        ["wall-layer", "UNCC Wall Layer", "vehicle", "heavy", 2, null, "special-2"],
        ["recovery-tank", "UNCC Recovery Tank", "vehicle", "heavy", 2, null, null],
        ["spotter-plane", "UNCC Spotter Plane", "air", "aircraft", 2, null, null],
        ["ground-attack-plane", "UNCC Ground Attack Plane", "air", "aircraft", 3, "skyraider-payload", "air"],
        ["jet-fighter", "UNCC Straight-Wing Jet Fighter", "air", "aircraft", 3, "meteor-quad-cannon", null]
    ])("%s matches roster1950, obeys Q59 locks, factionA isolation and spawns cleanly", (id, name, cls, armour, tier, weapon, covers) => {
        expect(ROSTER_1950.a.units[id]).toBeDefined();
        const def = units.get(id);
        expect(def).toMatchObject({
            name,
            class: cls,
            armour,
            tier,
            weapon,
            factions: ["factionA"],
            spriteId: `a-1950-${id}`
        });
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.turnRate).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);

        const aRoster = rosterForFaction(units, "factionA", "units").map((u) => u.id);
        const bRoster = rosterForFaction(units, "factionB", "units").map((u) => u.id);
        const cRoster = rosterForFaction(units, "factionC", "units").map((u) => u.id);
        expect(aRoster).toContain(id);
        expect(bRoster).not.toContain(id);
        expect(cRoster).not.toContain(id);
        if (covers) {
            const bReplaced = new Set(replacedIdsForFaction(units, "factionB", "units"));
            const cReplaced = new Set(replacedIdsForFaction(units, "factionC", "units"));
            expect(def.covers).toBe(covers);
            expect(aRoster).not.toContain(covers);
            if (!bReplaced.has(covers)) expect(bRoster).toContain(covers);
            if (covers !== "special-2" && !cReplaced.has(covers)) expect(cRoster).toContain(covers);
        }

        const { factory } = makeFactory(units, buildings, raw.weapons);
        const entity = factory.createUnit(id, 240, 240, "factionA");
        const unit = entity.getComponent(UnitComponent);
        expect(unit.unitType).toBe(id);
        if (id === "heavy-gun-tank") {
            expect(unit.isHeavy).toBe(true);
            expect(def.speed).toBeLessThan(12);
        }
        if (id === "spotter-plane") {
            expect(def.flightMode).toBe("loiter");
            expect(def.aircraft.loiterRadius).toBeGreaterThan(0);
        }
        if (id === "jet-fighter") {
            expect(def.aircraft.canInterceptAir).toBe(true);
        }
    });

    test("four new UNCC 1950s weapons match their combat roles", () => {
        expect(raw.weapons["conqueror-120mm"]).toMatchObject({
            targets: ["ground"],
            warhead: "armour-piercing",
            projectile: { type: "ballistic" }
        });
        expect(raw.weapons["conqueror-120mm"].versus.heavy).toBeGreaterThan(1.4);

        expect(raw.weapons["twin-40mm-flak"]).toMatchObject({
            targets: ["air", "ground"],
            warhead: "high-explosive"
        });
        expect(raw.weapons["twin-40mm-flak"].versus.aircraft).toBeGreaterThan(1.2);
        expect(raw.weapons["twin-40mm-flak"].versus.none).toBeGreaterThan(1.1);

        expect(raw.weapons["skyraider-payload"]).toMatchObject({
            targets: ["ground"],
            warhead: "fire",
            trajectory: "ballistic"
        });
        expect(raw.weapons["skyraider-payload"].splash?.radius).toBeGreaterThan(0);

        expect(raw.weapons["meteor-quad-cannon"]).toMatchObject({
            targets: ["air"],
            warhead: "armour-piercing"
        });
    });
});

describe("Stats: UNCC 1950s bomber, helicopter, hero commander and doctor (SA-V19..SA-V22)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test.each([
        ["heavy-bomber", "UNCC Four-Engine Bomber", "air", "aircraft", 4, "carpet-bomb-bay", "bomber"],
        ["transport-helicopter", "UNCC Tandem-Rotor Helicopter", "air", "aircraft", 3, null, null],
        ["wall-commander", "UNCC Wall Commander", "infantry", "none", 4, "commander-sidearm", null],
        ["un-doctor", "UNCC UN Doctor", "infantry", "none", 2, null, null]
    ])("%s matches roster1950, obeys Q59 locks, factionA isolation and spawns cleanly", (id, name, cls, armour, tier, weapon, covers) => {
        expect(ROSTER_1950.a.units[id]).toBeDefined();
        const def = units.get(id);
        expect(def).toMatchObject({
            name,
            class: cls,
            armour,
            tier,
            weapon,
            factions: ["factionA"],
            spriteId: `a-1950-${id}`
        });
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.turnRate).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);

        const aRoster = rosterForFaction(units, "factionA", "units").map((u) => u.id);
        const bRoster = rosterForFaction(units, "factionB", "units").map((u) => u.id);
        const cRoster = rosterForFaction(units, "factionC", "units").map((u) => u.id);
        expect(aRoster).toContain(id);
        expect(bRoster).not.toContain(id);
        expect(cRoster).not.toContain(id);
        if (covers) {
            const bReplaced = new Set(replacedIdsForFaction(units, "factionB", "units"));
            const cReplaced = new Set(replacedIdsForFaction(units, "factionC", "units"));
            expect(def.covers).toBe(covers);
            expect(aRoster).not.toContain(covers);
            if (!bReplaced.has(covers)) expect(bRoster).toContain(covers);
            if (!cReplaced.has(covers)) expect(cRoster).toContain(covers);
        }

        const { factory } = makeFactory(units, buildings, raw.weapons);
        const entity = factory.createUnit(id, 240, 240, "factionA");
        const unit = entity.getComponent(UnitComponent);
        expect(unit.unitType).toBe(id);

        if (id === "heavy-bomber") {
            expect(def.costs["clean-energy"]).toBe(3);
            expect(def.aircraft.carrierCapable).toBe(false);
            expect(resolveCarrierDeckSpec("aircraft-carrier", "factionA", raw.units).allowedAircraft).not.toContain("heavy-bomber");
        }
        if (id === "transport-helicopter") {
            expect(entity.hasComponent(TransportComponent)).toBe(true);
            expect(entity.getComponent(TransportComponent).capacity).toBe(6);
            expect(def.aircraft.carrierCapable).toBe(true);
            expect(resolveCarrierDeckSpec("aircraft-carrier", "factionA", raw.units).allowedAircraft).toContain("transport-helicopter");
        }
        if (id === "wall-commander") {
            expect(def.abilities?.heroLimit).toBe(1);
            expect(def.abilities?.calmAndHoldAura).toMatchObject({
                suppressesPanic: true,
                suppressesFear: true
            });
        }
        if (id === "un-doctor") {
            expect(def.weapon).toBeNull();
            expect(def.abilities?.treatsCrystalSickness).toBe(true);
            expect(def.abilities?.healsTownspeople).toBe(true);
            expect(JSON.stringify(raw.units["un-doctor"])).not.toMatch(/red\s*cross/i);
        }
    });

    test("carpet-bomb-bay and commander-sidearm match authentic 1950s roles", () => {
        const bay = raw.weapons["carpet-bomb-bay"];
        expect(bay).toMatchObject({
            targets: ["ground"],
            warhead: "high-explosive",
            projectile: { type: "ballistic" },
            trajectory: "ballistic"
        });
        expect(bay.splash?.radius).toBeGreaterThan(2);
        expect(bay.versus.concrete).toBeGreaterThan(1.2);
        expect(bay.versus.wood).toBeGreaterThan(1.2);

        const sidearm = raw.weapons["commander-sidearm"];
        expect(sidearm).toMatchObject({
            targets: ["ground"],
            warhead: "small-arms",
            projectile: { type: "instant" },
            splash: null,
            trajectory: "direct"
        });
        expect(sidearm.versus.none).toBeGreaterThan(1.2);
    });
});
