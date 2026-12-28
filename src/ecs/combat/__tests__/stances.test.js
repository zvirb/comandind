/** Gate test for U07: what armed units do by themselves in each stance. */

import { AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../Component.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { World } from "../../World.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { TileMap } from "../../../map/TileMap.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { ALARM_MS } from "../stances.js";

const TILE = 48;
const Y = 480;

function setup({ projectiles = false } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 90, height: 20 });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const shots = projectiles ? [new ProjectileSystem(world, { tileMap })] : [];
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), new CombatSystem(world), ...shots, new AISystem(world)]) world.addSystem(system);
    const commands = new CommandSystem();
    /** Reach of 4 tiles, notices 8 tiles away. `harmless` ones do 1 damage and never die. */
    const unit = (tile, side = "factionA", { harmless = side !== "factionA", stance, y = Y, speed = 100 } = {}) => {
        const entity = world.createEntity();
        const movement = Object.assign(new MovementComponent(), { speed });
        const ai = Object.assign(new AIComponent("guard"), { alertRadius: 8 * TILE, leashRadius: 12 * TILE });
        ai.setPost({ x: tile * TILE, y });
        for (const c of [
            new TransformComponent(tile * TILE, y), new VelocityComponent(0, 0, speed), new HealthComponent(harmless ? 100000 : 5000),
            new UnitComponent("rifle", side), movement, new CommandComponent(), new CombatComponent(harmless ? 1 : 20, 4 * TILE, 5), ai
        ]) entity.addComponent(c);
        world.refreshEntity(entity);
        if (stance) order(COMMAND_TYPES.STANCE, { entityIds: [entity.id], stance });
        return entity;
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick });
        return commands.processTick(world.tick, { world, pathfindingSystem: pathfinding });
    };
    const run = (seconds, each = () => {}) => {
        for (let i = 0; i < seconds * 15; i++) {
            each();
            world.update(1 / 15);
        }
    };
    return { world, unit, order, run };
}

const tileOf = (entity) => entity.getComponent(TransformComponent).x / TILE;
const isUnhurt = (entity) => entity.getComponent(HealthComponent).getHealthPercentage() === 1;
const stanceOf = (entity) => entity.getComponent(CommandComponent).stance;
/** An enemy that stands `distance` tiles in front of `hunter`, wherever it goes. */
const lure = (enemy, hunter, distance) => () => { enemy.getComponent(TransformComponent).x = (tileOf(hunter) + distance) * TILE; };

describe("guard, the stance of every new unit", () => {
    test("closes in on an enemy it notices, shoots, and goes back to its post", () => {
        const { unit, run } = setup();
        const soldier = unit(20);
        const enemy = unit(27, "factionB", { stance: "hold" });
        expect(stanceOf(soldier)).toBe("guard");
        run(6);
        expect(isUnhurt(enemy)).toBe(false);
        expect(tileOf(soldier)).toBeGreaterThan(22);
        expect(tileOf(soldier)).toBeLessThan(25); // it stops as soon as it can shoot
        enemy.active = false;
        run(10);
        expect(Math.abs(tileOf(soldier) - 20)).toBeLessThan(1);
    });

    test("can't be lured away", () => {
        const { unit, run } = setup();
        const soldier = unit(20);
        const enemy = unit(26, "factionB", { stance: "hold" });
        run(40, lure(enemy, soldier, 6));
        expect(tileOf(soldier)).toBeLessThan(20 + 8 + 1);
        enemy.active = false;
        run(15);
        expect(Math.abs(tileOf(soldier) - 20)).toBeLessThan(1);
    });

    test("doesn't drive after what it can't hurt, nor to a wall", () => {
        const { world, unit, run } = setup();
        const soldier = unit(20);
        unit(26, "factionB", { stance: "hold" }).getComponent(MovementComponent).movementClass = "air";
        const wall = world.createEntity();
        const part = new BuildingComponent("wall", "factionB");
        part.isWall = true;
        for (const c of [new TransformComponent(14 * TILE, Y), new HealthComponent(100), part]) wall.addComponent(c);
        world.refreshEntity(wall);
        run(5);
        expect(tileOf(soldier)).toBe(20);
    });
});

describe("aggressive", () => {
    test("notices enemies further out, follows them as far as they run, and stays there", () => {
        const { unit, run } = setup();
        const soldier = unit(20, "factionA", { stance: "aggressive" });
        const guard = unit(20, "factionA", { y: Y + 2 * TILE });
        const enemy = unit(31, "factionB", { stance: "hold" });
        run(40, lure(enemy, soldier, 11));
        expect(tileOf(guard)).toBeCloseTo(20, 1);
        const far = tileOf(soldier);
        expect(far).toBeGreaterThan(40);
        enemy.active = false;
        run(10);
        expect(Math.abs(tileOf(soldier) - far)).toBeLessThan(1);
    });
});

describe("return fire", () => {
    test("leaves an enemy in reach alone until it is shot at, then fights like a guard and calms down again", () => {
        const { unit, order, run } = setup();
        const soldier = unit(20, "factionA", { stance: "return_fire" });
        const enemy = unit(23, "factionB", { stance: "return_fire" });
        run(5);
        expect([isUnhurt(soldier), isUnhurt(enemy), tileOf(soldier)]).toEqual([true, true, 20]);

        order(COMMAND_TYPES.ATTACK, { entityIds: [enemy.id], targetId: soldier.id });
        run(2);
        expect([isUnhurt(soldier), isUnhurt(enemy)]).toEqual([false, false]);

        // Both sides keep each other alarmed until they are out of reach
        order(COMMAND_TYPES.STOP, { entityIds: [enemy.id] });
        enemy.getComponent(CombatComponent).damage = 0;
        run(ALARM_MS / 1000 + 1);
        const { currentHealth } = enemy.getComponent(HealthComponent);
        run(5);
        expect(enemy.getComponent(HealthComponent).currentHealth).toBe(currentHealth);
    });

    test.each([["at once", false], ["with shells that fly", true]])("a shot at a friend nearby counts, one far away doesn't (%s)", (_, projectiles) => {
        const { unit, order, run } = setup({ projectiles });
        const [near, far] = [unit(20, "factionA", { stance: "return_fire" }), unit(36, "factionA", { stance: "return_fire" })];
        const friend = unit(24, "factionA", { stance: "hold", harmless: true });
        const enemy = unit(27, "factionB", { stance: "hold" });
        friend.getComponent(CombatComponent).damage = 0;
        order(COMMAND_TYPES.ATTACK, { entityIds: [enemy.id], targetId: friend.id });
        run(4);
        expect(isUnhurt(friend)).toBe(false);
        expect(near.getComponent(CombatComponent).alarmedUntil).toBeGreaterThan(0);
        expect(tileOf(near)).toBeGreaterThan(21);
        expect(isUnhurt(enemy)).toBe(false);
        expect(far.getComponent(CombatComponent).alarmedUntil).toBe(0);
        expect(tileOf(far)).toBe(36);
    });

    test("fights at once when ordered to attack, at a target or on the way to a place", () => {
        for (const payload of [(enemy) => ({ targetId: enemy.id }), () => ({ x: 40 * TILE, y: Y })]) {
            const { unit, order, run } = setup();
            const soldier = unit(20, "factionA", { stance: "return_fire" });
            const enemy = unit(26, "factionB", { stance: "return_fire" });
            enemy.getComponent(CombatComponent).damage = 0;
            order(COMMAND_TYPES.ATTACK, { entityIds: [soldier.id], ...payload(enemy) });
            run(5);
            expect(isUnhurt(enemy)).toBe(false);
        }
    });
});

describe("hold", () => {
    test("shoots what comes in reach and never moves", () => {
        const { unit, run } = setup();
        const soldier = unit(20, "factionA", { stance: "hold" });
        const [near, out] = [unit(23, "factionB", { stance: "hold" }), unit(14, "factionB", { stance: "hold" })];
        run(8);
        expect([isUnhurt(near), isUnhurt(out), tileOf(soldier)]).toEqual([false, true, 20]);
    });

    test("ends with the next order, and the stance from before comes back", () => {
        const { unit, order } = setup();
        const soldier = unit(20, "factionA", { stance: "aggressive" });
        const entityIds = [soldier.id];
        for (let i = 0; i < 2; i++) { // pressing it twice forgets nothing
            order(COMMAND_TYPES.STOP, { entityIds });
            order(COMMAND_TYPES.STANCE, { entityIds, stance: "hold" });
            expect(stanceOf(soldier)).toBe("hold");
        }
        order(COMMAND_TYPES.MOVE, { entityIds, x: 22 * TILE, y: Y });
        expect(stanceOf(soldier)).toBe("aggressive");
    });
});

test("a move order comes first in every stance", () => {
    for (const stance of ["aggressive", "guard", "return_fire", "hold"]) {
        const { unit, order, run } = setup();
        const soldier = unit(20, "factionA", { stance });
        unit(26, "factionB", { stance: "hold", y: Y + 3 * TILE });
        order(COMMAND_TYPES.MOVE, { entityIds: [soldier.id], x: 45 * TILE, y: Y });
        run(20);
        expect(Math.abs(tileOf(soldier) - 45)).toBeLessThan(1);
    }
});

test("stance and alarm are saved with the match", () => {
    const { world, unit, order } = setup();
    const soldier = unit(20, "factionA", { stance: "return_fire" });
    order(COMMAND_TYPES.STANCE, { entityIds: [soldier.id], stance: "hold" });
    soldier.getComponent(CombatComponent).alarmedUntil = 4000;
    const loaded = new World();
    deserializeMatch(serializeMatch({ world }), { world: loaded });
    const copy = loaded.getEntityById(soldier.id);
    expect(copy.getComponent(CommandComponent)).toMatchObject({ stance: "hold", stanceAfterHold: "return_fire" });
    expect(copy.getComponent(CombatComponent).alarmedUntil).toBe(4000);
});
