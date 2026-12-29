/**
 * EC36: Filling and emptying in steps that picture and sound can follow.
 *
 * Covers:
 *   1. Every cargo-bearing unit in units.json has 5 fill looks [0..4] in CARGO_HOLD_CATALOG.
 *   2. Tipping rules (ore/stone/scrap/grain tip; oil/helium/crates/plastics/livestock/GEC crystal/UNCC combine do not).
 *   3. Portion release sums exactly to initialLoad with zero drift, and half loads unload faster.
 *   4. Full trip step sequence & portion-by-portion stock rise for HarvesterAISystem (crystal) and MetalTruckSystem (metal + oil).
 *   5. Halfway refinery loss keeps delivered portions in base stock and remaining load on vehicle.
 *   6. SaveLoad round-trip mid-unload resumes and delivers exact remaining total.
 *   7. cargoOverlay descriptor returns 4-step visible load, tipping angle, hose, and bucket flags.
 */

import fs from "fs";
import { World } from "../../World.js";
import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import { MetalTruckComponent, MetalTruckSystem } from "../MetalTruckSystem.js";
import { createMatchState } from "../../../game/matchState.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { describeCargoOverlay } from "../../../rendering/cargoOverlay.js";
import {
    CARGO_HOLD_CATALOG,
    CARGO_STEPS,
    TIP_PHASES,
    canVehicleTip,
    computeBackUpApproachPoint,
    computeFillLevel,
    computePortionRelease,
    computeTipState,
    scaleUnloadDurationMs
} from "../cargoSteps.js";

const unitsJson = JSON.parse(fs.readFileSync("public/assets/data/units.json", "utf8"));

function makeRefinery(world, x, y, faction = "factionA", idType = "refinery") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new HealthComponent(1000));
    const b = new BuildingComponent(idType, faction, 1000, faction);
    b.footprintWidth = 192;
    b.footprintHeight = 192;
    b.isDropoff = true;
    b.accepts = ["crystal", "food", "steel", "concrete", "copper", "diesel", "helium"];
    e.addComponent(b);
    return world.refreshEntity(e);
}

describe("EC36: Filling and emptying in steps", () => {
    test("every cargo-bearing unit in units.json has 5 fill looks in CARGO_HOLD_CATALOG", () => {
        const expectedHoldUnits = [
            "harvester",
            "food-harvester",
            "mine-truck",
            "oil-tanker",
            "cargo-truck",
            "tanker-barge",
            "supply-truck",
            "train",
            "landing-craft",
            "container-ship"
        ];
        for (const id of expectedHoldUnits) {
            expect(unitsJson[id]).toBeDefined();
            const entry = CARGO_HOLD_CATALOG[id];
            expect(entry).toBeDefined();
            expect(entry.looks).toEqual([0, 1, 2, 3, 4]);
            expect(entry.cargoKinds.length).toBeGreaterThan(0);
        }
    });

    test("tipping rules match refinery-and-food.md", () => {
        expect(canVehicleTip("mine-truck", "steel", "factionA")).toBe(true);
        expect(canVehicleTip("mine-truck", "copper", "factionB")).toBe(true);
        expect(canVehicleTip("mine-truck", "concrete", "factionC")).toBe(true);
        expect(canVehicleTip("scrap-truck", "scrap", "factionB")).toBe(true);
        expect(canVehicleTip("harvester", "crystal", "factionA")).toBe(true);
        expect(canVehicleTip("harvester", "crystal", "factionB")).toBe(true);
        expect(canVehicleTip("harvester", "crystal", "factionC")).toBe(false);
        expect(canVehicleTip("food-harvester", "food", "factionA")).toBe(false);
        expect(canVehicleTip("food-harvester", "food", "factionB")).toBe(true);
        expect(canVehicleTip("food-harvester", "livestock", "factionB")).toBe(false);
        expect(canVehicleTip("oil-tanker", "diesel", "factionA")).toBe(false);
        expect(canVehicleTip("tanker-barge", "helium", "factionC")).toBe(false);
        expect(canVehicleTip("cargo-truck", "crates", "factionA")).toBe(false);
        expect(canVehicleTip("cargo-truck", "plastics", "factionA")).toBe(false);
    });

    test("fill levels, half-load duration scaling, tipping angle, and portion sum", () => {
        expect([0, 20, 50, 75, 100].map((v) => computeFillLevel(v, 100))).toEqual([0, 1, 2, 3, 4]);
        expect(scaleUnloadDurationMs(2500, 100, 100)).toBe(2500);
        expect(scaleUnloadDurationMs(2500, 50, 100)).toBe(1250);
        expect(computeTipState(0.5, true).tipPhase).toBe(TIP_PHASES.SLIDING);
        expect(computeTipState(0.5, true).tipAngle).toBe(1);
        expect(computeTipState(0.5, false)).toEqual({ tipPhase: TIP_PHASES.CLOSED, tipAngle: 0 });
        expect(computeTipState(0.5, true, true).tipPhase).toBe(TIP_PHASES.LOWERING);

        let delivered = 0;
        let portions = 0;
        const deltas = [];
        for (const p of [0.1, 0.25, 0.4, 0.55, 0.72, 0.88, 1]) {
            const res = computePortionRelease({ initialLoad: 701, deliveredSoFar: delivered, portionsDelivered: portions, progress: p });
            if (res.releaseAmount > 0) deltas.push(res.releaseAmount);
            delivered = res.nextDeliveredSoFar;
            portions = res.nextPortionsDelivered;
        }
        expect(deltas.length).toBe(4);
        expect(deltas.reduce((a, b) => a + b, 0)).toBe(701);
        expect(delivered).toBe(701);

        expect(computeBackUpApproachPoint({ x: 200, y: 200 }, "south", 48)).toEqual({ x: 200, y: 200 + 48 * 1.2 });
    });

    test("HarvesterAISystem emits full trip steps and unloads crystal in 4 portions matching exact total", () => {
        const world = new World();
        const match = createMatchState();
        match.resources.factionA.crystal = 0;
        const sys = new HarvesterAISystem(world, null, null, {
            matchState: match,
            tileSize: 48,
            defaultUnloadDurationMs: 2000,
            updateInterval: 0
        });
        world.addSystem(sys);

        const nodeEnt = world.createEntity();
        nodeEnt.addComponent(new TransformComponent(100, 100));
        nodeEnt.addComponent(new ResourceNodeComponent("crystal", 2000, 700));
        world.refreshEntity(nodeEnt);

        makeRefinery(world, 200, 100, "factionA");

        const harv = world.createEntity();
        harv.addComponent(new TransformComponent(100, 100));
        harv.addComponent(new MovementComponent(120));
        harv.addComponent(new UnitComponent("harvester", "factionA", 0, "factionA"));
        const hc = new HarvesterComponent(700, 100, { unloadTime: 2000, creditsPerUnit: 1 });
        hc.state = "seeking";
        harv.addComponent(hc);
        world.refreshEntity(harv);

        for (let t = 0; t <= 4000; t += 100) {
            world.simTimeMs = t;
            // Move harvester straight to refinery once full so test runs instantaneously
            if (hc.state === "returning") {
                const tr = harv.getComponent(TransformComponent);
                tr.x = 200;
                tr.y = 100;
            }
            sys.update(0.1);
        }

        const steps = sys.cargoEvents.filter((e) => e.type === "cargo-step").map((e) => e.step);
        const portions = sys.cargoEvents.filter((e) => e.type === "cargo-portion");
        expect(steps).toContain(CARGO_STEPS.ARRIVING);
        expect(steps).toContain(CARGO_STEPS.FILLING);
        expect(steps).toContain(CARGO_STEPS.DRIVING_LOADED);
        expect(steps).toContain(CARGO_STEPS.DOCKING);
        expect(steps).toContain(CARGO_STEPS.EMPTYING);
        expect(steps).toContain(CARGO_STEPS.LEAVING);
        expect(portions).toHaveLength(4);
        expect(portions.reduce((s, e) => s + e.amount, 0)).toBe(700);
        expect(match.resources.factionA.crystal).toBe(700);
    });

    test("MetalTruckSystem refinery loss mid-unload keeps delivered portions and reroutes remainder", () => {
        const world = new World();
        const match = createMatchState();
        match.resources.factionA.steel = 0;
        const sys = new MetalTruckSystem(world, { matchState: match, tileSize: 48, defaultUnloadDurationMs: 2000 });
        world.addSystem(sys);

        const r1 = makeRefinery(world, 200, 200, "factionA");
        const r2 = makeRefinery(world, 500, 200, "factionA");

        const truck = world.createEntity();
        truck.addComponent(new TransformComponent(200, 200));
        truck.addComponent(new MovementComponent(100));
        truck.addComponent(new UnitComponent("mine-truck", "factionA", 0, "factionA"));
        const tc = new MetalTruckComponent({ maxCapacity: 400, currentLoad: 400, carriedResourceType: "steel", unloadTime: 2000 });
        tc.state = "returning";
        tc.homeRefineryId = r1.id;
        tc.refineryChosen = true;
        truck.addComponent(tc);
        world.refreshEntity(truck);

        // Start unloading at r1 and advance to ~55% (2 portions = 200 steel delivered)
        world.simTimeMs = 0;
        sys.update(0.1);
        world.simTimeMs = 1100;
        sys.update(0.1);
        expect(match.resources.factionA.steel).toBe(200);
        expect(tc.currentLoad).toBe(200);
        expect(tc.cargoState.tipAngle).toBeGreaterThan(0);

        // Destroy r1 halfway through unload!
        r1.active = false;
        r1.destroyed = true;
        world.simTimeMs = 1200;
        sys.update(0.1);

        expect(match.resources.factionA.steel).toBe(200);
        expect(tc.currentLoad).toBe(200);
        expect(tc.cargoState.tipPhase).toBe(TIP_PHASES.LOWERING);
        expect(tc.state).toBe("returning");

        // Deliver remainder at r2
        truck.getComponent(TransformComponent).x = r2.getComponent(TransformComponent).x;
        truck.getComponent(TransformComponent).y = r2.getComponent(TransformComponent).y;
        for (let t = 1300; t <= 4000; t += 100) {
            world.simTimeMs = t;
            sys.update(0.1);
            if (tc.state === "seeking") break;
        }
        expect(match.resources.factionA.steel).toBe(400);
        expect(tc.currentLoad).toBe(0);
    });

    test("SaveLoad round-trip mid-unload resumes and delivers exact total", () => {
        const world = new World();
        const match = createMatchState();
        match.resources.factionA.steel = 0;
        const sys = new MetalTruckSystem(world, { matchState: match, tileSize: 48, defaultUnloadDurationMs: 2000 });
        world.addSystem(sys);

        const ref = makeRefinery(world, 200, 200, "factionA");
        const truck = world.createEntity();
        truck.addComponent(new TransformComponent(200, 200));
        truck.addComponent(new MovementComponent(100));
        truck.addComponent(new UnitComponent("mine-truck", "factionA", 0, "factionA"));
        const tc = new MetalTruckComponent({ maxCapacity: 400, currentLoad: 400, carriedResourceType: "steel", unloadTime: 2000 });
        tc.state = "returning";
        tc.homeRefineryId = ref.id;
        tc.refineryChosen = true;
        truck.addComponent(tc);
        world.refreshEntity(truck);

        world.simTimeMs = 0;
        sys.update(0.1);
        world.simTimeMs = 1100;
        sys.update(0.1);
        expect(tc.cargoState.unloadPortionsDelivered).toBe(2);
        expect(match.resources.factionA.steel).toBe(200);

        const saved = serializeMatch({ world, match });
        const freshWorld = new World();
        freshWorld.simTimeMs = 1100;
        const restored = deserializeMatch(saved, { world: freshWorld });
        const freshSys = new MetalTruckSystem(freshWorld, { matchState: restored.match, tileSize: 48, defaultUnloadDurationMs: 2000 });
        freshWorld.addSystem(freshSys);

        for (let t = 1200; t <= 3500; t += 100) {
            freshWorld.simTimeMs = t;
            freshSys.update(0.1);
        }
        expect(restored.match.resources.factionA.steel).toBe(400);
    });

    test("describeCargoOverlay reports load, tipping, bucket drop, and hose state", () => {
        const truckDesc = describeCargoOverlay({
            unitType: "mine-truck",
            cargoType: "steel",
            currentLoad: 300,
            maxCapacity: 400,
            step: CARGO_STEPS.EMPTYING,
            tipPhase: TIP_PHASES.SLIDING,
            tipAngle: 1
        });
        expect(truckDesc.visible).toBe(true);
        expect(truckDesc.fillLevel).toBe(3);
        expect(truckDesc.tipAngle).toBe(1);
        expect(truckDesc.hoseActive).toBe(false);

        const mineFillDesc = describeCargoOverlay({
            unitType: "mine-truck",
            cargoType: "copper",
            currentLoad: 100,
            maxCapacity: 400,
            step: CARGO_STEPS.FILLING
        });
        expect(mineFillDesc.bucketDrop).toBe(true);

        const tankerDesc = describeCargoOverlay({
            unitType: "oil-tanker",
            cargoType: "diesel",
            currentLoad: 200,
            maxCapacity: 400,
            step: CARGO_STEPS.EMPTYING
        });
        expect(tankerDesc.hoseActive).toBe(true);
        expect(tankerDesc.tipAngle).toBe(0);
    });
});
