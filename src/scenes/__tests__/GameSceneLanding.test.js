/** A landing across the water from the card to the beach, in the real match (UI88). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../ecs/index.js";
import { SupplyDumpComponent } from "../../ecs/economy/SupplyDumpSystem.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { landableCoast, watersOf } from "../../map/beaches.js";
import { deliverToBase } from "../../game/baseStocks.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { landingNews } from "../../ui/LandingControls.js";
import { GameScene } from "../GameScene.js";

const T = 48;
const SIDE = "player1";
const scenes = [];
let gameData;
let mapJson;
let scene;
let coast;
let seaX;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const options = { seed: 7, acrossWaterKind: "two-shores" };
    mapJson = JSON.stringify(await createCompetitiveGenerator(2, options).generateMap(options));
}, 60000);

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

const step = (count, on = scene) => {
    for (let i = 0; i < count; i++) on.update(1 / 15);
};
const until = (isDone, seconds, on = scene) => {
    for (let i = 0; i < seconds * 15; i++) {
        if (isDone()) return true;
        on.update(1 / 15);
    }
    return Boolean(isDone());
};
const at = (entity) => entity.getComponent(TransformComponent);
const put = (type, x, y, side = SIDE) => {
    const made = scene.entityFactory.createUnit(type, x, y, side);
    made.getComponent(UnitComponent).playerId = side;
    return made;
};
const $ = (selector) => document.querySelector(selector);
const select = (...units) => {
    scene.selectionSystem.selectOnly(units);
    scene.baseControls.refresh();
};
const pick = (place) => scene.selectionSystem.pointPicked({ x: place.x, y: place.y });
const alerts = () => scene.emitAlert.mock.calls.map(([alert]) => alert);
const landing = () => scene.match.waveLandings[0];
const dump = () => scene.world.getEntitiesWith(SupplyDumpComponent)[0];

/** The base at home gets more. */
const fill = (goods) => deliverToBase(scene.match, SIDE, scene.match.bases[SIDE].find(({ depots }) => depots.some(({ buildingType }) => buildingType === "hq")), goods);

let craft;
let men;
let there;
let base;

beforeEach(() => {
    scene = enter({
        mapData: JSON.parse(mapJson), seed: 7, playerFaction: "factionA", superweapons: false, skirmishMode: "across-the-water",
        players: [{ id: SIDE, faction: "factionA", isHuman: true }, { id: "player2", faction: "factionB", isHuman: true }]
    });
    jest.spyOn(scene, "emitAlert");
    const nav = scene.pathfindingSystem.nav;
    const start = JSON.parse(mapJson).startingPositions[0];
    const home = { x: start.x * T, y: start.y * T };
    seaX = scene.tileMap.width * T / 2;
    const other = JSON.parse(mapJson).startingPositions[1];
    scene.entityFactory.createBuilding("hq", start.x * T, start.y * T, SIDE);
    scene.entityFactory.createBuilding("hq", other.x * T, other.y * T, "player2");
    step(2);
    base = { get goods() { return scene.match.bases[SIDE].find(({ depots }) => depots.some(({ buildingType }) => buildingType === "hq")).goods; } };
    fill({ diesel: 60, food: 60, steel: 60 });
    craft = [put("landing-craft", seaX, home.y)];
    const movement = craft[0].getComponent(MovementComponent);
    const waters = watersOf(nav, movement, at(craft[0]), T);
    coast = landableCoast(scene.tileMap, nav, { movement, waters }).map(({ tx, ty, kind }) => ({ x: (tx + 0.5) * T, y: (ty + 0.5) * T, kind }));
    const isWest = home.x < seaX;
    const near = (list) => list.sort((a, b) => Math.abs(a.y - home.y) - Math.abs(b.y - home.y))[0];
    const here = near(coast.filter(({ x }) => (x < seaX) === isWest));
    there = near(coast.filter(({ x }) => (x < seaX) !== isWest));
    at(craft[0]).x = here.x + (isWest ? 6 : -6) * T;
    at(craft[0]).y = here.y;
    men = [0, 1, 2, 3].map((i) => put("rifle", here.x + (isWest ? -5 : 5) * T, here.y + i * T));
    jest.spyOn(scene, "isTileExplored").mockReturnValue(true);
});

afterEach(() => {
    for (const each of scenes.splice(0)) if (each.world) each.exit();
    document.body.replaceChildren();
});

const plan = () => {
    select(...craft, ...men);
    $("#land-here").click();
    pick(there);
    $(".landing-plan-card .ui-button--primary").click();
    step(3);
};
const isOver = () => ["complete", "cancelled"].includes(landing().phase);

describe("GameScene landing", () => {
    test("the craft that each side begins with lie on the sea between the shores", () => {
        const { nav } = scene.pathfindingSystem;
        const own = [...scene.world.entities].filter((entity) => entity.getComponent(UnitComponent)?.unitType === "landing-craft" && entity !== craft[0]);
        expect(own).toHaveLength(2);
        const waters = own.map((ship) => watersOf(nav, ship.getComponent(MovementComponent), at(ship), T));
        expect(waters[0]).not.toBe(-1);
        expect(waters[1]).toBe(waters[0]);
    });

    test("Land here opens the plan, the craft carry it out, and a dump stands on the beach", () => {
        select(...craft);
        expect($("#land-here").getAttribute("aria-disabled")).toBe("true"); // nobody goes with it
        select(...craft, ...men);
        $("#land-here").click();
        expect(scene.landingControls.isPicking()).toBe(true);
        pick({ x: 10, y: 10 });
        expect($(".landing-plan-card")).toBeNull();
        expect(scene.landingControls.isPicking()).toBe(true); // choose again
        pick(there);
        expect($(".landing-plan-card")).not.toBeNull();
        $(".landing-plan-card .ui-button--primary").click();
        step(3);
        expect($(".landing-plan-card")).toBeNull();
        select(...craft);
        expect($("#landing-status").textContent).toContain("wave 1 of 1: getting in");

        expect(until(isOver, 200)).toBe(true);
        expect(landing().phase).toBe("complete");
        for (const man of men) {
            expect(man.active).toBe(true);
            expect(Math.abs(at(man).x - there.x)).toBeLessThan(14 * T);
        }
        expect(alerts().map(({ title }) => title)).toEqual(expect.arrayContaining(["Supply dump set up on the beach", "Everybody is ashore"]));
        expect(dump()).toBeTruthy();
        expect(base.goods.diesel).toBeLessThanOrEqual(48);

        step(90);
        select(dump());
        expect($("#sea-supply-0").textContent).toMatch(/^In store: diesel \d+, food 6, steel 6\.$/);
        expect($("#sea-supply-2").textContent).toContain("No craft brings supplies");
    }, 60000);

    test("craft on their way turn aside for no enemy, and shoot in passing", () => {
        const from = at(craft[0]);
        const enemy = put("landing-craft", (from.x + there.x) / 2, from.y - 6 * T, "player2");
        enemy.getComponent(CombatComponent).damage = 0;
        plan();
        expect(until(() => landing().phase === "sailing", 100)).toBe(true);
        expect(craft[0].ledBy).toBe("landing");
        expect(until(isOver, 120)).toBe(true);
        expect(landing().landedCount).toBe(4);
        expect(enemy.getComponent(HealthComponent).currentHealth).toBeLessThan(enemy.getComponent(HealthComponent).maxHealth);
        step(2);
        expect(craft[0].ledBy).toBeNull();
    }, 60000);

    test("craft that keep a dump supplied sail there and back, and the route shows on the maps", () => {
        plan();
        expect(until(isOver, 200)).toBe(true);
        step(90);
        const store = () => scene.match.bases[SIDE].find(({ depots }) => depots.some(({ id }) => id === dump().id)).goods;
        const before = store().diesel;
        fill({ diesel: 60, food: 60, steel: 60 });
        select(...craft);
        $("#bring-supplies").click();
        pick(at(dump()));
        step(3);
        expect(scene.match.seaRoutes).toHaveLength(1);
        expect(scene.landingControls.shownRoutes()).toHaveLength(1);
        scene.baseControls.refresh();
        expect($("#sea-route-status").textContent).toContain("supply dump 1");
        expect(until(() => store().diesel > before + 3, 240)).toBe(true);

        // It has gone back for more: a command of its own takes it off the route
        craft[0].getComponent(CommandComponent).currentCommand = { type: "move" };
        step(5);
        expect(scene.match.seaRoutes.every(({ craftIds }) => craftIds.length === 0)).toBe(true);
    }, 60000);

    test("a dump that runs low warns once", () => {
        plan();
        expect(until(isOver, 200)).toBe(true);
        const store = () => scene.match.bases[SIDE].find(({ depots }) => depots.some(({ id }) => id === dump().id)).goods;
        store().food = 30;
        step(76);
        scene.emitAlert.mockClear();
        for (let i = 0; i < 9; i++) {
            store().food = Math.max(0, store().food - 3);
            step(76);
        }
        store().food = 0;
        step(76);
        const warnings = alerts().filter(({ key }) => key?.startsWith("sea-supply"));
        expect(warnings).toHaveLength(1);
        expect(warnings[0].x).toBeCloseTo(at(dump()).x);
        select(dump());
        expect($("#sea-supply-1").textContent).toContain("food");
    }, 60000);

    test("a landing can be called off, and its soldiers stay at home", () => {
        plan();
        const from = at(men[0]).x;
        select(...craft);
        $("#landing-cancel").click();
        step(3);
        expect(landing().phase).toBe("cancelled");
        step(150);
        expect(Math.abs(at(men[0]).x - from)).toBeLessThan(3 * T);
        select(...craft, ...men);
        expect($("#land-here")).not.toBeNull();
    });

    test("a landing that nobody got aboard for says so", () => {
        const op = { inlandDisembarkedIds: [], lostUnitIds: [], leftIds: [1], waves: [{}], activeWaveIndex: 1 };
        expect(landingNews({ op, kind: "landed" })).toMatchObject({ title: "Nobody has landed", isBad: true });
    });

    test("a beach that nobody has seen is refused", () => {
        scene.isTileExplored.mockReturnValue(false);
        jest.spyOn(scene, "showNotice");
        select(...craft, ...men);
        $("#land-here").click();
        expect(scene.landingControls.isPicking()).toBe(false);
        expect(scene.showNotice).toHaveBeenCalledWith(expect.stringContaining("Scout the coast"));
    });

    test("a match saved at sea goes on in the same way each time", () => {
        plan();
        expect(until(() => landing().phase === "sailing", 100)).toBe(true);
        step(60);
        const save = scene.saveMatch();
        const run = () => {
            const made = enter({ savedMatch: save });
            step(600, made);
            const { landedCount, phase } = made.match.waveLandings[0];
            return { hash: hashSimState(made.world), landedCount, phase };
        };
        const first = run();
        expect(first.landedCount).toBe(4);
        expect(run()).toEqual(first);
    }, 60000);
});
