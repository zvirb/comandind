/**
 * Gate tests for GM19: Several players can choose the same faction.
 *
 * Exercises real `GameScene` matches without drawing:
 * 1. Human (`player1`) vs Brutal AI (`player2`) both on `factionA`.
 * 2. Easy AI (`player2`) and Brutal AI (`player3`) sharing `factionB`.
 * 3. Same-faction teammates vs same-faction enemies (`TargetGrid` & `areEnemies`).
 * 4. 8 players with `RANDOM_FACTION_ID` and same-seed determinism.
 * 5. Legacy faction-keyed save migration and mirror-match save/load round-trip.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { COMMAND_TYPES, createCommand } from "../../core/CommandSystem.js";
import {
    AIComponent,
    BuildingComponent,
    Entity,
    HealthComponent,
    UnitComponent
} from "../../ecs/index.js";
import { TargetGrid } from "../../ecs/combat/TargetGrid.js";
import { areEnemies, sideOf } from "../../ecs/combat/targeting.js";
import { isOwnSelectable } from "../../ecs/selectionMath.js";
import { parseColor } from "../../data/gameData.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { TEAM_COLORS } from "../../theme/colors.js";
import {
    RANDOM_FACTION_ID,
    buildMatchLaunchParams,
    createDefaultSkirmishSetup
} from "../../ui/skirmishSetupModel.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});
const STEP = 1 / 15;

let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

afterEach(() => {
    if (scene?.world) scene.exit();
    scene = null;
});

function createScene(manager = { change: jest.fn(() => Promise.resolve()) }) {
    const stage = new PIXI.Container();
    return {
        manager,
        scene: new GameScene(manager, {
            application: {
                stage,
                view: document.createElement("canvas"),
                renderer: { render: jest.fn() },
                layers: { terrain: new PIXI.Container() },
                addToLayer: jest.fn()
            },
            camera: new Camera(stage, 1280, 720),
            inputHandler: {
                on: jest.fn(),
                off: jest.fn(),
                isAlive: () => true,
                getMousePosition: () => ({ x: 0, y: 0 })
            },
            gameData,
            textureAtlasManager: null
        })
    };
}

function unitsOf(world, sideId) {
    return [...world.entities].filter((e) => {
        if (!e.active || e.destroyed) return false;
        const u = e.getComponent(UnitComponent);
        return u && sideOf(e) === sideId;
    });
}

function buildingsOf(world, sideId) {
    return [...world.entities].filter((e) => {
        if (!e.active || e.destroyed) return false;
        const b = e.getComponent(BuildingComponent);
        return b && sideOf(e) === sideId;
    });
}

function killSide(world, sideId) {
    for (const entity of [...world.entities]) {
        if (!entity.active || entity.destroyed) continue;
        if (sideOf(entity) !== sideId) continue;
        const hp = entity.getComponent(HealthComponent);
        if (hp) hp.takeDamage(Infinity);
        else entity.active = false;
    }
}

function stepSeconds(targetScene, seconds) {
    const ticks = Math.round(seconds * 15);
    for (let i = 0; i < ticks; i++) targetScene.update(STEP);
}

test("human vs own faction at Brutal: separate sides, colours, stocks, AI control, and building", async () => {
    const seed = 101;
    const mapData = await createCompetitiveGenerator(2, { seed }).generateMap({ seed });
    scene = createScene().scene;
    scene.enter({
        mapData,
        seed,
        playerId: "player1",
        playerFaction: "factionA",
        players: [
            { id: "player1", slot: 0, faction: "factionA", isHuman: true, type: "human", colorIndex: 0, team: "1" },
            { id: "player2", slot: 1, faction: "factionA", isHuman: false, type: "brutal", aiDifficulty: "brutal", colorIndex: 1, team: "2" }
        ]
    });

    expect(scene.playerId).toBe("player1");
    expect(scene.playerFaction).toBe("factionA");
    expect(scene.skirmishAI.controllers).toHaveLength(1);
    expect(scene.skirmishAI.controllers[0].playerId).toBe("player2");
    expect(scene.skirmishAI.controllers[0].faction).toBe("factionA");
    expect(scene.skirmishAI.controllers[0].difficulty.id).toBe("brutal");

    const p1Units = unitsOf(scene.world, "player1");
    const p2Units = unitsOf(scene.world, "player2");
    expect(p1Units.length).toBeGreaterThanOrEqual(3);
    expect(p2Units.length).toBeGreaterThanOrEqual(3);

    for (const e of p1Units) {
        const u = e.getComponent(UnitComponent);
        expect(u.faction).toBe("factionA");
        expect(u.playerId).toBe("player1");
        expect(u.colorIndex).toBe(0);
        expect(u.playerControlled).toBe(true);
        expect(e.hasComponent(AIComponent)).toBe(false);
        expect(isOwnSelectable(e, "player1")).toBe(true);
        expect(isOwnSelectable(e, "player2")).toBe(false);
    }

    for (const e of p2Units) {
        const u = e.getComponent(UnitComponent);
        expect(u.faction).toBe("factionA");
        expect(u.playerId).toBe("player2");
        expect(u.colorIndex).toBe(1);
        expect(u.playerControlled).toBeFalsy();
        expect(isOwnSelectable(e, "player1")).toBe(false);
        expect(isOwnSelectable(e, "player2")).toBe(true);
    }

    expect(areEnemies(p1Units[0], p2Units[0])).toBe(true);
    expect(parseColor(TEAM_COLORS[0].base)).not.toBe(parseColor(TEAM_COLORS[1].base));

    // Separate resource pools: Brutal starting bonus applies ONLY to player2.
    expect(scene.match.resources.player2.steel).toBeGreaterThan(scene.match.resources.player1.steel);
    expect(scene.match.resources.player2.concrete).toBeGreaterThan(scene.match.resources.player1.concrete);
    expect(scene.match.resources.player2.food).toBeGreaterThan(scene.match.resources.player1.food);
    expect(scene.match.resources.player2["dirty-energy"]).toBeGreaterThan(scene.match.resources.player1["dirty-energy"]);

    // Step 45 seconds: Brutal AI unpacks HQ/mine and starts constructing while human stays untouched.
    const p1Before = scene.match.resources.player1.steel;
    stepSeconds(scene, 45);
    expect(buildingsOf(scene.world, "player2").length).toBeGreaterThanOrEqual(1);
    expect(buildingsOf(scene.world, "player1").length).toBe(0);
    expect(scene.match.resources.player1.steel).toBe(p1Before);
}, 120000);

test("Easy and Brutal sharing factionB run as separate sides and beating one does not beat the other", async () => {
    const seed = 202;
    const mapData = await createCompetitiveGenerator(4, { seed }).generateMap({ seed });
    const { scene: s, manager } = createScene();
    scene = s;
    scene.enter({
        mapData,
        seed,
        playerId: "player1",
        playerFaction: "factionA",
        winCondition: "destroy-all",
        players: [
            { id: "player1", slot: 0, faction: "factionA", isHuman: true, type: "human", colorIndex: 0, team: "1" },
            { id: "player2", slot: 1, faction: "factionB", isHuman: false, type: "easy", aiDifficulty: "easy", colorIndex: 1, team: "2" },
            { id: "player3", slot: 2, faction: "factionB", isHuman: false, type: "brutal", aiDifficulty: "brutal", colorIndex: 2, team: "3" }
        ]
    });

    const controllers = scene.skirmishAI.controllers;
    expect(controllers).toHaveLength(2);
    expect(controllers.map((c) => ({ playerId: c.playerId, faction: c.faction, difficulty: c.difficulty.id }))).toEqual([
        { playerId: "player2", faction: "factionB", difficulty: "easy" },
        { playerId: "player3", faction: "factionB", difficulty: "brutal" }
    ]);

    // Brutal player3 starts with higher stock than Easy player2 despite sharing factionB.
    expect(scene.match.resources.player3.steel).toBeGreaterThan(scene.match.resources.player2.steel);
    expect(unitsOf(scene.world, "player2").length).toBeGreaterThanOrEqual(3);
    expect(unitsOf(scene.world, "player3").length).toBeGreaterThanOrEqual(3);

    stepSeconds(scene, 45);
    expect(buildingsOf(scene.world, "player2").length).toBeGreaterThanOrEqual(1);
    expect(buildingsOf(scene.world, "player3").length).toBeGreaterThanOrEqual(1);

    // Eliminating player2 leaves player3 alive and the match continues.
    killSide(scene.world, "player2");
    stepSeconds(scene, 1);
    expect(scene.ending).toBe(false);
    expect(unitsOf(scene.world, "player3").length + buildingsOf(scene.world, "player3").length).toBeGreaterThan(0);

    // Eliminating player3 finishes the match as a win for player1.
    killSide(scene.world, "player3");
    stepSeconds(scene, 1);
    expect(scene.ending).toBe(true);
    expect(manager.change).toHaveBeenCalled();
    const [, endParams] = manager.change.mock.calls[0];
    expect(endParams.outcome).toBe("won");
    expect(endParams.winner).toBe("player1");
}, 120000);

test("teams decide hostility between same-faction players in areEnemies and TargetGrid", async () => {
    const seed = 303;
    const mapData = await createCompetitiveGenerator(4, { seed }).generateMap({ seed });
    scene = createScene().scene;
    scene.enter({
        mapData,
        seed,
        playerId: "player1",
        playerFaction: "factionA",
        players: [
            { id: "player1", slot: 0, faction: "factionA", isHuman: true, type: "human", colorIndex: 0, team: "1" },
            { id: "player2", slot: 1, faction: "factionA", isHuman: false, type: "easy", aiDifficulty: "easy", colorIndex: 1, team: "1" },
            { id: "player3", slot: 2, faction: "factionA", isHuman: false, type: "easy", aiDifficulty: "easy", colorIndex: 2, team: "2" }
        ]
    });

    const a = scene.entityFactory.createUnit("main-tank", 500, 500, "player1");
    const ally = scene.entityFactory.createUnit("main-tank", 540, 500, "player2");
    const enemy = scene.entityFactory.createUnit("main-tank", 600, 500, "player3");

    expect(areEnemies(a, ally)).toBe(false);
    expect(areEnemies(a, enemy)).toBe(true);
    expect(areEnemies(ally, enemy)).toBe(true);

    const grid = new TargetGrid(scene.world.entities);
    expect(grid.bestEnemy("player1", 500, 500, 80)).toBeNull();
    expect(grid.bestEnemy("player1", 500, 500, 200)?.id).toBe(enemy.id);
});

test("8 players with random factions are deterministic for the same seed", async () => {
    const setup = createDefaultSkirmishSetup({ seed: 424242 });
    for (let i = 0; i < 8; i++) {
        setup.slots[i].type = i === 0 ? "human" : "easy";
        setup.slots[i].faction = RANDOM_FACTION_ID;
        setup.slots[i].colorIndex = i;
        setup.slots[i].team = String(i + 1);
    }

    const launchA = buildMatchLaunchParams(setup);
    const launchB = buildMatchLaunchParams(setup);
    expect(launchA.players).toHaveLength(8);
    expect(new Set(launchA.players.map((p) => p.id)).size).toBe(8);
    expect(new Set(launchA.players.map((p) => p.colorIndex)).size).toBe(8);
    expect(new Set(launchA.players.map((p) => p.faction)).size).toBeLessThanOrEqual(3);
    expect(launchA.players).toEqual(launchB.players);

    const snapshot = async () => {
        Entity.nextId = 1;
        const mapData = await createCompetitiveGenerator(8, { seed: launchA.seed }).generateMap({ seed: launchA.seed });
        const s = createScene().scene;
        s.enter({ ...launchA, mapData });
        stepSeconds(s, 5);
        const state = {
            tick: s.world.tick,
            resources: JSON.parse(JSON.stringify(s.match.resources)),
            entities: [...s.world.entities]
                .filter((e) => e.active && sideOf(e))
                .map((e) => {
                    const t = e.getComponent("TransformComponent");
                    const u = e.getComponent(UnitComponent);
                    const b = e.getComponent(BuildingComponent);
                    return {
                        id: e.id,
                        side: sideOf(e),
                        faction: u?.faction ?? b?.faction,
                        x: Math.round(t.x * 100),
                        y: Math.round(t.y * 100)
                    };
                })
                .sort((x, y) => x.id - y.id)
        };
        s.exit();
        return state;
    };

    const runA = await snapshot();
    const runB = await snapshot();
    expect(runA).toEqual(runB);
}, 120000);

test("legacy faction-keyed save migrates to player ids and mirror-match save/load round-trips", async () => {
    const seed = 505;
    const mapData = await createCompetitiveGenerator(2, { seed }).generateMap({ seed });
    scene = createScene().scene;
    scene.enter({
        mapData,
        seed,
        playerId: "player1",
        playerFaction: "factionA",
        players: [
            { id: "player1", slot: 0, faction: "factionA", isHuman: true, type: "human", colorIndex: 0, team: "1" },
            { id: "player2", slot: 1, faction: "factionA", isHuman: false, type: "brutal", aiDifficulty: "brutal", colorIndex: 1, team: "2" }
        ]
    });

    const tank = scene.entityFactory.createUnit("main-tank", 400, 400, "player2");
    scene.match.resources.player1.steel = 1234;
    scene.match.resources.player2.steel = 5678;
    const savedMirror = scene.saveMatch();
    scene.exit();

    // Round-trip mirror-faction save.
    scene = createScene().scene;
    scene.enter({ savedMatch: savedMirror });
    expect(scene.playerId).toBe("player1");
    expect(scene.match.resources.player1.steel).toBe(1234);
    expect(scene.match.resources.player2.steel).toBe(5678);
    expect(scene.skirmishAI.controllers).toHaveLength(1);
    expect(scene.skirmishAI.controllers[0].playerId).toBe("player2");
    expect(scene.skirmishAI.controllers[0].difficulty.id).toBe("brutal");
    const restoredTank = scene.world.getEntityById(tank.id);
    expect(sideOf(restoredTank)).toBe("player2");
    expect(restoredTank.getComponent(UnitComponent).faction).toBe("factionA");
    expect(restoredTank.getComponent(UnitComponent).colorIndex).toBe(1);
    scene.exit();

    // Build a pre-GM19 faction-keyed save from a classic factionA vs factionB match.
    scene = createScene().scene;
    scene.enter({
        mapData,
        seed,
        playerFaction: "factionA",
        players: [
            { faction: "factionA", isHuman: true },
            { faction: "factionB", isHuman: false, aiDifficulty: "normal" }
        ]
    });
    const legacyRaw = JSON.parse(scene.saveMatch());
    scene.exit();

    // Strip playerId and rewrite keys back to raw faction ids.
    const mapLegacy = { player1: "factionA", player2: "factionB" };
    for (const key of ["resources", "credits", "emissions", "surrendered", "bases", "construction", "upgrades", "lineOrders"]) {
        const src = legacyRaw.match?.[key];
        if (!src || typeof src !== "object") continue;
        const out = {};
        for (const [k, v] of Object.entries(src)) {
            out[mapLegacy[k] ?? k] = v;
        }
        legacyRaw.match[key] = out;
    }
    legacyRaw.match.resources.factionA.steel = 777;
    legacyRaw.match.resources.factionB.steel = 888;
    for (const e of legacyRaw.world.entities || []) {
        if (e.components?.UnitComponent) {
            delete e.components.UnitComponent.playerId;
            delete e.components.UnitComponent.colorIndex;
            delete e.components.UnitComponent.team;
        }
        if (e.components?.BuildingComponent) {
            delete e.components.BuildingComponent.playerId;
            delete e.components.BuildingComponent.colorIndex;
            delete e.components.BuildingComponent.team;
        }
    }
    legacyRaw.commandQueue = [
        createCommand(COMMAND_TYPES.STOP, { entityIds: [1] }, {
            tick: (legacyRaw.world.tick || 0) + 5,
            playerId: "factionA",
            seq: 0
        })
    ];
    delete legacyRaw.meta.params.playerId;
    legacyRaw.meta.params.players = [
        { faction: "factionA", isHuman: true },
        { faction: "factionB", isHuman: false, aiDifficulty: "normal" }
    ];

    legacyRaw.version = 1;
    delete legacyRaw.envelope;
    scene = createScene().scene;
    scene.enter({ savedMatch: JSON.stringify(legacyRaw) });
    expect(scene.match.resources.player1.steel).toBe(777);
    expect(scene.match.resources.player2.steel).toBe(888);
    expect(unitsOf(scene.world, "player1").length).toBeGreaterThanOrEqual(3);
    expect(unitsOf(scene.world, "player2").length).toBeGreaterThanOrEqual(3);
    expect(scene.commandSystem.queue.pending[0]?.playerId).toBe("player1");
}, 120000);
