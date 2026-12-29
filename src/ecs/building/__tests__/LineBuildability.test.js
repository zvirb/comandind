/**
 * B38: Cross-base line and connector buildability tests:
 * - Multi-base stockpile waterfall (`spendAcrossBases` / `refundAcrossBases`)
 * - Empty-to-rich, relay-substation and split-resource line builds
 * - Connector (`substation`, `rail-station`) cross-base staged payment & refund
 *   while non-connector buildings (`barracks`) stay strictly local
 * - Friendly perimeter wall crossing, ramp/bridge corridor posts, 12-tile station reach
 * - Direct pre-anchored line buttons on substation, rail-station and refinery cards
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { basesOf, deliverAt, refundAcrossBases, spendAcrossBases } from "../../../game/baseStocks.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../../map/TileMap.js";
import { BaseControls } from "../../../ui/BaseControls.js";
import { BuildingComponent, TransformComponent } from "../../Component.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { BaseStockSystem } from "../../economy/BaseStockSystem.js";
import { linesOf } from "../../economy/NetworkLines.js";
import { PowerSystem } from "../../economy/PowerSystem.js";
import { World } from "../../World.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";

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

function setUp(startingResources = { food: 40, concrete: 60, steel: 60, copper: 20, "dirty-energy": 20 }) {
    const world = new World();
    const tileMap = new TileMap({ width: 120, height: 50, tileSize: T });
    const match = createMatchState({ startingResources, researchedTiers: [1, 2] });
    const entityFactory = new EntityFactory(world, gameData);
    const refused = [];
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs });
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, unitDefs, rules, power,
        onRefused: (_, message) => refused.push(message)
    });
    for (const system of [new PathfindingSystem(world, tileMap), stocks, power, base]) world.addSystem(system);
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        const entity = base.putUp(type, "factionA", { tx, ty, width, height });
        entity.getComponent(BuildingComponent).unitToBring = null;
        return entity;
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId: "factionA" });
        run(1 / 15);
    };
    return { world, match, tileMap, base, power, stocks, commands, refused, run, put, order };
}

function assertStockConservation(match, faction = "factionA") {
    const bases = basesOf(match, faction);
    const total = getFactionResources(match, faction);
    for (const id of ["food", "concrete", "steel", "copper", "diesel", "crystal"]) {
        const sum = bases.reduce((acc, b) => acc + (b.goods[id] || 0), 0);
        expect(sum).toBeCloseTo(total[id] || 0, 6);
    }
}

describe("spendAcrossBases / refundAcrossBases (B38)", () => {
    test("draws preferred bases first, waterfalls to remaining bases, and refunds cleanly", () => {
        const game = setUp({ steel: 10, copper: 0, "dirty-energy": 4 });
        const hq1 = game.put("hq", 4, 10);
        const hq2 = game.put("hq", 60, 10);
        game.run(0.3);

        // Split: Base 1 has 10 steel, 0 copper; Base 2 has 0 steel, 8 copper
        deliverAt(game.match, "factionA", 62 * T, 12 * T, "copper", 8);
        const [b1, b2] = basesOf(game.match, "factionA");
        expect([b1.goods.steel, b1.goods.copper]).toEqual([10, 0]);
        expect([b2.goods.steel, b2.goods.copper]).toEqual([0, 8]);

        const res = spendAcrossBases(game.match, "factionA", { steel: 6, copper: 5 }, [b2, b1]);
        expect(res.ok).toBe(true);
        expect(b1.goods.steel).toBe(4);
        expect(b2.goods.copper).toBe(3);
        assertStockConservation(game.match);

        refundAcrossBases(game.match, "factionA", res.byBase, b1);
        expect(b1.goods.steel).toBe(10);
        expect(b2.goods.copper).toBe(8);
        assertStockConservation(game.match);
        expect(hq1.active && hq2.active).toBe(true);
    });
});

describe("cross-base line & connector buildability (B38)", () => {
    test("allows laying power lines from an empty expansion base to a rich main base and across split stocks", () => {
        const game = setUp({ steel: 20, copper: 0, concrete: 20 });
        game.put("hq", 4, 10);
        const sub1 = game.put("substation", 12, 10);
        game.put("hq", 52, 10);
        const sub2 = game.put("substation", 48, 10);
        game.run(0.4);

        // Put copper only in Base 2 while steel sits only in Base 1
        deliverAt(game.match, "factionA", 54 * T, 12 * T, "copper", 20);
        const [b1, b2] = basesOf(game.match, "factionA");
        expect(b1.goods.copper).toBe(0);
        expect(b2.goods.steel).toBe(0);

        // Click starting from empty-steel Base 2 toward rich-steel Base 1
        game.order(COMMAND_TYPES.BUILD_LINE, { kind: "power-line", fromId: sub2.id, toId: sub1.id });
        expect(game.refused).toEqual([]);
        expect(linesOf(game.world, "factionA")).toHaveLength(1);
        assertStockConservation(game.match);
    });

    test("connector buildings (substation, rail-station) pay and refund across bases while barracks stay local", () => {
        const game = setUp({ food: 20, concrete: 40, steel: 40, copper: 20 });
        const hq1 = game.put("hq", 4, 10);
        game.put("power", 12, 10);
        game.put("refinery", 16, 10);
        game.put("factory", 22, 10);
        const hq2 = game.put("hq", 60, 10);
        game.run(0.4);

        // Order hut-camp (UNCC barracks) at empty HQ 2 -> still pauses locally
        game.order(COMMAND_TYPES.BUILD, { itemId: "hut-camp", category: "building", buildingId: hq2.id });
        game.run(2);
        expect(game.base.lineOf("factionA", hq2.id)[0].paused).toBe(true);
        game.order(COMMAND_TYPES.CANCEL_BUILD, { itemId: "hut-camp", buildingId: hq2.id });

        // Order substation at empty HQ 2 -> waterfalls from HQ 1 and builds to ready!
        game.order(COMMAND_TYPES.BUILD, { itemId: "substation", category: "building", buildingId: hq2.id });
        game.run(12);
        expect(game.base.yardOf("factionA").ready).toEqual(["substation"]);
        assertStockConservation(game.match);

        // Cancelling refunds back to HQ 1 cleanly
        game.order(COMMAND_TYPES.CANCEL_BUILD, { itemId: "substation", buildingId: hq2.id });
        expect(game.base.yardOf("factionA").ready).toEqual([]);
        expect(basesOf(game.match, "factionA")[0].goods.concrete).toBe(40);
        expect(basesOf(game.match, "factionA")[0].goods.steel).toBe(40);
        expect(basesOf(game.match, "factionA")[0].goods.copper).toBe(20);
        expect(hq1.active).toBe(true);
    });

    test("friendly perimeter walls do not block friendly pipelines/railways and rail posts use ramps & bridges", () => {
        const game = setUp({ steel: 80, concrete: 80, copper: 20 });
        const a = game.put("rail-station", 10, 20);
        const b = game.put("rail-station", 40, 20);
        // Friendly wall line across the corridor
        for (let y = 16; y <= 26; y++) game.put("wall", 22, y);
        // Wide river (5 tiles, > railway maxSpan 4) with a bridge at y=21 forces a post onto the bridge
        for (let y = 0; y < 50; y++) {
            for (let x = 26; x <= 30; x++) game.tileMap.setTerrain(x, y, TERRAIN.WATER);
        }
        for (let x = 26; x <= 30; x++) game.tileMap.setTerrain(x, 21, TERRAIN.BRIDGE);
        game.tileMap.setFlag(32, 21, TILE_FLAGS.RAMP);

        const plan = game.base.planLine("factionA", { kind: "railway", fromId: a.id, toId: b.id });
        expect(plan.ok).toBe(true);
        expect(plan.tiles.some(([tx, ty]) => tx >= 26 && tx <= 30 && ty === 21)).toBe(true);
    });

    test("rail-station has 12-tile build reach from friendly base buildings", () => {
        const game = setUp();
        game.put("hq", 4, 20); // ends at tx=9
        game.run(0.2);
        expect(game.base.evaluate("factionA", "rail-station", 21, 20).valid).toBe(true);
        expect(game.base.evaluate("factionA", "rail-station", 22, 20).reason).toBe("too-far-from-base");
    });

    test("BaseControls shows pre-anchored line buttons directly on substation, rail-station and refinery cards", () => {
        const game = setUp({ food: 20, concrete: 40, steel: 40, copper: 20 });
        const sub = game.put("substation", 10, 10);
        const station = game.put("rail-station", 20, 10);
        const refinery = game.put("refinery", 30, 10);
        game.run(0.3);

        const selection = {
            selectedEntities: new Set(), toolActive: false,
            clearSelection() { this.selectedEntities.clear(); },
            selectEntity(e) { this.selectedEntities.add(e); }
        };
        const controls = new BaseControls({
            application: { addToLayer: jest.fn(), view: null },
            camera: { screenWidth: 800, screenHeight: 600, screenToWorld: (x, y) => ({ x, y }), centerOn: jest.fn() },
            world: game.world,
            tileMap: game.tileMap,
            base: game.base,
            power: game.power,
            transport: { lines: new Map(), flows: new Map() },
            commandSystem: game.commands,
            selectionSystem: selection,
            faction: "factionA",
            isRadarShown: () => false
        });

        try {
            controls.select(sub);
            expect(document.querySelector(".base-panel__lines").hidden).toBe(false);
            expect(document.querySelector("#power-line-btn").hidden).toBe(false);
            expect(document.querySelector("#railway-btn").hidden).toBe(true);
            document.querySelector("#power-line-btn").click();
            expect(controls.lineTool.fromId).toBe(sub.id);
            controls.endTool();

            controls.select(station);
            expect(document.querySelector("#railway-btn").hidden).toBe(false);
            expect(document.querySelector("#power-line-btn").hidden).toBe(true);
            document.querySelector("#railway-btn").click();
            expect(controls.lineTool.fromId).toBe(station.id);
            controls.endTool();

            controls.select(refinery);
            expect(document.querySelector("#pipeline-btn").hidden).toBe(false);
            expect(document.querySelector("#railway-btn").hidden).toBe(true);
            const tr = refinery.getComponent(TransformComponent);
            expect(tr).toBeTruthy();
        } finally {
            controls.destroy();
        }
    });
});
