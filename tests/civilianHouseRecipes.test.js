/**
 * Unit tests for CV32 procedural civilian house recipes, palettes, fixedParts
 * invariants, and small-silhouette deduplication helpers.
 */
import {
    HOUSE_RECIPES,
    HOUSE_RECIPE_IDS,
    KIT_PAINT_PALETTES,
    ROOF_TYPES,
    compareSilhouetteMasks,
    generateHouseSpec,
    selectDistinctSpecs,
    specSignatureDistance,
    validateHouseSpec
} from "../scripts/art/hd/civilian-recipes.mjs";

const TEAM_COLORS = new Set(["#3b82f6", "#ef4444", "#eab308", "#00ff00", "#ff0000"]);

describe("CV32 procedural civilian house recipes", () => {
    test("same seed always produces the exact same house spec", () => {
        for (const recipeId of HOUSE_RECIPE_IDS) {
            const a = generateHouseSpec(recipeId, 4242);
            const b = generateHouseSpec(recipeId, 4242);
            expect(a).toEqual(b);
        }
    });

    test("recipes only allow shapes and roofs compatible with their place and era", () => {
        for (let seed = 1; seed <= 120; seed++) {
            const desert = generateHouseSpec("desert-house", seed);
            expect(validateHouseSpec(desert, "desert-house")).toEqual({ valid: true, errors: [] });
            expect(["flat-edge", "dome"]).toContain(desert.roof);
            expect(desert.roof).not.toBe("stepped-gable");
            expect(desert.roof).not.toBe("curved-gable");
            expect(desert.roof).not.toBe("mansard");
            expect(desert.floors).toBeLessThanOrEqual(2);

            const brick = generateHouseSpec("terrace-brick", seed);
            expect(validateHouseSpec(brick, "terrace-brick")).toEqual({ valid: true, errors: [] });
            expect(brick.roof).not.toBe("dome");
            expect(brick.floors).toBeGreaterThanOrEqual(2);
            expect(brick.floors).toBeLessThanOrEqual(3);
        }

        // Cross-recipe mismatch fails validation
        const desertStepped = { ...generateHouseSpec("desert-house", 7), roof: "stepped-gable" };
        const res = validateHouseSpec(desertStepped, "desert-house");
        expect(res.valid).toBe(false);
        expect(res.errors.some((e) => e.includes("stepped-gable"))).toBe(true);
    });

    test("readable gameplay signifiers (policeLamp, doctorDoor) never come from random chance", () => {
        for (const recipeId of HOUSE_RECIPE_IDS) {
            for (let seed = 1; seed <= 80; seed++) {
                const spec = generateHouseSpec(recipeId, seed);
                expect(spec.fixedParts).toEqual({});
            }
        }
        const doctor = generateHouseSpec("desert-house", 5, { fixedParts: { doctorDoor: true } });
        expect(doctor.fixedParts).toEqual({ doctorDoor: true });
        expect(validateHouseSpec(doctor, "desert-house").valid).toBe(true);
    });

    test("every kit has at least 5 muted period paint colours and zero team colours", () => {
        for (const recipe of Object.values(HOUSE_RECIPES)) {
            const palette = KIT_PAINT_PALETTES[recipe.kitId];
            expect(palette).toBeDefined();
            expect(palette.walls.length).toBeGreaterThanOrEqual(5);
            expect(palette.trim.length).toBeGreaterThanOrEqual(5);
            for (const c of [...palette.walls, ...palette.trim]) {
                expect(TEAM_COLORS.has(c.toLowerCase())).toBe(false);
            }
        }
        expect(ROOF_TYPES.length).toBe(8);
    });

    test("compareSilhouetteMasks detects too-alike vs distinct silhouettes", () => {
        const base = new Uint8Array(64).fill(0);
        for (let i = 16; i < 48; i++) base[i] = 255;

        const nearSame = new Uint8Array(base);
        nearSame[16] = 0; // only 1 pixel difference out of 64
        expect(compareSilhouetteMasks(base, base).tooAlike).toBe(true);
        expect(compareSilhouetteMasks(base, nearSame).tooAlike).toBe(true);

        const different = new Uint8Array(64).fill(0);
        for (let i = 0; i < 40; i++) different[i] = 255;
        const cmp = compareSilhouetteMasks(base, different);
        expect(cmp.tooAlike).toBe(false);
        expect(cmp.diffRatio).toBeGreaterThan(0.06);
    });

    test("selectDistinctSpecs returns 12 distinct terrace-brick and 12 distinct desert-house specs", () => {
        for (const recipeId of ["terrace-brick", "desert-house"]) {
            const { specs } = selectDistinctSpecs(recipeId, 12, { startSeed: 10, minDistance: 0.20, maxAttempts: 400 });
            expect(specs.length).toBe(12);
            for (let i = 0; i < specs.length; i++) {
                expect(validateHouseSpec(specs[i], recipeId).valid).toBe(true);
                for (let j = i + 1; j < specs.length; j++) {
                    expect(specSignatureDistance(specs[i], specs[j])).toBeGreaterThanOrEqual(0.20);
                }
            }
        }
    });
});
