/**
 * @jest-environment node
 */

import {
    STATE_VISUALS,
    buildDefaultTechNodes,
    buildTechTreeScreenModel,
    queuePathToPlan
} from "../townTechTreeScreen.js";

describe("UI66 townTechTreeScreen", () => {
    test("7x5 grid distinguishes all 4 states without relying on color alone", () => {
        const nodes = buildDefaultTechNodes();
        expect(nodes).toHaveLength(35);

        const symbols = new Set(Object.values(STATE_VISUALS).map((v) => v.symbol));
        expect(symbols.size).toBe(4);

        const model = buildTechTreeScreenModel({
            viewportWidth: 1280,
            viewportHeight: 720,
            nodes,
            knownIds: ["r0-c0"],
            inWorkId: "r0-c1"
        });
        const byId = Object.fromEntries(model.nodes.map((n) => [n.id, n]));
        expect(byId["r0-c0"].state).toBe("known");
        expect(byId["r0-c1"].state).toBe("in-work");
        expect(byId["r1-c0"].state).toBe("possible");
        expect(byId["r0-c2"].state).toBe("locked");
        expect(model.edgesClearLabels).toBe(true);
        expect(model.pausesOnlineMatch).toBe(false);
    });

    test("queues full prerequisite chain to a far plan and exposes top step counter", () => {
        const nodes = buildDefaultTechNodes();
        const plan = queuePathToPlan(nodes, "r2-c4", { knownIds: ["r2-c0"] });
        expect(plan.queue).toEqual(["r2-c1", "r2-c2", "r2-c3", "r2-c4"]);
        expect(plan.pausesOnlineMatch).toBe(false);

        const model = buildTechTreeScreenModel({
            viewportWidth: 2560,
            viewportHeight: 1080,
            nodes,
            stepCounter: { buildingsHave: 12, buildingsNeed: 20, peopleHave: 45, peopleNeed: 60, plansHave: 5, plansNeed: 10 }
        });
        expect(model.mode).toBe("full-grid");
        expect(model.stepCounter.buildingsHave).toBe(12);
        expect(model.edgesClearLabels).toBe(true);
    });

    test("switches to single-branch layout on phone screens", () => {
        const model = buildTechTreeScreenModel({
            viewportWidth: 390,
            viewportHeight: 844,
            selectedPhoneBranch: 3
        });
        expect(model.mode).toBe("phone-single-branch");
        expect(model.nodes).toHaveLength(5);
        expect(model.nodes.every((n) => n.row === 3)).toBe(true);
    });
});
