/** @jest-environment node */
import { TERRAIN } from "../../map/TileMap.js";
import { paintSlabEdge, SLAB_MARGIN } from "../roadGround.js";
import { ROAD_CLIMATE_PALETTES } from "../roadSurface.js";

const W = 40;
const options = { palette: ROAD_CLIMATE_PALETTES.temperate, tileSize: 24 };
function map() {
    const tiles = new Uint8Array(W * W).fill(TERRAIN.GROUND);
    for (let x = 2; x < 38; x++) for (let y = 10; y < 13; y++) tiles[y * W + x] = TERRAIN.ROAD;
    return { tiles, width: W, height: W };
}

describe("roads end at a building (B51)", () => {
    test("worn ground covers the road along the slab and runs out before the picture ends", () => {
        const art = paintSlabEdge(map(), { x: 18, y: 10, width: 3, height: 3 }, options);
        const alpha = (tx, ty) => art.pixels[(Math.floor((ty - 10 + SLAB_MARGIN) * 24) * art.width + Math.floor((tx - 18 + SLAB_MARGIN) * 24)) * 4 + 3];
        expect(alpha(17.9, 11.5)).toBeGreaterThan(150);
        expect(alpha(21.1, 11.5)).toBeGreaterThan(150);
        for (let y = 0; y < art.height; y++) {
            expect(art.pixels[(y * art.width) * 4 + 3]).toBe(0);
            expect(art.pixels[(y * art.width + art.width - 1) * 4 + 3]).toBe(0);
        }
    });

    test("nothing is painted away from a road, nor on water", () => {
        const grid = map();
        expect(paintSlabEdge(grid, { x: 18, y: 25, width: 3, height: 3 }, options)).toBeNull();
        grid.tiles.forEach((t, i) => { if (t === TERRAIN.GROUND) grid.tiles[i] = TERRAIN.WATER; });
        const art = paintSlabEdge(grid, { x: 18, y: 13, width: 3, height: 3 }, options);
        expect(art.pixels[((SLAB_MARGIN + 1) * 24 * art.width + 30) * 4 + 3]).toBe(0);
    });
});
