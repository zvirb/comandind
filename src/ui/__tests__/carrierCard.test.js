import { CombatComponent, MovementComponent, UnitComponent } from "../../ecs/Component.js";
import { TransportComponent } from "../../ecs/transport/UnitTransportSystem.js";
import { World } from "../../ecs/World.js";
import { BaseControls } from "../BaseControls.js";

test("the card of a troop carrier shows its seats and who is unarmed, and what it does by itself", () => {
    const world = new World();
    const unit = (...components) => {
        const entity = world.createEntity();
        for (const component of [new UnitComponent("apc", "a"), new MovementComponent(), ...components]) entity.addComponent(component);
        return entity;
    };
    const transport = new TransportComponent({ capacity: 8 });
    const carrier = unit(transport);
    const soldiers = [1, 2, 3, 4].map(() => unit(new CombatComponent(10)));
    const medic = unit();
    transport.passengerIds = [...soldiers, medic].map(({ id }) => id);
    const sent = [];
    const card = Object.assign(Object.create(BaseControls.prototype), { world, playerId: "a", commandSystem: { enqueue: (type, payload) => sent.push([type, payload]) } });
    const box = document.createElement("div");
    const show = () => box.replaceChildren(...card.carrierNodes(card.carriersOfUnits([carrier, soldiers[0]])));
    const pressed = () => [...box.querySelectorAll("[aria-pressed=true]")].map((node) => node.dataset.carrierMode);

    expect(card.carriersOfUnits(soldiers)).toBeNull();
    show();
    expect(box.querySelector("#unit-carrier-seats").textContent).toBe("Seats 5 / 8, 1 without a weapon");
    expect(pressed()).toEqual(["auto"]);
    box.querySelector('[data-carrier-mode="stay"]').click();
    box.querySelector("#unit-unload-now").click();
    expect(sent).toEqual([["carrier_mode", { entityIds: [carrier.id], mode: "stay" }], ["unload_transport", { entityIds: [carrier.id] }]]);

    transport.letOut = "stay";
    transport.passengerIds = [];
    transport.sortie = { phase: "recall", outIds: [1, 2] };
    show();
    expect(box.querySelector("#unit-carrier-seats").textContent).toBe("Seats 0 / 8, calling 2 back");
    expect(pressed()).toEqual(["stay"]);
    expect(box.querySelector("#unit-unload-now").disabled).toBe(true);

    const ship = unit(new TransportComponent());
    ship.getComponent(MovementComponent).movementClass = "naval";
    expect(card.carriersOfUnits([ship])).toBeNull();
});
