/** The first power plant reaches the refinery and the factory still to come (AI61). */

import { chooseFirstPlant } from "../firstPlant.js";

const TILE = 48;
const plantDef = { width: 2, height: 2, powerRange: 8 };
const refineryDef = { width: 4, height: 4 };
const factoryDef = { width: 5, height: 5 };
const place = (tx, ty, { width, height }, score = 0) => ({ tx, ty, x: (tx + width / 2) * TILE, y: (ty + height / 2) * TILE, score });
const refinery = place(20, 20, refineryDef);
const field = { x: 32 * TILE, y: 22 * TILE };
const choose = (plants, factories) => chooseFirstPlant({
    plants: plants.map(([tx, ty, score]) => place(tx, ty, plantDef, score)),
    factories: factories.map(([tx, ty, score]) => place(tx, ty, factoryDef, score)),
    refinery, field, plantDef, refineryDef, factoryDef, tileSize: TILE
});

test("the nearest free spot loses when the refinery would stay in the dark", () => {
    expect(choose([[2, 20, 1], [14, 20, 6]], [[10, 12, 0]])).toMatchObject({ tx: 14, ty: 20 });
});

test("it has to reach a place for the factory too, and a little worse one will do", () => {
    const north = [20, 14, 1];
    const west = [14, 20, 5];
    expect(choose([north, west], [[4, 22, 0]])).toMatchObject({ tx: 14 });
    expect(choose([north, west], [[4, 22, 0], [22, 7, 2]])).toMatchObject({ tx: 20, ty: 14 });
});

test("the place of the refinery and the way of its trucks to the crystals stay free", () => {
    expect(choose([[21, 21, 0], [26, 21, 0], [14, 21, 20]], [[10, 12, 0]])).toMatchObject({ tx: 14 });
    expect(choose([[21, 21, 0]], [[10, 12, 0]])).toBeNull();
});

test("where nothing reaches both, the refinery or the factory gets its power rather than none", () => {
    expect(choose([[2, 2, 0], [14, 20, 9]], [[60, 60, 0]])).toMatchObject({ tx: 14 });
});
