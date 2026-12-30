/** @jest-environment node */
import { matchArtIds } from "../src/data/matchArt.js";
import { resolveTrainCarSprite } from "../src/rendering/trainCarArt.js";
import { spriteJsonForTrainPart, trainPartRenderSpec } from "../scripts/art/unitCatalog.js";

describe("1950s articulated train art", () => {
    test.each(["factionA", "factionB", "factionC"])("%s gets dedicated 32-facing engine and wagon art", (faction) => {
        for (const part of ["engine", "wagon"]) {
            const config = spriteJsonForTrainPart(part, { faction });
            const resolved = resolveTrainCarSprite(faction, part === "engine" ? "engine" : "carriage", "freight", (id) => id === configId(faction, part));

            expect(config.facings).toBe(32);
            expect(config.bogieSpacingPx).toBeGreaterThan(0);
            expect(config.couplerPx.front).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }));
            expect(config.couplerPx.rear).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }));
            expect(resolved).toEqual({ spriteId: configId(faction, part), mode: "dedicated", half: null });
        }
    });

    test("loads the split 1950s car sprites with the train match while retaining combined-sheet fallback", () => {
        const drawn = ["a-train", "a-1950-train-engine", "a-1950-train-wagon"];
        const art = matchArtIds(drawn, { factions: ["factionA"], defs: [{ id: "train" }] });
        expect([...art]).toEqual(expect.arrayContaining(drawn));

        const fallback = resolveTrainCarSprite("factionA", "carriage", "freight", (id) => id === "a-train");
        expect(fallback).toEqual({ spriteId: "a-train", mode: "split-half", half: "rear" });
    });

    test("exposes measured render offsets for the two car bodies", () => {
        expect(trainPartRenderSpec("engine").centerZ).toBeLessThan(0);
        expect(trainPartRenderSpec("wagon").centerZ).toBeGreaterThan(0);
    });
});

function configId(faction, part) {
    const prefix = faction.slice(-1).toLowerCase();
    return `${prefix}-1950-train-${part}`;
}
