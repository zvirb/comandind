/**
 * Unit tests for SN-U02: Neutral Civilians stats/config and ECS neutral spawn behaviour.
 */
import fs from "fs";
import path from "path";
import { World } from "../src/ecs/World.js";
import { EntityFactory } from "../src/ecs/EntityFactory.js";
import {
    CombatComponent,
    HealthComponent,
    MovementComponent,
    UnitComponent
} from "../src/ecs/Component.js";
import {
    DATA_FILES,
    NEUTRAL_FACTION,
    matchSpriteIds
} from "../src/data/gameData.js";
import { GameDataLoader } from "../src/rendering/GameDataLoader.js";

const DATA_DIR = path.resolve(__dirname, "../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));

const fakeFetch = async (url) => {
    const name = path.basename(url, ".json");
    if (!DATA_FILES.includes(name)) return { ok: false, status: 404 };
    return { ok: true, json: async () => readData(name) };
};

describe("SN-U02 neutral civilian unit stats and spawn behaviour", () => {
    test("units.json defines a valid unarmed neutral civilian entry", () => {
        const units = readData("units");
        const civ = units.civilian;
        expect(civ).toBeDefined();
        expect(civ.name).toBe("Civilian");
        expect(civ.class).toBe("infantry");
        expect(civ.tier).toBe(1);
        expect(civ.prerequisites).toEqual([]);
        expect(civ.cost).toBe(0);
        expect(civ.costs).toEqual({
            food: 0,
            concrete: 0,
            steel: 0,
            diesel: 0,
            copper: 0,
            crystal: 0,
            "dirty-energy": 0,
            "clean-energy": 0
        });
        expect(civ.health).toBe(40);
        expect(civ.speed).toBe(12);
        expect(civ.armour).toBe("none");
        expect(civ.movementClass).toBe("infantry");
        expect(civ.weapon).toBeNull();
        expect(civ.buildMenu).toBe(false);
        expect(civ.spriteId).toBe("n-civilian");
        expect(typeof civ.description).toBe("string");
        expect(civ.description.length).toBeGreaterThan(10);
        expect(civ.factions).toEqual([NEUTRAL_FACTION]);
    });

    test("matchSpriteIds resolves neutral civilian to n-civilian first", () => {
        const civ = readData("units").civilian;
        expect(matchSpriteIds(NEUTRAL_FACTION, "civilian", civ)[0]).toBe("n-civilian");
    });

    test("EntityFactory spawns civilian as an unarmed neutral infantry entity", async () => {
        const loader = await new GameDataLoader({ fetchFn: fakeFetch }).loadGameData();
        const world = new World();
        const factory = new EntityFactory(world, loader, null, { headless: true });

        const entity = factory.createUnit("civilian", 120, 240, NEUTRAL_FACTION);
        expect(entity).not.toBeNull();

        const unit = entity.getComponent(UnitComponent);
        const health = entity.getComponent(HealthComponent);
        const movement = entity.getComponent(MovementComponent);

        expect(unit.unitType).toBe("civilian");
        expect(unit.faction).toBe(NEUTRAL_FACTION);
        expect(unit.unitClass).toBe("infantry");
        expect(unit.cost).toBe(0);

        expect(health.maxHealth).toBe(40);
        expect(health.currentHealth).toBe(40);
        expect(health.armorType).toBe("none");

        expect(movement.speed).toBeGreaterThan(0);
        expect(movement.movementClass).toBe("infantry");

        // Unarmed neutral civilians must not receive a CombatComponent
        expect(entity.hasComponent(CombatComponent)).toBe(false);

        // Playable factions must not list civilians in their buildable unit list
        for (const faction of ["factionA", "factionB", "factionC"]) {
            expect(loader.getUnitsByFaction(faction).some((u) => u.id === "civilian")).toBe(false);
        }
        expect(loader.getUnitsByFaction(NEUTRAL_FACTION).some((u) => u.id === "civilian")).toBe(true);
    });
});
