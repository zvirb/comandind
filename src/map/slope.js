/**
 * Slopes under vehicles and soldiers (U44).
 *
 * Two halves that never mix:
 * - `slopeAlong` and `slopeSpeedMultiplier` are part of the match: a vehicle
 *   is slower uphill and a little faster downhill. They read only the integer
 *   height grid and ramp flags (through `groundLevelAt`), so the same seed
 *   always gives the same result.
 * - `slopeGradient`, `tiltFromGradient`, `easeTilt` and `infantryLean` are only
 *   for show: how far a picture leans. They are kept outside the components
 *   (`setTilt` / `tiltOf`), never saved and never hashed.
 *
 * Pure: no DOM, PIXI, wall-clock timers or Math.random.
 */

import { groundLevelAt, groundLiftAt } from "./groundLift.js";
import { TILE_FLAGS } from "./TileMap.js";

const isRampAt = (tileMap, tx, ty) => {
    if (typeof tileMap.hasFlag === "function") return tileMap.hasFlag(tx, ty, TILE_FLAGS.RAMP);
    const w = tileMap.width | 0;
    if (!tileMap.flags || tx < 0 || ty < 0 || tx >= w || ty >= (tileMap.height | 0)) return false;
    return (tileMap.flags[ty * w + tx] & TILE_FLAGS.RAMP) !== 0;
};

/** Speed shares on a full slope (half a level a tile or steeper): `rules.terrainHeight.slopeSpeed`. */
export const DEFAULT_SLOPE_SPEED = Object.freeze({ uphill: 0.8, uphillLoaded: 0.65, downhill: 1.1 });
/** Levels a tile at which the whole share applies; gentler slopes get part of it. */
export const FULL_SLOPE = 0.5;
/** The steepest a picture is bent: px of lift for each px along the ground. */
export const MAX_GRADIENT = 0.45;
/** Seconds for the lean to go most of the way in or out. */
export const TILT_SECONDS = 1 / 3;
/** Soldiers lean forward by this many radians on a full slope. */
export const INFANTRY_LEAN = 0.22;

const finite = (value, fallback) => (Number.isFinite(value) ? value : fallback);

let speedShares = { ...DEFAULT_SLOPE_SPEED };

/** Read `rules.terrainHeight.slopeSpeed` (`uphill`, `uphillLoaded`, `downhill`). */
export function slopeSpeedSettings(terrainHeightRules = null) {
    const rules = terrainHeightRules?.slopeSpeed;
    return {
        uphill: finite(rules?.uphill, DEFAULT_SLOPE_SPEED.uphill),
        uphillLoaded: finite(rules?.uphillLoaded, DEFAULT_SLOPE_SPEED.uphillLoaded),
        downhill: finite(rules?.downhill, DEFAULT_SLOPE_SPEED.downhill)
    };
}

/** Set the shares once a match starts. */
export function configureSlopeSpeed(terrainHeightRules = null) {
    speedShares = slopeSpeedSettings(terrainHeightRules);
    return speedShares;
}

export const currentSlopeSpeed = () => speedShares;

/**
 * Levels of height gained for each tile travelled from (x, y) along the unit
 * vector (dirX, dirY): above 0 uphill, below 0 downhill, 0 on the flat or on
 * a wall (a cliff is no slope: nothing drives over it).
 */
export function slopeAlong(tileMap, x, y, dirX, dirY, reachPx = null) {
    if (!tileMap) return 0;
    const size = tileMap.tileSize || 48;
    const reach = Math.min(reachPx ?? size / 3, size / 2);
    const ahead = groundLevelAt(tileMap, x + dirX * reach, y + dirY * reach);
    const behind = groundLevelAt(tileMap, x - dirX * reach, y - dirY * reach);
    // A ramp climbs at most one level a tile, so a whole level between samples a tile apart or less is a wall
    if (Math.abs(ahead - behind) >= 0.999) return 0;
    const slope = ((ahead - behind) * size) / (2 * reach);
    return slope === 0 ? 0 : slope;
}

/** Share of its speed a ground unit has on `slope` (levels a tile along its way), loaded or not. */
export function slopeSpeedMultiplier(slope, { loaded = false, shares = speedShares } = {}) {
    if (!(Math.abs(slope) > 1e-6)) return 1;
    const part = Math.min(1, Math.abs(slope) / FULL_SLOPE);
    const full = slope > 0 ? (loaded ? shares.uphillLoaded : shares.uphill) : shares.downhill;
    return 1 + (full - 1) * part;
}

/**
 * How steep the ground under a vehicle is, as px of screen lift for each px
 * of map east (`gx`) and south (`gy`), from the ground under its front and
 * back and its two sides. `along` is the part along its heading (above 0 nose
 * up), `across` the part to its left.
 */
export function slopeGradient(tileMap, x, y, heading, { halfLength = 20, halfWidth = 12 } = {}) {
    if (!tileMap) return { gx: 0, gy: 0, along: 0, across: 0 };
    const ux = Math.cos(heading);
    const uy = Math.sin(heading);
    // A sample beyond a cliff edge is not ground the vehicle stands on: it reads as the height under its middle
    const size = tileMap.tileSize || 48;
    const middleTx = Math.floor(x / size);
    const middleTy = Math.floor(y / size);
    const middle = groundLevelAt(tileMap, x, y);
    const middleLift = groundLiftAt(tileMap, x, y);
    const lift = (dx, dy) => {
        const sx = x + dx;
        const sy = y + dy;
        const tx = Math.floor(sx / size);
        const ty = Math.floor(sy / size);
        if ((tx !== middleTx || ty !== middleTy) && Math.abs(groundLevelAt(tileMap, sx, sy) - middle) >= 0.999
            && !isRampAt(tileMap, tx, ty) && !isRampAt(tileMap, middleTx, middleTy)) return middleLift;
        return groundLiftAt(tileMap, sx, sy);
    };
    const along = (lift(ux * halfLength, uy * halfLength) - lift(-ux * halfLength, -uy * halfLength)) / (2 * halfLength);
    // Left of the heading on the screen, y pointing down
    const lx = uy;
    const ly = -ux;
    const across = (lift(lx * halfWidth, ly * halfWidth) - lift(-lx * halfWidth, -ly * halfWidth)) / (2 * halfWidth);
    const clampG = (g) => Math.max(-MAX_GRADIENT, Math.min(MAX_GRADIENT, g));
    const a = clampG(along);
    const c = clampG(across);
    const gx = clampG(a * ux + c * lx);
    const gy = clampG(a * uy + c * ly);
    return { gx: gx === 0 ? 0 : gx, gy: gy === 0 ? 0 : gy, along: a, across: c };
}

export const FLAT_TILT = Object.freeze({ gx: 0, gy: 0, lean: 0 });

/**
 * The picture bent onto the sloping ground: each point of it is drawn as high
 * as the ground under it, so a point `d` px east and `e` px south of the middle
 * moves up by `gx * d + gy * e`. As a PIXI transform of an unrotated sprite:
 * `skewY` tips its length, `scaleY` squeezes or stretches its depth, `scaleX`
 * keeps its width, and `skewX` leans a soldier forward.
 */
export function tiltFromGradient({ gx = 0, gy = 0, lean = 0 } = {}) {
    const skewY = Math.atan(-gx);
    // PIXI moves the top of a picture west for a positive skew.x, so a lean forward to the east is negative
    const skewX = lean === 0 ? 0 : -lean;
    return { skewX, skewY: skewY === 0 ? 0 : skewY, scaleX: 1 / Math.cos(skewY), scaleY: 1 - gy };
}

/** One frame of easing a shown tilt towards the wanted one; stands still when no match time passed. */
export function easeTilt(current, wanted, seconds, tau = TILT_SECONDS) {
    if (!current) return { ...wanted };
    const share = seconds > 0 ? 1 - Math.exp((-3 * seconds) / tau) : 0;
    const step = (from, to) => {
        const next = from + (to - from) * share;
        return Math.abs(to - next) < 1e-4 ? to : next;
    };
    return { gx: step(current.gx, wanted.gx), gy: step(current.gy, wanted.gy), lean: step(current.lean ?? 0, wanted.lean ?? 0) };
}

/**
 * A soldier leans into the hill: forward on the screen along its heading
 * when it walks uphill, a little back when it walks down. Radians for `skewX`.
 */
export function infantryLean(slope, heading) {
    const part = Math.max(-1, Math.min(1, slope / FULL_SLOPE));
    const lean = INFANTRY_LEAN * part * (slope > 0 ? 1 : 0.5) * Math.cos(heading);
    return lean === 0 ? 0 : lean;
}

const tilts = new WeakMap(); // entity -> { gx, gy, lean, at } shown now

/** Only for show, never part of the match. */
export function setTilt(entity, tilt) {
    if (entity) tilts.set(entity, tilt);
}

export const tiltOf = (entity) => (entity ? tilts.get(entity) ?? null : null);
