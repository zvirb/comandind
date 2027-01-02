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

    test("ground known from a photo is explored, not in sight, and only for the one who has it (UI100)", () => {
        const grid = new VisibilityGrid(20, 20);
        const layer = grid.getPlayerLayer("factionA");
        layer.explore(1, 10, 3);
        expect([layer.isExplored(0, 10), layer.isExplored(4, 10), layer.isExplored(5, 10)]).toEqual([true, true, false]);
        expect(layer.isExplored(19, 9)).toBe(false); // nothing wraps round the edge
        expect(layer.isVisible(1, 10)).toBe(false);
        expect(grid.getPlayerLayer("factionB").isExplored(1, 10)).toBe(false);
    });
});

import { MovementComponent } from "../../ecs/Component.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../map/TileMap.js";

describe("VisibilityGrid elevation & cliff occlusion (C16)", () => {
    test("low-ground scout is occluded by cliff plateau and ridge while ramp stays open", () => {
        const map = new TileMap({ width: 24, height: 24, tileSize: 48 });
        // Elevated plateau across x >= 10, y in [4..16], with a ramp opening at (10, 10)
        for (let y = 4; y <= 16; y++) {
            for (let x = 10; x <= 14; x++) {
                map.setElevation(x, y, 1);
            }
        }
        map.setFlag(10, 10, TILE_FLAGS.RAMP);

        const grid = new VisibilityGrid(24, 24, { tileMap: map });
        grid.addSource(1, "factionA", 8, 6, 5);

        // Flat low-ground tiles stay visible
        expect(grid.isTileVisible("factionA", 9, 6)).toBe(true);
        // Cliff plateau edge and far side are occluded from low ground
        expect(grid.isTileVisible("factionA", 10, 6)).toBe(false);
        expect(grid.isTileVisible("factionA", 12, 6)).toBe(false);

        // Moving south aligned with the ramp opens sight up into the ramp tile
        grid.updateSource(1, 8, 10);
        expect(grid.isTileVisible("factionA", 10, 10)).toBe(true);

        // Solid TERRAIN.CLIFF ridge blocks low-ground sight even at raw elevation 0
        map.setTerrain(6, 10, TERRAIN.CLIFF);
        grid.updateSource(1, 4, 10);
        expect(grid.isTileVisible("factionA", 5, 10)).toBe(true);
        expect(grid.isTileVisible("factionA", 6, 10)).toBe(false);
        expect(grid.isTileVisible("factionA", 7, 10)).toBe(false);

        // Removing source leaves zero drift everywhere
        grid.removeSource(1);
        expect(grid.getPlayerLayer("factionA").refCounts.every((c) => c === 0)).toBe(true);
    });

    test("aircraft, rangefinder balloon, and high-ground friendly units spot over cliffs", () => {
        const map = new TileMap({ width: 24, height: 24, tileSize: 48 });
        for (let y = 4; y <= 16; y++) {
            for (let x = 10; x <= 14; x++) {
                map.setElevation(x, y, 1);
            }
        }

        const world = new World();
        const T = 48;
        const makeUnit = (type, faction, tx, ty, mc = "tracked") => {
            const e = world.createEntity();
            e.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
            e.addComponent(new UnitComponent(type, faction));
            const mv = new MovementComponent();
            mv.movementClass = mc;
            e.addComponent(mv);
            return world.refreshEntity(e);
        };

        const grid = new VisibilityGrid(24, 24, { tileMap: map });
        // Low-ground scout alone cannot see atop (12, 8)
        makeUnit("scout", "factionA", 8, 8);
        grid.syncEntities(world, { tileSize: T, defaultUnitSight: 5 });
        expect(grid.isTileVisible("factionA", 12, 8)).toBe(false);

        // Aircraft sees cleanly over the cliff
        const air = makeUnit("air", "factionA", 8, 8, "air");
        grid.syncEntities(world, { tileSize: T, defaultUnitSight: 5 });
        expect(grid.isTileVisible("factionA", 12, 8)).toBe(true);
        world.removeEntity(air);
        world.cleanupEntities();
        grid.syncEntities(world, { tileSize: T, defaultUnitSight: 5 });
        expect(grid.isTileVisible("factionA", 12, 8)).toBe(false);

        // Tethered Rangefinder Balloon anchored on low ground sees over the cliff
        const balloon = world.createEntity();
        balloon.addComponent(new TransformComponent(8.5 * T, 8.5 * T));
        balloon.addComponent(new BuildingComponent("rangefinder-balloon", "factionA"));
        world.refreshEntity(balloon);
        grid.syncEntities(world, { tileSize: T, defaultUnitSight: 5, defaultBuildingSight: 6 });
        expect(grid.isTileVisible("factionA", 12, 8)).toBe(true);
        world.removeEntity(balloon);
        world.cleanupEntities();
        grid.syncEntities(world, { tileSize: T, defaultUnitSight: 5 });
        expect(grid.isTileVisible("factionA", 12, 8)).toBe(false);

        // High-ground friendly unit reveals the plateau and downhill far side
        makeUnit("scout", "factionA", 10, 8);
        grid.syncEntities(world, { tileSize: T, defaultUnitSight: 5 });
        expect(grid.isTileVisible("factionA", 12, 8)).toBe(true);
        expect(grid.isTileVisible("factionA", 15, 8)).toBe(true);
    });

    test("elevated ground units get flat +1 tile downhill bonus only, and aircraft get 0", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: 48 });
        // High plateau (elevation 2) at x in [6..14], y in [4..14]
        for (let y = 4; y <= 14; y++) {
            for (let x = 6; x <= 14; x++) {
                map.setElevation(x, y, 2);
            }
        }

        const grid = new VisibilityGrid(32, 32, { tileMap: map, highGroundBonusTiles: 1 });
        // Elevated ground observer at (12, 10) with base radius 4:
        // Eastwards drops to elev 0 at x=15 -> reaches x=17 (+1 tile, distance 5, NOT 6)
        // North/south along plateau (elev 2) -> reaches only base radius 4 (y=6, NOT y=5)
        grid.addSource(1, "factionA", 12, 10, 4);
        expect(grid.isTileVisible("factionA", 16, 10)).toBe(true);
        expect(grid.isTileVisible("factionA", 17, 10)).toBe(true); // +1 downhill
        expect(grid.isTileVisible("factionA", 18, 10)).toBe(false); // capped at +1 even from elev 2
        expect(grid.isTileVisible("factionA", 12, 6)).toBe(true);
        expect(grid.isTileVisible("factionA", 12, 5)).toBe(false); // same-level plateau gets no bonus

        // Aircraft gets no downhill bonus
        grid.addSource(2, "factionB", 12, 10, 4, { aerial: true });
        expect(grid.isTileVisible("factionB", 16, 10)).toBe(true);
        expect(grid.isTileVisible("factionB", 17, 10)).toBe(false);

        // Resize + serialize/deserialize preserves exact custom offsets for clean removal
        grid.resize(40, 40, 4, 4);
        const copy = VisibilityGrid.deserialize(grid.serialize());
        expect(copy.isTileVisible("factionA", 21, 14)).toBe(true);
        copy.removeSource(1);
        copy.removeSource(2);
        expect(copy.getPlayerLayer("factionA").refCounts.every((c) => c === 0)).toBe(true);
        expect(copy.getPlayerLayer("factionB").refCounts.every((c) => c === 0)).toBe(true);
    });
});
