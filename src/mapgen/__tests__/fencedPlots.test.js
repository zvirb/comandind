import fs from "node:fs";
import path from "node:path";
import {
    GARDEN_PROPS_DATA,
    breakPaddockFence,
    buildFencedPlotRow,
    buildPaddock,
    checkGardenIntruder,
    deserializeFencedPlots,
    serializeFencedPlots,
    stepPaddock
} from "../fencedPlots.js";

const gardenJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/garden-props.json"), "utf8")
);

describe("TW27 plots with fences, gardens and paddocks", () => {
    test("GARDEN_PROPS_DATA mirrors public/assets/data/garden-props.json exactly", () => {
        const { _note, ...rest } = gardenJson;
        expect(_note).toBeTruthy();
        expect(GARDEN_PROPS_DATA).toEqual(rest);
    });

    test("10 seeds give gates on street, shared fences, distinct neighbor mixes and climate fence styles", () => {
        for (let seed = 1; seed <= 10; seed += 1) {
            const row = buildFencedPlotRow({ seed, count: 5, climate: seed % 3 === 0 ? "desert" : seed % 3 === 1 ? "temperate" : "winter" });
            for (let i = 0; i < row.plots.length; i += 1) {
                const p = row.plots[i];
                expect(p.gateTile).toBeDefined();
                expect(p.builderCanCross).toBe(true);
                expect(p.nobodyWalledIn).toBe(true);
                if (i < row.plots.length - 1) {
                    expect(p.sharedRightFenceWith).toBe(row.plots[i + 1].id);
                    expect(p.items.join(",")).not.toBe(row.plots[i + 1].items.join(","));
                }
            }
        }

        // Desert uses mud-wall; winter uses rail; flats share green & washing lines
        expect(buildFencedPlotRow({ seed: 1, count: 2, climate: "desert" }).plots[0].fenceType).toBe("mud-wall");
        expect(buildFencedPlotRow({ seed: 1, count: 2, climate: "winter" }).plots[0].fenceType).toBe("rail");
        const flats = buildFencedPlotRow({ seed: 1, count: 2, kind: "flats" });
        expect(flats.plots[0].sharedGreen).toBe(true);
        expect(flats.plots[0].washingLines).toBe(true);

        // Dog barks at stranger in kennel garden
        expect(checkGardenIntruder({ id: "p1", hasDog: true }, { isStranger: true }).barking).toBe(true);
    });

    test("paddock avoids blocked tiles, animals escape when fence breaks and return when quiet; saves round-trip", () => {
        expect(buildPaddock({ x: 5, y: 5, width: 6, height: 5, avoidTiles: [{ x: 6, y: 6 }] }).ok).toBe(false);

        const pad = buildPaddock({ seed: 4, x: 10, y: 10, width: 8, height: 6, species: "horses", fenceType: "rail" });
        expect(pad.ok).toBe(true);
        expect(pad.grassInside).toBe("short");
        expect(pad.grassOutside).toBe("long");
        expect(pad.builderCanCross).toBe(true);

        breakPaddockFence(pad);
        expect(stepPaddock(pad, 60, { quiet: false }).escaped).toBe(true);
        expect(pad.animalsInside).toBe(false);

        expect(stepPaddock(pad, 60, { quiet: true }).returned).toBe(true);
        expect(pad.animalsInside).toBe(true);
        expect(pad.fenceIntact).toBe(true);

        expect(deserializeFencedPlots(serializeFencedPlots(pad))).toEqual(pad);
    });
});
