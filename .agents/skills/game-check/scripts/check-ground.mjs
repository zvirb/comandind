/**
 * How long ground stays unpainted on the screen: at the start of a match, while the view scrolls, after a jump on the
 * radar and when it zooms out, with the CPU slowed down. Drawing calls are left out, because the software drawing of a
 * computer without a graphics card would hide the game's own cost. Called by `game-check.mjs --check-ground`.
 */
export const SKIP_DRAWING = `(() => {
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
        if (!C) continue;
        for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
            if (C.prototype[name]) C.prototype[name] = function () {};
        }
    }
})()`;

/** Runs in the page: note after every picture which ground on the screen is missing or not finished. */
function record() {
    const scene = window.game.sceneManager.current;
    const ground = scene.terrainRenderer;
    const log = window.__ground = [];
    const original = ground.updateViewport;
    let last = performance.now();
    ground.updateViewport = function (viewport) {
        const t0 = performance.now();
        const result = original.call(this, viewport);
        const t = performance.now();
        const on = [...this.visibleSet];
        log.push({
            t, frame: t0 - last, paint: t - t0, visible: on.length,
            plain: on.filter((key) => !this.chunks.has(key)).length,
            rough: on.filter((key) => this.chunks.get(key)?.rough).length
        });
        last = t0;
        return result;
    };
}

const summary = (log, from) => {
    const after = (field) => {
        const seen = log.filter((f) => f[field] > 0);
        return seen.length ? Math.round(seen.at(-1).t - from) : 0;
    };
    const sorted = log.map((f) => f.frame).sort((a, b) => a - b);
    return {
        pictures: log.length,
        plainUntilMs: after("plain"),
        plainPictures: log.filter((f) => f.plain > 0).length,
        roughUntilMs: after("rough"),
        roughPictures: log.filter((f) => f.rough > 0).length,
        worstPaintMs: Math.round(Math.max(...log.map((f) => f.paint))),
        medianPictureMs: Math.round(sorted[sorted.length >> 1]),
        worstPictureMs: Math.round(sorted.at(-1))
    };
};

/** The same round at full speed and with the CPU slowed 4 times, each in parts of the map the other didn't see. */
export async function checkGround(page) {
    const cdp = await page.context().newCDPSession(page);
    await page.evaluate(record);
    return { full: await round(page, cdp, 1, 0), slowed4: await round(page, cdp, 4, 0.12) };
}

async function round(page, cdp, rate, off) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    await page.waitForTimeout(3000);
    const phase = async (act, ms) => {
        const from = await page.evaluate(() => { window.__ground.length = 0; return performance.now(); });
        await page.evaluate(act);
        await page.waitForTimeout(ms);
        return summary(await page.evaluate(() => window.__ground.slice()), from);
    };
    const jump = (x, y, zoom = 1) => `(() => {
        const { camera } = window.game.sceneManager.current.services;
        const { width, height } = camera.bounds;
        camera.zoom(${zoom});
        camera.centerOn(width * ${x}, height * ${y});
        camera.setPosition(camera.targetX, camera.targetY);
    })()`;
    const results = {
        still: await phase("0", 2000),
        jump: await phase(jump(0.5 + off, 0.25), 3000),
        jump2: await phase(jump(0.8 - off, 0.7), 3000),
        zoomOut: await phase(jump(0.8 - off, 0.7, 0.4), 4000)
    };
    await page.evaluate(jump(0.2, 0.4 + off));
    await page.waitForTimeout(3000);
    results.scroll = await phase(`(() => {
        const { camera } = window.game.sceneManager.current.services;
        let last = performance.now();
        const until = last + 5000;
        const go = (now) => {
            camera.centerOn(camera.x + camera.screenWidth / camera.scale / 2 + (now - last) * 1.2, camera.y + camera.screenHeight / camera.scale / 2);
            camera.setPosition(camera.targetX, camera.targetY);
            last = now;
            if (now < until) requestAnimationFrame(go);
        };
        requestAnimationFrame(go);
    })()`, 7000);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    return results;
}
