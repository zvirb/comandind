/**
 * Gate tests for SZ01: New vehicle sizes, pixel density, texture budget, and atlas page packing.
 */

import {
    MAX_FACTION_TEXTURE_BYTES,
    ROLE_SIZE_FACTORS,
    UNIT_ROLES,
    estimateFactionTextureMemory,
    getRoleDensity,
    getRoleSizeFactor,
    getUnitRenderSpec,
    spriteJsonForUnit
} from "../scripts/art/unitCatalog.js";
import { MAX_ATLAS_PAGE_SIZE, packRects } from "../scripts/atlas/pack.js";

describe("SZ01 vehicle size factors, pixel density and texture budget", () => {
    test("defines exact role size factors requested by Markus", () => {
        expect(ROLE_SIZE_FACTORS.builder).toBe(3);
        expect(ROLE_SIZE_FACTORS.harvester).toBe(1.5);
        expect(ROLE_SIZE_FACTORS["food-harvester"]).toBe(1);
        expect(ROLE_SIZE_FACTORS["metal-truck"]).toBe(2);
        expect(ROLE_SIZE_FACTORS["mobile-mine"]).toBe(2);

        for (const role of UNIT_ROLES) {
            if (role !== "builder" && role !== "harvester") {
                expect(getRoleSizeFactor(role)).toBe(1);
            }
        }
    });

    test("Geneva's airship bomber is four times as large as the other bombers", () => {
        expect(getUnitRenderSpec("bomber", "c-bomber").gameSize[0]).toBe(getUnitRenderSpec("bomber", "a-bomber").gameSize[0] * 4);
    });

    test("scales frame size and displayScale cleanly with pixel density", () => {
        const builder = getUnitRenderSpec("builder");
        expect(builder.gameSize).toEqual([300, 300]);
        expect(builder.density).toBe(1);
        expect(builder.atlasSize).toEqual([300, 300]);
        expect(builder.displayScale).toBe(1);

        const harvester = getUnitRenderSpec("harvester");
        expect(harvester.gameSize).toEqual([126, 126]);
        expect(harvester.density).toBe(1);

        const tank = getUnitRenderSpec("main-tank");
        expect(tank.gameSize).toEqual([84, 84]);
        expect(tank.density).toBe(2);
        expect(tank.atlasSize).toEqual([168, 168]);
        expect(tank.displayScale).toBe(0.5);

        const sj = spriteJsonForUnit("main-tank", { applyNewSizes: true });
        expect(sj.size).toEqual([168, 168]);
        expect(sj.density).toBe(2);
        expect(sj.displayScale).toBe(0.5);
        expect(sj.sizeFactor).toBe(1);
    });

    test("working vehicles use exact SZ01 sizes and densities", () => {
        const mineTruck = getUnitRenderSpec("mine-truck");
        expect(mineTruck.atlasSize).toEqual([168, 168]);
        expect(mineTruck.density).toBe(1);
        expect(mineTruck.sizeFactor).toBe(2);

        const mobileMine = getUnitRenderSpec("mobile-mine");
        expect(mobileMine.atlasSize).toEqual([168, 168]);
        expect(mobileMine.density).toBe(1);
        expect(mobileMine.sizeFactor).toBe(2);

        const foodHarvester = getUnitRenderSpec("food-harvester");
        expect(foodHarvester.gameSize).toEqual([84, 84]);
        expect(foodHarvester.atlasSize).toEqual([168, 168]);
        expect(foodHarvester.density).toBe(2);
        expect(foodHarvester.sizeFactor).toBe(1);
    });

    test("estimated trimmed texture memory per faction stays strictly under 256 MB (masks included)", () => {
        const mem = estimateFactionTextureMemory({ roles: UNIT_ROLES });
        expect(mem.estimatedTrimmedBytes).toBeLessThanOrEqual(MAX_FACTION_TEXTURE_BYTES);
        expect(mem.withinBudget).toBe(true);
        // Oversized builder uses density 1 to stay within budget
        expect(getRoleDensity("builder")).toBe(1);
    });

    test("largest 300x300 builder frame fits 2048px atlas page and spans pages cleanly", () => {
        expect(MAX_ATLAS_PAGE_SIZE).toBe(2048);
        const rects = Array.from({ length: 80 }, () => ({ width: 300, height: 300 }));
        const packed = packRects(rects, { maxSize: MAX_ATLAS_PAGE_SIZE, padding: 2 });
        expect(packed.placements).toHaveLength(80);
        expect(packed.pages.length).toBeGreaterThan(1); // spans multiple pages cleanly
        for (const page of packed.pages) {
            expect(page.width).toBeLessThanOrEqual(MAX_ATLAS_PAGE_SIZE);
            expect(page.height).toBeLessThanOrEqual(MAX_ATLAS_PAGE_SIZE);
        }
    });
});
