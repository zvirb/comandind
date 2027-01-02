/** The part of the unit card about teams (U49). */
import { AIComponent, CombatComponent, HealthComponent, MovementComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { applyTeamCommand } from "../../ecs/teams/teams.js";
import { KeyMap } from "../../core/keyMap.js";
import { askForName, describeTeam, teamNodes } from "../teamCard.js";

const A = "factionA";
function setup() {
    const world = new World({ seed: 1 });
    const match = {};
    const unit = (type, { side = A, armed = true } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new UnitComponent(type, side, 100, side, null, 0));
        entity.addComponent(new HealthComponent(100));
        entity.addComponent(Object.assign(new MovementComponent(), { movementClass: "infantry" }));
        if (armed) entity.addComponent(new AIComponent("guard")).addComponent(new CombatComponent(10, 100, 1));
        return entity;
    };
    const command = (payload, entities = [], side = A) => applyTeamCommand(payload, { world, match, side, entities });
    return { world, match, unit, command, describe: (units) => describeTeam(units, { world, match }) };
}
const draw = (info, actions = {}) => {
    document.body.replaceChildren(...teamNodes(info, { order: jest.fn(), make: jest.fn(), join: jest.fn(), keyMap: new KeyMap({}), ...actions }));
};
const press = (id) => document.getElementById(id).click();

test("loose units: make one with two guns, join one when the side has any", () => {
    const { unit, command, describe } = setup();
    const [one, two, three] = [unit("rifle"), unit("rifle"), unit("rifle")];
    const truck = unit("supply-truck", { armed: false });
    expect(describe([])).toBeNull();
    expect(describe([one])).toBeNull();
    command({ action: "make" }, [unit("rifle", { side: "factionB" }), unit("rifle", { side: "factionB" })], "factionB");
    expect(describe([one, two])).toEqual({ kind: "loose", canMake: true, canJoin: false });
    command({ action: "make" }, [one, two]);
    expect(describe([three])).toEqual({ kind: "loose", canMake: false, canJoin: true });
    expect(describe([truck])).toBeNull();

    const [make, join] = [jest.fn(), jest.fn()];
    draw(describe([one, two, three]), { make, join });
    press("team-make");
    press("team-join");
    expect([make, join].map(({ mock }) => mock.calls.length)).toEqual([1, 1]);
    expect(document.getElementById("team-make").title).toContain("Ctrl");
});

test("one team: who is in it, and every button asks for one command", () => {
    const { unit, command, describe } = setup();
    const units = [unit("rifle"), unit("rifle"), unit("rifle"), unit("medic", { armed: false })];
    const { teamId } = command({ action: "make" }, units);
    units[2].active = false; // rides in a carrier
    units[3].getComponent(HealthComponent).isDead = true;
    const info = describe([units[0]]);
    expect(info).toMatchObject({ kind: "team", name: "1st Rifles", number: 1, shape: "auto", fillUp: false, members: 3, places: 4, picked: 1, aboard: 1 });
    const order = jest.fn();
    draw(info, { order });
    expect(document.getElementById("team-name").textContent).toBe("1 · 1st Rifles");
    expect(document.getElementById("team-members").textContent).toBe("3 of 4, 1 picked, 1 on board");
    for (const id of ["team-fill", "team-leave", "team-split", "team-shape-wedge", "team-shape-auto"]) press(id);
    expect(order.mock.calls.map(([payload]) => payload)).toEqual([
        { action: "fill", teamId, enabled: true }, { action: "leave" }, { action: "split", teamId },
        { action: "shape", teamId, shape: "wedge" }, { action: "shape", teamId, shape: null }
    ]);
    expect(document.getElementById("team-shape-auto").getAttribute("aria-pressed")).toBe("true");
});

test("the name is asked for in a window, and only a new one is used", () => {
    const use = jest.fn();
    const type = (text) => {
        askForName("Alpha", use);
        document.getElementById("team-name-input").value = text;
        press("team-name-save");
    };
    type("Alpha");
    type("   ");
    expect(use).not.toHaveBeenCalled();
    type("  The <b>Old</b> Guard ");
    expect(use).toHaveBeenCalledWith("The <b>Old</b> Guard");
    expect(document.getElementById("team-name-input")).toBeNull();
});
