/**
 * @jest-environment node
 *
 * Integration tests for NV11: Aircraft carriers at sea — data-driven
 * capacities & allowed planes, refusals, single-plane launch/landing with
 * straight sailing, rearm/refuel/slow-repair aboard, <50% HP deck closure,
 * sinking loss/divert/crash, SaveLoad roundtrip, and deterministic replays.
 */
import fs from "node:fs";
import path from "node:path";
import { HealthComponent, TransformComponent } from "../Component.js";
import { Entity } from "../Entity.js";
import { World } from "../World.js";
import { AIR_STATES, AirUnitSystem, AircraftComponent, HelipadComponent } from "../air/AirUnits.js";
import {
    CarrierDeckComponent,
    CarrierSystem,
    getCarrierDeckSummary,
    resolveCarrierDeckSpec
} from "../air/CarrierSystem.js";
import { SinkingShipComponent } from "../combat/navalCombat.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { hashSimState } from "../../core/fixedPoint.js";

const UNITS = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/units.json"), "utf8")
);

function makeCarrier(world, faction, x, y, hp = 1500) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new HealthComponent(hp));
    e.addComponent(new CarrierDeckComponent({ faction, unitType: "aircraft-carrier", unitDefs: UNITS }));
    return e;
}

function makePlane(world, aircraftId, faction, x, y, extra = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new HealthComponent(extra.maxHp ?? 100));
    if (extra.hp !== undefined) e.getComponent(HealthComponent).currentHealth = extra.hp;
    const ac = new AircraftComponent(aircraftId, { faction, ...extra }, UNITS);
    e.addComponent(ac);
    return e;
}

describe("NV11: Aircraft carriers at sea", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    test("resolves capacities and allowed aircraft from units.json", () => {
        const a = resolveCarrierDeckSpec("aircraft-carrier", "factionA", UNITS);
        expect(a.capacity).toBe(6);
        expect(a.allowedAircraft).toEqual(expect.arrayContaining(["jet-fighter", "ground-attack-plane", "spotter-plane", "tandem-helicopter"]));

        const b = resolveCarrierDeckSpec("aircraft-carrier", "factionB", UNITS);
        expect(b.capacity).toBe(4);
        expect(b.allowedAircraft).toEqual(["armed-trainer"]);

        const c = resolveCarrierDeckSpec("aircraft-carrier", "factionC", UNITS);
        expect(c.capacity).toBe(4);
        expect(c.allowedAircraft).toEqual(expect.arrayContaining(["turboprop-strike"]));
    });

    test("full carrier refuses 5th NALF trainer and bombers/cargo/swept-wing/airship are refused with reason", () => {
        const world = new World();
        const carriers = new CarrierSystem(world, { unitDefs: UNITS });

        const nalfCarrier = makeCarrier(world, "factionB", 0, 0, 1340);
        for (let i = 0; i < 4; i++) {
            const tr = makePlane(world, "armed-trainer", "factionB", 50, i * 10);
            expect(carriers.orderAssignToCarrier(tr, nalfCarrier)).toEqual({ ok: true, reason: null });
        }
        const fifth = makePlane(world, "armed-trainer", "factionB", 80, 0);
        expect(carriers.orderAssignToCarrier(fifth, nalfCarrier)).toEqual({ ok: false, reason: "deck-full" });

        // Refused aircraft classes with clear reason
        const unccCarrier = makeCarrier(world, "factionA", 200, 0, 1680);
        for (const [id, fac] of [
            ["bomber", "factionA"],
            ["four-engine-bomber", "factionA"],
            ["c17-cargo", "factionA"],
            ["swept-wing-jet", "factionA"],
            ["helium-airship", "factionA"]
        ]) {
            const p = makePlane(world, id, fac, 220, 0);
            expect(carriers.orderAssignToCarrier(p, unccCarrier)).toEqual({ ok: false, reason: "too-big-or-fast" });
        }

        expect(getCarrierDeckSummary(nalfCarrier, world).free).toBe(0);
        expect(getCarrierDeckSummary(unccCarrier, world).free).toBe(6);
    });

    test("planes land, rearm/refuel/repair at sea, launch one-at-a-time sailing straight, and return to airfield", () => {
        const world = new World();
        const air = new AirUnitSystem(world, { unitDefs: UNITS });
        const carriers = new CarrierSystem(world, { unitDefs: UNITS, airUnitSystem: air });
        world.addSystem(air);
        world.addSystem(carriers);

        const airfield = world.createEntity();
        airfield.addComponent(new TransformComponent(0, 0));
        airfield.addComponent(new HelipadComponent({ faction: "factionA", capacity: 4, runwayLength: 6 }));

        const carrier = makeCarrier(world, "factionA", 120, 0, 1680);
        const ct = carrier.getComponent(TransformComponent);
        ct.rotation = 0.5;

        const j1 = makePlane(world, "jet-fighter", "factionA", 120, 0, { ammo: 1, hp: 60, fuel: 10, maxFuel: 40 });
        const j2 = makePlane(world, "jet-fighter", "factionA", 120, 0, { ammo: 2, hp: 80, fuel: 20, maxFuel: 40 });

        expect(carriers.orderAssignToCarrier(j1, carrier).ok).toBe(true);
        expect(carriers.orderAssignToCarrier(j2, carrier).ok).toBe(true);

        // Step until j1 finishes landing while j2 waits in queue (strictly 1 op at a time!)
        carriers.update(0.1);
        expect(carrier.getComponent(CarrierDeckComponent).activeOp?.kind).toBe("land");
        expect(carrier.getComponent(CarrierDeckComponent).lockedHeading).toBeCloseTo(0.5, 4);

        // Attempt heading turn while landing -> carrier stays straight!
        ct.rotation = 1.9;
        carriers.update(0.2);
        expect(ct.rotation).toBeCloseTo(0.5, 4);

        for (let i = 0; i < 40; i++) carriers.update(0.1);
        const sum = getCarrierDeckSummary(carrier, world);
        expect(sum.occupied).toBe(2);
        expect(sum.free).toBe(4);
        // Rearmed, refueled & slowly repaired at sea!
        expect(j1.getComponent(AircraftComponent).ammo).toBe(j1.getComponent(AircraftComponent).maxAmmo);
        expect(j1.getComponent(AircraftComponent).fuel).toBeGreaterThan(25);
        expect(j1.getComponent(HealthComponent).currentHealth).toBeGreaterThan(60);

        // Launch both -> only 1 launches at a time
        expect(carriers.orderLaunch(carrier, j1, 400, 0).ok).toBe(true);
        expect(carriers.orderLaunch(carrier, j2, 400, 80).ok).toBe(true);
        carriers.update(0.1);
        expect(carrier.getComponent(CarrierDeckComponent).activeOp?.aircraftId).toBe(j1.id);
        expect(carrier.getComponent(CarrierDeckComponent).launchQueue).toHaveLength(1);

        for (let i = 0; i < 30; i++) carriers.update(0.1);
        expect(j1.getComponent(AircraftComponent).state).toBe(AIR_STATES.FLYING);
        expect(j2.getComponent(AircraftComponent).state).toBe(AIR_STATES.FLYING);

        // Reassign j1 back to airfield
        expect(carriers.orderAssignToAirfield(j1, airfield).ok).toBe(true);
        expect(j1.getComponent(AircraftComponent).homeCarrierId).toBeNull();
        expect(j1.getComponent(AircraftComponent).homePadId).toBe(airfield.id);
    });

    test("damaged deck below 50% HP closes launches/landings and reopens once repaired", () => {
        const world = new World();
        const carriers = new CarrierSystem(world, { unitDefs: UNITS });
        const carrier = makeCarrier(world, "factionA", 0, 0, 1000);
        const plane = makePlane(world, "spotter-plane", "factionA", 0, 0);

        expect(carriers.orderAssignToCarrier(plane, carrier).ok).toBe(true);
        for (let i = 0; i < 20; i++) carriers.update(0.1);
        expect(getCarrierDeckSummary(carrier).occupied).toBe(1);

        // Drop HP below 50%
        carrier.getComponent(HealthComponent).currentHealth = 400;
        carriers.update(0.1);
        expect(getCarrierDeckSummary(carrier).deckOperational).toBe(false);
        expect(carriers.orderLaunch(carrier, plane, 200, 0)).toEqual({ ok: false, reason: "deck-damaged" });

        // Repair back to >= 50%
        carrier.getComponent(HealthComponent).currentHealth = 600;
        carriers.update(0.1);
        expect(getCarrierDeckSummary(carrier).deckOperational).toBe(true);
        expect(carriers.orderLaunch(carrier, plane, 200, 0)).toEqual({ ok: true, reason: null });
    });

    test("sinking carrier destroys embarked planes, diverts airborne plane in range, crashes out-of-fuel plane", () => {
        const lost = [];
        const diverted = [];
        const world = new World();
        const carriers = new CarrierSystem(world, {
            unitDefs: UNITS,
            onAircraftLost: (e) => lost.push(e),
            onAircraftDiverted: (e) => diverted.push(e)
        });

        const airfield = world.createEntity();
        airfield.addComponent(new TransformComponent(200, 0));
        airfield.addComponent(new HelipadComponent({ faction: "factionA", capacity: 3, runwayLength: 6 }));

        const carrier = makeCarrier(world, "factionA", 0, 0, 1680);
        const parked = makePlane(world, "jet-fighter", "factionA", 0, 0);
        const airborneOk = makePlane(world, "jet-fighter", "factionA", 50, 0, { fuel: 5, maxFuel: 40 });
        const airborneDry = makePlane(world, "jet-fighter", "factionA", 50, 20, { fuel: 0.1, maxFuel: 40 });

        expect(carriers.orderAssignToCarrier(parked, carrier).ok).toBe(true);
        for (let i = 0; i < 20; i++) carriers.update(0.1);
        expect(getCarrierDeckSummary(carrier).occupied).toBe(1);

        // Manually mark airborne planes assigned to carrier while flying
        const d = carrier.getComponent(CarrierDeckComponent);
        d.assignedAircraftIds.push(airborneOk.id, airborneDry.id);
        airborneOk.getComponent(AircraftComponent).homeCarrierId = carrier.id;
        airborneOk.getComponent(AircraftComponent).state = AIR_STATES.FLYING;
        airborneDry.getComponent(AircraftComponent).homeCarrierId = carrier.id;
        airborneDry.getComponent(AircraftComponent).state = AIR_STATES.FLYING;

        // Sink the carrier
        carrier.addComponent(new SinkingShipComponent({ durationSeconds: 10 }));
        carriers.update(0.1);

        expect(parked.active).toBe(false);
        expect(lost.some((e) => e.aircraft.id === parked.id && e.reason === "sunk-with-carrier")).toBe(true);
        expect(diverted.some((e) => e.aircraft.id === airborneOk.id && e.to.id === airfield.id)).toBe(true);
        expect(airborneOk.getComponent(AircraftComponent).homePadId).toBe(airfield.id);
        expect(airborneDry.active).toBe(false);
        expect(lost.some((e) => e.aircraft.id === airborneDry.id && e.reason === "divert-out-of-fuel")).toBe(true);
    });

    test("save/load roundtrip and repeat replay produce identical hashSimState", () => {
        function run(saveAt = null) {
            Entity.nextId = 1;
            const world = new World();
            const air = new AirUnitSystem(world, { unitDefs: UNITS });
            const carriers = new CarrierSystem(world, { unitDefs: UNITS, airUnitSystem: air });
            world.addSystem(air);
            world.addSystem(carriers);

            const carrier = makeCarrier(world, "factionA", 100, 100, 1680);
            const plane = makePlane(world, "jet-fighter", "factionA", 20, 100, { ammo: 1, fuel: 30, maxFuel: 40 });
            carriers.orderAssignToCarrier(plane, carrier);

            for (let t = 0; t < 30; t++) {
                carriers.update(0.1);
                air.update(0.1);
                world.tick = t + 1;
                if (saveAt !== null && t === saveAt) {
                    const saved = serializeMatch({ world, seed: 77 });
                    const fw = new World();
                    const fa = new AirUnitSystem(fw, { unitDefs: UNITS });
                    const fc = new CarrierSystem(fw, { unitDefs: UNITS, airUnitSystem: fa });
                    fw.addSystem(fa);
                    fw.addSystem(fc);
                    deserializeMatch(saved, { world: fw });
                    for (let k = t + 1; k < 30; k++) {
                        fc.update(0.1);
                        fa.update(0.1);
                        fw.tick = k + 1;
                    }
                    return hashSimState(fw);
                }
            }
            return hashSimState(world);
        }

        const direct = run(null);
        expect(run(null)).toBe(direct);
        expect(run(10)).toBe(direct);
    });
});
