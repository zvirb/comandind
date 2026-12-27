/**
 * Five mining trucks and a refinery in a real match without drawing (U27): they
 * must not jam, though they turn, roll off and brake. `MINUTES=10 COMPARE=1 SEED=3 npx jest GameSceneMining`
 * plays longer, also with vehicles that turn and start at once at their old speed of 22, and writes both incomes.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { MovementComponent, TransformComponent } from "../../ecs/index.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const STEP = 1 / 15;
const T = 48;

let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

/** Loads the trucks brought in, minute by minute. */
async function mine({ seed, minutes, isHeavy }) {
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
    const { world, entityFactory, tileMap } = scene;
    const base = [...world.entities].find((entity) => entity.getComponent(MovementComponent)).getComponent(TransformComponent);
    const isOpen = (x, y, w, h) => {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!tileMap.isPassable(x + i, y + j, "tracked", world)) return false;
        return true;
    };
    // The open ground nearest to the start, for the refinery and the mine 12 tiles apart
    const [bx, by] = [Math.floor(base.x / T), Math.floor(base.y / T)];
    let spot = null;
    for (let r = 4; r < 40 && !spot; r++) {
        for (let y = by - r; y <= by + r && !spot; y++) {
            for (let x = bx - r; x <= bx + r && !spot; x++) if (isOpen(x, y, 20, 7)) spot = { x, y };
        }
    }
    expect(spot).not.toBeNull();
    entityFactory.createBuilding("refinery", (spot.x + 3) * T, (spot.y + 3) * T, "factionA");
    const source = entityFactory.createPlayerUnit("mobile-mine", (spot.x + 17) * T, (spot.y + 3.5) * T, "factionA");
    const store = source.getComponent(MobileMineComponent);
    Object.assign(store, { unpacked: true, state: "unpacked", resourceType: "steel", storeCapacity: 500 });
    source.deployed = true;
    const trucks = [0, 1, 2, 3, 4].map((i) => entityFactory.createPlayerUnit("mine-truck", (spot.x + 7 + i * 1.8) * T, (spot.y + 5.5) * T, "factionA"));
    if (!isHeavy) for (const entity of world.entities) Object.assign(entity.getComponent(MovementComponent) ?? {}, { turnRate: 0, accelTime: 0, brakeTime: 0 });
    if (!isHeavy) for (const truck of trucks) truck.getComponent(MovementComponent).speed = 22 * gameData.rules.unitSpeedScale;
    const trips = [];
    let was = trucks.map(() => 0);
    for (let minute = 0; minute < minutes; minute++) {
        let loads = 0;
        for (let i = 0; i < 60 * 15; i++) {
            store.storedAmount = 500;
            for (const truck of trucks) truck.getComponent(FuelComponent).amount = 200; // no stop for diesel: this is about driving
            scene.update(STEP);
            const now = trucks.map((truck) => truck.getComponent(MetalTruckComponent).currentLoad ?? 0);
            now.forEach((load, k) => { if (load < was[k]) loads += was[k] - load; });
            was = now;
        }
        trips.push(loads);
    }
    scene.exit();
    return trips;
}

const sum = (list) => list.reduce((a, b) => a + b, 0);

const minutes = Number(process.env.MINUTES || 3);
const seed = Number(process.env.SEED || 5);

test("five mining trucks keep working, and no minute goes by without a load", async () => {
    const loads = await mine({ seed, minutes, isHeavy: true });
    if (process.env.COMPARE) {
        const before = await mine({ seed, minutes, isHeavy: false });
        process.stderr.write(`map ${seed}: heavy ${sum(loads)} (${loads.join(" ")}), at once ${sum(before)} (${before.join(" ")})\n`);
    }
    expect(Math.min(...loads.slice(1))).toBeGreaterThan(0);
}, 180000);
