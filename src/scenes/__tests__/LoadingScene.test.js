import { LoadingScene } from "../menuScenes.js";
import { DEFAULT_TRANSITIONS, SCENES, SceneManager } from "../../core/SceneManager.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { LOADING_TIPS, combineLoadProgress, pickLoadingTip } from "../../ui/LoadingScreen.js";

jest.mock("../../mapgen/generateInBackground.js", () => ({ generateInBackground: jest.fn() }));

beforeEach(() => {
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

let activeScene = null;

afterEach(() => {
    activeScene?.exit();
    activeScene = null;
    document.body.replaceChildren();
    delete document.documentElement.dataset.faction;
});

function setup(waterColumns, params = {}, { loadOnlySpritesImpl } = {}) {
    const mapData = new TileMap({ width: 32, height: 32 });
    for (let y = 0; y < 32; y++) for (let x = 0; x < waterColumns; x++) mapData.setTerrain(x, y, TERRAIN.WATER);
    const services = {
        application: { layers: {} },
        gameData: { getAvailableUnits: () => [{ id: "scout" }], getAvailableBuildings: () => [{ id: "pier" }] },
        textureAtlasManager: {
            getMatchSpriteIds: jest.fn((match) => match),
            loadOnlySprites: jest.fn(loadOnlySpritesImpl || (async () => {}))
        }
    };
    const manager = { change: jest.fn(async () => {}) };
    const scene = new LoadingScene(manager, services);
    activeScene = scene;
    scene.enter({ mapData, playerFaction: "factionB", seed: 42, ...params });
    const loaded = () => services.textureAtlasManager.loadOnlySprites.mock.calls.map(([{ factions, sea }]) => [factions.join(), sea]);
    return { scene, manager, loaded };
}

test("a land map loads the art of the two sides, without ships and docks", async () => {
    const { scene, manager, loaded } = setup(1);
    expect(document.documentElement.dataset.faction).toBe("factionB");
    expect(document.getElementById("match-loading-screen")).not.toBeNull();
    await scene.load();
    expect(loaded()).toEqual([["factionB,factionA", false]]);
    expect(manager.change).toHaveBeenCalledWith(SCENES.GAME, expect.objectContaining({ playerFaction: "factionB" }));
    expect(document.querySelector("[role=\"progressbar\"]").getAttribute("aria-valuenow")).toBe("100");
    scene.exit();
});

test("a map with a sea loads ships and docks as well", async () => {
    const { scene, loaded } = setup(8);
    await scene.load();
    expect(loaded().map(([, sea]) => sea)).toEqual([false, true]);
    scene.exit();
});

test("a player who leaves the loading screen starts no match", async () => {
    const { scene, manager } = setup(8);
    const loading = scene.load();
    scene.exit();
    await loading;
    expect(manager.change).not.toHaveBeenCalled();
});

test("pressing Escape while loading returns to setup and ignores late promises", async () => {
    let resolveArt;
    const { scene, manager } = setup(1, {}, {
        loadOnlySpritesImpl: () => new Promise((resolve) => { resolveArt = resolve; })
    });
    const loading = scene.load();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(manager.change).toHaveBeenCalledTimes(1);
    expect(manager.change).toHaveBeenCalledWith(SCENES.SETUP, undefined);

    resolveArt();
    await loading;
    expect(manager.change).toHaveBeenCalledTimes(1);
    scene.exit();
});

test("pressing Escape when launched from the map editor returns to editor", async () => {
    let resolveArt;
    const { scene, manager } = setup(1, { fromEditor: true }, {
        loadOnlySpritesImpl: () => new Promise((resolve) => { resolveArt = resolve; })
    });
    const loading = scene.load();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(manager.change).toHaveBeenCalledWith(SCENES.EDITOR, undefined);
    resolveArt();
    await loading;
    expect(manager.change).toHaveBeenCalledTimes(1);
    scene.exit();
});

test("combineLoadProgress clamps inputs and LOADING allows SETUP/EDITOR transitions", () => {
    expect(combineLoadProgress({ art: 0, map: 0, extraArt: 1 })).toBeCloseTo(0.1);
    expect(combineLoadProgress({ art: 1, map: 0.5, extraArt: 1 })).toBeCloseTo(0.775);
    expect(combineLoadProgress({ art: 2, map: 2, extraArt: 2 })).toBe(1);
    expect(pickLoadingTip(0)).toBe(LOADING_TIPS[0]);
    for (const tip of LOADING_TIPS) {
        expect(tip).not.toMatch(/tiberium|gdi|\bnod\b|forgotten|mutant/i);
    }

    const mgr = new SceneManager({ transitions: DEFAULT_TRANSITIONS });
    for (const name of Object.values(SCENES)) mgr.register(name, () => ({}));
    expect(mgr.canChange(SCENES.LOADING, SCENES.SETUP)).toBe(true);
    expect(mgr.canChange(SCENES.LOADING, SCENES.EDITOR)).toBe(true);
});
