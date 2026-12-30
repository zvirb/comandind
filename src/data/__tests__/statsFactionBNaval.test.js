/**
 * Gate tests for SB-U38, SB-U27, SB-U28:
 * Faction B (NALF) naval and offshore ship stats in units.json.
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
        getFactionColor: () => 0xd97706,
        getTileSize: () => 48
    });
    return { world, factory };
}

describe("Stats: Faction B naval and offshore craft (SB-U38, SB-U27, SB-U28)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["container-ship", "NALF Deck-Cargo Freighter", "b-container-ship", "naval", 12, 3, 1480, 1180, 12],
        ["offshore-oil-rig", "NALF Landing Craft Rig", "b-offshore-oil-rig", "amphibious", 2.8, 2, 1980, 680, 14],
        ["tanker-barge", "NALF Drum Raft", "b-tanker-barge", "amphibious", 2.4, 1.6, 1240, 460, 22]
    ])("%s has valid base stats, tier 3 locks, factionB override and spawns cleanly", (id, name, spriteId, moveClass, length, width, cost, health, speed) => {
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

        const ov = def.factionOverrides?.factionB;
        expect(ov).toMatchObject({
            name,
            spriteId,
            voiceSet: "nalf-naval",
            cost,
            health,
            speed
        });
        expect(ov.description).toBeTruthy();
        expect(ov.tooltip?.role).toBeTruthy();

        const { factory } = makeFactory(units, buildings);
        const entity = factory.createUnit(id, 240, 240, "factionB");
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
    });

    test("NALF Deck-Cargo Freighter sits inside NV01 container-ship stat bands", () => {
        const ov = units.get("container-ship").factionOverrides.factionB;
        expect(ov.cost).toBeGreaterThanOrEqual(1400);
        expect(ov.cost).toBeLessThanOrEqual(1800);
        expect(ov.health).toBeGreaterThanOrEqual(1100);
        expect(ov.health).toBeLessThanOrEqual(1500);
        expect(ov.speed).toBeGreaterThanOrEqual(10);
        expect(ov.speed).toBeLessThanOrEqual(14);
    });
});
