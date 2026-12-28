/** Gate test for U07: what armed units do by themselves in each stance. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { EntityFactory } from "../../EntityFactory.js";
import { AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../Component.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { World } from "../../World.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { TileMap } from "../../../map/TileMap.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { ALARM_MS, raiseAlarm } from "../stances.js";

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

test("a unit the player builds goes after enemies too, and one from an older save learns it", async () => {
    const data = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) }) }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const { world, unit, order, run } = setup();
    const tank = new EntityFactory(world, data).createPlayerUnit("main-tank", 20 * TILE, Y, "factionA");
    const saved = JSON.parse(serializeMatch({ world }));
    for (const entity of saved.world.entities) delete entity.components.AIComponent;
    const loaded = new World();
    deserializeMatch(JSON.stringify(saved), { world: loaded });
    expect(loaded.getEntityById(tank.id).getComponent(AIComponent)).toEqual(expect.objectContaining({
        behaviorType: "guard", spawnX: 20 * TILE, spawnY: Y, alertRadius: tank.getComponent(AIComponent).alertRadius
    }));

    order(COMMAND_TYPES.STANCE, { entityIds: [tank.id], stance: "aggressive" });
    unit(31, "factionB", { stance: "hold" });
    run(8);
    expect(tileOf(tank)).toBeGreaterThan(24);
});

describe("enemies out of sight, as in a real match where soldiers see hardly farther than they shoot", () => {
    /** Everyone sees `tiles` far. */
    const seeOnly = (world, tiles) => {
        world.canSeeEntity = (side, target) => Boolean(target) && [...world.entities].some((entity) => entity.active
            && entity.getComponent(UnitComponent)?.faction === side && Math.abs(tileOf(entity) - tileOf(target)) <= tiles);
    };
    /** An enemy that drives off to the right at `speed` tiles a second, up to `end`. */
    const flee = (enemy, speed, end) => () => {
        const at = enemy.getComponent(TransformComponent);
        at.x = Math.min(end * TILE, at.x + speed * TILE / 15);
    };

    test("aggressive goes on to where the enemy was last seen, and from there after it", () => {
        const { world, unit, run } = setup();
        seeOnly(world, 5);
        const soldier = unit(20, "factionA", { stance: "aggressive" });
        const enemy = unit(23, "factionB", { stance: "hold" });
        run(1);
        run(40, flee(enemy, 1.8, 50));
        expect(tileOf(soldier)).toBeGreaterThan(44);
    });

    test("aggressive looks for whoever shoots from out of sight; hold and guard keep to their limits", () => {
        const { world, unit, run } = setup();
        seeOnly(world, 5);
        const units = ["aggressive", "guard", "hold"].map((stance, i) => unit(20, "factionA", { stance, y: Y + (i - 1) * 3 * TILE }));
        const gun = unit(36, "factionB", { stance: "hold" });
        gun.getComponent(CombatComponent).range = 25 * TILE;
        const { x, y } = units[2].getComponent(TransformComponent);
        raiseAlarm(world, units[1], "factionB", gun.id);
        run(12);
        expect(tileOf(units[0])).toBeGreaterThan(30);
        expect(Math.abs(tileOf(units[1]) - 20)).toBeLessThan(1); // 16 tiles are too far from its post
        expect(units[2].getComponent(TransformComponent)).toMatchObject({ x, y });
    });

    test("guard goes to a shooter within its reach, finds nobody, and comes back", () => {
        const { world, unit, run } = setup();
        seeOnly(world, 5);
        const soldier = unit(20);
        const enemy = unit(28, "factionB", { stance: "hold" });
        raiseAlarm(world, soldier, "factionB", enemy.id);
        enemy.getComponent(TransformComponent).x = 80 * TILE;
        let furthest = 0;
        run(20, () => { furthest = Math.max(furthest, tileOf(soldier)); });
        expect(furthest).toBeGreaterThan(26);
        expect(Math.abs(tileOf(soldier) - 20)).toBeLessThan(1);
    });

    test("nobody walks to an enemy that is dead", () => {
        const { world, unit, run } = setup();
        seeOnly(world, 5);
        const soldier = unit(20, "factionA", { stance: "aggressive" });
        const enemy = unit(23, "factionB", { stance: "hold" });
        run(1);
        enemy.active = false;
        run(5);
        expect(Math.abs(tileOf(soldier) - 20)).toBeLessThan(1);
    });
});
