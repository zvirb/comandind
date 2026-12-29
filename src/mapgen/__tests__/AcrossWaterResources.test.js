/** @jest-environment node */

import {
    MIDDLE_POI_KINDS,
    planAcrossWaterResources,
    summarizeAcrossWaterResources
} from "../AcrossWaterResources.js";
import { buildOceanIslandsMap, buildTwoShoresMap } from "../AcrossTheWaterBuilder.js";
import { TILES } from "../TileIds.js";

function makeTerrain(width, height) {
    return Array.from({ length: height }, () => Array(width).fill(TILES.SAND));
}

function makeStarts(count) {
    return Array.from({ length: count }, (_, i) => ({ playerId: i, x: 10 + i * 4, y: 10 + i * 4, team: i }));
}

describe("AcrossWaterResources (M68)", () => {
    test("exports middle POI kinds", () => {
        expect(MIDDLE_POI_KINDS).toEqual(["harbour-town", "old-airfield", "lighthouse"]);
    });

    test.each(["two-shores", "islands"])("10 seeds of %s balance ~50/50 home vs middle with <= 10%% side spread", (kind) => {
        for (let seed = 1; seed <= 10; seed++) {
            const size = 128;
            const terrain = makeTerrain(size, size);
            const starts = makeStarts(2);
            const mapData = kind === "two-shores"
                ? buildTwoShoresMap(terrain, starts, size, size, { seed })
                : buildOceanIslandsMap(terrain, starts, size, size, { seed });
            mapData.metadata = { width: size, height: size, acrossWaterKind: kind };

            const plan = planAcrossWaterResources(mapData, { seed });
            const summary = summarizeAcrossWaterResources(plan, mapData.startingPositions);

            expect(summary.homeShare).toBeGreaterThanOrEqual(0.4);
            expect(summary.homeShare).toBeLessThanOrEqual(0.6);
            expect(summary.middleShare).toBeGreaterThanOrEqual(0.4);
            expect(summary.middleShare).toBeLessThanOrEqual(0.6);
            expect(summary.spread).toBeLessThanOrEqual(0.1);
            expect(plan.middleDeposits.some((d) => d.zone === "contested")).toBe(true);
            expect(plan.middlePois.length).toBeGreaterThanOrEqual(1);
            for (const poi of plan.middlePois) {
                expect(MIDDLE_POI_KINDS).toContain(poi.kind);
            }
        }
    });
});
