/** Stances as they work in a real match (U07): units the player builds, enemies out of sight, orders and saves. The rules themselves: stances.test.js. */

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

const TILE = 48;
const Y = 480;

function setup() {
    const world = new World();
    const tileMap = new TileMap({ width: 90, height: 20 });
    const pathfinding = new PathfindingSystem(world, tileMap);
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), new CombatSystem(world), new AISystem(world)]) world.addSystem(system);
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

test("a unit the player builds goes after enemies too, and one from an older save learns it", async () => {
    const data = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) }) }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const { world, unit, order, run } = setup();
    const tank = new EntityFactory(world, data).createPlayerUnit("main-tank", 20 * TILE, Y, "factionA");
    tank.getComponent(CombatComponent).range = 5 * TILE;
    const saved = JSON.parse(serializeMatch({ world }));
    delete saved.envelope; // as in saves from before E10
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

    test("guard goes after it only up to its leash of 12 tiles", () => {
        const { world, unit, run } = setup();
        seeOnly(world, 5);
        const soldier = unit(20);
        const enemy = unit(23, "factionB", { stance: "hold" });
        run(1);
        let furthest = 0;
        const drive = flee(enemy, 1.8, 60);
        run(40, () => {
            drive();
            furthest = Math.max(furthest, tileOf(soldier));
        });
        expect(furthest).toBeGreaterThan(24);
        expect(furthest).toBeLessThan(33);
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

test("return fire fights at once when ordered to attack, at a target or on the way to a place", () => {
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

test("hold ends with the next order, and the stance from before comes back", () => {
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
