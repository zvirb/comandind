import { TargetGrid } from "../TargetGrid.js";
import { areEnemies, sideOf } from "../targeting.js";
import { World } from "../../World.js";
import { CombatSystem } from "../../System.js";
import { BuildingComponent, CombatComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { createSeededRng } from "../../../core/fixedPoint.js";

function spawn(world, x, y, { range = 100, health = true, side = "factionA" } = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    if (health) entity.addComponent(new HealthComponent(100));
    entity.addComponent(new CombatComponent(10, range));
    entity.addComponent(new UnitComponent("main-tank", side));
    return entity;
}

/** The plain search the grid replaces: look at every entity. */
function checkEveryEntity(world, entity) {
    const { x, y } = entity.getComponent(TransformComponent);
    let best = null;
    let bestDistance = entity.getComponent(CombatComponent).range;
    for (const other of world.entities) {
        if (!areEnemies(entity, other) || !other.active || !other.hasComponent(HealthComponent)) continue;
        const at = other.getComponent(TransformComponent);
        const distance = Math.sqrt((at.x - x) ** 2 + (at.y - y) ** 2);
        if (distance <= bestDistance) {
            best = other;
            bestDistance = distance;
        }
    }
    return best;
}

describe("TargetGrid", () => {
    test("finds the same target as checking every entity, ties and map edges included", () => {
        const rng = createSeededRng(11);
        const world = new World();
        const units = Array.from({ length: 400 }, (_, i) => spawn(
            world,
            // Whole steps of 40 pixels, some off the west and north edge, give many equal distances
            Math.floor(rng() * 60) * 40 - 300,
            Math.floor(rng() * 60) * 40 - 300,
            { range: [5, 60, 256, 700, 1e6][i % 5], health: i % 7 !== 0, side: ["factionA", "factionB", "factionC", "neutral"][i % 4] }
        ));
        units[3].active = false;
        const grid = new TargetGrid(world.entities);
        const found = units.map((unit) => {
            const { x, y } = unit.getComponent(TransformComponent);
            return grid.bestEnemy(sideOf(unit), x, y, unit.getComponent(CombatComponent).range)?.id ?? null;
        });
        expect(found).toEqual(units.map((unit) => checkEveryEntity(world, unit)?.id ?? null));
        expect(found.filter((id) => id !== null).length).toBeGreaterThan(200);
    });

    test("a target exactly at the edge of the range counts, one pixel further does not", () => {
        const world = new World();
        const target = spawn(world, 300, 0);
        const grid = new TargetGrid(world.entities);
        expect(grid.bestEnemy("factionC", 0, 0, 300)).toBe(target);
        expect(grid.bestEnemy("factionC", 0, 0, 299)).toBeNull();
    });

    test("a building is as near as its closest edge, also across a square of the map", () => {
        const world = new World();
        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(300, 0));
        hq.addComponent(new HealthComponent(1000));
        const building = new BuildingComponent("hq", "factionB");
        building.footprintWidth = 120;
        building.footprintHeight = 120;
        hq.addComponent(building);
        const grid = new TargetGrid(world.entities);
        expect(grid.bestEnemy("factionC", 200, 50, 40)).toBe(hq);
        expect(grid.bestEnemy("factionC", 200, 50, 39)).toBeNull();
    });

    test("each combat step sees where units stand now", () => {
        const world = new World();
        const attacker = spawn(world, 0, 0);
        const target = spawn(world, 5000, 0, { range: 1, side: "factionB" });
        const combat = world.addSystem(new CombatSystem(world));
        world.refreshEntity(attacker);
        combat.update();
        expect(attacker.getComponent(CombatComponent).target).toBeNull();
        target.getComponent(TransformComponent).x = 50;
        combat.update();
        expect(attacker.getComponent(CombatComponent).target).toBe(target);
    });
});
