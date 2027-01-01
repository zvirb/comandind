/** P12: a step worked out a piece at a time between pictures gives the same match as one worked out at once. */
import fs from "fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { Camera } from "../../core/Camera.js";
import { Entity } from "../../ecs/Entity.js";
import { MovementComponent, SelectableComponent, TransformComponent, UnitComponent } from "../../ecs/index.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const STEP = 1 / 15;
const SLOW = { isSpreading: true, noteStep() {}, notePicture() {}, pieceMs: () => 0 }; // one system before each picture

let gameData;
let mapData;
let scene;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
}, 30000);

function enter(pacer) {
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    Entity.nextId = 1;
    scene.enter({ mapData, seed: 5, players: [{ faction: "factionA" }, { faction: "factionB", isAI: true }], playerFaction: "factionA" });
    scene.pacer = pacer;
}

afterEach(() => {
    if (scene?.world) scene.exit();
});

const ownUnit = () => [...scene.world.entities]
    .find((e) => e.getComponent(UnitComponent)?.faction === "factionA" && e.getComponent(MovementComponent)?.speed > 0);
const places = () => [...scene.world.entities].map((e) => {
    const at = e.getComponent(TransformComponent);
    return [e.id, at?.fx, at?.fy, at?.fRotation];
});

/** Move one unit as soon as the world counts step 20, and note where everything is every ten steps. */
function play(pacer, steps = 60) {
    enter(pacer);
    const seen = {};
    while (scene.world.tick < steps) {
        scene.update(STEP);
        for (let picture = 0; picture < 3; picture++) scene.goOnWithStepAhead();
        if (scene.world.tick === 20) {
            const unit = ownUnit();
            const at = unit.getComponent(TransformComponent);
            scene.commandSystem.enqueue(COMMAND_TYPES.MOVE, { entityIds: [unit.id], x: at.x + 200, y: at.y + 50 }, { tick: 21 });
        }
        if (scene.world.tick % 10 === 0) {
            scene.finishStepAhead();
            seen[scene.world.tick] = places();
        }
    }
    return seen;
}

test("the match plays out the same, also with an order given in the middle of a step", () => {
    const whole = play({ ...SLOW, isSpreading: false });
    scene.exit();
    const inPieces = play(SLOW);
    expect(Object.keys(inPieces)).toEqual(["10", "20", "30", "40", "50", "60"]);
    expect(inPieces).toEqual(whole);
    expect(whole[60]).not.toEqual(whole[20]);
});

test("until a step is due, everything is drawn on the way to the finished one", () => {
    enter(SLOW);
    const unit = ownUnit();
    const at = unit.getComponent(TransformComponent);
    unit.getComponent(MovementComponent).setTarget(at.x + 300, at.y);
    for (let i = 0; i < 20; i++) scene.update(STEP);
    const drawn = () => [0, 0.5, 1].map((alpha) => at.getInterpolated(alpha));
    const before = drawn();
    const begun = at.fx;
    scene.finishStepAhead();
    expect(at.fx).not.toBe(begun);
    expect(drawn()).toEqual(before);
    scene.update(STEP);
    expect(drawn()[0]).toEqual(before[2]); // goes on from where it was
    // Its ring glides along
    scene.selectionSystem.selectEntity(unit);
    scene.update(STEP);
    scene.selectionSystem.render(0.5);
    const { x, y } = at.getInterpolated(0.5);
    const ring = unit.getComponent(SelectableComponent).selectionBox;
    expect([ring.position.x, ring.position.y]).toEqual([x, y]);
});

test("a save in the middle of a step holds the whole step, and the match goes on without counting it twice", () => {
    enter(SLOW);
    for (let i = 0; i < 5; i++) scene.update(STEP);
    scene.goOnWithStepAhead();
    expect(scene.world.step).not.toBeNull();
    const whole = jest.spyOn(scene, "afterWorldStep");
    expect(scene.saveMatch()).toBeTruthy();
    expect(whole).toHaveBeenCalledTimes(1);
    expect(scene.world.tick).toBe(6);
    expect(scene.world.step).toBeNull();
    scene.update(STEP);
    expect(scene.world.tick).toBe(7); // begun
    scene.match.paused = true;
    scene.update(STEP);
    scene.update(STEP);
    expect(scene.world.tick).toBe(7);
});
