import fs from "node:fs";
import path from "node:path";
import {
    TOWN_LEISURE_DATA,
    clearLeisureAlarm,
    deserializeTownLeisure,
    getEligibleActivities,
    initTownLeisure,
    scheduleTownLeisure,
    serializeTownLeisure,
    triggerLeisureAlarm
} from "../townLeisure.js";

const leisureJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-leisure.json"), "utf8")
);

const SAMPLE_RESIDENTS = [
    { id: "e1", role: "elder" },
    { id: "e2", role: "elder" },
    { id: "w1", role: "worker" },
    { id: "w2", role: "worker" },
    { id: "a1", role: "adult" },
    { id: "a2", role: "adult" },
    { id: "a3", role: "adult" },
    { id: "c1", role: "child", ageGroup: "child" },
    { id: "c2", role: "child", ageGroup: "child" }
];

describe("TW32 town leisure scenes", () => {
    test("TOWN_LEISURE_DATA mirrors public/assets/data/town-leisure.json exactly", () => {
        const { _note, ...rest } = leisureJson;
        expect(_note).toBeTruthy();
        expect(TOWN_LEISURE_DATA).toEqual(rest);
    });

    test("matches place, hour, weather and regional customs respectfully", () => {
        const desert = getEligibleActivities({ hour: 15, weather: "sunny", region: "desert" });
        expect(desert.some((a) => a.id === "backgammon-tea")).toBe(true);
        expect(desert.some((a) => a.id === "winter-stove-soup")).toBe(false);

        const winter = getEligibleActivities({ hour: 13, weather: "snow", region: "winter" });
        expect(winter.some((a) => a.id === "winter-stove-soup")).toBe(true);
        expect(winter.some((a) => a.id === "park-picnic")).toBe(false);

        const jungle = getEligibleActivities({ hour: 14, weather: "heatwave", region: "jungle" });
        expect(jungle.some((a) => a.id === "camp-jungle-hammock")).toBe(true);

        const night = getEligibleActivities({ hour: 2, weather: "sunny", region: "temperate" });
        expect(night.some((a) => a.id === "watchman-nap")).toBe(true);
        expect(night.some((a) => a.id === "cards-cafe")).toBe(false);
    });

    test("children NEVER smoke or flirt even if only children are supplied", () => {
        const childrenOnly = [
            { id: "c1", role: "child", ageGroup: "child" },
            { id: "c2", role: "child", ageGroup: "child" },
            { id: "c3", role: "child", ageGroup: "child" }
        ];
        const state = initTownLeisure({ seed: 11, region: "temperate" });
        const res = scheduleTownLeisure(state, {
            hour: 19,
            weather: "sunny",
            residents: childrenOnly
        });
        for (const s of res.activeScenes) {
            expect(["smoke", "flirt"]).not.toContain(s.category);
        }

        // Mixed group: no child ID appears in smoke or flirt
        const mixed = scheduleTownLeisure(state, {
            hour: 19,
            weather: "sunny",
            residents: SAMPLE_RESIDENTS
        });
        for (const s of mixed.activeScenes) {
            if (s.category === "smoke" || s.category === "flirt") {
                expect(s.participantIds).not.toContain("c1");
                expect(s.participantIds).not.toContain("c2");
            }
        }
    });

    test("repeated warm flirts create wedding candidates; alarms clear everything; same seed produces same scenes", () => {
        const s1 = initTownLeisure({ seed: 77, region: "temperate" });
        const s2 = initTownLeisure({ seed: 77, region: "temperate" });
        const r1 = scheduleTownLeisure(s1, { hour: 19, weather: "sunny", residents: SAMPLE_RESIDENTS });
        const r2 = scheduleTownLeisure(s2, { hour: 19, weather: "sunny", residents: SAMPLE_RESIDENTS });
        expect(r1.activeScenes).toEqual(r2.activeScenes);
        expect(s1.affectsMatch).toBe(false);

        // Force repeated meetings between the same two adults until wedding candidate forms
        const coupleOnly = [{ id: "a1", role: "adult" }, { id: "a2", role: "adult" }];
        const wcState = initTownLeisure({ seed: 1, region: "temperate" });
        for (let i = 0; i < 20 && wcState.weddingCandidates.length === 0; i += 1) {
            scheduleTownLeisure(wcState, { hour: 19, weather: "sunny", places: ["bench", "fountain"], residents: coupleOnly, seed: i + 1 });
        }
        expect(wcState.weddingCandidates.length).toBeGreaterThanOrEqual(1);
        expect(wcState.weddingCandidates[0].ref).toBe("TW06");

        // Alarm clears every scene instantly
        const alarm = triggerLeisureAlarm(wcState, "shots");
        expect(alarm.alarmActive).toBe(true);
        expect(wcState.activeScenes.length).toBe(0);
        clearLeisureAlarm(wcState);

        // Shots nearby also clear automatically
        const underFire = scheduleTownLeisure(wcState, { hour: 19, shotsNearby: true, residents: SAMPLE_RESIDENTS });
        expect(underFire.activeScenes).toEqual([]);
        expect(underFire.alarmActive).toBe(true);

        // People shown budget strictly caps drawn people
        const capped = scheduleTownLeisure(s1, { hour: 13, weather: "sunny", residents: SAMPLE_RESIDENTS, peopleShownLimit: 3 });
        expect(capped.drawnPeople).toBeLessThanOrEqual(3);

        // Save/load round-trips
        const restored = deserializeTownLeisure(serializeTownLeisure(wcState));
        expect(restored).toEqual(wcState);
    });
});
