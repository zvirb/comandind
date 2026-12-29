/**
 * GV56 — Deterministic catalog of 1950s small street & garden props under
 * `art/shared/n-small-<slug>/` for M44 (`docs/gameplay/small-things.md`).
 *
 * Covers green, desert and winter climates with at least 3 versions of common
 * items, 1-tile joinable fences and walls (with corners & gates), explicit
 * whole / bent / flat / open / spray damage states, and loose flying debris.
 *
 * Strictly 1947–1956 realistic look, zero team colour (`team: false`), zero
 * real-world brands, logos, or royal ciphers, zero red cross / red crescent.
 */

const STD_ANIMS = {
    whole: { frames: 1, fps: 1, loop: true },
    bent: { frames: 1, fps: 1, loop: true },
    flat: { frames: 1, fps: 1, loop: true }
};

const GATE_ANIMS = {
    whole: { frames: 1, fps: 1, loop: true },
    open: { frames: 1, fps: 1, loop: true },
    bent: { frames: 1, fps: 1, loop: true },
    flat: { frames: 1, fps: 1, loop: true }
};

const SPRAY_ANIMS = {
    whole: { frames: 1, fps: 1, loop: true },
    bent: { frames: 1, fps: 1, loop: true },
    spray: { frames: 4, fps: 8, loop: true },
    flat: { frames: 1, fps: 1, loop: true }
};

const WASHING_ANIMS = {
    whole: { frames: 2, fps: 2, loop: true },
    bent: { frames: 1, fps: 1, loop: true },
    flat: { frames: 1, fps: 1, loop: true }
};

const FLY_ANIMS = {
    fly: { frames: 8, fps: 12, loop: true }
};

const FENCE_BASE = { size: [64, 64], anchor: [0.5, 0.60], facings: 4, ppm: 11.5, joinable: true };
const GATE_BASE = { size: [80, 80], anchor: [0.5, 0.58], facings: 4, ppm: 11.5, joinable: true };
const WALL_BASE = { size: [64, 64], anchor: [0.5, 0.60], facings: 4, ppm: 11.5, joinable: true };
const POLE_BASE = { size: [80, 80], anchor: [0.5, 0.64], facings: 4, ppm: 7.4 };
const SHED_BASE = { size: [80, 80], anchor: [0.5, 0.72], facings: 4, ppm: 9.8 };
const STALL_BASE = { size: [72, 72], anchor: [0.5, 0.64], facings: 4, ppm: 10.0 };
const WASHING_BASE = { size: [72, 72], anchor: [0.5, 0.64], facings: 4, ppm: 9.6 };
const MED_BASE = { size: [64, 64], anchor: [0.5, 0.68], facings: 4, ppm: 11.0 };
const SM_BASE = { size: [48, 48], anchor: [0.5, 0.66], facings: 4, ppm: 11.8 };
const HYDRANT_BASE = { size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 11.5 };
const DEBRIS_BASE = { size: [48, 48], anchor: [0.5, 0.56], facings: 1, ppm: 12.0 };

export const SMALL_THINGS_SPAN = 2.9;

const RAW_SPECS = [
    // 1. Wood fences (4 versions + gate + corner)
    { id: "n-small-fence-wood-picket", kind: "fence-wood", variant: "picket", climate: "green", category: "fence-wood", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wood-rail", kind: "fence-wood", variant: "rail", climate: "green", category: "fence-wood", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wood-board", kind: "fence-wood", variant: "board", climate: "desert", category: "fence-wood", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wood-winter", kind: "fence-wood", variant: "picket", climate: "winter", category: "fence-wood", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wood-gate", kind: "fence-wood-gate", variant: "picket", climate: "green", category: "fence-wood", ...GATE_BASE, animations: GATE_ANIMS },
    { id: "n-small-fence-wood-corner", kind: "fence-wood-corner", variant: "picket", climate: "green", category: "fence-wood", ...FENCE_BASE, animations: STD_ANIMS },

    // 2. Wire mesh fences (3 versions + gate + corner)
    { id: "n-small-fence-wire-mesh", kind: "fence-wire", variant: "mesh", climate: "green", category: "fence-wire", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wire-farm", kind: "fence-wire", variant: "farm", climate: "desert", category: "fence-wire", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wire-winter", kind: "fence-wire", variant: "mesh", climate: "winter", category: "fence-wire", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wire-gate", kind: "fence-wire-gate", variant: "mesh", climate: "green", category: "fence-wire", ...GATE_BASE, animations: GATE_ANIMS },
    { id: "n-small-fence-wire-corner", kind: "fence-wire-corner", variant: "mesh", climate: "green", category: "fence-wire", ...FENCE_BASE, animations: STD_ANIMS },

    // 3. Wattle fences (3 versions + gate + corner)
    { id: "n-small-fence-wattle-green", kind: "fence-wattle", variant: "woven", climate: "green", category: "fence-wattle", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wattle-desert", kind: "fence-wattle", variant: "reed", climate: "desert", category: "fence-wattle", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wattle-winter", kind: "fence-wattle", variant: "woven", climate: "winter", category: "fence-wattle", ...FENCE_BASE, animations: STD_ANIMS },
    { id: "n-small-fence-wattle-gate", kind: "fence-wattle-gate", variant: "woven", climate: "green", category: "fence-wattle", ...GATE_BASE, animations: GATE_ANIMS },
    { id: "n-small-fence-wattle-corner", kind: "fence-wattle-corner", variant: "woven", climate: "green", category: "fence-wattle", ...FENCE_BASE, animations: STD_ANIMS },

    // 4. Low 1-tile walls (stone, brick, mud + corners + winter)
    { id: "n-small-wall-stone", kind: "wall-stone", variant: "dry", climate: "green", category: "wall", ...WALL_BASE, animations: STD_ANIMS },
    { id: "n-small-wall-stone-winter", kind: "wall-stone", variant: "dry", climate: "winter", category: "wall", ...WALL_BASE, animations: STD_ANIMS },
    { id: "n-small-wall-stone-corner", kind: "wall-stone-corner", variant: "dry", climate: "green", category: "wall", ...WALL_BASE, animations: STD_ANIMS },
    { id: "n-small-wall-brick", kind: "wall-brick", variant: "red", climate: "green", category: "wall", ...WALL_BASE, animations: STD_ANIMS },
    { id: "n-small-wall-brick-winter", kind: "wall-brick", variant: "red", climate: "winter", category: "wall", ...WALL_BASE, animations: STD_ANIMS },
    { id: "n-small-wall-brick-corner", kind: "wall-brick-corner", variant: "red", climate: "green", category: "wall", ...WALL_BASE, animations: STD_ANIMS },
    { id: "n-small-wall-mud", kind: "wall-mud", variant: "adobe", climate: "desert", category: "wall", ...WALL_BASE, animations: STD_ANIMS },
    { id: "n-small-wall-mud-corner", kind: "wall-mud-corner", variant: "adobe", climate: "desert", category: "wall", ...WALL_BASE, animations: STD_ANIMS },

    // 5. Lamp posts, signposts & telegraph poles
    { id: "n-small-lamppost-green", kind: "lamppost", variant: "iron", climate: "green", category: "pole", ...POLE_BASE, animations: STD_ANIMS },
    { id: "n-small-lamppost-desert", kind: "lamppost", variant: "concrete", climate: "desert", category: "pole", ...POLE_BASE, animations: STD_ANIMS },
    { id: "n-small-lamppost-winter", kind: "lamppost", variant: "iron", climate: "winter", category: "pole", ...POLE_BASE, animations: STD_ANIMS },
    { id: "n-small-signpost-green", kind: "signpost", variant: "finger", climate: "green", category: "pole", ...POLE_BASE, animations: STD_ANIMS },
    { id: "n-small-signpost-desert", kind: "signpost", variant: "road", climate: "desert", category: "pole", ...POLE_BASE, animations: STD_ANIMS },
    { id: "n-small-signpost-winter", kind: "signpost", variant: "finger", climate: "winter", category: "pole", ...POLE_BASE, animations: STD_ANIMS },
    { id: "n-small-telegraph-pole-green", kind: "telegraph-pole", variant: "timber", climate: "green", category: "pole", ...POLE_BASE, animations: STD_ANIMS },
    { id: "n-small-telegraph-pole-desert", kind: "telegraph-pole", variant: "bleached", climate: "desert", category: "pole", ...POLE_BASE, animations: STD_ANIMS },
    { id: "n-small-telegraph-pole-winter", kind: "telegraph-pole", variant: "timber", climate: "winter", category: "pole", ...POLE_BASE, animations: STD_ANIMS },

    // 6. Stalls & carts
    { id: "n-small-stall-green", kind: "stall", variant: "produce", climate: "green", category: "market", ...STALL_BASE, animations: STD_ANIMS },
    { id: "n-small-stall-desert", kind: "stall", variant: "spice", climate: "desert", category: "market", ...STALL_BASE, animations: STD_ANIMS },
    { id: "n-small-stall-winter", kind: "stall", variant: "cloth", climate: "winter", category: "market", ...STALL_BASE, animations: STD_ANIMS },
    { id: "n-small-cart-green", kind: "cart", variant: "wooden", climate: "green", category: "market", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-cart-desert", kind: "cart", variant: "sacks", climate: "desert", category: "market", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-cart-winter", kind: "cart", variant: "firewood", climate: "winter", category: "market", ...MED_BASE, animations: STD_ANIMS },

    // 7. Tables & chairs + Benches
    { id: "n-small-table-chairs-green", kind: "table-chairs", variant: "cafe", climate: "green", category: "furniture", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-table-chairs-desert", kind: "table-chairs", variant: "tea", climate: "desert", category: "furniture", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-table-chairs-winter", kind: "table-chairs", variant: "cafe", climate: "winter", category: "furniture", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-bench-green", kind: "bench", variant: "slat", climate: "green", category: "furniture", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-bench-desert", kind: "bench", variant: "stone", climate: "desert", category: "furniture", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-bench-winter", kind: "bench", variant: "slat", climate: "winter", category: "furniture", ...MED_BASE, animations: STD_ANIMS },

    // 8. Bins, letter boxes, crates & barrels
    { id: "n-small-bin-galvanized", kind: "bin", variant: "galvanized", climate: "green", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-bin-wire", kind: "bin", variant: "wire", climate: "desert", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-bin-winter", kind: "bin", variant: "galvanized", climate: "winter", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-letterbox-pillar", kind: "letterbox", variant: "pillar", climate: "green", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-letterbox-post", kind: "letterbox", variant: "post", climate: "desert", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-letterbox-winter", kind: "letterbox", variant: "pillar", climate: "winter", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-crate-green", kind: "crate", variant: "timber", climate: "green", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-crate-desert", kind: "crate", variant: "slatted", climate: "desert", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-crate-winter", kind: "crate", variant: "timber", climate: "winter", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-barrel-wood", kind: "barrel", variant: "wood", climate: "green", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-barrel-steel", kind: "barrel", variant: "steel", climate: "desert", category: "street-small", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-barrel-winter", kind: "barrel", variant: "steel", climate: "winter", category: "street-small", ...SM_BASE, animations: STD_ANIMS },

    // 9. Hydrants & water troughs (with spray fountain state)
    { id: "n-small-hydrant-green", kind: "hydrant", variant: "cast", climate: "green", category: "water", ...HYDRANT_BASE, animations: SPRAY_ANIMS },
    { id: "n-small-hydrant-desert", kind: "hydrant", variant: "brass", climate: "desert", category: "water", ...HYDRANT_BASE, animations: SPRAY_ANIMS },
    { id: "n-small-hydrant-winter", kind: "hydrant", variant: "cast", climate: "winter", category: "water", ...HYDRANT_BASE, animations: SPRAY_ANIMS },
    { id: "n-small-trough-stone", kind: "trough", variant: "stone", climate: "green", category: "water", ...MED_BASE, animations: SPRAY_ANIMS },
    { id: "n-small-trough-galvanized", kind: "trough", variant: "galvanized", climate: "winter", category: "water", ...MED_BASE, animations: SPRAY_ANIMS },
    { id: "n-small-trough-desert", kind: "trough", variant: "clay", climate: "desert", category: "water", ...MED_BASE, animations: SPRAY_ANIMS },

    // 10. Washing lines, tents, sheds & bicycles
    { id: "n-small-washing-line-green", kind: "washing-line", variant: "linen", climate: "green", category: "garden", ...WASHING_BASE, animations: WASHING_ANIMS },
    { id: "n-small-washing-line-desert", kind: "washing-line", variant: "bright", climate: "desert", category: "garden", ...WASHING_BASE, animations: WASHING_ANIMS },
    { id: "n-small-washing-line-winter", kind: "washing-line", variant: "wool", climate: "winter", category: "garden", ...WASHING_BASE, animations: WASHING_ANIMS },
    { id: "n-small-tent-green", kind: "tent", variant: "canvas", climate: "green", category: "garden", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-tent-desert", kind: "tent", variant: "stripe", climate: "desert", category: "garden", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-tent-winter", kind: "tent", variant: "canvas", climate: "winter", category: "garden", ...MED_BASE, animations: STD_ANIMS },
    { id: "n-small-shed-green", kind: "shed", variant: "timber", climate: "green", category: "garden", ...SHED_BASE, animations: STD_ANIMS },
    { id: "n-small-shed-desert", kind: "shed", variant: "iron", climate: "desert", category: "garden", ...SHED_BASE, animations: STD_ANIMS },
    { id: "n-small-shed-winter", kind: "shed", variant: "timber", climate: "winter", category: "garden", ...SHED_BASE, animations: STD_ANIMS },
    { id: "n-small-bicycle-roadster", kind: "bicycle", variant: "roadster", climate: "green", category: "garden", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-bicycle-carrier", kind: "bicycle", variant: "carrier", climate: "desert", category: "garden", ...SM_BASE, animations: STD_ANIMS },
    { id: "n-small-bicycle-winter", kind: "bicycle", variant: "roadster", climate: "winter", category: "garden", ...SM_BASE, animations: STD_ANIMS },

    // 11. Loose flying debris bits (8-frame tumble)
    { id: "n-small-debris-wood", kind: "debris", variant: "wood", climate: "green", category: "debris", ...DEBRIS_BASE, animations: FLY_ANIMS },
    { id: "n-small-debris-masonry", kind: "debris", variant: "masonry", climate: "desert", category: "debris", ...DEBRIS_BASE, animations: FLY_ANIMS },
    { id: "n-small-debris-goods", kind: "debris", variant: "goods", climate: "green", category: "debris", ...DEBRIS_BASE, animations: FLY_ANIMS },
    { id: "n-small-debris-metal", kind: "debris", variant: "metal", climate: "winter", category: "debris", ...DEBRIS_BASE, animations: FLY_ANIMS }
];

export const SMALL_THINGS_SPECS = Object.freeze(
    RAW_SPECS.map((s) => Object.freeze({
        ...s,
        team: false,
        joinable: Boolean(s.joinable),
        size: Object.freeze([...s.size]),
        anchor: Object.freeze([...s.anchor]),
        animations: Object.freeze(
            Object.fromEntries(Object.entries(s.animations).map(([k, v]) => [k, Object.freeze({ ...v })]))
        )
    }))
);

export function spriteJsonForSmallThing(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: false,
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}
