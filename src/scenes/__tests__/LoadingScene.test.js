import { LoadingScene } from "../menuScenes.js";
import { SCENES } from "../../core/SceneManager.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";

jest.mock("../../ui/MenuScreen.js", () => ({ MenuScreen: class { show() {} destroy() {} setSubtitle() {} } }));
jest.mock("../../mapgen/generateInBackground.js", () => ({ generateInBackground: jest.fn() }));

function setup(waterColumns, params = {}) {
    const mapData = new TileMap({ width: 32, height: 32 });
    for (let y = 0; y < 32; y++) for (let x = 0; x < waterColumns; x++) mapData.setTerrain(x, y, TERRAIN.WATER);
    const services = {
        application: { layers: {} },
        gameData: { getAvailableUnits: () => [{ id: "scout" }], getAvailableBuildings: () => [{ id: "pier" }] },
        textureAtlasManager: { getMatchSpriteIds: jest.fn((match) => match), loadOnlySprites: jest.fn(async () => {}) }
    };
    const manager = { change: jest.fn(async () => {}) };
    const scene = new LoadingScene(manager, services);
    scene.enter({ mapData, playerFaction: "factionB", ...params });
    const loaded = () => services.textureAtlasManager.loadOnlySprites.mock.calls.map(([{ factions, sea }]) => [factions.join(), sea]);
    return { scene, manager, loaded };
}

test("a land map loads the art of the two sides, without ships and docks", async () => {
    const { scene, manager, loaded } = setup(1);
    await scene.load();
    expect(loaded()).toEqual([["factionB,factionA", false]]);
    expect(manager.change).toHaveBeenCalledWith(SCENES.GAME, expect.objectContaining({ playerFaction: "factionB" }));
});

test("a map with a sea loads ships and docks as well", async () => {
    const { scene, loaded } = setup(8);
    await scene.load();
    expect(loaded().map(([, sea]) => sea)).toEqual([false, true]);
});

test("a player who leaves the loading screen starts no match", async () => {
    const { scene, manager } = setup(8);
    const loading = scene.load();
    scene.exit();
    await loading;
    expect(manager.change).not.toHaveBeenCalled();
});
