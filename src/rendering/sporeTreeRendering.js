/**
 * Deterministic variant selection & idle/vent animation helpers for RA10
 * diseased leafless spore trees (`n-spore-tree-{temperate,desert,winter}`).
 *
 * Pure logic (no PIXI / DOM) so multiplayer clients and unit tests agree on
 * which tree stands at every map tile and how its vein glow & venting cycle.
 */

import { tileHash } from "./terrainChunkMath.js";

export const SPORE_TREE_SPRITE_PREFIX = "n-spore-tree";
export const SPORE_TREE_VARIANT_COUNT = 4;
export const SPORE_TREE_IDLE_FRAMES = 4;
export const SPORE_TREE_IDLE_FPS = 4;
export const SPORE_TREE_VENT_FRAMES = 6;
export const SPORE_TREE_VENT_FPS = 6;

const IDLE_PHASE_MS = 4500;
const VENT_PHASE_MS = 1800;
const CYCLE_MS = IDLE_PHASE_MS + VENT_PHASE_MS;

/** Deterministic variant index `0..variantCount-1` for map tile `(tx, ty)`. */
export function sporeTreeVariantAt(tx, ty, variantCount = SPORE_TREE_VARIANT_COUNT) {
    const count = Math.max(1, Math.trunc(Number(variantCount) || SPORE_TREE_VARIANT_COUNT));
    return Math.min(count - 1, Math.floor(tileHash(Math.trunc(tx), Math.trunc(ty)) * count));
}

/** Deterministic animation phase offset in milliseconds so trees don't vent in unison. */
export function sporeTreePhaseOffsetMs(tx, ty) {
    return Math.floor(tileHash(Math.trunc(tx) + 7331, Math.trunc(ty) + 9199) * CYCLE_MS);
}

/**
 * Resolve current animation state (`idle` pulsing veins vs `vent` drifting dust)
 * for a spore tree at map tile `(tx, ty)` and elapsed clock `timeMs`.
 */
export function sporeTreeFrameState({
    tx = 0,
    ty = 0,
    timeMs = 0,
    idleFrames = SPORE_TREE_IDLE_FRAMES,
    idleFps = SPORE_TREE_IDLE_FPS,
    ventFrames = SPORE_TREE_VENT_FRAMES,
    ventFps = SPORE_TREE_VENT_FPS
} = {}) {
    const t = ((Number(timeMs) || 0) + sporeTreePhaseOffsetMs(tx, ty)) % CYCLE_MS;
    const normT = t < 0 ? t + CYCLE_MS : t;
    if (normT >= IDLE_PHASE_MS && ventFrames > 0) {
        const ventMs = normT - IDLE_PHASE_MS;
        const frame = Math.floor((ventMs / 1000) * Math.max(1, ventFps)) % ventFrames;
        return { isVenting: true, state: "vent", frame };
    }
    const frames = Math.max(1, idleFrames);
    const frame = Math.floor((normT / 1000) * Math.max(1, idleFps)) % frames;
    return { isVenting: false, state: "idle", frame };
}

/** Animation row name inside `n-spore-tree-<biome>/sprite.json`. */
export function sporeTreeAnimationName(variant, state = "idle") {
    return `v${variant}-${state === "vent" ? "vent" : "idle"}`;
}
