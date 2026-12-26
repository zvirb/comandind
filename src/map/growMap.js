import { TERRAIN, TILE_FLAGS, TERRAIN_COST } from "./TileMap.js";
import { NavMap } from "../pathfinding/NavMap.js";
import { shiftMarineOilSeep } from "./mapFeatures.js";

/** Tiles of free ground the largest vehicle needs from side to side: the builder at three times its old size. */
export const LARGEST_VEHICLE_WIDTH = 3;

/**
 * Add an area to a map and make sure the largest tracked vehicle can drive
 * into it: where a cliff or water walls it off, one pass is opened.
 *
 * Returns the MapShift, with `seam`: `open` is false if no way could be made
 * (one side has no room for the vehicle, or buildings fill the whole edge),
 * and `changed` lists the tiles, as { tx, ty }, that were cleared for the pass.
 */
export function growMap(map, side, area, features = null) {
    const shift = map.grow(side, area);
    shift.seam = openSeam(map, shift, LARGEST_VEHICLE_WIDTH);
    if (features && Array.isArray(features.marineOilSeeps)) {
        shift.marineOilSeeps = features.marineOilSeeps.map((seep) => shiftMarineOilSeep(seep, shift));
    }
    return shift;
}

function openSeam(map, shift, width) {
    const layer = new NavMap(map).layer("tracked", width);
    // Look at the map along the way in: `out` runs from the west or north edge across the seam
    const sideways = map.width !== shift.oldWidth;
    const depth = sideways ? map.width : map.height;
    const length = sideways ? map.height : map.width;
    const seam = shift.side === "east" ? shift.oldWidth
        : shift.side === "south" ? shift.oldHeight
            : shift.dx + shift.dy;
    const at = (out, along) => (sideways ? along * map.width + out : out * map.width + along);

    const near = mainGround(layer, at, 0, seam - width, length - width);
    const far = mainGround(layer, at, seam, depth - width, length - width);
    if (near < 0 || far < 0) return { open: false, changed: [] };
    if (near === far) return { open: true, changed: [] };

    // Shortest straight pass between the two sides, the one nearest the middle if several are
    let best = null;
    for (let along = 0; along <= length - width; along++) {
        let from = seam - width;
        while (from >= 0 && layer.componentOf(at(from, along)) !== near) from--;
        let to = seam;
        while (to <= depth - width && layer.componentOf(at(to, along)) !== far) to++;
        if (from < 0 || to > depth - width) continue;
        const offCentre = Math.abs(2 * along + width - length);
        if (best && (to - from > best.to - best.from
            || (to - from === best.to - best.from && offCentre >= best.offCentre))) continue;
        if (hasBuilding(map, at, from, to + width, along, width)) continue;
        best = { from, to, along, offCentre };
    }
    if (!best) return { open: false, changed: [] };
    return { open: true, changed: openPass(map, at, best.from, best.to + width, best.along, width) };
}

/** The largest connected area a vehicle can reach inside a strip of the map, or -1. */
function mainGround(layer, at, out0, out1, along1) {
    const sizes = new Map();
    for (let out = out0; out <= out1; out++) {
        for (let along = 0; along <= along1; along++) {
            const component = layer.componentOf(at(out, along));
            if (component >= 0) sizes.set(component, (sizes.get(component) || 0) + 1);
        }
    }
    let main = -1;
    for (const [component, size] of sizes) {
        if (main < 0 || size > sizes.get(main)) main = component;
    }
    return main;
}

function hasBuilding(map, at, out0, out1, along, width) {
    for (let out = out0; out < out1; out++) {
        for (let w = 0; w < width; w++) {
            if (map.buildingGrid[at(out, along + w)] !== 0) return true;
        }
    }
    return false;
}

/** Bridge water, clear cliffs and trees, and put ramps where the height changes. */
function openPass(map, at, out0, out1, along, width) {
    const changed = new Set();
    for (let out = out0; out < out1; out++) {
        for (let w = 0; w < width; w++) {
            const i = at(out, along + w);
            if (Number.isFinite(TERRAIN_COST.tracked[map.terrain[i]]) && !(map.flags[i] & TILE_FLAGS.IMPASSABLE)) continue;
            if (map.terrain[i] === TERRAIN.WATER) map.terrain[i] = TERRAIN.BRIDGE;
            else if (!Number.isFinite(TERRAIN_COST.tracked[map.terrain[i]])) map.terrain[i] = TERRAIN.GROUND;
            map.flags[i] &= ~TILE_FLAGS.IMPASSABLE;
            changed.add(i);
        }
    }
    const ramp = (a, b) => {
        if (map.elevation[a] === map.elevation[b]) return;
        for (const i of [a, b]) {
            if (map.flags[i] & TILE_FLAGS.RAMP) continue;
            map.flags[i] |= TILE_FLAGS.RAMP;
            changed.add(i);
        }
    };
    for (let out = out0; out < out1; out++) {
        for (let w = 0; w < width; w++) {
            if (out + 1 < out1) ramp(at(out, along + w), at(out + 1, along + w));
            if (w + 1 < width) ramp(at(out, along + w), at(out, along + w + 1));
        }
    }
    return [...changed].map((i) => ({ tx: i % map.width, ty: Math.floor(i / map.width) }));
}
