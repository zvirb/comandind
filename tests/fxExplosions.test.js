/** The simulated explosions, fire and smoke (GV03, GV04, GV12, DS16 §3 to §5). */

import fs from "fs";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { createStripDrawer } from "../scripts/art/sliceSheet.js";

const load = (id) => normalizeSpriteConfig(JSON.parse(fs.readFileSync(`art/shared/${id}/sprite.json`, "utf8")));

function measure(drawFrame, [width, height], frame) {
    const ctx = createCanvas(width, height).getContext("2d");
    drawFrame(ctx, { ...frame, width, height });
    const { data } = ctx.getImageData(0, 0, width, height);
    let filled = 0, solid = 0, hot = 0, atEdge = 0;
    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha > 20) filled++;
        solid = Math.max(solid, alpha / 255);
        if (alpha > 120 && data[i] > 200 && data[i] > data[i + 2] * 1.8) hot++;
        const x = (i / 4) % width, y = Math.floor(i / 4 / width);
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) atEdge = Math.max(atEdge, alpha);
    }
    return { filled, solid, hot, atEdge };
}

test.each(["fx-explosions", "fx-fire", "fx-damage-smoke"])("%s: every picture is there and stays inside its frame", (id) => {
    const { config, errors } = load(id);
    expect(errors).toEqual([]);
    const drawFrame = createStripDrawer(id);
    for (const frame of expectedFrames(config)) {
        const { filled, solid, atEdge } = measure(drawFrame, config.size, frame);
        const last = config.animations[frame.animation].frames - 1;
        const label = `${frame.animation} ${frame.frame}`;
        expect([label, filled > 40 || (!config.animations[frame.animation].loop && frame.frame === last)]).toEqual([label, true]);
        expect([label, atEdge < 26]).toEqual([label, true]);
        // Smoke is never more than 60% solid, so units can be seen behind it
        if (id === "fx-damage-smoke") expect(solid).toBeLessThanOrEqual(0.62);
    }
});

test("an explosion starts with fire and ends in thin smoke", () => {
    const { config } = load("fx-explosions");
    const drawFrame = createStripDrawer("fx-explosions");
    for (const [animation, { frames }] of Object.entries(config.animations)) {
        if (animation === "glow") continue;
        const at = (frame) => measure(drawFrame, config.size, { animation, frame });
        expect([animation, at(0).hot > 10]).toEqual([animation, true]);
        const end = at(frames - 1);
        expect([animation, end.hot, end.solid <= 0.6]).toEqual([animation, 0, true]);
    }
});
