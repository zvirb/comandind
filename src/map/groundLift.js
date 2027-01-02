/**
 * How far above or below its place on the flat map the ground is shown (M69).
 *
 * The same idea as `src/ecs/air/flightHeight.js`, for land: a tile on a `+2`
 * plateau is drawn `2 * stepPx` higher on the screen, a `-1` pit bench one step
 * lower. Only for show: the match runs on the flat 2D grid, no component or
 * saved state changes, and `hashSimState` never sees any of this.
 *
 * Pure: no DOM, PIXI, wall-clock timers or Math.random.
 */

import { TILE_FLAGS } from "./TileMap.js";
import { terrainHeightAt } from "./terrainHeight.js";

/** Px of screen lift for each height level (a tile is 48 px: a third of a tile, like a cliff piece). */
export const DEFAULT_LIFT_PX_PER_LEVEL = 16;
/** Share of black laid over a pit floor for each level below 0. */
export const DEFAULT_PIT_SHADE_PER_LEVEL = 0.12;
/** Px of cliff shadow thrown to the lower right for each level a cliff drops. */
export const DEFAULT_CLIFF_SHADOW_PX_PER_LEVEL = 10;
/** Darkest a cliff shadow gets. */
const CLIFF_SHADOW_ALPHA = 0.32;

const RAMP_AXES = TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW;

let settings = {
    liftPxPerLevel: DEFAULT_LIFT_PX_PER_LEVEL,
    pitShadePerLevel: DEFAULT_PIT_SHADE_PER_LEVEL,
    cliffShadowPxPerLevel: DEFAULT_CLIFF_SHADOW_PX_PER_LEVEL
};

const finite = (value, fallback) => (Number.isFinite(value) ? value : fallback);

/** Read `rules.terrainHeight` (`liftPxPerLevel`, `pitShadePerLevel`, `cliffShadowPxPerLevel`). */
export function groundLiftSettings(terrainHeightRules = null) {
    return {
        liftPxPerLevel: finite(terrainHeightRules?.liftPxPerLevel, DEFAULT_LIFT_PX_PER_LEVEL),
        pitShadePerLevel: finite(terrainHeightRules?.pitShadePerLevel, DEFAULT_PIT_SHADE_PER_LEVEL),
        cliffShadowPxPerLevel: finite(terrainHeightRules?.cliffShadowPxPerLevel, DEFAULT_CLIFF_SHADOW_PX_PER_LEVEL)
    };
}

/** Set the numbers the renderer uses, from `rules.terrainHeight`, once a match starts. */
export function configureGroundLift(terrainHeightRules = null) {
    settings = groundLiftSettings(terrainHeightRules);
    return settings;
}

export const currentGroundLiftSettings = () => settings;

const flagsAt = (tileMap, tx, ty) => {
    const flags = tileMap?.flags;
    if (!flags) return 0;
    const w = tileMap.width | 0;
    if (tx < 0 || ty < 0 || tx >= w || ty >= (tileMap.height | 0)) return 0;
    return flags[ty * w + tx] | 0;
};

const inBounds = (tileMap, tx, ty) => tx >= 0 && ty >= 0 && tx < (tileMap.width | 0) && ty < (tileMap.height | 0);

/** Whether a vehicle can roll from tile a to its 4-neighbour b: the step between them is a slope, not a wall. */
function isSmoothStep(tileMap, ax, ay, bx, by) {
    if (typeof tileMap.isCliffEdge === "function") return !tileMap.isCliffEdge(ax, ay, bx, by);
    // Plain height grids: a ramp tile on either side of a one-level step
    const diff = Math.abs(terrainHeightAt(tileMap, ax, ay) - terrainHeightAt(tileMap, bx, by));
    if (diff !== 1) return diff === 0;
    return ((flagsAt(tileMap, ax, ay) | flagsAt(tileMap, bx, by)) & TILE_FLAGS.RAMP) !== 0;
}

/** Height of the ground where tile (tx, ty) meets its neighbour (tx + dx, ty + dy): halfway up a slope, its own height at a wall. */
function edgeLevel(tileMap, tx, ty, dx, dy, own) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (!inBounds(tileMap, nx, ny)) return own;
    const other = terrainHeightAt(tileMap, nx, ny);
    if (other === own || !isSmoothStep(tileMap, tx, ty, nx, ny)) return own;
    return (own + other) / 2;
}

/**
 * Level of the ground at a point of the map, in height levels. Whole numbers on
 * flat tiles; on a ramp it runs straight from the foot to the top, so a unit
 * climbs without a jump, also over ramps of several steps and across chunk borders.
 */
export function groundLevelAt(tileMap, worldX, worldY) {
    if (!tileMap) return 0;
    const size = tileMap.tileSize || 48;
    const fx = worldX / size;
    const fy = worldY / size;
    const w = tileMap.width | 0;
    const h = tileMap.height | 0;
    if (w <= 0 || h <= 0) return 0;
    const tx = Math.min(w - 1, Math.max(0, Math.floor(fx)));
    const ty = Math.min(h - 1, Math.max(0, Math.floor(fy)));
    const own = terrainHeightAt(tileMap, tx, ty);
    const flags = flagsAt(tileMap, tx, ty);
    if ((flags & TILE_FLAGS.RAMP) === 0) return own;
    const u = Math.min(1, Math.max(0, fx - tx));
    const v = Math.min(1, Math.max(0, fy - ty));
    const oriented = (flags & RAMP_AXES) !== 0;
    let level = own;
    if (!oriented || (flags & TILE_FLAGS.RAMP_EW) !== 0) {
        const west = edgeLevel(tileMap, tx, ty, -1, 0, own);
        const east = edgeLevel(tileMap, tx, ty, 1, 0, own);
        level += west + (east - west) * u - own;
    }
    if (!oriented || (flags & TILE_FLAGS.RAMP_NS) !== 0) {
        const north = edgeLevel(tileMap, tx, ty, 0, -1, own);
        const south = edgeLevel(tileMap, tx, ty, 0, 1, own);
        level += north + (south - north) * v - own;
    }
    return level;
}

/** Px higher on the screen than its place on the map that the ground at a point is shown (negative in pits). */
export function groundLiftAt(tileMap, worldX, worldY, stepPx = settings.liftPxPerLevel) {
    const lift = groundLevelAt(tileMap, worldX, worldY) * stepPx;
    return lift === 0 ? 0 : lift; // never -0
}

/** Black laid over a tile of this level: deeper pit floors are darker, plain and high ground none. */
export function pitShadeAlpha(level, perLevel = settings.pitShadePerLevel) {
    if (!(level < 0)) return 0;
    return Math.min(0.6, -level * perLevel);
}

/**
 * Cliff shadow falling into tile (tx, ty) from higher ground to its upper left
 * (the sun stands upper left). Returns `{ west, north, alpha }`: how many px from
 * its west and its north edge lie in shadow. A shadow longer than a tile reaches
 * on into the next one, and heights are read from the whole map, so shadows
 * carry over chunk borders. Ramps throw none: they are slopes, not walls. None
 * falls into a pit: its rounded edges are drawn with their own shade, and a
 * square shadow beside them showed as dark bars.
 */
export function cliffShadowInto(tileMap, tx, ty, { pxPerLevel = settings.cliffShadowPxPerLevel, maxReach = 3 } = {}) {
    const out = { west: 0, north: 0, alpha: CLIFF_SHADOW_ALPHA };
    if (!tileMap || !inBounds(tileMap, tx, ty)) return out;
    const size = tileMap.tileSize || 48;
    const own = terrainHeightAt(tileMap, tx, ty);
    if (own < 0) return out;
    for (const [dx, dy, side] of [[-1, 0, "west"], [0, -1, "north"]]) {
        for (let k = 1; k <= maxReach; k++) {
            const cx = tx + dx * k;
            const cy = ty + dy * k;
            if (!inBounds(tileMap, cx, cy)) break;
            const caster = terrainHeightAt(tileMap, cx, cy);
            const drop = caster - own;
            if (drop <= 0) continue;
            // The wall is between the caster and the next tile towards this one
            if (isSmoothStep(tileMap, cx, cy, cx - dx, cy - dy)) continue;
            const reach = drop * pxPerLevel - (k - 1) * size;
            if (reach > out[side]) out[side] = Math.min(size, reach);
        }
    }
    return out;
}
