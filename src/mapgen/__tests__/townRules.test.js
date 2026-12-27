import fs from "fs";
import path from "path";
import {
    TOWN_CATEGORIES,
    TOWN_CLIMATES,
    TOWN_CONDITIONS,
    TOWN_ERAS,
    TOWN_SIZES,
    allocateBuildingsByCategory,
    assertValidTownRulesData,
    checkTown,
    computeTownTargets,
    validateTownRulesData
} from "../townRules.js";
import { DATA_FILES } from "../../data/gameData.js";
import { formatDataError, validateGameData } from "../../data/dataValidation.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";

const DATA_DIR = path.resolve(__dirname, "../../../public/assets/data");
const loadJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, loadJson(name)]));
const clone = (value) => JSON.parse(JSON.stringify(value));

const townRules = loadJson("town-rules");

// Exact building plans matching the three PNGs in docs/gameplay/.
const DESERT_PORT_PLAN = {
    size: "small-town",
    coastal: true,
    squarePos: { x: 19.5, y: 12.5 },
    windDirection: { dx: 1, dy: 1 },
    streets: { mainRoadWidthTiles: 3, sideStreetWidthTiles: 2 },
    buildings: [
        { id: "boat-shed", role: "boat-shed", category: "workFarmsAndStores", zone: "waterfront", x: 5.5, y: 6.5, width: 2, height: 3 },
        { id: "customs-house", role: "customs-house", category: "workFarmsAndStores", zone: "waterfront", x: 5.5, y: 16, width: 2, height: 3 },
        { id: "town-hall", role: "town-hall", category: "publicAndFaith", zone: "square", x: 17, y: 9.2, width: 2.5, height: 2 },
        { id: "mosque", role: "mosque", category: "publicAndFaith", zone: "square", x: 20, y: 9.2, width: 2.5, height: 2 },
        { id: "street-tap", role: "street-tap", category: "publicAndFaith", zone: "square", x: 18, y: 12.6, width: 1.4, height: 1.3 },
        { id: "cafe", role: "cafe", category: "shopsAndInns", zone: "main-street", x: 13, y: 9.2, width: 2.4, height: 2 },
        { id: "souk-shop", role: "shop", category: "shopsAndInns", zone: "main-street", x: 12.8, y: 15.2, width: 2.4, height: 2 },
        { id: "school", role: "school", category: "publicAndFaith", zone: "residential", x: 26.1, y: 4.5, width: 3, height: 2 },
        { id: "h1", role: "home", category: "homes", zone: "residential", x: 10.5, y: 4.5, width: 2.2, height: 2 },
        { id: "h2", role: "home", category: "homes", zone: "residential", x: 13.5, y: 4.5, width: 2.2, height: 2 },
        { id: "h3", role: "home", category: "homes", zone: "residential", x: 17, y: 4.5, width: 2.5, height: 2 },
        { id: "h4", role: "home", category: "homes", zone: "residential", x: 20.5, y: 4.5, width: 2.5, height: 2 },
        { id: "h5", role: "home", category: "homes", zone: "residential", x: 10.5, y: 20.3, width: 2.2, height: 2 },
        { id: "h6", role: "home", category: "homes", zone: "residential", x: 13.5, y: 20.3, width: 2.2, height: 2 },
        { id: "h7", role: "home", category: "homes", zone: "residential", x: 17, y: 20.3, width: 2.5, height: 2 },
        { id: "h8", role: "home", category: "homes", zone: "residential", x: 20.5, y: 20.3, width: 2.5, height: 2 }
    ]
};

const ALPINE_VILLAGE_PLAN = {
    size: "village",
    squarePos: { x: 18, y: 11.25 },
    windDirection: { dx: 1, dy: -1 },
    streets: { mainRoadWidthTiles: 3, sideStreetWidthTiles: 2 },
    buildings: [
        { id: "village-hall", role: "village-hall", category: "publicAndFaith", zone: "square", x: 16, y: 7.8, width: 3, height: 2 },
        { id: "parish-church", role: "church", category: "publicAndFaith", zone: "square", x: 18.6, y: 13.7, width: 2.2, height: 2.3 },
        { id: "well", role: "well", category: "publicAndFaith", zone: "square", x: 17.1, y: 11.3, width: 1.3, height: 1.2 },
        { id: "mountain-inn", role: "inn", category: "shopsAndInns", zone: "main-street", x: 11.5, y: 7.9, width: 3, height: 2.2 },
        { id: "barn", role: "barn", category: "workFarmsAndStores", zone: "edge", x: 24.5, y: 15.2, width: 3.5, height: 3 },
        { id: "h1", role: "chalet", category: "homes", zone: "residential", x: 3.7, y: 5.5, width: 2.2, height: 2 },
        { id: "h2", role: "chalet", category: "homes", zone: "residential", x: 6.4, y: 5.5, width: 2.2, height: 2 },
        { id: "h3", role: "chalet", category: "homes", zone: "residential", x: 11.5, y: 4, width: 2.2, height: 2 },
        { id: "h4", role: "chalet", category: "homes", zone: "residential", x: 3.8, y: 15, width: 2.2, height: 2 },
        { id: "h5", role: "chalet", category: "homes", zone: "residential", x: 6.4, y: 15, width: 2.2, height: 2 },
        { id: "h6", role: "chalet", category: "homes", zone: "residential", x: 11.8, y: 16.5, width: 2.4, height: 2 }
    ]
};

const BIG_TOWN_PLAN = {
    size: "big-town",
    squarePos: { x: 18.25, y: 15.25 },
    windDirection: { dx: 1, dy: 0 },
    streets: { mainRoadWidthTiles: 3, sideStreetWidthTiles: 2 },
    buildings: [
        { id: "town-hall", role: "town-hall", category: "publicAndFaith", zone: "square", x: 15.6, y: 11.8, width: 2.8, height: 2.2 },
        { id: "church", role: "church", category: "publicAndFaith", zone: "square", x: 19, y: 11.8, width: 2.4, height: 2.8 },
        { id: "fountain", role: "fountain", category: "publicAndFaith", zone: "square", x: 17.3, y: 15.8, width: 1.5, height: 1.4 },
        { id: "fire-station", role: "fire-station", category: "publicAndFaith", zone: "main-street", x: 24.5, y: 12, width: 3.4, height: 2.3, onMainRoad: true, distanceToMainRoad: 0 },
        { id: "school", role: "school", category: "publicAndFaith", zone: "residential", x: 10.5, y: 23.8, width: 3.4, height: 2.4 },
        { id: "clinic", role: "clinic", category: "publicAndFaith", zone: "residential", x: 24.8, y: 23.8, width: 3.4, height: 2.4 },
        { id: "baker", role: "shop", category: "shopsAndInns", zone: "main-street", x: 11, y: 12.1, width: 2.6, height: 2 },
        { id: "grocer", role: "shop", category: "shopsAndInns", zone: "main-street", x: 11, y: 18.6, width: 2.6, height: 2 },
        { id: "bank", role: "bank", category: "shopsAndInns", zone: "main-street", x: 24.5, y: 18.6, width: 2.5, height: 2 },
        { id: "post-office", role: "post-office", category: "shopsAndInns", zone: "main-street", x: 27.6, y: 18.6, width: 2.6, height: 2 },
        { id: "hotel", role: "hotel", category: "shopsAndInns", zone: "main-street", x: 33.8, y: 18.6, width: 3.6, height: 2.4 },
        { id: "park", role: "park", category: "daysOut", zone: "residential", x: 15, y: 23.6, width: 6.4, height: 3.4 },
        { id: "main-station", role: "main-station", category: "workFarmsAndStores", zone: "edge", x: 40.5, y: 14.8, width: 4.5, height: 3.4 },
        { id: "factory", role: "factory", category: "workFarmsAndStores", zone: "downwind", x: 40.5, y: 5.5, width: 4.5, height: 4.2, distanceToRailway: 1 },
        { id: "gasworks", role: "gasworks", category: "workFarmsAndStores", zone: "downwind", x: 40.5, y: 22.5, width: 4.5, height: 4.2, distanceToRailway: 1 },
        { id: "h1", role: "home", category: "homes", zone: "residential", x: 2.9, y: 4, width: 2.2, height: 2 },
        { id: "h2", role: "home", category: "homes", zone: "residential", x: 5.4, y: 4, width: 2.2, height: 2 },
        { id: "h3", role: "home", category: "homes", zone: "residential", x: 10.6, y: 4, width: 2.4, height: 2 },
        { id: "h4", role: "home", category: "homes", zone: "residential", x: 13.6, y: 4, width: 2.4, height: 2 },
        { id: "h5", role: "home", category: "homes", zone: "residential", x: 16.6, y: 4, width: 2.4, height: 2 },
        { id: "h6", role: "home", category: "homes", zone: "residential", x: 19.3, y: 4, width: 2.4, height: 2 },
        { id: "h7", role: "home", category: "homes", zone: "residential", x: 24.5, y: 4, width: 2.5, height: 2 },
        { id: "h8", role: "home", category: "homes", zone: "residential", x: 27.4, y: 4, width: 2.5, height: 2 },
        { id: "h9", role: "home", category: "homes", zone: "residential", x: 2.9, y: 24, width: 2.2, height: 2 },
        { id: "h10", role: "home", category: "homes", zone: "residential", x: 5.4, y: 24, width: 2.2, height: 2 },
        { id: "h11", role: "home", category: "homes", zone: "residential", x: 2.9, y: 26.8, width: 2.2, height: 2 },
        { id: "h12", role: "home", category: "homes", zone: "residential", x: 5.4, y: 26.8, width: 2.2, height: 2 },
        { id: "h13", role: "home", category: "homes", zone: "residential", x: 10.6, y: 27, width: 2.4, height: 2 },
        { id: "h14", role: "home", category: "homes", zone: "residential", x: 24.6, y: 27, width: 2.4, height: 2 },
        { id: "h15", role: "home", category: "homes", zone: "residential", x: 27.4, y: 27, width: 2.4, height: 2 }
    ]
};

describe("town-rules.json validation and loader integration", () => {
    test("ships valid town-rules.json and passes full validateGameData", () => {
        expect(validateTownRulesData(townRules)).toEqual([]);
        expect(() => assertValidTownRulesData(townRules)).not.toThrow();
        expect(validateGameData(loadAll()).map(formatDataError)).toEqual([]);
    });

    test("GameDataLoader loads townRules", async () => {
        const readData = async (url) => {
            const name = path.basename(url, ".json");
            return { ok: true, json: async () => loadJson(name) };
        };
        const loader = await new GameDataLoader({ fetchFn: readData }).loadGameData();
        expect(loader.townRules.sizes.village.buildings.typical).toBe(10);
        expect(loader.townRules.frameBudget.maxDrawnPeopleGlobal).toBe(120);
    });

    test("rejects category shares not summing to 100 and homes below 50% in towns", () => {
        const badSum = clone(townRules);
        badSum.sizes["small-town"].categorySharesPercent.shopsAndInns = 20;
        expect(validateTownRulesData(badSum).map((e) => e.message).join(" "))
            .toMatch(/must sum to 100/);

        const lowHomes = clone(townRules);
        lowHomes.sizes["big-town"].categorySharesPercent.homes = 40;
        lowHomes.sizes["big-town"].categorySharesPercent.shopsAndInns = 30;
        expect(validateTownRulesData(lowHomes).map((e) => e.message).join(" "))
            .toMatch(/at least 50/);

        const badRange = clone(townRules);
        badRange.sizes.village.requiredCounts.faith = { min: 3, max: 1 };
        expect(validateTownRulesData(badRange).map((e) => e.message).join(" "))
            .toMatch(/min \(3\) must be at most max \(1\)/);
    });
});

describe("building allocation and ratio scaling", () => {
    test("category shares sum to 100 and building allocations sum to exact total for every size", () => {
        for (const size of TOWN_SIZES) {
            const spec = townRules.sizes[size];
            const shareSum = TOWN_CATEGORIES.reduce((s, c) => s + spec.categorySharesPercent[c], 0);
            expect(shareSum).toBe(100);

            for (const count of [spec.buildings.min, spec.buildings.typical, spec.buildings.max]) {
                const alloc = allocateBuildingsByCategory(size, count, townRules);
                const allocSum = TOWN_CATEGORIES.reduce((s, c) => s + alloc[c], 0);
                expect(allocSum).toBe(count);
                for (const c of TOWN_CATEGORIES) {
                    expect(Number.isInteger(alloc[c])).toBe(true);
                    expect(alloc[c]).toBeGreaterThanOrEqual(0);
                }
                if (size !== "major-city") {
                    expect(alloc.homes * 2).toBeGreaterThanOrEqual(count);
                } else {
                    expect(alloc.homes).toBeGreaterThanOrEqual(Math.ceil((count * 45) / 100));
                }
            }
        }
    });

    test("computeTownTargets stays within per-town and global FPS caps across all combinations", () => {
        const budget = townRules.frameBudget;
        for (const size of TOWN_SIZES) {
            const spec = townRules.sizes[size];
            for (const climate of TOWN_CLIMATES) {
                for (const era of TOWN_ERAS) {
                    for (const coastal of [false, true]) {
                        for (const quality of ["low", "medium", "high"]) {
                            const targets = computeTownTargets(
                                { size, climate, era, coastal, graphicsQuality: quality },
                                townRules
                            );
                            const scale = budget.qualityScalePercent[quality];
                            const maxP = Math.floor((Math.min(spec.population.maxDrawnPeople, budget.maxDrawnPeopleGlobal) * scale) / 100);
                            const maxV = Math.floor((Math.min(spec.vehicles1950.maxDrawnVehicles, budget.maxDrawnVehiclesGlobal) * scale) / 100);
                            const maxA = Math.floor((Math.min(spec.animals1950.maxDrawnAnimals, budget.maxDrawnAnimalsGlobal) * scale) / 100);

                            expect(targets.drawnPeople).toBeLessThanOrEqual(maxP);
                            expect(targets.vehicles.drawnVehicles).toBeLessThanOrEqual(maxV);
                            expect(targets.animals.drawnAnimals).toBeLessThanOrEqual(maxA);
                            expect(targets.storyResidents).toBeGreaterThan(0);
                            const catSum = TOWN_CATEGORIES.reduce((s, c) => s + targets.buildingsByCategory[c], 0);
                            expect(catSum).toBe(targets.buildingCount);
                        }
                    }
                }
            }
        }
    });

    test("era, climate, hour, weather, and town conditions adjust targets consistently", () => {
        const t1950 = computeTownTargets({ size: "big-town", era: "1950" }, townRules);
        const t2050 = computeTownTargets({ size: "big-town", era: "2050" }, townRules);
        expect(t2050.vehicles.totalCars).toBeGreaterThan(t1950.vehicles.totalCars);
        expect(t2050.vehicles.cartsAndTractors).toBeLessThan(t1950.vehicles.cartsAndTractors);
        expect(t2050.vehicles.buses).toBeGreaterThan(t1950.vehicles.buses);

        const desertNoon = computeTownTargets({ size: "small-town", climate: "desert", hourPhase: "noon" }, townRules);
        const tempNoon = computeTownTargets({ size: "small-town", climate: "temperate", hourPhase: "noon" }, townRules);
        const desertEve = computeTownTargets({ size: "small-town", climate: "desert", hourPhase: "evening" }, townRules);
        expect(desertNoon.outdoorPeopleStory).toBeLessThan(tempNoon.outdoorPeopleStory);
        expect(desertEve.outdoorPeopleStory).toBeGreaterThan(desertNoon.outdoorPeopleStory);
        expect(desertNoon.storyResidents).toBeGreaterThan(tempNoon.storyResidents);

        const sunny = computeTownTargets({ size: "big-town", weather: "sunny" }, townRules);
        const rain = computeTownTargets({ size: "big-town", weather: "rain" }, townRules);
        const storm = computeTownTargets({ size: "big-town", weather: "storm" }, townRules);
        expect(rain.outdoorPeopleStory).toBeLessThan(sunny.outdoorPeopleStory);
        expect(storm.outdoorPeopleStory).toBeLessThan(rain.outdoorPeopleStory);

        const hungry = computeTownTargets({ size: "big-town", condition: "hungry" }, townRules);
        expect(hungry.flags.queueAtFoodAndHall).toBe(true);
        expect(hungry.flags.openShopsPercent).toBeLessThan(100);

        const darkNight = computeTownTargets({ size: "big-town", hourPhase: "night", condition: "dark" }, townRules);
        const litNight = computeTownTargets({ size: "big-town", hourPhase: "night", condition: "normal" }, townRules);
        expect(darkNight.flags.streetLampsLit).toBe(false);
        expect(darkNight.outdoorPeopleStory).toBeLessThan(litNight.outdoorPeopleStory);

        const shotAt = computeTownTargets({ size: "big-town", condition: "shot-at" }, townRules);
        expect(shotAt.outdoorPeopleStory).toBeLessThan(t1950.outdoorPeopleStory / 5);
        expect(shotAt.vehicles.drivingCars).toBe(0);

        const abandoned = computeTownTargets({ size: "big-town", condition: "abandoned" }, townRules);
        expect(abandoned.storyResidents).toBe(0);
        expect(abandoned.outdoorPeopleStory).toBe(0);
        expect(abandoned.vehicles.drivingCars).toBe(0);
        expect(abandoned.animals.totalAnimalsStory).toBeGreaterThan(0);

        expect(TOWN_CONDITIONS).toContain("shot-at");
    });
});

describe("checkTown layout and ratio checker", () => {
    test("passes all three example town plans from docs/gameplay/", () => {
        for (const plan of [DESERT_PORT_PLAN, ALPINE_VILLAGE_PLAN, BIG_TOWN_PLAN]) {
            const result = checkTown(plan, townRules);
            expect(result.missing).toEqual([]);
            expect(result.tooMuch).toEqual([]);
            expect(result.placementViolations).toEqual([]);
            expect(result.ok).toBe(true);
        }
    });

    test("passes a valid 75-building major city", () => {
        const city = {
            size: "major-city",
            counts: {
                homes: 34,
                shopsAndInns: 17,
                workFarmsAndStores: 12,
                publicAndFaith: 7,
                daysOut: 5
            },
            roleCounts: {
                "town-hall": 1,
                church: 2,
                mosque: 1,
                waterworks: 1,
                school: 2,
                "fire-station": 2
            },
            fireStations: 2
        };
        const result = checkTown(city, townRules);
        expect(result.ok).toBe(true);
    });

    test("flags a town without homes", () => {
        const noHomes = {
            size: "small-town",
            buildings: [
                { role: "town-hall" },
                { role: "church" },
                { role: "well" },
                { role: "school" },
                { role: "shop" },
                { role: "shop" },
                { role: "shop" },
                { role: "inn" },
                { role: "farm" },
                { role: "barn" },
                { role: "warehouse" },
                { role: "warehouse" }
            ]
        };
        const result = checkTown(noHomes, townRules);
        expect(result.ok).toBe(false);
        expect(result.missing.some((m) => m.code === "missing-homes" && m.actual === 0)).toBe(true);
    });

    test.each(["village", "small-town", "big-town"])("flags four churches in a %s", (size) => {
        const town = {
            size,
            counts: {
                homes: size === "village" ? 6 : size === "small-town" ? 8 : 14,
                shopsAndInns: size === "village" ? 1 : size === "small-town" ? 2 : 5,
                workFarmsAndStores: size === "village" ? 1 : size === "small-town" ? 2 : 3,
                publicAndFaith: 4,
                daysOut: size === "big-town" ? 1 : 0
            },
            roleCounts: {
                "town-hall": 1,
                church: 4,
                well: 1,
                school: 1
            },
            fireStations: size === "big-town" ? 1 : 0
        };
        const result = checkTown(town, townRules);
        expect(result.ok).toBe(false);
        expect(result.tooMuch.some((t) => t.code === "excess-faith" && t.actual === 4)).toBe(true);
    });

    test("flags five churches in a major city and duplicate large landmarks", () => {
        const city = {
            size: "major-city",
            counts: {
                homes: 34,
                shopsAndInns: 17,
                workFarmsAndStores: 11,
                publicAndFaith: 8,
                daysOut: 5
            },
            roleCounts: {
                "town-hall": 1,
                church: 5,
                well: 1,
                school: 2,
                zoo: 2
            },
            fireStations: 2
        };
        const result = checkTown(city, townRules);
        expect(result.ok).toBe(false);
        expect(result.tooMuch.some((t) => t.code === "excess-faith" && t.actual === 5)).toBe(true);
        expect(result.tooMuch.some((t) => t.code === "duplicate-landmark" && t.roleOrCategory === "zoo")).toBe(true);
    });

    test("flags narrow main roads, dirty industry too close to homes, and upwind dirty industry", () => {
        const badPlan = clone(BIG_TOWN_PLAN);
        badPlan.streets.mainRoadWidthTiles = 2;
        const factory = badPlan.buildings.find((b) => b.id === "factory");
        factory.x = 6;
        factory.y = 6;
        const result = checkTown(badPlan, townRules);
        expect(result.ok).toBe(false);
        expect(result.placementViolations.some((v) => v.code === "narrow-main-road")).toBe(true);
        expect(result.placementViolations.some((v) => v.code === "too-close-to-forbidden")).toBe(true);
        expect(result.placementViolations.some((v) => v.code === "upwind-dirty-work")).toBe(true);
    });
});
