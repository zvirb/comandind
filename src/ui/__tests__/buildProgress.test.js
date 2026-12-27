/** The button of what is being built fills evenly, not in jumps. */

import { SteppedValue } from "../../rendering/steppedValue.js";
import { BaseControls } from "../BaseControls.js";

test("the bar moves a little in every picture, and the percentage counts along", () => {
    const drawn = [];
    const note = { textContent: "" };
    const panel = {
        building: { node: { style: { setProperty: (_, value) => drawn.push(parseFloat(value)) } }, note },
        progressEntry: { progressMs: 0, buildTimeMs: 5000 },
        buildProgress: new SteppedValue(),
        world: { tick: 0 }
    };
    const show = (part) => BaseControls.prototype.showProgress.call(panel, part);
    show(1);
    for (let tick = 1; tick <= 75; tick++) {
        panel.world.tick = tick;
        panel.progressEntry.progressMs = tick * 1000 / 15;
        for (const part of [0.25, 0.5, 0.75, 1]) show(part);
    }
    const steps = drawn.slice(1).map((value, i) => value - drawn[i]);
    expect(Math.min(...steps)).toBeGreaterThan(0);
    expect(Math.max(...steps)).toBeLessThan(0.4);
    expect([drawn.at(-1), note.textContent]).toEqual([100, "100%"]);
});
