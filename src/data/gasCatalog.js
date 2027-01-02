/**
 * GV16 — Single source of truth catalog for poison gas effects (C18, C10, C19):
 *  - Low rolling clouds in 3 strengths (crystal gas: pale blue-grey, NEVER green)
 *  - 4 distinct joining dual-grid versions (m1..m15) with soft drawn edge
 *  - Cloud behaviours: wind lean (4 dirs), wall flow, crater sink, shred fade
 *  - Sources: rocket burst, mortar burst, cracked tank hiss, hazmat spray,
 *    crack jets (wall/tank/pipe), building bursts (crystal/chlorine/town)
 *  - C19 rolling gas walls for 3 distinct kinds (shape + colour):
 *    1. crystal  — pale blue-grey Cherenkovite, low heavy terraced billows
 *    2. chlorine — dull yellow, tall thick pleated vertical folds
 *    3. town     — faint low ground shimmer that ignites in one flash
 *  - Soldier overhead signs (mask-on, coughing, choking-alert) and period
 *    1950s reaction animations (mask-on, coughing, choking, stumbling, falling,
 *    crawling, carried-away) with zero blood.
 *
 * Pure data & helpers: zero DOM, zero PixiJS, safe in Node/Jest/browsers.
 */

export const GAS_FRAME_CLOUD = 48;
export const GAS_FRAME_SOURCE = 64;
export const GAS_FRAME_WALL = 64;
export const GAS_FRAME_BADGE = 32;
export const GAS_FRAME_SOLDIER = 48;

/** Strict DS16 / GV16 opacity cap on cloud and wall layers so units remain readable. */
export const GAS_MAX_ALPHA = 0.60;

export const GAS_CLOUD_MASKS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
export const GAS_CLOUD_VERSIONS = Object.freeze([1, 2, 3, 4]);
export const GAS_WIND_DIRS = Object.freeze(["e", "w", "n", "s"]);

export const GAS_CLOUD_LOOP_FRAMES = 4;
export const GAS_CLOUD_SHRED_FRAMES = 6;
export const GAS_SOURCE_FRAMES = 6;
export const GAS_BURST_FRAMES = 8;
export const GAS_WALL_FRAMES = 4;
export const GAS_FLASH_FRAMES = 6;
export const GAS_BADGE_FRAMES = 4;

/** 8 compass directions for C19 rolling gas walls. */
export const GAS_WALL_DIRS = Object.freeze(["n", "ne", "e", "se", "s", "sw", "w", "nw"]);
export const GAS_WALL_ENDS = Object.freeze(["end-l", "end-r"]);
export const GAS_WALL_CORNERS = Object.freeze(["corner-ne", "corner-se", "corner-sw", "corner-nw"]);
export const GAS_WALL_SPECIALS = Object.freeze(["curl-top", "split-building", "pour-pit"]);

/**
 * Three gas kinds that differ in BOTH shape and colour (DS22 / C19 / story canon).
 * Crystal gas (Cherenkovite) is pale blue-grey — NEVER green.
 */
export const GAS_TYPES = Object.freeze({
    crystal: Object.freeze({
        id: "crystal",
        label: "Crystal Gas (Cherenkovite)",
        shortLabel: "Crystal",
        shapeNote: "Low heavy terraced billows with cool frost-curling lips",
        wallSpriteId: "n-gas-wall-crystal",
        maxAlpha: 0.60,
        wallHeightFactor: 0.68,
        // Strictly blue-grey (B > G, B > R) — zero green dominance anywhere
        crestColor: "#CFE1EE",
        baseColor: "#9FB9CC",
        midColor: "#6E8EA5",
        darkColor: "#40596E",
        edgeColor: "#31465A"
    }),
    chlorine: Object.freeze({
        id: "chlorine",
        label: "Chlorine",
        shortLabel: "Chlorine",
        shapeNote: "Tall thick heavy folds & corrugated vertical drapery",
        wallSpriteId: "n-gas-wall-chlorine",
        maxAlpha: 0.60,
        wallHeightFactor: 0.94,
        // Dull mustard-yellow (R > G > B), distinct from crystal blue and bright neon
        crestColor: "#D8C66D",
        baseColor: "#B7A141",
        midColor: "#867428",
        darkColor: "#4E4215",
        edgeColor: "#39300E"
    }),
    town: Object.freeze({
        id: "town",
        label: "Town Gas",
        shortLabel: "Town Gas",
        shapeNote: "Faint low shimmer near the ground; ignites in one flash",
        wallSpriteId: "n-gas-wall-town",
        maxAlpha: 0.44,
        wallHeightFactor: 0.36,
        // Pale translucent warm-silver shimmer with subtle oily glint
        crestColor: "#ECECE6",
        baseColor: "#D1D5DA",
        midColor: "#B8C0C8",
        darkColor: "#8D9292",
        edgeColor: "#A6A396",
        shimmerWarmColor: "#E4D7B7"
    })
});

export const GAS_TYPE_LIST = Object.freeze([GAS_TYPES.crystal, GAS_TYPES.chlorine, GAS_TYPES.town]);

/**
 * Three low-cloud strengths for C18 & C10 (all crystal gas: pale blue-grey, NEVER green).
 * Peak opacity strictly capped <= 0.60 so infantry & tanks stay visible underneath.
 */
export const GAS_CLOUD_STRENGTHS = Object.freeze([
    Object.freeze({
        strength: 1,
        spriteId: "n-gas-cloud-1",
        label: "Light Drift",
        shortLabel: "Light",
        maxAlpha: 0.28,
        coverageBoost: -0.08,
        edgeStrength: 0.55,
        rollSpeed: 1
    }),
    Object.freeze({
        strength: 2,
        spriteId: "n-gas-cloud-2",
        label: "Heavy Roll",
        shortLabel: "Medium",
        maxAlpha: 0.44,
        coverageBoost: 0.04,
        edgeStrength: 0.72,
        rollSpeed: 1
    }),
    Object.freeze({
        strength: 3,
        spriteId: "n-gas-cloud-3",
        label: "Dense Blanket",
        shortLabel: "Heavy",
        maxAlpha: 0.60,
        coverageBoost: 0.14,
        edgeStrength: 0.88,
        rollSpeed: 1
    })
]);

export const GAS_SOURCE_ANIMS = Object.freeze([
    Object.freeze({ name: "rocket-burst", label: "Rocket Burst", frames: GAS_SOURCE_FRAMES, fps: 10, loop: false, kind: "crystal" }),
    Object.freeze({ name: "mortar-burst", label: "Mortar Shell Burst", frames: GAS_SOURCE_FRAMES, fps: 10, loop: false, kind: "crystal" }),
    Object.freeze({ name: "tank-hiss", label: "Cracked Tank Hiss", frames: GAS_SOURCE_FRAMES, fps: 8, loop: true, kind: "crystal" }),
    Object.freeze({ name: "hazmat-spray", label: "Hazmat Trooper Spray", frames: GAS_SOURCE_FRAMES, fps: 10, loop: true, kind: "crystal" }),
    Object.freeze({ name: "crack-jet-wall", label: "Wall Crack Jet", frames: GAS_SOURCE_FRAMES, fps: 10, loop: true, kind: "crystal" }),
    Object.freeze({ name: "crack-jet-tank", label: "Tank Seam Jet", frames: GAS_SOURCE_FRAMES, fps: 10, loop: true, kind: "crystal" }),
    Object.freeze({ name: "crack-jet-pipe", label: "Pipe Flange Jet", frames: GAS_SOURCE_FRAMES, fps: 10, loop: true, kind: "crystal" }),
    Object.freeze({ name: "building-burst", label: "Building Burst (Crystal)", frames: GAS_BURST_FRAMES, fps: 9, loop: false, kind: "crystal" }),
    Object.freeze({ name: "building-burst-chlorine", label: "Building Burst (Chlorine)", frames: GAS_BURST_FRAMES, fps: 9, loop: false, kind: "chlorine" }),
    Object.freeze({ name: "building-burst-town", label: "Building Burst (Town Gas)", frames: GAS_BURST_FRAMES, fps: 9, loop: false, kind: "town" })
]);

export const GAS_BADGE_ANIMS = Object.freeze([
    Object.freeze({ name: "mask-on", label: "Mask On", frames: GAS_BADGE_FRAMES, fps: 4, loop: true }),
    Object.freeze({ name: "coughing", label: "Coughing", frames: GAS_BADGE_FRAMES, fps: 6, loop: true }),
    Object.freeze({ name: "choking-alert", label: "Choking Alert", frames: GAS_BADGE_FRAMES, fps: 6, loop: true })
]);

export const GAS_SOLDIER_ANIMS = Object.freeze([
    Object.freeze({ name: "mask-on", label: "Mask On", frames: 4, fps: 4, loop: true }),
    Object.freeze({ name: "coughing", label: "Coughing", frames: 6, fps: 6, loop: true }),
    Object.freeze({ name: "choking", label: "Choking", frames: 6, fps: 6, loop: true }),
    Object.freeze({ name: "stumbling", label: "Stumbling", frames: 6, fps: 7, loop: true }),
    Object.freeze({ name: "falling", label: "Falling", frames: 6, fps: 8, loop: false }),
    Object.freeze({ name: "crawling", label: "Crawling", frames: 6, fps: 6, loop: true }),
    Object.freeze({ name: "carried-away", label: "Carried Away", frames: 6, fps: 6, loop: true })
]);

export const GAS_SPRITE_IDS = Object.freeze([
    "n-gas-cloud-1",
    "n-gas-cloud-2",
    "n-gas-cloud-3",
    "n-gas-join-v1",
    "n-gas-join-v2",
    "n-gas-join-v3",
    "n-gas-join-v4",
    "n-gas-sources",
    "n-gas-wall-crystal",
    "n-gas-wall-chlorine",
    "n-gas-wall-town",
    "n-gas-badges",
    "n-gas-soldier"
]);

export function getGasCloudStrength(strength = 1) {
    const n = Math.max(1, Math.min(3, Math.round(Number(strength) || 1)));
    return GAS_CLOUD_STRENGTHS[n - 1];
}

export function getGasType(kind = "crystal") {
    return GAS_TYPES[kind] || GAS_TYPES.crystal;
}

/** Unit travel vector (dx, dy) for each of the 8 compass directions. */
export function gasDirectionVector(dir = "e") {
    const d = 0.70710678;
    switch (dir) {
    case "n": return [0, -1];
    case "ne": return [d, -d];
    case "e": return [1, 0];
    case "se": return [d, d];
    case "s": return [0, 1];
    case "sw": return [-d, d];
    case "w": return [-1, 0];
    case "nw": return [-d, -d];
    default: return [1, 0];
    }
}
