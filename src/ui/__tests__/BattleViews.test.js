import { BattleViews } from "../BattleViews.js";
import { spriteLayers, visibleFrames } from "../battleViewRenderer.js";
import { Camera } from "../../core/Camera.js";
import { GameLoop } from "../../core/GameLoop.js";
import { Minimap } from "../Minimap.js";
import { PanelManager } from "../PanelManager.js";

test("Ctrl-click converts radar position without dragging or moving the main camera", () => {
    const radar = {
        _localPoint: () => ({ x: 25, y: 50 }),
        fit: { drawWidth: 100, drawHeight: 100, drawX: 0, drawY: 0 },
        grid: { width: 64, height: 64, tileSize: 48 }, onOpenView: jest.fn()
    };
    Minimap.prototype._handlePointerDown.call(radar, { button: 0, ctrlKey: true });
    expect(radar.onOpenView).toHaveBeenCalledWith({ x: 768, y: 1536 });
    expect(radar.dragging).toBeFalsy();
});

test("trimmed atlas art and its team layer stay aligned under parent scaling", () => {
    const art = {
        visible: true, x: 100, y: 50, scale: { x: 0.5 }, anchor: { x: 0.5, y: 0.5 },
        texture: { source: { resource: {} }, frame: { width: 40, height: 20 },
            trim: { x: 10, y: 20 }, orig: { width: 80, height: 80 } }
    };
    const layers = spriteLayers({ ...art, teamLayer: { ...art, x: 0, y: 0, scale: { x: 1 } } });
    expect(layers).toHaveLength(2);
    for (const layer of layers) expect(layer).toMatchObject({ x: 85, y: 40, width: 20, height: 10 });
});

test("unseen units are rejected before reading their positions", () => {
    const enemy = { active: true, getComponent: jest.fn() };
    expect(visibleFrames({ world: { entities: [enemy] }, contacts: { shows: () => false } })).toEqual([]);
    expect(enemy.getComponent).not.toHaveBeenCalled();
});

test("blocked popups use independent panel cameras, cap at three and close with the scene", () => {
    jest.spyOn(window, "open").mockReturnValue(null);
    const camera = new Camera({ scale: {} }, 800, 600);
    const scene = { terrainRenderer: {}, contacts: {}, services: { camera }, match: {}, showNotice: jest.fn(), panelManager: new PanelManager() };
    const manager = new BattleViews(scene);
    try {
        for (let i = 0; i < 4; i++) manager.open({ x: 42, y: 82 });
        expect(window.open).toHaveBeenCalledTimes(3);
        expect(manager.views.size).toBe(3);
        const [first, second] = manager.views;
        first.camera.setPosition(240, 240);
        expect(second.camera.x).toBe(0);
        expect(camera.x).toBe(0);
        manager.close(first);
        expect(first.canvas.isConnected).toBe(false);
        expect(manager.views.size).toBe(2);
    } finally {
        manager.destroy();
        scene.panelManager.destroy();
    }
    expect(manager.views.size).toBe(0);
});

test("two child clocks wake a stalled host once and respect stop", () => {
    const update = jest.fn();
    const loop = new GameLoop(update, jest.fn(), 15);
    loop.start();
    const start = loop.lastTime;
    loop.wake(start + 70);
    loop.wake(start + 71);
    loop.stop();
    loop.wake(start + 150);
    expect(update).toHaveBeenCalledTimes(1);
});
