import { AIComponent, CommandComponent, MovementComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { BaseControls } from "../BaseControls.js";

test("the card shows where an escort drives, and how much slower its truck is and for whom", () => {
    const world = new World();
    const unit = (type, ...components) => {
        const entity = world.createEntity();
        for (const component of [new UnitComponent(type, "a"), new MovementComponent(), ...components]) entity.addComponent(component);
        return entity;
    };
    const truck = unit("supply-truck");
    const tank = unit("main-tank", new AIComponent("guard"), new CommandComponent());
    const sent = [];
    const card = Object.assign(Object.create(BaseControls.prototype), {
        world, playerId: "a",
        base: { unitDefs: new Map([["main-tank", { name: "Main battle tank" }]]) },
        commandSystem: { enqueue: (type, payload) => sent.push([type, payload]) }
    });
    world.escortSystem = { guardsOf: new Map(), speedOf: () => 100 };
    expect(card.escortOfUnits([truck, tank])).toBeNull();

    tank.getComponent(AIComponent).escortTargetId = truck.id;
    tank.getComponent(CommandComponent).issueCommand("guard", { targetId: truck.id });
    world.escortSystem.guardsOf.set(truck.id, [tank]);
    Object.assign(truck.getComponent(MovementComponent), { escortCap: 70, escortWaitsFor: tank.id });
    expect(card.escortOfUnits([tank])).toMatchObject({ place: "ahead", slows: undefined });
    const shown = card.escortOfUnits([truck]);
    expect(shown).toEqual({ place: undefined, slows: true, text: "Speed 70%, waits for the main battle tank" });

    const box = document.createElement("div");
    box.append(...card.escortNodes([truck], shown), ...card.escortNodes([tank], card.escortOfUnits([tank])));
    box.querySelector("#unit-slows-for-guards").click();
    box.querySelector('[data-escort-place="behind"]').click();
    expect(sent).toEqual([["escort", { entityIds: [truck.id], slows: false }], ["escort", { entityIds: [tank.id], place: "behind" }]]);

    truck.getComponent(MovementComponent).escortCap = 0;
    expect(card.escortOfUnits([truck]).text).toBe("Stopped, waits for the main battle tank");
});
