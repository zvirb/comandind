import {
    COMMODITY_IDS,
    MINEABLE_RESOURCE_IDS,
    ENERGY_IDS,
    RESOURCE_IDS,
    DEFAULT_TRADE_RATIO,
    createResourcePool,
    normalizeCost,
    canAfford,
    getMissingResources,
    spendResources,
    spendResourcesDetailed,
    addResource,
    addResources,
    getTradeRatio,
    tradeResources,
    burnDieselForDirtyEnergy,
    synthesizeCleanEnergy,
    getSmogTier,
    calculateGridStatus,
    requiresMineForResource,
    canPlaceMineAt,
    hasOperationalMineNear,
    createFarmState,
    upgradeFarmState,
    calculateFarmFoodYield,
    generateFarmFieldRing,
    huntWildGame,
    formatCost
} from "../resources.js";
import {
    ResourceNodeComponent,
    MineComponent,
    FarmComponent,
    WildGameComponent
} from "../../ecs/ResourceComponents.js";

describe("10-resource dieselpunk + New Energies core (EC15)", () => {
    test("exports commodities, mineables, energy types and full 10-resource list", () => {
        expect(COMMODITY_IDS).toEqual([
            "food", "concrete", "steel", "diesel", "copper", "crystal", "plastics", "helium"
        ]);
        expect(MINEABLE_RESOURCE_IDS).toEqual(["concrete", "steel", "diesel", "copper", "helium"]);
        expect(ENERGY_IDS).toEqual(["dirty-energy", "clean-energy"]);
        expect(RESOURCE_IDS).toEqual([
            "food", "concrete", "steel", "diesel", "copper", "crystal", "plastics", "helium",
            "dirty-energy", "clean-energy"
        ]);
    });

    test("createResourcePool initializes all 10 resources with non-negative integers", () => {
        const pool = createResourcePool({ food: 5.9, concrete: -2, steel: 3 });
        expect(pool).toEqual({
            food: 5,
            concrete: 0,
            steel: 3,
            diesel: 0,
            copper: 0,
            crystal: 0,
            plastics: 0,
            helium: 0,
            "dirty-energy": 0,
            "clean-energy": 0
        });
    });

    test("normalizeCost handles objects and legacy numeric costs (mapped to crystal)", () => {
        expect(normalizeCost({ food: 2, copper: 1 }).copper).toBe(1);
        expect(normalizeCost(150).crystal).toBe(150);
        expect(normalizeCost(null).food).toBe(0);
    });

    test("clean-energy substitutes for dirty-energy, never vice versa", () => {
        const cleanHeavy = createResourcePool({ steel: 5, "dirty-energy": 1, "clean-energy": 3 });
        expect(canAfford(cleanHeavy, { steel: 5, "dirty-energy": 3, "clean-energy": 1 })).toBe(true);
        expect(getMissingResources(cleanHeavy, { steel: 5, "dirty-energy": 3, "clean-energy": 1 })["dirty-energy"]).toBe(0);

        const spend = spendResourcesDetailed(cleanHeavy, { steel: 5, "dirty-energy": 3, "clean-energy": 1 });
        expect(spend).toEqual({ ok: true, dirtySpent: 1, cleanSpent: 3 });
        expect(cleanHeavy["dirty-energy"]).toBe(0);
        expect(cleanHeavy["clean-energy"]).toBe(0);

        const dirtyHeavy = createResourcePool({ steel: 5, "dirty-energy": 10, "clean-energy": 0 });
        expect(canAfford(dirtyHeavy, { steel: 5, "clean-energy": 1 })).toBe(false);
        expect(getMissingResources(dirtyHeavy, { steel: 5, "clean-energy": 1 })["clean-energy"]).toBe(1);
        expect(spendResources(dirtyHeavy, { steel: 5, "clean-energy": 1 })).toBe(false);
        expect(dirtyHeavy.steel).toBe(5);
    });

    test("addResource and addResources clamp at zero and reject unknown types", () => {
        const pool = createResourcePool({ food: 2 });
        expect(addResource(pool, "crystal", 5)).toBe(5);
        expect(addResource(pool, "food", -10)).toBe(0);
        expect(() => addResource(pool, "uranium", 1)).toThrow("Unknown resource type");
        addResources(pool, { concrete: 3, copper: 2 });
        expect(pool.concrete).toBe(3);
        expect(pool.copper).toBe(2);
    });

    test("trade ratios and Catan depot trading work as expected", () => {
        expect(DEFAULT_TRADE_RATIO).toBe(4);
        expect(getTradeRatio()).toBe(4);
        expect(getTradeRatio({ hasRefinery: true })).toBe(3);
        expect(getTradeRatio({ hasRefinery: true, hasTradeDepot: true })).toBe(2);

        const pool = createResourcePool({ concrete: 7, steel: 1 });
        expect(tradeResources(pool, "concrete", "steel", 4)).toBe(true);
        expect(pool.concrete).toBe(3);
        expect(pool.steel).toBe(2);
        expect(tradeResources(pool, "concrete", "steel", 4)).toBe(false);
        expect(tradeResources(pool, "concrete", "copper", 3)).toBe(true);
        expect(pool.copper).toBe(1);
        expect(() => tradeResources(pool, "steel", "steel")).toThrow("Cannot trade steel for itself");
    });

    test("burning diesel adds dirty-energy & pollution; synthesizing clean-energy scrubs pollution", () => {
        const pool = createResourcePool({ diesel: 2, copper: 1, crystal: 1 });
        expect(burnDieselForDirtyEnergy(pool)).toEqual({ ok: true, pollutionDelta: 3 });
        expect(pool.diesel).toBe(0);
        expect(pool["dirty-energy"]).toBe(3);

        expect(synthesizeCleanEnergy(pool)).toEqual({ ok: true, pollutionDelta: -2 });
        expect(pool.copper).toBe(0);
        expect(pool.crystal).toBe(0);
        expect(pool["clean-energy"]).toBe(3);
    });

    test("smog tiers and grid crisis throttling / clean grid bonus", () => {
        expect(getSmogTier(0).id).toBe("clean-skies");
        expect(getSmogTier(40).id).toBe("industrial-haze");
        expect(getSmogTier(70).id).toBe("acid-smog");
        expect(getSmogTier(95).id).toBe("blackout-crisis");

        const clean = calculateGridStatus({ dirtySupply: 20, cleanSupply: 80, demand: 80, cleanDemand: 20, pollution: 10 });
        expect(clean.cleanGridBonus).toBe(true);
        expect(clean.productionSpeedMultiplier).toBeCloseTo(1.1);

        const crisis = calculateGridStatus({ dirtySupply: 100, cleanSupply: 0, demand: 90, cleanDemand: 0, pollution: 90 });
        expect(crisis.effectiveDirtySupply).toBe(60);
        expect(crisis.lowPower).toBe(true);
        expect(crisis.productionSpeedMultiplier).toBeCloseTo(60 / 90);
    });

    test("formatCost formats non-zero entries in canonical order", () => {
        expect(formatCost({ food: 2, steel: 4, plastics: 3, helium: 1, "clean-energy": 1 }))
            .toBe("2 Food, 4 Steel, 3 Plastics, 1 Helium, 1 Clean Energy");
        expect(formatCost({})).toBe("Free");
    });
});

describe("on-site mines near resource deposits", () => {
    test("metals, concrete, diesel and helium require a mine/rig; crystal, food and plastics do not", () => {
        expect(requiresMineForResource("steel")).toBe(true);
        expect(requiresMineForResource("copper")).toBe(true);
        expect(requiresMineForResource("concrete")).toBe(true);
        expect(requiresMineForResource("diesel")).toBe(true);
        expect(requiresMineForResource("helium")).toBe(true);
        expect(requiresMineForResource("crystal")).toBe(false);
        expect(requiresMineForResource("food")).toBe(false);
        expect(requiresMineForResource("plastics")).toBe(false);
    });

    test("canPlaceMineAt and hasOperationalMineNear enforce proximity", () => {
        const deposits = [{ x: 100, y: 100, resourceType: "steel", depleted: false }];
        expect(canPlaceMineAt({ x: 140, y: 100 }, deposits, { tileSize: 24, maxRadiusTiles: 3 })).toBe(true);
        expect(canPlaceMineAt({ x: 250, y: 100 }, deposits, { tileSize: 24, maxRadiusTiles: 3 })).toBe(false);

        const mines = [{ x: 130, y: 100, operational: true, faction: "factionA", miningRadiusTiles: 3 }];
        expect(hasOperationalMineNear(deposits[0], mines, { faction: "factionA", tileSize: 24 })).toBe(true);
        expect(hasOperationalMineNear(deposits[0], mines, { faction: "factionB", tileSize: 24 })).toBe(false);

        mines[0].operational = false;
        expect(hasOperationalMineNear(deposits[0], mines, { faction: "factionA", tileSize: 24 })).toBe(false);
    });

    test("ResourceNodeComponent blocks mining until MineComponent establishes it", () => {
        const node = new ResourceNodeComponent("copper", 100, 10);
        expect(node.requiresMine).toBe(true);
        expect(node.canHarvest()).toBe(false);
        expect(node.harvest(10)).toBe(0);

        const mine = new MineComponent(3);
        mine.linkNearbyNodes({ x: 50, y: 50 }, [{ id: "n1", x: 70, y: 50, node }], 24);
        expect(node.canHarvest()).toBe(true);
        expect(node.harvest(10)).toBe(10);
        expect(node.currentAmount).toBe(90);

        mine.operational = false;
        mine.linkNearbyNodes({ x: 50, y: 50 }, [{ id: "n1", x: 70, y: 50, node }], 24);
        expect(node.canHarvest()).toBe(false);
        expect(node.harvest(10)).toBe(0);
    });
});

describe("farms, grain fields, livestock upgrades and hunting", () => {
    test("farms progress from grain fields -> green pastures/livestock -> cattle ranch", () => {
        const farm = createFarmState(10, 10);
        expect(farm.tier).toBe(1);
        expect(farm.fieldType).toBe("grain-field");
        expect(farm.livestock).toEqual([]);
        expect(farm.fields.every((f) => f.fieldType === "grain-field" && f.animalType === null)).toBe(true);

        const pool = createResourcePool({ food: 20, concrete: 20, steel: 20, copper: 10, "clean-energy": 10 });
        expect(upgradeFarmState(farm, pool).ok).toBe(true);
        expect(farm.tier).toBe(2);
        expect(farm.fieldType).toBe("green-pasture");
        expect(farm.livestock).toEqual(["sheep", "pigs", "poultry"]);
        expect(farm.fields.some((f) => f.fieldType === "green-pasture" && f.animalType === "sheep")).toBe(true);

        expect(upgradeFarmState(farm, pool).ok).toBe(true);
        expect(farm.tier).toBe(3);
        expect(farm.fieldType).toBe("cattle-pasture");
        expect(farm.livestock).toContain("cattle");
        expect(farm.fields.some((f) => f.fieldType === "cattle-pasture" && f.animalType === "cattle")).toBe(true);

        expect(upgradeFarmState(farm, pool)).toEqual({ ok: false, reason: "max-tier" });
    });

    test("FarmComponent and smog yield blight", () => {
        const farmComp = new FarmComponent(0, 0);
        expect(farmComp.harvestFood(0)).toBe(4);
        expect(farmComp.harvestFood(90)).toBe(2);

        const fields = generateFarmFieldRing(0, 0, 1, 3, 3);
        expect(fields.length).toBeGreaterThan(0);
    });

    test("WildGameComponent supports hunting until depleted", () => {
        const herd = { species: "deer", amount: 8, depleted: false };
        expect(huntWildGame(herd, { maxTake: 5 })).toBe(5);
        expect(herd.amount).toBe(3);
        expect(huntWildGame(herd, { maxTake: 5 })).toBe(3);
        expect(herd.depleted).toBe(true);
        expect(huntWildGame(herd, { maxTake: 5 })).toBe(0);

        const comp = new WildGameComponent("bison", 12);
        expect(comp.hunt(1, 4)).toBe(4);
        expect(comp.amount).toBe(8);
    });
});
