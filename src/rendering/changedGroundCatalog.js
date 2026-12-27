/**
 * Shared constants and frame-index helpers for GT13 changed-ground overlays
 * (`changed-ground-<climate>`) and vehicle/infantry track strips (`ground-tracks`).
 *
 * Pure deterministic data module with zero DOM or WebGL dependencies.
 */

export const CHANGED_GROUND_TILE_PX = 48;
export const CHANGED_GROUND_OVERLAY_SIZE = 64;
export const CHANGED_GROUND_TRACK_SIZE = 48;
export const CHANGED_GROUND_STRENGTHS = 3;
export const CHANGED_GROUND_VERSIONS = 4;
export const CHANGED_GROUND_FRAMES = CHANGED_GROUND_STRENGTHS * CHANGED_GROUND_VERSIONS;

export const CHANGED_GROUND_CLIMATES = Object.freeze([
    "temperate",
    "desert",
    "winter"
]);

export const CHANGED_GROUND_OVERLAYS = Object.freeze([
    "damp",
    "wet",
    "mud",
    "cracked-dry",
    "frozen-ruts",
    "scorched",
    "ash-regrowth",
    "churned",
    "crater-small-dry",
    "crater-small-wet",
    "crater-large-dry",
    "crater-large-wet",
    "crystal-blight",
    "trampled",
    "bare-trail"
]);

export const CHANGED_GROUND_LABELS = Object.freeze({
    damp: "Damp",
    wet: "Wet + puddles",
    mud: "Mud",
    "cracked-dry": "Cracked dry",
    "frozen-ruts": "Frozen ruts",
    scorched: "Scorched",
    "ash-regrowth": "Ash / regrowth",
    churned: "Churned earth",
    "crater-small-dry": "Small crater (dry)",
    "crater-small-wet": "Small crater (wet)",
    "crater-large-dry": "Large crater (dry)",
    "crater-large-wet": "Large crater (wet)",
    "crystal-blight": "Crystal blight",
    trampled: "Trampled",
    "bare-trail": "Bare trail"
});

export const TRACK_SURFACES = Object.freeze(["mud", "snow", "sand"]);
export const TRACK_VEHICLES = Object.freeze(["tank", "truck", "light"]);
export const TRACK_SHAPES = Object.freeze(["straight", "curved", "crossing"]);
export const FOOTPRINT_DENSITIES = Object.freeze(["one", "few", "many"]);

export const TRACK_ANIMATIONS = Object.freeze(
    TRACK_SURFACES.flatMap((surface) => [
        ...TRACK_VEHICLES.flatMap((vehicle) =>
            TRACK_SHAPES.map((shape) => `${surface}-${vehicle}-${shape}`)
        ),
        ...FOOTPRINT_DENSITIES.map((density) => `${surface}-footprints-${density}`)
    ])
);

export function changedGroundSpriteId(climate) {
    return `changed-ground-${climate}`;
}

export function changedGroundFrame(strength, version) {
    const s = Math.max(0, Math.min(CHANGED_GROUND_STRENGTHS - 1, Math.trunc(strength)));
    const v = Math.max(0, Math.min(CHANGED_GROUND_VERSIONS - 1, Math.trunc(version)));
    return s * CHANGED_GROUND_VERSIONS + v;
}

export function parseChangedGroundFrame(frame) {
    const f = Math.max(0, Math.min(CHANGED_GROUND_FRAMES - 1, Math.trunc(frame)));
    return {
        strength: Math.floor(f / CHANGED_GROUND_VERSIONS),
        version: f % CHANGED_GROUND_VERSIONS
    };
}
