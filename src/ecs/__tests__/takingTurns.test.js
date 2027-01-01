import { hasTurn, roundOfTurns } from "../takingTurns.js";

test("everybody has a turn in every step until an army is very large", () => {
    expect([0, 300, 600].map(roundOfTurns)).toEqual([1, 1, 1]);
    expect([601, 1200].map(roundOfTurns)).toEqual([2, 2]);
    expect([1201, 5000].map(roundOfTurns)).toEqual([4, 4]);
    expect(hasTurn({ id: 7 }, { tick: 3 }, 1)).toBe(true);
});

test("in a round each unit has exactly one turn, and the turns are spread evenly", () => {
    for (const steps of [2, 4]) {
        const turns = new Map();
        for (let tick = 100; tick < 100 + steps; tick++) {
            let inThisStep = 0;
            for (let id = 1; id <= 400; id++) {
                if (!hasTurn({ id }, { tick }, steps)) continue;
                turns.set(id, (turns.get(id) ?? 0) + 1);
                inThisStep++;
            }
            expect(inThisStep).toBe(400 / steps);
        }
        expect(turns.size).toBe(400);
        expect(new Set(turns.values())).toEqual(new Set([1]));
    }
});
