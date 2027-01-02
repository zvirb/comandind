/**
 * @jest-environment node
 */
import { SkirmishMatchAI } from "../SkirmishMatchAI.js";
import { MovementComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";

const TILE = 48;

/** A base at tile 10, 10 that sees 6 tiles around itself, and two units that are free. */
function makeSide() {
    const world = new World();
    const grid = new VisibilityGrid(64, 64);
    grid.addSource("yard", "factionB", 10, 10, 6);
    const orders = [];
    const ai = {
        world,
        match: { treeBirds: { flocks: [] } },
        tileMap: { tileSize: TILE },
        baseSystem: { unitDefs: new Map([["rifle-infantry", { weapon: "rifle" }], ["mine-truck", {}]]) },
        _enqueue: (ctrl, type, payload) => orders.push({ type, ...payload })
    };
    const ctrl = { playerId: "factionB", visibilityGrid: grid, lastBirdsId: 0, lastBirdsMs: -Infinity };
    const free = [
        { id: 1, unitType: "mine-truck", x: 11 * TILE, y: 10 * TILE },
        { id: 2, unitType: "rifle-infantry", x: 12 * TILE, y: 10 * TILE },
        { id: 3, unitType: "rifle-infantry", x: 2 * TILE, y: 10 * TILE }
    ];
    const look = (now) => SkirmishMatchAI.prototype._lookAtBirds.call(ai, ctrl, free, [{ x: 10 * TILE, y: 10 * TILE }], now, 0);
    return { ai, world, orders, look, rise: (id, x, y) => ai.match.treeBirds.flocks.push({ id, x, y }) };
}

describe("M34: a computer player notices birds near its base", () => {
    test("the nearest armed unit that is free goes to look, once", () => {
        const { orders, look, rise } = makeSide();
        rise(1, 20, 10);
        look(1000);
        look(2000);
        expect(orders).toEqual([{ type: "move", entityIds: [2], x: 20.5 * TILE, y: 10.5 * TILE }]);
        rise(2, 20, 11);
        look(5000);
        expect(orders).toHaveLength(1); // it has just sent somebody
        rise(3, 20, 12);
        look(40000);
        expect(orders).toHaveLength(2);
    });

    test("it doesn't know of birds that it can't see", () => {
        const { orders, look, rise } = makeSide();
        rise(1, 24, 10);
        look(1000);
        expect(orders).toEqual([]);
    });

    test("it isn't alarmed by its own troops, but can't tell whose others are", () => {
        for (const [side, sent] of [["factionB", 0], ["factionA", 1]]) {
            const { world, orders, look, rise } = makeSide();
            const walker = world.createEntity();
            walker.addComponent(new TransformComponent(20 * TILE, 10 * TILE));
            walker.addComponent(new MovementComponent());
            walker.addComponent(new UnitComponent("rifle-infantry", side, 0, side));
            world.refreshEntity(walker);
            rise(1, 20, 10);
            look(1000);
            expect(orders).toHaveLength(sent);
        }
    });
});
