/** Closing a mine on its panel in a real match without drawing (EC91), until its pit is a young wood, and the same match again. */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { CommandComponent } from "../../ecs/Component.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { getFactionResources } from "../../game/matchState.js";
import { RECOVERY_STEPS, tilesOfPit } from "../../map/pitRecovery.js";
import { TERRAIN } from "../../map/TileMap.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const T = 48;
let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

async function start(seed) {
    const mapData = await createCompetitiveGenerator(2, { seed }).generateMap({ seed });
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
    scene.enter({ mapData, seed, playerFaction: "factionA", players: [{ faction: "factionA", isHuman: true }] });
}
const run = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) {
        if (i % 450 === 0) for (const entity of scene.world.getEntitiesWith(FuelComponent)) entity.getComponent(FuelComponent).amount = entity.getComponent(FuelComponent).capacity;
        scene.world.stepFixedTick(1 / 15);
    }
};
const make = (id, x, y, side = "factionA") => scene.entityFactory.createPlayerUnit(id, (x + 0.5) * T, (y + 0.5) * T, side);
const mineOf = (entity) => entity.getComponent(MobileMineComponent);
const buttonOf = (id) => document.getElementById(id);
/** Half a second of the scene, so that the panels catch up. */
const frames = () => {
    for (let i = 0; i < 8; i++) scene.update(1 / 15);
};

async function play() {
    await start(1);
    const { grid } = scene.terrainRenderer;
    const site = grid.stripMines.find(({ id }) => id === "copper-near-0") ?? grid.stripMines[0];
    const [tile] = site.seamPockets[0].tiles;
    const entity = make("mobile-mine", tile.x, tile.y);
    entity.getComponent(CommandComponent).issueCommand("deploy", { deployed: true });
    run(40);
    expect(mineOf(entity).unpacked).toBe(true);
    scene.selectionSystem.clearSelection();
    scene.selectionSystem.selectEntity(entity);
    frames();
    return { entity, site };
}

test("closed with a second press; what it brings goes to the base, and the pit grows over on the map and in the picture", async () => {
    const ends = [];
    for (let match = 0; match < 2; match++) {
        const { entity, site } = await play();
        const stock = getFactionResources(scene.match, "factionA");
        expect(buttonOf("mine-close").textContent).toBe("Close the mine");
        expect(buttonOf("mine-close-note").textContent).toMatch(/Brings back .*10 rolled steel, in 60 s/);
        buttonOf("mine-close").click();
        frames();
        expect(mineOf(entity).closingMs).toBe(0);
        buttonOf("mine-close").click();
        frames();
        expect(buttonOf("mine-closing").textContent).toMatch(/taking this mine down: (59|60) s left/);
        expect(buttonOf("mine-close")).toBeNull();
        const before = stock.steel;
        run(61);
        expect(entity.active).toBe(false);
        expect(stock.steel).toBe(before + 10);
        while (site.recovery?.step !== RECOVERY_STEPS.length && scene.world.simTimeMs < 15 * 60000) run(5);
        expect(site.recovery.step).toBe(RECOVERY_STEPS.length);
        const { grid } = scene.terrainRenderer;
        const tiles = tilesOfPit(site);
        for (const { x, y } of tiles) expect(grid.tiles[y * grid.width + x]).toBe(scene.tileMap.getTerrain(x, y));
        expect(tiles.some(({ x, y }) => scene.tileMap.getTerrain(x, y) === TERRAIN.TREES)).toBe(true);
        ends.push([scene.tileMap.hash(), JSON.stringify(site)]);
        scene.exit();
    }
    expect(ends[1]).toEqual(ends[0]);
}, 60000);
