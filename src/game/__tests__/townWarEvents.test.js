/**
 * @jest-environment node
 */

import fs from "node:fs";
import path from "node:path";
import {
    TOWN_WAR_EVENTS_DATA,
    assertNoCruelty,
    createTownWarEventState,
    deserializeTownWarEvents,
    dispatchRefugeeGroup,
    evaluateWarEvents,
    hashTownWarEvents,
    serializeTownWarEvents,
    simulateTwoHourTownWarLog,
    stepRefugees
} from "../townWarEvents.js";

describe("TW10 townWarEvents", () => {
    test("pure JS mirror matches public/assets/data/town-war-events.json verbatim", () => {
        const jsonPath = path.resolve(process.cwd(), "public/assets/data/town-war-events.json");
        const disk = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
        expect(TOWN_WAR_EVENTS_DATA).toEqual(disk);
        expect(TOWN_WAR_EVENTS_DATA.events).toHaveLength(20);
    });

    test("no cruel themes are allowed", () => {
        expect(assertNoCruelty(TOWN_WAR_EVENTS_DATA.events)).toBe(true);
        expect(() => assertNoCruelty([{ id: "bad", label: "Public execution" }])).toThrow();
    });

    test("every event fires only when its matching cause is active, and zero events fire without causes", () => {
        const emptyState = createTownWarEventState({ townId: "quiet-town" });
        expect(evaluateWarEvents(emptyState, {}, 0)).toBeNull();
        expect(emptyState.history).toHaveLength(0);

        for (const ev of TOWN_WAR_EVENTS_DATA.events) {
            const s = createTownWarEventState({ townId: "test-town" });
            const active = evaluateWarEvents(s, { [ev.cause]: true }, 0);
            expect(active).not.toBeNull();
            expect(active.id).toBe(ev.id);
            expect(active.cause).toBe(ev.cause);
        }
    });

    test("refugees use CM10 evacuee rules, raise food demand on arrival, and send volunteers later", () => {
        const state = createTownWarEventState({ townId: "aldorf", baseFoodPerMin: 10 });
        dispatchRefugeeGroup(state, {
            families: 4,
            x: 0,
            y: 0,
            gate: { x: 10, y: 0, radius: 1 },
            reliefCamp: { x: 20, y: 0, radius: 1 },
            speedTilesPerSec: 10
        });

        // Cross gate (1s), reach relief camp (1s).
        stepRefugees(state, 1, { simTimeSec: 1 });
        const arrived = stepRefugees(state, 1, { simTimeSec: 2 });
        expect(arrived.newlyArrivedFamilies).toBe(4);
        expect(arrived.totalFoodPerMin).toBe(10 + 4 * TOWN_WAR_EVENTS_DATA.refugeeRules.foodDemandPerFamily);
        expect(state.extraVolunteers).toBe(0);

        // After volunteer delay, volunteers join (GM11).
        const later = stepRefugees(state, 1, { simTimeSec: 2 + TOWN_WAR_EVENTS_DATA.refugeeRules.volunteerDelaySec });
        expect(later.extraVolunteers).toBe(4);
    });

    test("two-hour headless match produces an audited timeline of events and causes, with deterministic save/load", () => {
        const timeline = [
            { startSec: 300, endSec: 600, cause: "bombersNear" },
            { startSec: 900, endSec: 1200, cause: "shortOfFood" },
            { startSec: 1500, endSec: 1800, cause: "prolongedFoodShortage" },
            { startSec: 2400, endSec: 2700, cause: "nearbyTownLostOrShelled" },
            { startSec: 3600, endSec: 3900, cause: "housesShelledOrLightsOff" },
            { startSec: 5400, endSec: 5700, cause: "quietAfterDamage" }
        ];

        const run = simulateTwoHourTownWarLog(timeline);
        expect(run.durationSec).toBe(7200);
        expect(run.events.map((e) => e.eventId)).toEqual([
            "air-raid-warning",
            "queue-for-bread",
            "black-market",
            "families-handcarts",
            "protest-town-hall",
            "rebuilding-scaffolds"
        ]);
        for (const ev of run.events) {
            expect(typeof ev.cause).toBe("string");
            expect(ev.cause.length).toBeGreaterThan(0);
        }

        const saved = serializeTownWarEvents(run.state);
        const loaded = deserializeTownWarEvents(saved);
        expect(hashTownWarEvents(loaded)).toBe(hashTownWarEvents(run.state));
    });
});
