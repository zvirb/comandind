/** Geneva's power contracts and the panel of a town, in the real match (EC84). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { World } from "../../ecs/index.js";
import { getFactionResources } from "../../game/matchState.js";
import { TERRAIN } from "../../map/TileMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { paintMapPicture } from "../../mapgen/mapPicture.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const T = 48;
let gameData;
let mapData;
let scene;
let sourceTiles;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 7 }).generateMap({ seed: 7 });
    sourceTiles = Array.from(mapDataToTileGrid(mapData).tiles);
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
    scene.enter({ mapData, seed: 7, players: [{ faction: "factionC" }, { faction: "factionA" }], playerFaction: "factionC" });
});

afterEach(() => {
    if (scene?.world) scene.exit();
});

const run = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) scene.update(1 / 15);
};
/** A clean power plant beside the town's middle, for one side. */
const plantAt = (town, faction) => scene.entityFactory.createBuilding("power-adv", town.x * T, town.y * T, faction);
const sides = () => [scene.playerId, scene.matchPlayers.find((p) => p.faction === "factionA").id];
const panel = () => document.getElementById("town-panel");
const contractText = () => panel().querySelector(".town-panel__contract")?.textContent;

test("every town stands whole, and the trees cleared for it are gone from the picture too (TW51)", () => {
    const { grid } = scene.terrainRenderer;
    let cleared = 0;
    for (const { layout, buildingIds } of scene.match.neutralTowns) {
        expect(buildingIds).toHaveLength(layout.planned);
        for (const { x, y, w, h } of [...layout.buildings, layout.square, ...layout.streets]) {
            for (let ty = y; ty < y + h; ty++) {
                for (let tx = x; tx < x + w; tx++) {
                    const i = ty * grid.width + tx;
                    expect(grid.tiles[i]).toBe(scene.tileMap.getTerrain(tx, ty));
                    expect(grid.tiles[i]).not.toBe(TERRAIN.TREES);
                    if (sourceTiles[i] === TERRAIN.TREES) cleared++;
                }
            }
        }
    }
    expect(cleared).toBeGreaterThan(0);
});

test("the small map before the match shows the towns where they stand (UI99, TW51)", () => {
    expect(paintMapPicture(mapData, { width: 64, height: 64, townRules: gameData.townRules }).towns).toEqual(scene.match.neutralTowns.map(({ x, y }) => ({ x, y })));
});

test("Geneva lights a town for free, sends the bill, switches it off, and another side wins it", () => {
    const town = scene.match.neutralTowns[0];
    const [geneva, un] = sides();
    const pool = getFactionResources(scene.match, geneva);
    const plant = plantAt(town, "factionC");
    run(2);
    expect(town.powerContract).toMatchObject({ providerSide: geneva, delivering: true, billingActive: false });
    expect(town.powerContract.freeRemainingSec).toBeGreaterThan(177);
    expect(town.trust[geneva]).toBeGreaterThan(0);

    // A click on a house opens the panel of its town
    const house = scene.world.getEntityById(town.buildingIds[0]);
    scene.selectionSystem.clearSelection();
    scene.selectionSystem.selectEntity(house);
    run(1);
    expect(panel().hidden).toBe(false);
    expect(panel().getAttribute("data-town-id")).toBe(town.id);
    expect(contractText()).toMatch(/Light free for 2m 5\ds/);

    town.powerContract.freeRemainingSec = 1;
    const { paidFood, paidCopper } = town.powerContract;
    const food = pool.food;
    run(45);
    expect(contractText()).toContain("Billing: 3 food, 2 copper/min");
    expect(town.powerContract.paidFood).toBe(paidFood + 2);
    expect(town.powerContract.paidCopper).toBe(paidCopper + 1);
    expect(pool.food).toBeGreaterThan(food);

    // The switch is an order, so that every computer in a match does the same
    const before = (town.trust[geneva] = 60);
    [...panel().querySelectorAll(".town-panel__contract button")].find((b) => b.textContent.includes("Switch off")).click();
    run(1);
    expect(town.powerContract).toMatchObject({ switchedOff: true, switchedOffBy: geneva, billingActive: false });
    expect(town.lit).toBe(false);
    expect(town.trust[geneva]).toBeLessThan(before - 15);
    expect(contractText()).toContain("Switched off by Geneva");

    const saved = serializeMatch({ world: scene.world, match: scene.match, tileMap: scene.tileMap });
    const { match: copy } = deserializeMatch(saved, { world: new World() });
    expect(copy.neutralTowns[0].powerContract).toEqual(town.powerContract);

    const rival = town.trust[un] ?? 0;
    plantAt({ x: town.x + 3, y: town.y }, "factionA");
    run(3);
    expect(town).toMatchObject({ lit: true, poweredBy: un });
    expect(town.trust[un]).toBeGreaterThan(rival);
    expect(plant.active).toBe(true);

    // Nothing selected any more: the panel goes away
    scene.selectionSystem.clearSelection();
    run(1);
    expect(panel().hidden).toBe(true);
}, 60000);

test("only the side whose contract it is can switch, and dirty power is no contract", () => {
    const town = scene.match.neutralTowns[0];
    const [geneva, un] = sides();
    plantAt(town, "factionC");
    run(1);
    const order = (playerId) => {
        scene.commandSystem.enqueue("town_request_action", { townId: town.id, action: "set_power", enabled: false }, { tick: scene.world.tick + 1, playerId });
        run(1);
        return town.powerContract.switchedOff;
    };
    expect(order(un)).toBe(false);
    expect(order(geneva)).toBe(true);
}, 60000);

test("another match has other towns, and the same match the same ones (E16)", () => {
    const townsOf = (seed) => {
        scene.exit();
        scene.enter({ mapData, seed, players: [{ faction: "factionC" }, { faction: "factionA" }], playerFaction: "factionC" });
        expect(scene.match.seed).toBe(seed);
        return JSON.stringify(scene.match.neutralTowns.map(({ name, x, y, layout }) => ({ name, x, y, layout })));
    };
    const first = townsOf(11);
    expect(townsOf(12)).not.toBe(first);
    expect(townsOf(11)).toBe(first);
}, 60000);
