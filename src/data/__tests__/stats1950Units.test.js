/**
 * Gate tests for 1950s faction-specific unit and weapon stats (Wave 1: SA-V06, SA-V25..29, ...).
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../gameData.js";
import { rosterForFaction } from "../capabilities.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { UnitComponent } from "../../ecs/Component.js";
import { ROSTER_1950 } from "../roster1950.js";
import { resolveWarheads, damageAgainst } from "../../ecs/combat/damage.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

const TIER_1_LOCKED_RESOURCES = ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"];
const TIER_2_LOCKED_RESOURCES = ["plastics", "helium"];

function makeFactory(units, buildings) {
    const world = new World();
    const factory = new EntityFactory(world, {
        units,
        buildings,
        rules: readData("rules"),
        getUnitInfo: (id) => units.get(id) ?? null,
        getBuildingInfo: (id) => buildings.get(id) ?? null,
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getFactionColor: () => 0x3b82f6,
        getTileSize: () => 48
    });
    return { world, factory };
}

describe("Stats: 1950s UNCC units (SA-V06, SA-V25, SA-V26, SA-V27, SA-V28, SA-V29)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["crystal-burner", "UNCC Crystal Burner", "infantry", "none", 2, "flamethrower"],
        ["machine-gunner", "UNCC Heavy Machine-Gun Crew", "infantry", "none", 1, "heavy-mg"],
        ["rifle-grenadier", "UNCC Rifle Grenadier", "infantry", "none", 1, "rifle-grenade"],
        ["trench-mortar", "UNCC Trench Mortar Soldier", "infantry", "none", 2, "trench-mortar-shell"],
        ["radio-spotter", "UNCC Radio Spotter", "infantry", "none", 2, "spotter-carbine"],
        ["flame-tank", "UNCC Flame Tank", "vehicle", "heavy", 3, "tank-flamethrower"]
    ])("UNCC unit %s matches roster1950 id, tier cost locks and spawns for factionA only", (id, name, cls, armour, tier, weapon) => {
        expect(ROSTER_1950.a.units[id]).toBeDefined();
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
        expect(def.spriteId).toBe(`a-1950-${id}`);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();

        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        } else if (tier === 2) {
            for (const r of TIER_2_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }

        expect(rosterForFaction(units, "factionA", "units").map((u) => u.id)).toContain(id);
        expect(rosterForFaction(units, "factionB", "units").map((u) => u.id)).not.toContain(id);
        expect(rosterForFaction(units, "factionC", "units").map((u) => u.id)).not.toContain(id);

        const { factory } = makeFactory(units, buildings);
        const entity = factory.createUnit(id, 240, 240, "factionA");
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
    });

    test("UN flamethrower weapons use the fire warhead and burn crystal / bunkers", () => {
        for (const wid of ["flamethrower", "tank-flamethrower"]) {
            const w = raw.weapons[wid];
            expect(w).toBeDefined();
            expect(w.warhead).toBe("fire");
            expect(w.splash).not.toBeNull();
            expect(w.versus.light).toBeGreaterThan(0);
            expect(w.versus.heavy).toBeGreaterThan(0);
        }
        expect(units.get("crystal-burner").abilities?.burnsCrystal).toBe(true);
        expect(units.get("flame-tank").abilities?.burnsCrystal).toBe(true);
        expect(units.get("flame-tank").abilities?.fireImmune).toBe(true);
        expect(units.get("radio-spotter").sight).toBeGreaterThanOrEqual(9);
        expect(raw.weapons["trench-mortar-shell"].minRange).toBeGreaterThanOrEqual(1.5);
    });
});

describe("Stats: 1950s NALF soldiers (SB-V25, SB-V26, SB-V27, SB-V28, SB-V29, SB-V30)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test.each([
        ["smg-raider", "NALF Submachine-Gun Raider", "infantry", "none", 1, "smg"],
        ["petrol-bomber", "NALF Petrol-Bomb Fighter", "infantry", "none", 1, "petrol-bomb"],
        ["wadi-runner", "NALF Wadi Runner", "infantry", "none", 1, "scout-carbine"],
        ["lmg-gunner", "NALF Light Machine-Gunner", "infantry", "none", 2, "light-mg"],
        ["wadi-sharpshooter", "NALF Wadi Sharpshooter", "infantry", "none", 2, "sharpshooter-rifle"],
        ["aa-gunner", "NALF Heavy Anti-Air Gunner", "infantry", "none", 2, "heavy-aa-mg"]
    ])("NALF unit %s matches roster1950 id, tier cost locks and spawns for factionB only", (id, name, cls, armour, tier, weapon) => {
        expect(ROSTER_1950.b.units[id]).toBeDefined();
        const def = units.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionB"]);
        expect(def.class).toBe(cls);
        expect(def.armour).toBe(armour);
        expect(def.tier).toBe(tier);
        expect(def.weapon).toBe(weapon);
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.spriteId).toBe(`b-1950-${id}`);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();

        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        } else if (tier === 2) {
            for (const r of TIER_2_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }

        expect(rosterForFaction(units, "factionB", "units").map((u) => u.id)).toContain(id);
        expect(rosterForFaction(units, "factionA", "units").map((u) => u.id)).not.toContain(id);
        expect(rosterForFaction(units, "factionC", "units").map((u) => u.id)).not.toContain(id);

        const { factory } = makeFactory(units, buildings);
        const entity = factory.createUnit(id, 240, 240, "factionB");
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
    });

    test("NALF anti-air gunner hits air and ground; petrol-bomb uses fire warhead", () => {
        expect(raw.weapons["heavy-aa-mg"].targets).toEqual(expect.arrayContaining(["ground", "air"]));
        expect(raw.weapons["petrol-bomb"].warhead).toBe("fire");
        expect(units.get("wadi-runner").abilities?.fastCommandeer).toBe(true);
        expect(units.get("wadi-runner").sight).toBeGreaterThanOrEqual(8);
    });
});

describe("Stats: 1950s NALF road vehicles (SB-V31, SB-V32, SB-V33)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test.each([
        ["road-car", "NALF Road Car", 4],
        ["panel-van", "NALF Panel Van", 6],
        ["pickup-truck", "NALF Flatbed Pickup", 6]
    ])("NALF road vehicle %s matches roster1950 id, Tier 1 locks, capacity %d and spawns for factionB only", (id, name, capacity) => {
        expect(ROSTER_1950.b.units[id]).toBeDefined();
        const def = units.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionB"]);
        expect(def.class).toBe("vehicle");
        expect(def.tier).toBe(1);
        expect(def.movementClass).toBe("wheeled");
        expect(def.armour).toBe("light");
        expect(def.weapon).toBeNull();
        expect(def.transport?.capacity).toBe(capacity);
        expect(def.abilities?.roadSpeedBonus).toBe(0.35);
        expect(def.abilities?.civilianDisguise).toBe(true);
        expect(def.abilities?.convertibleKits).toHaveLength(3);
        expect(def.spriteId).toBe(`b-1950-${id}`);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();

        for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);

        expect(rosterForFaction(units, "factionB", "units").map((u) => u.id)).toContain(id);
        expect(rosterForFaction(units, "factionA", "units").map((u) => u.id)).not.toContain(id);
        expect(rosterForFaction(units, "factionC", "units").map((u) => u.id)).not.toContain(id);

        const { factory } = makeFactory(units, buildings);
        const entity = factory.createUnit(id, 240, 240, "factionB");
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
    });
});

describe("Stats: 1950s GEC units (SC-V06, SC-V13, SC-V15, SC-V28, SC-V29, SC-V30, SC-V31)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test.each([
        ["hazmat-trooper", "GEC Alpine Hazmat Trooper", "infantry", "none", 2, "chem-sprayer-lance"],
        ["volatile-sapper", "GEC Volatile Charge Sapper", "infantry", "none", 2, "hypergolic-flask"],
        ["chemical-projector", "GEC Pressurized Chemical Projector", "vehicle", "light", 3, "chem-sprayer-jet"],
        ["automatic-guard", "GEC Fortress Automatic Rifleman", "infantry", "none", 1, "auto-rifle"],
        ["rangefinder-spotter", "GEC Optical Rangefinder Soldier", "infantry", "none", 2, "rangefinder-pistol"],
        ["wire-missile-operator", "GEC Wire-Guided Anti-Tank Operator", "infantry", "none", 3, "wire-atgm"],
        ["facility-shock-guard", "GEC Facility Shock Guard", "infantry", "none", 2, "shock-smg"]
    ])("GEC unit %s matches roster1950 id, tier cost locks and spawns for factionC only", (id, name, cls, armour, tier, weapon) => {
        expect(ROSTER_1950.c.units[id]).toBeDefined();
        const def = units.get(id);
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual(["factionC"]);
        expect(def.class).toBe(cls);
        expect(def.armour).toBe(armour);
        expect(def.tier).toBe(tier);
        expect(def.weapon).toBe(weapon);
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.spriteId).toBe(`c-1950-${id}`);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();

        if (tier === 1) {
            for (const r of TIER_1_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        } else if (tier === 2) {
            for (const r of TIER_2_LOCKED_RESOURCES) expect(def.costs[r] ?? 0).toBe(0);
        }

        expect(rosterForFaction(units, "factionC", "units").map((u) => u.id)).toContain(id);
        expect(rosterForFaction(units, "factionA", "units").map((u) => u.id)).not.toContain(id);
        expect(rosterForFaction(units, "factionB", "units").map((u) => u.id)).not.toContain(id);

        const { factory } = makeFactory(units, buildings);
        const entity = factory.createUnit(id, 240, 240, "factionC");
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
    });

    test("Q87: GEC Cherenkovite chemical sprayers deal strictly 0 damage to closed vehicles, ships and aircraft", () => {
        const resolved = resolveWarheads(
            normalizeDefinitions(raw.weapons),
            normalizeDefinitions(raw.warheads)
        );
        for (const wid of ["chem-sprayer-lance", "chem-sprayer-jet"]) {
            const w = resolved.get(wid);
            expect(w).toBeDefined();
            expect(w.warhead).toBe("chem");
            expect(damageAgainst(w, "light")).toBe(0);
            expect(damageAgainst(w, "heavy")).toBe(0);
            expect(damageAgainst(w, "aircraft")).toBe(0);
            expect(damageAgainst(w, "naval")).toBe(0);
            expect(damageAgainst(w, "none")).toBeGreaterThan(0);
        }
        expect(units.get("hazmat-trooper").abilities?.crystalImmune).toBe(true);
        expect(units.get("hazmat-trooper").abilities?.seedsCrystal).toBeDefined();
        expect(units.get("chemical-projector").abilities?.seedsCrystal).toBeDefined();
        expect(units.get("chemical-projector").volatility?.deathDamage).toBeGreaterThan(0);
        expect(units.get("volatile-sapper").volatility?.deathDamage).toBeGreaterThan(0);
        expect(units.get("volatile-sapper").volatility?.deathRadius).toBeGreaterThan(1);
        expect(units.get("rangefinder-spotter").sight).toBeGreaterThanOrEqual(10);
    });
});
