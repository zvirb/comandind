/** M107: the fine grain of the ground. M101: water, rock, ground and roads lie apart in lightness. */

import { TERRAIN } from "../../map/TileMap.js";
import { GRAIN_LOOKS, buildGrainPicture, grainMap, grainStrength, hasGrain } from "../grainMath.js";
import { ROAD_CLIMATE_PALETTES } from "../roadSurface.js";
import { WATER_BIOME_PALETTES, hexToRgbNorm } from "../waterMath.js";

/** Lightness from 0 to 100 (CIE L*). */
function lightness(rgb) {
    const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

describe("the grain (M107)", () => {
    const { data, size } = buildGrainPicture(128);
    const at = (x, y, channel) => data[(((y % size) + size) % size * size + ((x % size) + size) % size) * 4 + channel];

    test.each([["blades", 0], ["crumbs", 1], ["ripples", 2], ["crust", 3]])("%s leave the ground as light as it was", (_name, channel) => {
        let sum = 0;
        let most = 0;
        for (let i = channel; i < data.length; i += 4) {
            sum += data[i];
            most = Math.max(most, Math.abs(data[i] - 127.5));
        }
        expect(Math.abs(sum / (size * size) - 127.5)).toBeLessThan(3);
        expect(most).toBeGreaterThan(30); // and can be seen
    });

    test("it is the same every time and fits at its edges", () => {
        expect(buildGrainPicture(128).data).toEqual(data);
        const step = (x, channel) => {
            let sum = 0;
            for (let y = 0; y < size; y++) sum += Math.abs(at(x, y, channel) - at(x + 1, y, channel));
            return sum / size;
        };
        for (const channel of [2, 3]) expect(step(size - 1, channel)).toBeLessThan(step(40, channel) * 1.8);
    });

    test("each tile has the grain of its ground, and none runs over water and rock", () => {
        const tiles = [TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.SHORE, TERRAIN.ROAD, TERRAIN.WATER, TERRAIN.CLIFF];
        const map = grainMap({ tiles, width: 6, height: 1 });
        const pixels = tiles.map((_, i) => [...map.slice(i * 4, i * 4 + 4)]);
        expect(pixels).toEqual([[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [0, 0, 0, 255], [0, 0, 0, 0], [0, 0, 0, 0]]);
    });

    test("it fades out with the zoom, so that nothing flickers, and only the high graphics level has it", () => {
        expect(grainStrength(1)).toBe(1);
        expect(grainStrength(1 / 0.8)).toBeGreaterThan(0.5);
        expect(grainStrength(1 / 0.59)).toBe(0);
        expect(["low", "medium", "high", undefined].map(hasGrain)).toEqual([false, false, true, true]);
    });

    test("every climate has a look for each ground, whose parts add up to one", () => {
        for (const look of Object.values(GRAIN_LOOKS)) {
            for (const { mix } of Object.values(look)) expect(mix.reduce((a, b) => a + b)).toBeCloseTo(1);
        }
    });
});

describe("lightness of the land (M101)", () => {
    test.each(Object.keys(WATER_BIOME_PALETTES))("water of %s gets darker with its depth, and its waves are lighter", (climate) => {
        const { shallow, mid, deep, crest } = WATER_BIOME_PALETTES[climate];
        const [a, b, c, d] = [shallow, mid, deep, crest].map((hex) => lightness(hexToRgbNorm(hex)));
        expect(a).toBeGreaterThan(b);
        expect(b).toBeGreaterThan(c);
        expect(d).toBeGreaterThan(b);
    });

    test.each(["temperate", "desert"])("roads of %s are at least 8 steps lighter than the water", (climate) => {
        const road = lightness(ROAD_CLIMATE_PALETTES[climate].surface.map((c) => c / 255));
        expect(road - lightness(hexToRgbNorm(WATER_BIOME_PALETTES[climate].shallow))).toBeGreaterThan(8);
    });
});
