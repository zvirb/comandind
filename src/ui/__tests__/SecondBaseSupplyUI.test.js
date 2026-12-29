/**
 * @jest-environment jsdom
 *
 * UI tests for EC69: stopped build reasons on #card-status, cameo band and
 * BuildTooltip, endpoint & reason rows on the clicked line panel, and AlertFeed.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { basesOf } from "../../game/baseStocks.js";
import { createMatchState, getFactionResources } from "../../game/matchState.js";
import { ShortageTracker } from "../../game/shortageWarnings.js";
import { TileMap } from "../../map/TileMap.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { TrainComponent, TransportSystem } from "../../ecs/economy/TransportSystem.js";
import { World } from "../../ecs/World.js";
import { AlertFeed } from "../AlertFeed.js";
import { AlertManager } from "../alertModel.js";
import { BaseControls } from "../BaseControls.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = normalizeDefinitions(read("units"));
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id),
    rules,
    getUnitInfo: (id) => unitDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

function createHarness() {
    const world = new World();
    const tileMap = new TileMap({ width: 100, height: 50, tileSize: T });
    const match = createMatchState({
        startingResources: { food: 40, concrete: 54, steel: 14, copper: 10, crystal: 18, diesel: 40, "dirty-energy": 60 },
        researchedTiers: [1, 2]
    });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs, unitDefs, rules, power });
    const transport = new TransportSystem(world, { match, rules, base, entityFactory, tileSize: T });
    for (const system of [new PathfindingSystem(world, tileMap), new BaseStockSystem(world, { match, tileSize: T, buildingDefs }), power, base, transport]) {
        world.addSystem(system);
    }
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    const camera = { screenWidth: 1280, screenHeight: 720, screenToWorld: (x, y) => ({ x, y }), centerOn: jest.fn() };
    const selection = {
        selectedEntities: new Set(), toolActive: false,
        clearSelection() { this.selectedEntities.clear(); },
        selectEntity(entity) { this.selectedEntities.add(entity); }
    };
    const controls = new BaseControls({
        application: { addToLayer: jest.fn(), view: null },
        camera, world, tileMap, base, power, transport,
        commandSystem: commands, selectionSystem: selection, faction: "factionA"
    });
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (ev) => base.handleCommand(ev) });
            world.update(1 / 15);
            controls.update();
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, "factionA", { tx, ty, width, height });
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId: "factionA" });
        run(1 / 15);
    };
    return { world, match, base, power, transport, controls, run, put, order };
}

let harness;
afterEach(() => {
    harness?.controls?.destroy();
    harness = null;
    document.body.replaceChildren();
});

test("shows EC69 reasons on stopped build card, tile band, line panel, and EC52 AlertFeed", () => {
    harness = createHarness();
    const hq1 = harness.put("hq", 5, 20);
    harness.put("power", 5, 28);
    harness.put("refinery", 12, 20);
    harness.put("factory", 12, 26);
    const hq2 = harness.put("hq", 62, 20);
    harness.put("power", 62, 28);
    const st1 = harness.put("rail-station", 18, 20);
    const st2 = harness.put("rail-station", 56, 20);
    harness.run(0.3);

    const [base1] = basesOf(harness.match, "factionA");
    base1.goods.steel = 80;
    getFactionResources(harness.match, "factionA").steel = 80;
    harness.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: st1.id, toId: st2.id });
    harness.run(0.3);

    const [b1, b2] = basesOf(harness.match, "factionA");
    Object.assign(b1.goods, { food: 40, concrete: 40, steel: 14, copper: 10, crystal: 12, diesel: 40 });
    Object.assign(b2.goods, { food: 0, concrete: 14, steel: 0, copper: 0, crystal: 6, diesel: 0 });
    Object.assign(getFactionResources(harness.match, "factionA"), { food: 40, concrete: 54, steel: 14, copper: 10, crystal: 18, diesel: 40 });
    const [eng0] = harness.world.getEntitiesWith(TrainComponent);
    if (eng0) {
        const t0 = eng0.getComponent(TrainComponent);
        t0.cargo = {};
        t0.wagonLoads = [];
    }

    harness.order(COMMAND_TYPES.BUILD, { itemId: "tank-works", category: "building", buildingId: hq1.id });
    harness.order(COMMAND_TYPES.BUILD, { itemId: "power-adv", category: "building", buildingId: hq2.id });
    harness.run(0.4);

    // Pin exact train cargo & position for deterministic ETA verification
    const [cur1, cur2] = basesOf(harness.match, "factionA");
    cur1.goods.steel = 14;
    cur1.goods.copper = 10;
    cur2.goods.steel = 0;
    cur2.goods.copper = 0;
    Object.assign(getFactionResources(harness.match, "factionA"), { steel: 14, copper: 10 });
    const [eng] = harness.world.getEntitiesWith(TrainComponent);
    const tr = eng.getComponent(TrainComponent);
    tr.heading = st2.id > st1.id ? 1 : -1;
    tr.moving = true;
    tr.wait = 0;
    tr.cargo = { copper: 4 };
    tr.distance = 12;
    harness.base.refreshPausedReasons("factionA", { force: true });

    // 1. Stopped build UI on Headquarters 2
    harness.controls.select(hq2);
    const statusText = document.querySelector("#card-status").textContent;
    expect(statusText).toContain("Steel: Headquarters 1 needs its own");
    expect(statusText).toMatch(/Copper: 4 on the way, \d+ s/);
    const tileBand = document.querySelector("[data-building=power-adv] .ui-cameo__band").textContent;
    expect(tileBand).toBe("Steel: Headquarters 1 needs its own");

    // 2. Clicked railway line panel shows endpoints and both reasons
    const [line] = harness.transport.lines.get("factionA");
    harness.controls.pickLine(line);
    harness.controls.refresh();
    expect(document.querySelector("#line-endpoints").textContent).toBe("Headquarters 1 ↔ Headquarters 2");
    const lineReasons = document.querySelector("#line-reasons").textContent;
    expect(lineReasons).toContain("Steel: Headquarters 1 needs its own");
    expect(lineReasons).toMatch(/Copper: 4 on the way, \d+ s/);

    // 3. EC52 ShortageTracker & AlertFeed display the matching reason
    const tracker = new ShortageTracker({ rules });
    const events = tracker.step({
        world: harness.world,
        match: harness.match,
        baseSystem: harness.base,
        powerSystem: harness.power,
        buildingDefs,
        unitDefs,
        tileSize: T,
        force: true
    });
    const ev = events[0];
    expect(ev.reason).toBe("Steel: Headquarters 1 needs its own");
    const manager = new AlertManager({ now: () => 1000 });
    manager.upsertShortage({
        key: ev.key, title: ev.title, detail: ev.detail, help: ev.help, iconId: ev.iconId, warningId: ev.warningId
    });
    const feed = new AlertFeed();
    feed.render(manager.getVisible());
    expect(document.querySelector(".alert-toast__help").textContent).toBe("Steel: Headquarters 1 needs its own");
    feed.destroy();
});
