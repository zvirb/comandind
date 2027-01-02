import fs from "fs";
import { breakThing, conditionOf, conditionUnder, createSmallThings, getSmallThingDef, mendThings, removeThing, SMALL_THINGS_DATA, trustLostFor } from "../smallThings.js";

const MINUTE = 60_000;
const state = () => createSmallThings([["fence", 10, 10, 0, "town-1", 0], ["lamp-post", 12, 10, 0, "town-1", 0], ["fence", 10, 11, 1, "town-1", 0]]);

describe("small things that give way (M44, M102)", () => {
    test("the code and the data file say the same, and every drawing exists", () => {
        const { _note, ...data } = JSON.parse(fs.readFileSync("public/assets/data/small-things.json", "utf8"));
        expect(_note).toBeTruthy();
        expect(SMALL_THINGS_DATA).toEqual(data);
        const catalog = fs.readFileSync("scripts/art/hd/small-things-catalog.mjs", "utf8");
        for (const { debris, sprites } of data.items) {
            for (const id of [`n-small-debris-${debris}`, ...Object.values(sprites).flat()]) expect(catalog).toContain(id.replace("n-small-", ""));
        }
    });

    test("a car bends a lamp post, a tank flattens it, and a fence gives way to both", () => {
        expect(["fence", "lamp-post", "shed"].map((type) => conditionUnder(getSmallThingDef(type), 5))).toEqual(["flat", "bent", null]);
        expect(["fence", "lamp-post", "shed"].map((type) => conditionUnder(getSmallThingDef(type), 10))).toEqual(["flat", "flat", "flat"]);
    });

    test("things fall the way they were pushed, and only ever get worse", () => {
        const things = state();
        expect(breakThing(things, 1, "bent", { dx: -1, dy: 0 })).toBe(true);
        expect(things.changed[1].facing).toBe(2);
        expect(breakThing(things, 1, "flat", { dx: 0, dy: 1 })).toBe(true);
        expect(things.changed[1].facing).toBe(3);
        expect(breakThing(things, 1, "bent")).toBe(false);
        breakThing(things, 0, "flat", { dx: 1, dy: -0.2 }); // a fence along the street falls to one of its two sides
        breakThing(things, 2, "flat", { dx: -1, dy: 0 });
        expect([things.changed[0].facing, things.changed[2].facing]).toEqual([2, 3]);
    });

    test("townspeople mend them after about a day, but not what something else stands on", () => {
        const things = state();
        breakThing(things, 0, "flat", { nowMs: 0 });
        removeThing(things, 1);
        expect(mendThings(things, 14 * MINUTE)).toEqual([]);
        expect(mendThings(things, 15 * MINUTE, () => false)).toEqual([]);
        expect(mendThings(things, 15 * MINUTE)).toEqual([0]);
        expect([0, 1, 2].map((place) => conditionOf(things, place))).toEqual(["whole", "gone", "whole"]);
    });

    test("a wrong turn costs a few points of trust a minute and no more", () => {
        const things = state();
        const lost = () => Array.from({ length: 10 }, () => trustLostFor(things, "factionA", "fence", 30_000)).reduce((a, b) => a + b);
        expect(lost()).toBe(4);
        expect(trustLostFor(things, "factionB", "fence", 30_000)).toBe(1);
        expect(trustLostFor(things, "factionA", "fence", 61_000)).toBe(1);
    });
});
