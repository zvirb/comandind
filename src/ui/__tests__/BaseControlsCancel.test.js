/**
 * UI gate tests for B15: visible cancel button for building, waiting, and ready
 * items, right-click cancel, strict cancel ordering, and leaving placing mode.
 * Also what a click on a power plant, a refinery or a headquarters offers.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { basesOf } from "../../game/baseStocks.js";
import { createMatchState, getFactionResources } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { World } from "../../ecs/World.js";
import { BaseControls } from "../BaseControls.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), new Map());
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id),
    getUnitInfo: (id) => unitDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

function createHarness(startingResources = { food: 20, concrete: 50, steel: 50, "dirty-energy": 20, "clean-energy": 10 }) {
    const world = new World();
    const tileMap = new TileMap({ width: 100, height: 40, tileSize: T });
    const match = createMatchState({ startingResources });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs });
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs });
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, unitDefs, rules, power, progress
    });
    for (const system of [new PathfindingSystem(world, tileMap), progress, stocks, power, base]) world.addSystem(system);
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    let viewCenter = { x: 4 * T, y: 12 * T };
    const camera = {
        screenWidth: 800,
        screenHeight: 600,
        screenToWorld: () => ({ ...viewCenter })
    };
    const selectionSystem = {
        selectedEntities: new Set(), toolActive: false,
        clearSelection() { this.selectedEntities.clear(); },
        selectEntity(entity) { this.selectedEntities.add(entity); }
    };
    const controls = new BaseControls({
        application: { addToLayer: jest.fn(), view: null },
        camera,
        world,
        tileMap,
        base,
        power,
        progress,
        transport: { lines: new Map(), flows: new Map() },
        commandSystem: commands,
        selectionSystem,
        faction: "factionA",
        onTrade: jest.fn()
    });
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, buildingDefs, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
            controls.update();
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, "factionA", { tx, ty, width, height });
    };
    const setView = (tx, ty) => {
        viewCenter = { x: tx * T, y: ty * T };
        controls.refresh();
    };
    const cleanup = () => controls.destroy();
    return { world, match, tileMap, base, power, commands, selectionSystem, controls, run, put, setView, cleanup };
}

let harness;
afterEach(() => {
    harness?.cleanup();
    harness = null;
});

test("shows × cancel button on active, waiting, and ready items, hides it on idle items, and cancels in order", () => {
    harness = createHarness();
    const hq = harness.put("hq", 2, 10);
    harness.run(0.2);
    harness.controls.select(hq);

    expect(document.querySelector("[data-cancel=coal-power-station]")).toBeNull();
    expect(document.querySelector("[data-cancel=farm]")).toBeNull();

    // Queue 1 power plant -> finish it into ready
    document.querySelector("[data-building=coal-power-station]").click();
    harness.run(5);
    expect(harness.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
    expect(document.querySelector("[data-building=coal-power-station]").textContent).toContain("Ready: place it");
    expect(document.querySelector("[data-cancel=coal-power-station]")).not.toBeNull();
    expect(document.querySelector("[data-cancel=farm]")).toBeNull();

    // Queue a 2nd power (being made) and a 3rd power (waiting)
    harness.commands.enqueue(COMMAND_TYPES.BUILD, { itemId: "coal-power-station", category: "building", buildingId: hq.id }, { tick: harness.world.tick + 1, playerId: "factionA" });
    harness.commands.enqueue(COMMAND_TYPES.BUILD, { itemId: "coal-power-station", category: "building", buildingId: hq.id }, { tick: harness.world.tick + 1, playerId: "factionA" });
    harness.run(1.5);
    harness.controls.refresh();

    expect(harness.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
    expect(harness.base.lineOf("factionA", hq.id)).toHaveLength(2);
    const activeProgressBefore = harness.base.lineOf("factionA", hq.id)[0].progressMs;

    // 1st × press cancels waiting copy, preserving active progress and ready copy
    document.querySelector("[data-cancel=coal-power-station]").click();
    harness.run(0.2);
    expect(harness.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
    expect(harness.base.lineOf("factionA", hq.id)).toHaveLength(1);
    expect(harness.base.lineOf("factionA", hq.id)[0].progressMs).toBeGreaterThanOrEqual(activeProgressBefore);

    // 2nd × press cancels the one being made, leaving ready copy
    document.querySelector("[data-cancel=coal-power-station]").click();
    harness.run(0.2);
    expect(harness.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
    expect(harness.base.lineOf("factionA", hq.id)).toHaveLength(0);

    // 3rd × press cancels ready copy and refunds 100% of resources
    document.querySelector("[data-cancel=coal-power-station]").click();
    harness.run(0.2);
    expect(harness.base.yardOf("factionA").ready).toEqual([]);
    expect(document.querySelector("[data-cancel=coal-power-station]")).toBeNull();
    expect(getFactionResources(harness.match, "factionA")).toMatchObject({ concrete: 50, steel: 50 });
});

test("cancelling a building leaves placing mode via × button, right-click, or CANCEL_BUILD command", () => {
    harness = createHarness();
    const hq = harness.put("hq", 2, 10);
    harness.run(0.2);
    harness.controls.select(hq);

    // Ready -> enter placing mode -> cancel via × button
    document.querySelector("[data-building=coal-power-station]").click();
    harness.run(5);
    document.querySelector("[data-building=coal-power-station]").click();
    expect(harness.controls.tool).toBe("place");
    expect(harness.selectionSystem.toolActive).toBe(true);

    document.querySelector("[data-cancel=coal-power-station]").click();
    expect(harness.controls.tool).toBeNull();
    expect(harness.selectionSystem.toolActive).toBe(false);
    harness.run(0.2);
    expect(harness.base.yardOf("factionA").ready).toEqual([]);

    // Ready again -> enter placing mode -> cancel via right-click on the main item button
    document.querySelector("[data-building=coal-power-station]").click();
    harness.run(5);
    const powerBtn = document.querySelector("[data-building=coal-power-station]");
    powerBtn.click();
    expect(harness.controls.tool).toBe("place");
    powerBtn.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    expect(harness.controls.tool).toBeNull();
    expect(harness.selectionSystem.toolActive).toBe(false);
    harness.run(0.2);
    expect(harness.base.yardOf("factionA").ready).toEqual([]);

    // Ready again -> enter placing mode -> cancel via CANCEL_BUILD command (replay/external)
    document.querySelector("[data-building=coal-power-station]").click();
    harness.run(5);
    document.querySelector("[data-building=coal-power-station]").click();
    expect(harness.controls.tool).toBe("place");
    harness.commands.enqueue(COMMAND_TYPES.CANCEL_BUILD, { itemId: "coal-power-station" }, { tick: harness.world.tick + 1, playerId: "factionA" });
    harness.run(0.2);
    expect(harness.controls.tool).toBeNull();
    expect(harness.selectionSystem.toolActive).toBe(false);
});

test("two headquarters: a ready building is on the card of the one that made it, and cancelling it there pays its base back", () => {
    harness = createHarness();
    const hq1 = harness.put("hq", 2, 10);
    const hq2 = harness.put("hq", 70, 10);
    harness.run(0.3);
    expect(basesOf(harness.match, "factionA")).toHaveLength(2);

    // HQ1 builds and finishes a power plant
    harness.commands.enqueue(COMMAND_TYPES.BUILD, { itemId: "coal-power-station", category: "building", buildingId: hq1.id }, { tick: harness.world.tick + 1, playerId: "factionA" });
    harness.run(5);
    expect(basesOf(harness.match, "factionA").map((b) => b.goods.steel)).toEqual([38, 0]);

    // Looking at the other headquarters changes nothing, the card says whose it is
    harness.controls.select(hq2);
    expect(document.querySelector("[data-cancel=coal-power-station]")).toBeNull();
    harness.controls.select(hq1);
    harness.setView(72, 12);
    document.querySelector("[data-cancel=coal-power-station]").click();
    harness.run(0.2);
    expect(harness.base.yardOf("factionA").ready).toEqual([]);
    expect(basesOf(harness.match, "factionA").map((b) => [b.goods.concrete, b.goods.steel])).toEqual([[50, 50], [0, 0]]);
});

test("a power plant burns dirty coal or diesel, a clean one tells how fast it stores, and goods are traded at the headquarters", () => {
    harness = createHarness({ food: 20, concrete: 50, steel: 50, diesel: 3, "dirty-energy": 0, "clean-energy": 0 });
    const hq = harness.put("hq", 2, 10);
    const plant = harness.put("power", 9, 10);
    const clean = harness.put("power-adv", 13, 10);
    harness.run(0.5);
    const select = (entity) => {
        harness.selectionSystem.selectedEntities = new Set([entity]);
        harness.controls.refresh();
    };
    const status = () => document.getElementById("power-plant-status").textContent;
    const pool = getFactionResources(harness.match, "factionA");

    select(plant);
    expect(status()).toBe("Stores 1 dirty energy every 75 s.");
    document.getElementById("burn-coal-btn").click();
    harness.run(1);
    expect(status()).toBe("Burns dirty coal: 1 dirty energy every 15 s, with 3 times the smoke.");
    expect(document.getElementById("burn-coal-btn").textContent).toBe("Stop burning dirty coal");

    document.getElementById("burn-diesel-btn").click();
    harness.run(1);
    expect(pool).toMatchObject({ diesel: 1, "dirty-energy": 3 });
    expect(document.getElementById("burn-diesel-btn").title).toBe("This base has 1 diesel");
    document.getElementById("burn-diesel-btn").click();
    harness.run(1);
    expect(pool["dirty-energy"]).toBe(3);

    select(clean);
    expect(status()).toBe("Stores 1 clean energy every 68 s. Your dirty power plants slow it down: without them it is every 45 s.");
    expect(document.getElementById("burn-coal-btn")).toBeNull();

    select(hq);
    expect(document.getElementById("power-plant-status")).toBeNull();
    document.getElementById("building-trade-btn").click();
    expect(harness.controls.onTrade).toHaveBeenCalled();
});

test("the build card keeps its place and focus while it is drawn again, closed and opened", () => {
    harness = createHarness();
    const { controls, put, run } = harness;
    const hq = put("hq", 2, 10);
    run(0.2);
    controls.select(hq);
    controls.body.scrollTop = 120;
    const tile = () => document.querySelector("[data-building=farm]");
    const before = tile();
    before.focus();
    controls.listKey = "";
    controls.refresh();
    expect(tile()).not.toBe(before);
    expect(document.activeElement).toBe(tile());
    expect(controls.body.scrollTop).toBe(120);

    controls.closeCard();
    controls.body.scrollTop = 0; // as a browser does with what is hidden
    controls.select(hq);
    controls.refresh();
    expect(controls.body.scrollTop).toBe(120);
});
