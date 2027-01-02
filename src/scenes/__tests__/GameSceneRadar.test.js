/** Gate test for B08: the radar map is only on the screen while the player has a working radar building. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/index.js";
import { AnimalComponent } from "../../ecs/ResourceComponents.js";
import { RADAR_BUILDINGS } from "../../ecs/building/radar.js";
import { hasPoweredFireControlStation, rangefinderAccuracyBonus } from "../../ecs/combat/rangefinderFireControl.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameScene } from "../GameScene.js";

let gameData;
let mapData;
let scene;

beforeAll(async () => {
    // jsdom doesn't export it, and the minimap draws with it
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
}, 30000);

afterEach(() => scene.exit());

function start(playerFaction, params = {}) {
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() }, layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    const enemy = playerFaction === "factionA" ? "factionB" : "factionA";
    scene.enter({ mapData, seed: 5, players: [{ faction: playerFaction }, { faction: enemy }], playerFaction, ...params });
    return enemy;
}

const put = (type, faction, tx, ty) => scene.entityFactory.createBuilding(type, tx * 48, ty * 48, faction);
function mapShown(steps = 15) {
    for (let i = 0; i < steps; i++) scene.update(1 / 15);
    scene.render(0);
    return document.getElementById("game-minimap").style.display !== "none";
}

test.each(["factionA", "factionB", "factionC"])("%s: no radar map without a finished radar that has power", (faction) => {
    const enemy = start(faction);
    expect(mapShown()).toBe(false);

    put("power-adv", enemy, 60, 60);
    put("radar", enemy, 64, 60);
    expect(mapShown()).toBe(false);

    const radar = put("radar", faction, 24, 20);
    expect(mapShown()).toBe(false); // no power
    const plant = put("power-adv", faction, 20, 20);
    expect(mapShown()).toBe(true);
    radar.getComponent(BuildingComponent).constructing = true; // going up, or being sold
    expect(mapShown(0)).toBe(false);
    radar.getComponent(BuildingComponent).constructing = false;
    expect(mapShown()).toBe(true);
    scene.world.removeEntity(plant);
    expect(mapShown()).toBe(false);
});

test("losing one of two radars keeps the map, losing the last one takes it away, and a hidden map takes no drag", () => {
    start("factionA");
    put("power-adv", "factionA", 20, 20);
    const radars = [put("radar", "factionA", 24, 20), put("radar", "factionA", 24, 24)];
    expect(mapShown()).toBe(true);
    scene.world.removeEntity(radars[0]);
    expect(mapShown()).toBe(true);
    scene.minimap.dragging = true;
    scene.progress.sell(radars[1]);
    expect(mapShown(1)).toBe(false);
    expect(scene.minimap.dragging).toBe(false);
});

test("a saved match comes back with its radar map", () => {
    start("factionA");
    put("power-adv", "factionA", 20, 20);
    put("radar", "factionA", 24, 20);
    expect(mapShown()).toBe(true);
    const savedMatch = scene.saveMatch();
    scene.exit();
    start("factionA", { savedMatch });
    expect(mapShown()).toBe(true);
});

test("FW03: an enemy building that fell unseen still stands in the picture, also after loading, until somebody looks", () => {
    start("factionA");
    const scout = scene.entityFactory.createUnit("scout", 58 * 48, 60 * 48, "factionA");
    const fallen = put("barracks", "factionB", 60, 60);
    const at = { tx: 60, ty: 60 };
    mapShown();
    expect(scene.isOnBattlefield(fallen)).toBe(true);
    scene.world.removeEntity(scout);
    mapShown();
    scene.world.removeEntity(fallen);
    const built = put("barracks", "factionB", 64, 60);
    mapShown();
    const shown = () => scene.contacts.memory.gone(scene.world).map(({ type }) => type);
    const looks = () => scene.world.systems.find(({ gone }) => gone).gone.shown.size;
    expect([shown(), looks(), scene.isOnBattlefield(built)]).toEqual([["barracks"], 1, false]);

    const savedMatch = scene.saveMatch();
    scene.exit();
    start("factionA", { savedMatch });
    mapShown();
    expect([shown(), looks()]).toEqual([["barracks"], 1]);
    expect(scene.sightGrid().isTileExplored(scene.playerId, at.tx, at.ty)).toBe(true);
    expect(scene.sightGrid().isTileVisible(scene.playerId, at.tx, at.ty)).toBe(false);
    scene.entityFactory.createUnit("scout", 58 * 48, 60 * 48, "factionA");
    mapShown();
    expect([shown(), looks()]).toEqual([[], 0]);
});

test("an enemy that drives up to the base is spotted: a ping, a sound and a mark on the map", () => {
    start("factionA");
    scene.services.audio = { play: jest.fn(), leaveMatch: jest.fn() };
    put("power-adv", "factionA", 20, 20);
    put("radar", "factionA", 24, 20);
    const enemy = scene.entityFactory.createUnit("scout", 60 * 48, 60 * 48, "factionB");
    expect(mapShown()).toBe(true);
    expect(scene.contacts.shows(enemy)).toBe(false);
    expect(scene.contacts.pings).toEqual([]);
    Object.assign(enemy.getComponent(TransformComponent), { x: 27 * 48, y: 20 * 48 });
    expect(mapShown()).toBe(true);
    expect(scene.contacts.shows(enemy)).toBe(true);
    expect(scene.contacts.pings).toHaveLength(1);
    expect(scene.services.audio.play).toHaveBeenCalledWith("ui-radar");
});

test("each side's own 1950s radar counts too", () => {
    expect([...RADAR_BUILDINGS].sort()).toEqual(["fire-control-station", "listening-post", "radar", "radar-station"]);
});

test("B08 factionA radar-station warns of distant enemy aircraft and switches off without power", () => {
    start("factionA");
    const plant = put("power-adv", "factionA", 20, 20);
    put("radar-station", "factionA", 24, 20);
    const enemyAir = scene.entityFactory.createUnit("air", 62 * 48, 20 * 48, "factionB");
    expect(mapShown()).toBe(true);
    expect(scene.contacts.shows(enemyAir)).toBe(false);

    Object.assign(enemyAir.getComponent(TransformComponent), { x: 44 * 48, y: 20 * 48 }); // 20 tiles away
    expect(mapShown()).toBe(true);
    expect(scene.contacts.shows(enemyAir)).toBe(true);
    expect(scene.contacts.pings.some((p) => p.kind === "air")).toBe(true);

    scene.world.removeEntity(plant);
    expect(mapShown()).toBe(false);
    expect(scene.contacts.shows(enemyAir)).toBe(false);
});

test("B08 factionB listening-post intercepts enemy CommandSystem move orders and switches off without power", () => {
    start("factionB");
    const plant = put("power-adv", "factionB", 20, 20);
    put("listening-post", "factionB", 24, 20);
    const enemyUnit = scene.entityFactory.createUnit("scout", 60 * 48, 60 * 48, "factionA");
    expect(mapShown()).toBe(true);
    expect(scene.contacts.activeIntercepts()).toHaveLength(0);

    scene.commandSystem.enqueue(
        COMMAND_TYPES.MOVE,
        { entityIds: [enemyUnit.id], x: 52 * 48, y: 52 * 48 },
        { tick: scene.world.tick + 1, playerId: "factionA" }
    );
    expect(mapShown(3)).toBe(true);
    expect(scene.contacts.activeIntercepts()).toHaveLength(1);
    expect(scene.contacts.pings.some((p) => p.kind === "radio")).toBe(true);

    scene.world.removeEntity(plant);
    expect(mapShown()).toBe(false);
    expect(scene.contacts.activeIntercepts()).toHaveLength(0);
});

test("B08 factionC fire-control-station boosts local precision rangefinding and switches off without power", () => {
    start("factionC");
    const plant = put("power-adv", "factionC", 20, 20);
    put("fire-control-station", "factionC", 24, 20);
    const gecTank = scene.entityFactory.createUnit("main-tank", 28 * 48, 20 * 48, "factionC");
    const target = scene.entityFactory.createUnit("harvester", 32 * 48, 20 * 48, "factionA");
    expect(mapShown()).toBe(true);
    expect(hasPoweredFireControlStation(gecTank, scene.world, { tileSize: 48 })).toBe(true);
    expect(rangefinderAccuracyBonus(gecTank, target, { world: scene.world, tileSize: 48 })).toBeCloseTo(0.10, 5);

    scene.world.removeEntity(plant);
    expect(mapShown()).toBe(false);
    expect(hasPoweredFireControlStation(gecTank, scene.world, { tileSize: 48 })).toBe(false);
    expect(rangefinderAccuracyBonus(gecTank, target, { world: scene.world, tileSize: 48 })).toBe(0);
});

test("FW06: nothing over the map tells of an enemy, a repair or an animal that the fog hides", () => {
    start("factionA");
    const near = [58, 60];
    const far = [110, 110];
    const scout = scene.entityFactory.createUnit("scout", 58 * 48, 62 * 48, "factionA");
    const truck = scene.entityFactory.createUnit("computing-truck", near[0] * 48, near[1] * 48, "factionC");
    const doctor = scene.entityFactory.createUnit("un-doctor", near[0] * 48, near[1] * 48, "factionB");
    const patient = scene.entityFactory.createUnit("rifle", near[0] * 48, near[1] * 48, "factionB");
    doctor.getComponent(UnitComponent).treatingTargetId = patient.id;
    const animal = scene.world.createEntity();
    animal.addComponent(new TransformComponent(near[0] * 48, near[1] * 48));
    animal.addComponent(new AnimalComponent());
    const effects = scene.battleEffects;
    const repairLook = scene.world.systems.find(({ constructor }) => constructor.name === "RepairLookSystem");
    effects.isOnScreen = () => true;
    const drawn = () => {
        mapShown();
        repairLook.repairs.states.set(truck, "working");
        const rings = jest.spyOn(effects.warningGraphics, "circle");
        const signs = jest.spyOn(repairLook, "isShown");
        effects.drawGenevaFieldOverlays(0);
        effects.drawMedicalOverlays(0);
        repairLook.render(1);
        const result = [rings.mock.calls.length > 0, signs.mock.results.some(({ value }) => value), scene.isInSight(animal)];
        rings.mockRestore();
        signs.mockRestore();
        return result;
    };
    expect(drawn()).toEqual([true, true, true]);
    Object.assign(scout.getComponent(TransformComponent), { x: far[0] * 48, y: far[1] * 48 });
    expect(drawn()).toEqual([false, false, false]);
});
