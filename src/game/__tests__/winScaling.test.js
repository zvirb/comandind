/**
 * @jest-environment node
 *
 * Tests for GM27: win scaling across 2 to 8 sides (with/without alliances),
 * alliance holding sums, handmade map eligibility checks, independent own-win
 * tracking for duplicate factions, and rules.json schema validation.
 */

import fs from "fs";
import path from "path";
import {
    canTickWinOnMap,
    DEFAULT_WIN_SCALING,
    countEffectiveSides,
    createOwnWinTracker,
    getWinTargetsForMatch,
    cureTownsNeededOf,
    sumAllianceHoldings,
    townsNeededOf
} from "../winScaling.js";

const RULES = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../public/assets/data/rules.json"), "utf8")
);

describe("GM27 Win scaling for 2 to 8 sides", () => {
    test("scales targets from rules.json for 2, 3, 4, 6, and 8 sides", () => {
        expect(getWinTargetsForMatch({ sideCount: 2, rules: RULES }).farShoresNeeded).toBe(1);
        expect(getWinTargetsForMatch({ sideCount: 3, rules: RULES }).farShoresNeeded).toBe(2);
        expect(getWinTargetsForMatch({ sideCount: 4, rules: RULES }).farShoresNeeded).toBe(2);
        expect(getWinTargetsForMatch({ sideCount: 6, rules: RULES }).farShoresNeeded).toBe(3);
        expect(getWinTargetsForMatch({ sideCount: 8, rules: RULES }).farShoresNeeded).toBe(3);
        expect([2, 4, 6, 8].map((sideCount) => getWinTargetsForMatch({ sideCount, rules: RULES }).townsNeeded)).toEqual([3, 4, 4, 5]);
        expect(getWinTargetsForMatch({ sideCount: 8, rules: RULES }).prizesNeeded).toBe(2);
        expect(RULES.winScaling).toEqual(DEFAULT_WIN_SCALING);
    });

    test("takes fewer towns when the land had room for fewer, and two thirds of them for the cure", () => {
        const four = getWinTargetsForMatch({ sideCount: 4, rules: RULES });
        expect([7, 9, 5, 4].map((towns) => townsNeededOf(four, towns))).toEqual([4, 4, 3, 3]);
        expect([3, 5, 7, 9].map(cureTownsNeededOf)).toEqual([2, 4, 5, 6]);
    });

    test("says why a map can't be won by towns or the cure", () => {
        const on = (townCount) => canTickWinOnMap({ conditionId: "towns", mapMeta: { kind: "handmade", townCount } });
        expect(on(9).allowed).toBe(true);
        expect(on(0).reason).toBe("This map has no towns.");
        expect(on(1).reason).toBe("This map has only 1 town. It takes 3.");
    });

    test("counts each alliance as one effective side and sums alliance holdings", () => {
        const players = [
            { id: "p1", team: "1" },
            { id: "p2", team: "1" },
            { id: "p3", team: "2" },
            { id: "p4", team: "2" }
        ];
        expect(countEffectiveSides(players)).toBe(2);
        expect(getWinTargetsForMatch({ players, rules: RULES }).farShoresNeeded).toBe(1);
        expect(sumAllianceHoldings(players, { p1: 1, p2: 2, p3: 1, p4: 0 })).toEqual({
            "team:1": 3,
            "team:2": 1
        });
    });

    test("rejects wins on handmade maps that lack enough towns or prizes", () => {
        const targets = getWinTargetsForMatch({ sideCount: 4, rules: RULES });
        const badTowns = canTickWinOnMap({
            conditionId: "control-points",
            mapMeta: { kind: "handmade", townCount: 2, prizeCount: 5 },
            targets
        });
        expect(badTowns.allowed).toBe(false);
        expect(badTowns.reason).toMatch(/only has 2 towns/i);

        const okTowns = canTickWinOnMap({
            conditionId: "control-points",
            mapMeta: { kind: "handmade", townCount: 4, prizeCount: 5 },
            targets
        });
        expect(okTowns.allowed).toBe(true);

        expect(canTickWinOnMap({
            conditionId: "prizes",
            mapMeta: { kind: "handmade", townCount: 5, prizeCount: 1 },
            targets
        }).allowed).toBe(false);
    });

    test("tracks own-win progress independently for two sides sharing the same faction", () => {
        const tracker = createOwnWinTracker();
        tracker.setProgress("p1", "ring", 2, 3);
        tracker.setProgress("p2", "ring", 3, 3);
        expect(tracker.getProgress("p1", "ring").value).toBe(2);
        expect(tracker.getProgress("p2", "ring").value).toBe(3);
        expect(tracker.findWinner("ring")).toBe("p2");
    });
});
