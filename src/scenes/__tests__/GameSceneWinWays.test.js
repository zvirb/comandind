/** Winning by the towns and by the cure, in the real match (GM47). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { TransformComponent, UnitComponent } from "../../ecs/index.js";
import { ResourceNodeComponent } from "../../ecs/ResourceComponents.js";
import { getFactionResources } from "../../game/matchState.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const T = 48;
const MINUTE = 60_000;
let gameData;
let mapJson;
let scene;
const scenes = [];

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapJson = JSON.stringify(await createCompetitiveGenerator(2, { seed: 7 }).generateMap({ seed: 7 }));
}, 30000);

function enter(params) {
    const stage = new PIXI.Container();
    const made = new GameScene({ change: jest.fn(async () => {}) }, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container(), effects: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scenes.push(made);
    made.enter(params);
    return made;
}

const start = (extraWinConditions, more = {}) => {
    scene = enter({
        mapData: JSON.parse(mapJson), seed: 7, playerFaction: "factionA", extraWinConditions, superweapons: false,
        players: [{ faction: "factionA", isHuman: true }, { faction: "factionB", isHuman: true }], ...more
    });
    return scene;
};

afterEach(() => {
    for (const each of scenes.splice(0)) if (each.world) each.exit();
});

const run = (seconds, on = scene) => {
    for (let i = 0; i < seconds * 15; i++) on.update(1 / 15);
};
const own = () => scene.playerId;
const bar = () => document.querySelector("#win-ways-board .points-board__bar");
const unit = (type, x, y, side = own()) => {
    const made = scene.entityFactory.createUnit(type, x, y, side === own() ? "factionA" : "factionB");
    made.getComponent(UnitComponent).playerId = side;
    return made;
};
/** Three towns trust the player, and have what they need for a long time. */
const winOver = (count = 3) => scene.match.neutralTowns.slice(0, count).forEach((town) => {
    Object.assign(town, { food: 1e6, foodCapacity: 1e6, power: 1e6, powerCapacity: 1e6, lit: true });
    (town.trust ??= {})[own()] = 90;
});

test("without the ticks nothing of it is there", () => {
    start([]);
    run(2);
    expect(scene.match.winWays).toBeNull();
    expect(bar()).toBeNull();
});

test("the towns win the match; losing one runs the clock back; a saved match goes on the same", () => {
    start(["towns"]);
    winOver();
    run(3);
    const { towns } = scene.match.winWays;
    expect(towns.counts[own()]).toBe(3);
    expect(bar().textContent).toMatch(/You3\/319:5\d/);

    towns.clocks[0].elapsedMs = 10 * MINUTE;
    scene.match.neutralTowns[0].food = 0;
    run(10);
    expect(scene.match.winWays.towns.clocks[0].elapsedMs).toBeLessThanOrEqual(10 * MINUTE - 9000);
    winOver();
    run(5);

    const saved = scene.saveMatch();
    const loaded = enter({ savedMatch: saved });
    run(20, loaded);
    const hash = hashSimState(loaded.world);
    run(20, enter({ savedMatch: saved }));
    expect(hashSimState(scenes.at(-1).world)).toBe(hash);
    expect(loaded.match.winWays.towns.clocks[0].elapsedMs).toBe(scene.match.winWays.towns.clocks[0].elapsedMs + 20_000);

    loaded.match.winWays.towns.clocks[0].elapsedMs = 20 * MINUTE - 3000;
    const end = jest.spyOn(loaded, "endMatch");
    run(5, loaded);
    expect(end).toHaveBeenCalledWith("won", expect.objectContaining({ winner: own(), reason: "towns" }));
}, 120000);

test("the cure: samples, laboratory, trials with a doctor and a guard, medicine by goods truck", () => {
    start(["cure"]);
    const { match } = scene;
    const { cure } = match.winWays;
    winOver(5);
    const fields = [];
    for (const entity of scene.world.entities) {
        if (entity.getComponent(ResourceNodeComponent)?.resourceType !== "crystal") continue;
        const { x, y } = entity.getComponent(TransformComponent);
        if (fields.every((other) => Math.hypot(other.x - x, other.y - y) >= 20 * T)) fields.push({ x, y });
    }
    expect(fields.length).toBeGreaterThanOrEqual(3);
    fields.slice(0, 3).forEach(({ x, y }) => unit("engineer", x, y));
    const sick = unit("rifle", fields[0].x + T, fields[0].y);
    for (let i = 0; i < 25 && cure.steps[own()] !== 1; i++) {
        sick.getComponent("HealthComponent").crystalSickHp = 5;
        run(1);
    }
    expect(cure.steps[own()]).toBe(1);

    run(2);
    bar().click();
    expect(document.querySelector(".win-ways__list").textContent).toContain("Build a research building");
    cure.work[own()].labMs = 15 * MINUTE;
    run(1);
    expect(cure.steps[own()]).toBe(2);

    for (const town of match.neutralTowns.slice(0, 3)) {
        unit("engineer", town.x * T, town.y * T, own());
        unit("un-doctor", town.x * T, (town.y + 1) * T);
        unit("rifle", (town.x + 1) * T, town.y * T);
    }
    run(3);
    expect(cure.running).toHaveLength(3);
    expect(document.querySelector(".win-ways__list").textContent).toContain("Trials now");
    for (const town of match.neutralTowns.slice(0, 3)) cure.work[own()].trials[town.id] = 5 * MINUTE;
    run(1);
    expect(cure.steps[own()]).toBe(3);

    cure.work[own()].delivered = match.neutralTowns.slice(1, 4).map(({ id }) => id);
    const town = match.neutralTowns[0];
    const truck = unit("cargo-truck", (town.stationPad.x - 2) * T, town.stationPad.y * T);
    truck.getComponent(UnitComponent).townRun = { townId: town.id, load: { what: "medicine", amount: 1 }, driveOrder: null, sinceMs: null };
    const end = jest.spyOn(scene, "endMatch");
    run(10);
    expect(end).toHaveBeenCalledWith("won", expect.objectContaining({ winner: own(), reason: "cure" }));
}, 120000);

test("a right click sends a goods truck that keeps a town fed until it gets another order", () => {
    start(["towns"]);
    const { match } = scene;
    const pool = getFactionResources(match, own());
    pool.food = 500;
    run(1);
    const [town] = match.neutralTowns;
    town.food = 10;
    const truck = unit("cargo-truck", (town.stationPad.x - 2) * T, town.stationPad.y * T);
    run(1);
    scene.selectionSystem.clearSelection();
    scene.selectionSystem.selectEntity(truck);
    const at = { x: (town.x + 0.5) * T, y: (town.y + 0.5) * T };
    expect(scene.selectionSystem.resolveRightClickOrder({ worldPos: at })).toMatchObject({ kind: "supply_town", townId: town.id });
    scene.selectionSystem.orderTownRun(town.id, at);
    run(1);
    const unitOf = () => truck.getComponent(UnitComponent);
    expect(unitOf().townRun).toMatchObject({ townId: town.id });
    unitOf().townRun.load = { what: "food", amount: 60 };
    const before = town.trust?.[own()] ?? 0;
    run(8);
    expect(town.food).toBeGreaterThan(50);
    expect(town.trust[own()]).toBeGreaterThan(before);
    run(5);
    expect(unitOf().townRun.load).toBeNull(); // on the way to fetch more
    scene.commandSystem.enqueue("move", { entityIds: [truck.id], x: at.x, y: at.y }, { tick: scene.world.tick + 1 });
    run(1);
    expect(unitOf().townRun).toBeNull();
}, 120000);
