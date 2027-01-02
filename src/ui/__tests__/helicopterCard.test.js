import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { AirLiftSystem } from "../../ecs/air/AirLiftSystem.js";
import { SelectionSystem } from "../../ecs/SelectionSystem.js";
import { TransportComponent } from "../../ecs/transport/UnitTransportSystem.js";
import { BaseControls } from "../BaseControls.js";

const world = new World();
new AirLiftSystem(world, { getNav: () => ({}), unitDefs: new Map([["jeep", { name: "Gun Jeep", class: "vehicle" }], ["rifle", { class: "infantry" }], ["heli", { class: "air" }]]) });
function unit(type, movementClass, ...components) {
    const entity = world.createEntity();
    const movement = new MovementComponent();
    movement.movementClass = movementClass;
    for (const component of [new UnitComponent(type, "a"), movement, new TransformComponent(0, 0), new HealthComponent(100), new CommandComponent(), ...components]) entity.addComponent(component);
    return entity;
}

test("the card of a helicopter shows who is on board and what hangs on its hook, and where to put them down", () => {
    const transport = new TransportComponent({ capacity: 6, sling: "light" });
    const helicopter = unit("heli", "air", transport);
    const sent = [];
    let pick = null;
    const card = Object.assign(Object.create(BaseControls.prototype), {
        world, playerId: "a", commandSystem: { enqueue: (type, payload) => sent.push([type, payload]) },
        selectionSystem: { pickPoint: (callback) => { pick = callback; } }
    });
    const box = document.createElement("div");
    const show = () => box.replaceChildren(...card.helicopterNodes(card.helicoptersOfUnits([helicopter])));
    const text = () => box.querySelector("#unit-helicopter-seats").textContent;
    const off = () => ["#unit-unload-here", "#unit-unload-there"].map((id) => box.querySelector(id).disabled);

    expect(card.helicoptersOfUnits([unit("rifle", "infantry")])).toBeNull();
    show();
    expect([text(), ...off()]).toEqual(["Seats 0 / 6", true, true]);
    transport.lift = { job: "fetch" };
    show();
    expect(off()).toEqual([true, false]);
    box.querySelector("#unit-unload-there").click();
    pick({ x: 5, y: 6 }, { shiftKey: false });
    transport.lift = null;
    transport.passengerIds = [unit("jeep", "wheeled").id];
    show();
    expect([text(), ...off()]).toEqual(["Seats 0 / 6, on the hook: Gun Jeep", false, false]);
    transport.landed = { x: 1, y: 1, phase: "ground" };
    show();
    expect(text()).toBe("Seats 0 / 6, on the hook: Gun Jeep, landed");
    box.querySelector("#unit-unload-here").click();
    expect(sent).toEqual([
        ["unload_transport", { entityIds: [helicopter.id], x: 5, y: 6, queued: true }],
        ["unload_transport", { entityIds: [helicopter.id] }]
    ]);
});

test("a right click with a helicopter on an own vehicle fetches it, on one that is too heavy it doesn't", () => {
    const helicopter = unit("heli", "air", new TransportComponent({ capacity: 6, sling: "light" }));
    const [jeep, tank] = [unit("jeep", "wheeled"), unit("builder", "tracked", new CombatComponent(10))];
    const clickOn = (target) => SelectionSystem.prototype.resolveRightClickOrder.call(
        { world, playerFaction: "a", selectedEntities: new Set([helicopter]), getEntityAtPosition: () => target }, { worldPos: { x: 0, y: 0 } }
    );
    expect(clickOn(jeep)).toEqual({ kind: "load_transport", target: helicopter, passengerIds: [jeep.id] });
    expect(clickOn(tank).kind).not.toBe("load_transport");
});
