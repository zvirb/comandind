/**
 * @jest-environment node
 *
 * Tests for GM04: Multiple concurrent win conditions, pause/reset/rollback
 * break modes, start/half/last-minute warnings, visible clocks, ally team
 * sharing, earliest-start tie-breaking, save/load round-trip, and setup model.
 */

import {
    CLOCK_BREAK_MODES,
    EXTRA_WIN_CONDITIONS,
    WinClockManager
} from "../winClocks.js";
import {
    buildMatchLaunchParams,
    createDefaultSkirmishSetup
} from "../../ui/skirmishSetupModel.js";

describe("GM04 Multiple win conditions & shared clocks", () => {
    test("supports two ticked wins in one match and ends on whichever finishes first", () => {
        const mgr = new WinClockManager([
            { id: "beacon", label: "Signal beacon", durationMs: 180_000, breakMode: CLOCK_BREAK_MODES.RESET },
            { id: "far-shore", label: "Hold far shore", durationMs: 120_000, breakMode: CLOCK_BREAK_MODES.PAUSE }
        ]);

        const s1 = mgr.step(0, 60_000, { beacon: { "team:1": true }, "far-shore": { "team:2": true } });
        expect(s1.won).toBeNull();
        expect(s1.warnings.map((w) => w.kind)).toEqual(expect.arrayContaining(["start", "half"]));
        expect(s1.clocks).toHaveLength(2);

        const s2 = mgr.step(60_000, 60_000, { beacon: { "team:1": true }, "far-shore": { "team:2": true } });
        expect(s2.won).toEqual({
            conditionId: "far-shore",
            holderKey: "team:2",
            startedAtMs: 0
        });
    });

    test("handles pause, reset, and rollback break modes accurately", () => {
        const mgr = new WinClockManager([
            { id: "p", durationMs: 100_000, breakMode: CLOCK_BREAK_MODES.PAUSE },
            { id: "r", durationMs: 100_000, breakMode: CLOCK_BREAK_MODES.RESET },
            { id: "b", durationMs: 100_000, breakMode: CLOCK_BREAK_MODES.ROLLBACK, rollbackRate: 0.5 }
        ]);

        mgr.step(0, 40_000, { p: { "team:1": true }, r: { "team:1": true }, b: { "team:1": true } });
        const after = mgr.step(40_000, 20_000, { p: { "team:1": false }, r: { "team:1": false }, b: { "team:1": false } });

        const byId = Object.fromEntries(after.clocks.map((c) => [c.conditionId, c]));
        expect(byId.p.elapsedMs).toBe(40_000);
        expect(byId.p.paused).toBe(true);
        expect(byId.r).toBeUndefined();
        expect(byId.b.elapsedMs).toBe(30_000);
    });

    test("fires start, half, and last-minute warnings once each and breaks ties by earliest start", () => {
        const mgr = new WinClockManager([
            { id: "monument", durationMs: 180_000, breakMode: CLOCK_BREAK_MODES.PAUSE }
        ]);

        const w1 = mgr.step(0, 10_000, { monument: { "team:1": true } });
        expect(w1.warnings.map((w) => w.kind)).toEqual(["start"]);

        // Team 2 starts later but catches up on the same step (e.g. shorter clock in multi-win)
        const tieMgr = new WinClockManager([
            { id: "a", durationMs: 100_000, breakMode: CLOCK_BREAK_MODES.PAUSE },
            { id: "b", durationMs: 80_000, breakMode: CLOCK_BREAK_MODES.PAUSE }
        ]);
        tieMgr.step(0, 20_000, { a: { "team:1": true } });
        tieMgr.step(20_000, 80_000, { a: { "team:1": true }, b: { "team:2": true } });
        const check = tieMgr.step(100_000, 0, { a: { "team:1": true }, b: { "team:2": true } });
        expect(check.won).toEqual({
            conditionId: "a",
            holderKey: "team:1",
            startedAtMs: 0
        });

        // Last-minute warning fires once
        const w2 = mgr.step(10_000, 80_000, { monument: { "team:1": true } });
        expect(w2.warnings.map((w) => w.kind)).toEqual(["half"]);
        const w3 = mgr.step(90_000, 40_000, { monument: { "team:1": true } });
        expect(w3.warnings.map((w) => w.kind)).toEqual(["last-minute"]);
        const w4 = mgr.step(130_000, 10_000, { monument: { "team:1": true } });
        expect(w4.warnings).toEqual([]);
    });

    test("round-trips running clocks cleanly through save/load JSON", () => {
        const defs = [{ id: "far-shore", label: "Far shore", durationMs: 180_000, breakMode: CLOCK_BREAK_MODES.PAUSE }];
        const mgr = new WinClockManager(defs);
        mgr.step(5_000, 70_000, { "far-shore": { "team:1": true } });

        const saved = JSON.parse(JSON.stringify(mgr.toJSON()));
        const restored = WinClockManager.fromJSON(saved, defs);
        expect(restored.getVisibleClocks()).toEqual(mgr.getVisibleClocks());

        const done = restored.step(75_000, 110_000, { "far-shore": { "team:1": true } });
        expect(done.won).toEqual({
            conditionId: "far-shore",
            holderKey: "team:1",
            startedAtMs: 5_000
        });
    });

    test("skirmishSetupModel keeps extra win conditions unticked by default and passes ticked ones", () => {
        expect(EXTRA_WIN_CONDITIONS.some((c) => c.id === "far-shore")).toBe(true);
        const def = createDefaultSkirmishSetup({ seed: 10 });
        expect(def.extraWinConditions).toEqual([]);

        const ticked = createDefaultSkirmishSetup({ seed: 10, extraWinConditions: ["towns", "far-shore", "unknown"] });
        const params = buildMatchLaunchParams(ticked, { mapSizes: [{ maxPlayers: 2, tiles: 256 }] });
        expect(params.extraWinConditions).toEqual(["towns"]);
    });
});
