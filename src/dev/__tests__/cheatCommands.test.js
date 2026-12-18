import { runCheat, COMMANDS, MAX_SPAWN } from "../cheatCommands.js";
import { createMatchState } from "../../game/matchState.js";

function fakeScene() {
    return {
        match: createMatchState({ startingCredits: 1000 }),
        services: { gameData: { getAvailableUnits: () => [{ id: "main-tank" }, { id: "scout" }] } },
        spawnUnits: jest.fn((id, count) => new Array(count).fill({})),
        endMatch: jest.fn()
    };
}

let scene;
beforeEach(() => { scene = fakeScene(); });

describe("spawn", () => {
    test("defaults to one unit for the first faction", () => {
        expect(runCheat("spawn main-tank", scene)).toEqual({ ok: true, text: "Spawned 1 x main-tank for factionA" });
        expect(scene.spawnUnits).toHaveBeenCalledWith("main-tank", 1, "factionA");
    });

    test.each(["b", "B", "factionB"])("takes a count and faction %s", (faction) => {
        expect(runCheat(`spawn scout 5 ${faction}`, scene).ok).toBe(true);
        expect(scene.spawnUnits).toHaveBeenCalledWith("scout", 5, "factionB");
    });

    test.each(["c", "C", "factionC"])("spawns for Faction C with %s", (faction) => {
        expect(runCheat(`spawn main-tank 1 ${faction}`, scene)).toEqual({ ok: true, text: "Spawned 1 x main-tank for factionC" });
        expect(scene.spawnUnits).toHaveBeenCalledWith("main-tank", 1, "factionC");
    });

    test.each(["spawn", "spawn nope", "spawn scout 0", "spawn scout 1.5", `spawn scout ${MAX_SPAWN + 1}`, "spawn scout 1 z"])(
        "rejects %s", (line) => {
            expect(runCheat(line, scene).ok).toBe(false);
            expect(scene.spawnUnits).not.toHaveBeenCalled();
        }
    );
});

describe("credits", () => {
    test("adds to the chosen faction", () => {
        expect(runCheat("credits 500", scene).text).toBe("factionA now has 1500 credits");
        runCheat("credits -200 b", scene);
        runCheat("credits 250 c", scene);
        expect(scene.match.credits).toEqual({ factionA: 1500, factionB: 800, factionC: 1250 });
    });

    test.each(["credits", "credits lots", "credits 1.5", "credits Infinity"])("rejects %s", (line) => {
        expect(runCheat(line, scene).ok).toBe(false);
        expect(scene.match.credits.factionA).toBe(1000);
    });
});

describe.each([["reveal", "revealMap"], ["instant", "instantBuild"]])("%s", (command, flag) => {
    test("flips, and takes on/off", () => {
        runCheat(command, scene);
        expect(scene.match[flag]).toBe(true);
        runCheat(command, scene);
        expect(scene.match[flag]).toBe(false);
        runCheat(`${command} ON`, scene);
        runCheat(`${command} on`, scene);
        expect(scene.match[flag]).toBe(true);
        runCheat(`${command} off`, scene);
        expect(scene.match[flag]).toBe(false);
        expect(runCheat(`${command} maybe`, scene).ok).toBe(false);
    });
});

describe("speed", () => {
    test.each([["0", 0], ["0.5", 0.5], ["8", 8]])("sets %s", (text, value) => {
        expect(runCheat(`speed ${text}`, scene).ok).toBe(true);
        expect(scene.match.speed).toBe(value);
    });

    test.each(["speed", "speed -1", "speed 9", "speed fast"])("rejects %s", (line) => {
        expect(runCheat(line, scene).ok).toBe(false);
        expect(scene.match.speed).toBe(1);
    });
});

test.each([["win", "won"], ["lose", "lost"]])("%s ends the match as %s", (command, outcome) => {
    expect(runCheat(command, scene).ok).toBe(true);
    expect(scene.endMatch).toHaveBeenCalledWith(outcome);
});

describe("other input", () => {
    test("help lists every command, also outside a match", () => {
        const { ok, text } = runCheat("help", null);
        expect(ok).toBe(true);
        for (const { usage } of Object.values(COMMANDS)) expect(text).toContain(usage);
    });

    test.each(["nope", "constructor", "__proto__"])("%s is unknown", (line) => {
        expect(runCheat(line, scene)).toEqual({ ok: false, text: expect.stringContaining("Unknown command") });
    });

    test("commands need a running match", () => {
        expect(runCheat("win", null)).toEqual({ ok: false, text: "Start a match first." });
    });

    test("real bugs are not hidden as bad input", () => {
        scene.endMatch.mockImplementation(() => { throw new TypeError("boom"); });
        expect(() => runCheat("win", scene)).toThrow("boom");
    });
});
