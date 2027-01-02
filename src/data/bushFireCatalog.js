/**
 * GV19 — Single source of truth catalog for bush fire overlay effects (M33).
 *
 * All tree fire overlays share the exact `size: [160, 160]` and
 * `anchor: [0.38, 0.58]` coordinate space of RA02 `n-trees-*` sheets so they
 * composite directly over living/damaged RA02 trees WITHOUT redrawing any tree.
 *
 * Strictly 1950s realistic fire, wood smoke, ash, foam, rain & steam palette
 * (DS16 compliant: smoke <= 0.60 alpha, no crystal blue/violet glow, no blood).
 *
 * Pure data & helpers: zero DOM, zero PIXI, zero Canvas; safe in Node/Jest/browser.
 */

export const BUSH_FIRE_FRAME_TREE = Object.freeze([160, 160]);
export const BUSH_FIRE_ANCHOR_TREE = Object.freeze([0.38, 0.58]);
export const BUSH_FIRE_PIVOT_TREE = Object.freeze([
    Math.round(BUSH_FIRE_FRAME_TREE[0] * BUSH_FIRE_ANCHOR_TREE[0]),
    Math.round(BUSH_FIRE_FRAME_TREE[1] * BUSH_FIRE_ANCHOR_TREE[1])
]);

export const BUSH_FIRE_FRAME_SMOKE = Object.freeze([112, 192]);
export const BUSH_FIRE_ANCHOR_SMOKE = Object.freeze([0.30, 0.92]);

export const BUSH_FIRE_FRAME_LEAVES = Object.freeze([96, 72]);
export const BUSH_FIRE_ANCHOR_LEAVES = Object.freeze([0.50, 0.50]);

export const BUSH_FIRE_FRAME_GLOW = Object.freeze([160, 128]);
export const BUSH_FIRE_ANCHOR_GLOW = Object.freeze([0.38, 0.66]);

export const BUSH_FIRE_VERSIONS = Object.freeze([1, 2, 3]);

/** DS16-compliant palette tokens for bush fires (no crystal blue or violet). */
export const BUSH_FIRE_PALETTE = Object.freeze({
    coreWhite: "#FFF0BF",
    flameYellow: "#FFB838",
    flameOrange: "#F06419",
    flameRed: "#C4310D",
    emberDark: "#6E1807",
    emberChar: "#3B0E06",
    smokeDeep: "#291E18",
    smokeMid: "#473528",
    smokeWarm: "#6B503D",
    smokeRim: "#8B715C",
    ashDark: "#64605B",
    ashLight: "#C7C1B8",
    glowInner: "#FF8B24",
    glowOuter: "#C94610",
    foamBright: "#E6E3DA",
    foamMid: "#C9C5B8",
    foamEdge: "#9E9A8C",
    rainStreak: "#B9C6D1",
    steamBright: "#E9ECE9",
    steamSoft: "#C5CCC9"
});

/** Peak alpha caps (DS16 §5: smoke/steam strictly <= 0.60). */
export const BUSH_FIRE_SMOKE_MAX_ALPHA = 0.60;
export const BUSH_FIRE_STEAM_MAX_ALPHA = 0.58;

/**
 * The 7 fire progression stages per tree family.
 * Each stage ships in 3 distinct variants (`<stage>-v1`, `-v2`, `-v3`).
 */
export const BUSH_FIRE_STAGES = Object.freeze([
    Object.freeze({
        id: "brush-burn",
        label: "Brush Burning",
        shortLabel: "Brush",
        frames: 5,
        fps: 10,
        loop: true,
        description: "Low understory brush flames licking around the root flare below the tree."
    }),
    Object.freeze({
        id: "trunk-climb",
        label: "Trunk Climb",
        shortLabel: "Climb",
        frames: 5,
        fps: 11,
        loop: true,
        description: "Tongues of fire climbing up the trunk toward the lower boughs."
    }),
    Object.freeze({
        id: "crown-flash",
        label: "Crown Flashover",
        shortLabel: "Crown",
        frames: 6,
        fps: 10,
        loop: false,
        description: "The entire crown igniting at once in a roaring orange-gold burst."
    }),
    Object.freeze({
        id: "fire-wall",
        label: "Wall of Fire",
        shortLabel: "Wall",
        frames: 5,
        fps: 10,
        loop: true,
        description: "Broad surging fire curtain spanning neighboring trees horizontally."
    }),
    Object.freeze({
        id: "branch-fall",
        label: "Falling Branches",
        shortLabel: "Branches",
        frames: 5,
        fps: 10,
        loop: false,
        description: "Burning bough shards tearing loose and arcing down with spark tails."
    }),
    Object.freeze({
        id: "trunk-break",
        label: "Breaking Trunk",
        shortLabel: "Break",
        frames: 6,
        fps: 9,
        loop: false,
        description: "Glowing stress fracture splitting the trunk with an ember-lit break arc."
    }),
    Object.freeze({
        id: "glowing-ash",
        label: "Glowing & Ash",
        shortLabel: "Ash",
        frames: 4,
        fps: 6,
        loop: true,
        description: "Pulsing ember fissures along the charred trunk with settling pale ash."
    })
]);

/**
 * Three tree families matching real measured RA02 `n-trees-*` pixel bounds
 * inside 160x160 frames with anchor [0.38, 0.58].
 */
export const BUSH_FIRE_FAMILIES = Object.freeze([
    Object.freeze({
        id: "broadleaf",
        label: "Broad-Leaved",
        spriteId: "n-bush-fire-broadleaf",
        climate: "temperate",
        ra02SpriteId: "n-trees-temperate",
        ra02Anim: "oak",
        ra02Frames: Object.freeze([0, 1, 2]),
        // Measured from art/shared/n-trees-temperate/sheet.png oak-0..2
        baseX: 61,
        baseY: 95,
        trunkTopY: 64,
        trunkHalfW: 7,
        crownX: 62,
        crownY: 53,
        crownRx: 34,
        crownRy: 29,
        shape: "round"
    }),
    Object.freeze({
        id: "pine",
        label: "Pine",
        spriteId: "n-bush-fire-pine",
        climate: "winter",
        ra02SpriteId: "n-trees-winter",
        ra02Anim: "fir",
        ra02AltSpriteId: "n-trees-temperate",
        ra02AltAnim: "pine",
        ra02Frames: Object.freeze([0, 1, 2]),
        // Measured from art/shared/n-trees-winter/sheet.png fir-0..2 and temperate pine-0..2
        baseX: 60,
        baseY: 105,
        trunkTopY: 74,
        trunkHalfW: 5,
        crownX: 60,
        crownY: 72,
        crownApexY: 37,
        crownBaseY: 104,
        crownBaseHalfW: 26,
        shape: "cone"
    }),
    Object.freeze({
        id: "desert",
        label: "Dry Desert",
        spriteId: "n-bush-fire-desert",
        climate: "desert",
        ra02SpriteId: "n-trees-desert",
        ra02Anim: "acacia",
        ra02AltAnim: "palm",
        ra02Frames: Object.freeze([0, 1, 2]),
        // Measured from art/shared/n-trees-desert/sheet.png acacia-0..2
        baseX: 59,
        baseY: 94,
        trunkTopY: 60,
        trunkHalfW: 6,
        crownX: 57,
        crownY: 48,
        crownRx: 33,
        crownRy: 19,
        shape: "umbrella"
    })
]);

export const BUSH_FIRE_SMOKE_ANIMS = Object.freeze([
    Object.freeze({ name: "column-v1", version: 1, frames: 6, fps: 8, loop: true }),
    Object.freeze({ name: "column-v2", version: 2, frames: 6, fps: 8, loop: true }),
    Object.freeze({ name: "column-v3", version: 3, frames: 6, fps: 8, loop: true })
]);

export const BUSH_FIRE_LEAF_ANIMS = Object.freeze([
    Object.freeze({ name: "broadleaf-v1", family: "broadleaf", version: 1, frames: 4, fps: 12, loop: true }),
    Object.freeze({ name: "broadleaf-v2", family: "broadleaf", version: 2, frames: 4, fps: 12, loop: true }),
    Object.freeze({ name: "broadleaf-v3", family: "broadleaf", version: 3, frames: 4, fps: 12, loop: true }),
    Object.freeze({ name: "pine-v1", family: "pine", version: 1, frames: 4, fps: 12, loop: true }),
    Object.freeze({ name: "pine-v2", family: "pine", version: 2, frames: 4, fps: 12, loop: true }),
    Object.freeze({ name: "pine-v3", family: "pine", version: 3, frames: 4, fps: 12, loop: true }),
    Object.freeze({ name: "desert-v1", family: "desert", version: 1, frames: 4, fps: 12, loop: true }),
    Object.freeze({ name: "desert-v2", family: "desert", version: 2, frames: 4, fps: 12, loop: true }),
    Object.freeze({ name: "desert-v3", family: "desert", version: 3, frames: 4, fps: 12, loop: true })
]);

export const BUSH_FIRE_GLOW_ANIMS = Object.freeze([
    Object.freeze({ name: "brush-glow", stage: "brush-burn", radiusScale: 0.72, intensity: 0.72, frames: 4, fps: 8, loop: true }),
    Object.freeze({ name: "crown-glow", stage: "crown-flash", radiusScale: 1.00, intensity: 0.94, frames: 4, fps: 8, loop: true }),
    Object.freeze({ name: "wall-glow", stage: "fire-wall", radiusScale: 1.24, intensity: 1.00, frames: 4, fps: 8, loop: true })
]);

export const BUSH_FIRE_SUPPRESS_ANIMS = Object.freeze([
    Object.freeze({ name: "foam-v1", kind: "foam", version: 1, frames: 4, fps: 6, loop: false }),
    Object.freeze({ name: "foam-v2", kind: "foam", version: 2, frames: 4, fps: 6, loop: false }),
    Object.freeze({ name: "foam-v3", kind: "foam", version: 3, frames: 4, fps: 6, loop: false }),
    Object.freeze({ name: "rain-douse-v1", kind: "rain-douse", version: 1, frames: 5, fps: 12, loop: true }),
    Object.freeze({ name: "rain-douse-v2", kind: "rain-douse", version: 2, frames: 5, fps: 12, loop: true }),
    Object.freeze({ name: "rain-douse-v3", kind: "rain-douse", version: 3, frames: 5, fps: 12, loop: true }),
    Object.freeze({ name: "steam-v1", kind: "steam", version: 1, frames: 5, fps: 8, loop: true }),
    Object.freeze({ name: "steam-v2", kind: "steam", version: 2, frames: 5, fps: 8, loop: true }),
    Object.freeze({ name: "steam-v3", kind: "steam", version: 3, frames: 5, fps: 8, loop: true })
]);

export const BUSH_FIRE_SPRITE_IDS = Object.freeze([
    "n-bush-fire-broadleaf",
    "n-bush-fire-pine",
    "n-bush-fire-desert",
    "n-bush-fire-smoke",
    "n-bush-fire-leaves",
    "n-bush-fire-glow",
    "n-bush-fire-suppress"
]);

export function bushFireAnimName(stageId, version = 1) {
    const v = Math.max(1, Math.min(3, Math.trunc(Number(version) || 1)));
    return `${stageId}-v${v}`;
}

export function getBushFireFamily(familyId) {
    return BUSH_FIRE_FAMILIES.find((f) => f.id === familyId) || BUSH_FIRE_FAMILIES[0];
}

export function getBushFireStage(stageId) {
    return BUSH_FIRE_STAGES.find((s) => s.id === stageId) || BUSH_FIRE_STAGES[0];
}

/** Build the animation map JSON for one tree family's `sprite.json`. */
export function buildTreeOverlayAnimations() {
    const animations = {};
    for (const stage of BUSH_FIRE_STAGES) {
        for (const v of BUSH_FIRE_VERSIONS) {
            animations[bushFireAnimName(stage.id, v)] = {
                frames: stage.frames,
                fps: stage.fps,
                loop: stage.loop
            };
        }
    }
    return animations;
}
