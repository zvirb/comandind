/** Power by distance: which buildings a plant reaches, how sources join, and what stays dark. */

import { BuildingComponent, TransformComponent } from "../../Component.js";
import { World } from "../../World.js";
import { buildingPowerStatus, computePowerNetworks, networkAt } from "../PowerNetwork.js";

const TILE = 48;
const DEFS = {
    hq: { powerRequired: 0 },
    power: { power: 100, powerRange: 8, energyType: "dirty" },
    substation: { powerRange: 8, powerRequired: 0 },
    factory: { powerRequired: 30 },
    turret: { powerRequired: 20, weapon: "turret-gun" }
};

function setUp() {
    const world = new World();
    const add = (type, tx, ty, { faction = "factionA", size = 1, ...fields } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(tx * TILE, ty * TILE));
        const building = new BuildingComponent(type, faction);
        building.footprintWidth = building.footprintHeight = size * TILE;
        entity.addComponent(Object.assign(building, fields));
        return entity;
    };
    const networks = (links) => computePowerNetworks({ world, faction: "factionA", buildingDefs: DEFS, tileSize: TILE, links });
    return { add, networks };
}

const status = (entity, power) => buildingPowerStatus(entity, power, DEFS);

test("a plant feeds what its range touches and leaves the rest dark", () => {
    const { add, networks } = setUp();
    add("power", 0, 0);
    const edge = add("factory", 10, 0, { size: 5 }); // its near side is 7.5 tiles away
    const far = add("factory", 12, 0, { size: 5 });
    const power = networks();
    expect(status(edge, power)).toMatchObject({ online: true, speed: 1 });
    expect(status(far, power)).toMatchObject({ online: false, reason: "out-of-range", speed: 0 });
    expect(power.dark.map(({ id }) => id)).toEqual([far.id]);
});

test("two bases out of each other's reach live on their own plants", () => {
    const { add, networks } = setUp();
    add("power", 0, 0);
    add("factory", 3, 0);
    add("power", 40, 0);
    const turrets = [0, 1, 2, 3, 4, 5].map((i) => add("turret", 38, i - 3)); // 120 needed, 100 made
    const power = networks();
    expect(power.networks.map(({ grid }) => [grid.totalProduced, grid.totalConsumed])).toEqual([[100, 30], [100, 120]]);
    expect(turrets.every((turret) => !status(turret, power).online)).toBe(true);
    expect(power.total).toMatchObject({ totalProduced: 200, totalConsumed: 150 });
});

test("a line between substations joins two bases, and cutting it parts them", () => {
    const { add, networks } = setUp();
    add("power", 0, 0);
    const near = add("substation", 6, 0);
    const remote = add("substation", 40, 0);
    const factory = add("factory", 44, 0);
    expect(status(factory, networks())).toMatchObject({ online: false, reason: "no-supply" });
    const linked = networks([[near.id, remote.id]]);
    expect(linked.networks).toHaveLength(1);
    expect(status(factory, linked)).toMatchObject({ online: true, speed: 1 });
});

test("ignores unfinished plants, enemy plants and buildings that need no power", () => {
    const { add, networks } = setUp();
    add("power", 0, 0, { constructing: true });
    add("power", 1, 0, { faction: "factionB" });
    const hq = add("hq", 3, 0);
    const factory = add("factory", 4, 0);
    const power = networks();
    expect(power.networks).toEqual([]);
    expect(status(hq, power).online).toBe(true);
    expect(status(factory, power).online).toBe(false);
});

test("a point belongs to the nearest source in reach", () => {
    const { add, networks } = setUp();
    const a = add("power", 0, 0);
    add("power", 14, 0);
    const power = networks();
    expect(networkAt(power, 6 * TILE, 0, TILE).id).toBe(a.id);
    expect(networkAt(power, 30 * TILE, 0, TILE)).toBeNull();
});
