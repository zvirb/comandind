import fs from "fs";
import path from "path";
import { buildOptions, currentTier, missingBuildings, nextTierResearch, ownedBuildings, unlockedResources } from "../techTree.js";
import { formatDataError, validateGameData } from "../../../data/dataValidation.js";
import { DATA_FILES, RESOURCE_IDS, normalizeDefinitions } from "../../../data/gameData.js";
import { canAfford, createResourcePool, spendResources } from "../../../game/resources.js";
import { BuildingComponent } from "../../Component.js";
import { World } from "../../World.js";

const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) =>
    [name, JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"))]));

const { units: rawUnits, buildings: rawBuildings, rules } = loadAll();
const units = normalizeDefinitions(rawUnits);
const buildings = normalizeDefinitions(rawBuildings);
const { techTiers, resources } = rules;
const items = [...units.values(), ...buildings.values()];

describe("tiers", () => {
    test("stay at tier 1 until researched, and climb only once buildings and research are present", () => {
        const owned = new Set(["hq"]);
        const unresearchedClimb = ["refinery", "factory", "radar", "tech", "repair"].map((id) => currentTier(techTiers, owned.add(id)));
        expect(unresearchedClimb).toEqual([1, 1, 1, 1, 1]);

        const researchedOwned = new Set(["hq"]);
        const allResearched = new Set([1, 2, 3, 4]);
        const climb = ["refinery", "factory", "radar", "tech", "repair"].map((id) => currentTier(techTiers, researchedOwned.add(id), allResearched));
        expect(climb).toEqual([1, 2, 3, 3, 4]);
    });

    test("a later tier's building does not skip the tiers before it", () => {
        expect(currentTier(techTiers, new Set(["radar", "tech", "repair"]), new Set([1, 2, 3, 4]))).toBe(1);
    });

    test("losing a building closes the tier it opened even after research", () => {
        const owned = new Set(["refinery", "factory", "radar"]);
        owned.delete("factory");
        expect(currentTier(techTiers, owned, new Set([1, 2, 3, 4]))).toBe(1);
    });
});

describe("build options", () => {
    test("name what is missing, first the tier's buildings and then the item's own", () => {
        expect(missingBuildings(units.get("artillery"), techTiers, new Set(["refinery"]))).toEqual(["factory", "radar", "tech"]);
    });

    test("with only an HQ, the power plant can be built and the tank needs buildings and tier 2 research", () => {
        const options = buildOptions(items, techTiers, new Set(["hq"]));
        const of = (id) => options.find((option) => option.id === id);
        expect(of("power")).toEqual({ id: "power", tier: 1, unlocked: true, missing: [], missingTier: null });
        expect(of("main-tank")).toEqual({ id: "main-tank", tier: 2, unlocked: false, missing: ["refinery", "factory"], missingTier: 2 });
    });

    test("with prerequisite buildings standing but no research, build options report missingTier", () => {
        const options = buildOptions(items, techTiers, new Set(["hq", "refinery", "factory"]));
        const tank = options.find((option) => option.id === "main-tank");
        expect(tank).toEqual({ id: "main-tank", tier: 2, unlocked: false, missing: [], missingTier: 2 });
    });

    test("only a faction's own finished buildings count", () => {
        const world = new World();
        const add = (type, faction, constructing = false) => {
            const building = new BuildingComponent(type, faction);
            building.constructing = constructing;
            world.createEntity().addComponent(building);
        };
        add("hq", "factionA");
        add("power", "factionA", true);
        add("refinery", "factionB");
        world.createEntity();
        expect([...ownedBuildings(world.entities, "factionA")]).toEqual(["hq"]);
    });
});

describe("resources by tier (Q59, Q69, Q71)", () => {
    const FIRST = ["food", "concrete", "steel", "dirty-energy"];
    const TIER2 = [...FIRST, "diesel", "copper", "crystal", "clean-energy"];

    test("tier 1 has four resources, tier 2 has eight, tier 3 has all ten", () => {
        expect(unlockedResources(resources, 1).sort()).toEqual([...FIRST].sort());
        expect(unlockedResources(resources, 2).sort()).toEqual([...TIER2].sort());
        expect(unlockedResources(resources, 3).sort()).toEqual([...RESOURCE_IDS].sort());
    });

    test("starting resources match EC59 bootstrap (65 concrete, 75 steel, 35 food, 16 dirty-energy)", () => {
        expect(rules.startingResources).toEqual({
            food: 35,
            concrete: 65,
            steel: 75,
            diesel: 0,
            copper: 0,
            crystal: 0,
            plastics: 0,
            helium: 0,
            "dirty-energy": 16,
            "clean-energy": 0
        });
    });

    test("no tier 1 item costs a resource that is still locked", () => {
        const tier1 = items.filter((item) => item.tier === 1);
        expect(tier1.length).toBeGreaterThan(10);
        for (const { id, costs } of tier1) {
            const used = Object.keys(costs).filter((resource) => costs[resource] > 0);
            expect([id, used.filter((resource) => !FIRST.includes(resource))]).toEqual([id, []]);
        }
    });

    test("the starting stockpile holds only tier 1 resources", () => {
        const held = Object.keys(rules.startingResources).filter((id) => rules.startingResources[id] > 0);
        expect(held.sort()).toEqual([...FIRST].sort());
    });

    test("data with a locked resource in a cost is refused at load", () => {
        const raw = loadAll();
        raw.units.rifle.costs.crystal = 1;
        expect(validateGameData(raw).map(formatDataError)).toEqual([
            "units.json: rifle.costs.crystal uses a resource from tier 2, but the item is tier 1"
        ]);
    });

    test("tier research costing a resource from that tier or higher is refused at load", () => {
        const raw = loadAll();
        raw.rules.techTiers["2"].costs.crystal = 5;
        expect(validateGameData(raw).map(formatDataError)).toEqual([
            "rules.json: techTiers.2.costs.crystal uses a resource from tier 2, but researching tier 2 can only spend resources from tier 1 or lower"
        ]);
    });
});

describe("the shipped tech tree", () => {
    test("every item can be reached from an HQ by building and researching each tier in order", () => {
        const owned = new Set(["hq"]);
        const researched = new Set([1]);
        const reached = new Map();
        for (let grew = true; grew;) {
            grew = false;
            const next = nextTierResearch(techTiers, owned, researched);
            if (next?.canStart) {
                researched.add(next.tier);
                grew = true;
            }
            for (const { id, unlocked, tier } of buildOptions(items, techTiers, owned, researched)) {
                if (!unlocked || reached.has(id)) continue;
                expect(tier).toBeLessThanOrEqual(currentTier(techTiers, owned, researched));
                reached.set(id, tier);
                if (buildings.has(id)) owned.add(id);
                grew = true;
            }
        }
        expect([...reached.keys()].sort()).toEqual(items.map(({ id }) => id).sort());
    });

    test("the starting stockpile pays for the way to tier 2", () => {
        const pool = createResourcePool(rules.startingResources);
        for (const id of ["power", "barracks", "refinery", "factory"]) {
            const { costs } = buildings.get(id);
            expect([id, canAfford(pool, costs)]).toEqual([id, true]);
            spendResources(pool, costs);
        }
    });
});
