/**
 * Gate tests for SC-U36, SC-U25, SC-U26:
 * Faction C (GEC) naval and offshore ship stats in units.json.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError } from "../dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../gameData.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { UnitComponent } from "../../ecs/Component.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

function makeFactory(units, buildings) {
    const world = new World();
    const factory = new EntityFactory(world, {
        units,
        buildings,
        rules: readData("rules"),
        getUnitInfo: (id) => units.get(id) ?? null,
        getBuildingInfo: (id) => buildings.get(id) ?? null,
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getFactionColor: () => 0x0ea5e9,
        getTileSize: () => 48
    });
    return { world, factory };
}

describe("Stats: Faction C naval and offshore craft (SC-U36, SC-U25, SC-U26)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["container-ship", "GEC Box Liner", "c-container-ship", "naval", 12, 3, 1750, 1420, 12],
        ["offshore-oil-rig", "GEC Pontoon Drilling Barge", "c-offshore-oil-rig", "amphibious", 2.8, 2, 2250, 780, 12],
        ["tanker-barge", "GEC Pontoon Chemical Tanker", "c-tanker-barge", "amphibious", 2.4, 1.6, 1460, 540, 20]
    ])("%s has valid base stats, tier 3 locks, factionC override and spawns cleanly", (id, name, spriteId, moveClass, length, width, cost, health, speed) => {
        const def = units.get(id);
        expect(def).toBeDefined();
        expect(def.tier).toBe(3);
        expect(def.movementClass).toBe(moveClass);
        expect(def.armour).toBe("naval");
        expect(def.weapon).toBeNull();
        expect(def.size).toEqual({ length, width });
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();
        expect(def.costs.plastics ?? 0).toBe(0);
        expect(def.costs.helium ?? 0).toBe(0);

        const ov = def.factionOverrides?.factionC;
        expect(ov).toMatchObject({
            name,
            spriteId,
            voiceSet: "gec-naval",
            cost,
            health,
            speed
        });
        expect(ov.description).toBeTruthy();
        expect(ov.tooltip?.role).toBeTruthy();

        const { factory } = makeFactory(units, buildings);
        const entity = factory.createUnit(id, 240, 240, "factionC");
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
    });

    test("GEC Box Liner sits inside NV01 container-ship stat bands and completes all 3 container ship factions", () => {
        const cShip = units.get("container-ship");
        const ov = cShip.factionOverrides.factionC;
        expect(ov.cost).toBeGreaterThanOrEqual(1400);
        expect(ov.cost).toBeLessThanOrEqual(1800);
        expect(ov.health).toBeGreaterThanOrEqual(1100);
        expect(ov.health).toBeLessThanOrEqual(1500);
        expect(ov.speed).toBeGreaterThanOrEqual(10);
        expect(ov.speed).toBeLessThanOrEqual(14);
        expect(Object.keys(cShip.factionOverrides).sort()).toEqual(["factionA", "factionB", "factionC"]);
    });
});
