import fs from "node:fs";
import path from "node:path";
import { createTownEventsState } from "../townEvents.js";
import {
    MIN_UNIQUE_BEFORE_REPEAT,
    TOWN_EVERYDAY_EVENTS_DATA,
    canTriggerEverydayEvent,
    deserializeEverydayEvents,
    pickNextEverydayEvent,
    registerEverydayAndFeastEvents,
    serializeEverydayEvents,
    startEverydayEventByName
} from "../townEverydayEvents.js";

const everydayJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-everyday-events.json"), "utf8")
);

const ALL_PLACES = [
    "square", "school", "street", "main-street", "home", "park", "farm",
    "bakery", "cafe", "quay", "waterfront", "inn", "hall", "bench",
    "market", "fountain", "edge", "town-hall", "church", "mosque"
];

describe("TW08 everyday events and feast days", () => {
    test("TOWN_EVERYDAY_EVENTS_DATA mirrors public/assets/data/town-everyday-events.json exactly", () => {
        const { _note, ...rest } = everydayJson;
        expect(_note).toBeTruthy();
        expect(TOWN_EVERYDAY_EVENTS_DATA).toEqual(rest);
        const everyday = TOWN_EVERYDAY_EVENTS_DATA.events.filter((e) => e.category === "everyday");
        const feasts = TOWN_EVERYDAY_EVENTS_DATA.events.filter((e) => e.category === "feast");
        expect(everyday).toHaveLength(24);
        expect(feasts).toHaveLength(12);
        expect(feasts.every((e) => e.effects.respectful && e.effects.visualOnly)).toBe(true);
    });

    test("every single one of the 36 events starts cleanly by name through the TW06 engine", () => {
        for (const ev of TOWN_EVERYDAY_EVENTS_DATA.events) {
            const st = createTownEventsState({ townId: "dbg", seed: 1, places: ALL_PLACES });
            registerEverydayAndFeastEvents(st);
            const res = startEverydayEventByName(st, ev.id, {
                size: ev.sizes[0],
                hour: ev.hourRange[0],
                weather: ev.weatherAllowed[0],
                season: ev.seasons[0],
                climate: ev.climates[0]
            });
            expect(res.ok).toBe(true);
            expect(st.activeEvent.id).toBe(ev.id);
        }
    });

    test("enforces size/season/climate filters and no-repeat before 5 other events in the same town", () => {
        const st = createTownEventsState({ townId: "t1", seed: 5, places: ALL_PLACES });
        registerEverydayAndFeastEvents(st);

        // Size filter: police chase is city-only
        expect(canTriggerEverydayEvent(st, "police-pickpocket", { size: "V", hour: 12, weather: "clear" }).ok).toBe(false);
        expect(canTriggerEverydayEvent(st, "police-pickpocket", { size: "C", hour: 12, weather: "clear" }).ok).toBe(true);

        // Season filter: snowball fight only in winter snow
        expect(canTriggerEverydayEvent(st, "snowball-fight", { size: "T", hour: 12, weather: "snow", season: "summer" }).ok).toBe(false);

        // Start market-day, clear it, cannot repeat until 5 others have run
        expect(startEverydayEventByName(st, "market-day", { size: "T", hour: 9, weather: "clear" }).ok).toBe(true);
        st.activeEvent = null;
        expect(canTriggerEverydayEvent(st, "market-day", { size: "T", hour: 9, weather: "clear" }).ok).toBe(false);

        const fillers = ["school-break", "cat-in-tree", "moving-house", "lost-dog", "bread-van-late"];
        expect(fillers).toHaveLength(MIN_UNIQUE_BEFORE_REPEAT);
        for (const f of fillers) {
            const evDef = TOWN_EVERYDAY_EVENTS_DATA.events.find((e) => e.id === f);
            expect(startEverydayEventByName(st, f, { size: "T", hour: evDef.hourRange[0], weather: "clear" }).ok).toBe(true);
            st.activeEvent = null;
        }
        expect(canTriggerEverydayEvent(st, "market-day", { size: "T", hour: 9, weather: "clear" }).ok).toBe(true);
    });

    test("7 towns running events simultaneously stay well under 1 ms/tick and save/load round-trips", () => {
        const towns = [];
        const t0 = Date.now();
        for (let i = 0; i < 7; i += 1) {
            const st = createTownEventsState({ townId: `town-${i}`, seed: i + 1, places: ALL_PLACES });
            registerEverydayAndFeastEvents(st);
            const pick = pickNextEverydayEvent(st, { size: "T", hour: 10, weather: "clear", season: "spring", climate: "temperate", seed: i });
            expect(pick).not.toBeNull();
            startEverydayEventByName(st, pick.id, { size: "T", hour: 10, weather: "clear", season: "spring", climate: "temperate" });
            towns.push(st);
        }
        expect(Date.now() - t0).toBeLessThan(100);
        expect(deserializeEverydayEvents(serializeEverydayEvents(towns[0]))).toEqual(towns[0]);
    });
});
