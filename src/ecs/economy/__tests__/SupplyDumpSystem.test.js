/**
 * @jest-environment node
 *
 * Tests for EC73: Beachhead supply dump deployment, capacity, spacing,
 * refuel/repair isolation, field works rules, HQ merging, burn blasts,
 * capture/scuttle/reload, save/load round-trip, and the 14-tank beachhead
 * headless scenario.
 */

import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent,
    World
} from "../../index.js";
import {
    DUMP_SETUP_REASONS,
    SUPPLY_DUMP_BUILDING_ID,
    SupplyDumpComponent,
    SupplyDumpSystem,
    canBuildFieldWorkFromDump,
    captureSupplyDump,
    computeDumpBurnDamage,
    deploySupplyDump,
    estimateDumpDieselMinutes,
    scuttleSupplyDump,
    withdrawFromSupplyDump
} from "../SupplyDumpSystem.js";
import { BaseStockSystem } from "../BaseStockSystem.js";
import { FuelComponent, SupplySourceComponent } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import {
    DEPOT_TYPES,
    SUPPLY_DUMP_CAPACITY,
    baseOfDepot,
    baseStoredTotal,
    deliverToBase,
    isStandaloneSupplyDumpBase,
    updateBases
} from "../../../game/baseStocks.js";
import { createResourcePool } from "../../../game/resources.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";

const TILE = 48;
const SUPPLY_RULES = {
    fuel: { factionA: "diesel", factionB: "diesel", factionC: "diesel" },
    fuelEfficiency: { factionA: 1, factionB: 1, factionC: 1 },
    emergencyShare: 0.25,
    loadSeconds: 4
};

function makeMatch(faction = "factionA", enemy = "factionB") {
    return {
        resources: {
            [faction]: createResourcePool(),
            [enemy]: createResourcePool()
        },
        bases: {
            [faction]: [],
            [enemy]: []
        },
        players: [
            { id: faction, faction, team: "1" },
            { id: enemy, faction: enemy, team: "2" }
        ],
        timeOfDay: "day"
    };
}

function makeBeachMap(width = 64, height = 64) {
    const map = new TileMap({ width, height, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < 6; x++) map.setTerrain(x, y, TERRAIN.WATER);
    }
    return map;
}

describe("EC73 Supply dump rules", () => {
    test("includes supply-dump in DEPOT_TYPES with 60-unit standalone cap", () => {
        expect(DEPOT_TYPES).toContain(SUPPLY_DUMP_BUILDING_ID);
        expect(SUPPLY_DUMP_CAPACITY).toBe(60);
    });

    test("deploys by landing craft and truck, rejects water/cliff, < 20 tiles spacing, and empty craft", () => {
        const world = new World();
        const match = makeMatch();
        const tileMap = makeBeachMap();

        // Empty landing craft refused
        const empty = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 12 * TILE, y: 12 * TILE,
            cargo: {}, deployedBy: "landing-craft"
        });
        expect(empty.ok).toBe(false);
        expect(empty.reason).toBe(DUMP_SETUP_REASONS.NO_CARGO);

        // Water tile refused
        const water = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 2 * TILE, y: 12 * TILE,
            cargo: { diesel: 20 }, deployedBy: "landing-craft"
        });
        expect(water.ok).toBe(false);
        expect(water.reason).toBe(DUMP_SETUP_REASONS.BAD_GROUND);

        // Valid craft deploy (clamps cargo at 60 in STORED_IDS order and ignores energy)
        const d1 = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 12 * TILE, y: 12 * TILE,
            cargo: { diesel: 40, steel: 30, "dirty-energy": 99 }, deployedBy: "landing-craft"
        });
        expect(d1.ok).toBe(true);
        expect(d1.delivered).toEqual({ steel: 30, diesel: 30 });
        expect(d1.overflow).toEqual({ diesel: 10 });
        expect(baseStoredTotal(d1.base)).toBe(60);
        expect(d1.base.goods["dirty-energy"]).toBe(0);

        // Too close (< 20 tiles) refused
        const tooClose = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 25 * TILE, y: 12 * TILE,
            cargo: { diesel: 10 }, deployedBy: "truck"
        });
        expect(tooClose.ok).toBe(false);
        expect(tooClose.reason).toBe(DUMP_SETUP_REASONS.TOO_CLOSE);

        // >= 20 tiles away allowed by truck
        const d2 = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 35 * TILE, y: 12 * TILE,
            cargo: { diesel: 15 }, deployedBy: "truck"
        });
        expect(d2.ok).toBe(true);
        expect(d2.base.id).not.toBe(d1.base.id);
    });

    test("field works allowed within 8 tiles; non-field-works require HQ", () => {
        const world = new World();
        const match = makeMatch();
        const tileMap = makeBeachMap();
        deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 12 * TILE, y: 12 * TILE,
            cargo: { steel: 20 }, deployedBy: "landing-craft"
        });

        for (const allowedType of ["wall", "turret", "aa-site"]) {
            expect(canBuildFieldWorkFromDump({
                world, faction: "factionA", buildingType: allowedType, tx: 16, ty: 12, tileSize: TILE
            }).allowed).toBe(true);
        }
        expect(canBuildFieldWorkFromDump({
            world, faction: "factionA", buildingType: "turret", tx: 30, ty: 12, tileSize: TILE
        })).toEqual({ allowed: false, reason: "out_of_range", dump: null });

        for (const hqType of ["factory", "barracks", "tech"]) {
            expect(canBuildFieldWorkFromDump({
                world, faction: "factionA", buildingType: hqType, tx: 14, ty: 12, tileSize: TILE
            })).toEqual({ allowed: false, reason: "requires_hq", dump: null });
        }
    });

    test("refuels and repairs from dump's own stock only, with no emergency trickle when empty", () => {
        const world = new World();
        const match = makeMatch();
        const tileMap = makeBeachMap();

        // Rich HQ far away (x=50)
        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(50 * TILE, 12 * TILE));
        const hqBuilding = new BuildingComponent("hq", "factionA", 0, "factionA");
        hqBuilding.isDropoff = true;
        hq.addComponent(hqBuilding);
        const baseStockSys = new BaseStockSystem(world, { match, tileSize: TILE });
        world.addSystem(baseStockSys);

        // Beachhead dump (x=12) with 10 steel and 0 diesel
        const dumpRes = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 12 * TILE, y: 12 * TILE,
            cargo: { steel: 10 }, deployedBy: "landing-craft"
        });
        baseStockSys.refresh();
        const hqBase = baseOfDepot(match, "factionA", hq.id);
        deliverToBase(match, "factionA", hqBase, { diesel: 200, steel: 200 });

        const supplySys = new SupplySystem(world, { match, rules: SUPPLY_RULES, tileSize: TILE });
        const dumpSys = new SupplyDumpSystem(world, { match, tileSize: TILE });
        world.addSystem(supplySys);
        world.addSystem(dumpSys);

        // Tank beside empty-diesel dump gets 0 fuel (no emergency trickle, no HQ stock leak)
        const tank = world.createEntity();
        tank.addComponent(new TransformComponent(14 * TILE, 12 * TILE));
        tank.addComponent(new UnitComponent("main-tank", "factionA", 0, "factionA"));
        tank.addComponent(new MovementComponent());
        tank.addComponent(new VelocityComponent());
        const tankHealth = new HealthComponent(200);
        tankHealth.takeDamage(50);
        tank.addComponent(tankHealth);
        const tankFuel = new FuelComponent({ capacity: 40, tank: 20 });
        tankFuel.amount = 0;
        tank.addComponent(tankFuel);
        world.refreshEntity(tank);

        world.update(1.0);
        expect(tankFuel.amount).toBe(0);
        expect(hqBase.goods.diesel).toBe(200);

        // Tank WAS repaired slowly using the dump's own steel only (integer draw with carry buffer)
        expect(tankHealth.currentHealth).toBeCloseTo(162, 1);
        expect(baseOfDepot(match, "factionA", dumpRes.entity.id).goods.steel).toBe(9);
        expect(hqBase.goods.steel).toBe(200);
    });

    test("merges into a nearby HQ base and lifts the 60-unit cap", () => {
        const world = new World();
        const match = makeMatch();
        const tileMap = makeBeachMap();
        const dumpRes = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 12 * TILE, y: 12 * TILE,
            cargo: { diesel: 50, steel: 10 }, deployedBy: "landing-craft"
        });
        expect(isStandaloneSupplyDumpBase(dumpRes.base)).toBe(true);

        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(18 * TILE, 12 * TILE));
        const hqBuilding = new BuildingComponent("hq", "factionA", 0, "factionA");
        hqBuilding.isDropoff = true;
        hq.addComponent(hqBuilding);
        world.refreshEntity(hq);

        updateBases(match, "factionA", [
            { id: dumpRes.entity.id, x: 12 * TILE, y: 12 * TILE, buildingType: "supply-dump" },
            { id: hq.id, x: 18 * TILE, y: 12 * TILE, buildingType: "hq" }
        ], 20 * TILE);

        const merged = baseOfDepot(match, "factionA", dumpRes.entity.id);
        expect(merged.id).toBe(baseOfDepot(match, "factionA", hq.id).id);
        expect(isStandaloneSupplyDumpBase(merged)).toBe(false);
        expect(merged.goods.diesel).toBe(50);

        const extra = deliverToBase(match, "factionA", merged, { diesel: 100 });
        expect(extra.delivered.diesel).toBe(100);
        expect(extra.overflow).toEqual({});
    });

    test("burns proportionally to diesel, supports enemy capture, scuttle, reload, and save/load", () => {
        const world = new World();
        const match = makeMatch();
        const tileMap = makeBeachMap();

        const d = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 12 * TILE, y: 12 * TILE,
            cargo: { diesel: 30, steel: 10 }, deployedBy: "landing-craft"
        });

        expect(computeDumpBurnDamage({ diesel: 30, steel: 10 })).toBeGreaterThan(
            computeDumpBurnDamage({ diesel: 0, steel: 40 })
        );

        // Reload (withdraw) back to a craft
        const loaded = withdrawFromSupplyDump({ match, faction: "factionA", dumpEntity: d.entity, request: { diesel: 10 } });
        expect(loaded).toEqual({ diesel: 10 });
        expect(baseOfDepot(match, "factionA", d.entity.id).goods.diesel).toBe(20);

        // Enemy engineer captures dump + remaining stock
        const cap = captureSupplyDump({ world, match, dumpEntity: d.entity, newFaction: "factionB", tileSize: TILE });
        expect(cap.ok).toBe(true);
        expect(cap.transferred).toEqual({ diesel: 20, steel: 10 });
        expect(baseOfDepot(match, "factionB", d.entity.id).goods.diesel).toBe(20);
        expect(d.entity.getComponent(SupplySourceComponent).faction).toBe("factionB");

        // Save / deserialize preserves SupplyDumpComponent
        const saved = serializeMatch({ world, match, seed: 1, tileMap });
        const restoredWorld = new World();
        deserializeMatch(saved, { world: restoredWorld });
        const restoredDump = [...restoredWorld.entities].find((e) => e.getComponent(SupplyDumpComponent));
        expect(restoredDump).toBeDefined();
        expect(restoredDump.getComponent(SupplyDumpComponent).capacity).toBe(60);

        // Nearby unit takes burn damage on scuttle
        const bystander = world.createEntity();
        bystander.addComponent(new TransformComponent(13 * TILE, 12 * TILE));
        const bHealth = new HealthComponent(200);
        bystander.addComponent(bHealth);

        const scuttle = scuttleSupplyDump({ world, match, dumpEntity: d.entity, tileSize: TILE });
        expect(scuttle.ok).toBe(true);
        expect(scuttle.burnDamage).toBeGreaterThan(0);
        expect(bHealth.currentHealth).toBeLessThan(200);
    });

    test("headless: 14 tanks stay fueled with 2 landing craft delivering diesel, and stall without", () => {
        const world = new World();
        const match = makeMatch();
        const tileMap = makeBeachMap();
        const dumpRes = deploySupplyDump({
            world, match, tileMap, faction: "factionA", x: 12 * TILE, y: 12 * TILE,
            cargo: { diesel: 24 }, deployedBy: "landing-craft"
        });
        const supplySys = new SupplySystem(world, { match, rules: SUPPLY_RULES, tileSize: TILE });
        const dumpSys = new SupplyDumpSystem(world, { match, tileSize: TILE });
        world.addSystem(supplySys);
        world.addSystem(dumpSys);

        const tanks = [];
        for (let i = 0; i < 14; i++) {
            const tank = world.createEntity();
            tank.addComponent(new TransformComponent((12 + (i % 4) * 0.5) * TILE, (12 + Math.floor(i / 4) * 0.5) * TILE));
            tank.addComponent(new UnitComponent("main-tank", "factionA", 0, "factionA"));
            tank.addComponent(new MovementComponent());
            tank.addComponent(new VelocityComponent());
            const fuel = new FuelComponent({ capacity: 30, tank: 3 });
            fuel.amount = 10;
            tank.addComponent(fuel);
            world.refreshEntity(tank);
            tanks.push({ tank, fuel });
        }

        // Phase 1: 2 landing craft keep delivering diesel every 20s -> all 14 tanks remain mobile.
        for (let sec = 0; sec < 60; sec++) {
            if (sec > 0 && sec % 20 === 0) {
                deliverToBase(match, "factionA", baseOfDepot(match, "factionA", dumpRes.entity.id), { diesel: 24 });
            }
            for (const { fuel } of tanks) fuel.burn(0.4);
            world.update(1.0);
        }
        expect(tanks.every(({ fuel }) => !fuel.stranded && fuel.amount > 0)).toBe(true);
        expect(estimateDumpDieselMinutes(match, "factionA", dumpRes.entity)).toBeGreaterThanOrEqual(0);

        // Phase 2: Deliveries stop -> tanks burn dry and strand.
        for (let sec = 0; sec < 240; sec++) {
            for (const { fuel } of tanks) fuel.burn(1.5);
            world.update(1.0);
        }
        expect(tanks.every(({ fuel }) => fuel.stranded && fuel.amount <= 0)).toBe(true);
    });
});
