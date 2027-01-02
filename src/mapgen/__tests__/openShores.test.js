/** @jest-environment node */

import { createCompetitiveGenerator } from "../index.js";
import { surveyHomeShores } from "../shoreSurvey.js";
import { buildOceanIslandsMap, buildTwoShoresMap } from "../AcrossTheWaterBuilder.js";
import { isWater, TILES } from "../TileIds.js";

const cases = [
    ["lakes", {}],
    ["coast", { waterMode: "coast" }],
    ["local islands", { waterMode: "islands" }],
    ...["islands", "two-shores", "great-river"].map(acrossWaterKind => [acrossWaterKind, { acrossWaterKind }])
];

test.each(cases)("%s keeps every home bank open on five seeds", async (kind, options) => {
    for (let seed = 1; seed <= 5; seed++) {
        const map = await createCompetitiveGenerator(2, {
            width: 96, height: 96, seed, ...options,
            enableValidation: false, placeMapFeatures: false, placeStripMines: false
        }).generateMap();
        for (const home of surveyHomeShores(map)) {
            expect(home.flatRocks).toBe(0);
            expect(home.badHeads).toBe(0);
            if (kind !== "lakes") expect(home.seaBorders).toBeGreaterThan(0);
            expect(home.open).toBeGreaterThanOrEqual(home.borders * 0.6);
            expect(home.seaOpen).toBeGreaterThanOrEqual(home.seaBorders * 0.6);
        }
    }
});

test.each([buildOceanIslandsMap, buildTwoShoresMap])("%p marks the waterline and distinguishes the inland exits", build => {
    const size = 384;
    const terrain = Array.from({ length: size }, () => Array(size).fill(TILES.WATER));
    const { beaches } = build(terrain, [{}, {}], size, size);
    for (const b of beaches) {
        const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][b.facing];
        for (let t = 0; t < b.width; t++) {
            const x = b.tx + t * Math.abs(dy), y = b.ty + t * Math.abs(dx);
            expect(terrain[y][x]).toBe(TILES.SAND);
            expect(isWater(terrain[y + dy][x + dx])).toBe(true);
        }
        const at = t => terrain[b.inlandY - 2 * dy - dx * t][b.inlandX - 2 * dx + dy * t];
        if (b.kind === "wide") expect([-1, 0, 1].map(at)).toEqual(Array(3).fill(TILES.SAND));
        if (b.kind === "narrow") expect([-2, 0, 2].map(at)).toEqual([TILES.TREE, TILES.ROAD, TILES.TREE]);
        if (b.kind === "hidden") expect([0, 7].map(at)).toEqual([TILES.TREE, TILES.SAND]);
    }
});
