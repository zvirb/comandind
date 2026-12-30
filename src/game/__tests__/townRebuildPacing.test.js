import fs from "node:fs";
import path from "node:path";
import {
    REBUILD_PACING_MIRROR,
    applyPlayerGift,
    canTownGrow,
    computeTownReserve,
    describeRebuildStatus,
    deserializeTownRebuildPacing,
    getRebuildWaitSec,
    initTownRebuildPacing,
    recordBuildingDestroyed,
    serializeTownRebuildPacing,
    stepTownRebuildPacing
} from "../townRebuildPacing.js";

const townRulesJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-rules.json"), "utf8")
);

describe("TW31 town rebuild and measured growth pacing", () => {
    test("REBUILD_PACING_MIRROR matches town-rules.json rebuildPacing exactly", () => {
        expect(REBUILD_PACING_MIRROR).toEqual(townRulesJson.rebuildPacing);
    });

    test("one house destroyed six times is rebuilt six times with 2/4/8/10/10/10m waits and plot learning", () => {
        const expectedWaits = [120, 240, 480, 600, 600, 600];
        const state = initTownRebuildPacing({ buildingCount: 12, purse: 300, food: 40 });

        for (let i = 0; i < 6; i += 1) {
            const loss = recordBuildingDestroyed(state, {
                plotId: "p-home-1",
                label: "bakery",
                category: "home",
                cost: 20,
                safePlotId: "p-safe-9"
            });
            expect(loss.attempt).toBe(i + 1);
            expect(loss.waitSec).toBe(expectedWaits[i]);
            expect(getRebuildWaitSec(i + 1)).toBe(expectedWaits[i]);
            if (i + 1 >= 3) {
                expect(loss.relocate).toBe(true);
                expect(describeRebuildStatus(state)).toMatch(/Rebuilds the bakery, (third|fourth|fifth|sixth) try/);
            }
            // Wait exact duration (minus 1s stays queued, then rebuilds)
            stepTownRebuildPacing(state, expectedWaits[i] - 1, { dangerActive: false });
            expect(state.rebuildQueue.length).toBeGreaterThan(0);
            stepTownRebuildPacing(state, 1, { dangerActive: false });
            expect(state.rebuildQueue.length).toBe(0);
            expect(state.activeSite).toBeNull();
        }
        expect(state.events.filter((e) => e.type === "building-rebuilt").length).toBe(6);

        // After 10 quiet minutes standing safely, retry wait resets to 2 minutes (120s)
        stepTownRebuildPacing(state, 600, { dangerActive: false });
        const afterQuiet = recordBuildingDestroyed(state, {
            plotId: "p-home-1",
            label: "bakery",
            category: "home",
            cost: 20
        });
        expect(afterQuiet.attempt).toBe(1);
        expect(afterQuiet.waitSec).toBe(120);
    });

    test("broke town salvages 25%, raises tents, keeps scaffold, asks help once per 10m; reserve protects growth only", () => {
        const state = initTownRebuildPacing({ buildingCount: 10, purse: 0, food: 30, homeCost: 20 });
        const { purseReserve } = computeTownReserve(state);
        expect(purseReserve).toBe(40);

        // Lose a home with purse=0 -> salvage 5 (25% of 20)
        const loss = recordBuildingDestroyed(state, { plotId: "h1", label: "cottage", category: "home", cost: 20 });
        expect(loss.salvaged).toBe(5);
        expect(state.purse).toBe(5);

        // Advance wait -> tent placed, scaffold started with 5/20, asks help once
        const r1 = stepTownRebuildPacing(state, 120);
        expect(state.tentsPlaced).toBe(1);
        expect(state.activeSite).not.toBeNull();
        expect(state.activeSite.progressCost).toBe(5);
        expect(describeRebuildStatus(state)).toBe("Saving for a cottage: 5 of 20 concrete");
        expect(r1.actions.some((a) => a.type === "ask-help-town")).toBe(true);

        // Stepping 60s later does NOT spam help requests again
        const r2 = stepTownRebuildPacing(state, 60);
        expect(r2.actions.some((a) => a.type === "ask-help-town")).toBe(false);

        // Player gift speeds rebuilding (NOT growing)
        const g = applyPlayerGift(state, 15, "rebuild");
        expect(g.speedsUpRebuild).toBe(true);
        expect(g.speedsUpGrowth).toBe(false);
        stepTownRebuildPacing(state, 10);
        expect(state.activeSite).toBeNull();

        // Reserve blocks growth even with quiet & zero ruins
        state.purse = purseReserve; // exactly reserve, not reserve + homeCost
        expect(canTownGrow(state).allowed).toBe(false);

        // Rebuilding may consume the reserve
        recordBuildingDestroyed(state, { plotId: "h2", label: "house", category: "home", cost: 20 });
        stepTownRebuildPacing(state, 120);
        expect(state.purse).toBeLessThan(purseReserve);
        expect(state.activeSite).toBeNull();
    });

    test("no growth with ruin, homeless or danger; 1M purse obeys temper & 25%/30m cap; services follow homes", () => {
        const state = initTownRebuildPacing({ buildingCount: 12, maxBuildings: 40, purse: 1000000, food: 500, temper: "careful" });
        state.homelessFamilies = 1;
        expect(canTownGrow(state).allowed).toBe(false);
        state.homelessFamilies = 0;
        state.dangerActive = true;
        expect(canTownGrow(state).allowed).toBe(false);
        state.dangerActive = false;

        // 1 hour peace run at balanced temper (12 -> ~18 buildings, strictly 4-8 growth/hr)
        const peaceful = initTownRebuildPacing({ buildingCount: 12, maxBuildings: 40, purse: 1000000, food: 500, temper: "balanced" });
        for (let t = 0; t < 3600; t += 60) {
            stepTownRebuildPacing(peaceful, 60, { dangerActive: false });
        }
        const grown = peaceful.buildingCount - 12;
        expect(grown).toBeGreaterThanOrEqual(4);
        expect(grown).toBeLessThanOrEqual(8);
        expect(peaceful.feastsGiven).toBeGreaterThan(0);
        expect(peaceful.servicesBuilt.length).toBeGreaterThanOrEqual(1);

        // 3 hour run stays bounded and services keep following homes
        for (let t = 0; t < 7200; t += 60) {
            stepTownRebuildPacing(peaceful, 60, { dangerActive: false });
        }
        expect(peaceful.buildingCount).toBeLessThanOrEqual(40);
        expect(peaceful.servicesBuilt.length).toBeGreaterThanOrEqual(3);
    });

    test("wiped-out town returns twice after 10 quiet minutes and not a third time; saves round-trip", () => {
        const state = initTownRebuildPacing({ buildingCount: 1, alivePeople: 10, purse: 20 });

        for (let wipe = 1; wipe <= 2; wipe += 1) {
            recordBuildingDestroyed(state, { plotId: `last-${wipe}`, category: "home", cost: 20 });
            expect(state.buildingCount).toBe(0);
            stepTownRebuildPacing(state, 599);
            expect(state.buildingCount).toBe(0);
            stepTownRebuildPacing(state, 1);
            expect(state.wipeoutReturns).toBe(wipe);
            expect(state.buildingCount).toBe(2); // tent + well
            // Wipe both remaining buildings
            recordBuildingDestroyed(state, { plotId: `ret-a-${wipe}`, category: "home", cost: 10 });
            recordBuildingDestroyed(state, { plotId: `ret-b-${wipe}`, category: "water", cost: 10 });
            if (wipe === 1) {
                // On wipe 2, let's verify return #2 happens next iteration
                stepTownRebuildPacing(state, 600);
                expect(state.wipeoutReturns).toBe(2);
                recordBuildingDestroyed(state, { plotId: "ret-c", category: "home", cost: 10 });
                recordBuildingDestroyed(state, { plotId: "ret-d", category: "water", cost: 10 });
                break;
            }
        }

        // Third wipeout does NOT return
        stepTownRebuildPacing(state, 1200);
        expect(state.buildingCount).toBe(0);
        expect(state.wipeoutReturns).toBe(2);
        expect(describeRebuildStatus(state)).toBe("Town abandoned after two returns");

        // Save/load round-trip
        const restored = deserializeTownRebuildPacing(serializeTownRebuildPacing(state));
        expect(restored).toEqual(state);
    });
});
