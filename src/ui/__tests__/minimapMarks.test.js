import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { drawMark, drawPing, marksFor } from "../minimapMarks.js";

const world = new World();
function add(owner) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(10, 20));
    entity.addComponent(owner);
    return entity;
}
const spy = () => new Proxy({ calls: [] }, {
    get: (target, key) => (key in target ? target[key] : (...args) => target.calls.push([key, ...args]))
});

test("headquarters lie on top of units, units on buildings, and hidden things are left out", () => {
    add(new BuildingComponent("hq", "factionA"));
    add(new UnitComponent("scout", "factionA"));
    add(new BuildingComponent("factory", "factionA"));
    add(new BuildingComponent("pylon", "factionA"));
    const hidden = add(new UnitComponent("scout", "factionB"));
    const marks = marksFor(world.entities, (entity) => entity !== hidden);
    expect(marks.map((mark) => mark.kind)).toEqual(["small", "building", "unit", "hq"]);
    expect(marks[3]).toEqual({ kind: "hq", x: 10, y: 20, faction: "factionA", side: "factionA", colorIndex: null });
});

test("each side's units have a colour and a shape of their own", () => {
    const looks = ["factionA", "factionB", "factionC"].map((faction) => {
        const ctx = spy();
        drawMark(ctx, { kind: "unit", faction }, 50, 50);
        return [ctx.fillStyle, JSON.stringify(ctx.calls)];
    });
    expect(new Set(looks.map(([color]) => color)).size).toBe(3);
    expect(new Set(looks.map(([, shape]) => shape)).size).toBe(3);
});

test("own, enemy and nobody's buildings differ by shape, also in the same colour (UI93)", () => {
    const shape = (side) => {
        const ctx = spy();
        drawMark(ctx, { kind: "building", faction: "factionA", side, colorIndex: 0 }, 50, 50, null, { viewer: "factionA" });
        return JSON.stringify(ctx.calls);
    };
    expect(new Set([shape("factionA"), shape("factionB"), shape("neutral")]).size).toBe(3);
});

test("the ping closes in, and stands still with reduced motion", () => {
    const radius = (age, still) => {
        const ctx = spy();
        drawPing(ctx, 0, 0, age, still);
        return ctx.calls.find(([name]) => name === "arc")[3];
    };
    expect(radius(0.9)).toBeLessThan(radius(0.1));
    expect(radius(0.9, true)).toBe(radius(0.1, true));
});
