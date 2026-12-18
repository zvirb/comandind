import { createMatchState, addCredits, takeWorldSteps, stepInterpolation } from "../matchState.js";

function stepsOver(speed, ticks) {
    const match = createMatchState();
    match.speed = speed;
    let steps = 0;
    for (let i = 0; i < ticks; i++) steps += takeWorldSteps(match);
    return steps;
}

test("each faction starts with the starting credits", () => {
    expect(createMatchState({ startingCredits: 5000 }).credits).toEqual({ factionA: 5000, factionB: 5000, factionC: 5000 });
});

test("addCredits changes one faction and stops at zero", () => {
    const match = createMatchState({ startingCredits: 100 });
    expect(addCredits(match, "factionB", 50)).toBe(150);
    expect(addCredits(match, "factionB", -999)).toBe(0);
    expect(match.credits.factionA).toBe(100);
    expect(() => addCredits(match, "nobody", 1)).toThrow("Unknown faction");
});

test.each([[0, 0], [0.1, 6], [0.25, 15], [0.5, 30], [1, 60], [1.5, 90], [8, 480]])(
    "speed %s runs %i world steps in 60 ticks", (speed, expected) => {
        expect(stepsOver(speed, 60)).toBe(expected);
    }
);

test("interpolation is unchanged at normal speed and spreads over slow steps", () => {
    const match = createMatchState();
    takeWorldSteps(match);
    expect(stepInterpolation(match, 0.4)).toBeCloseTo(0.4);

    match.speed = 0.5;
    takeWorldSteps(match); // half way to the next step
    expect(stepInterpolation(match, 0)).toBeCloseTo(0.5);
    expect(stepInterpolation(match, 1)).toBeCloseTo(1);

    match.speed = 8;
    expect(stepInterpolation(match, 1)).toBe(1);
});
