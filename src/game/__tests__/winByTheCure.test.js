/** @jest-environment node */
/** Winning by the cure (GM34, GM47): the four steps, attacks and stolen notes. docs/gameplay/ways-to-win.md has the rules. */
import { createMatchState, getFactionResources } from "../matchState.js";
import {
    DEFAULT_CURE_RULES, attackTrial, cureHealTimes, cureProgress, deliverMedicine, isNewField, needsMedicine, runTrial, stealNotes, workInLab
} from "../winByTheCure.js";

const MINUTE = 60_000;
const match = () => {
    const made = createMatchState({ winWays: ["cure"], players: [{ id: "a", faction: "factionA" }, { id: "b", faction: "factionB" }] });
    made.neutralTowns = [0, 1, 2, 3, 4].map((i) => ({ id: `t${i}`, trust: { a: 60, b: 60 } }));
    return made;
};
const stepOf = ({ winWays }, group = ["a"]) => cureProgress(winWays.cure, group, 5).step;
const giveSamples = ({ winWays }, side = "a") => Object.assign(winWays.cure.work[side], { samples: [{ x: 10, y: 10 }, { x: 40, y: 10 }, { x: 10, y: 40 }], isSickSeen: true });

test("samples come from three fields that lie apart, and from a sick soldier", () => {
    const made = match();
    const { cure } = made.winWays;
    const work = cure.work.a;
    work.samples.push({ x: 10, y: 10 });
    const progress = cureProgress(cure, ["a"], 5);
    expect(isNewField(progress, { x: 20, y: 10 })).toBe(false);
    expect(isNewField(progress, { x: 26, y: 10 })).toBe(true);
    giveSamples(made);
    work.isSickSeen = false;
    expect(stepOf(made)).toBe(0);
    cure.work.b.isSickSeen = true;
    expect(stepOf(made)).toBe(0);
    expect(stepOf(made, ["a", "b"])).toBe(1); // partners count it together
});

test("the laboratory works 15 minutes, pays in parts, and stops without goods", () => {
    const made = match();
    giveSamples(made);
    const pool = getFactionResources(made, "a");
    Object.assign(pool, { crystal: 60, copper: 1000 });
    let worked = 0;
    for (let i = 0; i < 15; i++) if (workInLab(made, "a", MINUTE)) worked++;
    expect(worked).toBe(8); // five of ten parts were paid: 7.5 minutes, looked at once a minute
    expect(pool.crystal).toBe(0);
    pool.crystal = 60;
    for (let i = 0; i < 7; i++) workInLab(made, "a", MINUTE);
    expect(pool).toMatchObject({ crystal: 0, copper: 920 });
    expect(stepOf(made)).toBe(2);
});

test("an attack starts a trial again and costs the attacker 25 trust in every town, once a minute", () => {
    const made = match();
    const { cure } = made.winWays;
    runTrial(cure, "a", "t0", 4 * MINUTE);
    expect(runTrial(cure, "a", "t1", 5 * MINUTE)).toBe(true);
    expect(attackTrial(made, ["a"], "t0", "b", 0)).toBe(true);
    expect(attackTrial(made, ["a"], "t0", "b", 30_000)).toBe(false);
    attackTrial(made, ["a"], "t1", "b", 0);
    expect(cure.work.a.trials).toEqual({ t0: 0, t1: 5 * MINUTE }); // a finished trial stays finished
    expect(made.neutralTowns.map(({ trust }) => trust.b)).toEqual([10, 10, 10, 10, 10]);
});

test("stolen notes give one step, once", () => {
    const made = match();
    const { cure } = made.winWays;
    expect(stealNotes(cure, "b", 0, 0)).toBe(false);
    expect(stealNotes(cure, "b", 0, 2)).toBe(true);
    expect(stepOf(made, ["b"])).toBe(1);
    expect(stealNotes(cure, "b", 1, 3)).toBe(false);
});

test("medicine goes to two thirds of the towns, each once, and heals twice as fast", () => {
    const made = match();
    const { cure } = made.winWays;
    giveSamples(made);
    cure.work.a.labMs = DEFAULT_CURE_RULES.labMinutes * MINUTE;
    expect(needsMedicine(made, "a", "t0")).toBe(false);
    for (const id of ["t0", "t1", "t2"]) runTrial(cure, "a", id, 5 * MINUTE);
    cure.steps.a = stepOf(made);
    expect(cure.steps.a).toBe(3);
    expect([cureHealTimes(made, "a"), cureHealTimes(made, "b"), cureHealTimes({}, "a")]).toEqual([2, 1, 1]);
    expect(deliverMedicine(made, "a", "t0")).toBe(true);
    expect(deliverMedicine(made, "a", "t0")).toBe(false);
    for (const id of ["t1", "t2"]) deliverMedicine(made, "a", id);
    expect(stepOf(made)).toBe(3);
    deliverMedicine(made, "a", "t3");
    expect(stepOf(made)).toBe(4);
});
