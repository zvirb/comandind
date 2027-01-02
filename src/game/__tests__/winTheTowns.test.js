/** @jest-environment node */
/** Winning by the towns (GM06, GM47): who a town belongs to, and the clock. docs/gameplay/ways-to-win.md has the rules. */
import { createMatchState } from "../matchState.js";
import { stepTownWin, townClocks, updateBelonging } from "../winTheTowns.js";
import { townsNeeded } from "../winWays.js";

const MINUTE = 60_000;
const town = (i, trust) => ({ id: `t${i}`, food: 50, lit: true, lost: false, trust });
const matchWith = (towns, { players = [{ id: "a" }, { id: "b" }], ways = ["towns"] } = {}) => {
    const match = createMatchState({ winWays: ways, players: players.map((player) => ({ faction: "factionA", ...player })) });
    match.neutralTowns = towns;
    return match;
};
const five = (own) => [0, 1, 2, 3, 4].map((i) => town(i, i < own ? { a: 70 } : {}));
const step = (match, minutes, { groups = [["a"], ["b"]], from = 0 } = {}) => stepTownWin(match, groups, townsNeeded(match), from * MINUTE, minutes * MINUTE);

test("a match has the ways that were ticked, and none without", () => {
    expect(matchWith([], { ways: [] }).winWays).toBeNull();
    expect(matchWith([], { ways: ["beacon"] }).winWays).toBeNull();
    const { winWays } = matchWith([]);
    expect(winWays.towns).not.toBeNull();
    expect(winWays.cure).toBeNull();
});

test("a town joins at 60 trust, stays down to 40, and goes to whom it trusts more", () => {
    const match = matchWith([town(0, { a: 59 })]);
    const [only] = match.neutralTowns;
    const { belongs } = match.winWays.towns;
    expect(updateBelonging(match)).toEqual([]);
    only.trust.a = 60;
    expect(updateBelonging(match)).toEqual([{ kind: "town-joined", townId: "t0", side: "a" }]);
    only.trust.a = 41;
    expect(updateBelonging(match)).toEqual([]);
    only.trust.b = 65;
    expect(updateBelonging(match).map(({ kind, side }) => [kind, side])).toEqual([["town-left", "a"], ["town-joined", "b"]]);
    expect(belongs.t0).toBe("b");
    only.trust.b = 39;
    updateBelonging(match);
    expect(belongs.t0).toBeUndefined();
});

test("20 minutes with enough towns win the match, and everybody hears it coming", () => {
    const match = matchWith(five(3));
    expect(townsNeeded(match)).toBe(3);
    const heard = [];
    for (let minute = 0; minute < 19; minute++) heard.push(...step(match, 1, { from: minute }));
    expect(heard.map(({ kind }) => kind).filter((kind) => kind.startsWith("clock"))).toEqual(["clock-start", "clock-half", "clock-five-minutes", "clock-last-minute"]);
    expect(match.winWays.towns.wonBy).toBeUndefined();
    step(match, 1, { from: 19 });
    expect(match.winWays.towns.wonBy).toEqual(["a"]);
});

test("hungry, dark and lost towns don't count, and a rival one town behind stops the clock", () => {
    const match = matchWith(five(3));
    step(match, 10);
    for (const change of [{ food: 0 }, { lit: false }, { lost: true }]) {
        const before = { ...match.neutralTowns[0] };
        const elapsed = townClocks(match)[0].elapsedMs;
        Object.assign(match.neutralTowns[0], change);
        step(match, 1, { from: 10 });
        expect(match.winWays.towns.counts.a).toBe(2);
        expect(townClocks(match)[0].elapsedMs).toBe(elapsed - MINUTE);
        Object.assign(match.neutralTowns[0], before);
    }
    match.neutralTowns[3].trust.b = match.neutralTowns[4].trust.b = 80;
    const elapsed = townClocks(match)[0].elapsedMs;
    step(match, 1, { from: 13 });
    expect(match.winWays.towns.counts).toEqual({ a: 3, b: 2 });
    expect(townClocks(match)[0].elapsedMs).toBe(elapsed - MINUTE);
});

test("partners count their towns together and go on with the clock one of them had", () => {
    const match = matchWith(five(3), { players: [{ id: "a" }, { id: "b" }, { id: "c" }] });
    match.neutralTowns.push(town(5, { a: 70 }), town(6, { b: 70 }));
    step(match, 5, { groups: [["a"], ["b"], ["c"]] });
    match.neutralTowns[0].trust = { b: 70 };
    step(match, 5, { groups: [["a", "b"], ["c"]], from: 5 });
    expect(match.winWays.towns.counts).toEqual({ a: 5, b: 5, c: 0 });
    expect(townClocks(match)).toHaveLength(1);
    expect(townClocks(match)[0].elapsedMs).toBe(10 * MINUTE);
});

test("the clock goes on after saving and loading", () => {
    const match = matchWith(five(3));
    step(match, 12);
    const copy = JSON.parse(JSON.stringify(match));
    step(copy, 8, { from: 12 });
    expect(copy.winWays.towns.wonBy).toEqual(["a"]);
});
