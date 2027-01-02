/**
 * @jest-environment node
 */
import { World } from "../../World.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { WreckComponent } from "../../combat/UnitDeathSystem.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { WreckSalvageSystem, DEFAULT_WRECK_SALVAGE_RULES, computeWreckMetals } from "../WreckSalvageSystem.js";

const TILE = 48;

const UNIT_DEFS = {
    "main-tank": { id: "main-tank", class: "vehicle", costs: { food: 4, concrete: 0, steel: 20, copper: 8 } },
    "recovery-tank": { id: "recovery-tank", class: "vehicle", costs: { steel: 12, copper: 4 } },
    "salvage-mechanic": { id: "salvage-mechanic", class: "infantry", costs: { food: 2, steel: 2 } },
    "survey-engineer": { id: "survey-engineer", class: "infantry", costs: { food: 2, steel: 2 } }
};

function addWreck(world, tx, ty, faction, unitType = "main-tank", salvageValue = 7) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new WreckComponent({ unitType, faction, playerId: faction, salvageValue }));
    world.refreshEntity(e);
    return e;
}

function addUnit(world, unitType, tx, ty, faction) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new UnitComponent(unitType, faction, 100));
    world.refreshEntity(e);
    return e;
}

function addBuilding(world, buildingType, tx, ty, faction) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new BuildingComponent(buildingType, faction, TILE, TILE));
    world.refreshEntity(e);
    return e;
}

describe("EC10 battlefield wrecks, salvage, towing and assay recovery", () => {
    test("NALF Salvage Mechanic strips wrecks within <= 25% metal cap and Breaker's Yard recycles vehicles", () => {
        const match = createMatchState({ startingResources: { food: 100, concrete: 100, steel: 100, copper: 50 } });
        const world = new World();
        const sys = new WreckSalvageSystem(world, { match, tileSize: TILE, unitDefs: UNIT_DEFS });
        world.addSystem(sys);

        const wreck = addWreck(world, 4, 4, "factionA", "main-tank", 7);
        const metals = computeWreckMetals(wreck.getComponent(WreckComponent), UNIT_DEFS);
        expect(metals.steel + metals.copper).toBe(7); // <= 25% of 28

        const mech = addUnit(world, "salvage-mechanic", 5, 4, "factionB");
        world.update(DEFAULT_WRECK_SALVAGE_RULES.stripDurationMs / 1000);
        expect(wreck.active).toBe(false);
        expect(getFactionResources(match, "factionB").steel).toBe(100 + metals.steel);
        expect(getFactionResources(match, "factionB").copper).toBe(50 + metals.copper);
        expect(sys.consumeScrapCredits("factionB", 5)).toBe(5);
        expect(sys.getScrapCredits("factionB")).toBe(2);
        expect(mech.active).toBe(true);

        const yard = addBuilding(world, "scrapyard", 10, 10, "factionB");
        const captured = addUnit(world, "main-tank", 11, 10, "factionA");
        const recycled = sys.recycleVehicleAtScrapyard(captured, yard);
        expect(recycled).toEqual({ steel: 8, copper: 3 });
        expect(captured.active).toBe(false);
    });

    test("UNCC Recovery Tank tows a friendly wreck and rebuilds it at a Field Workshop for 45% cost", () => {
        const match = createMatchState({ startingResources: { food: 100, concrete: 100, steel: 100, copper: 50 } });
        const rebuilt = [];
        const world = new World();
        const sys = new WreckSalvageSystem(world, {
            match,
            tileSize: TILE,
            unitDefs: UNIT_DEFS,
            onRebuildUnit: (info) => { rebuilt.push(info); return info; }
        });
        world.addSystem(sys);

        const wreck = addWreck(world, 2, 2, "factionA", "main-tank", 7);
        const tank = addUnit(world, "recovery-tank", 2, 3, "factionA");
        const workshop = addBuilding(world, "repair", 10, 10, "factionA");

        expect(sys.attachTow(tank, wreck)).toBe(true);
        expect(sys.getTowSpeedMultiplier(tank)).toBe(DEFAULT_WRECK_SALVAGE_RULES.towSpeedMultiplier);

        // Move Recovery Tank to the workshop; towed wreck follows.
        tank.getComponent(TransformComponent).x = 10.5 * TILE;
        tank.getComponent(TransformComponent).y = 11 * TILE;
        world.update(0.1);
        expect(wreck.getComponent(TransformComponent).x).toBe(10.5 * TILE);

        const result = sys.rebuildTowedWreck(tank, workshop);
        expect(result).not.toBeNull();
        expect(rebuilt).toHaveLength(1);
        expect(rebuilt[0].unitType).toBe("main-tank");
        expect(wreck.active).toBe(false);
        expect(sys.getTowSpeedMultiplier(tank)).toBe(1);
        expect(getFactionResources(match, "factionA").steel).toBe(100 - Math.ceil(20 * 0.45));
    });

    test("GEC Survey Engineer samples a wreck once and delivers assay research credit", () => {
        const delivered = [];
        const world = new World();
        const sys = new WreckSalvageSystem(world, {
            tileSize: TILE,
            unitDefs: UNIT_DEFS,
            onAssayDelivered: (e) => delivered.push(e)
        });
        world.addSystem(sys);

        const wreck = addWreck(world, 3, 3, "factionB", "main-tank", 7);
        const eng = addUnit(world, "survey-engineer", 4, 3, "factionC");
        const bay = addBuilding(world, "calibration-bay", 9, 9, "factionC");

        world.update(DEFAULT_WRECK_SALVAGE_RULES.sampleDurationMs / 1000);
        expect(sys.completeSample(eng, wreck)).toBeNull(); // once per side

        eng.getComponent(TransformComponent).x = 9.5 * TILE;
        eng.getComponent(TransformComponent).y = 10 * TILE;
        const res = sys.deliverAssaySample(eng, bay);
        expect(res.bonusMs).toBe(DEFAULT_WRECK_SALVAGE_RULES.assayResearchBonusMs);
        expect(sys.getAssayResearchCreditMs("factionC")).toBe(DEFAULT_WRECK_SALVAGE_RULES.assayResearchBonusMs);
        expect(delivered).toHaveLength(1);
    });
});
