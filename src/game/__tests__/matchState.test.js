import {
    createMatchState,
    STARTING_UNIT_LOADOUT,
    getStartingUnitSpecs,
    addCredits,
    getFactionResources,
    addFactionResource,
    canFactionAfford,
    spendFactionResources,
    addPollution,
    getMatchSmogTier,
    burnFactionDiesel,
    synthesizeFactionCleanEnergy,
    huntFactionFood,
    tradeFactionResources,
    takeWorldSteps,
    stepInterpolation
} from "../matchState.js";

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

test("each faction starts with the 10 starting resources, bootstrap loadout, and zero pollution", () => {
    const start = {
        food: 25,
        concrete: 40,
        steel: 35,
        diesel: 0,
        copper: 0,
        crystal: 0,
        plastics: 0,
        helium: 0,
        "dirty-energy": 12,
        "clean-energy": 0
    };
    const match = createMatchState({ startingResources: start });
    expect(getFactionResources(match, "factionA")).toEqual(start);
    expect(getFactionResources(match, "factionB")).toEqual(start);
    expect(getFactionResources(match, "factionC")).toEqual(start);
    expect(match.startingUnits.factionA).toEqual(["builder", "mobile-mine", "mine-truck"]);
    expect(match.startingUnits.factionB).toEqual(STARTING_UNIT_LOADOUT);
    expect(match.startingUnits.factionC).toEqual(STARTING_UNIT_LOADOUT);
    expect(match.pollution).toBe(0);
    expect(getMatchSmogTier(match).id).toBe("clean-skies");
});

test("getStartingUnitSpecs spawns 1 builder, 1 free mobile-mine, and 1 free mine-truck spaced apart (Q71)", () => {
    const specs = getStartingUnitSpecs({ startPosition: { x: 10, y: 10 }, faction: "factionA", tileSize: 48 });
    expect(specs.map((s) => s.unitId)).toEqual(["builder", "mobile-mine", "mine-truck"]);
    expect(specs.every((s) => s.free === true && s.faction === "factionA")).toBe(true);
    const d01 = Math.hypot(specs[1].x - specs[0].x, specs[1].y - specs[0].y);
    const d02 = Math.hypot(specs[2].x - specs[0].x, specs[2].y - specs[0].y);
    const d12 = Math.hypot(specs[2].x - specs[1].x, specs[2].y - specs[1].y);
    expect(d01).toBeGreaterThanOrEqual(48 * 3);
    expect(d02).toBeGreaterThanOrEqual(48 * 3);
    expect(d12).toBeGreaterThanOrEqual(48 * 6);
});

test("faction resource helpers add, spend (with pollution), burn, synthesize, hunt and trade", () => {
    const match = createMatchState({
        startingResources: {
            food: 10,
            concrete: 12,
            steel: 8,
            diesel: 6,
            copper: 4,
            crystal: 3,
            "dirty-energy": 5,
            "clean-energy": 2
        }
    });

    expect(addFactionResource(match, "factionB", "crystal", 3)).toBe(6);
    expect(getFactionResources(match, "factionA").crystal).toBe(3);

    expect(canFactionAfford(match, "factionA", { steel: 5, "dirty-energy": 6 })).toBe(true);
    expect(canFactionAfford(match, "factionA", { steel: 5, "clean-energy": 3 })).toBe(false);

    expect(spendFactionResources(match, "factionA", { steel: 2, "dirty-energy": 2 })).toBe(true);
    expect(match.pollution).toBe(2);
    expect(match.emissions.factionA).toBe(2);

    expect(burnFactionDiesel(match, "factionA")).toBe(true);
    expect(match.pollution).toBe(5);

    expect(synthesizeFactionCleanEnergy(match, "factionA")).toBe(true);
    expect(match.pollution).toBe(3);

    expect(huntFactionFood(match, "factionA", 4)).toBe(14);
    expect(tradeFactionResources(match, "factionA", "concrete", "steel", 4)).toBe(true);
    expect(getFactionResources(match, "factionA").concrete).toBe(8);
    expect(getFactionResources(match, "factionA").steel).toBe(7);

    expect(addPollution(match, "factionB", 90)).toBe(93);
    expect(getMatchSmogTier(match).id).toBe("blackout-crisis");
    expect(() => getFactionResources(match, "nobody")).toThrow("Unknown faction");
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
