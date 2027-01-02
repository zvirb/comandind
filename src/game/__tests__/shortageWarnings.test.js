/**
 * @jest-environment node
 *
 * Comprehensive gate tests for EC52: Low on something: one clear warning, never a hundred.
 */

import fs from "node:fs";
import { hashSimState } from "../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { AircraftComponent } from "../../ecs/air/AirUnits.js";
import { REPAIR_STATES, RepairSystem } from "../../ecs/combat/RepairSystem.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { FarmComponent } from "../../ecs/ResourceComponents.js";
import { FuelComponent, SupplySourceComponent } from "../../ecs/supply/fuel.js";
import { SupplySystem } from "../../ecs/supply/SupplySystem.js";
import { Entity } from "../../ecs/Entity.js";
import { World } from "../../ecs/World.js";
import { baseAt, basesOf } from "../baseStocks.js";
import { createMatchState, getFactionResources } from "../matchState.js";
import {
    SHORTAGE_WARNING_IDS,
    ShortageTracker,
    playShortageAudio
} from "../shortageWarnings.js";

const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8"));
const T = 48;

function makeWorld(match) {
    match.construction ??= {};
    for (const side of ["factionA", "factionB", "factionC"]) {
        match.construction[side] ??= { queue: { items: [] }, ready: [], unitQueues: {} };
    }
    const world = new World();
    world.simTimeMs = 0;
    const baseSystem = {
        yardsOf: (side) => [...world.entities].filter((e) => {
            const b = e.getComponent(BuildingComponent);
            return e.active && b && (b.playerId ?? b.faction) === side && b.buildingType === "hq";
        }),
        producersOf: (side, cap) => [...world.entities].filter((e) => {
            const b = e.getComponent(BuildingComponent);
            return e.active && b && (b.playerId ?? b.faction) === side && ((cap === "build-vehicles" && b.buildingType === "factory") || (cap === "build-infantry" && b.buildingType === "barracks"));
        })
    };
    const addBuilding = (type, tx, ty, side = "factionA", opts = {}) => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent(tx * T, ty * T));
        e.addComponent(new HealthComponent(opts.maxHp ?? 1000));
        const b = new BuildingComponent(type, side, 500, side);
        b.constructing = false;
        b.powered = opts.powered !== false;
        b.costs = opts.costs ?? { concrete: 20, steel: 20 };
        e.addComponent(b);
        if (opts.hasSupply) e.addComponent(new SupplySourceComponent({ fromStockpile: true, radius: 5, fillSeconds: 8 }));
        if (opts.hasFarm) e.addComponent(new FarmComponent(tx, ty, 3, 3));
        if (opts.hasCombat) e.addComponent(new CombatComponent(20, 5 * T, 1));
        if (b.buildingType === "hq" || b.buildingType === "refinery") {
            match.bases ??= {};
            match.bases[side] ??= [];
            match.bases[side].push({
                id: e.id,
                depots: [{ id: e.id, x: tx * T, y: ty * T }],
                goods: opts.goods ?? { food: 30, concrete: 30, steel: 30, diesel: 0, copper: 0, crystal: 0, plastics: 0, helium: 0 }
            });
        }
        world.refreshEntity(e);
        return e;
    };
    const addVehicle = (unitType, tx, ty, side = "factionA", opts = {}) => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent(tx * T, ty * T));
        e.addComponent(new HealthComponent(200));
        const u = new UnitComponent(unitType, side, 400, side);
        u.costs = { steel: 20 };
        e.addComponent(u);
        e.addComponent(new MovementComponent());
        e.addComponent(new CommandComponent());
        const fuel = new FuelComponent({ range: 100, tank: 2 });
        fuel.amount = opts.fuelAmount ?? 0;
        fuel.stranded = (opts.fuelAmount ?? 0) <= 0;
        e.addComponent(fuel);
        if (opts.armed !== false) e.addComponent(new CombatComponent(20, 5 * T, 1));
        if (opts.ammo !== undefined) e.getComponent(CombatComponent).ammo = opts.ammo;
        world.refreshEntity(e);
        return e;
    };
    return { world, baseSystem, addBuilding, addVehicle };
}

function stepTracker(tracker, { world, match, baseSystem, powerSystem = null, repairSystem = null, supplySystem = null, seconds = 1, buildingDefs = null, unitDefs = null }) {
    const out = [];
    for (let s = 0; s < seconds; s++) {
        world.simTimeMs += 1000;
        world.tick += 15;
        out.push(...tracker.step({
            world, match, baseSystem, powerSystem, repairSystem, supplySystem, buildingDefs, unitDefs, tileSize: T
        }));
    }
    return out;
}

describe("EC52: unified shortage warnings", () => {
    test("200 empty vehicles trying to refuel for 10 minutes give 1 warning and 1 five-minute reminder", () => {
        const match = createMatchState({ startingResources: { food: 30, concrete: 30, steel: 30, diesel: 0 } });
        const { world, baseSystem, addBuilding, addVehicle } = makeWorld(match);
        addBuilding("hq", 10, 10, "factionA", { hasSupply: true, goods: { food: 30, concrete: 30, steel: 30, diesel: 0 } });
        const tracker = new ShortageTracker({ rules });
        const vehicles = [];
        for (let i = 0; i < 200; i++) {
            const v = addVehicle("main-tank", 12 + (i % 20), 12 + Math.floor(i / 20), "factionA", { fuelAmount: 0 });
            v.getComponent(CommandComponent).issueCommand("refuel");
            vehicles.push(v);
            tracker.notifySupplyEvent({ type: "fuel:no_supply", entityId: v.id, faction: "factionA" }, match, world.simTimeMs);
        }

        const events = stepTracker(tracker, { world, match, baseSystem, seconds: 600 });
        expect(events).toHaveLength(2);
        expect(events[0]).toMatchObject({
            warningId: "low-diesel",
            resource: "diesel",
            stoppedCount: 200,
            isReminder: false,
            help: "Build an oil rig or trade for diesel."
        });
        expect(events[0].detail).toBe("200 vehicles stopped.");
        expect(events[1]).toMatchObject({
            warningId: "low-diesel",
            resource: "diesel",
            stoppedCount: 200,
            isReminder: true
        });
        expect(events[1].timeMs - events[0].timeMs).toBeGreaterThanOrEqual(300000);
    });

    test("each stop kind names the right resource/id, including Geneva clean-energy fuel, ammo, repair, research, plant, mine, farm, and power", () => {
        // 1. Geneva vehicle running on clean energy
        const gecMatch = createMatchState({ startingResources: { diesel: 0, "clean-energy": 0, steel: 30 } });
        gecMatch.upgrades = { factionC: ["synthetic-catalytic-fuel"] };
        const gec = makeWorld(gecMatch);
        gec.addBuilding("hq", 10, 10, "factionC", { goods: { diesel: 0, steel: 30 } });
        gec.addVehicle("main-tank", 12, 12, "factionC", { fuelAmount: 0 });
        const gecSupply = new SupplySystem(gec.world, { match: gecMatch, rules: rules.supply, upgrades: rules.upgrades, tileSize: T });
        const gecTracker = new ShortageTracker({ rules });
        const gecEvs = stepTracker(gecTracker, { world: gec.world, match: gecMatch, baseSystem: gec.baseSystem, supplySystem: gecSupply, seconds: 2 });
        expect(gecEvs).toHaveLength(1);
        expect(gecEvs[0].warningId).toBe("low-clean-energy");
        expect(gecEvs[0].detail).toBe("1 vehicle out of power.");

        // 2. Vehicles empty while base has ample diesel -> vehicles-out-of-fuel
        const fieldMatch = createMatchState({ startingResources: { diesel: 50, steel: 30 } });
        const field = makeWorld(fieldMatch);
        field.addBuilding("hq", 10, 10, "factionA", { goods: { diesel: 50, steel: 30 } });
        field.addVehicle("main-tank", 20, 20, "factionA", { fuelAmount: 0 });
        const fieldEvs = stepTracker(new ShortageTracker({ rules }), { world: field.world, match: fieldMatch, baseSystem: field.baseSystem, seconds: 2 });
        expect(fieldEvs[0].warningId).toBe("vehicles-out-of-fuel");

        // 3. Finite ammo & aircraft ammo -> low-ammo
        const ammoMatch = createMatchState({ startingResources: { steel: 30 } });
        const ammo = makeWorld(ammoMatch);
        ammo.addBuilding("hq", 10, 10, "factionA");
        const gun = ammo.addVehicle("main-tank", 12, 12, "factionA", { fuelAmount: 100, ammo: 0 });
        const plane = ammo.world.createEntity();
        plane.addComponent(new TransformComponent(13 * T, 12 * T));
        plane.addComponent(new UnitComponent("orca", "factionA", 800, "factionA"));
        plane.addComponent(new AircraftComponent("orca", { ammo: 0, maxAmmo: 6, state: "flying" }));
        ammo.world.refreshEntity(plane);
        expect(gun.getComponent(CombatComponent).ammo).toBe(0);
        const ammoEvs = stepTracker(new ShortageTracker({ rules }), { world: ammo.world, match: ammoMatch, baseSystem: ammo.baseSystem, seconds: 2 });
        expect(ammoEvs[0]).toMatchObject({ warningId: "low-ammo", resource: "ammo", stoppedCount: 2 });

        // 4. Unpowered defence / base without power
        const pwrMatch = createMatchState({ startingResources: { steel: 30 } });
        const pwr = makeWorld(pwrMatch);
        pwr.addBuilding("hq", 10, 10, "factionA");
        pwr.addBuilding("turret", 12, 10, "factionA", { powered: false });
        const powerSystem = { powerOf: () => ({ total: { totalProduced: 0, totalConsumed: 20 } }) };
        const pwrEvs = stepTracker(new ShortageTracker({ rules }), { world: pwr.world, match: pwrMatch, baseSystem: pwr.baseSystem, powerSystem, seconds: 2 });
        expect(pwrEvs[0]).toMatchObject({ warningId: "base-without-power", resource: "power", stopsDefence: true });

        // 5. Repair waiting for concrete -> low-concrete
        const repMatch = createMatchState({ startingResources: { concrete: 0, steel: 20 } });
        const rep = makeWorld(repMatch);
        const damaged = rep.addBuilding("hq", 10, 10, "factionA", { goods: { concrete: 0, steel: 20 } });
        damaged.getComponent(HealthComponent).currentHealth = 500;
        const repairSystem = new RepairSystem(rep.world, { match: repMatch, rules: rules.repair, tileSize: T });
        repairSystem.states.set(damaged, REPAIR_STATES.WAITING);
        repairSystem.missingByEntity.set(damaged, "concrete");
        const repEvs = stepTracker(new ShortageTracker({ rules }), { world: rep.world, match: repMatch, baseSystem: rep.baseSystem, repairSystem, seconds: 2 });
        expect(repEvs[0]).toMatchObject({ warningId: "low-concrete", resource: "concrete" });
        expect(repEvs[0].detail).toBe("1 repair waiting.");

        // 6. Tier research paused on copper
        const resMatch = createMatchState({ startingResources: { steel: 20, copper: 0 }, researchedTiers: [1, 2] });
        const resW = makeWorld(resMatch);
        const hq = resW.addBuilding("hq", 10, 10, "factionA", { goods: { steel: 20, copper: 0 } });
        resMatch.tierResearch = { factionA: { paused: true, missingResource: "copper", hqId: hq.id, hqX: 10 * T, hqY: 10 * T } };
        const resEvs = stepTracker(new ShortageTracker({ rules }), { world: resW.world, match: resMatch, baseSystem: resW.baseSystem, seconds: 2 });
        expect(resEvs[0]).toMatchObject({ warningId: "low-copper", resource: "copper" });
        expect(resEvs[0].detail).toBe("Research waiting.");

        // 7. Petrochem plant without diesel, spent mine on steel, empty Tier 1 farm after grace window
        const pMatch = createMatchState({ startingResources: { diesel: 0, steel: 20, food: 20 } });
        const pw = makeWorld(pMatch);
        pw.addBuilding("hq", 10, 10, "factionA", { goods: { diesel: 0, steel: 20, food: 20 } });
        pw.addBuilding("petrochem", 11, 11, "factionA");
        const spent = pw.world.createEntity();
        spent.addComponent(new TransformComponent(12 * T, 11 * T));
        spent.addComponent(new UnitComponent("mobile-mine", "factionA", 300, "factionA"));
        const mc = new MobileMineComponent();
        mc.unpacked = true;
        mc.resourceType = "steel";
        mc.isSpent = () => true;
        spent.addComponent(mc);
        pw.world.refreshEntity(spent);
        pw.addBuilding("farm", 13, 11, "factionA", { hasFarm: true });
        const pTracker = new ShortageTracker({ rules });
        const pEvs = stepTracker(pTracker, { world: pw.world, match: pMatch, baseSystem: pw.baseSystem, seconds: 70 });
        expect(pEvs.map((e) => e.warningId)).toEqual(expect.arrayContaining(["low-diesel", "low-steel", "farm-without-animals"]));
    });

    test("predictive warning fires once ~2 minutes before stock runs out", () => {
        const match = createMatchState({ startingResources: { diesel: 30 } });
        const { world, baseSystem, addBuilding } = makeWorld(match);
        const hq = addBuilding("hq", 10, 10, "factionA", { goods: { diesel: 30 } });
        const tracker = new ShortageTracker({ rules });
        const base = baseAt(match, "factionA", hq.getComponent(TransformComponent).x, hq.getComponent(TransformComponent).y);
        const all = [];
        for (let s = 0; s < 25; s++) {
            base.goods.diesel = Math.max(0, 30 - s * 0.5); // 30/min burn -> < 60s left
            all.push(...stepTracker(tracker, { world, match, baseSystem, seconds: 1 }));
        }
        expect(all.filter((e) => e.isPredictive && e.warningId === "low-diesel")).toHaveLength(1);
    });

    test("recovery requires stock well above margin for 30 continuous seconds before re-warning", () => {
        const match = createMatchState({ startingResources: { steel: 0 } });
        const { world, baseSystem, addBuilding } = makeWorld(match);
        const hq = addBuilding("hq", 10, 10, "factionA", { goods: { steel: 0 } });
        match.construction.factionA.queue = {
            items: [{ itemId: "turret", payer: hq.id, paused: true, missingResource: "steel" }],
            linesOf: () => new Map([[hq.id, [{ itemId: "turret", payer: hq.id, paused: true, missingResource: "steel" }]]])
        };
        const tracker = new ShortageTracker({ rules });
        const base = basesOf(match, "factionA")[0];

        expect(stepTracker(tracker, { world, match, baseSystem, seconds: 2 })).toHaveLength(1);

        // Brief bounce above margin for only 15s -> must NOT reset
        match.construction.factionA.queue.items = [];
        base.goods.steel = 40;
        expect(stepTracker(tracker, { world, match, baseSystem, seconds: 15 })).toHaveLength(0);

        // Drops short again -> same episode, NO new warning
        base.goods.steel = 0;
        match.construction.factionA.queue.items = [{ itemId: "turret", payer: hq.id, paused: true, missingResource: "steel" }];
        expect(stepTracker(tracker, { world, match, baseSystem, seconds: 10 })).toHaveLength(0);

        // Real recovery: >= 15 steel for full 30s
        match.construction.factionA.queue.items = [];
        base.goods.steel = 40;
        expect(stepTracker(tracker, { world, match, baseSystem, seconds: 32 })).toHaveLength(0);

        // Subsequent shortage warns freshly!
        base.goods.steel = 0;
        match.construction.factionA.queue.items = [{ itemId: "turret", payer: hq.id, paused: true, missingResource: "steel" }];
        expect(stepTracker(tracker, { world, match, baseSystem, seconds: 2 })).toHaveLength(1);
    });

    test("two bases warn separately, and two resources space warnings >= 8s with most serious first", () => {
        const match = createMatchState({ startingResources: { steel: 0, diesel: 0 } });
        const { world, baseSystem, addBuilding, addVehicle } = makeWorld(match);
        const hq1 = addBuilding("hq", 5, 5, "factionA", { goods: { steel: 0, diesel: 0 } });
        const hq2 = addBuilding("hq", 40, 40, "factionA", { goods: { steel: 0, diesel: 0 } });
        addBuilding("turret", 6, 5, "factionA", { powered: false });
        addVehicle("main-tank", 41, 41, "factionA", { fuelAmount: 0 });
        match.construction.factionA.queue = {
            items: [{ itemId: "farm", payer: hq1.id, paused: true, missingResource: "steel" }],
            linesOf: () => new Map([
                [hq1.id, [{ itemId: "farm", payer: hq1.id, paused: true, missingResource: "steel" }]],
                [hq2.id, [{ itemId: "farm", payer: hq2.id, paused: true, missingResource: "steel" }]]
            ])
        };
        const tracker = new ShortageTracker({ rules });
        const evs = stepTracker(tracker, { world, match, baseSystem, seconds: 40 });
        expect(evs.length).toBeGreaterThanOrEqual(4);
        // Most serious first: power disables turret before civilian steel build
        expect(evs[0].resource).toBe("power");
        for (let i = 1; i < evs.length; i++) {
            expect(evs[i].timeMs - evs[i - 1].timeMs).toBeGreaterThanOrEqual(8000);
        }
        const steelBases = new Set(evs.filter((e) => e.resource === "steel").map((e) => e.baseId));
        expect(steelBases.size).toBe(2);
    });

    test("under attack silences non-defence shortages while still warning defence shortages", () => {
        const match = createMatchState({ startingResources: { steel: 0 } });
        const { world, baseSystem, addBuilding } = makeWorld(match);
        const hq = addBuilding("hq", 10, 10, "factionA", { goods: { steel: 0 } });
        match.tierResearch = { factionA: { paused: true, missingResource: "steel", hqId: hq.id, hqX: 10 * T, hqY: 10 * T } };
        const tracker = new ShortageTracker({ rules });
        tracker.notifyBaseAttack("factionA", match, 10 * T, 10 * T, 0, T);

        // Non-defence research shortage stays silent during attack window (12s)
        expect(stepTracker(tracker, { world, match, baseSystem, seconds: 5 })).toHaveLength(0);

        // Defence turret loses power -> speaks immediately even under attack!
        addBuilding("turret", 11, 10, "factionA", { powered: false });
        const defEvs = stepTracker(tracker, { world, match, baseSystem, seconds: 1 });
        expect(defEvs).toHaveLength(1);
        expect(defEvs[0]).toMatchObject({ resource: "power", stopsDefence: true });
    });

    test("never warns about helium or unmet Tier 3 resources in Tier 1", () => {
        const match = createMatchState({
            startingResources: { food: 30, concrete: 30, steel: 30, helium: 0, plastics: 0 },
            researchedTiers: [1]
        });
        const { world, baseSystem, addBuilding } = makeWorld(match);
        const hq = addBuilding("hq", 10, 10, "factionA", { goods: { food: 30, concrete: 30, steel: 30, helium: 0, plastics: 0 } });
        match.construction.factionA.queue = {
            items: [{ itemId: "silo", payer: hq.id, paused: true, missingResource: "helium" }],
            linesOf: () => new Map([[hq.id, [{ itemId: "silo", payer: hq.id, paused: true, missingResource: "helium" }]]])
        };
        const evs = stepTracker(new ShortageTracker({ rules }), { world, match, baseSystem, seconds: 10 });
        expect(evs.filter((e) => e.resource === "helium")).toHaveLength(0);
    });

    test("playShortageAudio uses voice clip when registered, falls back to tone, and respects text/off modes", () => {
        const ev = { warningId: "low-diesel", resource: "diesel", isReminder: false };
        const voiceAudio = {
            hasVoice: (id) => id === "low-diesel",
            play: jest.fn()
        };
        expect(playShortageAudio(voiceAudio, ev, "voice")).toEqual({ played: "low-diesel", kind: "voice" });
        expect(voiceAudio.play).toHaveBeenCalledWith("low-diesel", { volume: 1 });

        const toneAudio = {
            hasVoice: () => false,
            play: jest.fn()
        };
        expect(playShortageAudio(toneAudio, ev, "voice")).toEqual({ played: "ui-blocked", kind: "tone" });
        expect(playShortageAudio(toneAudio, { warningId: "low-power", resource: "power", isReminder: true }, "voice")).toEqual({ played: "ui-low-power", kind: "tone" });
        expect(playShortageAudio(toneAudio, ev, "text")).toEqual({ played: null, kind: "none" });
        expect(playShortageAudio(toneAudio, ev, "off")).toEqual({ played: null, kind: "none" });
    });

    test("SaveLoad preserves active shortage episode mid-shortage with no duplicate warning and exact 5m reminder", () => {
        const match = createMatchState({ startingResources: { diesel: 0 } });
        const { world, baseSystem, addBuilding, addVehicle } = makeWorld(match);
        addBuilding("hq", 10, 10, "factionA", { goods: { diesel: 0 } });
        addVehicle("main-tank", 12, 12, "factionA", { fuelAmount: 0 });
        const tracker = new ShortageTracker({ rules });

        const initial = stepTracker(tracker, { world, match, baseSystem, seconds: 2 });
        expect(initial).toHaveLength(1);
        expect(stepTracker(tracker, { world, match, baseSystem, seconds: 100 })).toHaveLength(0);

        const saved = serializeMatch({ world, match, seed: 5 });
        const freshWorld = new World();
        const { match: loadedMatch } = deserializeMatch(saved, { world: freshWorld });
        const loadedBase = { yardsOf: () => [], producersOf: () => [] };
        const loadedTracker = new ShortageTracker({ rules });

        // Immediately after loading: NO duplicate warning
        expect(stepTracker(loadedTracker, { world: freshWorld, match: loadedMatch, baseSystem: loadedBase, seconds: 100 })).toHaveLength(0);
        // At ~300s total since first warning: fires the single 5-minute reminder
        const rem = stepTracker(loadedTracker, { world: freshWorld, match: loadedMatch, baseSystem: loadedBase, seconds: 110 });
        expect(rem).toHaveLength(1);
        expect(rem[0].isReminder).toBe(true);
        // Nothing afterwards
        expect(stepTracker(loadedTracker, { world: freshWorld, match: loadedMatch, baseSystem: loadedBase, seconds: 300 })).toHaveLength(0);
    });

    test("simulation state hash is identical regardless of warning audio/text/off presentation mode", () => {
        const runMode = (mode) => {
            Entity.nextId = 1;
            const match = createMatchState({ startingResources: { diesel: 0, steel: 20 } });
            const { world, baseSystem, addBuilding, addVehicle } = makeWorld(match);
            addBuilding("hq", 10, 10, "factionA", { goods: { diesel: 0, steel: 20 } });
            addVehicle("main-tank", 12, 12, "factionA", { fuelAmount: 0 });
            const tracker = new ShortageTracker({ rules });
            const audio = { hasVoice: () => false, play: jest.fn() };
            const evs = stepTracker(tracker, { world, match, baseSystem, seconds: 15 });
            for (const ev of evs) {
                if (mode !== "off") playShortageAudio(audio, ev, mode);
            }
            return { hash: hashSimState(world), stock: { ...getFactionResources(match, "factionA") }, ids: SHORTAGE_WARNING_IDS.length };
        };
        const a = runMode("voice");
        const b = runMode("text");
        const c = runMode("off");
        expect(a).toEqual(b);
        expect(b).toEqual(c);
    });
});
