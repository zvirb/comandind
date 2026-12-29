import fs from "node:fs";
import path from "node:path";
import {
    TOWN_BUILDER_STORIES_DATA,
    deserializeStoryState,
    evaluateAllMedals,
    initStoryState,
    listStories,
    runHeadlessMayor,
    serializeStoryState,
    stepStory
} from "../townBuilderStories.js";

const storiesJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-builder-stories.json"), "utf8")
);

describe("GM40 town builder medals and six stories", () => {
    test("TOWN_BUILDER_STORIES_DATA mirrors public/assets/data/town-builder-stories.json exactly", () => {
        const { _note, ...rest } = storiesJson;
        expect(_note).toBeTruthy();
        expect(TOWN_BUILDER_STORIES_DATA).toEqual(rest);
        expect(TOWN_BUILDER_STORIES_DATA.stories).toHaveLength(6);
    });

    test("three medals each for people, living and saved show distance to next medal", () => {
        const m = evaluateAllMedals({ people: 120, living: 76, saved: 95 });
        expect(m.people.tier).toBe("bronze");
        expect(m.people.nextTier).toBe("silver");
        expect(m.people.remaining).toBe(80);
        expect(m.living.tier).toBe("silver");
        expect(m.living.nextTier).toBe("gold");
        expect(m.saved.tier).toBe("gold");
        expect(m.saved.nextTier).toBeNull();
        expect(m.saved.remaining).toBe(0);
    });

    test("lists all six stories; GM18 flag gates Between two armies cleanly", () => {
        const withoutGm18 = listStories({ gm18Enabled: false });
        const btaOff = withoutGm18.find((s) => s.id === "between-two-armies");
        expect(btaOff.available).toBe(false);
        expect(btaOff.statusLabel).toMatch(/coming/i);

        const withGm18 = listStories({ gm18Enabled: true });
        expect(withGm18.every((s) => s.available)).toBe(true);
    });

    test("headless active mayor reaches bronze+ on EVERY story; idle mayor reaches NONE", () => {
        const tiers = ["bronze", "silver", "gold"];
        for (const story of TOWN_BUILDER_STORIES_DATA.stories) {
            const activeSummary = runHeadlessMayor(story.id, "active");
            expect(tiers).toContain(activeSummary.outcome);
            expect(activeSummary.twistTriggered).toBe(true);
            expect(activeSummary.thenVsNow).toHaveProperty("startPeople");
            expect(activeSummary.thenVsNow).toHaveProperty("endPeople");
            expect(activeSummary.populationHistory.length).toBeGreaterThan(2);
            expect(activeSummary.bestDay).toHaveProperty("headline");
            expect(activeSummary.worstDay).toHaveProperty("headline");

            const idleSummary = runHeadlessMayor(story.id, "idle");
            expect(idleSummary.outcome).toBe("time-over");
            expect(idleSummary.goalValue).toBeLessThan(story.goal.bronze);
        }
    });

    test("save/load round-trips story progress mid-run", () => {
        const st = initStoryState("five-carts");
        stepStory(st, 20, { active: true });
        stepStory(st, 20, { active: false });
        const restored = deserializeStoryState(serializeStoryState(st));
        expect(restored).toEqual(st);
    });
});
