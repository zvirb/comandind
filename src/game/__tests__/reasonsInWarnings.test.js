/**
 * @jest-environment node
 *
 * UI98: a warning names its own reason, and what helps against that reason.
 */
import fs from "node:fs";
import { BuildingComponent, HealthComponent, TransformComponent } from "../../ecs/Component.js";
import { computePowerNetworks } from "../../ecs/economy/PowerNetwork.js";
import { AnimalComponent, FarmComponent } from "../../ecs/ResourceComponents.js";
import { VehicleClearanceSystem } from "../../ecs/VehicleClearanceSystem.js";
import { World } from "../../ecs/World.js";
import { createMatchState } from "../matchState.js";
import { nearWords } from "../placeWords.js";
import { ShortageTracker } from "../shortageWarnings.js";

const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8"));
const T = 48;
const size = { width: 2, height: 2 };
const defs = new Map(Object.entries({
    hq: { name: "Headquarters", size },
    plant: { name: "UNCC Oil Power Plant", size, power: 100, powerRange: 8, energyType: "dirty" },
    substation: { name: "Substation", size, powerRange: 8 },
    barracks: { name: "Barracks", size, powerRequired: 20, factionOverrides: { factionA: { name: "UNCC Nissen Hut Camp" } } },
    refinery: { name: "Refinery", size, powerRequired: 60 },
    farm: { name: "Farm", size }
}));

/** A base from [type, tile x, tile y] rows; whatever its networks don't feed is dark, as in a match. */
function play(buildings, { herds = [], seconds = 3 } = {}) {
    const match = createMatchState({ startingResources: { food: 30, concrete: 30, steel: 30, diesel: 30 } });
    match.construction = Object.fromEntries(["factionA", "factionB", "factionC"]
        .map((side) => [side, { queue: { items: [] }, ready: [], unitQueues: {} }]));
    const world = new World();
    world.simTimeMs = 0;
    for (const [type, x, y, dark] of buildings) {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x * T, y * T));
        entity.addComponent(new HealthComponent(1000));
        const building = new BuildingComponent(type, "factionA", 500, "factionA");
        Object.assign(building, { constructing: false, powered: !dark });
        entity.addComponent(building);
        if (type === "farm") entity.addComponent(new FarmComponent(x, y, 3, 3));
        world.refreshEntity(entity);
    }
    for (const [x, y] of herds) {
        const deer = world.createEntity();
        deer.addComponent(new TransformComponent(x * T, y * T));
        deer.addComponent(new AnimalComponent("deer", { herd: "wild" }));
        world.refreshEntity(deer);
    }
    const power = computePowerNetworks({ world, faction: "factionA", buildingDefs: defs, tileSize: T });
    const yards = [...world.entities].filter((entity) => entity.getComponent(BuildingComponent)?.buildingType === "hq");
    const tracker = new ShortageTracker({ rules });
    const events = [];
    for (let i = 0; i < seconds; i++) {
        world.simTimeMs += 1000;
        world.tick += 15;
        events.push(...tracker.step({
            world, match, buildingDefs: defs, tileSize: T,
            baseSystem: { yardsOf: () => yards, producersOf: () => [] },
            powerSystem: { powerOf: (side) => (side === "factionA" ? power : null) }
        }));
    }
    return { world, events };
}

const DARK = true;

describe("why a building has no power", () => {
    test.each([
        ["nothing makes power", [["hq", 10, 10], ["barracks", 14, 10, DARK]],
            "base-without-power", /without power$/, /Build a power plant\./],
        ["too little is made", [["hq", 10, 10], ["plant", 12, 10], ["refinery", 14, 10, DARK], ["refinery", 16, 10, DARK]],
            "low-power", /Low on power$/, /make too little/],
        ["it is out of reach", [["hq", 10, 10], ["plant", 12, 10], ["barracks", 40, 10, DARK]],
            "building-out-of-reach", /Out of reach of the power$/, /power plant or a substation near it/],
        ["its substation has no line", [["hq", 10, 10], ["plant", 12, 10], ["substation", 40, 10], ["barracks", 42, 10, DARK]],
            "building-out-of-reach", /Substation gets no power$/, /power line from a power plant/],
        ["its own network is full", [["hq", 10, 10], ["plant", 12, 10], ["refinery", 14, 10, DARK], ["refinery", 16, 10, DARK], ["plant", 60, 10]],
            "building-out-of-reach", /Power network is full$/, /Link the two with a power line/]
    ])("%s", (_, buildings, id, title, help) => {
        const [event, ...more] = play(buildings).events;
        expect(more).toEqual([]);
        expect(event.warningId).toBe(id);
        expect(event.title).toMatch(title);
        expect(event.help).toMatch(help);
    });

    test("one dark building is called by its name, without its faction's title", () => {
        const { events: [event] } = play([["hq", 10, 10], ["plant", 12, 10], ["barracks", 40, 10, DARK]]);
        expect(event.detail).toBe("Your nissen hut camp is without power.");
    });
});

describe("a farm without animals", () => {
    const farm = [["hq", 10, 10], ["farm", 14, 10]];

    test("tells where the nearest herd is", () => {
        const { events: [event] } = play(farm, { herds: [[14, 90], [54, 10]], seconds: 90 });
        expect(event).toMatchObject({ warningId: "farm-without-animals", detail: "1 farm without animals." });
        expect(event.title).toMatch(/Farm without animals$/);
        expect(event.help).toMatch(/^The nearest herd is 40 tiles to the east\./);
    });

    test("tells what else helps when no herd is left", () => {
        const { events: [event] } = play(farm, { seconds: 90 });
        expect(event.help).toMatch(/no herd left.*Upgrade the farm/);
    });
});

describe("a vehicle that is held up", () => {
    test("is placed by what stands near it, never by the numbers of a tile", () => {
        const { world } = play([["hq", 10, 10], ["refinery", 20, 10]]);
        const heard = [];
        const clearance = new VehicleClearanceSystem(world, {
            onNotice: (side, message, place) => heard.push([message, place.x, place.y]),
            whereWords: (side, x, y) => nearWords(world, side, x, y, { buildingDefs: defs, tileSize: T })
        });
        clearance.emitBlockedNotice("factionA", null, { x: 22 * T, y: 10 * T }, T, 0);
        clearance.emitBlockedNotice("factionA", null, { x: 196 * T, y: 320 * T }, T, 0);
        expect(heard).toEqual([
            ["A vehicle near your refinery is held up by a traffic jam.", 22 * T, 10 * T],
            ["A vehicle is held up by a traffic jam.", 196 * T, 320 * T]
        ]);
    });

    test("no message in the game's code puts a tile's numbers in brackets", () => {
        const files = fs.readdirSync("src", { recursive: true }).filter((file) => file.endsWith(".js") && !/__tests__|^dev|^debug|^mapgen|\.test\./.test(file));
        const withNumbers = files.filter((file) => /(showNotice|message\s*=|message:)[^\n]*\(\$\{t?x\}, ?\$\{t?y\}\)/.test(fs.readFileSync(`src/${file}`, "utf8")));
        expect(withNumbers).toEqual([]);
    });
});
