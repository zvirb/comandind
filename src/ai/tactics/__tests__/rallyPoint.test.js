import { TileMap } from "../../../map/TileMap.js";
import { findRallyPoint } from "../rallyPoint.js";

const TILE = 48;
const px = (tx, ty) => ({ x: tx * TILE, y: ty * TILE });
const tileMap = new TileMap({ width: 100, height: 100, tileSize: TILE });
const base = { yard: px(30, 50), buildings: [px(30, 50), px(38, 50)], enemy: px(90, 50), tileMap };

test("the army gathers past the outermost building on the enemy's side", () => {
    const { x, y } = findRallyPoint(base);
    expect(x / TILE).toBeCloseTo(43, 0);
    expect(y / TILE).toBeCloseTo(50, 0);
});

test("a farm far away doesn't draw it out of the base", () => {
    expect(findRallyPoint({ ...base, buildings: [...base.buildings, px(70, 50)] }).x / TILE).toBeCloseTo(43, 0);
});

test("not on the crystal field or at a mine", () => {
    const away = (place, tx, ty) => Math.hypot(place.x / TILE - tx, place.y / TILE - ty);
    expect(away(findRallyPoint({ ...base, keepClear: [px(43, 50)] }), 43, 50)).toBeGreaterThanOrEqual(6);
    const place = findRallyPoint({ ...base, stripMines: [{ x: 41, y: 46, width: 8, height: 8 }] });
    expect(place.x / TILE < 35 || place.x / TILE >= 55 || place.y / TILE < 40 || place.y / TILE >= 60).toBe(true);
});
