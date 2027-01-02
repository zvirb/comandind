/** Gate tests for M94: crystals of many sizes that stand on no grid, and cracks through the whole seam. */
import { besideTrunk, cracksFrom, crystalCluster, crystalNeighbours, crystalSplinters, crystalSpot, seamAxis } from "../crystalClusters.js";

const SIZE = 50;
const everywhere = [];
for (let ty = 0; ty < SIZE; ty++) for (let tx = 0; tx < SIZE; tx++) everywhere.push({ tx, ty });
const isCrystal = () => true;

test("the same tile and seed give the same crystals, another seed gives others", () => {
    const one = { tx: 5, ty: 7, seed: 3, stage: 11, axis: seamAxis(5, 7, isCrystal) };
    expect(crystalCluster(one)).toEqual(crystalCluster(one));
    expect(crystalCluster({ ...one, seed: 4 })).not.toEqual(crystalCluster(one));
});

test.each([1, 23, 77])("seed %i: no picture is the same within 3 tiles", (seed) => {
    const looks = new Map();
    for (const { tx, ty } of everywhere) {
        for (const { frame, mirror, scale, rotation } of crystalCluster({ tx, ty, seed })) {
            const key = [frame, mirror, scale.toFixed(4), rotation.toFixed(2)].join();
            for (const other of looks.get(key) ?? []) {
                expect(Math.max(Math.abs(other.tx - tx), Math.abs(other.ty - ty))).toBeGreaterThan(3);
            }
            looks.set(key, [...(looks.get(key) ?? []), { tx, ty }]);
        }
    }
});

test("the crystals of a full tile stand anywhere on it and over its edge, two to five of them", () => {
    const columns = new Array(8).fill(0);
    const counts = new Set();
    let outside = 0;
    for (const { tx, ty } of everywhere) {
        const list = crystalCluster({ tx, ty, seed: 9 });
        counts.add(list.length);
        for (const { x, y, scale } of list) {
            columns[Math.floor((((x % 1) + 1) % 1) * 8)]++;
            if (x < 0 || y < 0 || x > 1 || y > 1) outside++;
            expect(scale).toBeGreaterThanOrEqual(0.35);
            expect(scale).toBeLessThanOrEqual(1.4);
        }
        list.slice(1).forEach(({ scale }) => expect(scale).toBeLessThan(0.85));
    }
    expect([...counts].sort()).toEqual([2, 3, 4, 5]);
    const all = columns.reduce((a, b) => a + b, 0);
    for (const count of columns) expect(count / all).toBeLessThan(0.2); // an eighth each would be perfectly even
    expect(outside / all).toBeGreaterThan(0.05);
});

test("small crystals go first, then the large one shrinks", () => {
    for (const { tx, ty } of everywhere.slice(0, 200)) {
        let before = { count: 9, frame: 99 };
        for (let stage = 11; stage >= 0; stage--) {
            const list = crystalCluster({ tx, ty, seed: 2, stage });
            expect(list.length).toBeLessThanOrEqual(before.count);
            if (stage <= 5) expect(list).toHaveLength(1);
            if (stage < 5) expect(list[0].frame).toBeLessThanOrEqual(before.frame);
            if (stage === 0) expect(list[0].frame).toBeLessThanOrEqual(2);
            before = { count: list.length, frame: list[0].frame };
        }
    }
});

test("the crystals lean along their seam, and stay upright", () => {
    const rightAndUp = (x, y) => x === -y;
    const axis = seamAxis(0, 0, rightAndUp);
    expect(axis.x).toBeCloseTo(Math.SQRT1_2);
    expect(axis.y).toBeCloseTo(-Math.SQRT1_2);
    expect(seamAxis(0, 0, (x, y) => x === y).x).toBeLessThan(0);
    expect(seamAxis(0, 0, () => false)).toBeNull();
    const mean = (way) => everywhere.reduce((sum, { tx, ty }) => sum + crystalCluster({ tx, ty, axis: way })[0].rotation, 0) / everywhere.length;
    expect(mean(axis)).toBeGreaterThan(0.15);
    expect(mean({ x: -axis.x, y: axis.y })).toBeLessThan(-0.15);
});

test("one crack runs through a seam without a break, and thins out at its ends", () => {
    const tiles = [[3, 9], [4, 9], [5, 8], [6, 8], [7, 7], [7, 6], [8, 5]];
    const has = new Set(tiles.map(String));
    const inSeam = (x, y) => has.has(`${x},${y}`);
    const joined = new Map(tiles.map((tile) => [String(tile), new Set()]));
    const at = ({ x, y }) => tiles.find(([tx, ty]) => {
        const spot = crystalSpot(tx, ty, 4);
        return Math.abs(tx + spot.x - x) < 1e-9 && Math.abs(ty + spot.y - y) < 1e-9;
    });
    let ends = 0;
    for (const [tx, ty] of tiles) {
        for (const line of cracksFrom(tx, ty, inSeam, 4)) {
            const from = at(line[0]);
            const to = at(line[line.length - 1]);
            if (from && to) {
                joined.get(String(from)).add(String(to));
                joined.get(String(to)).add(String(from));
            } else {
                expect(line[line.length - 1].width).toBe(0);
                ends++;
            }
        }
    }
    const found = new Set([String(tiles[0])]);
    for (const tile of found) for (const next of joined.get(tile)) found.add(next);
    expect(found.size).toBe(tiles.length);
    expect(ends).toBeGreaterThanOrEqual(2);
});

test("no crystal stands on the trunk of a spore tree or in front of the tree", () => {
    const trees = [{ x: 5.5, y: 5.5 }];
    for (let y = 4; y < 7; y += 0.1) {
        for (let x = 4; x < 7; x += 0.1) {
            const place = besideTrunk(x, y, trees);
            if (Math.hypot(x - 5.5, y - 5.5) < 1.5) expect(place.sortY).toBeLessThan(5.5);
            if (y > 5.5 && y < 6.5) expect(Math.abs(place.x - 5.5)).toBeGreaterThan(0.45);
        }
    }
    expect(besideTrunk(9, 9, trees)).toEqual({ x: 9, y: 9, sortY: 9 });
});

test("crystals tower in the knots of a seam and stay low at its ends", () => {
    const sizeAt = (neighbours) => crystalCluster({ tx: 4, ty: 4, seed: 5, neighbours })[0].scale;
    expect(sizeAt(8) / sizeAt(1)).toBeGreaterThan(1.3);
    expect(crystalNeighbours(4, 4, isCrystal)).toBe(8);
});

test("splinters come up along the cracks and get fewer as the crystal is harvested", () => {
    const inLine = (x, y) => y === 4;
    const count = (stage) => everywhere.reduce((sum, { tx }) => sum + crystalSplinters({ tx, ty: 4, seed: 6, stage, isCrystal: inLine }).length, 0);
    expect(count(11)).toBeGreaterThan(everywhere.length);
    expect(count(2)).toBeLessThan(count(11) / 2);
    for (const { scale } of crystalSplinters({ tx: 9, ty: 4, seed: 6, isCrystal: inLine })) expect(scale).toBeLessThan(0.45);
});

test("a thick knot is joined like a tree, without a rung between every pair", () => {
    let joins = 0;
    for (let ty = 0; ty < 10; ty++) {
        for (let tx = 0; tx < 10; tx++) {
            const inBlock = (x, y) => x >= 0 && y >= 0 && x < 10 && y < 10;
            joins += cracksFrom(tx, ty, inBlock, 8).filter((line) => line.length === 7 && line[6].width > 0).length;
        }
    }
    expect(joins).toBeGreaterThanOrEqual(99); // everything hangs together
    expect(joins).toBeLessThan(150);
});
