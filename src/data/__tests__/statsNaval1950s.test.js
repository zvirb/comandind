/**
 * Gate tests for SA-U25, SA-U26, SA-U27, SB-U29, SB-U31, SB-U32, SC-U27, SC-U29, SC-U30:
 * Completes all 1950s Faction A/B/C offshore craft, gunboat, frigate, and cruiser stats in units.json.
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
        getFactionColor: () => 0x3b82f6,
        getTileSize: () => 48
    });
    return { world, factory };
}

describe("Stats: 1950s Faction A/B/C naval & offshore ships (SA-U25..27, SB-U29/31/32, SC-U27/29/30)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each([
        ["offshore-oil-rig", "factionA", "UNCC Amphibious Drilling Barge", "a-offshore-oil-rig", "uncc-naval", "amphibious", 3, 2200, 750, 12],
        ["tanker-barge", "factionA", "UNCC Amphibious Tanker", "a-tanker-barge", "uncc-naval", "amphibious", 3, 1400, 520, 20],
        ["gunboat", "factionA", "UNCC Patrol Gunboat", "a-gunboat", "uncc-naval", "naval", 1, 540, 310, 28],
        ["gunboat", "factionB", "NALF Torpedo Boat", "b-gunboat", "nalf-naval", "naval", 1, 490, 270, 32],
        ["gunboat", "factionC", "GEC Oerlikon Patrol Launch", "c-gunboat", "gec-naval", "naval", 1, 590, 320, 30],
        ["frigate", "factionB", "NALF Armed Freighter", "b-frigate", "nalf-naval", "naval", 3, 1080, 620, 21],
        ["frigate", "factionC", "GEC Fire-Control Frigate", "c-frigate", "gec-naval", "naval", 3, 1260, 650, 25],
        ["cruiser", "factionB", "NALF Rocket Freighter", "b-cruiser", "nalf-naval", "naval", 4, 2280, 1520, 13],
        ["cruiser", "factionC", "GEC Chemical-Rocket Cruiser", "c-cruiser", "gec-naval", "naval", 4, 2580, 1480, 15]
    ])("%s (%s) matches spec, has tooltip/voiceSet/spriteId, and spawns cleanly", (id, faction, name, spriteId, voiceSet, moveClass, tier, cost, health, speed) => {
        const def = units.get(id);
        expect(def).toBeDefined();
        expect(def.tier).toBe(tier);
        expect(def.movementClass).toBe(moveClass);
        expect(def.armour).toBe("naval");
        const ov = def.factionOverrides?.[faction];
        expect(ov).toMatchObject({ name, spriteId, voiceSet, cost, health, speed });
        expect(ov.description).toBeTruthy();
        expect(ov.tooltip?.role).toBeTruthy();

        const { factory } = makeFactory(units, buildings);
        const entity = factory.createUnit(id, 240, 240, faction);
        expect(entity.getComponent(UnitComponent).unitType).toBe(id);
    });

    test("all 5 ship roles sit inside NV01 stat bands across all 3 factions", () => {
        const bands = [
            ["gunboat", [480, 620], [260, 350], [26, 34]],
            ["frigate", [1050, 1300], [580, 760], [20, 26]],
            ["cruiser", [2200, 2700], [1400, 1900], [11, 15]]
        ];
        for (const [id, [cMin, cMax], [hMin, hMax], [sMin, sMax]] of bands) {
            const def = units.get(id);
            expect(Object.keys(def.factionOverrides).sort()).toEqual(["factionA", "factionB", "factionC"]);
            for (const f of ["factionA", "factionB", "factionC"]) {
                const ov = def.factionOverrides[f];
                expect(ov.cost).toBeGreaterThanOrEqual(cMin);
                expect(ov.cost).toBeLessThanOrEqual(cMax);
                expect(ov.health).toBeGreaterThanOrEqual(hMin);
                expect(ov.health).toBeLessThanOrEqual(hMax);
                expect(ov.speed).toBeGreaterThanOrEqual(sMin);
                expect(ov.speed).toBeLessThanOrEqual(sMax);
            }
        }
        // Offshore craft complete across all 3 factions too
        for (const id of ["offshore-oil-rig", "tanker-barge"]) {
            expect(Object.keys(units.get(id).factionOverrides).sort()).toEqual(["factionA", "factionB", "factionC"]);
        }
    });
});
