import {
    GROUND_SERVICE_VEHICLES,
    MAX_VISIBLE_CIVIL_FLIGHTS,
    canOperateAircraftOnRunway,
    deserializeCivilFlights,
    filterAutoFireAircraft,
    getVisibleCivilFlights,
    initCivilFlightsState,
    issueAttackCivilFlightOrder,
    launchEvacuationFlight,
    scheduleCivilFlight,
    serializeCivilFlights,
    stepCivilFlights
} from "../civilFlights.js";

describe("TW16 civil flights", () => {
    test("runway surface and 1952 jet gate; full airport limit; turnaround spawns stairs, carts, airport bus and fuel", () => {
        expect(canOperateAircraftOnRunway("passenger-jet", "gravel", 1955)).toBe(false);
        expect(canOperateAircraftOnRunway("passenger-jet", "concrete", 1950)).toBe(false);
        expect(canOperateAircraftOnRunway("passenger-jet", "concrete", 1952)).toBe(true);
        expect(canOperateAircraftOnRunway("prop-airliner", "gravel", 1950)).toBe(true);

        const st = initCivilFlightsState({ seed: 7, year: 1953, runwaySurface: "concrete", airportCapacity: 1 });
        const f1 = scheduleCivilFlight(st, { kind: "passenger-jet" });
        expect(f1.ok).toBe(true);
        expect(scheduleCivilFlight(st, { kind: "prop-airliner" }).ok).toBe(false);

        // Advance through approach -> landing -> taxi -> turnaround
        stepCivilFlights(st, 15);
        expect(st.flights[0].phase).toBe("landing");
        stepCivilFlights(st, 15);
        expect(st.flights[0].phase).toBe("taxi-to-terminal");
        stepCivilFlights(st, 15);
        expect(st.flights[0].phase).toBe("turnaround");
        expect(st.flights[0].groundServicesActive).toEqual(GROUND_SERVICE_VEHICLES);
        expect(st.flights[0].groundServicesActive).toContain("n-svc-airport-bus");
    });

    test("military priority circles civil flights; danger diverts airborne; auto-fire ignores; warning + headline on attack", () => {
        const st = initCivilFlightsState({ seed: 3, year: 1950, runwaySurface: "gravel", airportCapacity: 3 });
        const s = scheduleCivilFlight(st, { kind: "prop-airliner" });
        expect(filterAutoFireAircraft([...st.flights, { id: "fighter-1", neutral: false }]).map((a) => a.id)).toEqual(["fighter-1"]);

        stepCivilFlights(st, 5, { militaryLanding: true });
        expect(s.flight.militaryPriorityCircling).toBe(true);

        // Attack warning before confirming
        const warn = issueAttackCivilFlightOrder(st, s.flight.id, "a", { confirmed: false });
        expect(warn.requiresWarning).toBe(true);

        // Shooting down hurts every town & prints headline
        const hit = issueAttackCivilFlightOrder(st, s.flight.id, "a", { confirmed: true, allTownIds: ["t1", "t2", "t3"] });
        expect(hit.ok).toBe(true);
        expect(Object.keys(hit.trustLossByTown)).toEqual(["t1", "t2", "t3"]);
        expect(hit.trustLossByTown.t1).toBeLessThan(0);
        expect(st.newspaperHeadlines).toHaveLength(1);

        // Air combat within 30 tiles diverts airborne flight
        const f2 = scheduleCivilFlight(st, { kind: "prop-airliner" });
        stepCivilFlights(st, 5, { nearestAirCombatTiles: 20 });
        expect(f2.flight.phase).toBe("diverted");
    });

    test("evacuation flight, max 3 visible limit, lowest graphics landings-only, same seed deterministic, save/load", () => {
        const st1 = initCivilFlightsState({ seed: 42, airportCapacity: 5 });
        const st2 = initCivilFlightsState({ seed: 42, airportCapacity: 5 });
        scheduleCivilFlight(st1);
        scheduleCivilFlight(st2);
        expect(st1.flights[0].kind).toBe(st2.flights[0].kind);

        launchEvacuationFlight(st1, 35);
        expect(st1.evacuatedPeople).toBe(35);

        scheduleCivilFlight(st1);
        scheduleCivilFlight(st1);
        expect(getVisibleCivilFlights(st1).length).toBeLessThanOrEqual(MAX_VISIBLE_CIVIL_FLIGHTS);
        st1.graphicsLevel = "low";
        expect(getVisibleCivilFlights(st1).every((f) => f.phase === "landing")).toBe(true);

        expect(deserializeCivilFlights(serializeCivilFlights(st1))).toEqual(st1);
    });
});
