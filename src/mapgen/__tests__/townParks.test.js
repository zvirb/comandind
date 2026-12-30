import {
    BENCH_SPACING_TILES,
    SMALL_CIVIC_FEATURES,
    TREE_SPACING_MAIN_TILES,
    buildTownPark,
    deserializeTownParks,
    evaluateParkEffects,
    getGreenPlaceAllocation,
    getParkActivities,
    placeStreetTreesAndBenches,
    serializeTownParks
} from "../townParks.js";

describe("TW28 parks, playgrounds, benches and streets with trees", () => {
    test("allocations cover all four town sizes and 10 seeds generate distinct parks", () => {
        expect(getGreenPlaceAllocation("village").greens).toBe(1);
        expect(getGreenPlaceAllocation("small-town").playgrounds).toBe(1);
        expect(getGreenPlaceAllocation("big-town").sportsFields).toBe(1);
        expect(getGreenPlaceAllocation("big-town").allotments).toBe(1);
        expect(getGreenPlaceAllocation("major-city").largeParkWithLake).toBe(true);
        expect(SMALL_CIVIC_FEATURES).toContain("bus-stop");
        expect(SMALL_CIVIC_FEATURES).toContain("jetty");

        const fingerprints = new Set();
        for (let seed = 1; seed <= 10; seed += 1) {
            const p = buildTownPark({ seed, size: "big-town", width: 10, height: 8 });
            expect(p.gates.length).toBeGreaterThanOrEqual(2);
            expect(p.paths.length).toBeGreaterThan(0);
            expect(p.benches.length).toBeGreaterThanOrEqual(1);
            expect(p.trees.length).toBeGreaterThanOrEqual(1);
            fingerprints.add(JSON.stringify({ c: p.centerpiece, t: p.trees.slice(0, 3), b: p.benches.length }));
        }
        expect(fingerprints.size).toBeGreaterThanOrEqual(4);
    });

    test("avenue trees every 3 tiles and benches every 12 tiles never block doors, docks or lamps", () => {
        const road = [];
        for (let x = 0; x < 30; x += 1) road.push({ x, y: 10 });
        const blockedDoor = { x: 3, y: 10 };
        const blockedDock = { x: 6, y: 10 };
        const blockedLamp = { x: 12, y: 10 };

        const placed = placeStreetTreesAndBenches(road, {
            size: "big-town",
            doors: [blockedDoor],
            docks: [blockedDock],
            lamps: [blockedLamp]
        });
        expect(TREE_SPACING_MAIN_TILES).toBe(3);
        expect(BENCH_SPACING_TILES).toBe(12);
        for (const t of placed.trees) {
            expect(t).not.toMatchObject(blockedDoor);
            expect(t).not.toMatchObject(blockedDock);
            expect(t).not.toMatchObject(blockedLamp);
        }
        for (const b of placed.benches) {
            expect(b).not.toMatchObject(blockedLamp);
        }
    });

    test("activities follow hour/weather; children leave before shots; park mood/air/trust effects and saves", () => {
        const aft = getParkActivities({ hour: 16, weather: "sunny", dayOfWeek: "sunday" });
        expect(aft.activities).toContain("swings-after-school");
        expect(aft.activities).toContain("sunday-band");
        expect(aft.childrenPresent).toBeGreaterThan(0);
        expect(aft.childrenCanBeHit).toBe(false);

        const win = getParkActivities({ hour: 13, weather: "snow" });
        expect(win.activities).toContain("ice-skating");

        const danger = getParkActivities({ hour: 16, weather: "sunny", dangerActive: true });
        expect(danger.childrenPresent).toBe(0);
        expect(danger.activities).toEqual([]);
        expect(danger.sheltered).toBe(true);

        const park = buildTownPark({ seed: 5, size: "major-city", width: 10, height: 8, hasPlayground: true });
        const peaceFx = evaluateParkEffects(park);
        expect(peaceFx.moodRecoveryBonus).toBeGreaterThan(0);
        expect(peaceFx.airQualityBonus).toBeGreaterThan(0);
        expect(peaceFx.heliPadAvailable).toBe(true);

        const dmgFx = evaluateParkEffects(park, { tankOnFlowerBeds: true, trenchInPlayground: true });
        expect(dmgFx.trustPenalty).toBeGreaterThan(0);
        expect(dmgFx.moodRecoveryBonus).toBe(0);

        expect(deserializeTownParks(serializeTownParks([park]))).toEqual([park]);
    });
});
