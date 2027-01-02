/** M98, M99: one night for ground and buildings, and lamps whose light stops at walls and cliffs. */

import { World } from "../../ecs/World.js";
import { BuildingComponent, SpriteComponent, TransformComponent } from "../../ecs/Component.js";
import { TileMap } from "../../map/TileMap.js";
import { entityTintAt, getDayNightClock, groundTintAt, isSearchlightType, terrainTintAt } from "../../game/dayNight.js";
import { buildingHeightTiles, castFan, castRay, searchCircle, searchLamp, standingOnTiles } from "../lightRays.js";

const T = 48;
const EAST = 0;
const WEST = Math.PI;

function landWith(edit = () => {}) {
    const map = new TileMap({ width: 32, height: 12, tileSize: T });
    for (let y = 0; y < 12; y++) for (let x = 0; x < 32; x++) edit(map, x, y);
    return map;
}

const nothing = () => 0;
const wall = (height, from = 10, to = from) => (tx) => (tx >= from && tx <= to ? height : 0);
const isLit = ({ lit }, far) => lit.some(([from, to]) => far >= from && far <= to);

describe("castRay (M99)", () => {
    const lamp = { tileMap: null, heightAt: nothing, x: 5.5, y: 5.5, lamp: 1.7, reach: 10 };

    test("lights open ground as far as it reaches", () => {
        expect(castRay(lamp, EAST)).toEqual({ lit: [[0, 10]], isStopped: false });
    });

    test("ends at a building taller than the lamp", () => {
        const ray = castRay({ ...lamp, heightAt: wall(3) }, EAST);
        expect(ray.isStopped).toBe(true);
        expect(isLit(ray, 4)).toBe(true);
        expect(isLit(ray, 5.5)).toBe(false); // behind the wall at 4.5 tiles
        expect(isLit(ray, 9)).toBe(false);
    });

    test("goes on over a low building and leaves a short shadow behind it", () => {
        const ray = castRay({ ...lamp, heightAt: wall(0.6) }, EAST);
        expect(ray.isStopped).toBe(false);
        expect(isLit(ray, 4)).toBe(true);
        expect(isLit(ray, 6)).toBe(false);
        expect(isLit(ray, 9.5)).toBe(true);
    });

    test("a lower lamp leaves a longer shadow", () => {
        const dark = (height) => castRay({ ...lamp, lamp: height, reach: 30, heightAt: wall(0.6) }, EAST).lit[1][0];
        expect(dark(1.2)).toBeGreaterThan(dark(2.5));
    });

    test("stops at the foot of a cliff", () => {
        const tileMap = landWith((map, x, y) => x >= 10 && map.setElevation(x, y, 2));
        const ray = castRay({ ...lamp, tileMap }, EAST);
        expect(ray.isStopped).toBe(true);
        expect(isLit(ray, 4)).toBe(true);
        expect(isLit(ray, 6)).toBe(false);
    });

    test("from a plateau it is dark right below the edge and light farther out", () => {
        const tileMap = landWith((map, x, y) => x >= 16 && map.setElevation(x, y, 2));
        const ray = castRay({ ...lamp, tileMap, x: 20.5, reach: 18 }, WEST);
        expect(ray.isStopped).toBe(false);
        expect(isLit(ray, 4)).toBe(true);
        expect(isLit(ray, 5.2)).toBe(false);
        expect(isLit(ray, 12)).toBe(true);
    });
});

describe("the preview of a tower (M99)", () => {
    test("shows the ground that the beam lights later", () => {
        const tileMap = landWith((map, x, y) => x >= 20 && map.setElevation(x, y, 2));
        const standing = new Map([[5 * 65536 + 12, { height: 3, id: 1 }], [7 * 65536 + 14, { height: 0.6, id: 2 }]]);
        const place = { tileMap, x: 15.5, y: 5.5, ...searchLamp(9, "searchlight-tower") };
        const circle = searchCircle({ ...place, standing }, 15 * 8);
        const heightAt = (tx, ty) => standing.get(ty * 65536 + tx)?.height ?? 0;
        // The beam covers 24 degrees with 8 rays, like 8 of the 120 rays of the circle
        for (const at of [0, 40, 77]) {
            const beam = castFan({ ...place, heightAt }, circle[at].start + Math.PI / 15, (Math.PI * 2) / 15, 8);
            beam.forEach(({ lit }, i) => expect(lit).toEqual(circle[at + i].lit));
        }
    });

    test("the lamp of the built tower stands as high as in the preview", () => {
        expect(searchLamp(9, "guard-tower")).toEqual(searchLamp(9, null, 81 / 48));
        expect(isSearchlightType("searchlight-tower")).toBe(true);
        expect(isSearchlightType("barracks")).toBe(false);
    });
});

describe("what stands in the light (M99)", () => {
    function building(world, x, y, { isHidden = false } = {}) {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x * T, y * T));
        const part = new BuildingComponent("barracks", "a", 1000);
        part.footprintWidth = part.footprintHeight = 2 * T;
        entity.addComponent(part);
        const look = new SpriteComponent();
        if (isHidden) look.sprite = { visible: false };
        entity.addComponent(look);
        return entity;
    }

    test("covers the tiles of each building, and leaves out what the fog hides", () => {
        const world = new World();
        const { id } = building(world, 5, 5);
        building(world, 20, 5, { isHidden: true });
        const standing = standingOnTiles(world.entities, T, () => 1.5);
        expect([...standing.keys()].sort()).toEqual([4, 5].flatMap((y) => [4, 5].map((x) => y * 65536 + x)).sort());
        expect(standing.get(4 * 65536 + 4)).toEqual({ height: 1.5, id });
    });

    test("towers are taller than pillboxes, and flat things have no height", () => {
        const size = { width: 1, height: 1 };
        expect(buildingHeightTiles("guard-tower", size)).toBeGreaterThan(buildingHeightTiles("pillbox", size));
        expect(buildingHeightTiles("runway", { ...size, flat: true })).toBe(0);
    });
});

describe("one night for everything (M98)", () => {
    const midnight = getDayNightClock(0, { mode: "night" });
    const channels = (tint) => [tint >> 16, (tint >> 8) & 255, tint & 255];

    test("without lamps the ground and what stands on it take the colour of the night", () => {
        expect(groundTintAt(midnight, midnight.ambientLight)).toBe(terrainTintAt(midnight));
    });

    test("under a lamp they keep at least 85% of the colours of the day", () => {
        for (const part of channels(groundTintAt(midnight, 1))) expect(part / 255).toBeGreaterThanOrEqual(0.85);
    });

    test("units stay lighter than the ground that they stand on", () => {
        channels(entityTintAt(midnight, midnight.ambientLight)).forEach((part, i) => {
            expect(part).toBeGreaterThan(channels(groundTintAt(midnight, midnight.ambientLight))[i]);
        });
    });

    test("by day nothing changes", () => {
        expect(groundTintAt({ ...midnight, sunlight: 1 }, 1)).toBe(0xffffff);
    });
});
