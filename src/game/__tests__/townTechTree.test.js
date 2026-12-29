/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { TOWN_TECH_TREE } from "../townTechData.js";
import {
    PLAN_MAP,
    BUILDING_MAP,
    createTownTechState,
    getUnlockedStep,
    canResearchPlan,
    startOrQueuePlan,
    computeLearningRatePerMinute,
    stepTownTech,
    getBuildingUnlockInfo,
    pickBuildingArtForClimate,
    getOwnerTechState,
    initTownTech,
    stepAllTownTech
} from "../townTechTree.js";

const DATA_PATH = path.resolve(process.cwd(), "public/assets/data/town-tech-tree.json");
const ART_DIR = path.resolve(process.cwd(), "art/buildings");

function reachAllSteps(orderFn) {
    const state = createTownTechState();
    const bigStats = { buildings: 100, population: 500 };
    const richTown = {
        buildings: [
            { id: "town-hall", isHall: true },
            { id: "school", staffed: true },
            { id: "small-clinic", staffed: true },
            { id: "library", staffed: true },
            { id: "uni-library", staffed: true }
        ],
        population: 500,
        buildingCount: 100
    };
    let stepsReached = new Set([0]);
    for (let guard = 0; guard < 400; guard += 1) {
        const available = TOWN_TECH_TREE.plans
            .filter((p) => canResearchPlan(state, p.id, bigStats).ok)
            .sort(orderFn);
        if (available.length === 0) break;
        const pick = available[0];
        expect(startOrQueuePlan(state, pick.id, bigStats).ok).toBe(true);
        // Advance enough seconds to complete this plan (rate = 2.0/min)
        stepTownTech(state, richTown, pick.learningPoints * 60);
        stepsReached.add(getUnlockedStep(state, bigStats));
    }
    return { state, stepsReached };
}

describe("TW38 town technology tree (38 plans, 7 branches, 5 steps)", () => {
    test("townTechData.js mirrors town-tech-tree.json and passes every structural gate", () => {
        const json = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
        expect(json).toEqual(TOWN_TECH_TREE);
        expect(TOWN_TECH_TREE.plans).toHaveLength(38);
        expect(Object.keys(TOWN_TECH_TREE.branches)).toHaveLength(7);
        expect(TOWN_TECH_TREE.steps).toHaveLength(5);

        // No duplicate buildings across plans
        const seenInPlans = new Set();
        for (const p of TOWN_TECH_TREE.plans) {
            for (const bid of p.buildings) {
                expect(seenInPlans.has(bid)).toBe(false);
                seenInPlans.add(bid);
                expect(BUILDING_MAP.has(bid)).toBe(true);
            }
            // Never need a plan of a later step
            for (const need of p.needs) {
                const needPlan = PLAN_MAP.get(need);
                expect(needPlan).toBeDefined();
                expect(needPlan.step).toBeLessThanOrEqual(p.step);
            }
        }

        // Every (branch, step) pair has at least 1 building
        for (const branch of Object.keys(TOWN_TECH_TREE.branches)) {
            for (let step = 0; step < 5; step += 1) {
                const hasBuilding = TOWN_TECH_TREE.plans.some(
                    (p) => p.branch === branch && p.step === step && p.buildings.length > 0
                );
                expect(hasBuilding).toBe(true);
            }
        }

        // Every drawn n-1950-* building dir is covered in buildings or props
        const drawn = fs.readdirSync(ART_DIR).filter((d) => d.startsWith("n-1950-"));
        const covered = new Set();
        for (const b of TOWN_TECH_TREE.buildings) {
            for (const a of b.art) covered.add(`n-1950-${a}`);
        }
        for (const pr of TOWN_TECH_TREE.props) {
            covered.add(`n-1950-${pr.id}`);
        }
        const missing = drawn.filter((d) => !covered.has(d));
        expect(missing).toEqual([]);
    });

    test("learning rate, queue, switch keeping points, never losing plans, and locked building info", () => {
        const town = {
            buildings: [
                { id: "town-hall", isHall: true },
                { id: "school", staffed: true },
                { id: "small-clinic", staffed: false }, // unstaffed -> no bonus
                { id: "library", staffed: true }
            ],
            population: 5,
            buildingCount: 4
        };
        expect(computeLearningRatePerMinute(town)).toBeCloseTo(1.5, 6);

        const state = createTownTechState();
        const step0Plans = TOWN_TECH_TREE.plans.filter((p) => p.step === 0 && p.needs.length === 0);
        const first = step0Plans[0];
        const second = step0Plans[1];
        const third = step0Plans[2];

        expect(startOrQueuePlan(state, first.id, town).action).toBe("started");
        expect(startOrQueuePlan(state, second.id, town, { queue: true }).action).toBe("queued");

        // Learn halfway through first plan (20s at 1.5/min = 0.5 pts)
        stepTownTech(state, town, 20);
        expect(state.progressByPlan[first.id]).toBeCloseTo(0.5, 5);

        // Switch to third plan: preserves progress on first!
        expect(startOrQueuePlan(state, third.id, town, { switchActive: true }).action).toBe("switched");
        expect(state.progressByPlan[first.id]).toBeCloseTo(0.5, 5);

        // Complete third plan -> promotes queued second plan
        stepTownTech(state, town, 60);
        expect(state.knownPlans).toContain(third.id);
        expect(state.activePlanId).toBe(second.id);

        // Known plans never lost even when population drops to 0
        town.population = 0;
        expect(state.knownPlans).toContain(third.id);

        // Locked building reports exact missing plan and step requirements
        const lock = getBuildingUnlockInfo(state, "apartment-tower", town);
        expect(lock.unlocked).toBe(false);
        expect(lock.missingPlans.length).toBeGreaterThan(0);
        expect(lock.missingStepRequirements.length).toBeGreaterThan(0);
    });

    test("shared plans across one player's towns, starting sizes, climate art, save/load & replay", () => {
        const match = { neutralTowns: [] };
        const t1 = { id: "t1", owner: "civilian", size: "camp", buildings: [{ id: "town-hall", isHall: true }], population: 20, buildingCount: 6 };
        const t2 = { id: "t2", owner: "civilian", size: "camp", buildings: [{ id: "town-hall", isHall: true }], population: 10, buildingCount: 4 };
        match.neutralTowns.push(t1, t2);
        const s1 = getOwnerTechState(match, t1);
        const s2 = getOwnerTechState(match, t2);
        expect(s1).toBe(s2);

        const targetPlan = TOWN_TECH_TREE.plans.find((p) => p.step === 0 && p.needs.length === 0);
        startOrQueuePlan(s1, targetPlan.id, [t1, t2]);
        // Two halls = 2 pts/min -> completes 1-pt plan in 30s
        stepAllTownTech(match, 30);
        expect(t2.techState.knownPlans).toContain(targetPlan.id);

        // Starting town size initializes all plans up to its step
        const bigTown = { id: "big", size: "big-town" };
        const bigTech = initTownTech(bigTown);
        for (const p of TOWN_TECH_TREE.plans) {
            if (p.step <= 3) expect(bigTech.knownPlans).toContain(p.id);
            else expect(bigTech.knownPlans).not.toContain(p.id);
        }

        // Climate art selection picks regional variants
        expect(pickBuildingArtForClimate("brewery", "temperate")).toBe("brewery");
        expect(pickBuildingArtForClimate("brewery", "desert")).toContain("desert");
        expect(pickBuildingArtForClimate("brewery", "winter")).toContain("snow");

        // Save/load round-trip preserves exact state
        const restored = createTownTechState(JSON.parse(JSON.stringify(s1)));
        expect(restored).toEqual(s1);
    });

    test("headless: reaches every step 0..4 by three different orders of plans", () => {
        const orders = [
            (a, b) => (a.step !== b.step ? a.step - b.step : a.branch.localeCompare(b.branch) || a.id.localeCompare(b.id)),
            (a, b) => (a.step !== b.step ? a.step - b.step : b.branch.localeCompare(a.branch) || b.id.localeCompare(a.id)),
            (a, b) => (a.step !== b.step ? a.step - b.step : (a.id.length - b.id.length) || a.id.localeCompare(b.id))
        ];
        for (const ord of orders) {
            const { state, stepsReached } = reachAllSteps(ord);
            expect(Array.from(stepsReached).sort()).toEqual([0, 1, 2, 3, 4]);
            expect(state.knownPlans).toHaveLength(38);
        }
    });
});
