/**
 * Tests for UI08 & UI32: Skirmish setup model, doctrine cards, starting
 * materials, DS19 speeds, clickable aspect-accurate preview, and DOM screen.
 */

import {
    DEFAULT_BASE_STARTING_RESOURCES,
    FACTION_CARDS,
    MAX_SKIRMISH_PLAYERS,
    RANDOM_FACTION_ID,
    assignStartPosition,
    buildMatchLaunchParams,
    cloneSkirmishSetup,
    computePreviewSize,
    createDefaultSkirmishSetup,
    cyclePlayerColor,
    getFactionCard,
    getPreviewStartPoints,
    getStartingResourcesForMaterials,
    mapPlayerCountForGenerator,
    resolvePlayerStartIndices,
    setPlayerColor,
    validateSkirmishSetup
} from "../skirmishSetupModel.js";
import { SkirmishSetupScreen } from "../SkirmishSetupScreen.js";
import { forgetPlaces } from "../kit/keepPlace.js";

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
    test.each(["normal", "few", "off"])("passes %s predators to the match", (predators) => {
        const setup = createDefaultSkirmishSetup({ seed: 1, predators });
        expect(buildMatchLaunchParams(cloneSkirmishSetup(setup), { mapSizes: SAMPLE_MAP_SIZES }).predators).toBe(predators);
    });

    test("creates 8 default slots with 2 active players on opposing teams", () => {
        const setup = createDefaultSkirmishSetup({ seed: 12345 });
        expect(setup.slots).toHaveLength(MAX_SKIRMISH_PLAYERS);
        expect(setup.slots[0].type).toBe("human");
        expect(setup.slots[1].type).toBe("normal");
        expect(setup.slots.slice(2).every((s) => s.type === "open")).toBe(true);
        expect(setup.startingMaterials).toBe("normal");
        expect(setup.speedId).toBe("medium");
        expect(setup.winCondition).toBe("destroy-buildings");
        expect(setup.timeOfDay).toBe("cycle");
        expect(setup.superweapons).toBe(true);
        expect(setup.slots.every((s) => s.startIndex === null)).toBe(true);

        const colors = new Set(setup.slots.map((s) => s.colorIndex));
        expect(colors.size).toBe(MAX_SKIRMISH_PLAYERS);

        expect(validateSkirmishSetup(setup)).toEqual({
            canStart: true,
            activePlayers: 2,
            reason: ""
        });
    });

    test("scales Few / Normal / Plenty starting materials while keeping Tier 2-4 resources locked at 0", () => {
        const few = getStartingResourcesForMaterials("few", DEFAULT_BASE_STARTING_RESOURCES);
        const normal = getStartingResourcesForMaterials("normal", DEFAULT_BASE_STARTING_RESOURCES);
        const plenty = getStartingResourcesForMaterials("plenty", DEFAULT_BASE_STARTING_RESOURCES);

        expect(few.steel).toBe(Math.round(75 * 0.6));
        expect(few.concrete).toBe(Math.round(65 * 0.6));
        expect(few.food).toBe(Math.round(35 * 0.6));
        expect(normal).toEqual(DEFAULT_BASE_STARTING_RESOURCES);
        expect(plenty.steel).toBe(150);
        expect(plenty.concrete).toBe(130);
        expect(plenty.food).toBe(70);

        for (const pool of [few, normal, plenty]) {
            expect(pool.diesel).toBe(0);
            expect(pool.copper).toBe(0);
            expect(pool.crystal).toBe(0);
            expect(pool.plastics).toBe(0);
            expect(pool.helium).toBe(0);
            expect(pool["clean-energy"]).toBe(0);
        }
    });

    test("provides short doctrine cards for each faction and Random", () => {
        for (const id of ["factionA", "factionB", "factionC", RANDOM_FACTION_ID]) {
            const card = getFactionCard(id);
            expect(card).toBe(FACTION_CARDS[id]);
            expect(card.idea.length).toBeGreaterThan(10);
            expect(card.strengths).toHaveLength(2);
            expect(card.lacks.length).toBeGreaterThan(5);
        }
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

    test("assigns, swaps, toggles, and deterministically resolves start positions", () => {
        const setup = createDefaultSkirmishSetup({ mapId: "four-corners", seed: 42 });
        assignStartPosition(setup, 0, 2);
        expect(setup.slots[0].startIndex).toBe(2);

        assignStartPosition(setup, 1, 2);
        expect(setup.slots[1].startIndex).toBe(2);
        expect(setup.slots[0].startIndex).toBeNull();

        assignStartPosition(setup, 1, 2);
        expect(setup.slots[1].startIndex).toBeNull();

        const resolvedA = resolvePlayerStartIndices(setup.slots.slice(0, 2), 4, 42);
        const resolvedB = resolvePlayerStartIndices(setup.slots.slice(0, 2), 4, 42);
        expect(resolvedA).toEqual(resolvedB);
        expect(new Set(resolvedA).size).toBe(2);
    });

    test("preserves aspect ratio for square and long maps in preview geometry", () => {
        const square = computePreviewSize(256, 256, 260, 148);
        expect(square.width).toBe(148);
        expect(square.height).toBe(148);

        const wide = computePreviewSize(512, 256, 260, 148);
        expect(wide.width).toBe(260);
        expect(wide.height).toBe(130);

        const tall = computePreviewSize(128, 256, 260, 148);
        expect(tall.width).toBe(74);
        expect(tall.height).toBe(148);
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

    test("natural land has a start for each player, mirrored land and coasts a start for 2, 4, 6 or 8 (M41)", () => {
        const setup = createDefaultSkirmishSetup({ seed: 5 });
        setup.slots[2].type = "normal";
        const launch = (changes) => buildMatchLaunchParams({ ...cloneSkirmishSetup(setup), ...changes }, { mapSizes: SAMPLE_MAP_SIZES });
        expect(launch({})).toMatchObject({ mapLayout: "natural", mapPlayerCount: 3 });
        expect(launch({ mapLayout: "mirrored" })).toMatchObject({ mapLayout: "mirrored", mapPlayerCount: 4 });
        expect(launch({ waterMode: "coast" })).toMatchObject({ mapPlayerCount: 4 });
        expect(launch({ mapLayout: undefined }).mapLayout).toBe("natural"); // a setup from before this choice
    });

    test("builds deterministic match launch params with materials, start picks, and DS19 speeds", () => {
        const setup = createDefaultSkirmishSetup({
            mapId: "four-corners",
            seed: 98765,
            speedId: "fast",
            startingMaterials: "plenty",
            winCondition: "destroy-hq",
            timeOfDay: "day",
            superweapons: false
        });
        setup.slots[0].faction = RANDOM_FACTION_ID;
        setup.slots[0].startIndex = 3;
        setup.slots[1].faction = RANDOM_FACTION_ID;
        setup.slots[2].type = "brutal";
        setup.slots[2].faction = "factionC";
        setup.slots[2].team = "2";
        setup.slots[2].startIndex = 1;

        const launchA = buildMatchLaunchParams(cloneSkirmishSetup(setup), { mapSizes: SAMPLE_MAP_SIZES });
        const launchB = buildMatchLaunchParams(cloneSkirmishSetup(setup), { mapSizes: SAMPLE_MAP_SIZES });
        expect(launchA).toEqual(launchB);
        expect(launchA.playerCount).toBe(3);
        expect(launchA.speedId).toBe("fast");
        expect(launchA.speed).toBe(1.25);
        expect(launchA.startingMaterials).toBe("plenty");
        expect(launchA.startingResources.steel).toBe(150);
        expect(launchA.startingResources.concrete).toBe(130);
        expect(launchA.startingResources.diesel).toBe(0);
        expect(launchA.players[0].startIndex).toBe(3);
        expect(launchA.players[2].startIndex).toBe(1);
        expect(new Set(launchA.players.map((p) => p.startIndex)).size).toBe(3);
        expect(launchA.winCondition).toBe("destroy-hq");
        expect(launchA.timeOfDay).toBe("day");
        expect(launchA.superweapons).toBe(false);
        expect(["factionA", "factionB", "factionC"]).toContain(launchA.playerFaction);
        expect(launchA.players[2].aiDifficulty).toBe("brutal");
    });

    test("a match can end by the clock, and doesn't unless it is chosen (GM35)", () => {
        const setup = createDefaultSkirmishSetup();
        expect(buildMatchLaunchParams(setup).setEndMinutes).toBe(0);
        setup.setEndMinutes = 90;
        expect(buildMatchLaunchParams(setup).setEndMinutes).toBe(90);
        setup.setEndMinutes = 45;
        expect(buildMatchLaunchParams(setup).setEndMinutes).toBe(0);
    });
});

describe("SkirmishSetupScreen DOM", () => {
    afterEach(() => {
        forgetPlaces();
        document.body.replaceChildren();
        delete document.documentElement.dataset.faction;
    });

    test("renders 8 rows, faction doctrine card, Materials selector, focuses Start match, and handles Escape", () => {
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

        expect(document.querySelectorAll(".skirmish-table tbody tr")).toHaveLength(8);
        expect(document.querySelector(".skirmish-preview")).not.toBeNull();
        expect(document.querySelector(".skirmish-faction-card").textContent).toContain("UN Containment Command");
        expect(document.body.textContent).toContain("Materials");
        expect(document.body.textContent).not.toContain("Start credits");

        // Selecting player 2 row updates the faction doctrine card.
        document.querySelectorAll(".skirmish-table tbody tr")[1].click();
        expect(document.querySelector(".skirmish-faction-card").textContent).toContain("Non-Aligned Liberation Front");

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
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(onBack).toHaveBeenCalledTimes(1);
    });

    test("the small map of a random map: the old one stays paler, and its numbers wait for the new one", () => {
        const setup = createDefaultSkirmishSetup({ seed: 10 });
        let arrive = null;
        let asked = 0;
        const drawMap = (next, size, onPicture) => {
            arrive = onPicture;
            return ++asked !== 3; // the third change doesn't touch the map
        };
        const screen = new SkirmishSetupScreen(setup, { factions: SAMPLE_FACTIONS, mapSizes: SAMPLE_MAP_SIZES, drawMap });
        screen.show();
        const canvas = document.querySelector(".skirmish-preview");
        const note = document.querySelector(".skirmish-preview-note");
        expect([canvas.classList.contains("is-old"), note.textContent]).toEqual([true, "Drawing the map…"]);

        const picture = { mapWidth: 256, mapHeight: 256, starts: [{ x: 41, y: 96 }, { x: 215, y: 157 }], towns: [] };
        jest.spyOn(canvas, "getContext").mockReturnValue(null);
        jest.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: canvas.width, height: canvas.height });
        const press = () => {
            const [, { x, y }] = getPreviewStartPoints(setup, canvas.width, canvas.height, picture);
            canvas.dispatchEvent(new MouseEvent("click", { clientX: x, clientY: y, bubbles: true }));
        };
        press();
        expect(setup.slots[0].startIndex).toBeNull();
        arrive({ picture });
        expect([canvas.classList.contains("is-old"), note.hidden]).toEqual([false, true]);
        screen.notifyChange(); // another map
        expect(canvas.classList.contains("is-old")).toBe(true);
        press();
        expect(setup.slots[0].startIndex).toBeNull();
        arrive({ picture });
        press();
        expect(setup.slots[0].startIndex).toBe(1);

        arrive({ picture: null });
        expect(note.textContent).toContain("No picture of this map");
        screen.destroy();
    });

    test("clicking a numbered start marker on the preview assigns it to the selected player", () => {
        const setup = createDefaultSkirmishSetup({ mapId: "four-corners", seed: 10 });
        const screen = new SkirmishSetupScreen(setup, {
            factions: SAMPLE_FACTIONS,
            mapSizes: SAMPLE_MAP_SIZES
        });
        screen.show();

        const canvas = document.querySelector(".skirmish-preview");
        expect([canvas.width, canvas.height]).toEqual([400, 400]); // two pixels for each of the page

        jest.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
            left: 0, top: 0, width: canvas.width, height: canvas.height, right: canvas.width, bottom: canvas.height
        });
        const points = getPreviewStartPoints(setup, canvas.width, canvas.height);
        canvas.dispatchEvent(new MouseEvent("click", {
            clientX: points[2].x,
            clientY: points[2].y,
            bubbles: true
        }));
        expect(setup.slots[0].startIndex).toBe(2);
        expect(document.querySelector(".skirmish-start-hint").textContent).toContain("#3 — click map number");

        // Clicking Random button clears it back to null.
        const randomBtn = [...document.querySelectorAll(".skirmish-start-hint button")].find((b) => b.textContent === "Random");
        expect(randomBtn.hidden).toBe(false);
        randomBtn.click();
        expect(setup.slots[0].startIndex).toBeNull();
        expect(document.querySelector(".skirmish-start-hint").textContent).toContain("Random");
        screen.destroy();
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
