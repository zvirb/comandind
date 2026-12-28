import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { World } from "../../ecs/World.js";
import { createStripMineSite } from "../../map/stripMines.js";
import { compassOf, oreHint, oreWaitedFor } from "../oreHint.js";

const T = 48;
const near = createStripMineSite({ id: "near", x: 10, y: 70, resourceType: "copper" });
const far = createStripMineSite({ id: "far", x: 150, y: 50, resourceType: "copper" });

function matchWith(...mines) {
    const world = new World();
    const hq = world.createEntity();
    hq.addComponent(new TransformComponent(50 * T, 40 * T));
    hq.addComponent(Object.assign(new BuildingComponent("hq", "factionA"), { isHeadquarters: true }));
    for (const { side, ...options } of mines) {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(0, 0));
        entity.addComponent(new UnitComponent("mobile-mine", side));
        entity.addComponent(new MobileMineComponent({ unpacked: true, ...options }));
    }
    return { world, stripMines: [far, near], side: "factionA", resourceType: "copper", tileSize: T };
}

test("compass directions on a map whose y grows downwards", () => {
    expect([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, y]) => compassOf(x, y)))
        .toEqual(["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"]);
});

test("names way and direction to the nearest pit", () => {
    expect(oreHint(matchWith())).toMatch(/^Copper is dug from a pit\. .* about 50 tiles south-west of your headquarters/);
});

test("passes a pit whose patches are all taken, and says nothing to a side that digs the material", () => {
    const taken = near.seamPockets.map(({ id }, i) => ({ side: "factionB", stripMineId: "near", pocketId: id ?? near.seamTiles[i].pocketId, resourceType: "copper" }));
    expect(oreHint(matchWith(...taken))).toMatch(/tiles east of/);
    expect(oreHint(matchWith({ side: "factionA", stripMineId: "far", resourceType: "copper" }))).toBeNull();
    expect(oreHint({ ...matchWith(), stripMines: [] })).toBeNull();
});

test("only a stopped build that waits for metal or stone counts, once for each", () => {
    const queues = [{ items: [{ paused: true, missingResource: "food" }] }, { items: [{ paused: true, missingResource: "copper" }] }];
    expect(oreWaitedFor(queues)).toBe("copper");
    expect(oreWaitedFor(queues, new Set(["copper"]))).toBeNull();
    expect(oreWaitedFor([{ items: [{ paused: false, missingResource: "steel" }] }])).toBeNull();
});
