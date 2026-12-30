/**
 * @jest-environment node
 */

import {
    AIRPORT_RULES,
    canAircraftLand,
    canSideLandAtAirport,
    createCivilianAirportState,
    deliverAirportFuel,
    deserializeCivilianAirport,
    getAirportPanelSnapshot,
    hashCivilianAirport,
    hitAirportOrPlane,
    landAircraft,
    pickLandingSite,
    serializeCivilianAirport,
    shouldAiUseCivilianAirport,
    stepCivilianAirport,
    takeoffAircraft
} from "../civilianAirports.js";

describe("U29 civilianAirports", () => {
    test("auto-selection priority: own airfield -> carrier -> civilian airport", () => {
        const ac = { id: "p1", side: "factionA", kind: "fighter", x: 0, y: 0, hp: 30, maxHp: 100, fuel: 20, maxFuel: 100 };
        expect(shouldAiUseCivilianAirport(ac)).toBe(true);

        const own = [{ id: "af-1", x: 50, y: 0, full: false, runwayClosed: false }];
        const car = [{ id: "cv-1", side: "factionA", x: 20, y: 0, full: false }];
        const civ = [createCivilianAirportState({ id: "civ-1", kind: "large-airport", x: 5, y: 0 })];

        expect(pickLandingSite(ac, { ownAirfields: own, carriers: car, civilianAirports: civ }).type).toBe("own-airfield");
        expect(pickLandingSite(ac, { ownAirfields: [], carriers: car, civilianAirports: civ }).type).toBe("carrier");
        expect(pickLandingSite(ac, { ownAirfields: [], carriers: [], civilianAirports: civ }).type).toBe("civilian-airport");
    });

    test("gravel vs concrete runway compatibility, slot limits, and closed runway helicopter exception", () => {
        const small = createCivilianAirportState({ id: "strip", kind: "small-airfield", trust: { factionA: 40 } });
        expect(canAircraftLand(small, { id: "b1", side: "factionA", kind: "bomber" }).ok).toBe(false);
        expect(canAircraftLand(small, { id: "h1", side: "factionA", kind: "helicopter" }).ok).toBe(true);

        expect(landAircraft(small, { id: "l1", side: "factionA", kind: "light" }).landed).toBe(true);
        expect(landAircraft(small, { id: "l2", side: "factionA", kind: "cargo" }).landed).toBe(true);
        const fullRes = landAircraft(small, { id: "l3", side: "factionA", kind: "light" });
        expect(fullRes.landed).toBe(false);
        expect(fullRes.reason).toBe("slots-full");

        // Closed runway blocks planes, allows helicopters.
        const large = createCivilianAirportState({ id: "city", kind: "large-airport", runwayClosed: true, trust: { factionA: 40 } });
        expect(canAircraftLand(large, { id: "j1", side: "factionA", kind: "jet" }).ok).toBe(false);
        expect(canAircraftLand(large, { id: "h2", side: "factionA", kind: "helicopter" }).ok).toBe(true);
    });

    test("neutral/trusted/distrusted/forced-hold trust rules, fuel tank, no weapon reload, and grounded damage", () => {
        const city = createCivilianAirportState({
            id: "bern-apt",
            kind: "large-airport",
            fuel: 0,
            trust: { factionA: 40, factionB: 40, factionC: 5 }
        });
        expect(canSideLandAtAirport(city, "factionA").allowed).toBe(true);
        expect(canSideLandAtAirport(city, "factionB").allowed).toBe(true);
        expect(canSideLandAtAirport(city, "factionC").allowed).toBe(false);

        // Dominant trust makes it exclusive to owner + allies.
        city.trust.factionA = 75;
        expect(canSideLandAtAirport(city, "factionB").allowed).toBe(false);

        // Forced hold lets factionC land while draining trust.
        city.heldByForceSide = "factionC";
        city.trust.factionC = 20;
        expect(canSideLandAtAirport(city, "factionC")).toMatchObject({ allowed: true, forced: true });

        // Bomber lands with empty tank and 0 ammo, waits until fuel delivered, repairs at 0.5x speed, never reloads ammo.
        const bomber = { id: "bomber-1", side: "factionA", kind: "bomber", hp: 40, maxHp: 100, fuel: 10, maxFuel: 100, ammo: 0 };
        expect(landAircraft(city, bomber).landed).toBe(true);
        const bases = [{ id: "b1", ownerSide: "factionA", x: 5, y: 0, materials: 100 }];

        deliverAirportFuel(city, "train");
        stepCivilianAirport(city, 10, { bases });
        const parked = city.parked[0];
        expect(parked.hp).toBe(100);
        expect(parked.fuel).toBe(100);
        expect(parked.ammo).toBe(0); // never reloaded!
        expect(city.trust.factionC).toBeLessThan(20); // forced hold drained trust

        // Panel snapshot matches state.
        const panel = getAirportPanelSnapshot(city);
        expect(panel.canReloadWeapons).toBe(false);
        expect(panel.canBuildPlanes).toBe(false);
        expect(AIRPORT_RULES.canReloadWeapons).toBe(false);

        // Grounded plane destroyed & trust penalty applied.
        const hit = hitAirportOrPlane(city, { planeId: "bomber-1", damage: 200, attackerSide: "factionB" });
        expect(hit.planeDestroyed).toBe(true);
        expect(city.trust.factionB).toBe(40 - AIRPORT_RULES.shellHitTrustPenalty);

        // Take off test on a second healthy plane + save/load hash.
        landAircraft(city, { id: "f2", side: "factionA", kind: "fighter", hp: 100, maxHp: 100, fuel: 100, maxFuel: 100, ammo: 1 });
        expect(takeoffAircraft(city, "f2").ammo).toBe(1);
        const loaded = deserializeCivilianAirport(serializeCivilianAirport(city));
        expect(hashCivilianAirport(loaded)).toBe(hashCivilianAirport(city));
    });
});
