/**
 * @jest-environment node
 */

import {
    REPAIR_GANG_RULES,
    createRepairGangState,
    deserializeTownRepairGangs,
    serializeTownRepairGangs,
    stepRepairGang
} from "../townRepairGangs.js";

describe("GM15 townRepairGangs", () => {
    test("mends cut rail, pipe, and power-line one at a time slower than an engineer, drawing materials from nearest base", () => {
        const gang = createRepairGangState({ x: 0, y: 0, trust: { factionA: 75, factionB: 10 } });
        const bases = [
            { id: "far-base", ownerSide: "factionA", x: 30, y: 0, materials: 100 },
            { id: "near-base", ownerSide: "factionA", x: 5, y: 0, materials: 50 }
        ];
        const breaks = [
            { id: "b-rail", kind: "rail", ownerSide: "factionA", x: 2, y: 0, progress: 0, repaired: false },
            { id: "b-pipe", kind: "pipe", ownerSide: "factionA", x: 4, y: 0, progress: 0, repaired: false },
            { id: "b-power", kind: "power-line", ownerSide: "factionA", x: 6, y: 0, progress: 0, repaired: false },
            { id: "b-enemy", kind: "rail", ownerSide: "factionB", x: 1, y: 0, progress: 0, repaired: false }
        ];

        expect(REPAIR_GANG_RULES.gangRatePerSec).toBeLessThan(REPAIR_GANG_RULES.engineerRatePerSec);

        // One break at a time: rail first.
        const s1 = stepRepairGang(gang, { breaks, bases, dtSec: 5 });
        expect(s1.activeBreakId).toBe("b-rail");
        expect(breaks[0].progress).toBe(60);
        expect(breaks[1].progress).toBe(0);
        expect(breaks[3].progress).toBe(0); // untrusted side ignored
        expect(bases[1].materials).toBe(40); // drawn from nearest base

        // Finish rail.
        const s2 = stepRepairGang(gang, { breaks, bases, dtSec: 4 });
        expect(s2.repairedNow).toBe(true);
        expect(breaks[0].repaired).toBe(true);

        // Next pipe, then power line.
        stepRepairGang(gang, { breaks, bases, dtSec: 9 });
        expect(breaks[1].repaired).toBe(true);
        stepRepairGang(gang, { breaks, bases, dtSec: 9 });
        expect(breaks[2].repaired).toBe(true);
        expect(gang.repairedCount).toBe(3);
        expect(bases[1].materials).toBe(20);
    });

    test("shelters when enemies are near or shots fall", () => {
        const gang = createRepairGangState({ x: 0, y: 0, trust: { factionA: 75 } });
        const bases = [{ id: "base-1", ownerSide: "factionA", x: 2, y: 0, materials: 50 }];
        const breaks = [{ id: "b1", kind: "pipe", ownerSide: "factionA", x: 3, y: 0, progress: 0, repaired: false }];

        const rEnemy = stepRepairGang(gang, { breaks, bases, enemies: [{ x: 6, y: 0 }], dtSec: 5 });
        expect(rEnemy.state).toBe("sheltered");
        expect(breaks[0].progress).toBe(0);

        const rShots = stepRepairGang(gang, { breaks, bases, shotsFalling: true, dtSec: 5 });
        expect(rShots.state).toBe("sheltered");
        expect(breaks[0].progress).toBe(0);
    });

    test("waits when nearest base lacks materials and round-trips save/load cleanly", () => {
        const gang = createRepairGangState({ x: 0, y: 0, trust: { factionA: 75 } });
        const bases = [{ id: "empty-base", ownerSide: "factionA", x: 2, y: 0, materials: 0 }];
        const breaks = [{ id: "b1", kind: "power-line", ownerSide: "factionA", x: 3, y: 0, progress: 0, repaired: false }];

        const res = stepRepairGang(gang, { breaks, bases, dtSec: 5 });
        expect(res.state).toBe("waiting-materials");
        expect(res.missingMaterials).toBe(true);
        expect(breaks[0].progress).toBe(0);

        const saved = serializeTownRepairGangs(gang, breaks, bases);
        const loaded = deserializeTownRepairGangs(saved);
        expect(loaded.state.state).toBe("waiting-materials");
        expect(loaded.breaks[0].id).toBe("b1");
    });
});
