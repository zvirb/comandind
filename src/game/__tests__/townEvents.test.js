/** @jest-environment node */
import fs from "fs";
import path from "path";
import {
    TOWN_EVENTS_DATA,
    canTriggerEvent,
    createTownEventsState,
    interactDrunksWithWorld,
    registerTownEvent,
    restoreTownEvents,
    serializeTownEvents,
    shellDuringEvent,
    startTownEvent,
    tickTownEvents
} from "../townEvents.js";

const eventsJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-events.json"), "utf8")
);

describe("TW06 weddings, drunks at night and data-driven small events", () => {
    test("data JSON mirrors TOWN_EVENTS_DATA and engine accepts data-only events (TW08-TW10)", () => {
        expect(eventsJson).toEqual(TOWN_EVENTS_DATA);
        const s = createTownEventsState({ seed: 1 });
        const added = registerTownEvent(s, {
            id: "market-day",
            label: "Market day",
            hourRange: [8, 16],
            placeRoles: ["square"],
            weatherAllowed: ["clear"],
            durationSec: 60,
            people: ["traders"],
            props: ["stalls"],
            effects: { moodBonus: 3 }
        });
        expect(added.ok).toBe(true);
        expect(canTriggerEvent(s, "market-day", { hour: 10, weather: "clear" }).ok).toBe(true);
    });

    test("wedding triggers by day in safe fed town, pauses on danger, grants trust when protected, costs 2x when shelled", () => {
        const s = createTownEventsState({ seed: 4 });
        expect(canTriggerEvent(s, "wedding", { hour: 2, weather: "clear" }).ok).toBe(false);
        expect(canTriggerEvent(s, "wedding", { hour: 12, weather: "rain" }).ok).toBe(false);
        expect(canTriggerEvent(s, "wedding", { hour: 12, inDanger: true }).ok).toBe(false);
        expect(canTriggerEvent(s, "wedding", { hour: 12, hungry: true }).ok).toBe(false);

        const started = startTownEvent(s, "wedding", { hour: 12, weather: "clear", protectingSide: "factionA" });
        expect(started.ok).toBe(true);
        expect(started.event.place).toBe("church");

        // Danger pauses & resumes wedding
        tickTownEvents(s, 30, { inDanger: true });
        expect(s.activeEvent.paused).toBe(true);
        expect(s.activeEvent.remainingSec).toBe(90);

        // Shelling costs 2x trust penalty
        const shell = shellDuringEvent(s, "factionB", -10);
        expect(shell.trustDelta).toBe(-20);
        expect(shell.multiplier).toBe(2);

        // Safe again -> resumes and grants protecting side trust bonus
        tickTownEvents(s, 100, { inDanger: false });
        expect(s.activeEvent).toBeNull();
        expect(s.trustDeltaBySide.factionA).toBe(4);
    });

    test("drunks at night delay trucks, trigger trip flares (AB17), and distract non-veteran guards (U20)", () => {
        const s = createTownEventsState({ seed: 9 });
        expect(canTriggerEvent(s, "drunks", { hour: 13 }).ok).toBe(false);
        const res = startTownEvent(s, "drunks", { hour: 23, weather: "clear" });
        expect(res.ok).toBe(true);
        expect(res.event.drunkCount).toBeGreaterThanOrEqual(1);
        expect(res.event.drunkCount).toBeLessThanOrEqual(3);

        const fx = interactDrunksWithWorld(s, {
            hasTruck: true,
            hasTripFlare: true,
            guards: [{ id: "g1", veteran: false }, { id: "g2", veteran: true }]
        });
        expect(fx.truckDelaySec).toBe(5);
        expect(fx.tripFlareTriggered).toBe(true);
        expect(fx.distractedGuardIds).toEqual(["g1"]);
    });

    test("cadence stays in 5-10 min, off switch blocks events, same seed matches, save/load matches", () => {
        const off = createTownEventsState({ seed: 3, townEventsEnabled: false });
        tickTownEvents(off, 1000, { hour: 12 });
        expect(off.history).toEqual([]);

        const run = (withSave) => {
            let s = createTownEventsState({ seed: 42 });
            expect(s.cooldownSec).toBeGreaterThanOrEqual(TOWN_EVENTS_DATA.minIntervalSec);
            expect(s.cooldownSec).toBeLessThanOrEqual(TOWN_EVENTS_DATA.maxIntervalSec);
            tickTownEvents(s, 350, { hour: 12, weather: "clear" });
            if (withSave) s = restoreTownEvents(serializeTownEvents(s));
            tickTownEvents(s, 350, { hour: 23, weather: "clear" });
            return s;
        };
        expect(run(true)).toEqual(run(false));
    });
});
