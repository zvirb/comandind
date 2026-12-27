import fs from "fs";
import path from "path";
import { BIOMES, TERRAIN } from "../../map/TileMap.js";
import { VARIETY_REACH, areaNoise, detailsOn, edgeVersion, patchPixels, pickWeighted, plainVersion, tileRandom, treesOn } from "../terrainVariety.js";

const animationsOf = (id) => JSON.parse(fs.readFileSync(path.join(process.cwd(), "art/shared", id, "sprite.json"), "utf8")).animations;
/** All tiles of a 200 x 200 square. */
const square = Array.from({ length: 200 * 200 }, (_, i) => [i % 200, Math.floor(i / 200)]);
const count = (values) => values.reduce((sum, v) => sum.set(v, (sum.get(v) ?? 0) + 1), new Map());

describe("Which version of a tile is drawn", () => {
    test("the same place always gives the same picture", () => {
        for (const [x, y] of [[0, 0], [17, 93], [2047, 1]]) {
            expect(tileRandom(x, y, 5)).toBe(tileRandom(x, y, 5));
            expect(treesOn(x, y, "winter")).toEqual(treesOn(x, y, "winter"));
        }
    });

    test("random numbers and area noise stay in [0, 1) and are spread evenly", () => {
        const randoms = square.map(([x, y]) => tileRandom(x, y));
        expect(Math.min(...randoms)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...randoms)).toBeLessThan(1);
        expect(randoms.reduce((a, b) => a + b) / randoms.length).toBeCloseTo(0.5, 1);
        expect(square.every(([x, y]) => areaNoise(x, y, 11) >= 0 && areaNoise(x, y, 11) < 1)).toBe(true);
    });

    test("weights decide how often something is picked", () => {
        const picks = count(square.map(([x, y]) => pickWeighted({ common: 8, rare: 2 }, tileRandom(x, y))));
        expect(picks.get("rare") / square.length).toBeCloseTo(0.2, 1);
        expect(pickWeighted({ a: 1, b: 1 }, 0.999999)).toBe("b");
    });

    test("all versions are used, and three of four tiles are quiet ones", () => {
        const versions = count(square.map(([x, y]) => plainVersion(x, y, 16)));
        expect(versions.size).toBe(16);
        const quiet = [...versions].filter(([v]) => v % 4 < 2).reduce((sum, [, n]) => sum + n, 0);
        expect(quiet / square.length).toBeCloseTo(0.76, 1);
        expect(plainVersion(3, 4, 1)).toBe(0);
    });

    test("no row or column repeats itself after a few tiles", () => {
        for (let period = 1; period <= 32; period++) {
            const same = square.filter(([x, y]) => plainVersion(x, y, 16) === plainVersion(x + period, y, 16)).length;
            expect(same / square.length).toBeLessThan(0.15);
        }
    });

    test("an edge keeps its shape in every version", () => {
        for (const [x, y] of square.slice(0, 500)) {
            expect(edgeVersion(x, y, 6, 48) % 16).toBe(6);
            expect(edgeVersion(x, y, 6, 48)).toBeLessThan(48);
            expect(edgeVersion(x, y, 6, 16)).toBe(6);
        }
    });
});

describe.each(BIOMES)("Trees and ground details: %s", (biome) => {
    const open = (terrain, around = terrain) => (x, y) => (x === 50 && y === 50 ? terrain : around);

    test("every kind that can be picked is drawn", () => {
        const trees = new Set(square.flatMap(([x, y]) => treesOn(x, y, biome).map((t) => t.animation)));
        expect(Object.keys(animationsOf(`n-trees-${biome}`)).sort()).toEqual([...trees].sort());
        const details = new Set([TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.SHORE].flatMap((terrain) =>
            square.flatMap(([x, y]) => detailsOn(x, y, biome, (tx, ty) => (tx === x && ty === y ? terrain : (x + y) % 5 ? terrain : TERRAIN.TREES)).map((d) => d.animation))));
        expect(Object.keys(animationsOf(`n-ground-${biome}`)).sort()).toEqual([...details].sort());
    });

    test("trees stay within the reach that chunks look for them", () => {
        for (const [x, y] of square) {
            for (const tree of treesOn(x, y, biome)) {
                expect(Math.max(Math.abs(tree.x - x - 0.5), Math.abs(tree.y - y - 0.5))).toBeLessThan(VARIETY_REACH - 1);
            }
        }
    });

    test("neighbouring trees rarely look the same", () => {
        const frames = animationsOf(`n-trees-${biome}`);
        const look = (x, y) => {
            const [tree] = treesOn(x, y, biome);
            return `${tree.animation}${Math.floor(tree.pick * frames[tree.animation].frames)}`;
        };
        const same = square.filter(([x, y]) => look(x, y) === look(x + 1, y)).length;
        expect(same / square.length).toBeLessThan(0.16);
    });

    test("most open ground stays empty, so that units stand out", () => {
        const busy = square.filter(([x, y]) => detailsOn(x, y, biome, () => TERRAIN.GROUND).length > 0).length / square.length;
        expect(busy).toBeGreaterThan(0.1);
        expect(busy).toBeLessThan(0.4);
    });

    test("nothing lies on water, roads, cliffs or crystals, or beside water, roads and cliffs", () => {
        for (const terrain of [TERRAIN.WATER, TERRAIN.ROAD, TERRAIN.CLIFF, TERRAIN.CRYSTAL, TERRAIN.BRIDGE]) {
            expect(square.some(([x, y]) => detailsOn(x, y, biome, () => terrain).length > 0)).toBe(false);
        }
        for (const edge of [TERRAIN.WATER, TERRAIN.ROAD, TERRAIN.CLIFF]) {
            expect(detailsOn(50, 50, biome, open(TERRAIN.GROUND, edge))).toEqual([]);
        }
    });

    test("the patches of light and dark ground repeat without a seam and stay faint", () => {
        const size = 128;
        const pixels = patchPixels(biome, size);
        const shade = (x, y) => {
            const i = (y * size + x) * 4;
            return ((pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3 - 120) * pixels[i + 3] / 255;
        };
        let [inside, across, strongest] = [0, 0, 0];
        for (let i = 0; i < size; i++) {
            inside = Math.max(inside, Math.abs(shade(63, i) - shade(64, i)), Math.abs(shade(i, 63) - shade(i, 64)));
            across = Math.max(across, Math.abs(shade(size - 1, i) - shade(0, i)), Math.abs(shade(i, size - 1) - shade(i, 0)));
        }
        for (let i = 3; i < pixels.length; i += 4) strongest = Math.max(strongest, pixels[i]);
        expect(across).toBeLessThan(inside * 2 + 2);
        expect(strongest / 255).toBeLessThan(0.2);
    });
});
