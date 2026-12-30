/**
 * @jest-environment node
 */
import {
    WORDS_TRUST_CAP,
    HOSTILE_PELT_THRESHOLD,
    CELL_HIDE_SPEED_MULTIPLIER,
    GEC_FREE_PERIOD_EXTENSION_SEC,
    createTownInfluenceState,
    initTownInfluence,
    getEffectiveTrust,
    addDeed,
    recordTownShelling,
    assignEnvoy,
    removeEnvoy,
    applyLeafletDrop,
    getCellHidingMultiplier,
    stepTownInfluence
} from "../townInfluence.js";

function makeTown(id = "town-1") {
    const t = { id, powerOn: false };
    initTownInfluence(t);
    return t;
}

describe("TW11 winning over towns: liaison, propaganda and advertising", () => {
    test("UNCC liaison reveals shortages, calms unrest, boosts deliveries, caps at 50 and sends relief", () => {
        const town = makeTown("t-un");
        recordTownShelling(town, "factionB", 20);
        expect(town.influenceState.unrest).toBe(20);

        // Two UNCC liaisons assigned: only one counts
        expect(assignEnvoy(town, "factionA", "u1").counts).toBe(true);
        expect(assignEnvoy(town, "factionA", "u2").counts).toBe(false);

        // Boosts delivery trust by 1.25x
        expect(addDeed(town, "factionA", { trustDelta: 4, delivered: true })).toBeCloseTo(5, 5);

        // Talks slowly for 10 minutes + civil-affairs-office relief parcel
        const sum = stepTownInfluence(town, 600, {
            shortages: ["water", "food"],
            buildingsBySide: { factionA: ["civil-affairs-office"] }
        });
        expect(sum.revealedShortages).toEqual(["water", "food"]);
        expect(town.influenceState.unrest).toBe(0);
        expect(sum.reliefParcelsSent).toBe(5);
        // Total from words alone never pushed past cap before deeds pushed over
        expect(town.influenceState.wordsTrust.factionA).toBeLessThanOrEqual(WORDS_TRUST_CAP);
    });

    test("NALF speaker erodes rival trust, puts up posters, drops leaflets and speeds cell hiding", () => {
        const town = makeTown("t-nalf");
        addDeed(town, "factionA", { trustDelta: 35, scoreDelta: 35 }); // A = 65
        expect(assignEnvoy(town, "factionB", "b1").counts).toBe(true);

        stepTownInfluence(town, 60, {});
        expect(town.influenceState.posters.some((p) => p.side === "factionB" && p.spriteId.startsWith("b-prop-poster-"))).toBe(true);
        expect(town.influenceState.tempDoubt.factionA).toBeGreaterThan(0);

        // Leaflets also cause temporary doubt that wears off once speaker leaves
        removeEnvoy(town, "b1");
        const drop = applyLeafletDrop(town, "factionB", { intensity: 10 });
        expect(drop.targetSide).toBe("factionA");
        const peakDoubt = town.influenceState.tempDoubt.factionA;
        stepTownInfluence(town, 300, {});
        expect(town.influenceState.tempDoubt.factionA).toBeLessThan(peakDoubt);

        expect(getCellHidingMultiplier([{ id: "print-shop" }])).toBe(CELL_HIDE_SPEED_MULTIPLIER);
        expect(getCellHidingMultiplier([])).toBe(1);
    });

    test("GEC sales rep climbs fast with lights on, falls 2x faster with lights off, extends EC24 free period", () => {
        const town = makeTown("t-gec");
        expect(assignEnvoy(town, "factionC", "c1").counts).toBe(true);

        stepTownInfluence(town, 60, { powerOn: true, buildingsBySide: { factionC: ["exhibition-pavilion"] } });
        const gainedOn = town.influenceState.wordsTrust.factionC;
        expect(gainedOn).toBeCloseTo(7.5, 5);
        expect(town.influenceState.powerFreePeriodBonusSec).toBe(GEC_FREE_PERIOD_EXTENSION_SEC);
        expect(town.influenceState.pavilionVisitors).toBeGreaterThan(0);

        // Lights go out -> falls 2x as fast (15/min)
        stepTownInfluence(town, 30, { powerOn: false });
        expect(town.influenceState.wordsTrust.factionC).toBeCloseTo(0, 5);
    });

    test("deeds beat words: shelling wipes word gains, rival booed, hostile town pelts envoy", () => {
        const town = makeTown("t-clash");
        addDeed(town, "factionA", { trustDelta: 10, scoreDelta: 40 });
        addDeed(town, "factionB", { trustDelta: 5, scoreDelta: 5 });
        assignEnvoy(town, "factionA", "a1");
        assignEnvoy(town, "factionB", "b1");

        const sum = stepTownInfluence(town, 60, {});
        expect(sum.booedSides).toEqual(["factionB"]);
        expect(sum.speakers.find((s) => s.side === "factionB").booed).toBe(true);

        // Shelling wipes everything words won
        recordTownShelling(town, "factionA", 30);
        expect(town.influenceState.wordsTrust.factionA).toBe(0);
        expect(getEffectiveTrust(town, "factionA")).toBeLessThan(HOSTILE_PELT_THRESHOLD);

        // Next envoy in hostile town is pelted with vegetables and retreats
        const pelt = assignEnvoy(town, "factionA", "a2");
        expect(pelt.ok).toBe(false);
        expect(pelt.pelted).toBe(true);
        expect(pelt.retreated).toBe(true);
    });

    test("save/load round-trip preserves exact state and 5 headless matches never win towns by words alone", () => {
        for (let seed = 1; seed <= 5; seed += 1) {
            const town = makeTown(`headless-${seed}`);
            assignEnvoy(town, "factionA", `a-${seed}`);
            assignEnvoy(town, "factionB", `b-${seed}`);
            assignEnvoy(town, "factionC", `c-${seed}`);
            for (let step = 0; step < 60; step += 1) {
                stepTownInfluence(town, 30, { powerOn: seed % 2 === 0 });
            }
            for (const side of ["factionA", "factionB", "factionC"]) {
                expect(getEffectiveTrust(town, side)).toBeLessThanOrEqual(WORDS_TRUST_CAP);
            }
            const restored = createTownInfluenceState(JSON.parse(JSON.stringify(town.influenceState)));
            expect(restored).toEqual(town.influenceState);
        }
    });
});
