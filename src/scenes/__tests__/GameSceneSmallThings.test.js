/** Fences, lamp posts and stalls that give way, in the real match (M102). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../ecs/index.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { conditionOf } from "../../map/smallThings.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const T = 48;
const scenes = [];
let gameData;
let mapJson;
let scene;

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

beforeEach(() => {
    scene = enter({
        mapData: JSON.parse(mapJson), seed: 7, playerFaction: "factionA", superweapons: false,
        players: [{ faction: "factionA", isHuman: true }, { faction: "factionB", isHuman: true }]
    });
});

afterEach(() => {
    for (const each of scenes.splice(0)) if (each.world) each.exit();
});

const step = (count, on = scene) => {
    for (let i = 0; i < count; i++) on.update(1 / 15);
};
const things = () => scene.match.smallThings;
const placeOf = (type, nth = 0) => things().places.map((entry, place) => ({ entry, place })).filter(({ entry }) => entry[0] === type)[nth].place;
/** Somebody who stands on that place. */
const putOn = (place, type, side = "factionA") => {
    const [, x, y] = things().places[place];
    const made = scene.entityFactory.createUnit(type, x * T, y * T, side);
    made.getComponent(UnitComponent).playerId = side;
    return made;
};
const at = (place) => conditionOf(things(), place);
const trust = (place) => scene.match.neutralTowns.find(({ id }) => id === things().places[place][4]).trust.factionA ?? 0;

describe("GameScene small things", () => {
    test("every town has its gardens, lamps and stalls, the same on every computer", () => {
        const { places } = things();
        for (const { id } of scene.match.neutralTowns) {
            const types = new Set(places.filter((entry) => entry[4] === id).map(([type]) => type));
            for (const type of ["fence", "lamp-post", "market-stall"]) expect(types).toContain(type);
        }
        for (const [, x, y] of places) expect(scene.tileMap.getBuildingAt(Math.floor(x), Math.floor(y))).toBe(0);
        const again = enter({
            mapData: JSON.parse(mapJson), seed: 7, playerFaction: "factionB", superweapons: false,
            players: [{ faction: "factionA", isHuman: true }, { faction: "factionB", isHuman: true }]
        });
        expect(again.match.smallThings.places).toEqual(places);
    });

    test("a soldier leaves a lamp post alone, a jeep bends it, and a tank flattens it", () => {
        const place = placeOf("lamp-post", 2);
        const soldier = putOn(place, "rifle");
        step(3);
        expect(at(place)).toBe("whole");
        scene.world.removeEntity(soldier);
        const jeep = putOn(place, "patrol-car");
        const before = trust(place);
        step(2);
        expect(at(place)).toBe("bent");
        expect(trust(place)).toBe(before - 2);
        scene.world.removeEntity(jeep);
        putOn(place, "line-tank");
        step(2);
        expect(at(place)).toBe("flat");
        expect(trust(place)).toBe(before - 2); // paid once
    });

    test("a tank drives through a garden at its usual speed", () => {
        const place = placeOf("fence", 0);
        const [, x, y] = things().places[place];
        const tank = putOn(place, "line-tank");
        const transform = tank.getComponent(TransformComponent);
        transform.x = (x - 4) * T;
        step(1);
        expect(at(place)).toBe("whole");
        transform.x = x * T;
        const { speed } = tank.getComponent(MovementComponent);
        step(1);
        expect(at(place)).toBe("flat");
        expect(tank.getComponent(MovementComponent).speed).toBe(speed);
        expect(scene.tileMap.isPassable(Math.floor(x), Math.floor(y), "wheeled", { ignoreOccupancy: true })).toBe(true);
    });

    test("a shell breaks what is near, a bullet doesn't", () => {
        const place = placeOf("market-stall");
        const [, x, y] = things().places[place];
        const hit = (weapon) => scene.smallThings.hitBy({ x: x * T, y: y * T, weapon, attackerSide: "factionB" });
        hit({});
        expect(at(place)).toBe("whole");
        hit({ splash: { radius: 1.5 } });
        expect(at(place)).toBe("flat");
    });

    test("what breaks out of sight looks whole until the player comes back", () => {
        const place = placeOf("fence", 0);
        scene.isTileSeen = () => false;
        putOn(place, "line-tank", "factionB");
        step(2);
        expect(things().seen).toHaveProperty(String(place), null);
        const hash = scene.smallThings.hash();
        scene.isTileSeen = () => true;
        scene.world.render();
        for (let i = 0; i < 25; i++) scene.world.render();
        expect(things().seen).toEqual({});
        expect(scene.smallThings.hash()).toBe(hash);
    });

    test("a saved match goes on the same, and townspeople mend what broke", () => {
        const place = placeOf("fence", 0);
        const tank = putOn(place, "line-tank");
        step(2);
        tank.getComponent(HealthComponent).currentHealth = 0;
        scene.world.removeEntity(tank);
        step(1);
        const save = scene.saveMatch();
        const { places, changed } = JSON.parse(JSON.stringify(things()));
        const first = enter({ savedMatch: save });
        step(30, first);
        const expected = hashSimState(first.world);
        const loaded = enter({ savedMatch: save });
        expect(loaded.match.smallThings).toMatchObject({ places, changed });
        step(30, loaded);
        expect(hashSimState(loaded.world)).toBe(expected);
        for (const change of Object.values(loaded.match.smallThings.changed)) change.mendMs = 0;
        step(40, loaded);
        expect(loaded.match.smallThings.changed).toEqual({});
    });

    test("2,000 things cost next to nothing", () => {
        const { places } = things();
        while (places.length < 2000) places.push([...places[places.length % 50]]);
        things().places = [...places];
        for (let i = 0; i < 100; i++) putOn(i, i % 2 ? "line-tank" : "patrol-car");
        scene.smallThings.update();
        const start = performance.now();
        for (let i = 0; i < 300; i++) scene.smallThings.update();
        expect((performance.now() - start) / 300).toBeLessThan(1); // 0.2 ms on an ordinary computer, with room for a busy one
    });
});
