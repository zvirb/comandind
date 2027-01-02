/**
 * UI03 tests: unit selection card model (mixed selection, health/fuel/rank/
 * feeling extraction, 8-slot order grid with empty placeholders) and
 * ResourceBar hideOrderBar option.
 */

import { Entity } from "../../ecs/Entity.js";
import { BuildingComponent, HealthComponent, UnitComponent } from "../../ecs/Component.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { KeyMap } from "../../core/keyMap.js";
import {
    UNIT_ORDER_SLOTS,
    describeSelectedUnit,
    evaluateUnitOrders,
    selectCardMode
} from "../selectionPanelModel.js";
import { ResourceBar } from "../ResourceBar.js";

function makeUnit(id, unitType, { playerId = "player1", hp = 80, maxHp = 100, fuel = null, maxFuel = 100, weapons = false, rank = 0 } = {}) {
    const e = new Entity(id);
    const unit = new UnitComponent(unitType, "factionA");
    unit.playerId = playerId;
    unit.rank = rank;
    if (weapons) unit.canAttack = true;
    e.addComponent(unit);
    const health = new HealthComponent(maxHp);
    health.currentHealth = hp;
    e.addComponent(health);
    if (fuel !== null) {
        const fc = new FuelComponent({ range: maxFuel });
        fc.amount = fuel;
        e.addComponent(fc);
    }
    return e;
}

function makeBuilding(id, buildingType = "barracks", playerId = "player1") {
    const e = new Entity(id);
    const b = new BuildingComponent(buildingType, "factionA", 2, 2);
    b.playerId = playerId;
    e.addComponent(b);
    e.addComponent(new HealthComponent(500, 500));
    return e;
}

describe("selectionPanelModel (UI03)", () => {
    test("selectCardMode shows units on mixed unit+building selections and none when empty", () => {
        const unit = makeUnit(1, "main-tank", { weapons: true });
        const bld = makeBuilding(2, "barracks");
        const enemy = makeUnit(3, "scout", { playerId: "player2" });

        expect(selectCardMode([], "player1")).toEqual({ kind: "none", units: [] });
        expect(selectCardMode([bld], "player1")).toEqual({ kind: "none", units: [] });
        expect(selectCardMode([enemy], "player1")).toEqual({ kind: "none", units: [] });

        const mixed = selectCardMode([bld, unit, enemy], "player1");
        expect(mixed.kind).toBe("units");
        expect(mixed.units).toEqual([unit]);
    });

    test("describeSelectedUnit reports health, fuel, rank, and state cleanly", () => {
        const tank = makeUnit(10, "main-tank", { hp: 30, maxHp: 100, fuel: 45, maxFuel: 100, rank: 2 });
        const unitDefs = new Map([["main-tank", { name: "Main Tank" }]]);
        const info = describeSelectedUnit(tank, { unitDefs, simTimeMs: 0 });
        expect(info.name).toBe("Main Tank");
        expect(info.hpPct).toBe(30);
        expect(info.hpState).toBe("warn");
        expect(info.fuelPct).toBe(45);
        expect(info.rank).toBe(2);
    });

    test("evaluateUnitOrders returns 13 slots with empty placeholders for unsupported orders", () => {
        expect(UNIT_ORDER_SLOTS).toHaveLength(13);
        const keyMap = new KeyMap();
        const builder = makeUnit(1, "builder", { fuel: 80, maxFuel: 100 });
        const supply = { airDropStatus: () => ({ base: null, waitMs: 65000 }) };

        const builderOrders = evaluateUnitOrders([builder], { supply, playerId: "player1", keyMap });
        expect(builderOrders).toHaveLength(13);
        const byId = Object.fromEntries(builderOrders.map((o) => [o.id, o]));
        expect(byId.stop.supported).toBe(true);
        expect(byId.patrol.supported).toBe(true);
        expect(byId.unpack.supported).toBe(true);
        expect(byId.refuel.supported).toBe(true);
        expect(byId.airDrop.supported).toBe(true);
        expect(byId.airDrop.label).toBe("Air drop 1:05");
        expect(byId.attackMove.supported).toBe(false);
        expect(byId.guard.supported).toBe(false);
        expect(byId.hold.supported).toBe(false);
        expect(byId.hunt.supported).toBe(false);
        expect(byId.land.supported).toBe(false);
        expect(byId.formation.supported).toBe(false);

        const scout = makeUnit(2, "scout");
        const scoutNoFuel = evaluateUnitOrders([scout], { supply: null, playerId: "player1", keyMap });
        const byIdScout = Object.fromEntries(scoutNoFuel.map((o) => [o.id, o]));
        expect(byIdScout.stop.supported).toBe(true);
        expect(byIdScout.patrol.supported).toBe(true);
        expect(byIdScout.refuel.supported).toBe(false);
        expect(byIdScout.airDrop.supported).toBe(false);
    });

    test("ResourceBar hideOrderBar omits bottom unit-order bar from DOM", () => {
        const bar = new ResourceBar({ hasEconomy: true, hideOrderBar: true });
        expect(document.getElementById("unit-order-bar")).toBeNull();
        expect(document.getElementById("unpack-btn")).toBeNull();
        bar.destroy();
    });

    test("describeSelectedUnit reports numeric rank across all five veterancy ranks", () => {
        const unitDefs = new Map([["main-tank", { name: "Main Tank" }]]);
        for (const rank of [0, 1, 2, 3, 4, 5]) {
            const tank = makeUnit(20 + rank, "main-tank", { hp: 100, maxHp: 100, rank });
            expect(describeSelectedUnit(tank, { unitDefs, simTimeMs: 0 }).rank).toBe(rank);
        }
    });
});
