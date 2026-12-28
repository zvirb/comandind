/**
 * Game speed presets, tick-rate calculation, and pause key mapping (E08).
 *
 * Follows Q26: adjustable in skirmish setup, medium (1x) default.
 * Pure module: no DOM, PIXI, or wall-clock dependencies.
 */

import { DEFAULT_SIM_TICK_HZ } from "./GameLoop.js";
import { MAX_SPEED, MIN_SPEED } from "../game/matchState.js";

export const SPEED_PRESETS = Object.freeze([
    Object.freeze({ id: "slow", label: "Slow", multiplier: 0.75 }),
    Object.freeze({ id: "medium", label: "Medium", multiplier: 1 }),
    Object.freeze({ id: "fast", label: "Fast", multiplier: 1.25 }),
    Object.freeze({ id: "very-fast", label: "Very Fast", multiplier: 1.5 })
]);

export const DEFAULT_SPEED_ID = "medium";
export const DEFAULT_SPEED_PRESET = SPEED_PRESETS.find((p) => p.id === DEFAULT_SPEED_ID);

/** Clamp a numeric speed multiplier to the engine's supported range. */
export function clampSpeed(speed) {
    if (!Number.isFinite(speed)) {
        throw new Error(`Invalid game speed: ${String(speed)}`);
    }
    return Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
}

/**
 * Look up a speed preset by id (e.g. "medium") or exact multiplier (e.g. 2).
 * Falls back to the default (medium, 1x) preset when unknown or omitted.
 */
export function getSpeedPreset(idOrMultiplier) {
    if (typeof idOrMultiplier === "string") {
        return SPEED_PRESETS.find((p) => p.id === idOrMultiplier) || DEFAULT_SPEED_PRESET;
    }
    if (typeof idOrMultiplier === "number" && Number.isFinite(idOrMultiplier)) {
        return SPEED_PRESETS.find((p) => p.multiplier === idOrMultiplier) || DEFAULT_SPEED_PRESET;
    }
    return DEFAULT_SPEED_PRESET;
}

/** Return the next speed preset in order, wrapping from Very Fast back to Slow. */
export function nextSpeedPreset(idOrMultiplier) {
    const current = getSpeedPreset(idOrMultiplier);
    const idx = SPEED_PRESETS.indexOf(current);
    return SPEED_PRESETS[(idx + 1) % SPEED_PRESETS.length];
}

/** Human-readable preset label, e.g. "Medium (1x)". */
export function formatSpeedLabel(idOrPreset) {
    const preset = idOrPreset && typeof idOrPreset === "object"
        ? getSpeedPreset(idOrPreset.id ?? idOrPreset.multiplier)
        : getSpeedPreset(idOrPreset);
    return `${preset.label} (${preset.multiplier}x)`;
}

/**
 * Effective simulation tick rate in Hz for a base loop tick rate, speed
 * multiplier, and pause flag. Returns 0 when paused or speed is 0.
 */
export function effectiveTickRate(baseHz = DEFAULT_SIM_TICK_HZ, speed = 1, paused = false) {
    if (!Number.isFinite(baseHz) || baseHz < 0) {
        throw new Error(`Invalid base tick rate: ${String(baseHz)}`);
    }
    if (paused) return 0;
    const clamped = clampSpeed(speed);
    return baseHz * clamped;
}

/**
 * True when a key toggles match pause.
 * `Pause` always toggles pause; `p`/`P` toggles pause unless `?debug=1`
 * reserves it for the pathfinding debug overlay.
 */
export function isPauseKey(key, debug = false) {
    if (key === "Pause") return true;
    return !debug && (key === "p" || key === "P");
}
