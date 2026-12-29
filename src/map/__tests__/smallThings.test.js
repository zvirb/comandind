import fs from "node:fs";
import path from "node:path";
import {
    SMALL_THINGS_DATA,
    applyProjectileHit,
    applyVehiclePass,
    deserializeSmallThings,
    getVisibleSmallThingCondition,
    initSmallThingsState,
    observeSmallThing,
    serializeSmallThings,
    stepSmallThings
} from "../smallThings.js";

const smallThingsJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/small-things.json"), "utf8")
);

describe("M44 small things give way", () => {
    test("SMALL_THINGS_DATA mirrors public/assets/data/small-things.json and every item has a brokenSprite", () => {
        const { _note, ...rest } = smallThingsJson;
        expect(_note).toBeTruthy();
        expect(SMALL_THINGS_DATA).toEqual(rest);
        for (const item of SMALL_THINGS_DATA.items) {
            expect(typeof item.brokenSprite).toBe("string");
            expect(item.brokenSprite.length).toBeGreaterThan(3);
        }
    });

    test("tank crushes only touched fence panels, falls in travel direction, slows <= 10%, never closes path", () => {
        const st = initSmallThingsState([
            { id: "f1", type: "fence", x: 10, y: 10 },
            { id: "f2", type: "fence", x: 11, y: 10 },
            { id: "f3", type: "fence", x: 12, y: 10 },
            { id: "f4", type: "fence", x: 13, y: 10 },
            { id: "f5", type: "fence", x: 14, y: 10 },
            { id: "mon", type: "monument", x: 20, y: 20 }
        ]);

        // Soldier climbs fence without breaking it
        const sol = applyVehiclePass(st, { x: 11, y: 10, weight: 0.2, isSoldier: true });
        expect(sol.affected[0].action).toBe("climb");
        expect(st.things[1].condition).toBe("intact");

        // Tank crosses only panels around x=11..12
        const tank = applyVehiclePass(st, { x: 11.5, y: 10, widthTiles: 2, weight: 30, dx: 0, dy: 1, sideId: "a" });
        expect(tank.speedMultiplier).toBeGreaterThanOrEqual(0.9);
        expect(tank.closesPath).toBe(false);
        expect(st.things[0].condition).toBe("intact");
        expect(st.things[1].condition).toBe("flat");
        expect(st.things[1].fallDir).toEqual({ dx: 0, dy: 1 });
        expect(st.things[2].condition).toBe("flat");
        expect(st.things[4].condition).toBe("intact");

        // Protected monument is never crushed
        const mon = applyVehiclePass(st, { x: 20, y: 20, widthTiles: 2, weight: 50, sideId: "a" });
        expect(mon.mustDetour).toBe(true);
        expect(st.things[5].condition).toBe("intact");
    });

    test("side effects (lamp, pole, hydrant, fuel barrel), trust cap/min, bullets/shells, repair, fog and save/load", () => {
        const st = initSmallThingsState([
            { id: "lamp", type: "lamp-post", x: 5, y: 5, owner: "town" },
            { id: "pole", type: "telegraph-pole", x: 6, y: 5, owner: "town" },
            { id: "hyd", type: "hydrant", x: 7, y: 5, owner: "town" },
            { id: "fuel", type: "fuel-barrel", x: 8, y: 5, owner: "base" },
            { id: "stall", type: "market-stall", x: 15, y: 15, owner: "town" }
        ]);
        observeSmallThing(st.things[4], "b");

        applyVehiclePass(st, { x: 6.5, y: 5, widthTiles: 4, weight: 25, dx: 1, dy: 0, sideId: "a" });
        expect(st.things[0].lightOut).toBe(true);
        expect(st.things[1].wireDown).toBe(true);
        expect(st.things[2].sprayTimerSec).toBe(60);
        expect(st.things[3].burning).toBe(true);
        expect(st.totalTrustLostBySide.a).toBeLessThanOrEqual(SMALL_THINGS_DATA.maxTrustLossPerMinute);

        // Shell breaks stall; player b in fog still sees last-observed intact state
        applyProjectileHit(st, { x: 15, y: 15, kind: "shell" });
        expect(st.things[4].condition).toBe("flat");
        expect(getVisibleSmallThingCondition(st.things[4], "b", false)).toBe("intact");
        expect(getVisibleSmallThingCondition(st.things[4], "b", true)).toBe("flat");

        // Base fuel barrel repairs faster (240s) than town lamp post (5400s)
        const r1 = stepSmallThings(st, 240);
        expect(r1.repaired).toContain("fuel");
        expect(st.things[0].condition).toBe("flat");

        // Save/load round-trips
        expect(deserializeSmallThings(serializeSmallThings(st))).toEqual(st);
    });

    test("20 tanks crossing a town run far faster than 1 ms/tick", () => {
        const placements = [];
        for (let i = 0; i < 60; i += 1) {
            placements.push({ id: `p-${i}`, type: "fence", x: i % 15, y: Math.floor(i / 15) });
        }
        const st = initSmallThingsState(placements);
        const t0 = Date.now();
        for (let t = 0; t < 20; t += 1) {
            applyVehiclePass(st, { x: t % 15, y: t % 4, widthTiles: 2, weight: 30, dx: 1, dy: 0, sideId: "a" });
        }
        expect(Date.now() - t0).toBeLessThan(20);
    });
});
