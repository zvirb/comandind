/** UI101: the build card and the technology tree lead to each other, in a real match. */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { loadHandmadeMapData } from "../../map/mapPool.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../../scenes/GameScene.js";
import { closeTopDialog } from "../kit/dialog.js";
import { forgetPlaces } from "../kit/keepPlace.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });

let scene;
let keydown;
const press = (key) => keydown.forEach((fn) => fn({ key, code: key, preventDefault() {} }));
const byId = (id) => document.getElementById(id);
const cardTile = (id) => document.querySelector(`.ui-cameo[data-building="${id}"]`);
const heading = () => document.querySelector("#tech-tree .tech-tree__title h3")?.textContent;
const put = (type, tx, ty) => scene.base.putUp(type, "factionA", { tx, ty, width: 3, height: 3 });

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    const gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const stage = new PIXI.Container();
    keydown = [];
    scene = new GameScene({ change: jest.fn(() => Promise.resolve()) }, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 1280, 720),
        inputHandler: {
            on: (event, fn) => event === "keydown" && keydown.push(fn), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 })
        },
        gameData, textureAtlasManager: null
    });
    scene.enter({ mapData: loadHandmadeMapData("four-corners"), seed: 7, playerFaction: "factionA" });
}, 60000);
afterEach(() => {
    while (closeTopDialog()) { /* drain */ }
    forgetPlaces();
});
afterAll(() => {
    if (scene?.world) scene.exit();
});

test("opens with its key, from the strip and from the match menu, and the match goes on", () => {
    press("F6");
    expect(byId("tech-tree")).not.toBeNull();
    expect(scene.match.paused).toBe(false);
    closeTopDialog();
    expect(byId("tech-tree")).toBeNull();

    byId("strip-tree-btn").click();
    expect(byId("tech-tree")).not.toBeNull();
    closeTopDialog();

    scene.openInGameMenu();
    byId("ingame-menu-tech-tree").click();
    expect(byId("ingame-menu-dialog")).toBeNull();
    expect(byId("tech-tree")).not.toBeNull();
    expect(scene.match.paused).toBe(false);
});

test("a locked tile opens the tree at that thing, and the tree leads back to a tile", () => {
    const [x, y] = [20, 20];
    const hq = put("command-post", x, y);
    put("coal-power-station", x + 5, y);
    scene.world.update(1 / 15);
    scene.baseControls.select(hq);
    const locked = [...document.querySelectorAll(".ui-cameo.leads-to-tree")];
    expect(locked.length).toBeGreaterThan(0);
    const id = locked[0].dataset.building;
    locked[0].click();
    expect(heading()).toBe(document.querySelector(`#tech-tree [data-tech="${id}"] .tech-tree__name`).textContent);

    document.querySelector("#tech-tree [data-tech=farm]").click();
    byId("tech-tree-show").click();
    expect(byId("tech-tree")).toBeNull();
    expect(cardTile("farm").className).toContain("is-pointed");

    scene.openTechTree("command-post");
    [...document.querySelectorAll("#tech-tree .tech-tree__actions button")].find((node) => node.textContent.startsWith("Go to")).click();
    expect([...scene.selectionSystem.selectedEntities]).toEqual([hq]);
});
