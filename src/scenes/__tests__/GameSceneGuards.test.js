/** Tired guards in the real match (U85). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent, CombatComponent, GuardFatigueComponent, TransformComponent, UnitComponent, World } from "../../ecs/index.js";
import { sightOf } from "../../fog/RadarContacts.js";
import { getRoundSteps } from "../../game/dayNight.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const T = 48;
let gameData;
let mapData;
let scene;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 7 }).generateMap({ seed: 7 });
}, 30000);

beforeEach(() => {
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container(), effects: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({ mapData, seed: 7, players: [{ faction: "factionA" }, { faction: "factionB" }], playerFaction: "factionA" });
});

afterEach(() => {
    if (scene?.world) scene.exit();
});

const isNight = () => scene.dayNight.getClock().sunlight < 0.5;
const atMidnight = () => {
    scene.match.timeOffsetSteps = getRoundSteps(gameData.rules.dayNight, 15).midnightStep - scene.world.tick;
    scene.dayNight.refreshNow();
};
const run = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) scene.update(1 / 15);
};
const soldier = (tx, ty, rank = 0, faction = "factionA") => {
    const entity = scene.entityFactory.createPlayerUnit("rifle", tx * T, ty * T, faction);
    entity.getComponent(UnitComponent).rank = rank;
    return entity;
};
const tired = (entity) => entity.getComponent(GuardFatigueComponent);
/** A dry, open place far from both bases. */
const outpost = () => {
    for (let ty = 30; ty < scene.tileMap.height - 30; ty += 3) {
        for (let tx = 30; tx < scene.tileMap.width - 30; tx += 3) {
            const isOpen = [...Array(49).keys()].every((i) => scene.tileMap.isPassable(tx + (i % 7) - 3, ty + Math.floor(i / 7) - 3, "infantry"));
            const isFar = [...scene.world.entities].every((e) => {
                const at = e.getComponent(TransformComponent);
                return !at || !(e.getComponent(UnitComponent) || e.getComponent(BuildingComponent)) || Math.hypot(at.x / T - tx, at.y / T - ty) > 20;
            }) && scene.match.neutralTowns.every((t) => Math.hypot(t.x - tx, t.y - ty) > 15);
            if (isOpen && isFar) return [tx, ty];
        }
    }
    throw new Error("no open place on this map");
};

test("alone on guard at night a recruit sees less far and shoots later than a veteran; at home both get fresh", () => {
    const [tx, ty] = outpost();
    const recruit = soldier(tx, ty);
    const veteran = soldier(tx, ty + 9, 5);
    const fresh = sightOf(recruit, T);
    atMidnight();
    run(30);
    expect(isNight()).toBe(true);
    expect(tired(recruit).tiredness).toBeGreaterThan(60);
    for (const entity of [recruit, veteran]) tired(entity).tiredness = 1000; // the rest of the night
    run(1.1);
    expect(sightOf(recruit, T)).toBeLessThan(fresh * 0.75);
    expect(sightOf(veteran, T)).toBeGreaterThan(sightOf(recruit, T));
    expect(tired(recruit).firstShotDelayMs).toBe(1500);
    expect(tired(veteran).firstShotDelayMs).toBeLessThan(500);
    scene.selectionSystem.selectEntity(recruit);
    scene.guardOverlay.render(1);

    // Home: the barracks has beds
    const before = tired(recruit).tiredness;
    const barracks = scene.entityFactory.createBuilding("barracks", (tx + 3) * T, ty * T, "factionA");
    barracks.getComponent(BuildingComponent).constructing = false;
    run(10);
    expect(tired(recruit).tiredness).toBeLessThan(before);
}, 60000);

test("a tired recruit starts to shoot later, and is wide awake 3 seconds after the first hit", () => {
    const [tx, ty] = outpost();
    const recruit = soldier(tx, ty);
    run(1.1);
    Object.assign(tired(recruit), { tiredness: 1000, lastFalseAlarmMs: 1e9 });
    run(1.1);
    const enemy = soldier(tx + 2, ty, 0, "factionB");
    enemy.getComponent(CombatComponent).holdUntil = 1e9;
    const combat = recruit.getComponent(CombatComponent);
    const before = scene.world.simTimeMs;
    run(1);
    expect(combat.target).toBe(enemy);
    expect(combat.lastAttackTime).toBeLessThan(before);
    run(1);
    expect(combat.lastAttackTime).toBeGreaterThan(before + 1400);

    scene.guardFatigue.recordHit(recruit);
    run(4.1);
    expect(tired(recruit)).toMatchObject({ wideAwake: true, sightPermille: 1000, firstShotDelayMs: 0 });
}, 60000);

test("tiredness is saved and loaded, and counts in the state of the match", () => {
    const [tx, ty] = outpost();
    const recruit = soldier(tx, ty);
    run(1.1);
    tired(recruit).tiredness = 640;
    const hash = hashSimState(scene.world, scene.match);
    const restored = new World();
    deserializeMatch(serializeMatch({ world: scene.world, match: { players: null }, seed: 7 }), { world: restored });
    expect(tired(restored.getEntityById(recruit.id)).tiredness).toBe(640);
    tired(recruit).tiredness = 639;
    expect(hashSimState(scene.world, scene.match)).not.toBe(hash);
}, 60000);
