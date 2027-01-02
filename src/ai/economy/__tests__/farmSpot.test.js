/** Where a computer player puts its farms. */

import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { findFarmSpot } from "../farmSpot.js";

const T = 48;

function baseSystem(tileMap, isValid = () => true) {
    return {
        tileMap,
        buildingDefs: new Map([["farm", { width: 3, height: 3, buildDistance: 40 }]]),
        evaluate: (side, type, tx, ty) => ({ valid: isValid(tx, ty) })
    };
}

const from = { x: 30 * T, y: 30 * T };
const away = ({ x, y }) => Math.hypot(x - from.x, y - from.y) / T;

test("a farm goes just outside the base, on the side away from the middle of the map", () => {
    const spot = findFarmSpot(baseSystem(new TileMap({ width: 200, height: 200, tileSize: T })), "factionA", "farm", from);
    expect(away(spot)).toBeGreaterThan(7);
    expect(away(spot)).toBeLessThan(12);
    expect(spot.x + spot.y).toBeLessThanOrEqual(from.x + from.y);
});

test("it goes further out for open ground, and nowhere when there is none", () => {
    const tileMap = new TileMap({ width: 200, height: 200, tileSize: T });
    for (let y = 14; y < 47; y++) for (let x = 14; x < 47; x++) tileMap.setTerrain(x, y, TERRAIN.TREES);
    expect(away(findFarmSpot(baseSystem(tileMap), "factionA", "farm", from))).toBeGreaterThan(15);
    expect(findFarmSpot(baseSystem(tileMap, () => false), "factionA", "farm", from)).toBeNull();
});

test("an early farm leaves the room around the headquarters to the first buildings", () => {
    const system = baseSystem(new TileMap({ width: 200, height: 200, tileSize: T }));
    expect(away(findFarmSpot(system, "factionA", "farm", from, null, { isEarly: true }))).toBeGreaterThanOrEqual(13.5);
});
