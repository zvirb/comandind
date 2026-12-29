/**
 * Gate tests for SC-V24: GEC Sales Representative (`sales-representative`).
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

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

const TIER_1_LOCKED_RESOURCES = ["diesel", "copper", "crystal", "plastics", "helium", "clean-energy"];

describe("Stats: GEC Sales Representative (SC-V24)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test("sales-representative matches roster1950, tier-1 locks, unarmed exhibition role, and spawns for factionC only", () => {
        expect(ROSTER_1950.c.units["sales-representative"]).toBeDefined();
        const def = units.get("sales-representative");
        expect(def).toBeDefined();
        expect(def.name).toBe("GEC Sales Representative");
        expect(def.factions).toEqual(["factionC"]);
        expect(def.class).toBe("infantry");
        expect(def.armour).toBe("none");
        expect(def.movementClass).toBe("infantry");
        expect(def.tier).toBe(1);
        expect(def.prerequisites).toContain("barracks");
        expect(def.weapon).toBeNull();
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.spriteId).toBe("c-1950-sales-representative");
        expect(def.voiceSet).toBe("gec-officer");
        expect(def.tooltip?.role).toBeTruthy();
        expect(def.tooltip?.weakAgainst).toBeTruthy();

        for (const r of TIER_1_LOCKED_RESOURCES) {
            expect(def.costs[r] ?? 0).toBe(0);
        }

        const exh = def.abilities?.powerExhibition;
        expect(exh).toBeDefined();
        expect(exh.demonstratesAppliances).toEqual(["electric-light", "cooker", "radio"]);
        expect(exh.promotesPowerContract).toBe(true);
        expect(exh.radiusTiles).toBeGreaterThan(0);
        expect(exh.contractDemandBoost).toBeGreaterThan(0);

        expect(rosterForFaction(units, "factionC", "units").map((u) => u.id)).toContain("sales-representative");
        expect(rosterForFaction(units, "factionA", "units").map((u) => u.id)).not.toContain("sales-representative");
        expect(rosterForFaction(units, "factionB", "units").map((u) => u.id)).not.toContain("sales-representative");

        const world = new World();
        const factory = new EntityFactory(world, {
            units,
            buildings,
            rules: readData("rules"),
            getUnitInfo: (id) => units.get(id) ?? null,
            getBuildingInfo: (id) => buildings.get(id) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0xeab308,
            getTileSize: () => 48
        });
        const entity = factory.createUnit("sales-representative", 240, 240, "factionC");
        expect(entity.getComponent(UnitComponent).unitType).toBe("sales-representative");
    });
});
