/**
 * Tests for EC05: Power grid dirty/clean split, clean-energy requirements,
 * low-power production slowdown, and disabled defences (Q16).
 */

import fs from "node:fs";
import path from "node:path";
import { BuildingComponent } from "../../Component.js";
import { World } from "../../World.js";
import { ProductionQueue } from "../../building/ProductionQueue.js";
import { createMatchState } from "../../../game/matchState.js";
import {
    CLEAN_POWER_REQUIRED_MESSAGE,
    LOW_POWER_MIN_PRODUCTION_MULTIPLIER,
    POWER_STATES,
    computeFactionPowerGrid,
    getDisabledBuildings,
    isBuildingOnline
} from "../PowerGrid.js";

const BUILDINGS = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/buildings.json"), "utf8")
);

function addBuilding(world, faction, buildingType, { constructing = false } = {}) {
    const e = world.createEntity();
    const comp = new BuildingComponent(buildingType, faction);
    comp.constructing = constructing;
    e.addComponent(comp);
    return e;
}

describe("PowerGrid (EC05, Q16)", () => {
    test("splits dirty and clean power, and feeds clean surplus into dirty demand", () => {
        const world = new World();
        addBuilding(world, "factionA", "power"); // +100 dirty
        addBuilding(world, "factionA", "power-adv"); // +200 clean
        addBuilding(world, "factionA", "refinery"); // -40 dirty
        addBuilding(world, "factionA", "factory"); // -30 dirty
        addBuilding(world, "factionA", "radar"); // -40 clean
        // Constructing and enemy buildings must be ignored.
        addBuilding(world, "factionA", "superweapon", { constructing: true });
        addBuilding(world, "factionB", "superweapon");

        const grid = computeFactionPowerGrid(world, "factionA", BUILDINGS);
        expect(grid.dirtyProduced).toBe(100);
        expect(grid.cleanProduced).toBe(200);
        expect(grid.totalProduced).toBe(300);
        expect(grid.dirtyConsumed).toBe(70);
        expect(grid.cleanConsumed).toBe(40);
        expect(grid.cleanSurplus).toBe(160);
        expect(grid.cleanShortfall).toBe(0);
        expect(grid.lowPower).toBe(false);
        expect(grid.state).toBe(POWER_STATES.NORMAL);
        expect(grid.productionSpeedMultiplier).toBe(1);
    });

    test("reports clean-energy-required message even with huge dirty power surplus", () => {
        const world = new World();
        addBuilding(world, "factionA", "power"); // +100 dirty
        addBuilding(world, "factionA", "power"); // +100 dirty
        addBuilding(world, "factionA", "radar"); // -40 clean
        addBuilding(world, "factionA", "aa-site"); // -20 clean (defence)

        const grid = computeFactionPowerGrid(world, "factionA", BUILDINGS);
        expect(grid.totalProduced).toBe(200);
        expect(grid.totalConsumed).toBe(60);
        expect(grid.cleanShortfall).toBe(40 + 20);
        expect(grid.lowPower).toBe(true);

        const radarStatus = isBuildingOnline(BUILDINGS.radar, grid);
        expect(radarStatus.online).toBe(false);
        expect(radarStatus.reason).toBe("clean-energy-required");
        expect(radarStatus.message).toBe(CLEAN_POWER_REQUIRED_MESSAGE);

        const disabled = getDisabledBuildings(world, "factionA", BUILDINGS, grid);
        expect(disabled.map((d) => d.buildingType).sort()).toEqual(["aa-site", "radar"]);

        // Adding an Advanced Power Plant brings both back online.
        addBuilding(world, "factionA", "power-adv");
        const recovered = computeFactionPowerGrid(world, "factionA", BUILDINGS);
        expect(recovered.cleanShortfall).toBe(0);
        expect(recovered.lowPower).toBe(false);
        expect(getDisabledBuildings(world, "factionA", BUILDINGS, recovered)).toHaveLength(0);
    });

    test("slows production and disables powered defences on low power", () => {
        const world = new World();
        addBuilding(world, "factionA", "barracks"); // -20
        addBuilding(world, "factionA", "factory"); // -30
        addBuilding(world, "factionA", "refinery"); // -40
        addBuilding(world, "factionA", "turret"); // -20 (defence)

        const critical = computeFactionPowerGrid(world, "factionA", BUILDINGS);
        expect(critical.state).toBe(POWER_STATES.CRITICAL);
        expect(critical.productionSpeedMultiplier).toBe(LOW_POWER_MIN_PRODUCTION_MULTIPLIER);
        expect(isBuildingOnline(BUILDINGS.turret, critical).reason).toBe("low-power");
        expect(isBuildingOnline(BUILDINGS.barracks, critical).online).toBe(true);

        // Integrates cleanly with ProductionQueue
        const match = createMatchState({ startingResources: { food: 100, steel: 100 } });
        const queue = new ProductionQueue({ faction: "factionA", producerType: "barracks" });
        queue.enqueue({ itemId: "rifle", category: "unit", costs: { food: 2, steel: 1 }, buildTimeMs: 4000 });
        queue.update(4000 * critical.productionSpeedMultiplier, match, 1);
        expect(queue.getStatus().active.progress).toBeCloseTo(0.25, 3);
    });
});
