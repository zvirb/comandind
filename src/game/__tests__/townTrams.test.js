import {
    buildTramLoop,
    damageTram,
    deserializeTownTrams,
    getScheduledTramCount,
    headingIndex16,
    initTownTrams,
    serializeTownTrams,
    stepTownTrams,
    towClearTram
} from "../townTrams.js";

describe("TW45 city trams and streetcars", () => {
    test("builds street-rail loop on 2-3 tile paved roads with 16-direction headings", () => {
        // Rejects 1-tile alley or < 2 stops
        expect(buildTramLoop({ x: 0, y: 0 }, [{ x: 5, y: 0 }, { x: 10, y: 0 }], { roadWidthTiles: 1 }).ok).toBe(false);
        expect(buildTramLoop({ x: 0, y: 0 }, [{ x: 5, y: 0 }], { roadWidthTiles: 2 }).ok).toBe(false);

        const loop = buildTramLoop(
            { id: "depot-1", x: 10, y: 10 },
            [
                { id: "stop-a", x: 20, y: 10, waitingPassengers: 6 },
                { id: "stop-b", x: 20, y: 18, waitingPassengers: 5 }
            ],
            { roadWidthTiles: 3 }
        );
        expect(loop.ok).toBe(true);
        expect(loop.assetDepot).toBe("n-1950-tram-depot");
        expect(loop.assetStop).toBe("n-1950-tram-stop");
        expect(loop.assetTram).toBe("n-svc-tram");
        expect(loop.waypoints.length).toBeGreaterThan(15);

        // 16-direction heading checks
        expect(headingIndex16(1, 0)).toBe(0);
        expect(headingIndex16(0, 1)).toBe(4);
        expect(headingIndex16(-1, 0)).toBe(8);
        expect(headingIndex16(0, -1)).toBe(12);
        expect(headingIndex16(1, 1)).toBe(2);
    });

    test("timetable dispatches more at peak, fewer at night, parks all after midnight; collects fares", () => {
        expect(getScheduledTramCount(8, 4)).toBe(4);
        expect(getScheduledTramCount(18, 4)).toBe(4);
        expect(getScheduledTramCount(12, 4)).toBe(2);
        expect(getScheduledTramCount(22, 4)).toBe(1);
        expect(getScheduledTramCount(2, 4)).toBe(0);

        const state = initTownTrams({ hour: 8, fleetSize: 4 });
        const headings = new Set();
        for (let i = 0; i < 60; i += 1) {
            stepTownTrams(state, { dtSec: 0.5, hour: 8 });
            headings.add(state.trams[0].heading16);
        }
        expect(headings.size).toBeGreaterThanOrEqual(2);
        expect(state.faresEarned).toBeGreaterThan(0);
        expect(state.serviceReachTiles).toBeGreaterThan(0);
    });

    test("power cuts halt trams with dark lights; resume cleanly; pedestrians ring bell; never blocks military", () => {
        const state = initTownTrams({ hour: 8, fleetSize: 2, powerOn: true });
        stepTownTrams(state, { dtSec: 1.0, hour: 8 });
        expect(state.trams[0].active).toBe(true);
        expect(state.trams[0].lightsOn).toBe(true);

        // Power cut
        const cut = stepTownTrams(state, { dtSec: 0.5, powerOn: false });
        expect(state.trams[0].status).toBe("power-cut-halted");
        expect(state.trams[0].lightsOn).toBe(false);
        expect(state.trams[0].speed).toBe(0);
        expect(cut.serviceReachTiles).toBe(0);

        // Power returns
        stepTownTrams(state, { dtSec: 0.5, powerOn: true });
        expect(state.trams[0].lightsOn).toBe(true);
        expect(state.trams[0].status).toBe("running");

        // Pedestrian bell
        const pedRes = stepTownTrams(state, {
            dtSec: 0.5,
            pedestrians: [{ x: state.trams[0].x + 0.5, y: state.trams[0].y }]
        });
        expect(state.trams[0].ringBell).toBe(true);
        expect(state.trams[0].status).toBe("yielding-pedestrian");
        expect(pedRes.events.some((e) => e.type === "tram-bell")).toBe(true);

        // Military vehicle yield
        stepTownTrams(state, {
            dtSec: 0.5,
            militaryVehicles: [{ x: state.trams[0].x + 1, y: state.trams[0].y }]
        });
        expect(state.trams[0].blocksMilitary).toBe(false);
        expect(state.trams[0].status).toBe("yielding-military");
    });

    test("danger evacuates passengers to shelter; damaged tram tow-clears; 8 trams fast; save/load round-trips", () => {
        const state = initTownTrams({ hour: 8, fleetSize: 8 });
        for (let i = 0; i < 20; i += 1) {
            stepTownTrams(state, { dtSec: 0.5, hour: 8 });
        }
        state.trams[0].passengers = 7;

        const danger = stepTownTrams(state, { dtSec: 0.5, shotsNearby: true });
        expect(state.trams[0].status).toBe("danger-halted");
        expect(state.trams[0].passengers).toBe(0);
        expect(danger.evacuatedToShelter).toBeGreaterThanOrEqual(7);

        // Damage & tow-clear back to depot
        damageTram(state, state.trams[0].id, 100);
        expect(state.trams[0].damaged).toBe(true);
        expect(towClearTram(state, state.trams[0].id).ok).toBe(true);
        expect(state.trams[0].status).toBe("parked-depot");
        expect(state.trams[0].damaged).toBe(false);

        // Performance check with 8 trams running (100 ticks well under 100ms total)
        const t0 = Date.now();
        for (let i = 0; i < 100; i += 1) {
            stepTownTrams(state, { dtSec: 0.25, shotsNearby: false, powerOn: true });
        }
        expect((Date.now() - t0) / 100).toBeLessThan(1);

        // Save/load round-trips
        const restored = deserializeTownTrams(serializeTownTrams(state));
        expect(restored).toEqual(state);
    });
});
