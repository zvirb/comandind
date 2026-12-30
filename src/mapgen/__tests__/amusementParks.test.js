import {
    FAIR_STAY_HOURS,
    PARK_SIZE_RULES,
    WHEEL_LOOKOUT_SIGHT_BONUS_TILES,
    buildAmusementPark,
    damageParkRide,
    deserializeAmusementPark,
    getWheelLookoutBonus,
    hideSoldierInGhostTrain,
    serializeAmusementPark,
    stepAmusementPark
} from "../amusementParks.js";

describe("TW29 amusement parks and travelling fairs", () => {
    test("3 sizes across 10 seeds, unique layouts, loop path reaches every ride, avoids school/hospital/cemetery", () => {
        expect(buildAmusementPark({
            size: "park",
            origin: { x: 10, y: 10 },
            avoidSites: [{ role: "hospital", x: 12, y: 10 }]
        }).ok).toBe(false);

        const fingerprints = new Set();
        for (let seed = 1; seed <= 10; seed += 1) {
            const size = seed % 3 === 0 ? "city-park" : seed % 3 === 1 ? "fair" : "park";
            const p = buildAmusementPark({ seed, size, origin: { x: 20, y: 20 } });
            expect(p.ok).toBe(true);
            expect(p.rides.length).toBeGreaterThanOrEqual(PARK_SIZE_RULES[size].minPieces);
            expect(p.rides.length).toBeLessThanOrEqual(PARK_SIZE_RULES[size].maxPieces);
            expect(p.gate.connectsToRoad).toBe(true);
            expect(p.rides.every((r) => r.reachableByLoop)).toBe(true);
            fingerprints.add(p.rides.map((r) => r.type).join(","));
        }
        expect(fingerprints.size).toBeGreaterThanOrEqual(5);
    });

    test("power cuts darken lamps, night lamps reveal soldiers, danger empties rides, wheel falls directionally", () => {
        const park = buildAmusementPark({ seed: 4, size: "city-park", origin: { x: 20, y: 20 } });
        const wheel = park.rides.find((r) => r.type === "ferris-wheel");
        const coaster = park.rides.find((r) => r.type === "roller-coaster");

        expect(getWheelLookoutBonus(park)).toBe(WHEEL_LOOKOUT_SIGHT_BONUS_TILES);
        expect(hideSoldierInGhostTrain(park, "sol-1").ok).toBe(true);

        // Evening powered -> lamps lit & soldier inside lamp pool revealed
        const dusk = stepAmusementPark(park, 1, {
            hour: 20,
            powerOn: true,
            soldiersInPark: [{ id: "s-lit", x: wheel.x, y: wheel.y }]
        });
        expect(dusk.lampsLit).toBe(true);
        expect(dusk.revealedSoldierIds).toContain("s-lit");
        expect(dusk.ridersCount).toBeGreaterThan(0);

        // Power cut stops dark
        const dark = stepAmusementPark(park, 1, { hour: 20, powerOn: false });
        expect(dark.lampsLit).toBe(false);
        expect(dark.ridersCount).toBe(0);

        // Danger empties rides immediately
        const danger = stepAmusementPark(park, 1, { hour: 20, powerOn: true, dangerActive: true });
        expect(danger.ridersCount).toBe(0);

        // Directional falling wheel & coaster track piece loss
        const fall = damageParkRide(park, wheel.id, 100, { hitFoot: true, fallDir: { dx: 1, dy: 0 } });
        expect(fall.fallen).toBe(true);
        expect(fall.crushedTiles).toHaveLength(3);
        expect(getWheelLookoutBonus(park)).toBe(0);
        expect(damageParkRide(park, coaster.id, 50, { coasterPieceIndex: 1 }).brokenPieces).toBe(1);

        // Travelling fair leaves after 3 match days (72h)
        const fair = buildAmusementPark({ seed: 2, size: "fair", origin: { x: 20, y: 20 } });
        stepAmusementPark(fair, FAIR_STAY_HOURS - 1, { hour: 15 });
        expect(fair.departed).toBe(false);
        stepAmusementPark(fair, 1, { hour: 16 });
        expect(fair.departed).toBe(true);

        // Save/load round-trips
        expect(deserializeAmusementPark(serializeAmusementPark(park))).toEqual(park);
    });
});
