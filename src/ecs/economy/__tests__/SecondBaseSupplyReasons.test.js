/**
 * @jest-environment node
 *
 * EC69 — A stopped build at a second base says why nothing comes, and trains
 * leave in time.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { basesOf } from "../../../game/baseStocks.js";
import { setLineFixedWagons, setLineMaterialTarget } from "../../../game/lineOrders.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { ShortageTracker } from "../../../game/shortageWarnings.js";
import { allocateMixedCargo, explainResourceSupplyToBase } from "../../../game/supplyReasons.js";
import { TileMap } from "../../../map/TileMap.js";
import { HealthComponent } from "../../Component.js";
import { BaseBuildingSystem } from "../../building/BaseBuildingSystem.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { CombatSystem } from "../../System.js";
import { World } from "../../World.js";
import { BaseStockSystem } from "../BaseStockSystem.js";
import { linesOf } from "../NetworkLines.js";
import { PowerSystem } from "../PowerSystem.js";
import { TrainComponent, TransportSystem } from "../TransportSystem.js";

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

function createGame({
    start = { food: 40, concrete: 120, steel: 238, copper: 14, crystal: 20, diesel: 40, "dirty-energy": 60 },
    researchedTiers = [1, 2],
    withRailway = true,
    legacyFullNeed = false
} = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 110, height: 60, tileSize: T });
    const match = createMatchState({ startingResources: start, researchedTiers });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, unitDefs, rules, power, onRefused: () => {}
    });
    if (legacyFullNeed) {
        // Simulate pre-EC69 needOf summing every item in every producer queue
        base.needOf = (sideOrFaction, targetBase) => {
            const side = base.resolveSide(sideOrFaction);
            const need = {};
            const yard = base.yardOf(side);
            for (const q of [yard.queue, ...Object.values(yard.unitQueues || {})]) {
                for (const entry of q.items || []) {
                    if (base.payingBase(side, entry) !== targetBase) continue;
                    for (const step of entry.build.schedule.slice(entry.build.completedSteps)) {
                        for (const [type, amount] of Object.entries(step)) need[type] = (need[type] || 0) + amount;
                    }
                }
            }
            return need;
        };
    }
    const transport = new TransportSystem(world, { match, rules, base, entityFactory, tileSize: T });
    for (const system of [
        new PathfindingSystem(world, tileMap),
        new BaseStockSystem(world, { match, tileSize: T, buildingDefs }),
        power,
        base,
        transport,
        new CombatSystem(world),
        new BuildingDamageSystem(world),
        new SupplySystem(world, { match, rules: rules.supply, tileMap })
    ]) world.addSystem(system);
    const commands = new CommandSystem();
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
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

    const hq1 = put("hq", 5, 20);
    put("power", 5, 28);
    const refinery1 = put("refinery", 12, 20);
    const factory1 = put("factory", 12, 26);
    const hq2 = put("hq", 62, 20);
    put("power", 62, 28);
    run(0.5);

    let st1 = null;
    let st2 = null;
    if (withRailway) {
        st1 = put("rail-station", 18, 20);
        st2 = put("rail-station", 56, 20);
        order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: st1.id, toId: st2.id });
        run(0.5);
    }

    return { world, match, tileMap, base, power, transport, commands, run, put, order, hq1, refinery1, factory1, hq2, st1, st2 };
}

const totalStored = (game, res) => {
    const trainSum = game.world.getEntitiesWith(TrainComponent).reduce((s, e) => s + (e.getComponent(TrainComponent).cargo?.[res] || 0), 0);
    const baseSum = basesOf(game.match, "factionA").reduce((s, b) => s + (b.goods?.[res] || 0), 0);
    return { pool: getFactionResources(game.match, "factionA")[res] || 0, baseSum, trainSum };
};

describe("EC69: second-base supply reasons, mixed loads, and fast train turnaround", () => {
    test("reproduces Markus's minute-28 situation: full-list needOf stalls the plant while now+next finishes it", () => {
        const scenario = (legacyFullNeed) => {
            const game = createGame({
                start: { food: 0, concrete: 60, steel: 238, copper: 14, crystal: 12, diesel: 40, "dirty-energy": 60 },
                legacyFullNeed
            });
            const [base1, base2] = basesOf(game.match, "factionA");
            Object.assign(base1.goods, { food: 0, concrete: 60, steel: 238, copper: 14, crystal: 12, diesel: 40 });
            Object.assign(base2.goods, { food: 0, concrete: 10, steel: 10, copper: 9, crystal: 3, diesel: 0 });
            const res = getFactionResources(game.match, "factionA");
            Object.assign(res, { food: 0, concrete: 70, steel: 248, copper: 23, crystal: 15, diesel: 40 });

            // Reset the spawned train at Station 1 so no pre-order evening-out cargo is already mid-flight
            const [initEng] = game.world.getEntitiesWith(TrainComponent);
            if (initEng) {
                const initTr = initEng.getComponent(TrainComponent);
                initTr.cargo = {};
                initTr.wagonLoads = [];
                initTr.distance = 1.5;
                initTr.heading = 1;
                initTr.moving = false;
                initTr.wait = 0;
            }

            // HQ 1 has 2 hut-camps (now & next, paused on food so they don't consume the 14 copper) followed by
            // a long queue of 12 tank-works (264 steel > 238) and 2 radar-stations (24 copper > 14).
            game.order(COMMAND_TYPES.BUILD, { itemId: "hut-camp", category: "building", buildingId: game.hq1.id });
            game.order(COMMAND_TYPES.BUILD, { itemId: "hut-camp", category: "building", buildingId: game.hq1.id });
            for (let i = 0; i < 12; i++) {
                game.order(COMMAND_TYPES.BUILD, { itemId: "tank-works", category: "building", buildingId: game.hq1.id });
            }
            game.order(COMMAND_TYPES.BUILD, { itemId: "radar-station", category: "building", buildingId: game.hq1.id });
            game.order(COMMAND_TYPES.BUILD, { itemId: "radar-station", category: "building", buildingId: game.hq1.id });

            // HQ 2 wants Advanced power plant (concrete 14, steel 14, copper 12, crystal 6 -> needs 4 concrete, 4 steel, 3 copper, 3 crystal)
            game.order(COMMAND_TYPES.BUILD, { itemId: "power-adv", category: "building", buildingId: game.hq2.id });

            const maxSec = 180;
            let builtAt = null;
            for (let s = 1; s <= maxSec; s++) {
                game.run(1);
                if (game.base.yardOf("factionA").ready.includes("power-adv")) {
                    builtAt = s;
                    break;
                }
            }
            return { builtAt, game };
        };

        const before = scenario(true);
        const after = scenario(false);
        expect(before.builtAt).toBeNull();
        const hq2EntryBefore = before.game.base.lineOf("factionA", before.game.hq2.id)[0];
        expect(hq2EntryBefore?.paused).toBe(true);
        expect(hq2EntryBefore?.pausedMessage).toContain("Headquarters 1 needs its own");

        expect(after.builtAt).not.toBeNull();
        expect(after.builtAt).toBeLessThan(120);
    });

    test("long own list at giving base only holds back now and next, not items 3..10", () => {
        const game = createGame({
            start: { food: 80, concrete: 120, steel: 238, copper: 14, crystal: 20, diesel: 40, "dirty-energy": 60 }
        });
        for (let i = 0; i < 10; i++) {
            game.order(COMMAND_TYPES.BUILD, { itemId: "line-tank", category: "unit", buildingId: game.factory1.id });
        }
        const [base1] = basesOf(game.match, "factionA");
        const need = game.base.needOf("factionA", base1);
        const tankSteel = unitDefs.get("line-tank").costs.steel;
        // Now and next = at most 2 tanks' worth of steel (not 10!)
        expect(need.steel).toBeLessThanOrEqual(tankSteel * 2);
        expect(need.steel).toBeGreaterThan(0);
    });

    test("names every supply reason accurately, including third base without a station and EC52 warnings", () => {
        // 1. No line to Headquarters 2
        const noLine = createGame({ withRailway: false, start: { food: 30, concrete: 30, steel: 30, copper: 20, crystal: 12, "dirty-energy": 60 } });
        noLine.order(COMMAND_TYPES.BUILD, { itemId: "power-adv", category: "building", buildingId: noLine.hq2.id });
        noLine.run(2);
        const noLineEntry = noLine.base.lineOf("factionA", noLine.hq2.id)[0];
        expect(noLineEntry.paused).toBe(true);
        expect(noLineEntry.pausedMessage).toBe("No line to Headquarters 2");

        // EC52 uses the exact same reason!
        const tracker = new ShortageTracker({ rules });
        const events = tracker.step({
            world: noLine.world,
            match: noLine.match,
            baseSystem: noLine.base,
            powerSystem: noLine.power,
            buildingDefs,
            unitDefs,
            tileSize: T,
            force: true
        });
        expect(events[0].reason).toBe("No line to Headquarters 2");
        expect(events[0].help).toBe("No line to Headquarters 2");

        // 2. Switched off, stopped, wrong way, torn, no wagon, giver needs own, giver keeps reserve, on the way
        const game = createGame({ start: { food: 30, concrete: 40, steel: 100, copper: 20, crystal: 12, diesel: 40, "dirty-energy": 60 } });
        const [initB1, initB2] = basesOf(game.match, "factionA");
        Object.assign(initB1.goods, { steel: 50, copper: 14, concrete: 20, crystal: 12 });
        Object.assign(initB2.goods, { steel: 0, copper: 0, concrete: 14, crystal: 6 });
        Object.assign(getFactionResources(game.match, "factionA"), { steel: 50, copper: 14, concrete: 34, crystal: 18 });
        const [eng] = game.world.getEntitiesWith(TrainComponent);
        const tr = eng.getComponent(TrainComponent);
        tr.cargo = {};
        tr.wagonLoads = [];
        const [track] = linesOf(game.world, "factionA");
        const curBase2 = () => basesOf(game.match, "factionA")[1];

        // Switched off on the line
        game.order(COMMAND_TYPES.SET_LINE, { kind: "railway", fromId: track.from, toId: track.to, mode: "auto", stopped: ["steel"] });
        expect(explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curBase2(), resource: "steel", rules, baseSystem: game.base, tileSize: T
        }).text).toBe("Steel: switched off on the line");

        // Stopped line
        game.order(COMMAND_TYPES.SET_LINE, { kind: "railway", fromId: track.from, toId: track.to, mode: "off", stopped: [] });
        expect(explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curBase2(), resource: "steel", rules, baseSystem: game.base, tileSize: T
        }).text).toBe("Steel: line from Headquarters 1 is stopped");

        // Wrong direction
        game.order(COMMAND_TYPES.SET_LINE, { kind: "railway", fromId: track.from, toId: track.to, mode: "back", stopped: [] });
        expect(explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curBase2(), resource: "steel", rules, baseSystem: game.base, tileSize: T
        }).text).toBe("Steel: line runs only to Headquarters 1");

        // No compatible wagon when fixed wagons omit flat-wagon
        game.order(COMMAND_TYPES.SET_LINE, { kind: "railway", fromId: track.from, toId: track.to, mode: "auto", stopped: [] });
        setLineFixedWagons(game.match, "factionA", track, ["tank-wagon"]);
        expect(explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curBase2(), resource: "steel", rules, baseSystem: game.base, tileSize: T
        }).text).toBe("Steel: no wagon for it on the line");
        setLineFixedWagons(game.match, "factionA", track, null);

        // Leave-at-least reserve
        setLineMaterialTarget(game.match, "factionA", track, "steel", { to: "b", keep: 40, leaveAtLeast: 50 });
        expect(explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curBase2(), resource: "steel", rules, baseSystem: game.base, tileSize: T
        }).text).toBe("Steel: Headquarters 1 keeps 50");

        // Giver needs its own
        game.order(COMMAND_TYPES.BUILD, { itemId: "tank-works", category: "building", buildingId: game.hq1.id });
        const [curB1, curB2] = basesOf(game.match, "factionA");
        curB1.goods.steel = 14;
        getFactionResources(game.match, "factionA").steel = 14;
        expect(explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curB2, resource: "steel", rules, baseSystem: game.base, tileSize: T
        }).text).toBe("Steel: Headquarters 1 needs its own");

        // Fetching vs On the way
        tr.cargo = {};
        tr.heading = -1;
        tr.moving = true;
        expect(explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curBase2(), resource: "copper", rules, baseSystem: game.base, tileSize: T
        }).text).toMatch(/^Copper: train fetching from Headquarters 1, \d+ s$/);

        tr.heading = 1;
        tr.cargo = { copper: 4 };
        tr.distance = 10;
        const onTheWay = explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curBase2(), resource: "copper", rules, baseSystem: game.base, tileSize: T
        });
        expect(onTheWay.kind).toBe("on_the_way");
        expect(onTheWay.text).toMatch(/^Copper: 4 on the way, \d+ s$/);

        // Torn line
        track.posts.get(1).getComponent(HealthComponent).takeDamage(Infinity);
        game.run(0.5);
        expect(explainResourceSupplyToBase({
            world: game.world, match: game.match, side: "factionA", targetBase: curBase2(), resource: "steel", rules, baseSystem: game.base, tileSize: T
        }).text).toBe("Steel: line from Headquarters 1 is torn");

        // 3. Third base without a station holds the steel while base 1 has 0 and base 2 has a railway to base 1
        const three = createGame({ start: { food: 20, concrete: 40, steel: 20, copper: 20, crystal: 12, "dirty-energy": 60 } });
        three.put("refinery", 95, 50); // Base 3, > 20 tiles from both HQ 1 and HQ 2, no station
        three.run(0.5);
        for (const eng3 of three.world.getEntitiesWith(TrainComponent)) {
            const tr3 = eng3.getComponent(TrainComponent);
            tr3.cargo = {};
            tr3.wagonLoads = [];
        }
        const [tb1, tb2, tb3] = basesOf(three.match, "factionA");
        tb1.goods.steel = 0;
        tb2.goods.steel = 0;
        tb3.goods.steel = 30;
        Object.assign(getFactionResources(three.match, "factionA"), { steel: 30 });
        expect(explainResourceSupplyToBase({
            world: three.world, match: three.match, side: "factionA", targetBase: tb2, resource: "steel", rules, baseSystem: three.base, tileSize: T
        }).text).toBe("Steel: at Base 3, no line to Headquarters 2");
    });

    test("allocateMixedCargo and evening-out train mix materials instead of filling all 12 slots with steel", () => {
        expect(allocateMixedCargo([
            { type: "steel", amount: 50, urgent: false },
            { type: "copper", amount: 50, urgent: false },
            { type: "concrete", amount: 50, urgent: false }
        ], 12)).toEqual([
            { type: "concrete", amount: 4, urgent: false },
            { type: "copper", amount: 4, urgent: false },
            { type: "steel", amount: 4, urgent: false }
        ]);

        // Single-trip urgent build brings all 4 materials at once
        expect(allocateMixedCargo([
            { type: "concrete", amount: 4, urgent: true },
            { type: "steel", amount: 4, urgent: true },
            { type: "crystal", amount: 3, urgent: true },
            { type: "copper", amount: 1, urgent: true }
        ], 12)).toEqual([
            { type: "concrete", amount: 4, urgent: true },
            { type: "steel", amount: 4, urgent: true },
            { type: "crystal", amount: 3, urgent: true },
            { type: "copper", amount: 1, urgent: true }
        ]);

        const game = createGame({ start: { food: 40, concrete: 60, steel: 200, copper: 60, crystal: 20, diesel: 40, "dirty-energy": 60 } });
        const [eng] = game.world.getEntitiesWith(TrainComponent);
        game.run(5);
        const cargoKinds = Object.entries(eng.getComponent(TrainComponent).cargo).filter(([, v]) => v > 0);
        expect(cargoKinds.length).toBeGreaterThanOrEqual(3);
        expect(eng.getComponent(TrainComponent).cargo.steel).toBeLessThan(12);
    });

    test("an empty train at the far end leaves at once when a build there is short", () => {
        const game = createGame({ start: { food: 20, concrete: 60, steel: 100, copper: 30, crystal: 20, diesel: 40, "dirty-energy": 60 } });
        const [base1, base2] = basesOf(game.match, "factionA");
        Object.assign(base1.goods, { steel: 40, copper: 20, concrete: 20, crystal: 12 });
        Object.assign(base2.goods, { steel: 0, copper: 0, concrete: 14, crystal: 6 });
        Object.assign(getFactionResources(game.match, "factionA"), { steel: 40, copper: 20, concrete: 34, crystal: 18 });

        game.order(COMMAND_TYPES.BUILD, { itemId: "power-adv", category: "building", buildingId: game.hq2.id });
        const [eng] = game.world.getEntitiesWith(TrainComponent);
        const tr = eng.getComponent(TrainComponent);
        const [line] = game.transport.lines.get("factionA");
        const lenTiles = line.points.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - line.points[i].x, p.y - line.points[i].y), 0) / T;
        // Put train right before arrival at HQ 2 carrying 4 concrete (not steel/copper)
        tr.heading = 1;
        tr.moving = true;
        tr.cargo = { concrete: 4 };
        tr.distance = lenTiles - 2;
        game.run(1);

        // After unloading at HQ 2, train stands empty while HQ 2 is still short on steel/copper -> leaves immediately!
        expect(tr.heading).toBe(-1);
        expect(tr.wait).toBeLessThanOrEqual(0);
        expect(tr.moving).toBe(true);
    });

    test("strict conservation: zero goods lost or sent twice across parallel lines", () => {
        const game = createGame({ start: { food: 40, concrete: 60, steel: 120, copper: 30, crystal: 20, diesel: 40, "dirty-energy": 60 } });
        const st1b = game.put("rail-station", 18, 25);
        const st2b = game.put("rail-station", 56, 25);
        game.order(COMMAND_TYPES.BUILD_LINE, { kind: "railway", fromId: st1b.id, toId: st2b.id });
        game.run(0.5);

        const initial = Object.fromEntries(["steel", "copper", "concrete", "crystal"].map((r) => {
            const { pool, trainSum } = totalStored(game, r);
            return [r, pool + trainSum];
        }));
        const paidForBuilds = (res) => {
            const yard = game.base.yardOf("factionA");
            const qSum = (yard.queue?.items || []).reduce((s, e) => s + (e.build?.paid?.[res] || 0), 0);
            const rSum = (yard.readyEntries || []).reduce((s, e) => s + (e.paid?.[res] || 0), 0);
            return qSum + rSum;
        };
        game.order(COMMAND_TYPES.BUILD, { itemId: "power-adv", category: "building", buildingId: game.hq2.id });

        for (let s = 0; s < 45; s++) {
            game.run(1);
            for (const r of ["steel", "copper", "concrete", "crystal"]) {
                const { pool, baseSum, trainSum } = totalStored(game, r);
                expect(baseSum).toBeCloseTo(pool, 6);
                expect(pool + trainSum + paidForBuilds(r)).toBeCloseTo(initial[r], 6);
            }
        }
        // Verify parallel inTransitToBase reports sum of all inbound trains
        const [eng1, eng2] = game.world.getEntitiesWith(TrainComponent);
        const [, base2] = basesOf(game.match, "factionA");
        eng1.getComponent(TrainComponent).heading = 1;
        eng1.getComponent(TrainComponent).cargo = { copper: 3 };
        eng2.getComponent(TrainComponent).heading = 1;
        eng2.getComponent(TrainComponent).cargo = { copper: 2 };
        expect(game.transport.inTransitToBase("factionA", base2).copper).toBe(5);
    });
});
