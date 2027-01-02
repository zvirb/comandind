/**
 * GV17 — Single source of truth catalog for London December 1952-inspired smog
 * effects (chimney plumes, seamless drifting dual-grid banks, day/dusk/night
 * lamp halos & dull fire glows, and whole-map tint tokens for EC32).
 *
 * Pure data & helper logic: zero DOM, zero PIXI, safe in Node/Jest/browsers.
 */

import { SMOG_TIERS } from "../game/resources.js";

export const SMOG_FRAME_CHIMNEY = Object.freeze([64, 96]);
export const SMOG_FRAME_BANK = 48;
export const SMOG_FRAME_GLOW = 96;

export const SMOG_TIMES_OF_DAY = Object.freeze(["day", "dusk", "night"]);

export const SMOG_BANK_MASKS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);

export const SMOG_CHIMNEY_FRAMES = 8;
export const SMOG_BANK_DRIFT_FRAMES = 4;
export const SMOG_BANK_TRANSITION_FRAMES = 6;
export const SMOG_GLOW_FRAMES = 4;

/** Reference backdrop ambient colours for day/dusk/night QA previews & EC32 tuning. */
export const SMOG_LIGHT_AMBIENT = Object.freeze({
    day: Object.freeze({ label: "Day", tint: "#FFFFFF", backdropAlpha: 0 }),
    dusk: Object.freeze({ label: "Dusk", tint: "#5C4332", backdropAlpha: 0.34 }),
    night: Object.freeze({ label: "Night", tint: "#161B26", backdropAlpha: 0.56 })
});

/**
 * Four smog strength steps matching `SMOG_TIERS` in `src/game/resources.js`:
 *  1. Clean Skies      (0–29):  light grey-brown wisps & haze
 *  2. Industrial Haze  (30–59): steady grey-brown coal plume & denser haze
 *  3. Acid Smog        (60–84): heavy yellow-brown soot plume & dense pea-souper
 *  4. Blackout Crisis  (85–100): thick dark-soot rolling column, dark near ground
 *
 * All peak opacities stay strictly <= 0.60 (DS16 §5) and map tints stay <= 0.24
 * so unit silhouettes and DS03 team enamel colours remain clear at step 4.
 */
export const SMOG_STEPS = Object.freeze([
    Object.freeze({
        step: 1,
        tierId: SMOG_TIERS[0].id,
        label: SMOG_TIERS[0].label,
        shortLabel: "Light Haze",
        min: SMOG_TIERS[0].min,
        max: SMOG_TIERS[0].max,
        chimneyAnim: "plume-1",
        bankSpriteId: "n-smog-bank-1",
        bankMaxAlpha: 0.24,
        plumeMaxAlpha: 0.30,
        baseColor: "#928D82",
        midColor: "#756F63",
        groundDarkColor: "#585247",
        sootBias: 0.08,
        groundDarkStrength: 0.14,
        coverageBoost: -0.08,
        mapTint: Object.freeze({
            day: Object.freeze({ color: "#A39B8B", alpha: 0.03 }),
            dusk: Object.freeze({ color: "#6F5A46", alpha: 0.05 }),
            night: Object.freeze({ color: "#2D2A23", alpha: 0.05 })
        }),
        lampHaloScale: 1.0,
        lampHaloAlpha: Object.freeze({ day: 0.14, dusk: 0.42, night: 0.54 }),
        fireGlowScale: 1.0,
        fireGlowAlpha: Object.freeze({ day: 0.16, dusk: 0.40, night: 0.50 })
    }),
    Object.freeze({
        step: 2,
        tierId: SMOG_TIERS[1].id,
        label: SMOG_TIERS[1].label,
        shortLabel: "Grey-Brown",
        min: SMOG_TIERS[1].min,
        max: SMOG_TIERS[1].max,
        chimneyAnim: "plume-2",
        bankSpriteId: "n-smog-bank-2",
        bankMaxAlpha: 0.36,
        plumeMaxAlpha: 0.44,
        baseColor: "#8C8168",
        midColor: "#6B604A",
        groundDarkColor: "#4A4131",
        sootBias: 0.18,
        groundDarkStrength: 0.28,
        coverageBoost: 0.02,
        mapTint: Object.freeze({
            day: Object.freeze({ color: "#9B8D6D", alpha: 0.08 }),
            dusk: Object.freeze({ color: "#684F36", alpha: 0.10 }),
            night: Object.freeze({ color: "#2B251B", alpha: 0.09 })
        }),
        lampHaloScale: 0.85,
        lampHaloAlpha: Object.freeze({ day: 0.18, dusk: 0.50, night: 0.60 }),
        fireGlowScale: 0.90,
        fireGlowAlpha: Object.freeze({ day: 0.18, dusk: 0.44, night: 0.54 })
    }),
    Object.freeze({
        step: 3,
        tierId: SMOG_TIERS[2].id,
        label: SMOG_TIERS[2].label,
        shortLabel: "Yellow-Brown",
        min: SMOG_TIERS[2].min,
        max: SMOG_TIERS[2].max,
        chimneyAnim: "plume-3",
        bankSpriteId: "n-smog-bank-3",
        bankMaxAlpha: 0.48,
        plumeMaxAlpha: 0.54,
        baseColor: "#958044",
        midColor: "#6B582D",
        groundDarkColor: "#41341B",
        sootBias: 0.34,
        groundDarkStrength: 0.46,
        coverageBoost: 0.11,
        mapTint: Object.freeze({
            day: Object.freeze({ color: "#998245", alpha: 0.14 }),
            dusk: Object.freeze({ color: "#6A4E27", alpha: 0.16 }),
            night: Object.freeze({ color: "#2D2413", alpha: 0.14 })
        }),
        lampHaloScale: 0.65,
        lampHaloAlpha: Object.freeze({ day: 0.22, dusk: 0.54, night: 0.64 }),
        fireGlowScale: 0.78,
        fireGlowAlpha: Object.freeze({ day: 0.20, dusk: 0.48, night: 0.58 })
    }),
    Object.freeze({
        step: 4,
        tierId: SMOG_TIERS[3].id,
        label: SMOG_TIERS[3].label,
        shortLabel: "Pea-Souper",
        min: SMOG_TIERS[3].min,
        max: SMOG_TIERS[3].max,
        chimneyAnim: "plume-4",
        bankSpriteId: "n-smog-bank-4",
        bankMaxAlpha: 0.58,
        plumeMaxAlpha: 0.60,
        baseColor: "#857038",
        midColor: "#504121",
        groundDarkColor: "#241E12",
        sootBias: 0.52,
        groundDarkStrength: 0.68,
        coverageBoost: 0.19,
        mapTint: Object.freeze({
            day: Object.freeze({ color: "#7A6633", alpha: 0.20 }),
            dusk: Object.freeze({ color: "#4D391C", alpha: 0.22 }),
            night: Object.freeze({ color: "#1E180F", alpha: 0.18 })
        }),
        lampHaloScale: 0.50,
        lampHaloAlpha: Object.freeze({ day: 0.26, dusk: 0.58, night: 0.68 }),
        fireGlowScale: 0.65,
        fireGlowAlpha: Object.freeze({ day: 0.22, dusk: 0.50, night: 0.60 })
    })
]);

/** Animation descriptors for `n-smog-glow` (lamp halos & dull fire glows). */
export const SMOG_GLOW_ANIMS = Object.freeze([
    Object.freeze({ name: "lamp-halo-day", kind: "lamp", timeOfDay: "day", frames: SMOG_GLOW_FRAMES, fps: 4, loop: true }),
    Object.freeze({ name: "lamp-halo-dusk", kind: "lamp", timeOfDay: "dusk", frames: SMOG_GLOW_FRAMES, fps: 4, loop: true }),
    Object.freeze({ name: "lamp-halo-night", kind: "lamp", timeOfDay: "night", frames: SMOG_GLOW_FRAMES, fps: 4, loop: true }),
    Object.freeze({ name: "fire-glow-day", kind: "fire", timeOfDay: "day", frames: SMOG_GLOW_FRAMES, fps: 6, loop: true }),
    Object.freeze({ name: "fire-glow-dusk", kind: "fire", timeOfDay: "dusk", frames: SMOG_GLOW_FRAMES, fps: 6, loop: true }),
    Object.freeze({ name: "fire-glow-night", kind: "fire", timeOfDay: "night", frames: SMOG_GLOW_FRAMES, fps: 6, loop: true })
]);

export const SMOG_SPRITE_IDS = Object.freeze([
    "n-smog-chimney",
    "n-smog-bank-1",
    "n-smog-bank-2",
    "n-smog-bank-3",
    "n-smog-bank-4",
    "n-smog-glow"
]);

/**
 * Look up the smog step config either by discrete step (`1..4`) or by
 * match pollution value (`0..100`). Values > 4 are treated as pollution.
 */
export function getSmogStepConfig(stepOrPollution, { isPollution = false } = {}) {
    const n = Number(stepOrPollution);
    if (!Number.isFinite(n)) return SMOG_STEPS[0];
    if (!isPollution && Number.isInteger(n) && n >= 1 && n <= 4) {
        return SMOG_STEPS[n - 1];
    }
    const clamped = Math.max(0, Math.min(100, n));
    for (const cfg of SMOG_STEPS) {
        if (clamped >= cfg.min && clamped <= cfg.max) return cfg;
    }
    return SMOG_STEPS[SMOG_STEPS.length - 1];
}

/** Map-wide tint token helper for EC32 rendering. */
export function getSmogMapTint(stepOrPollution, timeOfDay = "day", { isPollution = false } = {}) {
    const cfg = getSmogStepConfig(stepOrPollution, { isPollution });
    const tod = SMOG_TIMES_OF_DAY.includes(timeOfDay) ? timeOfDay : "day";
    return cfg.mapTint[tod];
}
