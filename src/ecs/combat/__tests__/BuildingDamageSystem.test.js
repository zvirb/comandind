import fs from "fs";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import {
    CombatSystem,
    MovementSystem,
    UnitMovementSystem
} from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { TileMap } from "../../../map/TileMap.js";
import { EntityFactory } from "../../EntityFactory.js";
import {
    BuildingComponent,
    HealthComponent,
    TransformComponent
} from "../../Component.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import {
    BUILDING_DAMAGE_STATES,
    BuildingDamageSystem,
    DEFAULT_RUBBLE_DURATION_MS,
    RubbleComponent,
    getBuildingDamageState,
    getBuildingExplosionSize
} from "../BuildingDamageSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";

const TILE = 24;
const DT = 1 / 15;
const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

async function createMatch(options = {}) {
    const data = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, new TileMap({ width: 64, height: 64 })));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    const projectiles = new ProjectileSystem(world, { tileSize: TILE });
    world.addSystem(projectiles);
    const damageSystem = new BuildingDamageSystem(world, options);
    world.addSystem(damageSystem);
    const factory = new EntityFactory(world, data);
    return { world, factory, projectiles, damageSystem };
}

const at = (tiles) => (32 + tiles) * TILE;

describe("BuildingDamageSystem (C07)", () => {
    test("maps health ratios cleanly to DS14 damage states and explosion sizes", () => {
        expect(getBuildingDamageState(1.0)).toBe(BUILDING_DAMAGE_STATES.INTACT);
        expect(getBuildingDamageState(0.61)).toBe(BUILDING_DAMAGE_STATES.INTACT);
        expect(getBuildingDamageState(0.60)).toBe(BUILDING_DAMAGE_STATES.DAMAGED);
        expect(getBuildingDamageState(0.26)).toBe(BUILDING_DAMAGE_STATES.DAMAGED);
        expect(getBuildingDamageState(0.25)).toBe(BUILDING_DAMAGE_STATES.CRITICAL);
        expect(getBuildingDamageState(0.01)).toBe(BUILDING_DAMAGE_STATES.CRITICAL);
        expect(getBuildingDamageState(0)).toBe(BUILDING_DAMAGE_STATES.DESTROYED);

        expect(getBuildingExplosionSize(48, 48)).toBe("large");
        expect(getBuildingExplosionSize(96, 96)).toBe("large");
        expect(getBuildingExplosionSize(144, 96)).toBe("huge");
        expect(getBuildingExplosionSize(240, 240)).toBe("huge");
    });

    test("transitions intact -> damaged (smoke) -> critical (fire) -> destroyed (explosion + rubble)", async () => {
        const transitions = [];
        const destructions = [];
        const { world, factory } = await createMatch({
            rubbleDurationMs: 5000,
            onStateChange: (ev) => transitions.push(`${ev.previousState}->${ev.nextState}`),
            onDestroy: (ev) => destructions.push(ev)
        });

        const building = factory.createBuilding("power", at(0), at(0), "factionB");
        const bc = building.getComponent(BuildingComponent);
        const health = building.getComponent(HealthComponent);
        const maxHp = health.maxHealth;

        // Intact (>60%)
        world.update(DT);
        expect(bc.damageState).toBe(BUILDING_DAMAGE_STATES.INTACT);
        expect(bc.smoking).toBe(false);
        expect(bc.burning).toBe(false);

        // Damaged (50%)
        health.currentHealth = Math.round(maxHp * 0.5);
        world.update(DT);
        expect(bc.damageState).toBe(BUILDING_DAMAGE_STATES.DAMAGED);
        expect(bc.smoking).toBe(true);
        expect(bc.burning).toBe(false);

        // Critical (20%)
        health.currentHealth = Math.round(maxHp * 0.2);
        world.update(DT);
        expect(bc.damageState).toBe(BUILDING_DAMAGE_STATES.CRITICAL);
        expect(bc.smoking).toBe(true);
        expect(bc.burning).toBe(true);

        // Destroyed (0%)
        health.takeDamage(maxHp);
        world.update(DT);
        expect(world.entities.has(building)).toBe(false);
        expect(destructions).toHaveLength(1);
        expect(destructions[0].buildingType).toBe("power");
        expect(destructions[0].rubbleEntity).toBeTruthy();
        expect(transitions).toEqual([
            "intact->damaged",
            "damaged->critical",
            "critical->destroyed"
        ]);

        const rubble = destructions[0].rubbleEntity;
        expect(world.entities.has(rubble)).toBe(true);
        expect(rubble.getComponent(RubbleComponent).buildingType).toBe("power");
        expect(rubble.getComponent(TransformComponent).x).toBe(at(0));

        // Expires cleanly after rubbleDurationMs
        world.simTimeMs += 5000;
        world.update(DT);
        expect(world.entities.has(rubble)).toBe(false);
        world.destroy();
    });

    test("handles lethal hits delivered by ProjectileSystem in the same tick", async () => {
        const destructions = [];
        const { world, factory, projectiles } = await createMatch({
            onDestroy: (ev) => destructions.push(ev)
        });
        const tank = factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
        const power = factory.createBuilding("power", at(4), at(0), "factionB");
        power.getComponent(HealthComponent).currentHealth = 10;

        projectiles.fire(tank, power);
        for (let i = 0; i < 10; i++) world.update(DT);

        expect(destructions).toHaveLength(1);
        expect(destructions[0].buildingType).toBe("power");
        expect(world.entities.has(power)).toBe(false);
        expect(world.entities.has(destructions[0].rubbleEntity)).toBe(true);
        world.destroy();
    });

    test("persists RubbleComponent across save/load round-trip", async () => {
        const { world } = await createMatch();
        const rubble = world.createEntity();
        rubble.addComponent(new TransformComponent(at(2), at(3)));
        rubble.addComponent(new RubbleComponent("barracks", "factionB", 72, 48, 1200, DEFAULT_RUBBLE_DURATION_MS));
        world.refreshEntity(rubble);

        const json = serializeMatch({ world, seed: 42 });
        const restored = deserializeMatch(json, { world: new World() });
        const [loaded] = restored.world.getEntitiesByComponent(RubbleComponent);
        expect(loaded).toBeTruthy();
        expect(loaded.getComponent(RubbleComponent).buildingType).toBe("barracks");
        expect(loaded.getComponent(RubbleComponent).footprintWidth).toBe(72);
        expect(loaded.getComponent(RubbleComponent).createdAtMs).toBe(1200);
        world.destroy();
        restored.world.destroy();
    });
});
