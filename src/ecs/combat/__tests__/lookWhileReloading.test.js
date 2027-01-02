/**
 * @jest-environment node
 *
 * P14: a unit with an order to attack looks at its target every few steps while its gun reloads, and shoots as often
 * as one that looks in every step.
 */
import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, World } from "../../index.js";
import { CombatSystem } from "../../System.js";

const DT = 1 / 15;
const STEPS = 15 * 20;

function makeTank(world, faction, x) {
    const tank = world.createEntity();
    tank.addComponent(new TransformComponent(x, 0));
    tank.addComponent(new UnitComponent("main-tank", faction, 0, faction));
    tank.addComponent(new HealthComponent(100000));
    tank.addComponent(new MovementComponent(60));
    tank.addComponent(new CommandComponent());
    const combat = new CombatComponent(40, 200, 0.5); // a shot every two seconds
    combat.weapon = { id: "cannon", damage: 40, warhead: "ap", versus: { none: 1 }, targets: ["ground"] };
    combat.turretTraverseRate = 90;
    tank.addComponent(combat);
    world.refreshEntity(tank);
    return tank;
}

function fight({ looksEveryStep = false, distance = 120 } = {}) {
    const world = new World();
    const system = new CombatSystem(world);
    world.addSystem(system);
    const [tank, enemy] = [makeTank(world, "factionA", 0), makeTank(world, "factionB", distance)];
    enemy.removeComponent(CombatComponent);
    world.refreshEntity(enemy);
    const command = tank.getComponent(CommandComponent);
    command.currentCommand = "attack";
    command.commandTarget = { targetId: enemy.id };
    if (looksEveryStep) system.canLookLater = () => false;
    let looks = 0;
    const shots = [];
    const canFireAt = system.canFireAt.bind(system);
    system.canFireAt = (...args) => {
        looks++;
        return canFireAt(...args);
    };
    system.performAttack = (entity) => {
        entity.getComponent(CombatComponent).attack(world.simTimeMs);
        shots.push(world.tick);
    };
    const step = () => world.update(DT);
    return { world, tank, enemy, command, shots, step, looks: () => looks };
}

test("it looks at its target far less often, and shoots in the same steps", () => {
    const [every, later] = [fight({ looksEveryStep: true }), fight()];
    for (let i = 0; i < STEPS; i++) {
        every.step();
        later.step();
    }
    expect(later.shots.length).toBeGreaterThan(5);
    expect(later.shots).toEqual(every.shots);
    expect(later.looks()).toBeLessThan(every.looks() / 2);
});

test("it drives after a target that leaves while the gun reloads", () => {
    const { tank, enemy, shots, step } = fight();
    while (shots.length === 0) step();
    enemy.getComponent(TransformComponent).x = 600;
    for (let i = 0; i < 3; i++) step();
    expect(tank.getComponent(MovementComponent).isMoving).toBe(true);
    expect(tank.getComponent(MovementComponent).targetX).toBe(600);
});

test("a target that is gone ends the order at once, also while the gun reloads", () => {
    const { world, enemy, command, shots, step } = fight();
    while (shots.length === 0) step();
    world.removeEntity(enemy);
    step();
    step(); // what is gone leaves the world when a step ends
    expect(command.currentCommand).not.toBe("attack");
});
