/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import {
    TOWN_INDUSTRY_DATA,
    findUnusedOutputs,
    createTownIndustryState,
    initTownIndustry,
    stepTownIndustry,
    tradeTownWithSide
} from "../townIndustry.js";

const DATA_PATH = path.resolve(process.cwd(), "public/assets/data/town-industry.json");

describe("TW36 what a town makes and sells, and where money comes and goes", () => {
    test("town-industry.json mirrors TOWN_INDUSTRY_DATA, all chains <= 2 steps, unused-output detector works", () => {
        const json = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
        expect(json).toEqual(TOWN_INDUSTRY_DATA);
        for (const c of TOWN_INDUSTRY_DATA.chains) {
            expect(c.steps).toBeLessThanOrEqual(2);
        }
        expect(findUnusedOutputs(TOWN_INDUSTRY_DATA)).toEqual([]);

        // Inject a dummy chain whose output nobody uses -> gate MUST catch it
        const broken = {
            ...TOWN_INDUSTRY_DATA,
            goods: { ...TOWN_INDUSTRY_DATA.goods, widget: { exportPrice: 0, localUse: false } },
            chains: [
                ...TOWN_INDUSTRY_DATA.chains,
                { id: "orphan-works", kind: "local", steps: 1, inputs: { grain: 1 }, outputs: { widget: 1 }, exportPrice: 0 }
            ]
        };
        expect(findUnusedOutputs(broken)).toEqual([{ chainId: "orphan-works", output: "widget" }]);
    });

    test("all chains convert inputs cleanly, stall when missing input, and separate export vs local work", () => {
        const town = {
            population: 30,
            buildings: [
                { id: "bakery" },
                { id: "sawmill" },
                { id: "dairy" },
                { id: "workshop-row" },
                { id: "cannery" }
            ]
        };
        initTownIndustry(town, {
            coins: 0,
            stock: { grain: 10, trunks: 10, milk: 10, steel: 10, timber: 10, food: 10 }
        });

        const sum = stepTownIndustry(town, 60, {});
        expect(sum.stalledChains).toEqual([]);
        expect(sum.exportIncome).toBeGreaterThan(0);
        expect(sum.localTaxIncome).toBeGreaterThan(0);
        expect(sum.exportJobs).toBe(12); // sawmill 3 + dairy 2 + workshop-row 4 + cannery 3
        expect(sum.localJobs).toBe(2); // bakery 2
        expect(town.industryState.stock.bread).toBeCloseTo(4, 5);

        // Missing milk stalls dairy cleanly without throwing
        town.industryState.stock.milk = 0;
        const stalled = stepTownIndustry(town, 60, {});
        expect(stalled.stalledChains.some((s) => s.id === "dairy" && s.missing === "milk")).toBe(true);
    });

    test("shops open/close by customers within reach, rare trades need more & reach further", () => {
        const town = {
            x: 50,
            y: 50,
            population: 16,
            buildings: [{ id: "grocer" }, { id: "butcher" }, { id: "bookshop" }]
        };
        initTownIndustry(town, { coins: 50 });

        const s1 = stepTownIndustry(town, 60, {});
        expect(s1.openShops).toEqual(["grocer", "butcher"]);
        expect(s1.closedShops).toEqual(["bookshop"]);

        // Nearby town 20 tiles away counts for bookshop (reach 24), not grocer (reach 10)
        const s2 = stepTownIndustry(town, 60, {
            nearbyTowns: [
                { x: 50, y: 50, population: 16 },
                { x: 70, y: 50, population: 35 }
            ]
        });
        expect(s2.openShops).toContain("bookshop");

        // People leave -> shops close by themselves
        town.population = 5;
        const s3 = stepTownIndustry(town, 60, {});
        expect(s3.openShops).toEqual([]);
        expect(s3.closedShops).toEqual(["grocer", "butcher", "bookshop"]);
    });

    test("running costs persist when empty, debt stops building & closes last-marked building, then recovers", () => {
        const town = {
            population: 0,
            streetTiles: 40,
            pipeTiles: 25,
            buildings: [{ id: "sawmill", isService: false }]
        };
        initTownIndustry(town, {
            coins: 2,
            stock: {},
            priorityOrder: ["service-water", "service-library"]
        });

        const s1 = stepTownIndustry(town, 60, { serviceStaff: 5, serviceBuildings: 2 });
        expect(s1.runningCosts).toBeGreaterThan(2);
        expect(s1.inDebt).toBe(true);
        expect(s1.canBuild).toBe(false);
        expect(s1.closedForDebt).toEqual(["service-library"]);

        // Supply income -> debt clears, building allowed again, closed building reopens
        town.industryState.coins = 50;
        const s2 = stepTownIndustry(town, 60, { serviceStaff: 0, serviceBuildings: 0 });
        expect(s2.inDebt).toBe(false);
        expect(s2.canBuild).toBe(true);
        expect(s2.closedForDebt).toEqual([]);
    });

    test("army trade obeys TW20 10% side-income cap and state saves/loads deterministically", () => {
        const town = { buildings: [] };
        initTownIndustry(town, { coins: 0, stock: { timber: 100 } });
        const trade = tradeTownWithSide(town, "factionA", "timber", 50, { sideOwnIncomePerMin: 200 });
        // 10% of 200 = 20 coins -> at price 5/timber = 4 timber max
        expect(trade.ok).toBe(true);
        expect(trade.coinsPaid).toBeCloseTo(20, 5);
        expect(trade.tradedQty).toBeCloseTo(4, 5);
        expect(trade.cappedBySideLimit).toBe(true);

        const blocked = tradeTownWithSide(town, "factionA", "timber", 10, { sideOwnIncomePerMin: 200 });
        expect(blocked.ok).toBe(false);
        expect(blocked.reason).toBe("side_income_cap");

        const restored = createTownIndustryState(JSON.parse(JSON.stringify(town.industryState)));
        expect(restored).toEqual(town.industryState);
    });
});
