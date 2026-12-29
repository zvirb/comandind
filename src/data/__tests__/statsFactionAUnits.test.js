/**
 * Gate tests for SA-V23, SA-U28, SA-U29, SA-U30, SA-U33, SA-U35, SA-U36, SA-V24:
 * Faction A (UNCC) unit and ship stats and config in units.json.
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

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

const TIER_1_LOCKED_RESOURCES = ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"];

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
