/**
 * P10: with thousands of units, systems look at squares of the map and keep what they found out. These tests
 * compare that with looking at everybody, and check that what is kept goes when the ground changes.
 */
import { createSeededRng } from "../../core/fixedPoint.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../map/TileMap.js";
import { HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { World } from "../World.js";
import { TargetGrid } from "../combat/TargetGrid.js";
import { zoneAtWorldPoint } from "../keepClearZones.js";

const SIDES = ["factionA", "factionB", "factionC"];

function scatter(count, size, seed) {
    const world = new World();
    const rng = createSeededRng(seed);
    for (let i = 0; i < count; i++) {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(Math.floor(rng() * size), Math.floor(rng() * size), 0));
        entity.addComponent(new HealthComponent(100));
        entity.addComponent(new UnitComponent("rifleman", SIDES[i % 3], 100));
    }
    return world;
}

test("a side only skips the search for enemies where none can be in range", () => {
    for (const seed of [1, 2, 3]) {
        const world = scatter(24, 6000, seed);
        const grid = new TargetGrid(world.entities);
        const units = [...world.entities].map((entity) => ({ entity }));
        let quiet = 0;
        for (const { entity } of units) {
            const at = entity.getComponent(TransformComponent);
            const side = entity.getComponent(UnitComponent).faction;
            for (const range of [100, 400, 900]) {
                const nearest = Math.min(...units.filter((other) => other.entity.getComponent(UnitComponent).faction !== side)
                    .map(({ entity: other }) => Math.hypot(
                        other.getComponent(TransformComponent).x - at.x,
                        other.getComponent(TransformComponent).y - at.y
                    )));
                if (grid.isQuiet(side, at.x, at.y, range)) {
                    quiet++;
                    expect(nearest).toBeGreaterThan(range);
                }
                expect(grid.bestEnemy(side, at.x, at.y, range) !== null).toBe(nearest <= range);
            }
        }
        expect(quiet).toBeGreaterThan(0);
    }
});

test("places to keep clear follow the ground when it changes", () => {
    const map = new TileMap({ width: 20, height: 20 });
    const kindAt = (tx, ty) => zoneAtWorldPoint({ rects: [], circles: [] }, map, (tx + 0.5) * map.tileSize, (ty + 0.5) * map.tileSize)?.kind ?? null;
    expect(kindAt(10, 10)).toBe(null);

    map.setFlag(10, 10, TILE_FLAGS.RAMP);
    expect(kindAt(10, 10)).toBe("ramp");
    expect(kindAt(11, 10)).toBe("ramp");
    map.clearFlag(10, 10, TILE_FLAGS.RAMP);
    expect(kindAt(10, 10)).toBe(null);

    map.setTerrain(10, 10, TERRAIN.BRIDGE);
    expect(kindAt(10, 11)).toBe("bridge");
    map.setTerrain(10, 10, TERRAIN.GROUND);
    expect(kindAt(10, 11)).toBe(null);

    // A gap of one tile in a wall of blocked ground
    for (let ty = 0; ty < 20; ty++) if (ty !== 5) map.setFlag(4, ty, TILE_FLAGS.IMPASSABLE);
    const withGap = kindAt(4, 5);
    expect(withGap).toBe("gate");
    for (let ty = 0; ty < 20; ty++) map.clearFlag(4, ty, TILE_FLAGS.IMPASSABLE);
    expect(kindAt(4, 5)).toBe(null);

    // Written straight into the arrays, as map growth does
    map.terrain[map.index(15, 15)] = TERRAIN.BRIDGE;
    map.touchGround();
    expect(kindAt(15, 15)).toBe("bridge");
});

test("units see round a hill that is gone, and not through one that came", () => {
    const map = new TileMap({ width: 30, height: 30 });
    const grid = new VisibilityGrid(30, 30, { tileMap: map });
    const behind = () => grid.isTileVisible("factionA", 14, 10);
    map.setHeight(0, 0, 1); // so that the map has heights at all
    grid.addSource(1, "factionA", 10, 10, 6);
    expect(behind()).toBe(true);

    for (let ty = 6; ty < 15; ty++) map.setHeight(12, ty, 2);
    grid.updateSource(1, 10, 11);
    grid.updateSource(1, 10, 10);
    expect(behind()).toBe(false);

    for (let ty = 6; ty < 15; ty++) map.setHeight(12, ty, 0);
    grid.updateSource(1, 10, 11);
    grid.updateSource(1, 10, 10);
    expect(behind()).toBe(true);
});
