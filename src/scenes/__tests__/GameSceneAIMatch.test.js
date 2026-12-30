/**
 * A computer player in a real match without drawing (AI18): it builds, trains and
 * attacks by itself, and beats a player who does nothing (AI42). One map is played here; more with
 * `AI_SEEDS=1,2,3,4,5 npx jest GameSceneAIMatch`.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { resolveForFaction } from "../../data/gameData.js";
import { BuildingComponent, FuelComponent, UnitComponent } from "../../ecs/index.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const STEP = 1 / 15;
const MILESTONE_SECONDS = 600;
const LIMIT_SECONDS = 900;
const BEATEN_SECONDS = 720;
const MAX_STRANDED_SECONDS = 150; // Covers a ~200-tile supply-truck transit across a 256x256 map (~141s) while catching stalled fuel rescues
const FACTIONS = ["factionA", "factionB", "factionC"];
const SEEDS = (process.env.AI_SEEDS || "5").split(",").map(Number);

let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

afterEach(() => {
    if (scene?.world) scene.exit();
});

async function startMatch(seed, faction, human) {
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
    scene.enter({
        mapData, seed, playerFaction: human,
        players: [{ faction: human, isHuman: true }, { faction, isHuman: false, aiDifficulty: "normal" }]
    });
}

test.each(SEEDS)("map %i: the computer player builds, attacks within 10 minutes, beats an idle player within 12, and keeps vehicles fuelled for 15 minutes", async (seed) => {
    const faction = FACTIONS[(seed + 2) % 3];
    await startMatch(seed, faction, FACTIONS[(seed + 3) % 3]);
    const orders = jest.spyOn(scene.commandSystem, "enqueue");
    const count = () => {
        const counts = { fighting: 0, supplyTrucks: 0 };
        const strandedIds = new Set();
        for (const entity of scene.world.entities) {
            if (!entity.active || entity.destroyed) continue;
            const building = entity.getComponent(BuildingComponent);
            const unit = entity.getComponent(UnitComponent);
            if (building?.faction === faction) counts[building.buildingType] = (counts[building.buildingType] || 0) + 1;
            if (unit?.faction === faction) {
                if (gameData.units.get(unit.unitType)?.weapon) counts.fighting++;
                if (unit.unitType === "supply-truck") counts.supplyTrucks++;
                if (entity.getComponent(FuelComponent)?.stranded) strandedIds.add(entity.id);
            }
        }
        return { counts, strandedIds };
    };
    const aiPlayerId = scene.skirmishAI.controllers[0].playerId;
    const attacks = () => orders.mock.calls.filter(([type, , by]) => type === "attack" && by.playerId === aiPlayerId);

    // The match goes on after the idle player has lost, for the fuel
    let isBeaten = false;
    let beatenAt = Infinity;
    scene.endMatch = (outcome) => { isBeaten = outcome === "lost"; };

    const factoryId = resolveForFaction("factory", "buildings", faction, gameData.buildings) || "factory";
    let milestoneCounts = null;
    const strandedSeconds = new Map();
    let maxStrandedSeconds = 0;

    for (let seconds = 1; seconds <= LIMIT_SECONDS; seconds++) {
        for (let i = 0; i < 15; i++) scene.update(STEP);
        if (isBeaten) beatenAt = Math.min(beatenAt, seconds);
        const { counts, strandedIds } = count();
        if (!milestoneCounts && seconds <= MILESTONE_SECONDS && counts[factoryId] && counts.fighting >= 8 && attacks().length > 0) {
            milestoneCounts = counts;
        }
        for (const [id] of strandedSeconds) {
            if (!strandedIds.has(id) || counts.supplyTrucks === 0) strandedSeconds.delete(id);
        }
        if (counts.supplyTrucks > 0) {
            for (const id of strandedIds) {
                const next = (strandedSeconds.get(id) || 0) + 1;
                strandedSeconds.set(id, next);
                if (next > maxStrandedSeconds) maxStrandedSeconds = next;
            }
        }
    }

    expect(milestoneCounts).not.toBeNull();
    expect(milestoneCounts[factoryId]).toBe(1);
    expect(milestoneCounts.fighting).toBeGreaterThanOrEqual(8);
    expect(attacks().length).toBeGreaterThan(0);
    const barracksId = resolveForFaction("barracks", "buildings", faction, gameData.buildings) || "barracks";
    const refineryId = resolveForFaction("refinery", "buildings", faction, gameData.buildings) || "refinery";
    expect(milestoneCounts).toMatchObject({ [barracksId]: 1, [refineryId]: 1 }); // none of them twice
    expect(beatenAt).toBeLessThanOrEqual(BEATEN_SECONDS);
    expect(maxStrandedSeconds).toBeLessThanOrEqual(MAX_STRANDED_SECONDS);
}, 240000);
