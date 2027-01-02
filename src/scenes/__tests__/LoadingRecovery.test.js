/**
 * @jest-environment jsdom
 */
import { LoadingScene } from "../menuScenes.js";
import { SCENES } from "../../core/SceneManager.js";
import { mapRequestOf } from "../../game/mapRequest.js";
import { createDefaultSkirmishSetup, validateSkirmishSetup } from "../../ui/skirmishSetupModel.js";

jest.mock("../../mapgen/generateInBackground.js", () => ({
    generateInBackground: jest.fn()
}));

jest.mock("../../map/mapPool.js", () => {
    const actual = jest.requireActual("../../map/mapPool.js");
    return {
        ...actual,
        loadHandmadeMapData: jest.fn()
    };
});

import { generateInBackground } from "../../mapgen/generateInBackground.js";
import { loadHandmadeMapData } from "../../map/mapPool.js";

function makeManager() {
    return {
        calls: [],
        change(name, params) {
            this.calls.push({ name, params });
            return Promise.resolve();
        }
    };
}

function makeServices({ loadOnlySprites = () => Promise.resolve() } = {}) {
    return {
        audio: { setMood: jest.fn(), click: jest.fn() },
        mapSeed: 42,
        gameData: {
            rules: { mapSizes: [{ players: 2, width: 64, height: 64 }, { players: 4, width: 96, height: 96 }] },
            getAvailableUnits: () => [],
            getAvailableBuildings: () => []
        },
        textureAtlasManager: {
            getMatchSpriteIds: () => [],
            loadOnlySprites: jest.fn(loadOnlySprites)
        }
    };
}

describe("UI36 LoadingScene failure recovery & race protection", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        document.body.innerHTML = "";
    });

    test("failed map generation shows DS21 recovery panel without entering GameScene and allows retry", async () => {
        generateInBackground
            .mockRejectedValueOnce(new Error("Worker crashed"))
            .mockResolvedValueOnce({ width: 64, height: 64, terrain: new Uint8Array(64 * 64), biome: "temperate", startingPositions: [{ x: 4, y: 4 }, { x: 60, y: 60 }] });

        const manager = makeManager();
        const scene = new LoadingScene(manager, makeServices());
        scene.enter({ seed: 101, playerCount: 2, biome: "temperate", playerFaction: "factionA" });
        await scene.load();

        expect(manager.calls.filter((c) => c.name === SCENES.GAME)).toHaveLength(0);
        const errorBox = document.getElementById("loading-error");
        expect(errorBox.hidden).toBe(false);
        expect(errorBox.textContent).toContain("Map generation failed");
        expect(errorBox.textContent).toContain("Worker crashed");

        // Retry succeeds and enters the match
        document.getElementById("loading-retry-btn").click();
        await new Promise((r) => setTimeout(r, 20));
        expect(manager.calls.some((c) => c.name === SCENES.GAME)).toBe(true);
        scene.exit();
    });

    test("plays the map that the setup screen made, and makes one when the settings are others (UI99)", async () => {
        const made = { width: 64, height: 64, terrain: new Uint8Array(64 * 64), biome: "temperate", startingPositions: [{ x: 4, y: 4 }, { x: 60, y: 60 }] };
        generateInBackground.mockResolvedValue({ ...made });
        const params = { seed: 101, playerCount: 2, biome: "temperate", playerFaction: "factionA" };
        for (const [seed, isMade] of [[101, true], [102, false]]) {
            const manager = makeManager();
            const services = makeServices();
            services.madeMap = { key: mapRequestOf(params, { rules: services.gameData.rules, services }).key, map: made };
            const scene = new LoadingScene(manager, services);
            scene.enter({ ...params, seed });
            await scene.load();
            expect(manager.calls.find((c) => c.name === SCENES.GAME).params.mapData === made).toBe(isMade);
            expect(services.madeMap).toBeNull();
            scene.exit();
        }
    });

    test("failed handmade map load shows recovery panel and Main menu returns to MENU", async () => {
        loadHandmadeMapData.mockImplementationOnce(() => {
            throw new Error("missing tile data");
        });
        const manager = makeManager();
        const scene = new LoadingScene(manager, makeServices());
        scene.enter({ mapId: "broken-map", playerCount: 2, biome: "temperate", playerFaction: "factionA" });
        await scene.load();

        expect(manager.calls.filter((c) => c.name === SCENES.GAME)).toHaveLength(0);
        expect(document.getElementById("loading-error").hidden).toBe(false);
        expect(document.getElementById("loading-error").textContent).toContain("broken-map");

        document.getElementById("loading-menu-btn").click();
        expect(manager.calls[manager.calls.length - 1].name).toBe(SCENES.MENU);
        scene.exit();
    });

    test("cancelling via Esc discards late resolving promises (LOADING -> SETUP and LOADING -> EDITOR)", async () => {
        let resolveMap;
        generateInBackground.mockImplementationOnce(() => new Promise((res) => { resolveMap = res; }));
        const manager = makeManager();
        const scene = new LoadingScene(manager, makeServices());
        scene.enter({ seed: 7, playerCount: 2, biome: "temperate", playerFaction: "factionA" });
        const pending = scene.load();

        scene.cancelLoad();
        expect(manager.calls[0].name).toBe(SCENES.SETUP);

        resolveMap({ width: 64, height: 64, terrain: new Uint8Array(64 * 64), biome: "temperate", startingPositions: [] });
        await pending;
        expect(manager.calls.filter((c) => c.name === SCENES.GAME)).toHaveLength(0);
        scene.exit();

        // From editor -> returns to EDITOR
        const editorManager = makeManager();
        const editorScene = new LoadingScene(editorManager, makeServices());
        editorScene.enter({ fromEditor: true, mapData: { width: 48, height: 36, terrain: new Uint8Array(48 * 36), biome: "temperate", startingPositions: [] } });
        editorScene.cancelLoad();
        expect(editorManager.calls[0].name).toBe(SCENES.EDITOR);
        editorScene.exit();
    });
});

describe("UI36 Skirmish Setup pre-flight validation", () => {
    test("rejects < 2 players, single team, and exceeding custom map spawn count", () => {
        const solo = createDefaultSkirmishSetup();
        solo.slots.forEach((s, i) => { s.type = i === 0 ? "human" : "open"; });
        expect(validateSkirmishSetup(solo).canStart).toBe(false);

        const sameTeam = createDefaultSkirmishSetup();
        sameTeam.slots[0].team = "1";
        sameTeam.slots[1].team = "1";
        expect(validateSkirmishSetup(sameTeam).canStart).toBe(false);
        expect(validateSkirmishSetup(sameTeam).reason).toMatch(/two opposing teams/i);

        const tooMany = createDefaultSkirmishSetup();
        tooMany.slots[2].type = "normal";
        tooMany.slots[2].team = "3";
        tooMany.customMapMaxPlayers = 2;
        expect(validateSkirmishSetup(tooMany).canStart).toBe(false);
        expect(validateSkirmishSetup(tooMany).reason).toMatch(/up to 2 players/i);
    });
});
