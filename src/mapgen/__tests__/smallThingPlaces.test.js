import { layGardens, PANEL, placeTownThings } from "../smallThingPlaces.js";
import { layoutTown } from "../townLayout.js";

/** The two ends of a piece, which its neighbours have to meet. */
function endsOf([type, x, y, facing]) {
    const half = PANEL / 2;
    if (type === "fence-corner") return [[x, y - half], [facing === 1 ? x + half : x - half, y]];
    return facing === 1 ? [[x, y - half], [x, y + half]] : [[x - half, y], [x + half, y]];
}
const key = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`; // a piece may stand 0.02 off the line, clear of a house

test.each([1, 2, 3, 4])("a garden fence runs from the house round to the house without a gap, house %i wide", (w) => {
    const [{ pieces, left, right }] = layGardens([{ x: 10, y: 10, w, h: 2 }]);
    const ends = pieces.flatMap(endsOf).map(key);
    const loose = ends.filter((end) => ends.filter((other) => other === end).length === 1);
    expect(loose).toHaveLength(2); // one on each side of the house
    for (const end of loose) expect(Number(end.split(",")[1])).toBeLessThanOrEqual(12.01);
    expect(pieces.filter(([type]) => type === "fence-corner")).toHaveLength(2);
    expect(pieces.filter(([type]) => type === "gate").map(([, x]) => x)).toEqual([(left + right) / 2]);
});

test("homes side by side have one kind of fence on one line and share the piece between them", () => {
    const homes = [{ x: 10, y: 10, w: 2, h: 2 }, { x: 13, y: 10, w: 3, h: 3 }];
    const gardens = layGardens(homes);
    expect(gardens[0].front).toBe(gardens[1].front);
    expect(gardens[0].row).toBe(gardens[1].row);
    const town = { id: "t", x: 30, y: 30, layout: { center: { x: 30, y: 30 }, buildings: homes.map((home) => ({ ...home, category: "homes" })) } };
    for (let seed = 1; seed < 20; seed++) {
        const fences = placeTownThings({ town, seed }).filter(([type]) => ["fence", "gate", "fence-corner"].includes(type));
        expect(new Set(fences.map(([, , , , , look]) => look)).size).toBeLessThanOrEqual(1);
        const places = fences.map(([, x, y, facing]) => `${x},${y},${facing}`);
        expect(new Set(places).size).toBe(places.length);
    }
});

test("in whole towns every fence that stands is complete, and most homes have one", () => {
    let homes = 0;
    let gates = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const town = { id: "t", x: 60, y: 60 };
        town.layout = layoutTown({ town, seed });
        const isFree = (x, y) => !town.layout.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
        const places = placeTownThings({ town, seed, isFree });
        for (const [, x, y] of places) expect(isFree(Math.floor(x), Math.floor(y))).toBe(true);
        homes += town.layout.buildings.filter(({ category }) => category === "homes").length;
        gates += places.filter(([type]) => type === "gate").length;
        const pieces = places.filter(([type]) => ["fence", "gate", "fence-corner"].includes(type));
        const ends = pieces.flatMap(endsOf).map(key);
        for (const piece of pieces.filter(([type, , , facing]) => type !== "fence" || facing === 0)) {
            const meets = endsOf(piece).map((end) => ends.filter((other) => other === key(end)).length);
            expect(Math.min(...meets)).toBeGreaterThan(1);
        }
    }
    expect(gates / homes).toBeGreaterThan(0.7);
});
