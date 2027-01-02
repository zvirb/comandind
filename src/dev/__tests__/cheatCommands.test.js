import { WeatherSystem } from "../../ecs/WeatherSystem.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { BuildingComponent, CommandComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { runCheat, COMMANDS, MAX_SPAWN } from "../cheatCommands.js";
import { createMatchState } from "../../game/matchState.js";

function fakeScene() {
    return {
        match: createMatchState({
            startingCredits: 1000,
            startingResources: {
                food: 10, concrete: 10, steel: 10, diesel: 10,
                copper: 10, crystal: 10, "dirty-energy": 10, "clean-energy": 10
            }
        }),
        services: { gameData: { getAvailableUnits: () => [{ id: "main-tank" }, { id: "scout" }] } },
        spawnUnits: jest.fn((id, count) => new Array(count).fill({})),
        spawnAnimals: jest.fn((id, count) => new Array(count).fill({})),
        endMatch: jest.fn()
    };
}

let scene;
beforeEach(() => { scene = fakeScene(); });

describe("spawn", () => {
    test("defaults to one unit for the first faction", () => {
        expect(runCheat("spawn main-tank", scene)).toEqual({ ok: true, text: "Spawned 1 x main-tank for factionA" });
        expect(scene.spawnUnits).toHaveBeenCalledWith("main-tank", 1, "factionA");
    });

    test.each(["b", "B", "factionB"])("takes a count and faction %s", (faction) => {
        expect(runCheat(`spawn scout 5 ${faction}`, scene).ok).toBe(true);
        expect(scene.spawnUnits).toHaveBeenCalledWith("scout", 5, "factionB");
    });

    test.each(["c", "C", "factionC"])("spawns for Faction C with %s", (faction) => {
        expect(runCheat(`spawn main-tank 1 ${faction}`, scene)).toEqual({ ok: true, text: "Spawned 1 x main-tank for factionC" });
        expect(scene.spawnUnits).toHaveBeenCalledWith("main-tank", 1, "factionC");
    });

    test.each(["spawn", "spawn nope", "spawn scout 0", "spawn scout 1.5", `spawn scout ${MAX_SPAWN + 1}`, "spawn scout 1 z"])(
        "rejects %s", (line) => {
            expect(runCheat(line, scene).ok).toBe(false);
            expect(scene.spawnUnits).not.toHaveBeenCalled();
        }
    );
});

describe("herd", () => {
    test("defaults to one animal and supports count", () => {
        expect(runCheat("herd cow", scene)).toEqual({ ok: true, text: "Spawned 1 x cow" });
        expect(scene.spawnAnimals).toHaveBeenCalledWith("cow", 1);
        expect(runCheat("herd horse 3", scene)).toEqual({ ok: true, text: "Spawned 3 x horse" });
        expect(scene.spawnAnimals).toHaveBeenCalledWith("horse", 3);
    });

    test.each(["herd", "herd unicorn", "herd cow 0", "herd cow 1.5", `herd cow ${MAX_SPAWN + 1}`])(
        "rejects %s", (line) => {
            expect(runCheat(line, scene).ok).toBe(false);
            expect(scene.spawnAnimals).not.toHaveBeenCalled();
        }
    );
});

describe("credits", () => {
    test("adds to the chosen faction", () => {
        expect(runCheat("credits 500", scene).text).toBe("factionA now has 1500 credits");
        runCheat("credits -200 b", scene);
        runCheat("credits 250 c", scene);
        expect(scene.match.credits).toEqual({ factionA: 1500, factionB: 800, factionC: 1250 });
    });

    test.each(["credits", "credits lots", "credits 1.5", "credits Infinity"])("rejects %s", (line) => {
        expect(runCheat(line, scene).ok).toBe(false);
        expect(scene.match.credits.factionA).toBe(1000);
    });
});

describe("resource", () => {
    test("adds and removes a specific resource for the chosen faction", () => {
        expect(runCheat("resource food 5", scene)).toEqual({ ok: true, text: "factionA now has 15 food" });
        expect(runCheat("resource clean-energy -4 b", scene)).toEqual({ ok: true, text: "factionB now has 6 clean-energy" });
        expect(runCheat("resource crystal -99 c", scene)).toEqual({ ok: true, text: "factionC now has 0 crystal" });
        expect(scene.match.resources.factionA.food).toBe(15);
        expect(scene.match.resources.factionB["clean-energy"]).toBe(6);
        expect(scene.match.resources.factionC.crystal).toBe(0);
    });

    test.each(["resource", "resource gold 5", "resource food", "resource steel lots", "resource crystal 1.5", "resource diesel 5 z"])(
        "rejects %s", (line) => {
            expect(runCheat(line, scene).ok).toBe(false);
        }
    );
});

describe("pollution", () => {
    test("adjusts global smog and faction emissions", () => {
        expect(runCheat("pollution 40 a", scene)).toEqual({ ok: true, text: "Pollution is now 40/100 (Industrial Haze)" });
        expect(scene.match.emissions.factionA).toBe(40);
        expect(runCheat("pollution 50 b", scene)).toEqual({ ok: true, text: "Pollution is now 90/100 (Blackout Crisis)" });
        expect(runCheat("pollution -100", scene)).toEqual({ ok: true, text: "Pollution is now 0/100 (Clean Skies)" });
    });

    test.each(["pollution", "pollution 150", "pollution lots", "pollution 1.5"])("rejects %s", (line) => {
        expect(runCheat(line, scene).ok).toBe(false);
    });
});

describe.each([["reveal", "revealMap"], ["instant", "instantBuild"]])("%s", (command, flag) => {
    test("flips, and takes on/off", () => {
        runCheat(command, scene);
        expect(scene.match[flag]).toBe(true);
        runCheat(command, scene);
        expect(scene.match[flag]).toBe(false);
        runCheat(`${command} ON`, scene);
        runCheat(`${command} on`, scene);
        expect(scene.match[flag]).toBe(true);
        runCheat(`${command} off`, scene);
        expect(scene.match[flag]).toBe(false);
        expect(runCheat(`${command} maybe`, scene).ok).toBe(false);
    });
});

describe("speed", () => {
    test.each([["0", 0], ["0.5", 0.5], ["8", 8]])("sets %s", (text, value) => {
        expect(runCheat(`speed ${text}`, scene).ok).toBe(true);
        expect(scene.match.speed).toBe(value);
    });

    test.each(["speed", "speed -1", "speed 9", "speed fast"])("rejects %s", (line) => {
        expect(runCheat(line, scene).ok).toBe(false);
        expect(scene.match.speed).toBe(1);
    });
});

describe("time", () => {
    test("sets named phases, modes, and numeric minutes", () => {
        scene.world = { tick: 0 };
        expect(runCheat("time noon", scene)).toEqual({ ok: true, text: expect.stringContaining("12:00 Day") });
        expect(runCheat("time dusk", scene)).toEqual({ ok: true, text: expect.stringContaining("20:00 Dusk") });
        expect(runCheat("time midnight", scene)).toEqual({ ok: true, text: expect.stringContaining("00:00 Night") });
        expect(runCheat("time dawn", scene)).toEqual({ ok: true, text: expect.stringContaining("04:00 Dawn") });
        expect(runCheat("time always-day", scene)).toEqual({ ok: true, text: "Time: 12:00 · Always day" });
        expect(scene.match.timeOfDay).toBe("day");
        expect(runCheat("time always-night", scene).ok).toBe(true);
        expect(scene.match.timeOfDay).toBe("night");
        expect(runCheat("time cycle", scene).ok).toBe(true);
        expect(scene.match.timeOfDay).toBe("cycle");
        expect(runCheat("time 18", scene)).toEqual({ ok: true, text: expect.stringContaining("Night") });
        expect(runCheat("time", scene).ok).toBe(false);
        expect(runCheat("time nope", scene).ok).toBe(false);
    });
});

describe("wind", () => {
    test("sets direction/strength override, jumps to forecast, resets auto, and validates input", () => {
        scene.mapSeed = 7;
        scene.world = { tick: 0 };
        expect(runCheat("wind", scene).ok).toBe(true);
        expect(runCheat("wind E strong", scene)).toEqual({ ok: true, text: "Wind: E Strong" });
        expect(scene.match.windOverride).toEqual({ direction: "E", strength: "strong" });
        expect(runCheat("wind SW calm", scene)).toEqual({ ok: true, text: "Wind: Calm (SW)" });
        expect(runCheat("wind forecast", scene)).toEqual({ ok: true, text: expect.stringContaining("→") });
        expect(scene.match.windOverride).toBeNull();
        expect(runCheat("wind auto", scene).ok).toBe(true);
        expect(scene.match.windOffsetSteps).toBe(0);
        expect(runCheat("wind sideways", scene).ok).toBe(false);
        expect(runCheat("wind E hurricane", scene).ok).toBe(false);
    });
});

describe("weather", () => {
    test("sets one kind, goes back to the map's own, and switches it off", () => {
        expect(runCheat("weather rain", scene).ok).toBe(false); // no weather system here
        scene.world = { tick: 0 };
        scene.match.weatherOn = false;
        scene.weather = new WeatherSystem(scene.world, { match: scene.match, getSeed: () => 7 });
        expect(runCheat("weather", scene)).toEqual({ ok: true, text: "Weather: off" });
        expect(runCheat("weather snow", scene)).toEqual({ ok: true, text: "Weather: Snow" });
        expect(runCheat("weather auto", scene)).toEqual({ ok: true, text: expect.stringContaining("Clear") });
        expect(scene.match).toMatchObject({ weatherOn: true, weatherOverride: null });
        expect(runCheat("weather off", scene)).toEqual({ ok: true, text: "Weather: off" });
        expect(runCheat("weather hail", scene).ok).toBe(false);
    });
});

describe("build", () => {
    test("places a completed building with requested health percentage", () => {
        const building = new BuildingComponent("hq", "factionA");
        building.constructing = true;
        building.constructionProgress = 0.2;
        const health = new HealthComponent(200);
        const entity = {
            getComponent: (type) => (type === BuildingComponent ? building : type === HealthComponent ? health : null)
        };
        scene.services.gameData.getAvailableBuildings = () => [{ id: "hq" }];
        scene.services.camera = { screenWidth: 1280, screenHeight: 720, screenToWorld: () => ({ x: 500, y: 400 }) };
        scene.entityFactory = { createBuilding: jest.fn(() => entity) };
        scene.buildingDamageSystem = { update: jest.fn() };

        expect(runCheat("build hq b 45", scene)).toEqual({ ok: true, text: "Built hq for factionB at 45% HP" });
        expect(scene.entityFactory.createBuilding).toHaveBeenCalledWith("hq", 610, 410, "factionB");
        expect(building.constructing).toBe(false);
        expect(building.constructionProgress).toBe(1);
        expect(health.currentHealth).toBe(90);
        expect(scene.buildingDamageSystem.update).toHaveBeenCalled();
        expect(runCheat("build nope", scene).ok).toBe(false);
    });
});

describe("queue", () => {
    test("starts an item at a percentage or finishes a building into ready", () => {
        const ready = [];
        const readyEntries = [];
        const items = [];
        const queue = {
            items,
            update: jest.fn((ms) => {
                const entry = items[items.length - 1];
                if (ms >= entry.buildTimeMs) {
                    items.pop();
                    return { completed: [{ itemId: entry.itemId, category: entry.category, payer: entry.payer, build: { paid: { concrete: 4, steel: 4 } } }] };
                }
                entry.progressMs = ms;
                return { completed: [] };
            })
        };
        const yard = { queue, ready, readyEntries };
        scene.base = {
            buildingDefs: new Map([["power", { id: "power" }]]),
            unitDefs: new Map([["rifle", { id: "rifle", class: "infantry" }]]),
            rules: { upgrades: {} },
            startBuilding: jest.fn((faction, itemId, category) => {
                items.push({ itemId, category, payer: 1, buildTimeMs: 4000, progressMs: 0 });
                return true;
            }),
            startUnit: jest.fn((faction, itemId) => {
                items.push({ itemId, category: "unit", payer: 2, buildTimeMs: 2000, progressMs: 0 });
                return true;
            }),
            yardOf: () => yard,
            yardsOf: () => [{ id: 1 }],
            unitQueueOf: () => queue,
            producersOf: () => [{ id: 2 }],
            payFrom: () => jest.fn(),
            syncReadyEntries: jest.fn()
        };
        scene.baseControls = { refresh: jest.fn() };

        expect(runCheat("queue power 45 a", scene)).toEqual({ ok: true, text: "Queued power at 45% for factionA" });
        expect(items[0].progressMs).toBe(1800);
        expect(scene.baseControls.refresh).toHaveBeenCalledTimes(1);

        expect(runCheat("queue power ready a", scene)).toEqual({ ok: true, text: "Queued power ready to place for factionA" });
        expect(ready).toEqual(["power"]);
        expect(readyEntries).toEqual([{ itemId: "power", payer: 1, paid: { concrete: 4, steel: 4 } }]);
        expect(runCheat("queue rifle ready a", scene).ok).toBe(false);
        expect(runCheat("queue nope 0 a", scene).ok).toBe(false);
        expect(runCheat("queue power 100 a", scene).ok).toBe(false);
    });
});

test.each([["win", "won"], ["lose", "lost"]])("%s ends the match as %s", (command, outcome) => {
    expect(runCheat(command, scene).ok).toBe(true);
    expect(scene.endMatch).toHaveBeenCalledWith(outcome);
});

describe("other input", () => {
    test("help lists every command, also outside a match", () => {
        const { ok, text } = runCheat("help", null);
        expect(ok).toBe(true);
        for (const { usage } of Object.values(COMMANDS)) expect(text).toContain(usage);
    });

    test.each(["nope", "constructor", "__proto__"])("%s is unknown", (line) => {
        expect(runCheat(line, scene)).toEqual({ ok: false, text: expect.stringContaining("Unknown command") });
    });

    test("commands need a running match", () => {
        expect(runCheat("win", null)).toEqual({ ok: false, text: "Start a match first." });
    });

    test("real bugs are not hidden as bad input", () => {
        scene.endMatch.mockImplementation(() => { throw new TypeError("boom"); });
        expect(() => runCheat("win", scene)).toThrow("boom");
    });
});

test("fuel sets the tanks of one side's vehicles", () => {
    const vehicle = (faction) => {
        const parts = [new UnitComponent("main-tank", faction), new FuelComponent({ range: 200 })];
        return { getComponent: (type) => parts.find((part) => part instanceof type) };
    };
    const [own, other] = [vehicle("factionA"), vehicle("factionB")];
    const scene = { world: { entities: new Set([own, other, { getComponent: () => undefined }]) } };
    expect(runCheat("fuel 10", scene)).toMatchObject({ ok: true, text: "1 vehicles of factionA have 10% fuel" });
    expect(own.getComponent(FuelComponent).amount).toBe(20);
    expect(other.getComponent(FuelComponent).amount).toBe(200);
    expect(runCheat("fuel 101", scene).ok).toBe(false);
});

test("rank sets fixed rank or 1..5 ladder on living units of a side", () => {
    const makeUnit = (faction) => {
        const parts = [new UnitComponent("main-tank", faction, 500), new HealthComponent(200)];
        return {
            active: true,
            destroyed: false,
            getComponent: (type) => parts.find((part) => (typeof type === "string" ? part.constructor.name === type : part instanceof type)) || null,
            hasComponent: (type) => parts.some((part) => (typeof type === "string" ? part.constructor.name === type : part instanceof type))
        };
    };
    const tanks = [makeUnit("factionA"), makeUnit("factionA"), makeUnit("factionA"), makeUnit("factionA"), makeUnit("factionA")];
    const enemy = makeUnit("factionB");
    const selectionSystem = { selectedEntities: new Set(), selectOnly: jest.fn(), refreshVisuals: jest.fn() };
    const baseControls = { refresh: jest.fn() };
    const localScene = {
        world: { entities: new Set([...tanks, enemy]) },
        selectionSystem,
        baseControls
    };

    expect(runCheat("rank ladder a", localScene)).toEqual({ ok: true, text: "Set 5 unit(s) of factionA across ranks 1-5" });
    expect(tanks.map((t) => t.getComponent(UnitComponent).rank)).toEqual([1, 2, 3, 4, 5]);
    expect(enemy.getComponent(UnitComponent).rank).toBe(0);
    expect(selectionSystem.selectOnly).toHaveBeenCalledWith(tanks);
    expect(selectionSystem.refreshVisuals).toHaveBeenCalled();

    expect(runCheat("rank 0 a", localScene)).toEqual({ ok: true, text: "Set 5 unit(s) of factionA to rank 0" });
    expect(tanks.map((t) => t.getComponent(UnitComponent).rank)).toEqual([0, 0, 0, 0, 0]);
    expect(tanks[4].getComponent(HealthComponent).maxHealth).toBe(200);
    expect(runCheat("rank 6 a", localScene).ok).toBe(false);
    expect(runCheat("rank", localScene).ok).toBe(false);
});

test("rally sets and clears a producer's rally point and selects it", () => {
    const parts = [
        new BuildingComponent("factory", "factionA", 500, "factionA"),
        new TransformComponent(480, 480),
        new CommandComponent()
    ];
    const factory = {
        id: 42,
        active: true,
        destroyed: false,
        getComponent: (type) => parts.find((part) => (typeof type === "string" ? part.constructor.name === type : part instanceof type)) || null
    };
    const selectionSystem = { selectOnly: jest.fn() };
    const commandSystem = { enqueue: jest.fn() };
    const baseControls = { refresh: jest.fn() };
    const localScene = {
        world: { tick: 5, entities: new Set([factory]) },
        services: { gameData: { getTileSize: () => 48 } },
        selectionSystem,
        commandSystem,
        baseControls
    };

    expect(runCheat("rally -3,2 factory a", localScene)).toEqual({
        ok: true,
        text: "Set rally point for factory (factionA) to (336, 576)"
    });
    expect(factory.getComponent(CommandComponent).rallyPoint).toEqual({ x: 336, y: 576 });
    expect(commandSystem.enqueue).toHaveBeenCalledWith("set_rally", { entityIds: [42], x: 336, y: 576 }, { tick: 6, playerId: "factionA" });
    expect(selectionSystem.selectOnly).toHaveBeenCalledWith([factory]);
    expect(baseControls.refresh).toHaveBeenCalled();

    expect(runCheat("rally clear factory a", localScene)).toEqual({
        ok: true,
        text: "Cleared rally point for factory (factionA)"
    });
    expect(factory.getComponent(CommandComponent).rallyPoint).toBeNull();
    expect(runCheat("rally bad factory a", localScene).ok).toBe(false);
    expect(runCheat("rally", localScene).ok).toBe(false);
});

describe("heights (M69)", () => {
    test("raises a plateau with a ramp east of the camera centre and digs a pit west of it", async () => {
        const { TILE_FLAGS, TileMap } = await import("../../map/TileMap.js");
        const map = new TileMap({ width: 40, height: 30 });
        const localScene = { ...fakeScene(), tileMap: map, terrainRenderer: { invalidateAll: jest.fn() } };
        expect(runCheat("heights", localScene).ok).toBe(true);
        const [cx, cy] = [20, 15];
        expect(map.getHeight(cx + 4, cy + 2)).toBe(1);
        expect(map.getHeight(cx + 8, cy - 2)).toBe(2);
        expect(map.getHeight(cx - 9, cy)).toBe(-1);
        expect(map.getHeight(cx - 6, cy)).toBe(-2);
        expect(map.flags[cy * 40 + cx + 1] & TILE_FLAGS.RAMP).toBeTruthy();
        expect(map.isCliffEdge(cx + 1, cy, cx + 2, cy)).toBe(false); // the ramp can be driven
        expect(localScene.terrainRenderer.invalidateAll).toHaveBeenCalled();
    });
});
