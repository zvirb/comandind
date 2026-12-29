import {
    buildOldQuarterLayout,
    checkOldQuarter,
    checkRouteReachability,
    deserializeOldQuarter,
    getQuarterAllocation,
    serializeOldQuarter
} from "../oldQuarterLayout.js";

describe("TW23 old quarters and terraces", () => {
    test("same seed gives identical desert old quarter with shared walls, covered lanes, fountain square and ratio weight", () => {
        const q1 = buildOldQuarterLayout({ seed: 42, climate: "desert", size: "small-town", houseCount: 8 });
        const q2 = buildOldQuarterLayout({ seed: 42, climate: "desert", size: "small-town", houseCount: 8 });
        expect(q1).toEqual(q2);

        const check = checkOldQuarter(q1);
        expect(check.valid).toBe(true);
        expect(check.issues).toEqual([]);
        expect(q1.houses.length).toBe(8);
        expect(q1.fountainSquare).not.toBeNull();
        expect(q1.lanes.some((l) => l.covered)).toBe(true);
        const coveredRatio = q1.lanes.filter((l) => l.covered).length / q1.lanes.length;
        expect(coveredRatio).toBeGreaterThanOrEqual(0.2);
        expect(coveredRatio).toBeLessThanOrEqual(0.5);
        expect(q1.countForRatios).toBeLessThan(q1.houses.length);
        expect(q1.houses.every((h) => h.hp > 0)).toBe(true);
        expect(q1.houses.some((h) => h.sharedWalls >= 1)).toBe(true);
    });

    test("sloped desert terrain builds stepped heights with crest landmark (mosque/old-fort)", () => {
        const q = buildOldQuarterLayout({
            seed: 20,
            climate: "desert",
            size: "big-town",
            houseCount: 10,
            origin: { x: 10, y: 10 },
            elevationAt: (_x, y) => Math.max(0, 14 - y)
        });
        expect(checkOldQuarter(q).valid).toBe(true);
        expect(q.crestLandmark).not.toBeNull();
        expect(["mosque", "old-fort"]).toContain(q.crestLandmark.type);
    });

    test("green and winter towns use straight terrace rows with yards behind and passages", () => {
        const allocGreen = getQuarterAllocation("small-town", "temperate");
        expect(allocGreen.mode).toBe("terrace-row");

        const terrace = buildOldQuarterLayout({ seed: 12, climate: "temperate", size: "small-town", houseCount: 8 });
        expect(terrace.mode).toBe("terrace-row");
        expect(checkOldQuarter(terrace).valid).toBe(true);
        expect(terrace.yards.length).toBe(8);
        expect(terrace.maxPassageSpacing).toBeLessThanOrEqual(12);
    });

    test("5 seeds stay navigable for foot, tank and builder; rejects objectives on 1-tile lanes; saves round-trip", () => {
        for (const seed of [1, 2, 3, 4, 5]) {
            const q = buildOldQuarterLayout({ seed, climate: "desert", size: "major-city", houseCount: 14 });
            expect(checkOldQuarter(q).valid).toBe(true);
            expect(checkRouteReachability(q, "foot").reachable).toBe(true);
            expect(checkRouteReachability(q, "tank").reachable).toBe(true);
            expect(checkRouteReachability(q, "builder").reachable).toBe(true);
        }

        const sample = buildOldQuarterLayout({ seed: 7, climate: "desert", size: "small-town", houseCount: 8 });
        const lane = sample.lanes[0];
        const badQuarter = buildOldQuarterLayout({
            seed: 7,
            climate: "desert",
            size: "small-town",
            houseCount: 8,
            objectives: [{ id: "oil-1", x: lane.x, y: lane.y }]
        });
        const badCheck = checkOldQuarter(badQuarter);
        expect(badCheck.valid).toBe(false);
        expect(badCheck.issues.some((i) => i.code === "objective-on-narrow-lane")).toBe(true);

        // Save/load round-trips
        expect(deserializeOldQuarter(serializeOldQuarter(sample))).toEqual(sample);
    });
});
