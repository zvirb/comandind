/**
 * @jest-environment node
 *
 * Tests for U30: shared work-vehicle rules, priority ladder, Stop parking,
 * right-click harvest/mine/wreck/refinery-unload commands, auto-work toggle,
 * rules.json config, SaveLoad roundtrip, and deterministic hashSimState.
 */
import fs from "node:fs";
import path from "node:path";
import {
    BuildingComponent,
    CommandComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { MetalTruckComponent } from "../MetalTruckSystem.js";
import { MobileMineComponent } from "../MobileMineSystem.js";
import { WreckComponent } from "../../combat/UnitDeathSystem.js";
import { isUnderOrders } from "../haulage.js";
import {
    WORK_CLICK_ACTIONS,
    WORK_DECISION_STEPS,
    WORK_WAIT_REASONS,
    decideWorkVehicleStep,
    getWorkVehicleRules,
    isAutoWorkEnabled,
    resolveWorkClickAction
} from "../workVehicleRules.js";
import { COMMAND_TYPES, executeCommand, createCommand } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";

const RULES = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/rules.json"), "utf8")
);

function makeHarvester(world, faction = "factionA", x = 0, y = 0) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new MovementComponent(80));
    e.addComponent(new CommandComponent());
    e.addComponent(new UnitComponent("harvester", faction));
    e.getComponent(UnitComponent).playerId = faction;
    e.addComponent(new HarvesterComponent({ resourceTypes: ["crystal"], maxCapacity: 100 }));
    return e;
}

describe("U30: Work vehicles — one set of rules", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    test("rules.json exposes workVehicles timings and distances", () => {
        const cfg = getWorkVehicleRules(RULES);
        expect(cfg.thinkIntervalSeconds).toBe(1);
        expect(cfg.fleeWaitSeconds).toBe(20);
        expect(cfg.avoidDangerSeconds).toBe(180);
        expect(cfg.stuckSeconds).toBe(30);
        expect(cfg.avoidBlockedSeconds).toBe(120);
        expect(cfg.dangerRadiusTiles).toBe(10);
        expect(cfg.lowHealthRepairRatio).toBe(0.5);
        expect(cfg.safeDetourMaxRatio).toBe(2.0);
    });

    test("priority ladder: each step wins over every step below it", () => {
        const all = {
            parked: true,
            hasExplicitOrder: true,
            autoWorkEnabled: false,
            underFire: true,
            lowFuel: true,
            hasActiveWork: true,
            hasNearbySafeWork: true
        };
        expect(decideWorkVehicleStep(all)).toMatchObject({ step: WORK_DECISION_STEPS.WAIT, reason: WORK_WAIT_REASONS.PARKED });
        expect(decideWorkVehicleStep({ ...all, parked: false }).step).toBe(WORK_DECISION_STEPS.ORDER);
        expect(decideWorkVehicleStep({ ...all, parked: false, hasExplicitOrder: false }).reason).toBe(WORK_WAIT_REASONS.AUTO_OFF);
        expect(decideWorkVehicleStep({ ...all, parked: false, hasExplicitOrder: false, autoWorkEnabled: true }).step).toBe(WORK_DECISION_STEPS.DANGER);
        expect(decideWorkVehicleStep({ ...all, parked: false, hasExplicitOrder: false, autoWorkEnabled: true, underFire: false }).step).toBe(WORK_DECISION_STEPS.FUEL_REPAIR);
        expect(decideWorkVehicleStep({ ...all, parked: false, hasExplicitOrder: false, autoWorkEnabled: true, underFire: false, lowFuel: false }).step).toBe(WORK_DECISION_STEPS.WORK);
        expect(decideWorkVehicleStep({ ...all, parked: false, hasExplicitOrder: false, autoWorkEnabled: true, underFire: false, lowFuel: false, hasActiveWork: false }).step).toBe(WORK_DECISION_STEPS.SEARCH);
        expect(decideWorkVehicleStep({ parked: false, hasExplicitOrder: false, autoWorkEnabled: true, waitReason: WORK_WAIT_REASONS.NO_CRYSTAL })).toMatchObject({
            step: WORK_DECISION_STEPS.WAIT,
            reason: WORK_WAIT_REASONS.NO_CRYSTAL
        });
    });

    test("Stop keeps harvester parked across idle ticks until a new order arrives", () => {
        const world = new World();
        const harv = makeHarvester(world);
        const move = harv.getComponent(MovementComponent);

        executeCommand(
            createCommand(COMMAND_TYPES.STOP, { entityIds: [harv.id] }, { tick: 1, playerId: "factionA", seq: 0 }),
            { world, match: {} }
        );
        expect(harv.getComponent(UnitComponent).parked).toBe(true);
        expect(harv.getComponent(HarvesterComponent).parked).toBe(true);
        // Even while standing still (isMoving === false), isUnderOrders remains true!
        expect(isUnderOrders(harv, move)).toBe(true);
        expect(isUnderOrders(harv, move)).toBe(true);

        // Issuing a new move order clears the park
        executeCommand(
            createCommand(COMMAND_TYPES.MOVE, { entityIds: [harv.id], x: 200, y: 120 }, { tick: 2, playerId: "factionA", seq: 0 }),
            { world, match: {} }
        );
        expect(harv.getComponent(UnitComponent).parked).toBe(false);
        expect(harv.getComponent(HarvesterComponent).parked).toBe(false);
    });

    test("right-click resolveWorkClickAction & harvest command cover crystal, wheat, mine, wreck & refinery unload", () => {
        const world = new World();
        const harv = makeHarvester(world, "factionA", 0, 0);
        harv.getComponent(HarvesterComponent).currentLoad = 40; // half-full!

        const truck = world.createEntity();
        truck.addComponent(new TransformComponent(0, 0));
        truck.addComponent(new MovementComponent(80));
        truck.addComponent(new CommandComponent());
        truck.addComponent(new UnitComponent("mine-truck", "factionA"));
        truck.getComponent(UnitComponent).playerId = "factionA";
        truck.addComponent(new MetalTruckComponent({ currentLoad: 12 }));

        const crystal = world.createEntity();
        crystal.addComponent(new TransformComponent(100, 0));
        crystal.addComponent(new ResourceNodeComponent("crystal", 500));
        expect(resolveWorkClickAction(crystal, [harv])).toMatchObject({ command: "harvest", mode: WORK_CLICK_ACTIONS.HARVEST_CRYSTAL, cursor: "harvest" });

        const wheat = world.createEntity();
        wheat.addComponent(new TransformComponent(120, 0));
        wheat.addComponent(new ResourceNodeComponent("food", 200));
        expect(resolveWorkClickAction(wheat, [harv])).toMatchObject({ mode: WORK_CLICK_ACTIONS.HARVEST_FOOD, cursor: "harvest" });

        const mine = world.createEntity();
        mine.addComponent(new TransformComponent(140, 0));
        mine.addComponent(new MobileMineComponent());
        expect(resolveWorkClickAction(mine, [truck])).toMatchObject({ mode: WORK_CLICK_ACTIONS.WORK_MINE, cursor: "harvest" });

        const wreck = world.createEntity();
        wreck.addComponent(new TransformComponent(160, 0));
        wreck.addComponent(new WreckComponent({ unitType: "main-tank" }));
        expect(resolveWorkClickAction(wreck, [harv])).toMatchObject({ mode: WORK_CLICK_ACTIONS.SALVAGE_WRECK, cursor: "salvage" });

        const refinery = world.createEntity();
        refinery.addComponent(new TransformComponent(200, 0));
        const rb = new BuildingComponent("refinery", "factionA");
        rb.isDropoff = true;
        rb.constructing = false;
        refinery.addComponent(rb);
        expect(resolveWorkClickAction(refinery, [harv])).toMatchObject({ mode: WORK_CLICK_ACTIONS.UNLOAD_REFINERY, cursor: "unload" });

        // Executing harvest on crystal switches target immediately
        executeCommand(createCommand(COMMAND_TYPES.HARVEST, { entityIds: [harv.id], targetId: crystal.id }, { tick: 3, playerId: "factionA", seq: 0 }), { world, match: {} });
        expect(harv.getComponent(HarvesterComponent).state).toBe("moving_to_resource");

        // Executing harvest on refinery orders immediate unload even while half-full!
        executeCommand(createCommand(COMMAND_TYPES.HARVEST, { entityIds: [harv.id, truck.id], targetId: refinery.id }, { tick: 4, playerId: "factionA", seq: 0 }), { world, match: {} });
        expect(harv.getComponent(HarvesterComponent).state).toBe("returning");
        expect(harv.getComponent(HarvesterComponent).homeRefineryId).toBe(refinery.id);
        expect(truck.getComponent(MetalTruckComponent).state).toBe("returning");
        expect(truck.getComponent(MetalTruckComponent).homeRefineryId).toBe(refinery.id);
    });

    test("set_auto_work toggles automatic work per vehicle or per unit kind and persists across SaveLoad", () => {
        const world = new World();
        const match = {};
        const h1 = makeHarvester(world, "factionA", 0, 0);
        const h2 = makeHarvester(world, "factionA", 40, 0);

        // Toggle off single vehicle
        executeCommand(createCommand(COMMAND_TYPES.SET_AUTO_WORK, { entityIds: [h1.id], enabled: false }, { tick: 1, playerId: "factionA", seq: 0 }), { world, match });
        expect(isAutoWorkEnabled(h1, match)).toBe(false);
        expect(isAutoWorkEnabled(h2, match)).toBe(true);

        // Toggle off whole kind
        executeCommand(createCommand(COMMAND_TYPES.SET_AUTO_WORK, { unitType: "harvester", faction: "factionA", enabled: false }, { tick: 2, playerId: "factionA", seq: 0 }), { world, match });
        expect(isAutoWorkEnabled(h2, match)).toBe(false);

        const hashBefore = hashSimState(world);
        const saved = serializeMatch({ world, match, seed: 11 });
        const fresh = new World();
        const restored = deserializeMatch(saved, { world: fresh });
        expect(hashSimState(fresh)).toBe(hashBefore);
        expect(restored.match.autoWorkDisabledKinds.factionA.harvester).toBe(true);
    });
});
