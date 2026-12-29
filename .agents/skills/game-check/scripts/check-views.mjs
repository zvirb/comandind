import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

async function openView(page, note) {
    await page.locator("#menu-btn").click();
    const [child] = await Promise.all([
        page.waitForEvent("popup"),
        page.locator("#ingame-menu-view").click()
    ]);
    child.on("pageerror", error => note(error.message));
    await child.waitForFunction(() => document.querySelector("canvas")?.width > 300);
    return child;
}

async function sample(page, windows, mode) {
    return page.evaluate(async ({ windows, mode }) => {
        const game = window.game;
        const manager = game.sceneManager.current.battleViews;
        // Compare synchronous host drawing against independent popup animation frames.
        const original = manager.render;
        if (mode === "host") {
            manager.render = function () {
                const children = [...this.views].map(v => [v, v.popup, v.title]);
                try {
                    for (const [v] of children) v.popup = v.title = null;
                    original.call(this);
                } finally {
                    for (const [v, popup, title] of children) Object.assign(v, { popup, title });
                }
            };
        }
        try {
            await new Promise(resolve => setTimeout(resolve, 900));
            const t = performance.now(), f = game.gameLoop.getFrameCount();
            await new Promise(resolve => setTimeout(resolve, 4000));
            return {
                windows, mode,
                fps: +((game.gameLoop.getFrameCount() - f) * 1000 / (performance.now() - t)).toFixed(1),
                heapMiB: Math.round(performance.memory.usedJSHeapSize / 1048576)
            };
        } finally {
            manager.render = original;
        }
    }, { windows, mode });
}

export async function checkViews(page, out, note) {
    await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        scene.spawnUnits("main-tank", 1, scene.playerId, { x: 3, y: 0 });
    });
    const child = await openView(page, note);
    await child.keyboard.press("p");
    assert.ok(await page.evaluate(() => window.game.sceneManager.current.match.paused), "Pause from popup");
    await child.keyboard.press("p");
    // Simulate a covered host by withholding its RAF requests. The popup still
    // has a real independent browser clock. Restore even on assertion failure.
    const wakeTicks = await page.evaluate(async () => {
        const loop = window.game.gameLoop;
        const raf = window.requestAnimationFrame;
        const before = loop.getTickCount();
        cancelAnimationFrame(loop.rafId);
        window.requestAnimationFrame = callback => callback === loop.loop ? 0 : raf.call(window, callback);
        Object.defineProperty(document, "hidden", { configurable: true, value: true });
        try {
            await new Promise(resolve => setTimeout(resolve, 1200));
            return loop.getTickCount() - before;
        } finally {
            delete document.hidden;
            window.requestAnimationFrame = raf;
            cancelAnimationFrame(loop.rafId);
            loop.rafId = raf.call(window, loop.loop);
        }
    });
    assert.ok(wakeTicks > 0, "Visible popup must advance a host without RAF");
    const unit = await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        const [v] = scene.battleViews.views;
        const entity = scene.selectionSystem.ownUnits().at(-1);
        const pos = [...entity.components.values()].find(c => c.getInterpolated);
        const point = scene.services.camera.worldToScreen(pos.x, pos.y);
        window.initialViewX = v.camera.x;
        const old = scene.commandSystem.onOrder;
        scene.commandSystem.onOrder = command => {
            window.lastViewOrder = command;
            old?.(command);
        };
        return { id: entity.id, childPoint: v.camera.worldToScreen(pos.x, pos.y), ...point };
    });
    await child.locator("canvas").first().click({ position: unit.childPoint });
    assert.ok(await page.evaluate(id => {
        const selection = window.game.sceneManager.current.selectionSystem;
        const hit = [...selection.selectedEntities].some(e => e.id === id);
        selection.clearSelection();
        return hit;
    }, unit.id), "Popup selection shared with primary");
    await page.mouse.click(unit.x, unit.y);
    assert.ok(await page.evaluate(id => [...window.game.sceneManager.current.selectionSystem.selectedEntities].some(e => e.id === id), unit.id), "Select on primary");
    await child.locator("canvas").first().click({ button: "right", position: { x: 390, y: 235 } });
    const order = await page.evaluate(() => window.lastViewOrder);
    assert.ok(order?.payload.entityIds.includes(unit.id), "Popup order reached host queue");
    await child.keyboard.press("ArrowRight");
    assert.ok(await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        const [v] = scene.battleViews.views;
        return v.camera.x !== window.initialViewX;
    }), "Independent cameras");
    if (out) {
        await child.screenshot({ path: join(out, "battlefield.png") });
        for (let i = 0; i < 6; i++) {
            await child.keyboard.press("ArrowRight");
            await Promise.all([page, child].map((p, j) => p.screenshot({ path: join(out, "view-" + i + "-" + j + ".png") })));
        }
        execFileSync("python3", ["-c", `
from PIL import Image
from pathlib import Path
import sys
root = Path(sys.argv[1])
frames = []
for i in range(6):
    pair = Image.new("RGB", (1280, 360))
    for j in range(2):
        im = Image.open(root / f"view-{i}-{j}.png")
        im.thumbnail((640, 360))
        pair.paste(im, (j*640, 0))
    frames.append(pair)
frames[0].save(root / "windows.gif", save_all=True, append_images=frames[1:], duration=350, loop=0)
`, out]);
    }
    await child.locator("select").selectOption("build");
    await child.locator('[data-battle-dock=""]').waitFor({ state: "visible" });
    if (out) await child.screenshot({ path: join(out, "docked.png") });
    await child.close();
    await page.locator('[data-panel-id="build"]').waitFor({ state: "visible" });
    await page.waitForFunction(() => window.game.sceneManager.current.battleViews.views.size === 0);
    await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        const open = window.open;
        try {
            window.open = () => null;
            scene.battleViews.open();
        } finally {
            window.open = open;
        }
    });
    await page.waitForFunction(() => [...window.game.sceneManager.current.battleViews.views][0]?.key);
    if (out) await page.screenshot({ path: join(out, "fallback.png") });
    await page.evaluate(() => window.game.sceneManager.current.battleViews.closeAll());
    const spawned = await page.evaluate(() => {
        const scene = window.game.sceneManager.current;
        let n = 0;
        for (let i = 0; i < 10; i++) {
            n += scene.spawnUnits("main-tank", 50, scene.playerId, { x: (i % 5) * 16, y: Math.floor(i / 5) * 16 }).length;
        }
        return n;
    });
    assert.equal(spawned, 500);
    const samples = [await sample(page, 1, "baseline")];
    const popups = [];
    for (const count of [2, 3]) {
        popups.push(await openView(page, note));
        await page.evaluate(() => {
            const manager = window.game.sceneManager.current.battleViews;
            const { camera } = [...manager.views].at(-1);
            camera.setPosition(camera.x + manager.views.size * 640, camera.y);
        });
        for (const mode of ["popup", "host"]) samples.push(await sample(page, count, mode));
    }
    await page.locator("#menu-btn").click();
    await page.locator("#ingame-menu-exit").click();
    await page.locator("#exit-confirm-btn").click();
    await Promise.all(popups.map(p => p.isClosed() ? null : p.waitForEvent("close")));
    const renderer = await page.evaluate(() => {
        const gl = window.game.application.renderer.gl;
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unavailable";
    });
    return { renderer, wakeTicks, spawned, samples };
}
