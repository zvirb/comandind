/**
 * Unit & jsdom tests for M10: In-browser Map Editor.
 */

import { TERRAIN } from "../../map/TileMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { EDITOR_STORAGE_KEY, loadEditorPlayChoice, MapEditorModel, MapEditorScreen } from "../index.js";

describe("MapEditorModel (M10)", () => {
    test("paints terrain across brush sizes, resources, seeps, starts, props, and erases cleanly", () => {
        const model = new MapEditorModel({ name: "Test Valley", width: 32, height: 24, biome: "temperate" });

        expect(model.paintAt(10, 10, { tool: "water", brushSize: 3 })).toBe(true);
        expect(model.tileMap.getTerrain(9, 9)).toBe(TERRAIN.WATER);
        expect(model.tileMap.getTerrain(11, 11)).toBe(TERRAIN.WATER);

        model.paintAt(5, 5, { tool: "road", brushSize: 1 });
        expect(model.tileMap.getTerrain(5, 5)).toBe(TERRAIN.ROAD);

        model.paintAt(16, 12, { tool: "crystal-green", brushSize: 2 });
        expect(model.resources.size).toBe(4);
        model.paintAt(20, 12, { tool: "crystal-blue", brushSize: 1 });
        expect([...model.resources.values()].some((r) => r.rich && r.type === "blue")).toBe(true);

        model.paintAt(24, 6, { tool: "diesel-seep" });
        expect(model.dieselSeeps).toHaveLength(1);

        model.paintAt(24, 16, { tool: "marine-seep" });
        expect(model.marineOilSeeps).toHaveLength(1);
        expect(model.marineOilSeeps[0].isMarine).toBe(true);

        model.paintAt(8, 16, { tool: "steel-mine" });
        expect(model.stripMines.some((s) => s.resourceType === "steel")).toBe(true);
        model.paintAt(22, 6, { tool: "wild-herd" });
        expect(model.wildHerds).toHaveLength(1);

        model.paintAt(6, 6, { tool: "prop-ruin" });
        expect(model.props).toHaveLength(1);
        expect(model.props[0].kind).toBe("ruin");

        model.paintAt(3, 3, { tool: "start", playerSlot: 1 });
        model.paintAt(28, 20, { tool: "start", playerSlot: 2 });
        expect(model.startingPositions).toHaveLength(2);
        expect(model.validate().valid).toBe(true);

        // Relocating P1 replaces rather than duplicates
        model.paintAt(4, 4, { tool: "start", playerSlot: 1 });
        expect(model.startingPositions).toHaveLength(2);
        expect(model.startingPositions[0]).toMatchObject({ player: 1, x: 4, y: 4 });

        // Round-trip preserves strip mines and wild herds
        const roundTrip = MapEditorModel.fromMapFileJson(model.toMapFileJson());
        expect(roundTrip.stripMines.some((s) => s.resourceType === "steel")).toBe(true);
        expect(roundTrip.wildHerds).toHaveLength(1);
        const playable = roundTrip.toPlayableMapData();
        expect(playable.stripMines.some((s) => s.resourceType === "steel")).toBe(true);
        expect(playable.wildHerds).toHaveLength(1);

        // Erase removes tile, prop, resource, strip mine, and wild herd
        model.paintAt(6, 6, { tool: "erase", brushSize: 1 });
        expect(model.props).toHaveLength(0);
        model.paintAt(8, 16, { tool: "erase", brushSize: 1 });
        expect(model.stripMines).toHaveLength(0);
        model.paintAt(22, 6, { tool: "erase", brushSize: 1 });
        expect(model.wildHerds).toHaveLength(0);
    });

    test("supports undo/redo, validation, DS15 autotiling, and M09 JSON round-trip", () => {
        const model = new MapEditorModel({ name: "River Crossing", width: 32, height: 24, biome: "desert" });
        expect(model.validate().valid).toBe(false);

        model.beginStroke();
        model.paintAt(8, 8, { tool: "water", brushSize: 3 });
        model.beginStroke();
        model.paintAt(4, 4, { tool: "start", playerSlot: 1 });
        model.beginStroke();
        model.paintAt(26, 18, { tool: "start", playerSlot: 2 });
        model.beginStroke();
        model.paintAt(14, 10, { tool: "crystal-green", brushSize: 1 });
        model.beginStroke();
        model.paintAt(20, 8, { tool: "prop-rock" });

        expect(model.validate().valid).toBe(true);

        // Undo removes rock prop; redo restores it
        expect(model.undo()).toBe(true);
        expect(model.props).toHaveLength(0);
        expect(model.redo()).toBe(true);
        expect(model.props).toHaveLength(1);

        // M03 autotiling resolves water -> shore -> ground transitions cleanly
        const auto = model.getAutotileGrid();
        expect(auto.counts.transitions).toBeGreaterThan(0);

        // M09 JSON save/load round-trip preserves all layers losslessly
        const json = model.toMapFileJson();
        const reloaded = MapEditorModel.fromMapFileJson(json);
        expect(reloaded.name).toBe("River Crossing");
        expect(reloaded.biome).toBe("desert");
        expect(reloaded.startingPositions).toEqual(model.startingPositions);
        expect(reloaded.props).toEqual(model.props);
        expect(reloaded.resources.size).toBe(1);
        expect(reloaded.tileMap.getTerrain(8, 8)).toBe(TERRAIN.WATER);

        // Playable mapData converts cleanly for GameScene / ChunkedTerrainRenderer
        const playable = reloaded.toPlayableMapData();
        expect(playable.metadata.fromEditor).toBe(true);
        const grid = mapDataToTileGrid(playable, 48);
        expect(grid.width).toBe(32);
        expect(grid.height).toBe(24);
        expect(grid.biome).toBe("desert");
    });
});

describe("MapEditorScreen (M10 jsdom)", () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    afterEach(() => {
        document.body.replaceChildren();
    });

    test("validates starts before play, saves/loads via localStorage, and handles Back/Escape", () => {
        const onPlay = jest.fn();
        const onBack = jest.fn();
        const screen = new MapEditorScreen({ onPlay, onBack });
        screen.show();

        expect(document.getElementById("map-editor-screen")).not.toBeNull();

        // Refuses Play Map with < 2 starts
        document.getElementById("editor-play-btn").click();
        expect(onPlay).not.toHaveBeenCalled();
        expect(document.getElementById("editor-status-msg").textContent).toMatch(/2 player starting/i);

        // Place 2 starts via model and save to localStorage
        screen.model.paintAt(6, 6, { tool: "start", playerSlot: 1 });
        screen.model.paintAt(30, 20, { tool: "start", playerSlot: 2 });
        screen.model.setName("Arena Test");
        document.getElementById("editor-save-btn").click();
        expect(window.localStorage.getItem(EDITOR_STORAGE_KEY)).toBeTruthy();

        // Play Map launches with playable mapData
        document.getElementById("editor-play-btn").click();
        expect(onPlay).not.toHaveBeenCalled();
        // Escape closes the question, not the editor
        document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        expect(document.getElementById("editor-play-dialog")).toBeNull();
        expect(onBack).not.toHaveBeenCalled();

        document.getElementById("editor-play-btn").click();
        const pick = (label) => [...document.querySelectorAll("#editor-play-dialog [role=group] button")].find((node) => node.textContent === label).click();
        pick("Geneva Energetics Commission");
        pick("Hard AI");
        document.getElementById("editor-play-start").click();
        expect(onPlay).toHaveBeenCalledTimes(1);
        expect(onPlay.mock.calls[0][1]).toEqual({ faction: "factionC", opponents: "hard" });
        expect(loadEditorPlayChoice()).toEqual({ faction: "factionC", opponents: "hard" });
        expect(onPlay.mock.calls[0][0].startingPositions).toHaveLength(2);
        expect(onPlay.mock.calls[0][0].metadata.name).toBe("Arena Test");

        // M55: Crystal within 10 tiles of a start shows a non-blocking warning badge
        screen.model.paintAt(10, 6, { tool: "crystal-green", brushSize: 1 });
        screen.updateStatus();
        const warnCheck = screen.model.validate();
        expect(warnCheck.valid).toBe(true);
        expect(warnCheck.warnings.some((w) => /within 10 tiles/i.test(w))).toBe(true);
        const badge = document.getElementById("editor-valid-badge");
        if (badge) {
            expect(badge.className).toBe("maped-badge-warn");
            expect(badge.textContent).toMatch(/within 10 tiles/i);
        }
        screen.model.paintAt(10, 6, { tool: "erase", brushSize: 1 });
        expect(screen.model.validate().warnings.some((w) => /within 10 tiles/i.test(w))).toBe(false);

        // Escape calls onBack
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(onBack).toHaveBeenCalledTimes(1);

        screen.destroy();
    });
});
