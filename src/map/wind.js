/**
 * Deterministic map-wide wind model (M31).
 *
 * One wind serves gas, smog, smoke, sparks, fires, flares, trees, flags, and
 * weather (`EC29`, `M15`, `C18`, `C19`, `EC32`, `M32`, `M33`, `U28`).
 * Direction is one of eight compass bearings (blowing downwind toward `dx, dy`
 * with `+X = East`, `+Y = South`) and strength is `calm`, `breeze`, or `strong`.
 * Follows solely from match seed and simulation step, turning at most 45° per
 * 4-minute epoch with a 1-minute-ahead forecast notice.
 *
 * Pure deterministic simulation module: no DOM, PIXI, wall-clock timers,
 * Math.random, or console.log.
 */

import { DEFAULT_SIM_TICK_HZ } from "../core/GameLoop.js";

export const WIND_EPOCH_MINUTES = 4;
export const WIND_NOTICE_MINUTES = 1;

export const WIND_DIRECTIONS = Object.freeze([
    Object.freeze({ index: 0, id: "E", label: "East", angleDeg: 0, angleRad: 0, stepX: 1, stepY: 0, dx: 1, dy: 0 }),
    Object.freeze({ index: 1, id: "SE", label: "Southeast", angleDeg: 45, angleRad: Math.PI / 4, stepX: 1, stepY: 1, dx: Math.SQRT1_2, dy: Math.SQRT1_2 }),
    Object.freeze({ index: 2, id: "S", label: "South", angleDeg: 90, angleRad: Math.PI / 2, stepX: 0, stepY: 1, dx: 0, dy: 1 }),
    Object.freeze({ index: 3, id: "SW", label: "Southwest", angleDeg: 135, angleRad: (3 * Math.PI) / 4, stepX: -1, stepY: 1, dx: -Math.SQRT1_2, dy: Math.SQRT1_2 }),
    Object.freeze({ index: 4, id: "W", label: "West", angleDeg: 180, angleRad: Math.PI, stepX: -1, stepY: 0, dx: -1, dy: 0 }),
    Object.freeze({ index: 5, id: "NW", label: "Northwest", angleDeg: 225, angleRad: (5 * Math.PI) / 4, stepX: -1, stepY: -1, dx: -Math.SQRT1_2, dy: -Math.SQRT1_2 }),
    Object.freeze({ index: 6, id: "N", label: "North", angleDeg: 270, angleRad: (3 * Math.PI) / 2, stepX: 0, stepY: -1, dx: 0, dy: -1 }),
    Object.freeze({ index: 7, id: "NE", label: "Northeast", angleDeg: 315, angleRad: (7 * Math.PI) / 4, stepX: 1, stepY: -1, dx: Math.SQRT1_2, dy: -Math.SQRT1_2 })
]);

export const WIND_STRENGTHS = Object.freeze(["calm", "breeze", "strong"]);

export const WIND_STRENGTH_INFO = Object.freeze({
    calm: Object.freeze({ index: 0, id: "calm", label: "Calm", factor: 0, tilesPerSecond: 0 }),
    breeze: Object.freeze({ index: 1, id: "breeze", label: "Breeze", factor: 0.55, tilesPerSecond: 0.35 }),
    strong: Object.freeze({ index: 2, id: "strong", label: "Strong", factor: 1.0, tilesPerSecond: 0.75 })
});

const INITIAL_STRENGTH_TABLE = Object.freeze([1, 1, 2, 1, 2, 1, 0, 1]);

function epochHash(seed, epoch, salt = 0) {
    let h = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b);
    h = Math.imul(h ^ (epoch | 0), 0xc2b2ae35);
    h = Math.imul(h ^ ((salt | 0) * 0x27d4eb2d), 0x165667b1);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    return h >>> 0;
}

function resolveDirectionIndex(value) {
    if (typeof value === "number" && Number.isInteger(value)) {
        return ((value % 8) + 8) % 8;
    }
    if (typeof value === "string") {
        const upper = value.toUpperCase();
        const found = WIND_DIRECTIONS.find((d) => d.id === upper || d.label.toUpperCase() === upper);
        if (found) return found.index;
    }
    return null;
}

function resolveStrengthIndex(value) {
    if (typeof value === "number" && Number.isInteger(value)) {
        return Math.max(0, Math.min(2, value));
    }
    if (typeof value === "string") {
        const idx = WIND_STRENGTHS.indexOf(value.toLowerCase());
        if (idx >= 0) return idx;
    }
    return null;
}

function formatSeconds(secondsLeft) {
    const total = Math.max(0, Math.ceil(Number(secondsLeft) || 0));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Deterministic random walk for the wind at a given 4-minute epoch. */
export function epochWind(seed = 0, epoch = 0) {
    const s = seed | 0;
    const target = Math.max(0, Math.trunc(Number(epoch) || 0));
    let dir = epochHash(s, 0, 1) & 7;
    let strength = INITIAL_STRENGTH_TABLE[epochHash(s, 0, 2) & 7];

    for (let k = 1; k <= target; k++) {
        const turnRoll = epochHash(s, k, 3) % 100;
        const turn = turnRoll < 38 ? -1 : turnRoll < 76 ? 1 : 0;
        dir = (dir + turn + 8) & 7;

        const strRoll = epochHash(s, k, 4) % 100;
        if (strength === 0) {
            strength = strRoll < 65 ? 1 : 0;
        } else if (strength === 1) {
            strength = strRoll < 22 ? 0 : strRoll < 55 ? 2 : 1;
        } else {
            strength = strRoll < 55 ? 1 : 2;
        }
    }

    return { dir, strength };
}

/** Shortest angular distance in degrees (0, 45, 90, 135, 180) between two bearings. */
export function windAngleDiffDeg(dirIndexA, dirIndexB) {
    const diff = Math.abs((((dirIndexA | 0) - (dirIndexB | 0)) % 8 + 8) % 8);
    return Math.min(diff, 8 - diff) * 45;
}

function applyModifiers({ dir, strength }, { minStrength = null, override = null } = {}) {
    let nextDir = dir;
    let nextStrength = strength;
    const minIdx = resolveStrengthIndex(minStrength);
    if (minIdx !== null && nextStrength < minIdx) {
        nextStrength = minIdx;
    }
    if (override && typeof override === "object") {
        const ovDir = resolveDirectionIndex(override.direction);
        const ovStr = resolveStrengthIndex(override.strength);
        if (ovDir !== null) nextDir = ovDir;
        if (ovStr !== null) nextStrength = ovStr;
    }
    return { dir: nextDir, strength: nextStrength };
}

function buildNextDescriptor(cur, nxt) {
    const dirInfo = WIND_DIRECTIONS[nxt.dir];
    const strId = WIND_STRENGTHS[nxt.strength];
    const strInfo = WIND_STRENGTH_INFO[strId];
    return {
        directionIndex: dirInfo.index,
        direction: dirInfo.id,
        directionLabel: dirInfo.label,
        angleDeg: dirInfo.angleDeg,
        angleRad: dirInfo.angleRad,
        stepX: dirInfo.stepX,
        stepY: dirInfo.stepY,
        dx: dirInfo.dx,
        dy: dirInfo.dy,
        strengthIndex: strInfo.index,
        strength: strInfo.id,
        strengthLabel: strInfo.label,
        factor: strInfo.factor,
        tilesPerSecond: strInfo.tilesPerSecond,
        turnDelta: ((nxt.dir - cur.dir + 12) % 8) - 4,
        changes: nxt.dir !== cur.dir || nxt.strength !== cur.strength
    };
}

/**
 * Single authoritative wind query for the entire simulation and renderer (M31).
 *
 * Returns current bearing, downwind unit vector `(dx, dy)`, strength
 * (`calm`/`breeze`/`strong`), scaled velocity `(vx, vy)`, epoch timing, and
 * 1-minute-ahead forecast notice (`inNoticeWindow`, `noticeActive`, `forecast`, `next`).
 */
export function getWind(seed = 0, step = 0, {
    stepsPerSecond = DEFAULT_SIM_TICK_HZ,
    epochMinutes = WIND_EPOCH_MINUTES,
    noticeMinutes = WIND_NOTICE_MINUTES,
    minStrength = null,
    override = null
} = {}) {
    const hz = Number.isFinite(stepsPerSecond) && stepsPerSecond > 0 ? stepsPerSecond : DEFAULT_SIM_TICK_HZ;
    const normSeed = Math.trunc(Number(seed) || 0);
    const s = Math.max(0, Math.trunc(Number(step) || 0));
    const epochSteps = Math.max(1, Math.round(epochMinutes * 60 * hz));
    const noticeSteps = Math.max(1, Math.round(noticeMinutes * 60 * hz));

    const epoch = Math.floor(s / epochSteps);
    const inEpoch = s % epochSteps;
    const stepsUntilChange = epochSteps - inEpoch;
    const secondsUntilChange = Math.ceil(stepsUntilChange / hz);

    const cur = applyModifiers(epochWind(normSeed, epoch), { minStrength, override });
    const rawNext = applyModifiers(epochWind(normSeed, epoch + 1), { minStrength, override });

    const dirInfo = WIND_DIRECTIONS[cur.dir];
    const strId = WIND_STRENGTHS[cur.strength];
    const strInfo = WIND_STRENGTH_INFO[strId];
    const next = buildNextDescriptor(cur, rawNext);

    const inNoticeWindow = stepsUntilChange <= noticeSteps;
    const noticeActive = inNoticeWindow && next.changes;
    const forecast = inNoticeWindow ? next : null;

    const baseLabel = cur.strength === 0 ? `Calm (${dirInfo.id})` : `${dirInfo.id} ${strInfo.label}`;
    const hudText = noticeActive
        ? `${baseLabel} → ${next.direction} ${next.strengthLabel} (${formatSeconds(secondsUntilChange)})`
        : baseLabel;

    return {
        seed: normSeed,
        step: s,
        epoch,
        epochSteps,
        noticeSteps,
        directionIndex: dirInfo.index,
        direction: dirInfo.id,
        directionLabel: dirInfo.label,
        angleDeg: dirInfo.angleDeg,
        angleRad: dirInfo.angleRad,
        stepX: dirInfo.stepX,
        stepY: dirInfo.stepY,
        dx: dirInfo.dx,
        dy: dirInfo.dy,
        strengthIndex: strInfo.index,
        strength: strInfo.id,
        strengthLabel: strInfo.label,
        factor: strInfo.factor,
        tilesPerSecond: strInfo.tilesPerSecond,
        vx: dirInfo.dx * strInfo.factor,
        vy: dirInfo.dy * strInfo.factor,
        stepsUntilChange,
        secondsUntilChange,
        inNoticeWindow,
        noticeActive,
        forecast,
        next,
        hudText
    };
}

/**
 * Skew & offset for bottom-anchored smoke/fire sprites so plumes lean downwind.
 * In PixiJS, local `y < 0` sits above the anchor, so positive `+X` wind needs
 * negative `skewX` to bend the top of the plume eastward.
 */
export function windSmokeLean(wind) {
    const vx = wind?.vx ?? 0;
    const vy = wind?.vy ?? 0;
    return {
        skewX: -vx * 0.46,
        offsetX: vx * 10,
        offsetY: vy * 6,
        scaleY: 1 - vy * 0.12
    };
}

/** Horizontal skew applied to bottom-anchored tree sprites so crowns lean downwind. */
export function windTreeSkewX(wind) {
    return -(wind?.vx ?? 0) * 0.13;
}

/**
 * Pennant polygon offsets anchored at `(0, 0)` (top of a `mastHeight` pole).
 * Droops downward in calm air and streams downwind with subtle flutter otherwise.
 */
export function windFlagPoints(wind, simTimeMs = 0, seed = 0, reducedMotion = false) {
    const mastHeight = 22;
    const factor = wind?.factor ?? 0;
    if (factor <= 0) {
        return {
            mastHeight,
            upperX: 0,
            upperY: 0,
            lowerX: 0,
            lowerY: 8,
            tipX: 3,
            tipY: 14
        };
    }

    const dx = wind?.dx ?? 1;
    const dy = wind?.dy ?? 0;
    const len = 10 + 7 * factor;
    const flutter = reducedMotion
        ? 0
        : Math.sin(simTimeMs * 0.0085 + seed * 1.7) * (1.2 + 1.8 * factor);
    const wave = reducedMotion
        ? 0
        : Math.cos(simTimeMs * 0.0065 + seed * 2.3) * 0.9 * factor;

    return {
        mastHeight,
        upperX: 0,
        upperY: 0,
        lowerX: 0,
        lowerY: 7,
        tipX: dx * len + wave,
        tipY: 3.5 + dy * len * 0.45 + flutter
    };
}
