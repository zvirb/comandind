/**
 * @jest-environment node
 */
import { World } from "../../ecs/World.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { createMatchState } from "../matchState.js";
import { deliverTownFood, placeNeutralTowns } from "../neutralTowns.js";
import { layoutMatchTowns } from "../../mapgen/townLayout.js";
import {
    initTownResidents,
    recordStreetShelling,
    stepTownspeople,
    visibleTownspeople
} from "../townspeople.js";

function makeMatch(seed = 42) {
    const match = createMatchState({ factions: ["factionA", "factionB"] });
    const towns = placeNeutralTowns({
        width: 256,
        height: 256,
        startPositions: [
            { x: 64, y: 128 },
            { x: 192, y: 128 },
            { x: 128, y: 64 },
            { x: 128, y: 192 }
        ],
        seed,
        climate: "temperate"
    });
    const layouts = layoutMatchTowns({ towns, climate: "temperate", seed, width: 256, height: 256 });
    towns.forEach((t, i) => {
        t.layout = layouts[i];
        initTownResidents(t, { seed });
    });
    match.neutralTowns = towns;
    return match;
}

describe("TW02 townspeople with a day of their own", () => {
    test("outside crowd follows hour of day and weather chores (sunny mower, rain umbrella, snow snowman)", () => {
        const match = makeMatch(11);
        const t = match.neutralTowns[0];

        stepTownspeople(match, 1, { hourOfDay: 12, weather: "sunny" });
        const noonOut = t.residents.outsideCount;
        expect(t.residents.people.some((p) => p.outside && p.chore === "mow-lawn")).toBe(true);

        stepTownspeople(match, 1, { hourOfDay: 2, weather: "sunny" });
        const nightOut = t.residents.outsideCount;
        expect(nightOut).toBeLessThan(noonOut);

        stepTownspeople(match, 1, { hourOfDay: 12, weather: "rain" });
        expect(t.residents.outsideCount).toBeLessThan(noonOut);
        expect(t.residents.people.some((p) => p.outside && p.chore === "umbrella")).toBe(true);

        stepTownspeople(match, 1, { hourOfDay: 12, weather: "snow" });
        expect(t.residents.people.some((p) => p.outside && p.chore === "build-snowman")).toBe(true);
    });

    test("same seed gives identical people and graphics quality never mutates simulation state", () => {
        const a = makeMatch(77);
        const b = makeMatch(77);
        stepTownspeople(a, 5, { hourOfDay: 10, weather: "sunny" });
        stepTownspeople(b, 5, { hourOfDay: 10, weather: "sunny" });
        expect(a.neutralTowns[0].residents).toEqual(b.neutralTowns[0].residents);

        const countBefore = a.neutralTowns[0].residents.residentCount;
        const low = visibleTownspeople(a.neutralTowns[0], { graphicsQuality: "low" });
        const high = visibleTownspeople(a.neutralTowns[0], { graphicsQuality: "high" });
        expect(low.length).toBeLessThan(high.length);
        expect(a.neutralTowns[0].residents.residentCount).toBe(countBefore);
    });

    test("street shelling costs residents (no blood, carried away), lowers global trust, and safe towns recover", () => {
        const match = makeMatch(5);
        for (const t of match.neutralTowns) deliverTownFood(match, t.id, "factionB", 30);
        const beforeRes = match.neutralTowns[0].residents.residentCount;
        const beforeTrustAll = match.neutralTowns.map((t) => t.trust.factionB);

        const hit = recordStreetShelling(match, match.neutralTowns[0].id, "factionB", 2);
        expect(hit.lost).toBeGreaterThan(0);
        expect(match.neutralTowns[0].residents.residentCount).toBe(beforeRes - hit.lost);
        expect(match.neutralTowns[0].residents.carriedAway).toBe(hit.lost);
        match.neutralTowns.forEach((t, i) => expect(t.trust.factionB).toBeLessThan(beforeTrustAll[i]));

        // Safe, fed and lit town recovers residents slowly
        match.neutralTowns[0].food = 80;
        match.neutralTowns[0].lit = true;
        stepTownspeople(match, 60, { hourOfDay: 12, weather: "sunny" });
        expect(match.neutralTowns[0].residents.residentCount).toBeGreaterThan(beforeRes - hit.lost);
    });

    test("save/load preserves residents and 7 towns + 1 city run well under 1ms per step", () => {
        const match = makeMatch(99);
        stepTownspeople(match, 4, { hourOfDay: 8, weather: "sunny", vehiclePositions: [{ x: match.neutralTowns[0].x, y: match.neutralTowns[0].y }] });

        const saved = serializeMatch({ world: new World(), match, seed: 99 });
        const loaded = deserializeMatch(saved, { world: new World() });
        expect(loaded.match.neutralTowns[0].residents).toEqual(match.neutralTowns[0].residents);

        const t0 = performance.now();
        for (let i = 0; i < 60; i++) {
            stepTownspeople(match, 1 / 15, {
                hourOfDay: 12,
                weather: "sunny",
                viewBounds: { minX: 110, maxX: 146, minY: 110, maxY: 146 }
            });
        }
        expect((performance.now() - t0) / 60).toBeLessThan(1.0);
    });
});
