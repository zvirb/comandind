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

    test("spawnSkirmishCivilianAssets and EntityFactory attach AtlasSprites on STANDING_LAYER with footprints and facing 0, surviving SaveLoad", async () => {
        const { AtlasSprite } = await import("../../rendering/AtlasSprite.js");
        const { STANDING_LAYER } = await import("../../rendering/StandingLayerSystem.js");
        const { SpriteComponent } = await import("../../ecs/Component.js");
        const { EntityFactory } = await import("../../ecs/EntityFactory.js");
        const { serializeMatch, deserializeMatch } = await import("../../core/SaveLoad.js");

        const makeAtlas = (ids) => {
            const set = new Set(ids);
            return {
                getSpriteConfig: (id) => (set.has(id) ? { facings: id === "n-civilian" ? 16 : 8 } : null),
                createAnimatedSprite: (id) => {
                    if (!set.has(id)) return null;
                    const facings = id === "n-civilian" ? 16 : 8;
                    const animName = id === "n-civilian" ? "idle" : "lit";
                    const texMap = new Map();
                    const frames = Array.from({ length: facings }, (_, i) => {
                        texMap.set(i, PIXI.Texture.EMPTY);
                        return [i];
                    });
                    return new AtlasSprite(
                        { size: [48, 48], anchor: [0.5, 0.72], facings, animations: { [animName]: { frames, fps: 4, loop: true } } },
                        texMap,
                        { animation: animName }
                    );
                }
            };
        };

        const world = new World();
        const tileMap = new TileMap({ width: 64, height: 64, tileSize: 48 });
        const atlas = makeAtlas(["n-1950-village-hall", "n-civilian"]);
        const factory = new EntityFactory(world, gameData, atlas);

        const towns = [{
            id: "town-1",
            x: 32,
            y: 32,
            buildingIds: [],
            layout: {
                buildings: [{ buildingType: "n-1950-village-hall", role: "town-hall", x: 32, y: 32, w: 2, h: 2, health: 400 }]
            }
        }];
        const res = spawnSkirmishCivilianAssets({ world, tileMap, entityFactory: factory, towns });
        expect(res.townBuildingIds).toHaveLength(1);
        const bEnt = world.getEntityById(res.townBuildingIds[0]);
        const bComp = bEnt.getComponent(BuildingComponent);
        const bSprite = bEnt.getComponent(SpriteComponent);
        expect(bComp.footprintWidth).toBe(96);
        expect(bComp.footprintHeight).toBe(96);
        expect(bSprite.layer).toBe(STANDING_LAYER);
        expect(bSprite.texture).toBeInstanceOf(AtlasSprite);
        expect(bSprite.texture.facing).toBe(0);

        const civ = factory.createUnit("civilian", 100, 100, NEUTRAL_FACTION);
        expect(civ.getComponent(SpriteComponent).texture).toBeInstanceOf(AtlasSprite);

        const json = serializeMatch({ world, tileMap });
        const world2 = new World();
        deserializeMatch(json, { world: world2 });
        const factory2 = new EntityFactory(world2, gameData, atlas);
        for (const e of world2.entities) {
            if (e.hasComponent(BuildingComponent)) {
                factory2.addSprite(e);
                expect(e.getComponent(SpriteComponent).texture).toBeInstanceOf(AtlasSprite);
                expect(e.getComponent(SpriteComponent).layer).toBe(STANDING_LAYER);
                expect(e.getComponent(SpriteComponent).texture.facing).toBe(0);
            }
        }
    });
});

describe("Civilian player spawn and build confinement", () => {
    test("founds at a start slot, then only builds near own buildings", async () => {
        const { spawnCivilianPlayerStart, placeCivilianPlayerBuilding } = await import("../skirmishCivilians.js");
        const world = new World();
        const tileMap = new TileMap({ width: 64, height: 64 });
        const match = {};
        const player = { id: "player2", faction: "civilian", team: "2", colorIndex: 1 };
        const start = spawnCivilianPlayerStart({ world, tileMap, match, player, startPosition: { x: 20, y: 20 } });
        expect(start.ok).toBe(true);
        expect(match.civilianPlayers.player2.spawnPoint).toEqual({ x: 20, y: 20 });

        const near = placeCivilianPlayerBuilding({ world, tileMap, match, playerId: "player2", buildingType: "home", tx: 25, ty: 20 });
        expect(near.ok).toBe(true);
        const far = placeCivilianPlayerBuilding({ world, tileMap, match, playerId: "player2", buildingType: "home", tx: 50, ty: 50 });
        expect(far.ok).toBe(false);
        expect(far.reason).toBe("too-far-from-base");
        // Another civilian without a spawn point cannot build at all
        const none = placeCivilianPlayerBuilding({ world, tileMap, match, playerId: "player9", buildingType: "home", tx: 25, ty: 25 });
        expect(none.reason).toBe("no-spawn-point");
    });
});
