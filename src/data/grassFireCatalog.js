/**
 * GV18 — Single source of truth catalog for grass, dry brush, and ripe wheat fire
 * animations (M32): ignition stages, 8-direction wind-leaning running fronts,
 * corners & ends, 4 seamless versions per fuel, low white-grey drifting smoke,
 * airborne glowing embers, night firelight pools, and suppression effects
 * (soldiers beating it out, firefighting foam, rain + steam).
 *
 * Pure data & helper logic: zero DOM, zero PIXI, safe in Node/Jest/browsers.
 */

export const GRASS_FIRE_TILE_SIZE = 48;
export const GRASS_FIRE_LIGHT_SIZE = 64;

export const GRASS_FIRE_FUELS = Object.freeze(["grass", "brush", "wheat"]);
export const GRASS_FIRE_VERSIONS = Object.freeze(["v1", "v2", "v3", "v4"]);

/**
 * 8 compass wind directions with unit blow vector (wx, wy) in screen space
 * (+x = East/right, +y = South/down). Flames lean toward (wx, wy).
 */
export const GRASS_FIRE_WIND_DIRS = Object.freeze([
    Object.freeze({ id: "n", label: "N", angleDeg: 270, wx: 0, wy: -1 }),
    Object.freeze({ id: "ne", label: "NE", angleDeg: 315, wx: Math.SQRT1_2, wy: -Math.SQRT1_2 }),
    Object.freeze({ id: "e", label: "E", angleDeg: 0, wx: 1, wy: 0 }),
    Object.freeze({ id: "se", label: "SE", angleDeg: 45, wx: Math.SQRT1_2, wy: Math.SQRT1_2 }),
    Object.freeze({ id: "s", label: "S", angleDeg: 90, wx: 0, wy: 1 }),
    Object.freeze({ id: "sw", label: "SW", angleDeg: 135, wx: -Math.SQRT1_2, wy: Math.SQRT1_2 }),
    Object.freeze({ id: "w", label: "W", angleDeg: 180, wx: -1, wy: 0 }),
    Object.freeze({ id: "nw", label: "NW", angleDeg: 225, wx: -Math.SQRT1_2, wy: -Math.SQRT1_2 })
]);

export const GRASS_FIRE_CORNERS = Object.freeze(["nw", "ne", "se", "sw"]);
export const GRASS_FIRE_ENDS = Object.freeze(["n", "e", "s", "w"]);

export const GRASS_FIRE_STAGE_ANIMS = Object.freeze([
    Object.freeze({ name: "spark-smoulder", label: "Spark & Smoulder", frames: 6, fps: 8, loop: false }),
    Object.freeze({ name: "small-fire", label: "Small Fire", frames: 6, fps: 10, loop: true }),
    Object.freeze({ name: "tuft-flare", label: "Tuft Flare", frames: 6, fps: 10, loop: false }),
    Object.freeze({ name: "dying-embers", label: "Dying Embers", frames: 6, fps: 6, loop: true }),
    Object.freeze({ name: "last-smoke", label: "Last Smoke", frames: 6, fps: 6, loop: false })
]);

export const GRASS_FIRE_LOOP_FRAMES = 4;
export const GRASS_FIRE_STAGE_FRAMES = 6;
export const GRASS_FIRE_FX_FRAMES = 6;
export const GRASS_FIRE_LIGHT_FRAMES = 4;
export const GRASS_FIRE_BEATER_FRAMES = 6;

/** DS16 §5 smoke/steam opacity cap (units remain visible beneath). */
export const GRASS_FIRE_SMOKE_MAX_ALPHA = 0.58;

/**
 * Distinct visual profiles for each fuel (shape, flame height, palette, scorch,
 * stalk/twig texture). Told apart by silhouette & height as well as colour (DS22).
 */
export const GRASS_FIRE_FUEL_PROFILES = Object.freeze({
    grass: Object.freeze({
        id: "grass",
        spriteId: "n-grass-fire-grass",
        label: "Grass",
        shortLabel: "Low meadow grass",
        seedBase: 1103,
        flameHeight: 0.58,
        flameWidth: 0.72,
        leanFactor: 0.62,
        tongueCount: 6,
        density: 0.68,
        stalkHeight: 0.34,
        stalkColor: "#5E6B3C",
        stalkHighlight: "#869454",
        charColor: "#29231E",
        ashColor: "#4C4740",
        coreColor: "#FFF1B0",
        midColor: "#F29424",
        outerColor: "#B33918",
        emberColor: "#E85D1F",
        nightLightAnim: "night-low",
        smokeTint: "#D8DBD6"
    }),
    brush: Object.freeze({
        id: "brush",
        spriteId: "n-grass-fire-brush",
        label: "Dry Brush",
        shortLabel: "Gnarled woody scrub",
        seedBase: 2741,
        flameHeight: 0.78,
        flameWidth: 0.90,
        leanFactor: 0.56,
        tongueCount: 5,
        density: 0.86,
        stalkHeight: 0.48,
        stalkColor: "#4A3A28",
        stalkHighlight: "#7D6143",
        charColor: "#1E1713",
        ashColor: "#3D352E",
        coreColor: "#FFE28A",
        midColor: "#E86A1A",
        outerColor: "#8F2212",
        emberColor: "#F04C1A",
        nightLightAnim: "night-front",
        smokeTint: "#C9C8C2"
    }),
    wheat: Object.freeze({
        id: "wheat",
        spriteId: "n-grass-fire-wheat",
        label: "Ripe Wheat",
        shortLabel: "Tall dense grain",
        seedBase: 4409,
        flameHeight: 0.94,
        flameWidth: 0.96,
        leanFactor: 0.68,
        tongueCount: 8,
        density: 0.96,
        stalkHeight: 0.62,
        stalkColor: "#B88C34",
        stalkHighlight: "#E4C562",
        charColor: "#2A2016",
        ashColor: "#574836",
        coreColor: "#FFF7C7",
        midColor: "#F7A625",
        outerColor: "#C74714",
        emberColor: "#F57F20",
        nightLightAnim: "night-flare",
        smokeTint: "#E3E2DA"
    })
});

export const GRASS_FIRE_FX_ANIMS = Object.freeze([
    Object.freeze({ name: "smoke-low", label: "Low White-Grey Smoke", frames: GRASS_FIRE_FX_FRAMES, fps: 6, loop: true }),
    Object.freeze({ name: "smoke-thin", label: "Thin Drifting Smoke", frames: GRASS_FIRE_FX_FRAMES, fps: 6, loop: true }),
    Object.freeze({ name: "embers-air", label: "Glowing Airborne Bits", frames: GRASS_FIRE_FX_FRAMES, fps: 10, loop: true }),
    Object.freeze({ name: "foam", label: "Firefighting Foam", frames: GRASS_FIRE_FX_FRAMES, fps: 6, loop: true }),
    Object.freeze({ name: "rain-steam", label: "Rain & Steam", frames: GRASS_FIRE_FX_FRAMES, fps: 10, loop: true })
]);

export const GRASS_FIRE_LIGHT_ANIMS = Object.freeze([
    Object.freeze({ name: "night-low", label: "Low Firelight", frames: GRASS_FIRE_LIGHT_FRAMES, fps: 8, loop: true }),
    Object.freeze({ name: "night-front", label: "Front Firelight", frames: GRASS_FIRE_LIGHT_FRAMES, fps: 8, loop: true }),
    Object.freeze({ name: "night-flare", label: "Flare Firelight", frames: GRASS_FIRE_LIGHT_FRAMES, fps: 10, loop: true })
]);

export const GRASS_FIRE_BEATER_ANIMS = Object.freeze([
    Object.freeze({ name: "beat-flapper", label: "Soldier w/ Flapper", frames: GRASS_FIRE_BEATER_FRAMES, fps: 10, loop: true }),
    Object.freeze({ name: "beat-shovel", label: "Soldier w/ Shovel", frames: GRASS_FIRE_BEATER_FRAMES, fps: 10, loop: true }),
    Object.freeze({ name: "beat-pair", label: "Two-Soldier Line", frames: GRASS_FIRE_BEATER_FRAMES, fps: 10, loop: true })
]);

export const GRASS_FIRE_SPRITE_IDS = Object.freeze([
    "n-grass-fire-grass",
    "n-grass-fire-brush",
    "n-grass-fire-wheat",
    "n-grass-fire-fx",
    "n-grass-fire-light",
    "n-grass-fire-beater"
]);

/** Build the animation dictionary for a fuel sheet (`sprite.json`). */
export function buildFuelAnimationsSpec() {
    const anims = {};
    for (const v of GRASS_FIRE_VERSIONS) {
        anims[v] = { frames: GRASS_FIRE_LOOP_FRAMES, fps: 8, loop: true };
    }
    for (const d of GRASS_FIRE_WIND_DIRS) {
        anims[`front-${d.id}`] = { frames: GRASS_FIRE_LOOP_FRAMES, fps: 10, loop: true };
    }
    for (const c of GRASS_FIRE_CORNERS) {
        anims[`corner-${c}`] = { frames: GRASS_FIRE_LOOP_FRAMES, fps: 10, loop: true };
    }
    for (const e of GRASS_FIRE_ENDS) {
        anims[`end-${e}`] = { frames: GRASS_FIRE_LOOP_FRAMES, fps: 10, loop: true };
    }
    for (const s of GRASS_FIRE_STAGE_ANIMS) {
        anims[s.name] = { frames: s.frames, fps: s.fps, loop: s.loop };
    }
    return anims;
}

export function getFuelProfile(fuelId) {
    return GRASS_FIRE_FUEL_PROFILES[fuelId] || GRASS_FIRE_FUEL_PROFILES.grass;
}

export function getWindDir(dirId) {
    return GRASS_FIRE_WIND_DIRS.find((d) => d.id === dirId) || GRASS_FIRE_WIND_DIRS[2];
}
