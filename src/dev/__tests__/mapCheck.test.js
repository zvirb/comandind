/**
 * @jest-environment node
 */
import { checkMap, edgeColourJump, findColourJumps, middleShare, samePictureNearby, strongestRepeat } from "../mapCheck.js";
import { shapeKey } from "../../mapgen/crystalSeam.js";

const KINDS = { ".": "sand-1", ",": "dirt-1", "~": "water-1", s: "shore-1", "=": "road-1", "#": "rock-1", T: "tree-1", B: "bridge-1" };

/** A small map of plain ground with `draw(set)` on it. */
function mapWith(draw = () => {}, parts = {}, size = 64) {
    const terrain = Array.from({ length: size }, () => Array(size).fill("sand-1"));
    const set = (x, y, char) => { terrain[y][x] = KINDS[char]; };
    draw(set);
    return { terrain, startingPositions: [], metadata: { width: size, height: size, climate: "temperate", seed: 1 }, ...parts };
}
const rect = (set, x0, y0, w, h, char) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, char);
};
/** A round patch whose radius wobbles, so that no side is straight for long and no two steps are equal for long. */
const blob = (set, cx, cy, r, char) => {
    for (let y = -r - 2; y <= r + 2; y++) {
        for (let x = -r - 2; x <= r + 2; x++) {
            const a = Math.atan2(y, x);
            if (Math.hypot(x, y) < r + Math.sin(a * 5) * 0.9 + Math.sin(a * 3 + 1) * 0.6) set(cx + x, cy + y, char);
        }
    }
};
const field = (tiles, amount = () => 100) => tiles.map(([x, y], k) => ({ x, y, type: "green", amount: amount(k) }));
const count = (map, kind) => checkMap(map).counts[kind];

const BENT = [[20, 20], [21, 20], [22, 21], [23, 21], [23, 22]];

describe("map check (M73): each fault is found, and a map without it is quiet", () => {
    test("plain ground has no faults but equal plants", () => {
        const { counts } = checkMap(mapWith());
        expect(Object.entries(counts).filter(([kind, n]) => n > 0 && kind !== "same-plant")).toEqual([]);
    });

    test("crystals in the water and on an islet", () => {
        const resources = [field(BENT, (k) => k)];
        const sea = (set) => rect(set, 10, 10, 30, 30, "~");
        expect(count(mapWith(sea, { resources }), "crystal-in-water")).toBe(1);
        const islet = (set) => { sea(set); rect(set, 19, 19, 6, 5, "."); };
        expect(count(mapWith(islet, { resources }), "crystal-in-water")).toBe(1);
        expect(count(mapWith((set) => rect(set, 40, 10, 10, 30, "~"), { resources }), "crystal-in-water")).toBe(0);
        expect(count(mapWith(sea, { blossomTrees: [{ x: 15, y: 15 }] }), "crystal-in-water")).toBe(1);
    });

    test("crystals on a road, in a wood and in a pit", () => {
        const resources = [field(BENT, (k) => k)];
        for (const char of "=T#") expect(count(mapWith((set) => rect(set, 20, 20, 2, 2, char), { resources }), "crystal-blocked")).toBe(1);
        const pit = [{ id: "pit", x: 20, y: 20, width: 2, height: 2, centerX: 21, centerY: 21, pitTiles: [{ x: 20, y: 20 }], rampTiles: [] }];
        expect(count(mapWith(undefined, { resources, stripMines: pit }), "crystal-blocked")).toBe(1);
        expect(count(mapWith(undefined, { resources }), "crystal-blocked")).toBe(0);
    });

    test("equal fields, also turned and mirrored, and crystals of one size", () => {
        const turned = BENT.map(([x, y]) => [60 - y, x]);
        const mirrored = BENT.map(([x, y]) => [60 - x, y + 20]);
        const other = [[40, 50], [41, 50], [42, 50], [43, 51], [43, 52]];
        expect(shapeKey(field(BENT))).toBe(shapeKey(field(turned)));
        expect(shapeKey(field(BENT))).toBe(shapeKey(field(mirrored)));
        expect(count(mapWith(undefined, { resources: [field(BENT), field(turned), field(mirrored)] }), "copied-field")).toBe(2);
        expect(count(mapWith(undefined, { resources: [field(BENT), field(other)] }), "copied-field")).toBe(0);
        expect(count(mapWith(undefined, { resources: [field(BENT)] }), "even-field")).toBe(1);
        expect(count(mapWith(undefined, { resources: [field(BENT, (k) => 50 + k)] }), "even-field")).toBe(0);
    });

    test("pits beside water, on a road and in a wood", () => {
        const stripMines = [{ id: "pit", x: 30, y: 30, width: 4, height: 4, centerX: 32, centerY: 32, pitTiles: [{ x: 31, y: 31 }, { x: 32, y: 31 }], rampTiles: [{ x: 31, y: 32 }] }];
        expect(count(mapWith((set) => rect(set, 35, 20, 9, 20, "~"), { stripMines }), "pit-in-water")).toBe(1);
        expect(count(mapWith((set) => rect(set, 37, 20, 9, 20, "~"), { stripMines }), "pit-in-water")).toBe(0);
        expect(count(mapWith((set) => set(32, 31, "="), { stripMines }), "pit-on-something")).toBe(1);
        expect(count(mapWith(undefined, { stripMines }), "pit-on-something")).toBe(0);
    });

    test("water without a bank, with straight sides and with equal steps", () => {
        const banked = (set) => { blob(set, 30, 30, 10, "s"); blob(set, 30, 30, 8, "~"); };
        const bare = checkMap(mapWith((set) => rect(set, 20, 20, 12, 12, "~"))).counts;
        expect(bare["no-shore"]).toBe(48);
        expect(bare["straight-shore"]).toBe(4);
        const stairs = (set) => { for (let k = 0; k < 20; k++) rect(set, 20, 20 + k, 2 + k * 2, 1, "~"); };
        expect(count(mapWith(stairs), "stepped-shore")).toBeGreaterThan(0);
        const good = checkMap(mapWith(banked)).counts;
        expect([good["no-shore"], good["stepped-shore"]]).toEqual([0, 0]);
    });

    test("the same pond twice, and a river that stops", () => {
        const pond = (set, x, y) => { rect(set, x, y, 5, 3, "~"); rect(set, x + 1, y + 3, 2, 2, "~"); };
        expect(count(mapWith((set) => { pond(set, 10, 10); pond(set, 40, 40); }), "copied-water")).toBe(1);
        expect(count(mapWith((set) => { pond(set, 10, 10); rect(set, 40, 40, 7, 4, "~"); }), "copied-water")).toBe(0);
        expect(count(mapWith((set) => rect(set, 10, 30, 30, 3, "~")), "river-stops")).toBe(1);
        expect(count(mapWith((set) => rect(set, 0, 30, 64, 3, "~")), "river-stops")).toBe(0);
    });

    test("scraps of road, roads that end at nothing, and bridges on land", () => {
        const startingPositions = [{ x: 8, y: 31 }];
        expect(count(mapWith((set) => rect(set, 30, 30, 5, 2, "=")), "road-scrap")).toBe(1);
        const road = (set) => rect(set, 8, 30, 48, 3, "=");
        expect(count(mapWith(road, { startingPositions }), "road-end")).toBe(1);
        expect(count(mapWith(road, { startingPositions: [...startingPositions, { x: 56, y: 31 }] }), "road-end")).toBe(0);
        const through = checkMap(mapWith((set) => rect(set, 0, 30, 64, 3, "="))).counts;
        expect([through["road-scrap"], through["road-end"]]).toEqual([0, 0]);
        expect(count(mapWith((set) => { rect(set, 0, 30, 64, 3, "="); rect(set, 30, 30, 4, 3, "B"); }), "bridge-on-land")).toBe(1);
        expect(count(mapWith((set) => { rect(set, 30, 0, 4, 64, "~"); rect(set, 0, 30, 64, 3, "="); rect(set, 30, 30, 4, 3, "B"); }), "bridge-on-land")).toBe(0);
    });

    test("steps in height without rock, straight ones, and ramps that are fine", () => {
        const raised = (ramp) => {
            const terrainHeight = new Int8Array(64 * 64);
            const rampAxes = new Uint8Array(64 * 64);
            for (let y = 20; y < 30; y++) for (let x = 20; x < 30; x++) terrainHeight[y * 64 + x] = 1;
            if (ramp) for (let y = 19; y < 31; y++) for (let x = 19; x < 31; x++) rampAxes[y * 64 + x] = 1;
            return { terrainHeight, rampAxes };
        };
        const wall = checkMap(mapWith(undefined, raised(false))).counts;
        expect([wall["step-without-face"], wall["straight-step"]]).toEqual([40, 4]);
        const slope = checkMap(mapWith(undefined, raised(true))).counts;
        expect([slope["step-without-face"], slope["straight-step"]]).toEqual([0, 0]);
        const faced = checkMap(mapWith((set) => { for (let k = 20; k < 30; k++) for (const [x, y] of [[k, 20], [k, 29], [20, k], [29, k]]) set(x, y, "#"); }, raised(false))).counts;
        expect(faced["step-without-face"]).toBe(0);
    });

    test("a cliff that stops in flat ground, and one that closes", () => {
        expect(count(mapWith((set) => rect(set, 20, 20, 10, 1, "#")), "cliff-end")).toBe(2);
        const ring = (set) => { rect(set, 20, 20, 8, 8, "#"); rect(set, 21, 21, 6, 6, "."); };
        expect(count(mapWith(ring), "cliff-end")).toBe(0);
        expect(count(mapWith(ring), "cliff-socket")).toBe(0);
    });

    test("confetti", () => {
        expect(count(mapWith((set) => set(20, 20, "~")), "confetti")).toBe(1);
        expect(count(mapWith((set) => rect(set, 20, 20, 2, 2, "~")), "confetti")).toBe(0);
    });

    test("herds, seeps and towns on top of other things", () => {
        const herd = { wildHerds: [{ x: 20, y: 20, width: 2, height: 2 }], dieselSeeps: [{ x: 20, y: 20 }], towns: [{ x: 20, y: 20 }] };
        const wood = checkMap(mapWith((set) => rect(set, 18, 18, 6, 6, "T"), herd)).counts;
        expect([wood["herd-blocked"], wood["seep-blocked"], wood["town-blocked"]]).toEqual([1, 1, 1]);
        const open = checkMap(mapWith(undefined, herd)).counts;
        expect([open["herd-blocked"], open["seep-blocked"], open["town-blocked"]]).toEqual([0, 0, 0]);
        const terrainHeight = new Int8Array(64 * 64);
        terrainHeight[20 * 64 + 21] = 1;
        expect(count(mapWith(undefined, { ...herd, terrainHeight }), "herd-blocked")).toBe(1);
    });

    test("pictures that repeat nearby, in rows and at fixed steps", () => {
        const points = [{ x: 1.5, y: 1.5, picture: "a" }, { x: 3.5, y: 1.5, picture: "a" }, { x: 3.5, y: 3.5, picture: "b" }, { x: 9.5, y: 1.5, picture: "a" }];
        expect(samePictureNearby(points, 4)).toHaveLength(1);
        expect(middleShare(points)).toBe(1);
        expect(middleShare([{ x: 1.1, y: 2.9 }, { x: 4.5, y: 2.2 }])).toBe(0);
        const wallpaper = Array.from({ length: 64 * 64 }, (_, i) => ((i % 64) + 2 * Math.floor(i / 64)) % 5);
        const { shift, axis, excess } = strongestRepeat(wallpaper, 64, 64);
        expect([shift, axis]).toEqual([5, "x"]);
        expect(excess).toBeGreaterThan(0.7);
        let state = 7;
        const mixed = Array.from({ length: 64 * 64 }, () => (state = (state * 48271) % 2147483647) % 5);
        expect(strongestRepeat(mixed, 64, 64).excess).toBeLessThan(0.05);
        const options = (ids) => ({ tileAt: (x, y) => `ground/${ids[y * 64 + x]}`, pixels: () => null });
        expect(checkMap(mapWith(), options(wallpaper)).counts.wallpaper).toBe(1);
        expect(checkMap(mapWith(), options(mixed)).counts.wallpaper).toBe(0);
    });

    test("colours that jump along a shared edge", () => {
        const plain = (grey) => new Uint8ClampedArray(48 * 48 * 4).fill(grey);
        expect(edgeColourJump(plain(100), plain(130), 48, "east")).toBe(30);
        const pixels = (name) => plain(name === "dark" ? 60 : 100);
        const board = { width: 4, height: 1 };
        expect(findColourJumps(board, (x) => (x === 2 ? "dark" : "light"), pixels)).toHaveLength(2);
        expect(findColourJumps(board, () => "light", pixels)).toHaveLength(0);
    });
});
