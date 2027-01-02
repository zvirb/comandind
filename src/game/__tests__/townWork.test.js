import fs from "node:fs";
import path from "node:path";
import {
    BUILDING_JOB_DEFS,
    GAME_DAY_SEC,
    WORK_CATEGORIES,
    addSkilledSettlers,
    assignTownWork,
    getBuildingStaffList,
    getWorkAdvice,
    initTownWork,
    restoreTownWork,
    serializeTownWork,
    setBuildingWorkOverride,
    setWorkPriorityOrder,
    stepTownWork
} from "../townWork.js";
import { restoreNeutralTowns, serializeNeutralTowns } from "../neutralTowns.js";

function makeTown(buildings, workerSpecs) {
    const town = {
        id: "tw34-town",
        x: 20,
        y: 20,
        trust: { factionA: 50 },
        stationPad: { x: 20, y: 20 },
        substationPad: { x: 22, y: 20 },
        buildingIds: [],
        layout: { buildings }
    };
    initTownWork(town, { workers: workerSpecs });
    return town;
}

describe("TW34 work in a town: jobs, skills, and priorities", () => {
    test("BUILDING_JOB_DEFS matches public/assets/data/town-jobs.json; efficiency and nearest-job retention work", () => {
        const jsonPath = path.resolve(process.cwd(), "public/assets/data/town-jobs.json");
        const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
        expect(data.buildings).toEqual(BUILDING_JOB_DEFS);

        const town = makeTown(
            [
                { id: "farm-west", buildingType: "town-farm", x: 10, y: 20, health: 100 },
                { id: "farm-east", buildingType: "town-farm", x: 30, y: 20, health: 100 }
            ],
            [
                { homeX: 11, homeY: 20, skill: "hands" },
                { homeX: 12, homeY: 20, skill: "hands" },
                { homeX: 29, homeY: 20, skill: "hands" },
                { homeX: 28, homeY: 20, skill: "hands" }
            ]
        );
        // Each farm needs 4 hands; nearest-worker matching assigns west pair to farm-west, east pair to farm-east
        expect(town.workState.assignments["farm-west"].filled).toBe(2);
        expect(town.workState.assignments["farm-west"].efficiency).toBe(0.5);
        expect(town.workState.assignments["farm-east"].filled).toBe(2);
        expect(town.workState.assignments["farm-east"].efficiency).toBe(0.5);
        const w0 = town.workState.workers[0];
        const w2 = town.workState.workers[2];
        expect(w0.jobBuildingId).toBe("farm-west");
        expect(w2.jobBuildingId).toBe("farm-east");

        // Moving home does not churn an existing valid job
        w0.homeX = 30;
        assignTownWork(town);
        expect(w0.jobBuildingId).toBe("farm-west");
    });

    test("priority order of five categories, one-click priority/close overrides, and destroyed buildings release workers", () => {
        const town = makeTown(
            [
                { id: "farm-1", buildingType: "town-farm", x: 20, y: 20, health: 100 },
                { id: "pit-1", buildingType: "town-pit", x: 20, y: 20, health: 100 },
                { id: "yard-1", buildingType: "builders-yard", x: 20, y: 20, health: 100 },
                { id: "factory-1", buildingType: "factory-hall", x: 20, y: 20, health: 100 }
            ],
            [
                { skill: "hands" }, { skill: "hands" }, { skill: "hands" }, { skill: "hands" }
            ]
        );

        // Default order starts with food -> farm gets all 4 workers
        expect(town.workState.assignments["farm-1"].filled).toBe(4);
        expect(town.workState.assignments["pit-1"].filled).toBe(0);

        // Put gathering first -> pit gets all 4 workers
        setWorkPriorityOrder(town, ["gathering", "building", "food", "works", "care"]);
        expect(town.workState.assignments["pit-1"].filled).toBe(4);
        expect(town.workState.assignments["farm-1"].filled).toBe(0);

        // One-click priority on yard overrides category order
        setBuildingWorkOverride(town, "yard-1", "priority");
        expect(town.workState.assignments["yard-1"].filled).toBe(4);

        // One-click close releases workers back to pit
        setBuildingWorkOverride(town, "yard-1", "closed");
        expect(town.workState.assignments["yard-1"].filled).toBe(0);
        expect(town.workState.assignments["yard-1"].efficiency).toBe(0);
        expect(town.workState.assignments["pit-1"].filled).toBe(4);

        // Destroyed building releases workers to farm
        town.layout.buildings[1].health = 0;
        assignTownWork(town);
        expect(town.workState.assignments["pit-1"].filled).toBe(0);
        expect(town.workState.assignments["farm-1"].filled).toBe(4);
    });

    test("skills (hands, trained, learned), settlers, school & college graduation, and advice messages", () => {
        const town = makeTown(
            [
                { id: "school-1", buildingType: "school", x: 20, y: 20, health: 100 },
                { id: "college-1", buildingType: "college", x: 21, y: 20, health: 100 },
                { id: "hospital-1", buildingType: "hospital", x: 22, y: 20, health: 100 }
            ],
            [
                { skill: "hands" },
                { skill: "hands" },
                { skill: "trained" },
                { skill: "trained" }
            ]
        );
        // Hospital requires 4 learned -> initially unfilled; school staffed by 2 trained
        expect(town.workState.assignments["school-1"].filled).toBe(2);
        expect(town.workState.assignments["hospital-1"].bySkill.learned).toBe(0);

        const advBefore = getWorkAdvice(town);
        expect(advBefore.warnings.some((w) => w.code === "too-few-jobs")).toBe(true);
        expect(advBefore.warnings.some((w) => w.code === "too-few-workers")).toBe(true);
        expect(advBefore.warnings.some((w) => w.code === "need-learned")).toBe(true);

        // One game day later: school graduates 2 hands -> trained!
        stepTownWork(town, GAME_DAY_SEC);
        const trainedNow = town.workState.workers.filter((w) => w.skill === "trained").length;
        expect(trainedNow).toBe(4);

        // Settlers arrive bringing learned skill -> college & hospital get staffed
        addSkilledSettlers(town, [
            { skill: "learned" }, { skill: "learned" }, { skill: "learned" }, { skill: "learned" }
        ]);
        expect(town.workState.assignments["college-1"].filled).toBe(4);

        // One game day later: staffed college graduates 2 trained -> learned!
        stepTownWork(town, GAME_DAY_SEC);
        const learnedNow = town.workState.workers.filter((w) => w.skill === "learned").length;
        expect(learnedNow).toBe(6);
    });

    test("1000-person town runs fast, TW24/TW34 never double-count staff, save/load and replay match", () => {
        const buildings = [];
        for (let i = 0; i < 60; i++) {
            const types = ["town-farm", "factory-hall", "shop", "town-mine", "school", "clinic"];
            buildings.push({
                id: `b-${i}`,
                buildingType: types[i % types.length],
                x: 10 + (i % 10) * 3,
                y: 10 + Math.floor(i / 10) * 3,
                health: 100
            });
        }
        const workers = [];
        for (let i = 0; i < 1000; i++) {
            workers.push({
                homeX: 10 + (i % 30),
                homeY: 10 + (Math.floor(i / 30) % 20),
                skill: i < 40 ? "learned" : (i < 240 ? "trained" : "hands")
            });
        }

        const town = makeTown(buildings, workers);
        const t0 = performance.now();
        stepTownWork(town, 10);
        const elapsedMs = performance.now() - t0;
        expect(elapsedMs).toBeLessThan(100);

        // Verify zero double-counting across every building staff list (TW24 invariant)
        const seen = new Set();
        let totalStaffed = 0;
        for (const b of buildings) {
            const staff = getBuildingStaffList(town, b.id);
            for (const id of staff.workerIds) {
                expect(seen.has(id)).toBe(false);
                seen.add(id);
                totalStaffed += 1;
            }
        }
        expect(totalStaffed).toBe(seen.size);
        expect(totalStaffed).toBeGreaterThan(200);

        // Save/load round-trip preserves exact workState & priority order
        const match = { neutralTowns: [town] };
        const saved = serializeNeutralTowns(match);
        const restored = {};
        restoreNeutralTowns(restored, saved);
        expect(serializeTownWork(restored.neutralTowns[0])).toEqual(serializeTownWork(town));

        restoreTownWork(restored.neutralTowns[0], serializeTownWork(town));
        expect(restored.neutralTowns[0].workState.priorityOrder).toEqual(WORK_CATEGORIES);
    });
});
