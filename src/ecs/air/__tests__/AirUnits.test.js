/**
 * Tests for U13: Helicopters, VTOLs, helipad rearming, AA targeting, and
 * support aircraft off-map passes (Q12).
 */

import fs from "node:fs";
import path from "node:path";
import { TransformComponent } from "../../Component.js";
import { World } from "../../World.js";
import {
    AIR_STATES,
    AIRCRAFT_SPECS,
    AirUnitSystem,
    AircraftComponent,
    HelipadComponent,
    canWeaponHitAircraft
} from "../AirUnits.js";

const WEAPONS = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/weapons.json"), "utf8")
);

describe("AirUnits (U13, Q12)", () => {
    test("defines all required helicopters, VTOLs, transports, and support aircraft", () => {
        for (const id of ["orca", "apache", "chinook", "scrap-gyro", "bomber", "a10-napalm", "c17-cargo"]) {
            expect(AIRCRAFT_SPECS[id]).toBeDefined();
        }
        expect(AIRCRAFT_SPECS.chinook.cargoCapacity).toBeGreaterThan(0);
        expect(AIRCRAFT_SPECS["a10-napalm"].kind).toBe("support-pass");
        expect(AIRCRAFT_SPECS["c17-cargo"].kind).toBe("support-pass");
    });

    test("Orca flies straight over terrain, auto-returns to helipad when empty, and rearms", () => {
        const world = new World();
        const air = new AirUnitSystem(world);

        const pad = world.createEntity();
        pad.addComponent(new TransformComponent(100, 100));
        pad.addComponent(new HelipadComponent({ faction: "factionA", capacity: 1, rearmRatePerSec: 3 }));

        const orca = world.createEntity();
        orca.addComponent(new TransformComponent(100, 100));
        const ac = new AircraftComponent("orca", { faction: "factionA", homePadId: pad.id });
        orca.addComponent(ac);

        // Fly straight to target across any ground obstacles
        expect(air.orderMove(orca, 480, 100)).toBe(true);
        air.update(2); // 190 px/s * 2s = 380px -> arrives exactly at (480, 100)
        expect(orca.getComponent(TransformComponent).x).toBeCloseTo(480, 3);
        expect(ac.ignoresTerrain).toBe(true);

        // Expend all ammo -> automatically routes back to helipad
        for (let i = 0; i < ac.maxAmmo; i++) {
            expect(air.fireWeapon(orca)).toBe(true);
        }
        expect(ac.ammo).toBe(0);
        expect(ac.state).toBe(AIR_STATES.RETURNING_TO_PAD);
        expect(air.fireWeapon(orca)).toBe(false);

        // Return trip (2s), then rearm (6 rounds / 3 per sec = 2s)
        air.update(2);
        expect(ac.state).toBe(AIR_STATES.REARMING);
        air.update(2);
        expect(ac.ammo).toBe(ac.maxAmmo);
        expect(ac.state).toBe(AIR_STATES.PARKED);
        expect(pad.getComponent(HelipadComponent).dockedAircraftIds).toContain(orca.id);
    });

    test("falls back to another friendly helipad if home pad is destroyed", () => {
        const world = new World();
        const air = new AirUnitSystem(world);

        const pad1 = world.createEntity();
        pad1.addComponent(new TransformComponent(100, 100));
        pad1.addComponent(new HelipadComponent({ faction: "factionB" }));

        const pad2 = world.createEntity();
        pad2.addComponent(new TransformComponent(300, 100));
        pad2.addComponent(new HelipadComponent({ faction: "factionB" }));

        const apache = world.createEntity();
        apache.addComponent(new TransformComponent(300, 100));
        const ac = new AircraftComponent("apache", { faction: "factionB", homePadId: pad1.id, ammo: 1 });
        apache.addComponent(ac);

        // Destroy original home pad
        world.removeEntity(pad1);
        world.cleanupEntities();

        air.fireWeapon(apache);
        expect(ac.state).toBe(AIR_STATES.RETURNING_TO_PAD);
        air.update(0.1);
        expect(ac.homePadId).toBe(pad2.id);
        expect(ac.state).toBe(AIR_STATES.REARMING);
    });

    test("support aircraft (A-10 napalm, C-17 cargo) drop payload exactly once and exit map", () => {
        const drops = [];
        const exits = [];
        const world = new World();
        const air = new AirUnitSystem(world, {
            onPayloadDrop: (evt) => drops.push(evt),
            onPassComplete: (evt) => exits.push(evt)
        });

        const a10 = air.launchSupportPass({
            aircraftId: "a10-napalm",
            faction: "factionA",
            entryX: 0,
            entryY: 200,
            targetX: 280,
            targetY: 200,
            exitX: 560,
            exitY: 200,
            payload: { strike: "napalm" }
        });

        air.update(1); // reaches (280, 200) -> drops payload once
        expect(drops).toHaveLength(1);
        expect(drops[0].payloadType).toBe("napalm");
        expect(drops[0].x).toBeCloseTo(280, 3);
        expect(exits).toHaveLength(0);

        air.update(1); // reaches (560, 200) -> exits map cleanly
        expect(drops).toHaveLength(1);
        expect(exits).toHaveLength(1);
        expect(a10.getComponent(AircraftComponent).state).toBe(AIR_STATES.COMPLETE);
    });

    test("AA weapons can target air layer while ground cannons cannot (Q12)", () => {
        expect(canWeaponHitAircraft(WEAPONS.flak)).toBe(true);
        expect(canWeaponHitAircraft(WEAPONS["aa-missile"])).toBe(true);
        expect(canWeaponHitAircraft(WEAPONS.rocket)).toBe(true);
        expect(canWeaponHitAircraft(WEAPONS["main-cannon"])).toBe(false);
        expect(canWeaponHitAircraft(WEAPONS["air-missile"])).toBe(false);
    });
});
