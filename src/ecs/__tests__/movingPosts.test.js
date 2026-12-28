/** Armed units guard where they were sent, not where they were made. */

import { AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../Component.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../System.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import { World } from "../World.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { TileMap } from "../../map/TileMap.js";

const TILE = 48;

function setup() {
    const world = new World();
    const tileMap = new TileMap({ width: 60, height: 20 });
    const pathfinding = new PathfindingSystem(world, tileMap);
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), new CombatSystem(world), new AISystem(world)]) world.addSystem(system);
    const commands = new CommandSystem();
    const unit = (x, faction = "factionA") => {
        const entity = world.createEntity();
        const movement = new MovementComponent();
        movement.speed = 100;
        const ai = new AIComponent("guard");
        ai.setPost({ x, y: 480 });
        Object.assign(ai, { alertRadius: 8 * TILE, leashRadius: 12 * TILE });
        for (const c of [new TransformComponent(x, 480), new VelocityComponent(0, 0, 100), new HealthComponent(100), new UnitComponent("rifle", faction), movement, new CommandComponent(), new CombatComponent(20, 4 * TILE, 5), ai]) entity.addComponent(c);
        return world.refreshEntity(entity);
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick });
        commands.processTick(world.tick, { world, pathfindingSystem: pathfinding });
    };
    const run = (seconds) => { for (let i = 0; i < seconds * 15; i++) world.update(1 / 15); };
    const xOf = (entity) => entity.getComponent(TransformComponent).x;
    return { unit, order, run, xOf };
}

describe("armed units and their post", () => {
    test("one unit sent 30 tiles away gets there and stays", () => {
        const { unit, order, run, xOf } = setup();
        const soldier = unit(5 * TILE);
        order(COMMAND_TYPES.MOVE, { entityIds: [soldier.id], x: 35 * TILE, y: 480 });
        run(40);
        expect(Math.abs(xOf(soldier) - 35 * TILE)).toBeLessThan(TILE);
    });

    test("so does a group", () => {
        const { unit, order, run, xOf } = setup();
        const group = [4, 5, 6].map((x) => unit(x * TILE));
        order(COMMAND_TYPES.MOVE, { entityIds: group.map(({ id }) => id), x: 35 * TILE, y: 480 });
        run(40);
        for (const soldier of group) expect(Math.abs(xOf(soldier) - 35 * TILE)).toBeLessThan(4 * TILE);
    });

    test("a unit that is stopped on the way stays there", () => {
        const { unit, order, run, xOf } = setup();
        const soldier = unit(5 * TILE);
        order(COMMAND_TYPES.MOVE, { entityIds: [soldier.id], x: 45 * TILE, y: 480 });
        run(12);
        order(COMMAND_TYPES.STOP, { entityIds: [soldier.id] });
        const at = xOf(soldier);
        expect(at).toBeGreaterThan(20 * TILE);
        run(10);
        expect(Math.abs(xOf(soldier) - at)).toBeLessThan(TILE / 4);
    });

    test("an attack-move fights what it meets, and then goes on to its place", () => {
        const { unit, order, run, xOf } = setup();
        const [soldier, enemy] = [unit(5 * TILE), unit(25 * TILE, "factionB")];
        enemy.getComponent(CombatComponent).damage = 0;
        order(COMMAND_TYPES.ATTACK, { entityIds: [soldier.id], x: 45 * TILE, y: 480 });
        while (enemy.active && xOf(soldier) < 40 * TILE) run(1);
        expect(enemy.active).toBe(false);
        expect(xOf(soldier)).toBeLessThan(27 * TILE);
        run(60);
        expect(Math.abs(xOf(soldier) - 45 * TILE)).toBeLessThan(2 * TILE);
        expect(soldier.getComponent(CommandComponent).currentCommand).toBeNull();
    });

    test("a unit that holds its position doesn't chase, until the next order", () => {
        const { unit, order, run, xOf } = setup();
        const [soldier, enemy] = [unit(5 * TILE), unit(11 * TILE, "factionB")];
        enemy.getComponent(CombatComponent).damage = 0;
        order(COMMAND_TYPES.STANCE, { entityIds: [soldier.id, enemy.id], stance: "hold" });
        run(10);
        expect(xOf(soldier)).toBe(5 * TILE);
        order(COMMAND_TYPES.STOP, { entityIds: [soldier.id] });
        run(1.5);
        expect(xOf(soldier)).toBeGreaterThan(5 * TILE);
    });

    test("after an ordered attack far away it stays where the fight ended", () => {
        const { unit, order, run, xOf } = setup();
        const [soldier, enemy] = [unit(5 * TILE), unit(35 * TILE, "factionB")];
        enemy.getComponent(CombatComponent).damage = 0;
        order(COMMAND_TYPES.ATTACK, { entityIds: [soldier.id], targetId: enemy.id });
        run(60);
        expect(enemy.active).toBe(false);
        expect(xOf(soldier)).toBeGreaterThan(20 * TILE);
    });

    test("a guard who was sent nowhere still goes back to the post after a chase", () => {
        const { unit, run, xOf } = setup();
        const soldier = unit(5 * TILE);
        soldier.getComponent(TransformComponent).x = 20 * TILE;
        run(30);
        expect(xOf(soldier)).toBeLessThan(18 * TILE);
    });
});
