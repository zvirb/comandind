import { NavMap, SECTOR } from "../NavMap.js";
import { TERRAIN, TILE_FLAGS } from "../../map/TileMap.js";
import { battlefield, mapFrom } from "../../dev/testMaps.js";
import { createSeededRng } from "../../core/fixedPoint.js";

const tileOf = (map, x, y) => y * map.width + x;

describe("NavMap", () => {
    test("clearance is the largest free square from a tile, including the map edge", () => {
        const nav = new NavMap(mapFrom([
            ".....",
            ".....",
            "...#.",
            "....."
        ]));
        const { clear } = nav.layer("tracked", 1);
        expect(clear[0]).toBe(3); // stopped by the cliff at (3, 2)
        expect(clear[3]).toBe(2);
        expect(clear[4]).toBe(1);
        expect(clear[2 * 5 + 3]).toBe(0);
    });

    test("terrain is passable per movement class", () => {
        const map = mapFrom(["..~.."]);
        map.setTerrain(1, 0, TERRAIN.TREES);
        const nav = new NavMap(map);
        const infantry = nav.layer("infantry");
        const tracked = nav.layer("tracked");
        expect(infantry.fits(1, 0)).toBe(true);
        expect(tracked.fits(1, 0)).toBe(false);
        expect(infantry.fits(2, 0)).toBe(false);
        expect(nav.layer("naval").fits(2, 0)).toBe(true);
    });

    test("cliff edges block a step, and a ramp opens it", () => {
        const map = mapFrom(["....", "....", "....", "...."]);
        for (let y = 0; y < 4; y++) {
            map.setElevation(2, y, 1);
            map.setElevation(3, y, 1);
        }
        const nav = new NavMap(map);
        const one = nav.layer("tracked", 1);
        const two = nav.layer("tracked", 2);
        expect(one.canStep(1, 0, 1)).toBe(false);
        expect(one.canStep(1, 0, 5)).toBe(false);
        expect(two.fits(1, 0)).toBe(false); // would stand across the edge
        expect(one.componentOf(0)).not.toBe(one.componentOf(3));

        map.setFlag(1, 3, TILE_FLAGS.RAMP);
        nav.refresh(1, 3, 1, 3);
        expect(one.canStep(1, 3, 1)).toBe(true);
        expect(one.componentOf(0)).toBe(one.componentOf(3));
    });

    test("the steps it keeps stay right while the ground changes", () => {
        const map = mapFrom(Array.from({ length: 24 }, () => ".".repeat(24)));
        const nav = new NavMap(map);
        const layers = [1, 2, 3].map((width) => nav.layer("tracked", width));
        const rng = createSeededRng(5);
        const pick = (n) => Math.floor(rng() * n);
        for (let round = 0; round < 40; round++) {
            const x = pick(24);
            const y = pick(24);
            if (round % 3 === 0) map.setElevation(x, y, pick(3));
            else map.setTerrain(x, y, round % 3 === 1 ? TERRAIN.CLIFF : TERRAIN.GROUND);
            nav.refresh(x, y, x, y);
            const wrong = [];
            for (const layer of layers) {
                for (let i = 0; i < 24 * 24 * 8; i++) {
                    const d = i % 8;
                    const tx = (i >> 3) % 24;
                    const ty = Math.floor((i >> 3) / 24);
                    if (layer.canStep(tx, ty, d) !== layer.findStep(tx, ty, d)) wrong.push([layer.width, tx, ty, d]);
                }
            }
            expect(wrong).toEqual([]);
        }
    });

    test("areas joined only by a 2-tile gap are separate for a 3-tile vehicle", () => {
        const rows = Array.from({ length: 40 }, (_, y) => {
            const wall = y === 20 || y === 21 ? "" : "#";
            return ".".repeat(20) + (wall || ".") + ".".repeat(19);
        });
        const map = mapFrom(rows);
        const nav = new NavMap(map);
        const joined = (width) => {
            const layer = nav.layer("tracked", width);
            return layer.componentOf(tileOf(map, 5, 5)) === layer.componentOf(tileOf(map, 30, 30));
        };
        expect(joined(1)).toBe(true);
        expect(joined(2)).toBe(true);
        expect(joined(3)).toBe(false);
    });

    test("a base that grows and is shot down again leaves the same sectors as a map built from scratch", () => {
        const map = battlefield(96);
        const nav = new NavMap(map);
        const widths = [1, 2, 3];
        widths.forEach((w) => nav.layer("tracked", w));
        const dump = (n) => widths.map((w) => n.layer("tracked", w).sectors.map(({ nodes, links, dist }) => ({ nodes, links, dist })));
        const rng = createSeededRng(7);
        const pick = (most) => Math.floor(rng() * most);
        const standing = [];
        for (let i = 1; i <= 40; i++) {
            if (standing.length > 8 && i % 3 === 0) {
                const [id, x, y, size] = standing.splice(pick(standing.length), 1)[0];
                map.clearBuildingOccupancy(id);
                nav.refresh(x, y, x + size - 1, y + size - 1);
                continue;
            }
            const size = 2 + pick(4);
            const [x, y] = [pick(96 - size), pick(96 - size)];
            if (standing.some(([, ox, oy, other]) => x < ox + other && ox < x + size && y < oy + other && oy < y + size)) continue;
            map.setBuildingOccupancy(i, x, y, size, size);
            nav.refresh(x, y, x + size - 1, y + size - 1);
            standing.push([i, x, y, size]);
        }
        expect(standing.length).toBeGreaterThan(8);
        expect(dump(nav)).toEqual(dump(new NavMap(map)));
    });

    test("updating after a building gives the same result as building from scratch", () => {
        const map = battlefield(96);
        const nav = new NavMap(map);
        const widths = [1, 2, 3];
        widths.forEach((w) => nav.layer("tracked", w));
        const dump = (n) => widths.map((w) => {
            const layer = n.layer("tracked", w);
            return {
                clear: layer.clear, labels: layer.labels, component: layer.component,
                sectors: layer.sectors.map(({ nodes, links, dist }) => ({ nodes, links, dist }))
            };
        });
        const spots = [[SECTOR - 2, SECTOR - 2], [40, 47], [0, 0], [91, 91]];
        spots.forEach(([x, y], i) => {
            map.setBuildingOccupancy(i + 1, x, y, 5, 5);
            nav.refresh(x, y, x + 4, y + 4);
        });
        expect(dump(nav)).toEqual(dump(new NavMap(map)));
        map.clearBuildingOccupancy(2);
        nav.refresh(40, 47, 44, 51);
        expect(dump(nav)).toEqual(dump(new NavMap(map)));
    });
});
