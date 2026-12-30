/**
 * @jest-environment node
 *
 * Tests for GM01: Skirmish rules — starting materials, tech level (1..4),
 * and starting unit loadout presets applied cleanly to match state.
 */

import { STARTING_UNIT_LOADOUT, createMatchState } from "../matchState.js";
import {
    STARTING_TECH_LEVELS,
    STARTING_UNIT_PRESETS,
    applySkirmishRules,
    normalizeStartingTechLevel,
    resolveStartingUnitLoadout,
    tiersForStartingTechLevel
} from "../skirmishRules.js";

describe("GM01 skirmish rules", () => {
    test("defaults preserve Tier 1 tech and standard starting unit loadout", () => {
        const rules = applySkirmishRules();
        expect(rules.startingMaterials).toBe("normal");
        expect(rules.startingTechLevel).toBe(1);
        expect(rules.researchedTiers).toEqual([1]);
        expect(rules.startingUnitPreset).toBe("standard");

        const match = createMatchState(rules);
        expect(match.researchedTiers.factionA).toEqual([1]);
        expect(match.startingUnits.factionA).toEqual([...STARTING_UNIT_LOADOUT]);
    });

    test("scales Few / Normal / Plenty starting materials", () => {
        const few = applySkirmishRules({ startingMaterials: "few" });
        const normal = applySkirmishRules({ startingMaterials: "normal" });
        const plenty = applySkirmishRules({ startingMaterials: "plenty" });

        expect(few.startingResources.steel).toBeLessThan(normal.startingResources.steel);
        expect(plenty.startingResources.steel).toBeGreaterThan(normal.startingResources.steel);
        expect(plenty.startingResources.diesel).toBe(0);
    });

    test("unlocks researchedTiers for starting tech levels 1..4", () => {
        expect(STARTING_TECH_LEVELS).toEqual([1, 2, 3, 4]);
        expect(normalizeStartingTechLevel(0)).toBe(1);
        expect(normalizeStartingTechLevel(9)).toBe(4);
        expect(tiersForStartingTechLevel(3)).toEqual([1, 2, 3]);

        for (const level of STARTING_TECH_LEVELS) {
            const match = createMatchState({ startingTechLevel: level });
            const expected = Array.from({ length: level }, (_, i) => i + 1);
            expect(match.researchedTiers.factionA).toEqual(expected);
            expect(match.researchedTiers.factionB).toEqual(expected);
        }
    });

    test("applies starting unit presets without mutating STARTING_UNIT_LOADOUT", () => {
        expect(STARTING_UNIT_PRESETS.map((p) => p.id)).toEqual(["standard", "light-force", "heavy-force"]);
        const light = resolveStartingUnitLoadout("light-force", STARTING_UNIT_LOADOUT);
        expect(light).toEqual([...STARTING_UNIT_LOADOUT, "rifleman", "rifleman", "scout-car"]);
        expect(STARTING_UNIT_LOADOUT).toEqual(["builder", "mobile-mine", "mine-truck"]);

        const heavyMatch = createMatchState({ startingUnitPreset: "heavy-force" });
        expect(heavyMatch.startingUnits.factionA).toEqual([
            ...STARTING_UNIT_LOADOUT,
            "rifleman",
            "rifleman",
            "main-tank",
            "main-tank"
        ]);
    });
});
