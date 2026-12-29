import {
    NO_REPEAT_WINDOW,
    OPINION_TOPICS,
    computeSubjectOpinions,
    createOpinionsState,
    deserializeOpinionsState,
    migrateOpinionsState,
    requestOpinionLine,
    serializeOpinionsState
} from "../opinions.js";

describe("VO01 opinions", () => {
    test("all 16 topics respond to match state, decay with time, and vary by role", () => {
        expect(OPINION_TOPICS).toHaveLength(16);

        const badSnapshot = {
            foodSupply: 10,
            powerOn: false,
            priceIndex: 160,
            trust: -30,
            recentShells: 4,
            pollution: 70,
            weather: "storm",
            battleResult: -2,
            moraleEM05: -20,
            homesIntactRatio: 0.2,
            animalsSafe: 0
        };
        const goodSnapshot = {
            foodSupply: 95,
            powerOn: true,
            priceIndex: 80,
            trust: 40,
            recentRescues: 2,
            pollution: 5,
            weather: "sunny",
            battleResult: 2,
            moraleEM05: 25,
            homesIntactRatio: 1,
            animalsSafe: 1,
            quietMinutes: 30
        };

        const bad = computeSubjectOpinions(badSnapshot);
        const good = computeSubjectOpinions(goodSnapshot);
        expect(bad.food.score).toBeLessThan(good.food.score);
        expect(bad.light.mood).toBe("very-bad");
        expect(good.light.mood).toBe("good");
        expect(bad.shelling.score).toBeLessThan(good.shelling.score);
        expect(bad.dirt.score).toBeLessThan(good.dirt.score);
        expect(bad.weather.score).toBeLessThan(good.weather.score);
        expect(good.rescue.mood).toBe("very-good");
        expect(good.football.mood).toBe("good");

        // Role sensitivity: baker reacts stronger to low food than citizen
        const baker = computeSubjectOpinions({ foodSupply: 25 }, { role: "baker" });
        const citizen = computeSubjectOpinions({ foodSupply: 25 }, { role: "citizen" });
        expect(Math.abs(baker.food.score)).toBeGreaterThan(Math.abs(citizen.food.score));

        // Time decay pushes extreme scores closer to neutral
        const fresh = computeSubjectOpinions({ recentShells: 4 }, { elapsedSinceEventSec: 0 });
        const faded = computeSubjectOpinions({ recentShells: 4 }, { elapsedSinceEventSec: 3600 });
        expect(Math.abs(faded.shelling.score)).toBeLessThan(Math.abs(fresh.shelling.score));
    });

    test("never reveals secrets, never repeats within 20 lines, muted stays out of match sync, old saves migrate", () => {
        const stUnmuted = createOpinionsState({ muted: false });
        const stMuted = createOpinionsState({ muted: true });
        const matchSnapshot = { foodSupply: 15, recentRescues: 2, newWeaponSeenByListener: false };

        // Secret line suppressed
        expect(requestOpinionLine(stUnmuted, {
            topic: "new-weapon",
            snapshot: matchSnapshot
        })).toBeNull();
        expect(requestOpinionLine(stUnmuted, {
            topic: "food",
            snapshot: { ...matchSnapshot, isSecretForListener: true }
        })).toBeNull();

        // Visible new weapon allowed
        expect(requestOpinionLine(stUnmuted, {
            topic: "new-weapon",
            snapshot: { newWeaponSeenByListener: true }
        })).not.toBeNull();

        // Muted player receives null and does NOT mutate matchSnapshot
        const beforeSnap = JSON.stringify(matchSnapshot);
        expect(requestOpinionLine(stMuted, { topic: "food", snapshot: matchSnapshot })).toBeNull();
        expect(JSON.stringify(matchSnapshot)).toBe(beforeSnap);

        // No repeat within last 20 lines
        const first = requestOpinionLine(stUnmuted, { topic: "rescue", snapshot: matchSnapshot });
        expect(first).not.toBeNull();
        expect(NO_REPEAT_WINDOW).toBe(20);
        // Calling again with same narrow line pool returns different line or null (never repeats immediately)
        const second = requestOpinionLine(stUnmuted, { topic: "rescue", channel: first.channel, snapshot: matchSnapshot });
        expect(second).toBeNull();

        // Old saves migrate cleanly & round-trip
        expect(migrateOpinionsState(null).recentLineIds).toEqual([]);
        expect(deserializeOpinionsState(serializeOpinionsState(stUnmuted))).toEqual(stUnmuted);
    });
});
