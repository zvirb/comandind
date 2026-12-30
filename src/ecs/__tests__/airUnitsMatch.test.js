/**
 * @jest-environment node
 *
 * Integration tests for U22: units.json-driven 1950s runway, loitering and
 * hovering aircraft, runway-length enforcement, air-to-air interception &
 * escort, SaveLoad persistence, and deterministic hashSimState replay.
 */
import fs from "node:fs";
import path from "node:path";
import { HealthComponent, TransformComponent } from "../Component.js";
import { Entity } from "../Entity.js";
import { World } from "../World.js";
import {
    AIR_STATES,
    FLIGHT_MODES,
    AirUnitSystem,
    AircraftComponent,
    HelipadComponent,
    getRunwayLength,
    resolveAircraftSpec
} from "../air/AirUnits.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { hashSimState } from "../../core/fixedPoint.js";

const UNITS = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/units.json"), "utf8")
);

describe("U22: 1950s runway, loiter and hover aircraft + interception", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    test("resolveAircraftSpec reads flightMode and faction overrides from units.json", () => {
        const unccJet = resolveAircraftSpec("air", "factionA", UNITS);
        expect(unccJet.flightMode).toBe(FLIGHT_MODES.RUNWAY);
        expect(unccJet.canInterceptAir).toBe(true);
        expect(unccJet.carrierCapable).toBe(true);
        expect(unccJet.minRunwayLength).toBe(4);

        const nalfJet = resolveAircraftSpec("air", "factionB", UNITS);
        expect(nalfJet.name).toBe("NALF Swept-Wing Jet");
        expect(nalfJet.carrierCapable).toBe(false);

        const unccBomber = resolveAircraftSpec("bomber", "factionA", UNITS);
        expect(unccBomber.flightMode).toBe(FLIGHT_MODES.RUNWAY);
        expect(unccBomber.minRunwayLength).toBe(6);

        const gecAirship = resolveAircraftSpec("bomber", "factionC", UNITS);
        expect(gecAirship.flightMode).toBe(FLIGHT_MODES.HOVER);
        expect(gecAirship.minRunwayLength).toBe(0);
    });

    test("runs runway takeoff/bank/rearm, loiter circular orbit, and hover mooring in one world", () => {
        const world = new World();
        const air = new AirUnitSystem(world, { unitDefs: UNITS });
        world.addSystem(air);

        const airfield = world.createEntity();
        airfield.addComponent(new TransformComponent(0, 0));
        airfield.addComponent(new HelipadComponent({ faction: "factionA", capacity: 3, rearmRatePerSec: 3, runwayLength: 6 }));

        // 1. Runway jet fighter (units.json)
        const fighter = world.createEntity();
        fighter.addComponent(new TransformComponent(0, 0));
        const fAc = new AircraftComponent("air", { faction: "factionA", homePadId: airfield.id, heading: Math.PI / 2 }, UNITS);
        fighter.addComponent(fAc);

        // 2. Loitering spotter plane
        const spotter = world.createEntity();
        spotter.addComponent(new TransformComponent(0, 0));
        const sAc = new AircraftComponent("spotter-plane", { faction: "factionA", homePadId: airfield.id }, UNITS);
        spotter.addComponent(sAc);

        // 3. Hovering tandem helicopter
        const heli = world.createEntity();
        heli.addComponent(new TransformComponent(0, 0));
        const hAc = new AircraftComponent("tandem-helicopter", { faction: "factionA", homePadId: airfield.id }, UNITS);
        heli.addComponent(hAc);

        expect(air.orderMove(fighter, 400, 0)).toBe(true);
        expect(air.orderLoiter(spotter, 200, 200, 60)).toBe(true);
        expect(air.orderMove(heli, 120, 120)).toBe(true);

        // Advance simulation: fighter banks from south heading toward east
        air.update(0.25);
        expect(fAc.heading).not.toBeCloseTo(Math.PI / 2, 2);

        // Complete moves -> loiter orbits, hover holds station
        for (let i = 0; i < 40; i++) air.update(0.1);
        expect(sAc.state).toBe(AIR_STATES.LOITERING);
        const angleBefore = sAc.loiterAngle;
        air.update(0.5);
        expect(sAc.loiterAngle).not.toBe(angleBefore);
        const sT = spotter.getComponent(TransformComponent);
        expect(Math.hypot(sT.x - 200, sT.y - 200)).toBeCloseTo(60, 1);

        expect(hAc.state).toBe(AIR_STATES.HOVERING);
        const hT = heli.getComponent(TransformComponent);
        expect(hT.x).toBeCloseTo(120, 1);
        expect(hT.y).toBeCloseTo(120, 1);

        // Expend fighter ammo -> returns to runway and rearms
        while (fAc.ammo > 0) air.fireWeapon(fighter);
        expect(fAc.state).toBe(AIR_STATES.RETURNING_TO_PAD);
        for (let i = 0; i < 60; i++) air.update(0.1);
        expect(fAc.state).toBe(AIR_STATES.PARKED);
        expect(fAc.ammo).toBe(fAc.maxAmmo);
    });

    test("getRunwayLength allows landing on long runway and refuses too-short strip", () => {
        const world = new World();
        const air = new AirUnitSystem(world, { unitDefs: UNITS });

        const shortStrip = world.createEntity();
        shortStrip.addComponent(new TransformComponent(50, 0));
        shortStrip.addComponent(new HelipadComponent({ faction: "factionA", capacity: 2, runwayLength: 3 }));

        const longAirbase = world.createEntity();
        longAirbase.addComponent(new TransformComponent(300, 0));
        longAirbase.addComponent(new HelipadComponent({ faction: "factionA", capacity: 2, runwayLength: 6 }));

        expect(getRunwayLength(shortStrip, world)).toBe(3);
        expect(getRunwayLength(longAirbase, world)).toBe(6);

        const bomber = world.createEntity();
        bomber.addComponent(new TransformComponent(40, 0));
        const bAc = new AircraftComponent("bomber", { faction: "factionA", homePadId: shortStrip.id, ammo: 1 }, UNITS);
        bomber.addComponent(bAc);

        air.fireWeapon(bomber);
        expect(bAc.state).toBe(AIR_STATES.RETURNING_TO_PAD);
        air.update(0.5);
        // Must reject shortStrip (3 < 6) and redirect to longAirbase (6 >= 6)!
        expect(bAc.homePadId).toBe(longAirbase.id);
    });

    test("fighter intercepts enemy bomber and off-map bomber pass; escort follows ward", () => {
        const intercepts = [];
        const world = new World();
        const air = new AirUnitSystem(world, {
            unitDefs: UNITS,
            onAirIntercept: (evt) => intercepts.push(evt)
        });

        const fighter = world.createEntity();
        fighter.addComponent(new TransformComponent(0, 0));
        const fAc = new AircraftComponent("jet-fighter", { faction: "factionA", state: AIR_STATES.FLYING }, UNITS);
        fighter.addComponent(fAc);

        const enemyBomber = world.createEntity();
        enemyBomber.addComponent(new TransformComponent(100, 0));
        enemyBomber.addComponent(new HealthComponent(60));
        const eAc = new AircraftComponent("four-engine-bomber", { faction: "factionB", state: AIR_STATES.FLYING }, UNITS);
        enemyBomber.addComponent(eAc);

        expect(air.orderIntercept(fighter, enemyBomber)).toBe(true);
        for (let i = 0; i < 40; i++) air.update(0.1);
        expect(intercepts.some((e) => e.destroyed && e.target.id === enemyBomber.id)).toBe(true);
        expect(enemyBomber.getComponent(HealthComponent).isDead).toBe(true);

        // Also intercepts hostile off-map bomber pass (e.g. Smugglers' Airstrip / atomic bomber)
        const pass = air.launchSupportPass({
            aircraftId: "a10-napalm",
            faction: "factionB",
            entryX: 80,
            entryY: 20,
            targetX: 600,
            targetY: 20,
            exitX: 900,
            exitY: 20,
            passHealth: 60
        });
        expect(air.orderIntercept(fighter, pass)).toBe(true);
        for (let i = 0; i < 40; i++) air.update(0.1);
        expect(pass.getComponent(AircraftComponent).state).toBe(AIR_STATES.COMPLETE);

        // Escort order follows friendly bomber
        const friendlyBomber = world.createEntity();
        friendlyBomber.addComponent(new TransformComponent(500, 500));
        friendlyBomber.addComponent(new AircraftComponent("four-engine-bomber", { faction: "factionA", state: AIR_STATES.FLYING }, UNITS));
        const escort = world.createEntity();
        escort.addComponent(new TransformComponent(300, 300));
        const esAc = new AircraftComponent("jet-fighter", { faction: "factionA", state: AIR_STATES.FLYING }, UNITS);
        escort.addComponent(esAc);
        expect(air.orderEscort(escort, friendlyBomber)).toBe(true);
        for (let i = 0; i < 30; i++) air.update(0.1);
        const et = escort.getComponent(TransformComponent);
        expect(Math.hypot(et.x - 500, et.y - 500)).toBeLessThan(65);
    });

    test("save/load roundtrip and repeat replay produce identical hashSimState", () => {
        function runScenario(splitSaveAtTick = null) {
            Entity.nextId = 1;
            const world = new World();
            const air = new AirUnitSystem(world, { unitDefs: UNITS });
            world.addSystem(air);

            const pad = world.createEntity();
            pad.addComponent(new TransformComponent(0, 0));
            pad.addComponent(new HelipadComponent({ faction: "factionA", capacity: 3, runwayLength: 6 }));

            const jet = world.createEntity();
            jet.addComponent(new TransformComponent(0, 0));
            jet.addComponent(new AircraftComponent("jet-fighter", { faction: "factionA", homePadId: pad.id }, UNITS));

            const spotter = world.createEntity();
            spotter.addComponent(new TransformComponent(20, 10));
            spotter.addComponent(new AircraftComponent("spotter-plane", { faction: "factionA", homePadId: pad.id }, UNITS));

            air.orderMove(jet, 320, 40);
            air.orderLoiter(spotter, 160, 160, 55);

            for (let t = 0; t < 35; t++) {
                air.update(0.1);
                world.tick = t + 1;
                if (splitSaveAtTick !== null && t === splitSaveAtTick) {
                    const saved = serializeMatch({ world, seed: 42 });
                    const freshWorld = new World();
                    const freshAir = new AirUnitSystem(freshWorld, { unitDefs: UNITS });
                    freshWorld.addSystem(freshAir);
                    deserializeMatch(saved, { world: freshWorld });
                    // Continue remaining ticks on restored world
                    for (let k = t + 1; k < 35; k++) {
                        freshAir.update(0.1);
                        freshWorld.tick = k + 1;
                    }
                    return hashSimState(freshWorld);
                }
            }
            return hashSimState(world);
        }

        const hashDirect = runScenario(null);
        const hashRepeat = runScenario(null);
        const hashAfterSave = runScenario(12);
        expect(hashRepeat).toBe(hashDirect);
        expect(hashAfterSave).toBe(hashDirect);
    });
});
