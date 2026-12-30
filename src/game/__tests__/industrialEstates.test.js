import {
    ESTATE_RULES,
    buildIndustrialEstate,
    captureEstateByForce,
    deserializeIndustrialEstate,
    getEstateShiftState,
    requestEstateService,
    serializeIndustrialEstate,
    stepIndustrialEstate
} from "../../mapgen/industrialEstates.js";

describe("TW30 industrial estates", () => {
    test("10 seeds enforce size ranges, downwind >= 8-tile home buffer, 3-tile loop road, docks and 2-way yards", () => {
        for (let seed = 1; seed <= 10; seed += 1) {
            const size = seed % 2 === 0 ? "major-city" : "big-town";
            const est = buildIndustrialEstate({
                seed,
                size,
                townCenter: { x: 20, y: 20 },
                homes: [{ x: 20, y: 20 }, { x: 24, y: 20 }],
                windDirection: { dx: 1, dy: 0 }
            });
            expect(est.distanceToNearestHome).toBeGreaterThanOrEqual(8);
            expect(est.downwind).toBe(true);
            expect(est.loopRoad.widthTiles).toBe(3);
            expect(est.loopRoad.gates).toHaveLength(2);
            expect(est.loopRoad.builderCanLoopWithoutTurning).toBe(true);
            expect(est.loopRoad.longestLorryCanLoopWithoutTurning).toBe(true);
            expect(est.units.length).toBeGreaterThanOrEqual(ESTATE_RULES[size].minUnits);
            expect(est.units.length).toBeLessThanOrEqual(ESTATE_RULES[size].maxUnits);
            for (const u of est.units) {
                expect(u.yard.entrances.length).toBeGreaterThanOrEqual(2);
                expect(u.yard.lorrySlots).toBe(2);
                expect(u.longWallStopsShots).toBe(true);
                expect(u.roofHoldsSoldiers).toBe(true);
            }
        }
    });

    test("shifts, cut-off closures, trust-gated repairs/trade, capture-once loot and save/load", () => {
        const est = buildIndustrialEstate({ seed: 3, size: "big-town", unitCount: 8 });
        const morning = getEstateShiftState(est, 7);
        expect(morning.sirenActive).toBe(true);
        expect(morning.bicyclesArriving).toBeGreaterThan(0);

        const night = getEstateShiftState(est, 23);
        expect(night.nightLightsOnUnits).toBeGreaterThanOrEqual(2);
        expect(night.nightLightsOnUnits).toBeLessThanOrEqual(3);

        // Trust-gated repair garage (max 2 bays) & storehouse buy
        expect(requestEstateService(est, { type: "repair", trust: 0 }).ok).toBe(false);
        expect(requestEstateService(est, { type: "repair", trust: 20 }).ok).toBe(true);
        expect(requestEstateService(est, { type: "repair", trust: 20 }).ok).toBe(true);
        expect(requestEstateService(est, { type: "repair", trust: 20 }).ok).toBe(false);
        expect(requestEstateService(est, { type: "buy", trust: 20, quantity: 10 }).quantity).toBe(10);

        // Cut-off closes units one by one
        const closed1 = stepIndustrialEstate(est, { cutOff: true });
        expect(closed1.closedThisStep).toBe(est.units[0].id);
        expect(est.units[0].open).toBe(false);

        // Force capture yields stockpile once and costs trust
        const c1 = captureEstateByForce(est, "b");
        expect(c1.loot).toBeGreaterThan(0);
        expect(c1.trustPenalty).toBeGreaterThan(0);
        const c2 = captureEstateByForce(est, "a");
        expect(c2.loot).toBe(0);

        // Save/load round-trips
        expect(deserializeIndustrialEstate(serializeIndustrialEstate(est))).toEqual(est);
    });
});
