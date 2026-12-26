/**
 * Tests for FW01: Per-player visibility grid with tile-crossing reference counting.
 */

import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { VISIBILITY_STATE, VisibilityGrid } from "../VisibilityGrid.js";

describe("VisibilityGrid (FW01)", () => {
    test("tracks unexplored -> visible -> explored without ever reverting to unexplored", () => {
        const grid = new VisibilityGrid(32, 32);
        expect(grid.getTileState("factionA", 5, 5)).toBe(VISIBILITY_STATE.UNEXPLORED);

        grid.addSource(1, "factionA", 5, 5, 3);
        expect(grid.getTileState("factionA", 5, 5)).toBe(VISIBILITY_STATE.VISIBLE);
        expect(grid.getRefCount("factionA", 5, 5)).toBe(1);
        expect(grid.getTileState("factionB", 5, 5)).toBe(VISIBILITY_STATE.UNEXPLORED);

        // Move far away -> previous tile becomes EXPLORED (grey fog), new tile is VISIBLE
        grid.updateSource(1, 20, 20);
        expect(grid.getTileState("factionA", 5, 5)).toBe(VISIBILITY_STATE.EXPLORED);
        expect(grid.getRefCount("factionA", 5, 5)).toBe(0);
        expect(grid.getTileState("factionA", 20, 20)).toBe(VISIBILITY_STATE.VISIBLE);
    });

    test("reference-counts overlapping sources cleanly without underflow", () => {
        const grid = new VisibilityGrid(24, 24);
        grid.addSource(1, "factionA", 10, 10, 4);
        grid.addSource(2, "factionA", 12, 10, 4);
        expect(grid.getRefCount("factionA", 11, 10)).toBe(2);

        grid.removeSource(1);
        expect(grid.getRefCount("factionA", 11, 10)).toBe(1);
        expect(grid.isTileVisible("factionA", 11, 10)).toBe(true);

        grid.removeSource(2);
        expect(grid.getRefCount("factionA", 11, 10)).toBe(0);
        expect(grid.getTileState("factionA", 11, 10)).toBe(VISIBILITY_STATE.EXPLORED);

        // Removing again is a safe no-op
        expect(grid.removeSource(2)).toBe(false);
        expect(grid.getRefCount("factionA", 11, 10)).toBe(0);
    });

    test("no-ops when staying in the same tile and leaves zero drift after 200 steps", () => {
        const grid = new VisibilityGrid(40, 40);
        grid.addSource(1, "factionA", 5, 5, 4);
        const layer = grid.getPlayerLayer("factionA");
        const v0 = layer.version;

        expect(grid.updateSource(1, 5, 5)).toBe(false);
        expect(layer.version).toBe(v0);

        for (let i = 0; i < 200; i++) {
            const x = 5 + (i % 25);
            const y = 5 + Math.floor((i % 50) / 10);
            grid.updateSource(1, x, y);
        }
        grid.removeSource(1);
        expect(layer.refCounts.every((c) => c === 0)).toBe(true);
    });

    test("supports allied team vision and syncEntities with ECS World", () => {
        const world = new World();
        const unit = world.createEntity();
        unit.addComponent(new TransformComponent(5 * 48 + 10, 5 * 48 + 12));
        unit.addComponent(new UnitComponent("scout", "factionA"));
        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(20 * 48, 20 * 48));
        hq.addComponent(new BuildingComponent("hq", "factionC"));

        const grid = new VisibilityGrid(32, 32);
        expect(grid.syncEntities(world, { tileSize: 48 })).toBe(2);
        // Sub-tile jitter does not trigger updates
        unit.getComponent(TransformComponent).x = 5 * 48 + 30;
        expect(grid.syncEntities(world, { tileSize: 48 })).toBe(0);

        expect(grid.isVisibleToTeam(["factionA", "factionC"], 5, 5)).toBe(true);
        expect(grid.isVisibleToTeam(["factionA", "factionC"], 20, 20)).toBe(true);
        expect(grid.isVisibleToTeam(["factionB"], 5, 5)).toBe(false);

        // Destroying unit removes its sight source cleanly
        world.removeEntity(unit);
        world.cleanupEntities();
        expect(grid.syncEntities(world, { tileSize: 48 })).toBe(1);
        expect(grid.isTileVisible("factionA", 5, 5)).toBe(false);
        expect(grid.isTileExplored("factionA", 5, 5)).toBe(true);
    });

    test("resizes with shift and round-trips through serialize/deserialize", () => {
        const grid = new VisibilityGrid(16, 16);
        grid.addSource(1, "factionA", 4, 4, 2);
        grid.resize(32, 32, 8, 8);
        expect(grid.isTileVisible("factionA", 12, 12)).toBe(true);
        expect(grid.isTileVisible("factionA", 4, 4)).toBe(false);

        const copy = VisibilityGrid.deserialize(grid.serialize());
        expect(copy.isTileVisible("factionA", 12, 12)).toBe(true);
        copy.removeSource(1);
        expect(copy.getRefCount("factionA", 12, 12)).toBe(0);
    });

    test("handles 100 moving units across a 256x256 map quickly", () => {
        const grid = new VisibilityGrid(256, 256);
        for (let i = 0; i < 100; i++) {
            grid.addSource(i, "factionA", 10 + (i % 10) * 15, 10 + Math.floor(i / 10) * 15, 6);
        }
        for (let step = 1; step <= 20; step++) {
            for (let i = 0; i < 100; i++) {
                grid.updateSource(i, 10 + (i % 10) * 15 + step, 10 + Math.floor(i / 10) * 15);
            }
        }
        for (let i = 0; i < 100; i++) {
            grid.removeSource(i);
        }
        expect(grid.getPlayerLayer("factionA").refCounts.every((c) => c === 0)).toBe(true);
    });
});
