/**
 * @jest-environment node
 */

import {
    WIN_THE_TOWNS_RULES,
    countTownsByGroup,
    createWinTheTownsState,
    deserializeWinTheTowns,
    findQualifyingMajority,
    getTownVictoryThresholds,
    hashWinTheTowns,
    runSupplyOnlyHeadlessMatch,
    serializeWinTheTowns,
    stepWinTheTowns
} from "../winTheTowns.js";

describe("GM06 winTheTowns", () => {
    test("threshold table matches ways-to-win.md for 2 to 8 sides and sums alliances", () => {
        expect(getTownVictoryThresholds(2)).toEqual({ townsOnMap: 5, townsNeeded: 3, leadMargin: 2 });
        expect(getTownVictoryThresholds(3)).toEqual({ townsOnMap: 7, townsNeeded: 4, leadMargin: 2 });
        expect(getTownVictoryThresholds(4)).toEqual({ townsOnMap: 7, townsNeeded: 4, leadMargin: 2 });
        expect(getTownVictoryThresholds(5)).toEqual({ townsOnMap: 9, townsNeeded: 4, leadMargin: 2 });
        expect(getTownVictoryThresholds(6)).toEqual({ townsOnMap: 9, townsNeeded: 4, leadMargin: 2 });
        expect(getTownVictoryThresholds(7)).toEqual({ townsOnMap: 11, townsNeeded: 5, leadMargin: 2 });
        expect(getTownVictoryThresholds(8)).toEqual({ townsOnMap: 11, townsNeeded: 5, leadMargin: 2 });

        // Alliance adds up its towns and requires >= 2 lead over runner-up.
        const allied = createWinTheTownsState({
            startingSideCount: 4,
            alliances: { factionA: "team1", factionB: "team1", factionC: "team2" },
            towns: [
                { id: "t1", ownerSide: "factionA", trust: { factionA: 80 } },
                { id: "t2", ownerSide: "factionA", trust: { factionA: 80 } },
                { id: "t3", ownerSide: "factionB", trust: { factionB: 80 } },
                { id: "t4", ownerSide: "factionB", trust: { factionB: 80 } },
                { id: "t5", ownerSide: "factionC", trust: { factionC: 80 } },
                { id: "t6", ownerSide: "factionC", trust: { factionC: 80 } },
                { id: "t7", ownerSide: null, trust: {} }
            ]
        });
        expect(countTownsByGroup(allied)).toEqual({ team1: 4, team2: 2 });
        expect(findQualifyingMajority(allied)).toEqual({ group: "team1", count: 4, runnerUpCount: 2 });

        // Lead of only 1 does not qualify.
        allied.towns[6].ownerSide = "factionC";
        allied.towns[6].trust.factionC = 80;
        expect(findQualifyingMajority(allied)).toBeNull();
    });

    test("stopped train cuts supply so town drifts back and clock runs backwards at 1x speed", () => {
        const state = createWinTheTownsState({
            startingSideCount: 2,
            towns: [
                { id: "t1", trust: { factionA: 70 } },
                { id: "t2", trust: { factionA: 70 } },
                { id: "t3", trust: { factionA: 70 } },
                { id: "t4", trust: { factionB: 10 } },
                { id: "t5", trust: { factionB: 10 } }
            ]
        });

        // Hold for 5 minutes (300s).
        stepWinTheTowns(state, 300);
        expect(state.clockSec).toBe(300);
        expect(state.leadingGroup).toBe("factionA");
        expect(state.towns[0].flagSide).toBe("factionA");

        // Train stops -> town 3 becomes hungry, loses trust, drops flag, clock runs back at 1x speed.
        state.towns[2].hungry = true;
        stepWinTheTowns(state, 60);
        expect(state.towns[2].ownerSide).toBeNull();
        expect(state.towns[2].flagSide).toBeNull();
        expect(state.clockSec).toBe(240);
    });

    test("headless match wins by supply alone after 20 minutes with deterministic save/load", () => {
        const match = runSupplyOnlyHeadlessMatch({ startingSideCount: 2, stepSec: 10 });
        expect(match.winnerGroup).toBe("factionA");
        expect(match.clockSec).toBe(WIN_THE_TOWNS_RULES.holdDurationSec);
        expect(match.announced.start).toBe(true);
        expect(match.announced.half).toBe(true);
        expect(match.announced.fiveMinLeft).toBe(true);
        expect(match.announced.oneMinLeft).toBe(true);
        expect(match.announced.victory).toBe(true);

        const saved = serializeWinTheTowns(match);
        const loaded = deserializeWinTheTowns(saved);
        expect(hashWinTheTowns(loaded)).toBe(hashWinTheTowns(match));
    });
});
