/**
 * @jest-environment node
 */

/**
 * Deterministic tests for EC28 convoy raiding & recoverable haulage crates:
 * - Crate drop shares (UNCC Armoured Harvester low spill vs NALF Fast Harvester
 *   & unarmoured trucks high salvage, 1-3 crate split, empty drops 0)
 * - Compatible hauler pickup loading directly into `currentLoad`
 * - Combat/scout raider carry (`unit.raidedCargo`) & EC22 base-return credit
 * - Fuel crate refueling (clearing `stranded`)
 * - Crate expiry, SaveLoad persistence, and deterministic `hashSimState`
 */

import { readFileSync } from "fs";
import { join } from "path";
import { World } from "../../World.js";
import {
    BuildingComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { HarvesterComponent } from "../../ResourceComponents.js";
import { MetalTruckComponent } from "../MetalTruckSystem.js";
import { UnitDeathSystem } from "../../combat/UnitDeathSystem.js";
import { FuelComponent, SupplySourceComponent } from "../../supply/fuel.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import { createMatchState } from "../../../game/matchState.js";
import { BASE_REACH_TILES, updateBases } from "../../../game/baseStocks.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { HaulageCrateSystem } from "../HaulageCrateSystem.js";

const TILE = 48;
const rulesData = JSON.parse(readFileSync(join(process.cwd(), "public/assets/data/rules.json"), "utf8"));
const unitsData = JSON.parse(readFileSync(join(process.cwd(), "public/assets/data/units.json"), "utf8"));

function makeSetup() {
    const players = [
        { id: "player1", faction: "factionA", isHuman: true, team: "none", colorIndex: 0 },
        { id: "player2", faction: "factionB", isHuman: false, aiDifficulty: "normal", team: "none", colorIndex: 1 }
    ];
    const match = createMatchState({ players, startingCredits: 500 });
    const tileMap = new TileMap({ width: 64, height: 64, tileSize: TILE, biome: "temperate" });
    tileMap.terrain.fill(TERRAIN.GROUND);
    const world = new World({ seed: 1950 });
    world.match = match;
    world.players = players;
    world.tileMap = tileMap;
    const deathSystem = new UnitDeathSystem(world, { unitDefs: unitsData });
    const crateSystem = new HaulageCrateSystem(world, {
        match,
        tileMap,
        tileSize: TILE,
        unitDefs: unitsData,
        rules: rulesData.convoyRaiding
    });
    world.addSystem(deathSystem);
    world.addSystem(crateSystem);
    return { world, match, tileMap, deathSystem, crateSystem };
}

function spawnVehicle(world, { type, faction, playerId, tx, ty }) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(200, "light"));
    e.addComponent(new UnitComponent(type, faction, 100, playerId));
    world.refreshEntity(e);
    return e;
}

describe("EC28 HaulageCrateSystem", () => {
    test("UNCC Armoured Harvester drops 25% while NALF Fast Harvester and trucks drop 75% across 1-3 crates", () => {
        const { world, crateSystem } = makeSetup();

        // Empty harvester drops 0 crates.
        const empty = spawnVehicle(world, { type: "harvester", faction: "factionA", playerId: "player1", tx: 10, ty: 10 });
        empty.addComponent(new HarvesterComponent(100));
        empty.getComponent(HealthComponent).isDead = true;
        empty.getComponent(HealthComponent).currentHealth = 0;

        // Loaded UNCC Armoured Harvester (20 crystal -> 25% = 5 crystal).
        const unHarv = spawnVehicle(world, { type: "harvester", faction: "factionA", playerId: "player1", tx: 16, ty: 10 });
        const uh = new HarvesterComponent(100);
        uh.currentLoad = 20;
        uh.carriedResourceType = "crystal";
        unHarv.addComponent(uh);
        unHarv.getComponent(HealthComponent).isDead = true;
        unHarv.getComponent(HealthComponent).currentHealth = 0;

        // Loaded NALF Fast Harvester (20 crystal -> 75% = 15 crystal).
        const frontHarv = spawnVehicle(world, { type: "harvester", faction: "factionB", playerId: "player2", tx: 24, ty: 10 });
        const fh = new HarvesterComponent(100);
        fh.currentLoad = 20;
        fh.carriedResourceType = "crystal";
        frontHarv.addComponent(fh);
        frontHarv.getComponent(HealthComponent).isDead = true;
        frontHarv.getComponent(HealthComponent).currentHealth = 0;

        // Loaded unarmoured mine-truck (24 steel -> 75% = 18 steel, split across 3 crates).
        const metalTruck = spawnVehicle(world, { type: "mine-truck", faction: "factionA", playerId: "player1", tx: 32, ty: 10 });
        const mt = new MetalTruckComponent({ currentLoad: 24, carriedResourceType: "steel" });
        metalTruck.addComponent(mt);
        metalTruck.getComponent(HealthComponent).isDead = true;
        metalTruck.getComponent(HealthComponent).currentHealth = 0;

        world.update(0.1);

        const unCrates = crateSystem.crates.filter((c) => c.ownerSide === "player1" && c.resourceType === "crystal");
        const frontCrates = crateSystem.crates.filter((c) => c.ownerSide === "player2" && c.resourceType === "crystal");
        const steelCrates = crateSystem.crates.filter((c) => c.resourceType === "steel");

        expect(unCrates.reduce((s, c) => s + c.amount, 0)).toBe(5);
        expect(frontCrates.reduce((s, c) => s + c.amount, 0)).toBe(15);
        expect(steelCrates.reduce((s, c) => s + c.amount, 0)).toBe(18);
        expect(steelCrates.length).toBeGreaterThanOrEqual(1);
        expect(steelCrates.length).toBeLessThanOrEqual(3);
    });

    test("compatible hauler loads crate directly; enemy raider carries raidedCargo until reaching EC22 base radius", () => {
        const { world, match, crateSystem } = makeSetup();

        // Friendly depot for player2 at (40, 40).
        const hq2 = world.createEntity();
        hq2.addComponent(new TransformComponent(40.5 * TILE, 40.5 * TILE));
        const b2 = new BuildingComponent("hq", "factionB", 0, "player2");
        b2.isHeadquarters = true;
        hq2.addComponent(b2);
        world.refreshEntity(hq2);
        updateBases(match, "player2", [{ id: hq2.id, x: 40.5 * TILE, y: 40.5 * TILE }], BASE_REACH_TILES * TILE);

        const startCrystal = match.resources.player2.crystal;
        const startSteel = match.resources.player2.steel;

        // Destroy a UNCC mine-truck at (10, 10) carrying 20 steel.
        const victimTruck = spawnVehicle(world, { type: "mine-truck", faction: "factionA", playerId: "player1", tx: 10, ty: 10 });
        victimTruck.addComponent(new MetalTruckComponent({ currentLoad: 20, carriedResourceType: "steel" }));
        victimTruck.getComponent(HealthComponent).isDead = true;
        victimTruck.getComponent(HealthComponent).currentHealth = 0;

        // Destroy a UNCC harvester at (14, 10) carrying 20 crystal.
        const victimHarv = spawnVehicle(world, { type: "harvester", faction: "factionA", playerId: "player1", tx: 14, ty: 10 });
        const vh = new HarvesterComponent(100);
        vh.currentLoad = 20;
        vh.carriedResourceType = "crystal";
        victimHarv.addComponent(vh);
        victimHarv.getComponent(HealthComponent).isDead = true;
        victimHarv.getComponent(HealthComponent).currentHealth = 0;

        world.update(0.1);
        const steelTotal = crateSystem.crates.filter((c) => c.resourceType === "steel").reduce((s, c) => s + c.amount, 0);
        expect(steelTotal).toBe(15);

        // Compatible enemy harvester drives onto crystal crate -> loaded into HarvesterComponent.currentLoad.
        const raiderHarv = spawnVehicle(world, { type: "harvester", faction: "factionB", playerId: "player2", tx: 14, ty: 10 });
        raiderHarv.addComponent(new HarvesterComponent(100));
        // Enemy scout drives onto steel crates -> held in UnitComponent.raidedCargo, NOT credited yet.
        const raiderScout = spawnVehicle(world, { type: "scout", faction: "factionB", playerId: "player2", tx: 10, ty: 10 });

        world.update(0.1);
        expect(raiderHarv.getComponent(HarvesterComponent).currentLoad).toBe(5);
        expect(raiderScout.getComponent(UnitComponent).raidedCargo.steel).toBe(15);
        expect(match.resources.player2.steel).toBe(startSteel);
        expect(match.resources.player2.crystal).toBe(startCrystal);

        // Scout drives within EC22 BASE_REACH_TILES of hq2 -> steel is credited to base stock!
        raiderScout.getComponent(TransformComponent).x = 38.5 * TILE;
        raiderScout.getComponent(TransformComponent).y = 40.5 * TILE;
        world.update(0.1);

        expect(raiderScout.getComponent(UnitComponent).raidedCargo).toBeNull();
        expect(match.resources.player2.steel).toBe(startSteel + 15);
    });

    test("fuel crates from destroyed supply-truck refuel stranded vehicles", () => {
        const { world, crateSystem } = makeSetup();

        const supplyTruck = spawnVehicle(world, { type: "supply-truck", faction: "factionA", playerId: "player1", tx: 12, ty: 12 });
        supplyTruck.addComponent(new SupplySourceComponent({ fromStockpile: false, stock: 20, capacity: 20 }));
        supplyTruck.getComponent(HealthComponent).isDead = true;
        supplyTruck.getComponent(HealthComponent).currentHealth = 0;

        world.update(0.1);
        expect(crateSystem.crates.some((c) => c.kind === "fuel")).toBe(true);

        const strandedTank = spawnVehicle(world, { type: "main-tank", faction: "factionB", playerId: "player2", tx: 12, ty: 12 });
        const fuel = new FuelComponent({ range: 100, tank: 10 });
        fuel.amount = 0;
        fuel.stranded = true;
        strandedTank.addComponent(fuel);

        world.update(0.1);
        expect(fuel.amount).toBeGreaterThan(0);
        expect(fuel.stranded).toBe(false);
    });

    test("crates expire cleanly and SaveLoad + hashSimState preserve mid-raid crates and raidedCargo", () => {
        const a = makeSetup();
        const truck = spawnVehicle(a.world, { type: "mine-truck", faction: "factionA", playerId: "player1", tx: 15, ty: 15 });
        truck.addComponent(new MetalTruckComponent({ currentLoad: 16, carriedResourceType: "copper" }));
        truck.getComponent(HealthComponent).isDead = true;
        truck.getComponent(HealthComponent).currentHealth = 0;

        const raider = spawnVehicle(a.world, { type: "scout", faction: "factionB", playerId: "player2", tx: 30, ty: 30 });
        raider.getComponent(UnitComponent).raidedCargo = { steel: 7 };

        a.world.update(0.1);
        expect(a.crateSystem.crates.length).toBeGreaterThan(0);
        const hashBefore = hashSimState(a.world);

        const saved = serializeMatch({ world: a.world, match: a.match, tileMap: a.tileMap });
        const b = makeSetup();
        b.crateSystem.crates = [];
        const loaded = deserializeMatch(saved, { world: b.world });
        b.world.tileMap = loaded.tileMap;
        expect(loaded.world.haulageCrateSystem.crates.length).toBe(a.crateSystem.crates.length);
        const restoredRaider = Array.from(loaded.world.entities).find((e) => e.getComponent(UnitComponent)?.unitType === "scout");
        expect(restoredRaider?.getComponent(UnitComponent)?.raidedCargo).toEqual({ steel: 7 });
        expect(hashSimState(loaded.world)).toBe(hashBefore);

        // Advance past crateLifetimeMs -> uncollected crates expire.
        a.world.simTimeMs += rulesData.convoyRaiding.crateLifetimeMs + 100;
        a.world.update(0.1);
        expect(a.crateSystem.crates).toHaveLength(0);
    });
});
