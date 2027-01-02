/**
 * Gate tests for SB-V23: NALF Street Speaker (`street-speaker`).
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

describe("Stats: NALF Street Speaker (SB-V23)", () => {
    const raw = loadAll();
    const units = normalizeDefinitions(raw.units);
    const buildings = normalizeDefinitions(raw.buildings);

    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test("street-speaker matches roster1950, tier-1 locks, unarmed propaganda role, and spawns for factionB only", () => {
        expect(ROSTER_1950.b.units["street-speaker"]).toBeDefined();
        const def = units.get("street-speaker");
        expect(def).toBeDefined();
        expect(def.name).toBe("NALF Street Speaker");
        expect(def.factions).toEqual(["factionB"]);
        expect(def.class).toBe("infantry");
        expect(def.armour).toBe("none");
        expect(def.movementClass).toBe("infantry");
        expect(def.tier).toBe(1);
        expect(def.prerequisites).toContain("barracks");
        expect(def.weapon).toBeNull();
        expect(def.buildTime).toBeGreaterThan(0);
        expect(def.sight).toBeGreaterThan(0);
        expect(def.spriteId).toBe("b-1950-street-speaker");
        expect(def.voiceSet).toBeTruthy();
        expect(def.tooltip?.role).toBeTruthy();
        expect(def.tooltip?.weakAgainst).toBeTruthy();

        for (const r of TIER_1_LOCKED_RESOURCES) {
            expect(def.costs[r] ?? 0).toBe(0);
        }

        const prop = def.abilities?.streetPropaganda;
        expect(prop).toBeDefined();
        expect(prop.gathersCrowd).toBe(true);
        expect(prop.postsPosters).toBe(true);
        expect(prop.erodesLeadingFactionTrust).toBe(true);
        expect(prop.effectDecays).toBe(true);
        expect(prop.radiusTiles).toBeGreaterThan(0);
        expect(prop.trustDecayRate).toBeGreaterThan(0);
        expect(prop.durationSeconds).toBeGreaterThan(0);

        expect(rosterForFaction(units, "factionB", "units").map((u) => u.id)).toContain("street-speaker");
        expect(rosterForFaction(units, "factionA", "units").map((u) => u.id)).not.toContain("street-speaker");
        expect(rosterForFaction(units, "factionC", "units").map((u) => u.id)).not.toContain("street-speaker");

        const world = new World();
        const factory = new EntityFactory(world, {
            units,
            buildings,
            rules: readData("rules"),
            getUnitInfo: (id) => units.get(id) ?? null,
            getBuildingInfo: (id) => buildings.get(id) ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0xef4444,
            getTileSize: () => 48
        });
        const entity = factory.createUnit("street-speaker", 240, 240, "factionB");
        expect(entity.getComponent(UnitComponent).unitType).toBe("street-speaker");
    });
});
