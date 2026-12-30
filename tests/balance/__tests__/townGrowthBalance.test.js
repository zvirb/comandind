/**
 * @jest-environment node
 */

import {
    BALANCE_SEEDS,
    MILESTONE_THRESHOLDS,
    assertShortBalanceGate,
    runAllBalanceCases,
    simulateTownGrowth
} from "../townGrowthBalance.js";

describe("QA29 townGrowthBalance", () => {
    test("balanced town hits all milestone windows on 6 seeds; missing factors cost >= 1/3 and can be mended", () => {
        const summary = runAllBalanceCases(BALANCE_SEEDS);
        const balanced = summary["in-balance"];

        for (const ms of MILESTONE_THRESHOLDS) {
            expect(balanced.meanMilestones[ms.id]).toBeGreaterThanOrEqual(ms.minMin);
            expect(balanced.meanMilestones[ms.id]).toBeLessThanOrEqual(ms.maxMin);
        }

        // Each missing factor costs at least one-third of final population.
        const maxAllowed = Math.floor(balanced.meanFinalPeople * (2 / 3));
        for (const c of ["without-care", "without-fields", "without-work", "nobody-arrives"]) {
            expect(summary[c].meanFinalPeople).toBeLessThanOrEqual(maxAllowed);

            // Mending halfway restores growth substantially.
            const mended = simulateTownGrowth({ seed: 101, scenario: c, minutes: 130, mendAtMinute: 45 });
            expect(mended.finalPeople).toBeGreaterThan(summary[c].runs[0].finalPeople + 40);
        }
    });

    test("short CI gate passes in balance and fails when births, food, or arrivals are doubled", () => {
        expect(() => assertShortBalanceGate()).not.toThrow();
        expect(() => assertShortBalanceGate({ birthMult: 2 })).toThrow();
        expect(() => assertShortBalanceGate({ foodMult: 2 })).toThrow();
        expect(() => assertShortBalanceGate({ arrivalMult: 2 })).toThrow();
    });
});
