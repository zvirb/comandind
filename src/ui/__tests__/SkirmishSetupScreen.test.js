/**
 * Tests for UI08: Skirmish setup model and DOM screen.
 */

import {
    MAX_SKIRMISH_PLAYERS,
    RANDOM_FACTION_ID,
    buildMatchLaunchParams,
    cloneSkirmishSetup,
    createDefaultSkirmishSetup,
    cyclePlayerColor,
    mapPlayerCountForGenerator,
    setPlayerColor,
    validateSkirmishSetup
} from "../skirmishSetupModel.js";
import { SkirmishSetupScreen } from "../SkirmishSetupScreen.js";

const SAMPLE_FACTIONS = new Map([
    ["factionA", { id: "factionA", name: "UN Containment Command" }],
    ["factionB", { id: "factionB", name: "Non-Aligned Liberation Front" }],
    ["factionC", { id: "factionC", name: "Geneva Energetics Commission" }]
]);

const SAMPLE_MAP_SIZES = [
    { maxPlayers: 2, tiles: 256 },
    { maxPlayers: 4, tiles: 384 },
    { maxPlayers: 8, tiles: 512 }
];

describe("skirmishSetupModel", () => {
    test("creates 8 default slots with 2 active players on opposing teams", () => {
        const setup = createDefaultSkirmishSetup({ seed: 12345 });
        expect(setup.slots).toHaveLength(MAX_SKIRMISH_PLAYERS);
        expect(setup.slots[0].type).toBe("human");
        expect(setup.slots[1].type).toBe("normal");
        expect(setup.slots.slice(2).every((s) => s.type === "open")).toBe(true);
        expect(setup.startingCredits).toBe(5000);
        expect(setup.speedId).toBe("medium");
        expect(setup.winCondition).toBe("destroy-buildings");
        expect(setup.timeOfDay).toBe("cycle");
        expect(setup.superweapons).toBe(true);

        const colors = new Set(setup.slots.map((s) => s.colorIndex));
        expect(colors.size).toBe(MAX_SKIRMISH_PLAYERS);

        expect(validateSkirmishSetup(setup)).toEqual({
            canStart: true,
            activePlayers: 2,
            reason: ""
        });
    });

    test("swaps player colours instead of creating collisions", () => {
        const setup = createDefaultSkirmishSetup({ seed: 42 });
        setPlayerColor(setup, 0, 1);
        expect(setup.slots[0].colorIndex).toBe(1);
        expect(setup.slots[1].colorIndex).toBe(0);

        cyclePlayerColor(setup, 0, -1);
        expect(setup.slots[0].colorIndex).toBe(0);
        expect(setup.slots[1].colorIndex).toBe(1);

        const colors = new Set(setup.slots.map((s) => s.colorIndex));
        expect(colors.size).toBe(MAX_SKIRMISH_PLAYERS);
    });

    test("validates player count, opposing teams, and FFA", () => {
        const tooFew = createDefaultSkirmishSetup({ seed: 1 });
        tooFew.slots[1].type = "open";
        const r1 = validateSkirmishSetup(tooFew);
        expect(r1.canStart).toBe(false);
        expect(r1.reason).toMatch(/opponent/i);

        const oneTeam = createDefaultSkirmishSetup({ seed: 1 });
        oneTeam.slots[1].team = "1";
        const r2 = validateSkirmishSetup(oneTeam);
        expect(r2.canStart).toBe(false);
        expect(r2.reason).toMatch(/opposing teams/i);

        const ffa = createDefaultSkirmishSetup({ seed: 1 });
        ffa.slots[0].team = "none";
        ffa.slots[1].team = "none";
        ffa.slots[2].type = "hard";
        ffa.slots[2].team = "none";
        expect(validateSkirmishSetup(ffa)).toEqual({
            canStart: true,
            activePlayers: 3,
            reason: ""
        });
    });

    test("maps odd player counts up to supported generator sizes", () => {
        expect(mapPlayerCountForGenerator(2)).toBe(2);
        expect(mapPlayerCountForGenerator(3)).toBe(4);
        expect(mapPlayerCountForGenerator(4)).toBe(4);
        expect(mapPlayerCountForGenerator(5)).toBe(6);
        expect(mapPlayerCountForGenerator(7)).toBe(8);
        expect(mapPlayerCountForGenerator(8)).toBe(8);
    });

    test("builds deterministic match launch params including random factions", () => {
        const setup = createDefaultSkirmishSetup({
            seed: 98765,
            biome: "desert",
            speedId: "fast",
            startingCredits: 10000,
            winCondition: "destroy-hq",
            timeOfDay: "day",
            superweapons: false
        });
        setup.slots[0].faction = RANDOM_FACTION_ID;
        setup.slots[1].faction = RANDOM_FACTION_ID;
        setup.slots[2].type = "brutal";
        setup.slots[2].faction = "factionC";
        setup.slots[2].team = "2";

        const launchA = buildMatchLaunchParams(cloneSkirmishSetup(setup), { mapSizes: SAMPLE_MAP_SIZES });
        const launchB = buildMatchLaunchParams(cloneSkirmishSetup(setup), { mapSizes: SAMPLE_MAP_SIZES });
        expect(launchA).toEqual(launchB);
        expect(launchA.playerCount).toBe(3);
        expect(launchA.mapPlayerCount).toBe(4);
        expect(launchA.mapSize).toEqual({ width: 384, height: 384 });
        expect(launchA.biome).toBe("desert");
        expect(launchA.speedId).toBe("fast");
        expect(launchA.speed).toBe(2);
        expect(launchA.startingCredits).toBe(10000);
        expect(launchA.winCondition).toBe("destroy-hq");
        expect(launchA.timeOfDay).toBe("day");
        expect(launchA.superweapons).toBe(false);
        expect(["factionA", "factionB", "factionC"]).toContain(launchA.playerFaction);
        expect(launchA.players[2].aiDifficulty).toBe("brutal");
    });
});

describe("SkirmishSetupScreen DOM", () => {
    afterEach(() => {
        document.body.replaceChildren();
        delete document.documentElement.dataset.faction;
    });

    test("renders 8 rows, focuses Start match on show, and handles Escape", () => {
        const setup = createDefaultSkirmishSetup({ seed: 555 });
        const onBack = jest.fn();
        const onStart = jest.fn();
        const screen = new SkirmishSetupScreen(setup, {
            factions: SAMPLE_FACTIONS,
            mapSizes: SAMPLE_MAP_SIZES,
            onBack,
            onStart
        });
        screen.show();

        const rows = document.querySelectorAll(".skirmish-table tbody tr");
        expect(rows).toHaveLength(8);
        expect(document.querySelector(".skirmish-preview")).not.toBeNull();

        const startBtn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Start match");
        expect(startBtn).not.toBeUndefined();
        expect(startBtn.disabled).toBe(false);
        expect(document.activeElement).toBe(startBtn);

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", cancelable: true }));
        expect(screen.root.contains(document.activeElement)).toBe(true);
        expect(document.activeElement).not.toBe(startBtn);
        startBtn.click();
        expect(onStart).toHaveBeenCalledTimes(1);

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(onBack).toHaveBeenCalledTimes(1);

        screen.destroy();
        // After destroy, Escape listener is detached.
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(onBack).toHaveBeenCalledTimes(1);
    });

    test("blocks Start match on single team and preserves state across reopen", () => {
        const setup = createDefaultSkirmishSetup({ seed: 777 });
        setup.slots[1].team = "1";
        const onStart = jest.fn();

        const screen = new SkirmishSetupScreen(setup, {
            factions: SAMPLE_FACTIONS,
            mapSizes: SAMPLE_MAP_SIZES,
            onStart
        });
        screen.show();

        const startBtn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Start match");
        expect(startBtn.disabled).toBe(true);
        expect(document.querySelector(".skirmish-error").textContent).toMatch(/opposing teams/i);
        startBtn.click();
        expect(onStart).not.toHaveBeenCalled();

        // Click colour swatch on row 0 -> swaps with row 1
        const colorBtns = document.querySelectorAll(".skirmish-color-btn");
        colorBtns[0].click();
        expect(setup.slots[0].colorIndex).toBe(1);
        expect(setup.slots[1].colorIndex).toBe(0);

        screen.destroy();
        const reopened = new SkirmishSetupScreen(setup, {
            factions: SAMPLE_FACTIONS,
            mapSizes: SAMPLE_MAP_SIZES
        });
        reopened.show();
        expect(document.querySelector(".skirmish-seed-input").value).toBe("777");
        reopened.destroy();
    });

    test("keeps last concrete faction skin when human selects random", () => {
        const setup = createDefaultSkirmishSetup({ seed: 888 });
        setup.slots[0].faction = "factionB";
        const screen = new SkirmishSetupScreen(setup, {
            factions: SAMPLE_FACTIONS,
            mapSizes: SAMPLE_MAP_SIZES
        });
        expect(document.documentElement.dataset.faction).toBe("factionB");

        setup.slots[0].faction = RANDOM_FACTION_ID;
        screen.applyCurrentSkin();
        expect(document.documentElement.dataset.faction).toBe("factionB");
        screen.destroy();
    });

    test("validates player cap for hand-made maps and locks biome/seed controls (M11)", () => {
        const setup = createDefaultSkirmishSetup({ mapId: "four-corners", seed: 101 });
        expect(setup.mapId).toBe("four-corners");
        expect(setup.biome).toBe("temperate");
        for (let i = 2; i < 5; i++) {
            setup.slots[i].type = "normal";
        }
        const overCap = validateSkirmishSetup(setup);
        expect(overCap.canStart).toBe(false);
        expect(overCap.reason).toMatch(/Four Corners.*4 players/i);

        const screen = new SkirmishSetupScreen(setup, {
            factions: SAMPLE_FACTIONS,
            mapSizes: SAMPLE_MAP_SIZES
        });
        screen.show();
        expect(document.querySelector(".skirmish-seed-input").disabled).toBe(true);
        expect(document.querySelector(".skirmish-error").textContent).toMatch(/Four Corners.*4 players/i);
        screen.destroy();

        setup.slots[4].type = "open";
        const launch = buildMatchLaunchParams(setup, { mapSizes: SAMPLE_MAP_SIZES });
        expect(launch.mapId).toBe("four-corners");
        expect(launch.mapName).toBe("Four Corners");
        expect(launch.biome).toBe("temperate");
    });
});
