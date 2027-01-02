/** Where landing craft can go ashore (UI88), on a small coast drawn by hand. */
import { MovementComponent } from "../../ecs/Component.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { beachAt, berthsFor, landableCoast, watersOf } from "../beaches.js";
import { TERRAIN, TileMap } from "../TileMap.js";

const T = 48;
const at = (tx, ty) => ({ x: (tx + 0.5) * T, y: (ty + 0.5) * T });

/** Land on the left of column 20, sea on the right, and a pond that no ship of the sea gets to. */
function coast(change = () => {}) {
    const tileMap = new TileMap({ width: 40, height: 40, tileSize: T, biome: "temperate", baseTerrain: TERRAIN.GROUND });
    for (let ty = 0; ty < 40; ty++) {
        for (let tx = 20; tx < 40; tx++) tileMap.setTerrain(tx, ty, TERRAIN.WATER);
    }
    for (let ty = 4; ty < 12; ty++) {
        for (let tx = 4; tx < 12; tx++) tileMap.setTerrain(tx, ty, TERRAIN.WATER);
    }
    change(tileMap);
    const nav = new NavMap(tileMap);
    const movement = new MovementComponent();
    Object.assign(movement, { movementClass: "naval", navWidth: 2 });
    return { tileMap, nav, movement, waters: watersOf(nav, movement, at(30, 20), T) };
}

test("a click near the water finds the beach, one far inland finds none", () => {
    const { tileMap, nav, movement, waters } = coast();
    const beach = beachAt(tileMap, nav, { movement, waters, ...at(17, 20) });
    expect(beach.kind).toBe("wide");
    expect(Math.abs(beach.x - at(19, 20).x)).toBeLessThan(2 * T);
    expect(beachAt(tileMap, nav, { movement, waters, ...at(4, 30) })).toBeNull();
});

test("the shore of a pond is no beach for ships of the sea", () => {
    const { tileMap, nav, movement, waters } = coast();
    expect(landableCoast(tileMap, nav, { movement, waters }).every(({ tx }) => tx === 19)).toBe(true);
});

test("craft lie side by side and not on top of each other", () => {
    const { tileMap, nav, movement, waters } = coast();
    const berths = berthsFor(tileMap, nav, { movement, waters, ...at(19, 20), count: 3 });
    expect(berths).toHaveLength(3);
    for (const [i, a] of berths.entries()) {
        for (const b of berths.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * T);
    }
});

test("a gap of three tiles between cliffs is a small cove", () => {
    const { tileMap, nav, movement, waters } = coast((map) => {
        for (let ty = 0; ty < 40; ty++) if (ty < 19 || ty > 21) map.setTerrain(19, ty, TERRAIN.CLIFF ?? TERRAIN.ROCK);
    });
    const shore = landableCoast(tileMap, nav, { movement, waters });
    expect(shore.length).toBeGreaterThan(0);
    expect(new Set(shore.map(({ kind }) => kind))).toEqual(new Set(["hidden"]));
});
