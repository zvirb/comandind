/** Gun flashes, bullets, shells, bombs and rockets (GV01, GV02, GV13, DS16 §1 and §2). */

import fs from "fs";
import { createCanvas } from "canvas";
import { expectedFrames, normalizeSpriteConfig } from "../scripts/atlas/pack.js";
import { drawFrame as drawFlash } from "../art/shared/fx-muzzle-flash/draw.js";
import { drawFrame as drawShot } from "../art/shared/fx-projectiles/draw.js";

const DRAW = { "fx-muzzle-flash": drawFlash, "fx-projectiles": drawShot };
const load = (id) => normalizeSpriteConfig(JSON.parse(fs.readFileSync(`art/shared/${id}/sprite.json`, "utf8")));

/** What a picture holds: how much, how solid, whether it burns, and how far it reaches to each side of the middle. */
function measure(id, [width, height], frame) {
    const ctx = createCanvas(width, height).getContext("2d");
    DRAW[id](ctx, { ...frame, width, height });
    const { data } = ctx.getImageData(0, 0, width, height);
    const found = { filled: 0, solid: 0, hot: 0, atEdge: 0, left: 0, right: 0 };
    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        const x = (i / 4) % width, y = Math.floor(i / 4 / width);
        found.solid = Math.max(found.solid, alpha / 255);
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) found.atEdge = Math.max(found.atEdge, alpha);
        if (alpha <= 20) continue;
        found.filled++;
        if (alpha > 120 && data[i] > 200 && data[i] > data[i + 2] * 1.5) found.hot++;
        found.left = Math.max(found.left, width / 2 - x);
        found.right = Math.max(found.right, x - width / 2);
    }
    return found;
}

test.each(Object.keys(DRAW))("%s: every picture is there and stays inside its frame", (id) => {
    const { config, errors } = load(id);
    expect(errors).toEqual([]);
    for (const frame of expectedFrames(config)) {
        const { filled, atEdge } = measure(id, config.size, frame);
        const label = `${frame.animation} ${frame.frame}`;
        const { loop, frames } = config.animations[frame.animation];
        expect([label, filled > 20 || (!loop && frame.frame === frames - 1)]).toEqual([label, true]);
        expect([label, atEdge < 26]).toEqual([label, true]);
    }
});

test("a flash starts as fire on the side it points to, and ends as thin smoke", () => {
    const id = "fx-muzzle-flash";
    const { config } = load(id);
    for (const [animation, { frames }] of Object.entries(config.animations)) {
        if (animation === "arc") continue;
        const first = measure(id, config.size, { animation, frame: 0 });
        expect([animation, first.hot > 10]).toEqual([animation, true]);
        // A rocket's fire comes out of the back of its launcher
        expect([animation, first.right > first.left]).toEqual([animation, !animation.startsWith("rocket")]);
        if (animation.startsWith("ballistic")) continue; // small guns leave no smoke
        const end = measure(id, config.size, { animation, frame: frames - 1 });
        expect([animation, end.hot, end.solid <= 0.6]).toEqual([animation, 0, true]);
    }
});
