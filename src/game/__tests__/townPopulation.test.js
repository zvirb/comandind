/**
 * @jest-environment node
 */
import { World } from "../../ecs/World.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { createMatchState } from "../matchState.js";
import { placeNeutralTowns } from "../neutralTowns.js";
import {
    GAME_DAY_SEC,
    HOUSING_CAPACITY,
    addReturningSoldiers,
    addTownRefugees,
    housingCapacityOf,
    initTownPopulation,
    stepAllTownPopulations,
    stepTownPopulation,
    totalPopulation
} from "../townPopulation.js";

function makeTown(capHouses = 10, opts = {}) {
    const buildings = Array.from({ length: capHouses }, (_, i) => ({
        id: `h-${i}`,
        buildingType: "home",
        category: "homes",
        role: "home",
        health: 200,
        maxHealth: 200
    }));
    const town = { id: "t1", food: 100, lit: true, layout: { buildings } };
    initTownPopulation(town, opts);
    return town;
}

describe("TW33 town population dynamics", () => {
    test("ages people through children -> pupils -> workers -> elders over 10 days with integer counts", () => {
        const town = makeTown(12, { children: 10, pupils: 0, workers: 0, elders: 0, jobs: 20, mood: 40 });
        for (let d = 0; d < 10; d++) {
            stepTownPopulation(town, GAME_DAY_SEC);
            const p = town.populationState;
            expect(Number.isInteger(p.children)).toBe(true);
            expect(Number.isInteger(p.pupils)).toBe(true);
            expect(Number.isInteger(p.workers)).toBe(true);
            expect(Number.isInteger(p.elders)).toBe(true);
        }
        expect(town.populationState.pupils + town.populationState.workers + town.populationState.elders).toBeGreaterThan(0);
    });

    test("housing capacities match town-rules.json (5/12/30) and 1950 births exceed deaths in peace", () => {
        expect(HOUSING_CAPACITY).toEqual({ home: 5, flats: 12, "high-block": 30 });
        const town = makeTown(30, { children: 20, pupils: 20, workers: 50, elders: 10, jobs: 10, mood: 40 });
        expect(housingCapacityOf(town)).toBe(150);
        stepTownPopulation(town, GAME_DAY_SEC);
        expect(town.populationState.totals.births).toBeGreaterThan(town.populationState.totals.deaths);
    });

    test("arrivals obey link caps, refugees & returning soldiers enter cleanly, and departures record causes", () => {
        const openTown = makeTown(20, { workers: 10, jobs: 40, mood: 80, linkType: "rail" });
        stepTownPopulation(openTown, 120);
        expect(openTown.populationState.totals.arrivals).toBeGreaterThan(0);

        const cutTown = makeTown(20, { workers: 10, jobs: 40, mood: 80, linkType: "cut" });
        stepTownPopulation(cutTown, 120);
        expect(cutTown.populationState.totals.arrivals).toBe(0);

        addTownRefugees(cutTown, 8);
        addReturningSoldiers(cutTown, 3);
        expect(cutTown.populationState.totals.refugees).toBe(8);
        expect(cutTown.populationState.totals.returningSoldiers).toBe(3);

        // Hunger departure cause
        cutTown.food = 0;
        stepTownPopulation(cutTown, 120);
        expect(cutTown.populationState.departureCauses["no-food"]).toBeGreaterThan(0);

        // Danger departure cause
        cutTown.food = 100;
        stepTownPopulation(cutTown, 120, { danger: true });
        expect(cutTown.populationState.departureCauses.danger).toBeGreaterThan(0);

        // Overcrowded no-home departure cause
        const tiny = makeTown(1, { workers: 15, jobs: 20, mood: 60 });
        stepTownPopulation(tiny, 120);
        expect(tiny.populationState.departureCauses["no-home"]).toBeGreaterThan(0);
    });

    test("two computers stay identical, save/load preserves population, and 11 towns run under 0.1ms/step", () => {
        const run = () => {
            const match = createMatchState({ factions: ["factionA", "factionB"] });
            match.neutralTowns = placeNeutralTowns({
                width: 256, height: 256,
                startPositions: Array.from({ length: 8 }, (_, i) => ({ x: 128 + Math.round(Math.cos(i) * 80), y: 128 + Math.round(Math.sin(i) * 80) })),
                seed: 21
            });
            for (const t of match.neutralTowns) initTownPopulation(t, { jobs: 25, mood: 75 });
            for (let i = 0; i < 120; i++) stepAllTownPopulations(match, 1);
            return match;
        };
        const a = run();
        const b = run();
        expect(a.neutralTowns.map((t) => t.populationState)).toEqual(b.neutralTowns.map((t) => t.populationState));
        expect(totalPopulation(a.neutralTowns[0].populationState)).toBeGreaterThan(0);

        const saved = serializeMatch({ world: new World(), match: a, seed: 21 });
        const loaded = deserializeMatch(saved, { world: new World() });
        expect(loaded.match.neutralTowns[0].populationState).toEqual(a.neutralTowns[0].populationState);

        const t0 = performance.now();
        for (let i = 0; i < 600; i++) stepAllTownPopulations(a, 1 / 15);
        expect((performance.now() - t0) / 600).toBeLessThan(0.1);
    });
});
