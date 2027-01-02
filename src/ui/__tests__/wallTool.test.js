/** Drawing a wall with the mouse: click, click, click, or press and drag. */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { CommandSystem } from "../../core/CommandSystem.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { createMatchState } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { BuildingComponent, TransformComponent } from "../../ecs/Component.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { World } from "../../ecs/World.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { BaseControls } from "../BaseControls.js";
import { MatchTaskController } from "../matchTask.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), new Map());
const gameData = { getBuildingInfo: (id) => buildingDefs.get(id), getUnitInfo: (id) => unitDefs.get(id), getPlaceholderTexture: () => PIXI.Texture.EMPTY, getTileSize: () => T, getFactionColor: () => 0xffffff };

function setUp(stock = { concrete: 200, steel: 200 }) {
    const world = new World();
    const tileMap = new TileMap({ width: 90, height: 40, tileSize: T });
    const match = createMatchState({ startingResources: stock });
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory: new EntityFactory(world, gameData), buildingDefs, unitDefs, rules, power });
    for (const system of [new PathfindingSystem(world, tileMap), power, base]) world.addSystem(system);
    const commandSystem = new CommandSystem({ defaultPlayerId: "factionA" });
    const notices = [];
    const matchTask = new MatchTaskController();
    const controls = new BaseControls({
        application: { addToLayer: jest.fn(), view: null },
        camera: { screenWidth: 800, screenHeight: 600, screenToWorld: (x, y) => ({ x, y }) },
        world, tileMap, base, power, commandSystem, matchTask,
        transport: { lines: new Map(), flows: new Map() },
        selectionSystem: { selectedEntities: new Set(), toolActive: false, clearSelection() {}, selectEntity() {} },
        faction: "factionA", onTrade: jest.fn(), onNotice: (text) => notices.push(text)
    });
    const { width, height } = buildingDefs.get("hq");
    const hq = base.putUp("hq", "factionA", { tx: 2, ty: 10, width, height });
    const run = (ticks = 2) => {
        for (let i = 0; i < ticks; i++) {
            commandSystem.processTick(world.tick + 1, { world, match, buildingDefs, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
            controls.update();
        }
    };
    run();
    const yard = base.yardOf("factionA");
    yard.ready.push("blast-wall");
    yard.readyEntries.push({ itemId: "blast-wall", payer: hq.id, paid: {} });
    controls.beginPlacing("blast-wall", hq.id);
    const at = (tx, ty, button = 0, more = {}) => ({ button, clientX: (tx + 0.5) * T, clientY: (ty + 0.5) * T, preventDefault() {}, stopPropagation() {}, ...more });
    const press = (tx, ty, button, more) => { controls.onMouseMove(at(tx, ty, button, more)); controls.onMouseDown(at(tx, ty, button, more)); };
    const click = (tx, ty, button, more) => { press(tx, ty, button, more); controls.onMouseUp(at(tx, ty, button)); run(); };
    const walls = () => [...world.entities.values()].filter((e) => e.getComponent(BuildingComponent)?.buildingType === "blast-wall")
        .map((e) => { const { x, y } = e.getComponent(TransformComponent); return `${Math.floor(x / T)},${Math.floor(y / T)}`; });
    return { controls, hqId: hq.id, run, at, press, click, walls, notices, matchTask };
}

let game;
afterEach(() => game?.controls.destroy());

test("each click draws the wall on to the pointer, until a right click lets go and ends it", () => {
    game = setUp();
    game.click(10, 10);
    expect(game.walls()).toEqual(["10,10"]);
    expect(game.controls.tool).toBe("place");
    game.controls.onMouseMove(game.at(14, 10));
    expect(game.matchTask.active.stepMouse).toContain("4 pieces (23 concrete, 9 rolled steel)");
    game.click(14, 10);
    expect(game.walls()).toHaveLength(5);
    game.click(14, 13);
    expect(game.walls()).toHaveLength(8);
    expect(game.matchTask.active.showDone).toBe(true);
    game.click(20, 20, 2);
    expect(game.controls.tool).toBeNull();
    expect(game.walls()).toHaveLength(8);
    expect(game.notices).toEqual([]);
});

test("holding the button down from one end to the other builds the same wall", () => {
    game = setUp();
    game.press(10, 10);
    game.controls.onMouseMove(game.at(14, 10));
    game.controls.onMouseUp(game.at(14, 10));
    game.run(4);
    expect(game.walls()).toHaveLength(5);
});

test("a wall that comes back to where it started is finished", () => {
    game = setUp();
    for (const [x, y] of [[10, 10], [13, 10], [13, 13], [10, 13], [10, 10]]) game.click(x, y);
    expect(game.walls()).toHaveLength(12);
    expect(game.controls.tool).toBeNull();
});

test("without the goods nothing is built and the player is told what is short", () => {
    game = setUp({ concrete: 10, steel: 10 });
    game.click(10, 10);
    game.click(14, 10);
    expect(game.walls()).toEqual(["10,10"]);
    expect(game.notices[0]).toMatch(/concrete/);
});

test("a gate turns with the wall it goes into and takes the place of its pieces, and its box locks it", () => {
    game = setUp();
    const { controls } = game;
    game.click(10, 10);
    game.click(10, 17);
    game.click(20, 20, 2);
    const yard = controls.base.yardOf("factionA");
    yard.ready.push("blast-gate");
    yard.readyEntries.push({ itemId: "blast-gate", payer: game.hqId, paid: {} });
    controls.beginPlacing("blast-gate", yard.readyEntries[0].payer);
    controls.onMouseMove(game.at(10, 13));
    expect([controls.ghost.width, controls.ghost.height]).toEqual([1, 3]);
    controls.ghost.rotate();
    controls.onMouseMove(game.at(10, 13));
    expect([controls.ghost.width, controls.ghost.height]).toEqual([3, 1]);
    controls.ghost.rotate();
    game.click(10, 13);
    game.run(4);
    expect(game.walls().sort()).toEqual(["10,10", "10,11", "10,15", "10,16", "10,17"]);
    const gate = [...controls.world.entities.values()].find((e) => e.getComponent(BuildingComponent)?.buildingType === "blast-gate");
    const building = gate.getComponent(BuildingComponent);
    expect([building.footprintWidth / T, building.footprintHeight / T]).toEqual([1, 3]);
    building.constructing = false;
    expect(controls.gateStatus(gate)).toEqual({ lock: null });
    const [, choices] = controls.gateNodes(gate, controls.gateStatus(gate));
    choices.querySelector("#gate-shut-btn").click();
    game.run();
    expect(building.gateLock).toBe("shut");
});
