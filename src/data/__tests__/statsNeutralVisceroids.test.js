/** Gate tests for SN-U01: the small and the merged large Wild Visceroid in units.json. */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { validateGameData, formatDataError, resolveWeapons } from "../dataValidation.js";
import { DATA_FILES, normalizeDefinitions } from "../gameData.js";
import { rosterForFaction } from "../capabilities.js";
import { resolveWarheads } from "../../ecs/combat/damage.js";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { CombatComponent, UnitComponent } from "../../ecs/Component.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const raw = Object.fromEntries(DATA_FILES.map((name) => [name, JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"))]));
const weapons = resolveWarheads(normalizeDefinitions(raw.weapons), normalizeDefinitions(raw.warheads));
const units = resolveWeapons(normalizeDefinitions(raw.units), weapons);
const small = units.get("visceroid");
const large = units.get("visceroid-large");

describe("Stats: Wild Visceroids (SN-U01)", () => {
    test("all game data passes JSON schema validation", () => {
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);
    });

    test.each(["visceroid", "visceroid-large"])("%s belongs to nobody, can't be built or tamed, and spawns armed", (id) => {
        const def = units.get(id);
        expect(def).toMatchObject({ factions: ["neutral"], buildMenu: false, cost: 0 });
        expect(def.abilities.wildCreature).toMatchObject({ attacksEveryone: true, tameable: false });
        for (const faction of ["factionA", "factionB", "factionC"]) {
            expect(rosterForFaction(units, faction, "units").map((u) => u.id)).not.toContain(id);
        }
        const factory = new EntityFactory(new World(), {
            units,
            buildings: normalizeDefinitions(raw.buildings),
            weapons: raw.weapons,
            rules: raw.rules,
            getUnitInfo: (key) => units.get(key) ?? null,
            getBuildingInfo: () => null,
            getWeaponInfo: (key) => raw.weapons[key] ?? null,
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getFactionColor: () => 0x7a8a7a,
            getTileSize: () => 48
        });
        const entity = factory.createUnit(id, 240, 240, "neutral");
        expect(entity.getComponent(UnitComponent)).toMatchObject({ unitType: id, faction: "neutral" });
        expect(entity.getComponent(CombatComponent)).toBeTruthy();
    });

    test("two small ones make a large one that is tougher than both, and slower", () => {
        expect(small.abilities.wildCreature).toMatchObject({ mergesInto: "visceroid-large", mergeCount: 2 });
        expect(large.health).toBeGreaterThan(2 * small.health);
        expect(large.speed).toBeLessThan(small.speed);
        expect(large.abilities.wildCreature.mergesInto).toBeUndefined();
    });
});
