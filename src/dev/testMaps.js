import { TileMap, TERRAIN } from "../map/TileMap.js";
import { createSeededRng } from "../core/fixedPoint.js";

/** Maps for tests and benchmarks; the game itself never loads this file. */

/** Build a map from rows of characters: `#` cliff, `~` water, `=` road, `^` trees, `b` bridge, anything else ground. */
export function mapFrom(rows, tileSize = 48) {
    const map = new TileMap({ width: rows[0].length, height: rows.length, tileSize });
    rows.forEach((row, y) => [...row].forEach((c, x) => {
        if (c === "#") map.setTerrain(x, y, TERRAIN.CLIFF);
        if (c === "~") map.setTerrain(x, y, TERRAIN.WATER);
        if (c === "=") map.setTerrain(x, y, TERRAIN.ROAD);
        if (c === "^") map.setTerrain(x, y, TERRAIN.TREES);
        if (c === "b") map.setTerrain(x, y, TERRAIN.BRIDGE);
    }));
    return map;
}

/** Square map with lakes, cliff walls and roads, the same for the same seed. Two corners are open. */
export function battlefield(size, seed = 7) {
    const map = new TileMap({ width: size, height: size });
    const rng = createSeededRng(seed);
    const at = (n) => Math.floor(rng() * n);
    const fill = (x, y, w, h, terrain) => {
        for (let ty = y; ty < y + h; ty++) {
            for (let tx = x; tx < x + w; tx++) map.setTerrain(tx, ty, terrain);
        }
    };
    for (let i = 0; i < Math.floor((size * size) / 700); i++) {
        const long = 6 + at(26);
        const thick = 1 + at(4);
        const [w, h] = rng() < 0.5 ? [long, thick] : [thick, long];
        fill(at(size), at(size), w, h, rng() < 0.6 ? TERRAIN.CLIFF : TERRAIN.WATER);
    }
    for (let i = 0; i < size / 64; i++) {
        const y = at(size);
        for (let x = 0; x < size; x++) {
            if (map.getTerrain(x, y) === TERRAIN.GROUND) map.setTerrain(x, y, TERRAIN.ROAD);
        }
    }
    fill(0, 0, 16, 16, TERRAIN.GROUND);
    fill(size - 16, size - 16, 16, 16, TERRAIN.GROUND);
    return map;
}
