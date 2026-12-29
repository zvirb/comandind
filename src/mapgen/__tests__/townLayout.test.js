/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import civilianBuildingsData from "../../../public/assets/data/civilian-buildings.json";
import { CIVILIAN_BUILDING_CATALOG } from "../civilianBuildingCatalog.js";
import { World } from "../../ecs/World.js";
import { createMatchState } from "../../game/matchState.js";
import { placeNeutralTowns, stepNeutralTowns } from "../../game/neutralTowns.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import {
    applyTownSupplyToLayout,
    canBuilderCrossTown,
    damageTownBuilding,
    layoutMatchTowns,
    layoutTown,
    placeMissionBuilding,
    placeMissionTown,
    STREET_WIDTH_TILES
} from "../townLayout.js";

function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

describe("CV09 towns laid out from civilian buildings", () => {
    test("every building ID in civilian-buildings.json exists under art/buildings/ and matches JS mirror", () => {
        expect(CIVILIAN_BUILDING_CATALOG).toEqual(civilianBuildingsData.buildings);
        const entries = Object.values(civilianBuildingsData.buildings);
        expect(entries.length).toBeGreaterThanOrEqual(35);
        const missing = entries
            .filter((b) => !fs.existsSync(path.join(process.cwd(), "art/buildings", b.id, "sprite.json")))
            .map((b) => b.id);
        expect(missing).toEqual([]);
    });

    test("same seed produces identical 8..16 building layouts with >= 50% homes, street tap, hall, and 3x crossing", () => {
        for (const climate of ["temperate", "desert", "winter"]) {
            for (const seed of [11, 22, 33, 44, 55]) {
                const a = layoutTown({ town: { id: "t1", name: "Test", x: 64, y: 64 }, climate, seed });
                const b = layoutTown({ town: { id: "t1", name: "Test", x: 64, y: 64 }, climate, seed });
                expect(a).toEqual(b);
                expect(a.buildings.length).toBeGreaterThanOrEqual(8);
                expect(a.buildings.length).toBeLessThanOrEqual(16);

                const homes = a.buildings.filter((x) => x.category === "homes").length;
                expect(homes * 2).toBeGreaterThanOrEqual(a.buildings.length);
                expect(a.buildings.some((x) => x.role === "town-hall")).toBe(true);
                expect(a.buildings.some((x) => x.buildingType === "n-1950-street-tap")).toBe(true);
                expect(STREET_WIDTH_TILES).toBe(3);
                expect(canBuilderCrossTown(a, 3)).toBe(true);

                // Zero footprint overlaps
                for (let i = 0; i < a.buildings.length; i++) {
                    for (let j = i + 1; j < a.buildings.length; j++) {
                        expect(overlaps(a.buildings[i], a.buildings[j])).toBe(false);
                    }
                }
            }
        }
    });

    test("coastal towns include CV05 harbour buildings and all towns share identical CV04 helpers", () => {
        for (const seed of [1, 2, 3, 4, 5]) {
            const towns = placeNeutralTowns({
                width: 128,
                height: 128,
                startPositions: [{ x: 20, y: 64 }, { x: 108, y: 64 }],
                seed,
                climate: "desert"
            });
            const layouts = layoutMatchTowns({ towns, climate: "desert", seed, coastalTownIds: [towns[0].id] });
            const refHelpers = layouts[0].helpers;
            for (const l of layouts) {
                expect(l.helpers).toEqual(refHelpers);
                expect(canBuilderCrossTown(l, 3)).toBe(true);
            }
            const harbour = layouts[0].buildings.filter((b) => b.isHarbour);
            expect(harbour.length).toBeGreaterThanOrEqual(1);
        }
    });

    test("supply sets lit/dark across all houses while damage counts per house", () => {
        const layout = layoutTown({ town: { id: "t1", x: 64, y: 64 }, climate: "desert", seed: 7 });
        applyTownSupplyToLayout(layout, { lit: false });
        expect(layout.buildings.every((b) => b.lit === false)).toBe(true);

        applyTownSupplyToLayout(layout, { lit: true });
        expect(layout.buildings.every((b) => b.lit === true)).toBe(true);

        const target = layout.buildings[2];
        const untouched = layout.buildings[3];
        damageTownBuilding(layout, target.id, 150);
        expect(target.health).toBe(target.maxHealth - 150);
        expect(untouched.health).toBe(untouched.maxHealth);
    });

    test("mission helpers place towns and single buildings by name, and layouts survive save/load", () => {
        const mTown = placeMissionTown({ name: "Marsa Zarqa", x: 50, y: 50, climate: "desert", seed: 9, coastal: true });
        expect(mTown.name).toBe("Marsa Zarqa");
        expect(mTown.climate).toBe("desert");
        expect(canBuilderCrossTown(mTown, 3)).toBe(true);

        const single = placeMissionBuilding({ buildingType: "n-1950-mosque", x: 30, y: 30, townId: mTown.townId });
        expect(single.buildingType).toBe("n-1950-mosque");
        expect(single.garrisonCapacity).toBe(0);

        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        const towns = placeNeutralTowns({ width: 128, height: 128, startPositions: [{ x: 24, y: 64 }, { x: 104, y: 64 }], seed: 12 });
        const layouts = layoutMatchTowns({ towns, climate: "temperate", seed: 12 });
        towns.forEach((t, i) => { t.layout = layouts[i]; });
        match.neutralTowns = towns;

        const saved = serializeMatch({ world, match, seed: 12 });
        const loaded = deserializeMatch(saved, { world: new World() });
        expect(loaded.match.neutralTowns[0].layout).toEqual(match.neutralTowns[0].layout);
    });

    test("60 FPS budget: laying out and stepping 7 towns on a 512x512 map completes well under 16.6ms", () => {
        const t0 = performance.now();
        const towns = placeNeutralTowns({
            width: 512,
            height: 512,
            startPositions: [{ x: 128, y: 256 }, { x: 384, y: 256 }, { x: 256, y: 128 }],
            seed: 99,
            climate: "temperate"
        });
        const layouts = layoutMatchTowns({ towns, climate: "temperate", seed: 99, width: 512, height: 512 });
        towns.forEach((t, i) => { t.layout = layouts[i]; });
        const match = createMatchState({ factions: ["factionA", "factionB", "factionC"] });
        match.neutralTowns = towns;
        stepNeutralTowns(match, 1 / 15);
        const elapsed = performance.now() - t0;
        expect(elapsed).toBeLessThan(16.6);
    });
});
