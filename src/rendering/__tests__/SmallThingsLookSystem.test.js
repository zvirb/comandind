import { SmallThingsLookSystem } from "../SmallThingsLookSystem.js";

/** The sheets that three pieces of the same rail fence show, when only these have been drawn. */
function drawnWith(ids) {
    const shown = [];
    const look = Object.create(SmallThingsLookSystem.prototype);
    Object.assign(look, {
        tileSize: 48, moving: [], textures: { getSpriteConfig: (id) => (ids.includes(id) ? { facings: 4 } : undefined) },
        things: { state: { places: [["fence", 1, 1, 0, "t", 1], ["fence-corner", 2, 1, 2, "t", 1], ["gate", 3, 1, 0, "t", 1]], changed: {}, seen: {} } },
        put: (id) => void shown.push(id)
    });
    for (let place = 0; place < 3; place++) look.drawThing(place, "temperate");
    return shown;
}

test("a corner and a gate show the sheet of their own fence once there is one, and a similar one until then", () => {
    const rail = "n-small-fence-wood-rail";
    expect(drawnWith([rail])).toEqual([rail, "n-small-fence-wood-corner", "n-small-fence-wood-gate"]);
    expect(drawnWith([rail, `${rail}-corner`, `${rail}-gate`])).toEqual([rail, `${rail}-corner`, `${rail}-gate`]);
});
