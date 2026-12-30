import fs from "node:fs";
import path from "node:path";
import {
    LAST_FAMILIES_FLOOR,
    MOOD_NEED_WEIGHTS,
    NEED_ORDER,
    TROUBLE_DEFS,
    TROUBLE_ESCALATION_SEC,
    applyRecoveryMeasure,
    evaluateStreetMood,
    getTownMoodReport,
    initTownMood,
    resolveTownTrouble,
    restoreTownMood,
    serializeTownMood,
    stepTownMood
} from "../townMood.js";
import { restoreNeutralTowns, serializeNeutralTowns } from "../neutralTowns.js";

describe("TW40 why people are happy, fall ill or leave", () => {
    test("data mirrors town-mood.json; each need missing alone/in pairs reports exact weight & firstMissing; env modifiers", () => {
        const jsonPath = path.resolve(process.cwd(), "public/assets/data/town-mood.json");
        const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
        expect(data.needWeights).toEqual(MOOD_NEED_WEIGHTS);
        expect(data.troubles).toEqual(TROUBLE_DEFS);

        // Full needs -> 100
        expect(evaluateStreetMood().score).toBe(100);

        // Every single need missing alone lowers score by its exact weight
        for (const n of NEED_ORDER) {
            const res = evaluateStreetMood({ [n]: false });
            expect(res.score).toBe(100 - MOOD_NEED_WEIGHTS[n]);
            expect(res.firstMissing).toBe(n);
        }

        // Pair missing names the higher-weight one first
        const pair = evaluateStreetMood({ joy: false, food: false });
        expect(pair.score).toBe(100 - MOOD_NEED_WEIGHTS.joy - MOOD_NEED_WEIGHTS.food);
        expect(pair.firstMissing).toBe("food");

        // Smoke/noise/lorries penalize; parks/trees/waterfront boost
        expect(evaluateStreetMood({}, { smoke: true, noise: true, lorries: true }).envDelta).toBe(-12);
        expect(evaluateStreetMood({}, { parks: true, trees: true, waterfront: true }).envDelta).toBe(8);
    });

    test("all 4 troubles progress warning -> active at 120s, have >= 2 ways out, and resolve cleanly at either stage", () => {
        for (const [key, def] of Object.entries(TROUBLE_DEFS)) {
            expect(def.waysOut.length).toBeGreaterThanOrEqual(2);
        }

        const town = { id: "t-tr", trust: {}, stationPad: { x: 0, y: 0 }, substationPad: { x: 0, y: 0 }, buildingIds: [] };
        initTownMood(town);
        const badEnv = {
            contaminatedWater: true,
            dirtLevel: 60,
            hasDrains: false,
            emptyTills: true,
            drought: true,
            hasFireEngine: false
        };

        // Warning stage immediately
        stepTownMood(town, 10, badEnv);
        expect(getTownMoodReport(town).activeWarnings.length).toBe(4);
        expect(getTownMoodReport(town).activeTroubles.length).toBe(0);

        // Resolve waste-rats during warning stage
        expect(resolveTownTrouble(town, "waste-rats", "dust-cart").ok).toBe(true);
        expect(town.moodState.troubles["waste-rats"].stage).toBe("clear");

        // Advance past 120s -> remaining 3 escalate to active
        stepTownMood(town, TROUBLE_ESCALATION_SEC, badEnv);
        expect(getTownMoodReport(town).activeTroubles.length).toBe(3);

        // Resolve active fever
        expect(resolveTownTrouble(town, "water-fever", "pipe-water").ok).toBe(true);
        expect(town.moodState.troubles["water-fever"].stage).toBe("clear");
    });

    test("the hole: shrinks to 10 families with causes logged, stops & recovers with measures, unified mood", () => {
        const town = {
            id: "t-hole",
            populationState: { mood: 80, households: 24 },
            trust: {},
            stationPad: { x: 0, y: 0 },
            substationPad: { x: 0, y: 0 },
            buildingIds: []
        };
        initTownMood(town, { families: 24, shops: 4 });

        const bleak = {
            needs: { food: false, water: false, roof: false, warmth: false, work: false, health: false, safety: false, school: false, joy: false }
        };
        for (let i = 0; i < 40; i++) {
            stepTownMood(town, 15, bleak);
        }
        // Departure causes recorded for the panel & town shrinks
        expect(town.moodState.families).toBeLessThan(20);
        expect(Object.keys(getTownMoodReport(town).departureCauses).length).toBeGreaterThan(0);
        // Unified mood with populationState
        expect(town.populationState.mood).toBe(town.moodState.overallMood);

        // Verify last 10 families stay longest (lowered rate at floor)
        town.moodState.families = LAST_FAMILIES_FLOOR;
        town.moodState.leaveAccum = 0;
        stepTownMood(town, 10, bleak);
        expect(town.moodState.leaveAccum).toBeLessThan(1);

        // Apply recovery measures + restore needs -> town recovers
        expect(applyRecoveryMeasure(town, "cut-costs").ok).toBe(true);
        expect(applyRecoveryMeasure(town, "abandon-street").ok).toBe(true);
        expect(applyRecoveryMeasure(town, "ask-help").ok).toBe(true);
        stepTownMood(town, 30, { needs: { food: true, water: true, roof: true, warmth: true, work: true, health: true, safety: true, school: true, joy: true } });
        expect(town.moodState.overallMood).toBeGreaterThanOrEqual(80);
    });

    test("save/load round-trip and deterministic replay equivalence", () => {
        const make = () => {
            const t = { id: "t-sync", trust: {}, stationPad: { x: 0, y: 0 }, substationPad: { x: 0, y: 0 }, buildingIds: [] };
            initTownMood(t, { families: 18 });
            return { neutralTowns: [t] };
        };
        const m1 = make();
        const m2 = make();
        const env = { contaminatedWater: true, dirtLevel: 50, hasDrains: false };
        stepTownMood(m1.neutralTowns[0], 60, env);
        stepTownMood(m2.neutralTowns[0], 60, env);

        const saved = serializeNeutralTowns(m1);
        const restored = {};
        restoreNeutralTowns(restored, saved);
        expect(serializeTownMood(restored.neutralTowns[0])).toEqual(serializeTownMood(m1.neutralTowns[0]));

        restoreTownMood(restored.neutralTowns[0], serializeTownMood(m1.neutralTowns[0]));
        stepTownMood(restored.neutralTowns[0], 70, env);
        stepTownMood(m2.neutralTowns[0], 70, env);
        expect(restored.neutralTowns[0].moodState).toEqual(m2.neutralTowns[0].moodState);
    });
});
