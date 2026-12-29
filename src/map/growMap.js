import { TERRAIN, TILE_FLAGS, TERRAIN_COST } from "./TileMap.js";
import { NavMap } from "../pathfinding/NavMap.js";
import { shiftBolideCrater, shiftMarineOilSeep } from "./mapFeatures.js";

/** Tiles of free ground the largest vehicle needs from side to side: the builder at three times its old size. */
export const LARGEST_VEHICLE_WIDTH = 3;
/** Tiles of open water a cruiser needs when keeping a sea connected across a grown map border (NV08). */
export const CRUISER_SEAM_WIDTH = 4;

/**
 * Double a map in one direction (see TileMap.grow) and make sure the largest
 * tracked vehicle can drive onto the new ground: where a cliff or water walls
 * it off, one pass is opened.
 *
 * Returns the MapShift, with `seam`: `open` is false if no way could be made
 * (one part has no room for the vehicle, or buildings fill the whole edge),
 * and `changed` lists the tiles, as { tx, ty }, that were cleared for the pass.
 */
export function growMap(map, direction, ground = null, features = null) {
    const shift = map.grow(direction, ground);
    shift.seam = openSeam(map, shift, LARGEST_VEHICLE_WIDTH);
    shift.waterSeam = openWaterSeam(map, shift, CRUISER_SEAM_WIDTH);
    for (const { tx, ty } of [...shift.seam.changed, ...shift.waterSeam.changed]) {
        const idx = map.index(tx, ty);
        if (map.terrain[idx] !== TERRAIN.WATER) {
            map.waterDepth[idx] = 0;
        } else if (map.waterDepth[idx] === 0) {
            map.waterDepth[idx] = 1;
        }
        map.ground?.sanitizeTile(tx, ty);
    }
    if (features && Array.isArray(features.marineOilSeeps)) {
        shift.marineOilSeeps = features.marineOilSeeps.map((seep) => shiftMarineOilSeep(seep, shift));
    }
    if (features && Array.isArray(features.bolideCraters)) {
        shift.bolideCraters = features.bolideCraters.map((crater) => shiftBolideCrater(crater, shift));
    }
    return shift;
}

function openSeam(map, shift, width) {
    const layer = new NavMap(map).layer("tracked", width);
    const { inner, outer } = mainGrounds(layer, map, shift, width);
    if (inner < 0 || outer < 0) return { open: false, changed: [] };
    if (inner === outer) return { open: true, changed: [] };

    const { dx, dy, oldWidth, oldHeight } = shift;
    const right = dx + oldWidth;
    const bottom = dy + oldHeight;
    // The edges of the old map with new ground behind them. `low` is the ground on their west or north side
    const edges = [
        { sideways: true, seam: dx, low: outer, high: inner, there: dx > 0 },
        { sideways: true, seam: right, low: inner, high: outer, there: right < map.width },
        { sideways: false, seam: dy, low: outer, high: inner, there: dy > 0 },
        { sideways: false, seam: bottom, low: inner, high: outer, there: bottom < map.height }
    ];
    // Shortest straight pass across any of them, the one nearest the middle of its edge if several are
    let best = null;
    for (const { sideways, seam, low, high, there } of edges) {
        if (!there) continue;
        // `out` runs from the west or north side of the map across the edge
        const at = (out, along) => (sideways ? along * map.width + out : out * map.width + along);
        const depth = sideways ? map.width : map.height;
        const start = sideways ? dy : dx;
        const length = sideways ? oldHeight : oldWidth;
        for (let along = start; along <= start + length - width; along++) {
            let from = seam - width;
            while (from >= 0 && layer.componentOf(at(from, along)) !== low) from--;
            let to = seam;
            while (to <= depth - width && layer.componentOf(at(to, along)) !== high) to++;
            if (from < 0 || to > depth - width) continue;
            const offCentre = Math.abs(2 * (along - start) + width - length);
            if (best && (to - from > best.to - best.from
                || (to - from === best.to - best.from && offCentre >= best.offCentre))) continue;
            if (hasBuilding(map, at, from, to + width, along, width)) continue;
            best = { at, from, to, along, offCentre };
        }
    }
    if (!best) return { open: false, changed: [] };
    return { open: true, changed: openPass(map, best.at, best.from, best.to + width, best.along, width) };
}

/** Keep water connected across the grown border when both old and new ground contain water (NV08). */
function openWaterSeam(map, shift, width) {
    const layer = new NavMap(map).layer("naval", width);
    const { inner, outer } = mainGrounds(layer, map, shift, width);
    if (inner < 0 || outer < 0) return { open: true, changed: [] };
    if (inner === outer) return { open: true, changed: [] };

    const { dx, dy, oldWidth, oldHeight } = shift;
    const right = dx + oldWidth;
    const bottom = dy + oldHeight;
    const edges = [
        { sideways: true, seam: dx, low: outer, high: inner, there: dx > 0 },
        { sideways: true, seam: right, low: inner, high: outer, there: right < map.width },
        { sideways: false, seam: dy, low: outer, high: inner, there: dy > 0 },
        { sideways: false, seam: bottom, low: inner, high: outer, there: bottom < map.height }
    ];
    let best = null;
    for (const { sideways, seam, low, high, there } of edges) {
        if (!there) continue;
        const at = (out, along) => (sideways ? along * map.width + out : out * map.width + along);
        const depth = sideways ? map.width : map.height;
        const start = sideways ? dy : dx;
        const length = sideways ? oldHeight : oldWidth;
        for (let along = start; along <= start + length - width; along++) {
            let from = seam - width;
            while (from >= 0 && layer.componentOf(at(from, along)) !== low) from--;
            let to = seam;
            while (to <= depth - width && layer.componentOf(at(to, along)) !== high) to++;
            if (from < 0 || to > depth - width) continue;
            const offCentre = Math.abs(2 * (along - start) + width - length);
            if (best && (to - from > best.to - best.from
                || (to - from === best.to - best.from && offCentre >= best.offCentre))) continue;
            if (hasBuilding(map, at, from, to + width, along, width)) continue;
            best = { at, from, to, along, offCentre };
        }
    }
    if (!best) return { open: false, changed: [] };
    const changed = new Set();
    for (let out = best.from; out < best.to + width; out++) {
        for (let w = 0; w < width; w++) {
            const i = best.at(out, best.along + w);
            if (map.terrain[i] === TERRAIN.WATER && !(map.flags[i] & TILE_FLAGS.IMPASSABLE)) continue;
            map.terrain[i] = TERRAIN.WATER;
            map.flags[i] &= ~(TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP);
            changed.add(i);
        }
    }
    return { open: true, changed: [...changed].map((i) => ({ tx: i % map.width, ty: Math.floor(i / map.width) })) };
}

/** The largest connected areas a vehicle can reach on the old ground and on the new, or -1. */
function mainGrounds(layer, map, { dx, dy, oldWidth, oldHeight }, width) {
    const innerSizes = new Map();
    const outerSizes = new Map();
    for (let y = 0; y <= map.height - width; y++) {
        for (let x = 0; x <= map.width - width; x++) {
            const component = layer.componentOf(y * map.width + x);
            if (component < 0) continue;
            const apart = x + width <= dx || x >= dx + oldWidth || y + width <= dy || y >= dy + oldHeight;
            const within = x >= dx && x + width <= dx + oldWidth && y >= dy && y + width <= dy + oldHeight;
            const sizes = apart ? outerSizes : within ? innerSizes : null;
            if (sizes) sizes.set(component, (sizes.get(component) || 0) + 1);
        }
    }
    const largest = (sizes) => {
        let main = -1;
        for (const [component, size] of sizes) {
            if (main < 0 || size > sizes.get(main)) main = component;
        }
        return main;
    };
    return { inner: largest(innerSizes), outer: largest(outerSizes) };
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
