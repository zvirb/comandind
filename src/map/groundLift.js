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
import { resolveCliffTileAt } from "../mapgen/tileSockets.js";

/** Px of screen lift for each height level (a tile is 48 px: a third of a tile, like a cliff piece). */
export const DEFAULT_LIFT_PX_PER_LEVEL = 16;
/** Share of black laid over a pit floor for each level below 0. */
export const DEFAULT_PIT_SHADE_PER_LEVEL = 0.12;
/** Px of cliff shadow thrown to the lower right for each level a cliff drops. */
export const DEFAULT_CLIFF_SHADOW_PX_PER_LEVEL = 10;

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

/** Px that the rock of a step throws its shadow to the lower right (the sun stands upper left). */
export const cliffShadowPx = () => settings.cliffShadowPxPerLevel;

/** Direction up the slope from the lower tile of a ramp, as [dx, dy], or null. */
function upSlope(tileMap, x, y) {
    if ((flagsAt(tileMap, x, y) & TILE_FLAGS.RAMP) === 0) return null;
    const own = terrainHeightAt(tileMap, x, y);
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        if (!inBounds(tileMap, x + dx, y + dy) || (flagsAt(tileMap, x + dx, y + dy) & TILE_FLAGS.RAMP) === 0) continue;
        if (terrainHeightAt(tileMap, x + dx, y + dy) === own + 1 && isSmoothStep(tileMap, x, y, x + dx, y + dy)) return [dx, dy];
    }
    return null;
}

const rockName = (tileMap, solid, tx, ty) => {
    const name = resolveCliffTileAt(solid, null, tx, ty, tileMap.width | 0, tileMap.height | 0)?.animation ?? null;
    return name === "plateau" || name === "ground" ? null : name;
};

/**
 * The cliff rock that a step in height needs on this tile (M100): a list of
 * `{ name, fade }`, empty on level ground. A plateau is only a number in
 * `terrainHeight`; this gives its rim the same rock as a tile of the kind CLIFF.
 * `name` is an animation of `n-cliffs`. Rock stands on the upper tile of each
 * step that cannot be driven over, never across a ramp. Beside a ramp it sinks
 * into the slope: there `fade` is the direction [dx, dy] in which it runs out.
 */
export function heightRocksAt(tileMap, tx, ty) {
    const rocks = [];
    if (!inBounds(tileMap, tx, ty)) return rocks;
    const own = terrainHeightAt(tileMap, tx, ty);
    const highFrom = (level) => (x, y) => inBounds(tileMap, x, y) && terrainHeightAt(tileMap, x, y) >= level;
    const leadsUp = (x, y, level) => inBounds(tileMap, x, y) && terrainHeightAt(tileMap, x, y) === level - 1 && upSlope(tileMap, x, y) !== null;
    if (own > 0) {
        const high = highFrom(own);
        const smooth = (x, y) => inBounds(tileMap, x, y) && isSmoothStep(tileMap, tx, ty, x, y);
        const solid = (x, y) => high(x, y) || (x === tx || y === ty
            ? smooth(x, y)
            // Across a corner: the lower part of a ramp that starts beside this tile
            : leadsUp(x, y, own) && ((high(tx, y) && isSmoothStep(tileMap, tx, y, x, y)) || (high(x, ty) && isSmoothStep(tileMap, x, ty, x, y))));
        const name = rockName(tileMap, solid, tx, ty);
        if (name) rocks.push({ name, fade: null });
    }
    const up = own >= 0 ? upSlope(tileMap, tx, ty) : null;
    if (up) {
        const level = own + 1;
        const high = highFrom(level);
        const solid = (x, y) => {
            const below = up[0] !== 0 ? x - tx === -up[0] : y - ty === -up[1];
            const px = below ? x + up[0] : x; // the foot is as wide as the ramp here
            const py = below ? y + up[1] : y;
            return (px === tx && py === ty) || high(px, py) || leadsUp(px, py, level);
        };
        const name = rockName(tileMap, solid, tx, ty);
        if (name) rocks.push({ name, fade: [0 - up[0], 0 - up[1]] });
    }
    return rocks;
}

/**
 * How a ramp tile lies to the sun (upper left), for a soft shade over the slope:
 * `{ axis: "x"|"y", from, to, dark }`. `from` and `to` are the part of the whole
 * slope (0 at its top, 1 at its foot) that this tile covers from its low
 * coordinate to its high one, `dark` is whether it falls away from the sun.
 * Null off ramps, in pits (their ramps have drawings) and where no step is.
 */
export function rampSlopeAt(tileMap, tx, ty) {
    if (!inBounds(tileMap, tx, ty)) return null;
    const flags = flagsAt(tileMap, tx, ty);
    const own = terrainHeightAt(tileMap, tx, ty);
    if ((flags & TILE_FLAGS.RAMP) === 0 || own < 0) return null;
    const ways = [];
    if ((flags & RAMP_AXES) === 0 || (flags & TILE_FLAGS.RAMP_EW)) ways.push(["x", 1, 0]);
    if ((flags & RAMP_AXES) === 0 || (flags & TILE_FLAGS.RAMP_NS)) ways.push(["y", 0, 1]);
    for (const [axis, dx, dy] of ways) {
        for (const way of [-1, 1]) {
            const nx = tx + dx * way;
            const ny = ty + dy * way;
            if (!inBounds(tileMap, nx, ny) || (flagsAt(tileMap, nx, ny) & TILE_FLAGS.RAMP) === 0) continue;
            const other = terrainHeightAt(tileMap, nx, ny);
            if (other === own || other < 0 || !isSmoothStep(tileMap, tx, ty, nx, ny)) continue;
            const upper = own > other;
            const fallsForward = upper === (way === 1); // down towards +x or +y, away from the sun
            const first = way === 1; // this tile is the half with the lower coordinate
            const [from, to] = fallsForward ? (first ? [0, 0.5] : [0.5, 1]) : (first ? [1, 0.5] : [0.5, 0]);
            return { axis, from, to, dark: fallsForward };
        }
    }
    return null;
}
