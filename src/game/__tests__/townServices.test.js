import fs from "node:fs";
import path from "node:path";
import {
    SERVICE_SPECS,
    initTownServices,
    markTownServicesDirty,
    queryHomeServices,
    recomputeTownServices,
    restoreTownServices,
    serializeTownServices,
    stepTownServices
} from "../townServices.js";
import { restoreNeutralTowns, serializeNeutralTowns } from "../neutralTowns.js";

function lineStreets(x0, y0, x1, y1) {
    const out = [];
    let x = x0;
    let y = y0;
    while (x !== x1) { out.push({ x, y }); x += x < x1 ? 1 : -1; }
    while (y !== y1) { out.push({ x, y }); y += y < y1 ? 1 : -1; }
    out.push({ x, y });
    return out;
}

describe("TW37 water, drains, light and services along streets", () => {
    test("SERVICE_SPECS mirrors town-services.json; reach is measured along streets, not circles", () => {
        const jsonPath = path.resolve(process.cwd(), "public/assets/data/town-services.json");
        const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
        expect(data.services).toEqual(SERVICE_SPECS);

        // Detour street from (0,0) -> (0,5) -> (2,5) -> (2,0): Euclidean dist from (0,0) to (2,0) is 2,
        // but street steps = 12 (> well reach 6!).
        const streets = [
            ...lineStreets(0, 0, 0, 5),
            ...lineStreets(0, 5, 2, 5),
            ...lineStreets(2, 5, 2, 0)
        ];
        const town = {
            id: "t-detour",
            lit: true,
            layout: {
                streets,
                buildings: [
                    { id: "well-1", buildingType: "covered-well", x: 0, y: 0, health: 100 },
                    { id: "home-near", buildingType: "home", x: 0, y: 4, health: 100 },
                    { id: "home-detour", buildingType: "home", x: 2, y: 0, health: 100 }
                ]
            }
        };
        initTownServices(town);
        recomputeTownServices(town);

        expect(queryHomeServices(town, "home-near").has.water).toBe(true);
        const detour = queryHomeServices(town, "home-detour");
        expect(detour.has.water).toBe(false);
        expect(detour.reasons.water).toBe("out-of-reach");
    });

    test("river blocks reach without bridge, full service has zero lacks, over-capacity reported", () => {
        const streets = lineStreets(0, 0, 12, 0);
        const rivers = [{ x: 6, y: 0 }];
        const buildings = [
            { id: "well-1", buildingType: "covered-well", x: 2, y: 0, health: 100 },
            { id: "drains-1", buildingType: "sewage-works", x: 2, y: 0, health: 100 },
            { id: "school-1", buildingType: "school", x: 2, y: 0, health: 100 },
            { id: "clinic-1", buildingType: "clinic", x: 2, y: 0, health: 100 },
            { id: "police-1", buildingType: "police-station", x: 2, y: 0, health: 100 },
            { id: "fire-1", buildingType: "fire-station", x: 2, y: 0, health: 100 },
            { id: "park-1", buildingType: "park", x: 2, y: 0, health: 100 },
            { id: "shop-1", buildingType: "shop", x: 2, y: 0, health: 100 },
            { id: "home-west", buildingType: "home", x: 3, y: 0, health: 100 },
            { id: "home-east", buildingType: "home", x: 7, y: 0, health: 100 }
        ];
        const town = { id: "t-river", lit: true, layout: { streets, rivers, bridges: [], buildings } };
        initTownServices(town);
        recomputeTownServices(town);

        // West home has full service
        expect(queryHomeServices(town, "home-west").lacks).toEqual([]);
        // East home cut off by river
        expect(queryHomeServices(town, "home-east").has.water).toBe(false);
        expect(queryHomeServices(town, "home-east").has.school).toBe(false);

        // Add bridge -> east home gets full service
        town.layout.bridges = [{ x: 6, y: 0 }];
        markTownServicesDirty(town);
        recomputeTownServices(town);
        expect(queryHomeServices(town, "home-east").lacks).toEqual([]);

        // Lose bridge -> east home cut off again
        town.layout.bridges = [];
        markTownServicesDirty(town);
        recomputeTownServices(town);
        expect(queryHomeServices(town, "home-east").has.water).toBe(false);

        // Over-capacity well: 10 high-blocks = 300 residents > well capacity 40
        town.layout.buildings = [
            { id: "well-small", buildingType: "covered-well", x: 0, y: 0, health: 100 },
            { id: "hb-1", buildingType: "high-block", x: 1, y: 0, health: 100 },
            { id: "hb-2", buildingType: "high-block", x: 2, y: 0, health: 100 }
        ];
        markTownServicesDirty(town);
        recomputeTownServices(town);
        expect(queryHomeServices(town, "hb-1").has.water).toBe(true);
        expect(queryHomeServices(town, "hb-2").has.water).toBe(false);
        expect(queryHomeServices(town, "hb-2").reasons.water).toBe("over-capacity");
    });

    test("dry well, piped water & tower lost, power cut, and dirt contaminating a well", () => {
        const streets = lineStreets(0, 0, 10, 0);
        const town = {
            id: "t-water",
            lit: true,
            layout: {
                streets,
                buildings: [
                    { id: "well-1", buildingType: "covered-well", x: 0, y: 0, health: 100, dryWell: true },
                    { id: "home-1", buildingType: "home", x: 2, y: 0, health: 100 }
                ]
            }
        };
        initTownServices(town, { climate: "desert", drought: true });
        recomputeTownServices(town);
        expect(queryHomeServices(town, "home-1").reasons.water).toBe("dry-well");

        // Piped water + tower gives pressure
        town.serviceState.pipedWaterUnlocked = true;
        town.layout.buildings.push({ id: "tower-1", buildingType: "water-tower", x: 9, y: 0, health: 100 });
        markTownServicesDirty(town);
        recomputeTownServices(town);
        expect(queryHomeServices(town, "home-1").has.water).toBe(true);
        expect(queryHomeServices(town, "home-1").has.pressure).toBe(true);

        // Tower lost -> water gone with reason tower-lost
        town.layout.buildings[2].health = 0;
        markTownServicesDirty(town);
        recomputeTownServices(town);
        expect(queryHomeServices(town, "home-1").has.water).toBe(false);
        expect(queryHomeServices(town, "home-1").reasons.water).toBe("tower-lost");

        // Power cut -> no-power
        town.lit = false;
        markTownServicesDirty(town);
        recomputeTownServices(town);
        expect(queryHomeServices(town, "home-1").has.light).toBe(false);
        expect(queryHomeServices(town, "home-1").reasons.light).toBe("no-power");

        // Undrained town with dirt >= 40 contaminates well water
        town.lit = true;
        town.serviceState.pipedWaterUnlocked = false;
        town.serviceState.dirtLevel = 55;
        town.layout.buildings[0].dryWell = false;
        markTownServicesDirty(town);
        recomputeTownServices(town);
        expect(queryHomeServices(town, "home-1").contaminatedWater).toBe(true);
    });

    test("90-building town recomputes fast when changed, skips when unchanged, and saves/loads cleanly", () => {
        const streets = [];
        for (let x = 0; x < 30; x++) {
            for (let y = 0; y < 30; y += 3) streets.push({ x, y });
        }
        for (let y = 0; y < 30; y++) {
            for (let x = 0; x < 30; x += 5) streets.push({ x, y });
        }
        const buildings = [];
        const types = ["home", "covered-well", "school", "clinic", "police-station", "fire-station", "park", "shop", "sewage-works"];
        for (let i = 0; i < 90; i++) {
            buildings.push({
                id: `b-${i}`,
                buildingType: i < 70 ? "home" : types[i % types.length],
                x: (i % 10) * 3,
                y: Math.floor(i / 10) * 3,
                health: 100
            });
        }

        const town = { id: "city-90", lit: true, layout: { streets, buildings } };
        initTownServices(town);
        const first = recomputeTownServices(town);
        expect(first.recomputed).toBe(true);

        // Unchanged tick performs zero recompute
        const cached = recomputeTownServices(town);
        expect(cached.recomputed).toBe(false);

        // Warm timing when marked dirty
        const t0 = performance.now();
        for (let r = 0; r < 10; r++) {
            markTownServicesDirty(town);
            recomputeTownServices(town);
        }
        const avgMs = (performance.now() - t0) / 10;
        expect(avgMs).toBeLessThan(15);

        // Save/load round-trip via neutralTowns
        const match = { neutralTowns: [town] };
        const saved = serializeNeutralTowns(match);
        const restored = {};
        restoreNeutralTowns(restored, saved);
        expect(serializeTownServices(restored.neutralTowns[0])).toEqual(serializeTownServices(town));

        restoreTownServices(restored.neutralTowns[0], serializeTownServices(town));
        stepTownServices(restored.neutralTowns[0], 0);
        expect(queryHomeServices(restored.neutralTowns[0], "b-0")).toEqual(queryHomeServices(town, "b-0"));
    });
});
