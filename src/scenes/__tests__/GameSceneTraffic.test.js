/**
 * Counts stuck units in a real match between computer players (QA27). A short
 * match runs with the tests; `npm run check:traffic` plays the long ones and
 * prints a table (docs/gameplay/traffic-check.md).
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { TrafficCheck, describeFindings, drawTraffic } from "../../dev/trafficCheck.js";
import { TransformComponent } from "../../ecs/index.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const STEP = 1 / 15;
const FACTIONS = ["factionA", "factionB", "factionC"];
/** `TRAFFIC=players:seed:minutes` plays one long match and writes its figures into TRAFFIC_OUT. */
const LONG_MATCH = process.env.TRAFFIC?.split(":").map(Number);

/**
 * Units that got stuck, that did so for 30 seconds or longer, and unit-seconds lost in the short match.
 * All three were 0 on 28 Dec 2026. Any change to the game changes the match, so a few short waits are allowed.
 */
const LIMITS = { times: 3, long: 0, lost: 60 };

let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    // No match ends early because a base falls
    for (const building of gameData.buildings.values()) if (building.health) building.health *= 1000;
});

afterEach(() => {
    if (scene?.world) scene.exit();
});

/** A match in which the computer plays every side. */
async function startMatch(count, seed) {
    const mapData = await createCompetitiveGenerator(count, { seed }).generateMap({ seed });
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
        mapData, seed, playerFaction: FACTIONS[0],
        players: Array.from({ length: count }, (_, i) => (
            { faction: FACTIONS[i % 3], isHuman: i === 0, aiDifficulty: "normal", team: null }
        ))
    });
    const SkirmishAI = scene.skirmishAI.constructor;
    scene.skirmishAI = new SkirmishAI({
        world: scene.world, match: scene.match, commandSystem: scene.commandSystem, baseSystem: scene.base,
        powerSystem: scene.power, transportSystem: scene.transport, supplySystem: scene.supply, tileMap: scene.tileMap,
        stripMines: scene.terrainRenderer?.grid?.stripMines || [], dieselSeeps: scene.terrainRenderer?.grid?.dieselSeeps || [],
        startingPositions: mapData.startingPositions, humanPlayerId: null, seed,
        players: scene.matchPlayers.map((player) => ({ ...player, isHuman: false, type: "normal", aiDifficulty: "normal" })),
        buildOrders: gameData.buildOrders || null, applyStartingBonus: false
    });
}

function play(seconds) {
    const check = new TrafficCheck(scene);
    for (let second = 0; second < seconds; second++) {
        for (let i = 0; i < 15; i++) scene.update(STEP);
        check.look();
    }
    return check.report();
}

if (LONG_MATCH) {
    test("one long match", async () => {
        const [players, seed, minutes] = LONG_MATCH;
        await startMatch(players, seed);
        const report = { players, seed, minutes, ...play(minutes * 60) };
        const name = path.join(process.env.TRAFFIC_OUT, `match-${players}-players-seed-${seed}`);
        fs.writeFileSync(`${name}.json`, JSON.stringify(report, null, 1));
        fs.writeFileSync(`${name}.svg`, drawTraffic(scene, report));
    }, 1800000);
} else {
    // Whoever makes traffic better lowers these limits; raise one only with the reason in the pull request
    test("a short match between four computer players stays within its limits", async () => {
        await startMatch(4, 4);
        const { times, long, lost, stuck, movingSeconds } = play(4 * 60);
        expect(movingSeconds).toBeGreaterThan(1000); // units did drive about
        const isWithin = times <= LIMITS.times && long <= LIMITS.long && lost <= LIMITS.lost;
        expect(isWithin ? [] : describeFindings(stuck)).toEqual([]); // so that a failure names the units
    }, 120000);

    test("a unit that is walled in is found and named", async () => {
        await startMatch(2, 3);
        scene.skirmishAI = null;
        const tank = scene.entityFactory.createPlayerUnit("main-tank", ...openGround(), scene.playerId);
        const { x, y } = tank.getComponent(TransformComponent);
        const [tx, ty] = [Math.floor(x / 48), Math.floor(y / 48)];
        // The order comes first: into a place it can't leave it would get no route at all
        scene.commandSystem.enqueue("move", { entityIds: [tank.id], x: x + 10 * 48, y }, { tick: scene.world.tick + 1, playerId: scene.playerId });
        for (let i = 0; i < 5; i++) scene.update(STEP);
        let id = 990000;
        for (let d = -2; d <= 2; d++) {
            for (const [dx, dy] of [[d, -2], [d, 2], [-2, d], [2, d]]) scene.tileMap.setBuildingOccupancy(id++, tx + dx, ty + dy, 1, 1);
        }
        scene.pathfindingSystem.groundChanged({ x0: tx - 2, y0: ty - 2, x1: tx + 2, y1: ty + 2 });
        const report = play(20);
        const found = describeFindings([...report.stuck, ...report.noWay, ...report.gaveUp]);
        expect(found.join("\n")).toMatch(new RegExp(`main-tank ${tank.id} of ${scene.playerId} at tile`));
    }, 60000);
}

/** The middle of 13 by 13 open tiles near the middle of the map, in pixels. */
function openGround() {
    const layer = scene.pathfindingSystem.nav.layer("tracked", 1);
    for (let y = 100; y < scene.tileMap.height - 20; y++) {
        for (let x = 100; x < scene.tileMap.width - 20; x++) {
            let isOpen = true;
            for (let i = 0; i < 169 && isOpen; i++) isOpen = layer.fits(x - 6 + (i % 13), y - 6 + Math.floor(i / 13));
            if (isOpen) return [(x + 0.5) * 48, (y + 0.5) * 48];
        }
    }
    throw new Error("no open ground on this map");
}
