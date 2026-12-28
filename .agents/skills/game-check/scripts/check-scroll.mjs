/** Exercise the real canvas and HUD, with a full second for drift at each stop. */
export async function checkScroll(page) {
    const { width, height } = page.viewportSize();
    const camera = () => page.evaluate(() => {
        const { x, y, velocity } = window.game.sceneManager.current.services.camera;
        return { x, y, velocity };
    });
    const edges = [
        [1, height / 2, "x", -1], [width - 1, height / 2, "x", 1],
        [width / 2, 1, "y", -1], [width / 2, height - 1, "y", 1]
    ];
    for (const selector of ["#card-strip", "#resource-hud"]) {
        const box = await page.locator(selector).boundingBox();
        if (!box) throw new Error(selector + " is missing");
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        for (const [x, y, axis, direction] of edges) {
            await page.mouse.move(x, y);
            // Jump directly from the edge, without a canvas move in between.
            const dx = axis === "x" ? direction * (box.width / 2 - 5) : 0;
            const dy = axis === "y" ? direction * (box.height / 2 - 5) : 0;
            await page.mouse.move(cx + dx, cy + dy);
            const start = await camera();
            await page.waitForTimeout(1000);
            const end = await camera();
            if (start.x !== end.x || start.y !== end.y || end.velocity.x || end.velocity.y) {
                throw new Error(selector + " drift from " + [x, y] + " " + JSON.stringify({ start, end }));
            }
        }
    }
    for (const [x, y, axis, direction] of edges) {
        const start = await camera();
        await page.mouse.move(x, y);
        await page.waitForFunction(([key, sign, before]) => {
            const camera = window.game.sceneManager.current.services.camera;
            return (camera[key] - before) * sign > 0;
        }, [axis, direction, start[axis]], { timeout: 5000 });
        await page.mouse.move(width / 2, height / 2);
    }
}
