import { describe, expect, jest, test } from "@jest/globals";
import { createCommand, executeCommand } from "../../../core/CommandSystem.js";
import { createMatchState } from "../../../game/matchState.js";
import { AttackWavePlanner } from "../../tactics/AttackWavePlanner.js";
import { computeDesiredComposition } from "../../army/ArmyComposer.js";
import { cleanHabits, keepHabits, loadHabits, planFromHabits, traitsOf, withMatch } from "../habits.js";
import { readPlan, RivalModel } from "../RivalModel.js";
import { planOf } from "../rivalPlan.js";
import { ModelError } from "../../commander/modelServices.js";

const flyer = { air: 0.4, infantry: 0.2, "light-armour": 0.3, "heavy-armour": 0.1, firstAttackMin: 9, guarded: 0.6 };
const matchOf = (more = {}) => createMatchState({ players: [{ id: "player1", faction: "factionA", isHuman: true }, { id: "player2", faction: "factionB", isHuman: false, aiDifficulty: "hard" }], ...more });
const order = (match, playerId, payload) => executeCommand(createCommand("ai_plan", payload, { tick: 1, playerId, seq: 0 }), { world: { entities: new Set(), simTimeMs: 0 }, match });
const plan = { mood: "defend", prepare: ["air"], raid: "harass_harvest", by: "model" };

describe("the plan of a computer player", () => {
    test("the command sets it for a computer player, and for nobody else", () => {
        const match = matchOf();
        expect(order(match, "player2", plan).ok).toBe(true);
        expect(planOf(match, "player2")).toEqual(plan);
        expect(order(match, "player1", plan).ok).toBe(false);
        expect(planOf(match, "player1")).toBeNull();
        expect(order(matchOf({ online: true }), "player2", plan).ok).toBe(false);
    });

    test("what doesn't belong to it is refused", () => {
        expect(() => order(matchOf(), "player2", { ...plan, mood: "cheat" })).not.toThrow(); // becomes the usual mood
        expect(readPlan("{\"mood\":\"cheat\",\"prepare\":[],\"raid\":\"none\",\"why\":\"\"}")).toBeNull();
        expect(readPlan("{\"mood\":\"attack\",\"prepare\":[\"ghosts\"],\"raid\":\"none\",\"why\":\"\"}")).toBeNull();
        expect(readPlan("no idea")).toBeNull();
        expect(readPlan("```json\n{\"mood\":\"attack\",\"prepare\":[\"air\"],\"raid\":\"none\",\"why\":\"Few guns there.\"}\n```")).toEqual({ plan: { mood: "attack", prepare: ["air"], raid: "none", by: "model" }, why: "Few guns there." });
    });

    test("one that is set on attacking goes with fewer units, one that defends waits for more", () => {
        const launches = (sizeShare) => {
            const waves = new AttackWavePlanner({ minWaveSize: 10 });
            waves.sizeShare = sizeShare;
            const units = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, x: 0, y: 0, health: 100, maxHealth: 100, strength: 10 }));
            return waves.update({ simTimeMs: 600000, availableUnits: units, enemyTargets: [{ id: 99, x: 500, y: 0, type: "hq", isBuilding: true }] }).action;
        };
        expect(launches(1)).toBe("hold");
        expect(launches(1.5)).toBe("hold");
        expect(launches(0.6)).not.toBe("hold");
    });

    test("a quarter of its army goes against what it expects, and what it sees decides the rest", () => {
        const mix = computeDesiredComposition({ threatProfile: { infantry: 5 }, expected: ["air"] });
        expect(mix.aa).toBeCloseTo(0.25);
        expect(Object.values(mix).reduce((a, b) => a + b)).toBeCloseTo(1);
        expect(computeDesiredComposition({ threatProfile: { infantry: 5 } }).aa).toBeUndefined();
    });
});

describe("opponents that learn", () => {
    test("they prepare from the third match on", () => {
        const one = withMatch(null, flyer);
        expect(planFromHabits(one, "hard")).toBeNull();
        const two = withMatch(one, flyer);
        expect(traitsOf(two)).toEqual(["air"]);
        expect(planFromHabits(two, "hard")).toEqual({ mood: "steady", prepare: ["air"], raid: "none", by: "habits" });
        expect(planFromHabits(two, "easy")).toBeNull();
    });

    test("a new way of playing shows after a few matches", () => {
        let habits = null;
        for (let i = 0; i < 10; i++) habits = withMatch(habits, flyer);
        const soldiers = { ...flyer, air: 0, infantry: 0.9, firstAttackMin: 3, guarded: 0 };
        for (let i = 0; i < 4; i++) habits = withMatch(habits, soldiers);
        expect(traitsOf(habits)).toEqual(["infantry", "early", "trucks"]);
        expect(planFromHabits(habits, "brutal")).toMatchObject({ mood: "defend", prepare: ["infantry"], raid: "harass_harvest" });
        expect(planFromHabits(habits, "normal")).toMatchObject({ mood: "steady", prepare: ["infantry"], raid: "none" });
    });

    test("they can be made to forget, and nonsense in the store is nothing", () => {
        const data = new Map();
        const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
        keepHabits(withMatch(null, flyer), storage);
        expect(loadHabits(storage)).toMatchObject({ matches: 1, air: 0.4 });
        keepHabits(null, storage);
        expect(loadHabits(storage)).toBeNull();
        expect(cleanHabits({ matches: 3, air: 7 })).toBeNull();
    });
});

describe("a model that leads an opponent", () => {
    const leader = (ask, { trouble = null } = {}) => {
        const match = matchOf();
        const send = jest.fn((next) => order(match, "player2", next));
        const world = {
            simTimeMs: 0, groupTaskSystem: { map: { tileSize: 48, width: 64, height: 64 }, ownOf: () => [], baseOf: () => [], sightOf: () => [], knownBuildings: () => [] }
        };
        const models = { used: 0, whyNoModel: () => trouble, choice: () => ({ service: "ollama", model: "test", limit: 5 }) };
        return { match, world, send, models, model: new RivalModel({ world, match, side: "player2", models, send, learned: ["you fly a lot"], ask }) };
    };
    const answer = JSON.stringify({ mood: "attack", prepare: ["air"], raid: "none", why: "They show few guns." });

    test("it sets the plan, tells what was learned, and sends nothing when nothing changes", async () => {
        const ask = jest.fn(async () => answer);
        const { model, world, send, match, models } = leader(ask);
        model.update();
        expect(ask).not.toHaveBeenCalled();
        world.simTimeMs = 61000;
        await model.update();
        expect(ask.mock.calls[0][1].user).toContain("you fly a lot");
        expect(planOf(match, "player2")).toMatchObject({ mood: "attack", prepare: ["air"], by: "model" });
        await model.update(); // not yet
        world.simTimeMs += 91000;
        await model.update();
        expect(ask).toHaveBeenCalledTimes(2);
        expect(send).toHaveBeenCalledTimes(1);
        expect(models.used).toBe(2);
    });

    test("without an answer the plan stays and the match goes on", async () => {
        const { model, world, send } = leader(async () => {
            throw new ModelError("no_answer");
        });
        world.simTimeMs = 61000;
        await model.update();
        expect(model.trouble).toBe("no_answer");
        expect(send).not.toHaveBeenCalled();
        const limited = leader(jest.fn(), { trouble: "limit" });
        limited.world.simTimeMs = 61000;
        expect(limited.model.update()).toBeNull();
        expect(limited.model.trouble).toBe("limit");
    });
});
