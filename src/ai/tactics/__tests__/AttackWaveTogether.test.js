/** Waves that arrive together and finish what they start (AI42). */

import { COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { AttackWavePlanner, WAVE_STATES } from "../AttackWavePlanner.js";

const TILE = 48;
const tank = (id, tx, extra = {}) => ({ id, x: tx * TILE, y: 0, health: 1, maxHealth: 1, strength: 2, ...extra });
const refinery = { id: 90, type: "refinery", x: 200 * TILE, y: 0, health: 10, maxHealth: 10, isBuilding: true };
const guard = (id, tx = 200, strength = 2) => ({ id, x: tx * TILE, y: 0, strength });
const makePlanner = (extra) => new AttackWavePlanner({ minWaveSize: 4, stageDistance: 20 * TILE, defenseRadius: 11 * TILE, ...extra });
const step = (planner, simTimeMs, availableUnits, extra = {}) => planner.update({
    simTimeMs, availableUnits, enemyTargets: [refinery], enemyDefenders: [], rallyPoint: { x: 0, y: 0 }, ...extra
});
const at = (...tiles) => tiles.map((tx, i) => tank(i + 1, tx));

test("marches, forms up out of range, and goes in once it stands together", () => {
    const planner = makePlanner();
    expect(step(planner, 0, at(0, 1, 2, 3))).toMatchObject({ action: "march", launched: true });
    // The first is near, two are far behind: it waits
    const stop = step(planner, 1000, at(181, 168, 168, 180));
    expect(stop).toMatchObject({ action: "form-up", target: { x: 181 * TILE } });
    expect(step(planner, 2000, at(181, 169, 169, 181))).toMatchObject({ action: "form-up", target: stop.target });
    const assault = step(planner, 9000, at(181, 180, 179, 181));
    expect(assault).toMatchObject({ action: "retarget", target: { id: 90 }, command: { type: COMMAND_TYPES.ATTACK } });
});

test("the fast ones wait on the way when the slow ones fall behind, but not for ever", () => {
    const known = { enemyDefenders: [guard(1, 150, 6)] };
    const planner = makePlanner();
    step(planner, 0, at(0, 0, 0, 0), known);
    expect(step(planner, 1000, at(60, 58, 30, 30), known).action).toBe("form-up");
    expect(step(planner, 45000, at(60, 58, 35, 35), known).action).toBe("form-up");
    expect(step(planner, 46000, at(60, 60, 57, 57), known).action).toBe("march");
});

test("far stronger than all it knows of, the first ones don't wait for the last", () => {
    const planner = makePlanner();
    const known = { enemyDefenders: [guard(1, 150, 1)] };
    step(planner, 0, at(0, 0, 0, 0), known);
    expect(step(planner, 1000, at(60, 58, 57, 30), known).action).toBe("march");
    expect(step(planner, 2000, at(181, 180, 179, 150), known).action).toBe("form-up");
    expect(step(planner, 3000, at(181, 180, 179, 150), known)).toMatchObject({ action: "retarget", target: { id: 90 } });
});

test("waits at home while the enemy known at the goal is stronger, up to twice the usual size", () => {
    const planner = makePlanner();
    const enemyDefenders = [guard(1, 195, 6), guard(2, 200, 6), guard(3, 60, 50)]; // the last is nowhere near the goal
    expect(step(planner, 0, at(0, 0, 0, 0), { enemyDefenders }).action).toBe("hold");
    expect(planner.state).toBe(WAVE_STATES.GATHERING);
    expect(step(planner, 1000, at(0, 0, 0, 0, 0, 0, 0, 0), { enemyDefenders }).launched).toBe(true);
});

test("goes with half as many against an enemy that has a builder and no building yet", () => {
    const enemyTargets = [{ id: 91, type: "builder", x: refinery.x, y: 0, health: 5, maxHealth: 5 }];
    expect(step(makePlanner(), 0, at(0, 0), { enemyTargets }).launched).toBe(true);
    expect(step(makePlanner(), 0, at(0, 0)).launched).toBeUndefined();
});

test("replacements follow in groups, and count for the front only once they are there", () => {
    const planner = makePlanner();
    step(planner, 0, at(0, 0, 0, 0));
    const front = at(100, 100, 100, 100);
    expect(step(planner, 1000, [...front, tank(5, 0)]).unitIds).toHaveLength(4);
    expect(step(planner, 2000, [...front, tank(5, 0), tank(6, 0)]).unitIds).toHaveLength(6);
    expect([...planner.followers]).toEqual([5, 6]);
    step(planner, 3000, [...at(100, 100, 100, 100), tank(5, 95), tank(6, 95)]);
    expect(planner.followers.size).toBe(0);
});

test("a front that is losing falls back to those behind it instead of going home", () => {
    const planner = makePlanner();
    step(planner, 0, at(0, 0, 0, 0));
    const behind = [5, 6, 7, 8].map((id) => tank(id, 40));
    step(planner, 1000, [...at(100, 100, 100, 100), ...behind]);
    const result = step(planner, 2000, [tank(1, 100), ...behind], { enemyDefenders: [guard(1, 104), guard(2, 104), guard(3, 104)] });
    expect(result).toMatchObject({ state: WAVE_STATES.ATTACKING, action: "fall-back", target: { x: 40 * TILE }, command: { type: COMMAND_TYPES.MOVE } });
    // Without anyone behind it goes home
    const alone = makePlanner();
    step(alone, 0, at(0, 0, 0, 0));
    expect(step(alone, 2000, [tank(1, 100)], { enemyDefenders: [guard(1, 104), guard(2, 104), guard(3, 104)] }).action).toBe("retreat");
});

test("drops a vehicle it was after for the first building that comes in sight", () => {
    const planner = makePlanner({ stageDistance: 1 });
    const harvester = { id: 80, type: "harvester", x: 100 * TILE, y: 0, health: 1, maxHealth: 1 };
    step(planner, 0, at(100, 100, 100, 100), { enemyTargets: [harvester] });
    expect(step(planner, 1000, at(100, 100, 100, 100), { enemyTargets: [harvester, refinery] }).target.id).toBe(90);
});

test("a few shaken crews don't turn back a wave that is far stronger than what it faces", () => {
    const wave = () => at(150, 150, 150, 150, 150, 150).map((unit, i) => ({ ...unit, panicking: i < 2 }));
    const launch = () => { const planner = makePlanner(); step(planner, 0, at(0, 0, 0, 0, 0, 0)); return planner; };
    expect(step(launch(), 1000, wave(), { enemyDefenders: [guard(1, 152)] }).state).toBe(WAVE_STATES.ATTACKING);
    expect(step(launch(), 1000, wave(), { enemyDefenders: [1, 2, 3, 4].map((id) => guard(id, 152)) }).action).toBe("retreat");
});

test("formed vanguard assaults an unguarded or outmatched building without waiting on distant followers", () => {
    const planner = makePlanner();
    step(planner, 0, at(0, 0, 0, 0));
    const front = [tank(1, 181), tank(2, 180), tank(3, 181)];
    const followers = [tank(5, 10), tank(6, 12)];
    const stop = step(planner, 1000, [...front, ...followers]);
    expect(stop.action).toBe("form-up");
    const assault = step(planner, 2000, [...front, ...followers]);
    expect(assault).toMatchObject({ action: "retarget", target: { id: 90 }, command: { type: COMMAND_TYPES.ATTACK } });

    // Even with a weak guard present, 3x2=6 >= 2*1.3=2.6 and 3*2 >= 4 lets the formed vanguard go in immediately
    const guarded = makePlanner();
    step(guarded, 0, at(0, 0, 0, 0));
    const enemyDefenders = [guard(1, 200, 2)];
    step(guarded, 1000, [...front, ...followers], { enemyDefenders });
    expect(step(guarded, 2000, [...front, ...followers], { enemyDefenders })).toMatchObject({ action: "retarget", target: { id: 90 } });
});

test("non-building targets do not trigger the 20-tile final staging halt, and GATHERING prioritizes buildings", () => {
    const lead = { id: "near-9", type: "unit", x: 200 * TILE, y: 0, health: 1, maxHealth: 1 };
    const planner = makePlanner();
    step(planner, 0, at(0, 0, 0, 0), { enemyTargets: [lead] });
    expect(step(planner, 1000, at(185, 185, 185, 185), { enemyTargets: [lead] }).action).toBe("retarget");

    const ghostUnit = { id: 77, type: "scout", x: 50 * TILE, y: 0, health: 1, maxHealth: 1, certainty: 0.9 };
    const pickPlanner = makePlanner();
    const res = step(pickPlanner, 0, at(0, 0, 0, 0), { enemyTargets: [ghostUnit, refinery] });
    expect(res.launched).toBe(true);
    expect(pickPlanner.currentTargetId).toBe(90);
});

describe("after a lost fight (AI60)", () => {
    const farm = { ...refinery, id: 92, type: "farm", x: 0, y: 200 * TILE };
    /** A wave meets six guards, loses two of its four, turns back and comes home. Nobody is in sight there afterwards. */
    const beaten = (tiles) => {
        const planner = makePlanner({ regroupCooldownMs: 1000 });
        step(planner, 0, at(0, 0, 0, 0));
        const guards = [1, 2, 3, 4, 5, 6].map((id) => guard(id, tiles + 4));
        expect(step(planner, 1000, at(tiles, tiles), { enemyDefenders: guards }).action).toBe("retreat");
        expect(step(planner, 20000, at(0, 0, 0, 0))).toMatchObject({ action: "regrouped", unitIds: [1, 2] });
        return planner;
    };

    test.each([["at the goal", 190], ["on the way", 100]])("beaten %s, it waits until it is clearly stronger", (_, tiles) => {
        const planner = beaten(tiles);
        expect(step(planner, 21000, at(0, 0, 0, 0)).action).toBe("hold");
        expect(step(planner, 22000, at(0, 0, 0, 0, 0, 0, 0, 0)).launched).toBe(true);
    });

    test("it goes for something that lies elsewhere meanwhile", () => {
        expect(step(beaten(190), 21000, at(0, 0, 0, 0), { enemyTargets: [refinery, farm] })).toMatchObject({ launched: true, target: { id: "march-92" } });
    });

    test("after some minutes it tries the same place again", () => {
        expect(step(beaten(190), 262000, at(0, 0, 0, 0)).launched).toBe(true);
    });
});
