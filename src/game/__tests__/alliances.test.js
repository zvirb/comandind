/**
 * @jest-environment node
 *
 * Tests for GM03: Free-for-all, teams, team colours, mutual in-game alliances,
 * shared ally vision, and team/FFA victory evaluation.
 */

import { VISIBILITY_STATE, VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { BuildingComponent, HealthComponent, TransformComponent, World } from "../../ecs/index.js";
import {
    areSidesAllied,
    getAlliedSides,
    getSharedVisibilityState,
    getSideColorIndex,
    setInGameAlliance
} from "../alliances.js";
import { createMatchState } from "../matchState.js";
import { evaluateMatchOutcome } from "../winConditions.js";

function makeBuilding(world, side, faction, team = null) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(100, 100));
    e.addComponent(new BuildingComponent("hq", faction, 0, side, team));
    e.addComponent(new HealthComponent(500));
    world.refreshEntity(e);
    return e;
}

describe("GM03 Free-for-all, teams, and alliances", () => {
    test("FFA players have no allies and win individually", () => {
        const players = [
            { id: "p1", faction: "factionA", team: "none", colorIndex: 0, slot: 0 },
            { id: "p2", faction: "factionB", team: "none", colorIndex: 1, slot: 1 },
            { id: "p3", faction: "factionC", team: "none", colorIndex: 2, slot: 2 }
        ];
        const match = createMatchState({ players });
        expect(getAlliedSides(match, "p1")).toEqual([]);
        expect(areSidesAllied(match, "p1", "p2")).toBe(false);
        expect(areSidesAllied(match, "p1", "p1")).toBe(true);
        expect(getSideColorIndex(match, "p2")).toBe(1);

        const world = new World();
        makeBuilding(world, "p1", "factionA", "none");
        const outcome = evaluateMatchOutcome({
            world,
            match,
            players,
            playerId: "p1",
            winCondition: "destroy-buildings",
            knownSides: new Set(["p1", "p2", "p3"])
        });
        expect(outcome.over).toBe(true);
        expect(outcome.outcome).toBe("won");
        expect(outcome.winningSides).toEqual(["p1"]);
    });

    test("teammates share team status, colour lookup, and team victory", () => {
        const players = [
            { id: "p1", faction: "factionA", team: "1", colorIndex: 0, slot: 0 },
            { id: "p2", faction: "factionB", team: "2", colorIndex: 1, slot: 1 },
            { id: "p3", faction: "factionC", team: "1", colorIndex: 4, slot: 2 }
        ];
        const match = createMatchState({ players });
        expect(areSidesAllied(match, "p1", "p3")).toBe(true);
        expect(areSidesAllied(match, "p1", "p2")).toBe(false);
        expect(getAlliedSides(match, "p1")).toEqual(["p3"]);
        expect(getSideColorIndex(match, "p3")).toBe(4);

        const world = new World();
        makeBuilding(world, "p1", "factionA", "1");
        makeBuilding(world, "p3", "factionC", "1");
        const outcome = evaluateMatchOutcome({
            world,
            match,
            players,
            playerId: "p1",
            winCondition: "destroy-buildings",
            knownSides: new Set(["p1", "p2", "p3"])
        });
        expect(outcome.over).toBe(true);
        expect(outcome.outcome).toBe("won");
        expect(outcome.winningSides.sort()).toEqual(["p1", "p3"]);
    });

    test("in-game alliances can be formed and broken mid-match symmetrically", () => {
        const players = [
            { id: "p1", faction: "factionA", team: "1", colorIndex: 0, slot: 0 },
            { id: "p2", faction: "factionB", team: "2", colorIndex: 1, slot: 1 },
            { id: "p3", faction: "factionC", team: "1", colorIndex: 2, slot: 2 }
        ];
        const match = createMatchState({ players });
        expect(setInGameAlliance(match, "p1", "p2", true)).toBe(true);
        expect(areSidesAllied(match, "p1", "p2")).toBe(true);
        expect(areSidesAllied(match, "p2", "p1")).toBe(true);
        // Existing teammate p3 stays allied.
        expect(areSidesAllied(match, "p1", "p3")).toBe(true);
        expect(getAlliedSides(match, "p1")).toEqual(["p2", "p3"]);

        // Breaking p1-p3 removes both directions.
        setInGameAlliance(match, "p1", "p3", false);
        expect(areSidesAllied(match, "p1", "p3")).toBe(false);
        expect(areSidesAllied(match, "p3", "p1")).toBe(false);
        expect(getAlliedSides(match, "p1")).toEqual(["p2"]);
    });

    test("allies share live vision while opponents do not; breaking stops sharing", () => {
        const players = [
            { id: "p1", faction: "factionA", team: "1", colorIndex: 0, slot: 0 },
            { id: "p2", faction: "factionB", team: "1", colorIndex: 1, slot: 1 },
            { id: "p3", faction: "factionC", team: "none", colorIndex: 2, slot: 2 }
        ];
        const match = createMatchState({ players });
        const grid = new VisibilityGrid(32, 32);
        grid.addSource(101, "p2", 10, 10, 3);

        expect(getSharedVisibilityState(grid, match, "p1", 10, 10)).toBe(VISIBILITY_STATE.VISIBLE);
        expect(getSharedVisibilityState(grid, match, "p3", 10, 10)).toBe(VISIBILITY_STATE.UNEXPLORED);

        setInGameAlliance(match, "p1", "p2", false);
        expect(getSharedVisibilityState(grid, match, "p1", 10, 10)).toBe(VISIBILITY_STATE.UNEXPLORED);
    });
});
