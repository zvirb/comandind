/**
 * A match that records itself and is played again in the real GameScene (E15). Ten minutes of it with
 * `REPLAY_SECONDS=600 npx jest GameSceneReplay`.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { TransformComponent, UnitComponent } from "../../ecs/index.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { replayLaunch } from "../../game/matchReplay.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const STEP = 1 / 15;
const SECONDS = Number(process.env.REPLAY_SECONDS) || 90;
const SEED = 5;

let gameData;
const scenes = [];

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

afterEach(() => {
    for (const scene of scenes.splice(0)) if (scene.world) scene.exit();
});

function enter(params) {
    const stage = new PIXI.Container();
    const scene = new GameScene({ change: jest.fn(async () => {}) }, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scenes.push(scene);
    scene.enter(params);
    return scene;
}

const makeMap = () => createCompetitiveGenerator(2, { seed: SEED }).generateMap({ seed: SEED });
const play = (scene, seconds) => { for (let i = 0; i < seconds * 15; i++) scene.update(STEP); };
const mine = (scene) => [...scene.world.entities].filter((e) => e.active && !e.destroyed && e.getComponent(UnitComponent)?.playerId === scene.playerId);

/** The player sends everyone somewhere else every ten seconds. */
function playWithOrders(scene, seconds) {
    for (let at = 0; at < seconds; at += 10) {
        const units = mine(scene);
        const { x, y } = units[0].getComponent(TransformComponent);
        scene.commandSystem.enqueue("move", { entityIds: units.map((e) => e.id), x: x + 200 * Math.sin(at), y: y + 200 * Math.cos(at) }, { tick: scene.world.tick + 1 });
        play(scene, 10);
    }
}

test("a match played again from its recording ends with the same state, also from a saved match, and takes no orders", async () => {
    const params = {
        seed: SEED, mapIsMade: true, playerFaction: "factionB",
        players: [{ faction: "factionB", isHuman: true }, { faction: "factionA", isHuman: false, aiDifficulty: "normal" }]
    };
    const first = enter({ ...params, mapData: await makeMap() });
    // An AI model sets the plan of the opponent (LL06). Its answers are never the same twice, so the recording has to hold them
    const plan = { mood: "attack", prepare: ["air"], raid: "harass_harvest" };
    first.commandSystem.enqueue("ai_plan", plan, { tick: 30, playerId: "player2" });
    playWithOrders(first, SECONDS);
    expect(first.match.aiPlans.player2).toMatchObject(plan);
    const json = first.recording.finish("won");
    const end = { tick: first.world.tick, hash: hashSimState(first.world) };
    const saved = first.saveMatch();
    first.exit();
    expect(JSON.parse(json).meta.setup.mapData).toBeUndefined();
    expect(json.length).toBeLessThan(2e6 * SECONDS / 3600 + 20000);

    const again = enter({ ...replayLaunch(json), mapData: await makeMap() });
    again.services.camera.centerOn(3000, 3000);
    again.commandSystem.enqueue("stop", { entityIds: mine(again).map((e) => e.id) }, { tick: 20 }); // does nothing
    again.match.speed = 8;
    play(again, SECONDS / 8 + 5); // stops by itself
    expect(again.playback.differsFrom).toBeNull();
    expect(again.match.aiPlans.player2).toMatchObject(plan);
    expect({ tick: again.world.tick, hash: hashSimState(again.world) }).toEqual(end);
    expect(document.getElementById("replay-bar").textContent).toContain("The recording ends here.");
    again.exit();
    expect(document.getElementById("replay-bar")).toBeNull();

    const loaded = enter({ savedMatch: saved });
    playWithOrders(loaded, 40);
    const rest = loaded.recording.finish();
    const restHash = hashSimState(loaded.world);
    loaded.exit();
    const restAgain = enter(replayLaunch(rest));
    play(restAgain, 45);
    expect(hashSimState(restAgain.world)).toBe(restHash);
}, 1200000);
