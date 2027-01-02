/** @jest-environment node */
import { AIComponent, CombatComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../../../ecs/Component.js";
import { Entity } from "../../../ecs/Entity.js";
import { World } from "../../../ecs/World.js";
import { chooseEscorts } from "../escorts.js";

const T = 48;

function camp() {
    Entity.nextId = 1;
    const world = new World();
    const add = (type, tx, { armed = true, minRange = 0 } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(tx * T, 0));
        entity.addComponent(new UnitComponent(type, "a", 100, "a", "a", 0));
        entity.addComponent(new MovementComponent());
        if (armed) {
            entity.addComponent(new CommandComponent());
            entity.addComponent(new AIComponent("guard"));
            entity.addComponent(Object.assign(new CombatComponent(20, 5 * T, 1), { minRange }));
        }
        return world.refreshEntity(entity);
    };
    const choose = (more = {}) => chooseEscorts({
        entities: world.entities,
        playerId: "a",
        buildings: [{ x: 0, y: 0 }],
        armed: [...world.entities].filter((entity) => entity.hasComponent(CombatComponent)).map((entity) => ({ id: entity.id, ...entity.getComponent(TransformComponent), x: entity.getComponent(TransformComponent).x, y: 0, entity })),
        isFree: () => true,
        attackers: new Set(),
        dangers: [{ x: 45 * T, y: 0 }],
        tileSize: T,
        ...more
    });
    return { add, choose };
}

const obey = (guard, wardId) => {
    guard.getComponent(AIComponent).escortTargetId = wardId;
    guard.getComponent(CommandComponent).issueCommand("guard", { targetId: wardId });
};

test("a harvester far from the base gets the nearest free tank, keeps it, and gives it back near the base", () => {
    const { add, choose } = camp();
    const far = add("harvester", 30, { armed: false });
    add("harvester", 5, { armed: false });
    const tanks = [1, 2, 3, 4, 5, 6].map((x) => add("main-tank", x));
    expect(choose().sent).toEqual([{ id: tanks[5].id, wardId: far.id }]);
    obey(tanks[5], far.id);
    expect(choose()).toMatchObject({ guards: [{ id: tanks[5].id, wardId: far.id }], sent: [], released: [] });
    expect(choose({ dangers: [] }).released).toEqual([tanks[5].id]); // quiet again
    far.getComponent(TransformComponent).x = 16 * T;
    expect(choose().released).toEqual([]);
    far.getComponent(TransformComponent).x = 6 * T;
    expect(choose().released).toEqual([tanks[5].id]);
});

test("no more than a fifth of the tanks go, none from a small army, and none that attacks or is busy", () => {
    const { add, choose } = camp();
    for (const x of [30, 40, 50, 60]) add("harvester", x, { armed: false });
    const tanks = [1, 2, 3, 4, 5].map((x) => add("main-tank", x));
    expect(choose().sent).toEqual([]);
    for (const x of [6, 7, 8, 9, 10]) tanks.push(add("main-tank", x));
    expect(choose().sent.map(({ id }) => id)).toEqual([tanks[9].id, tanks[8].id]);
    expect(choose({ attackers: new Set([tanks[9].id]), isFree: ({ id }) => id !== tanks[8].id }).sent.map(({ id }) => id)).toEqual([tanks[7].id, tanks[6].id]);
});

test("a slow gun of an attack gets a guard, after the work vehicles", () => {
    const { add, choose } = camp();
    const gun = add("howitzer", 40, { minRange: 4 * T });
    const tanks = [1, 2, 3, 4, 5].map((x) => add("main-tank", x));
    expect(choose().sent).toEqual([]);
    expect(choose({ attackers: new Set([gun.id]) }).sent).toEqual([{ id: tanks[4].id, wardId: gun.id }]);
});
