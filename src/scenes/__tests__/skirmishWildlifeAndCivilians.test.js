/** @jest-environment jsdom */
import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent } from "../../ecs/Component.js";
import { AnimalComponent } from "../../ecs/ResourceComponents.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameScene } from "../GameScene.js";
import { placeRuralCivilianAssets, spawnSkirmishCivilianAssets } from "../skirmishCivilians.js";
import { TileMap } from "../../map/TileMap.js";
import { World } from "../../ecs/World.js";

describe("Skirmish maps: more wild animals and visible civilian assets", () => {
    let gameData;
    let mapData;
    let scene;

    beforeAll(async () => {
        const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
        global.ImageData ??= pixels.constructor;
        const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
        gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
        gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
        mapData = await createCompetitiveGenerator(2, { seed: 42 }).generateMap({ seed: 42 });
    }, 30000);

    afterEach(() => scene?.exit());

    test("map generator creates extra neutral roamingHerds while keeping HM05 fair wildHerds", () => {
        expect(mapData.wildHerds.length).toBe(2);
        expect(Array.isArray(mapData.roamingHerds)).toBe(true);
        expect(mapData.roamingHerds.length).toBeGreaterThanOrEqual(4);
        expect(mapData.wildHerds.every((h) => h.animalCount >= 6)).toBe(true);
        expect(mapData.roamingHerds.every((h) => h.ownerPlayerId === null && h.animalCount >= 6)).toBe(true);
        expect(mapData.validation.overall.valid).toBe(true);
    });

    test("placeRuralCivilianAssets and spawnSkirmishCivilianAssets populate neutral buildings without overlapping starts", () => {
        const world = new World();
        const tileMap = new TileMap({ width: 96, height: 96, tileSize: 48 });
        const starts = [{ x: 12, y: 12 }, { x: 84, y: 84 }];
        const rural = placeRuralCivilianAssets({
            tileMap,
            towns: [{ id: "town-1", x: 48, y: 48 }],
            startPositions: starts,
            climate: "temperate",
            seed: 99,
            hasSea: true
        });
        expect(rural.length).toBeGreaterThanOrEqual(4);

        const towns = [{
            id: "town-1",
            x: 48,
            y: 48,
            buildingIds: [],
            layout: {
                buildings: [{ buildingType: "n-1950-village-hall", role: "town-hall", x: 48, y: 48, w: 2, h: 2, health: 400 }]
            }
        }];
        const res = spawnSkirmishCivilianAssets({ world, tileMap, towns, ruralAssets: rural, startPositions: starts });
        expect(res.townBuildingIds).toHaveLength(1);
        expect(res.ruralBuildingIds.length).toBe(rural.length);
        expect(towns[0].buildingIds).toEqual(res.townBuildingIds);
    });

    test("real GameScene skirmish spawns abundant wild animals and visible neutral civilian buildings deterministically", () => {
        const runEnter = () => {
            const stage = new PIXI.Container();
            scene = new GameScene({}, {
                application: { stage, view: document.createElement("canvas"), renderer: { render: jest.fn() }, layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn() },
                camera: new Camera(stage, 800, 600),
                inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
                gameData,
                textureAtlasManager: null
            });
            scene.enter({ mapData, seed: 42, players: [{ faction: "factionA" }, { faction: "factionB" }], playerFaction: "factionA" });
            const animals = scene.world.getEntitiesWith(AnimalComponent).length;
            const civBuildings = scene.world.getEntitiesWith(BuildingComponent)
                .filter((e) => e.getComponent(BuildingComponent).faction === NEUTRAL_FACTION && e.getComponent(BuildingComponent).isCivilian)
                .length;
            scene.exit();
            return { animals, civBuildings };
        };

        const run1 = runEnter();
        const run2 = runEnter();
        expect(run1).toEqual(run2);
        expect(run1.animals).toBeGreaterThanOrEqual(24);
        expect(run1.civBuildings).toBeGreaterThanOrEqual(20);
    });
});
