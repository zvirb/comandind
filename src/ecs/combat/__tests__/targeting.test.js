import fs from "fs";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { TileMap } from "../../../map/TileMap.js";
import { EntityFactory } from "../../EntityFactory.js";
import { SelectionSystem } from "../../SelectionSystem.js";
import {
    AIComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent
} from "../../Component.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { THREAT, areEnemies, threatOf } from "../targeting.js";

const TILE = 48;
const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });

let world, factory, commands;

/** The real data files and the systems of a match, without drawing. */
beforeEach(async () => {
    const data = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, new TileMap({ width: 64, height: 64 })));
    for (const System of [UnitMovementSystem, CombatSystem, AISystem]) world.addSystem(new System(world));
    factory = new EntityFactory(world, data);
    commands = new CommandSystem({ defaultPlayerId: "factionA" });
});

// Tiles from the middle of the map
const at = (tiles) => (32 + tiles) * TILE;
const unit = (id, tilesX, side = "factionA", tilesY = 0) => factory.createPlayerUnit(id, at(tilesX), at(tilesY), side);
const building = (id, tilesX, side = "factionB", tilesY = 0) => factory.createBuilding(id, at(tilesX), at(tilesY), side);
const targetOf = (entity) => entity.getComponent(CombatComponent).target;
const healthOf = (entity) => entity.getComponent(HealthComponent).currentHealth;
const tileX = (entity) => entity.getComponent(TransformComponent).x / TILE - 32;

function run(seconds) {
    for (let i = 0; i < Math.round(seconds * 15); i++) {
        commands.processTick(world.tick + 1, { world });
        world.update(1 / 15);
    }
}

describe("automatic targets", () => {
    test("a tank shoots an enemy inside its range in tiles, and not one outside", () => {
        const tank = unit("main-tank", 0);
        const near = unit("harvester", 4.9, "factionB");
        const far = unit("harvester", -5.1, "factionB");
        run(4);
        expect(targetOf(tank)).toBe(near);
        expect(healthOf(near)).toBeLessThan(near.getComponent(HealthComponent).maxHealth);
        expect(healthOf(far)).toBe(far.getComponent(HealthComponent).maxHealth);
    });

    test("own units, crystals and wild herds are left alone", () => {
        const tank = unit("main-tank", 0);
        const others = [unit("main-tank", 1), factory.createResource(at(1), at(1)), factory.createAnimal("deer", at(-1), at(0))];
        const before = others.map(healthOf);
        run(4);
        expect(targetOf(tank)).toBeNull();
        expect(others.map(healthOf)).toEqual(before);
        expect(areEnemies(tank, others[1])).toBe(false);
    });

    test("what can shoot back comes first, then other units, then buildings", () => {
        const tank = unit("main-tank", 0);
        const power = building("power", 2, "factionB", 2);
        const harvester = unit("harvester", 3, "factionB");
        const enemy = unit("main-tank", 4, "factionB");
        expect([power, harvester, enemy].map((e) => threatOf(tank, e))).toEqual([THREAT.BUILDING, THREAT.UNIT, THREAT.DANGER]);
        run(0.1);
        expect(targetOf(tank)).toBe(enemy);
        enemy.active = false;
        run(0.1);
        expect(targetOf(tank)).toBe(harvester);
        harvester.active = false;
        run(0.1);
        expect(targetOf(tank)).toBe(power);
    });

    test("a unit turns from a building to a tank that drives up, but not from one tank to a nearer one", () => {
        const tank = unit("main-tank", 0);
        const power = building("power", 3, "factionB", 2);
        run(2);
        expect(targetOf(tank)).toBe(power);
        const first = unit("main-tank", 4, "factionB");
        run(2);
        expect(targetOf(tank)).toBe(first);
        unit("main-tank", -1, "factionB");
        run(2);
        expect(targetOf(tank)).toBe(first);
    });

    test("between equal threats a weapon picks what it hurts most", () => {
        const rocket = unit("rocket", 0);
        unit("rifle", 2, "factionB");
        const tank = unit("main-tank", 3, "factionB");
        run(0.1);
        expect(targetOf(rocket)).toBe(tank);
    });

    test("a defence building shoots, and flak only shoots aircraft", () => {
        const turret = building("turret", 0);
        const flak = unit("aa", 0, "factionB", 2);
        const tank = unit("main-tank", 5.5);
        const plane = unit("air", 4);
        run(2);
        expect(targetOf(turret)).toBe(tank);
        expect(healthOf(tank)).toBeLessThan(450);
        expect(targetOf(flak)).toBe(plane);
    });

    test("artillery cannot shoot what is too close", () => {
        const artillery = unit("artillery", 0);
        const close = unit("harvester", 2, "factionB");
        const further = unit("harvester", 7, "factionB");
        for (const target of [close, further]) target.getComponent(MovementComponent).speed = 0;
        run(4);
        expect(targetOf(artillery)).toBe(further);
        expect(healthOf(close)).toBe(close.getComponent(HealthComponent).maxHealth);
    });

    test("walls are not shot without an order", () => {
        const tank = unit("main-tank", 0);
        building("wall", 2);
        run(2);
        expect(targetOf(tank)).toBeNull();
    });

    test("the dead leave the match and the winner looks for the next enemy", () => {
        const tank = unit("main-tank", 0);
        const first = unit("engineer", 2, "factionB");
        const second = unit("engineer", 4, "factionB");
        first.getComponent(HealthComponent).currentHealth = 1;
        run(1.6);
        expect(world.entities.has(first)).toBe(false);
        expect(targetOf(tank)).toBe(second);
    });

    test("a destroyed target whose object is used again for something else is forgotten", () => {
        const tank = unit("main-tank", 0);
        const target = unit("engineer", 2, "factionB");
        target.getComponent(HealthComponent).currentHealth = 1;
        while (world.entities.has(target)) run(0.1);
        expect(world.createEntity()).toBe(target);
        run(0.1);
        expect(targetOf(tank)).toBeNull();
    });

    test("a computer-controlled guard goes after an enemy, not its own side", () => {
        const guard = factory.createUnit("main-tank", at(0), at(0), "factionB");
        guard.getComponent(CombatComponent).range = 5 * TILE; // notices farther than it shoots
        unit("main-tank", -2, "factionB");
        run(1);
        expect(guard.getComponent(AIComponent).behaviorType).toBe("guard");
        unit("harvester", 7);
        run(2);
        expect(guard.getComponent(AIComponent).behaviorType).toBe("attack");
        expect(tileX(guard)).toBeGreaterThan(0.5);
    });
});

describe("attack orders", () => {
    const attack = (entity, target) => commands.enqueue(COMMAND_TYPES.ATTACK, { entityIds: [entity.id], targetId: target.id }, { tick: world.tick + 1 });

    test("a unit drives to its target, stops in range and shoots it, also past nearer enemies", () => {
        const tank = unit("main-tank", 0);
        const other = unit("harvester", 1, "factionB", 2);
        const target = unit("harvester", 12, "factionB");
        attack(tank, target);
        run(9);
        expect(targetOf(tank)).toBe(target);
        expect(healthOf(target)).toBeLessThan(target.getComponent(HealthComponent).maxHealth);
        expect(healthOf(other)).toBe(other.getComponent(HealthComponent).maxHealth);
        expect(tank.getComponent(MovementComponent).isMoving).toBe(false);
        expect(tileX(target) - tileX(tank)).toBeCloseTo(8, 0);
    });

    test("it follows a target that drives off, and is free again once the target is gone", () => {
        const tank = unit("main-tank", 0);
        const target = unit("harvester", 4, "factionB");
        attack(tank, target);
        run(1);
        target.getComponent(TransformComponent).x = at(13);
        run(8);
        expect(tileX(tank)).toBeGreaterThan(4);
        target.active = false;
        run(0.2);
        expect(tank.getComponent(CommandComponent).currentCommand).toBeNull();
        expect(targetOf(tank)).toBeNull();
    });

    test("a right click on an enemy attacks it, on own units or the ground it moves", () => {
        const tank = unit("main-tank", 0);
        const enemy = unit("harvester", 4, "factionB");
        const friend = unit("harvester", 8);
        const orders = [];
        const system = {
            entities: new Set([tank, enemy, friend]),
            selectedEntities: new Set([tank]),
            camera: { screenToWorld: (x, y) => ({ x, y }) },
            performanceStats: {},
            getEntityAtPosition: SelectionSystem.prototype.getEntityAtPosition,
            issueCommandToSelected: (command, target) => orders.push([command, target]),
            showCommandMarker: () => {}
        };
        for (const tiles of [4, 8, 12]) {
            SelectionSystem.prototype.handleRightMouseDown.call(system, { clientX: at(tiles), clientY: at(0), shiftKey: false });
        }
        expect(orders).toEqual([
            ["attack", { targetId: enemy.id }],
            ["move", { x: at(8), y: at(0) }],
            ["move", { x: at(12), y: at(0) }]
        ]);
    });
});
