/**
 * GV51 — Deterministic catalog of 12 rooftop-combat sprites under
 * `art/shared/n-roof-*` for U39:
 *   - 9 architectural / fortification layers (`facings: 1`, `day`/`night`, `team: false`)
 *   - 3 rooftop soldier sets (`facings: 16`, `48x48`, `ppm: 5.8`, `team: false`,
 *     animations `fallback`, `fire`, `kneel`, `prone`, `spot` — 2 frames each)
 */

const LAYER_ANIMS = Object.freeze({
    day: Object.freeze({ frames: 1, fps: 1, loop: true }),
    night: Object.freeze({ frames: 1, fps: 1, loop: true })
});

const SOLDIER_ANIMS = Object.freeze({
    fallback: Object.freeze({ frames: 2, fps: 6, loop: false }),
    fire: Object.freeze({ frames: 2, fps: 7, loop: true }),
    kneel: Object.freeze({ frames: 2, fps: 2, loop: true }),
    prone: Object.freeze({ frames: 2, fps: 2, loop: true }),
    spot: Object.freeze({ frames: 2, fps: 2.5, loop: true })
});

export const ROOF_LAYER_SPECS = Object.freeze([
    { id: "n-roof-parapet-desert", kind: "parapet-desert", size: [96, 48] },
    { id: "n-roof-parapet-hq", kind: "parapet-hq", size: [112, 48] },
    { id: "n-roof-parapet-barracks", kind: "parapet-barracks", size: [96, 48] },
    { id: "n-roof-parapet-bunker", kind: "parapet-bunker", size: [96, 48] },
    { id: "n-roof-hatch", kind: "hatch", size: [48, 48] },
    { id: "n-roof-stair-top", kind: "stair-top", size: [48, 48] },
    { id: "n-roof-sandbags", kind: "sandbags", size: [64, 48] },
    { id: "n-roof-camo-net", kind: "camo-net", size: [96, 64] },
    { id: "n-roof-ammo-crate", kind: "ammo-crate", size: [48, 48] }
].map((s) => Object.freeze({
    ...s,
    layer: true,
    size: Object.freeze(s.size),
    anchor: Object.freeze([0.5, 0.5]),
    facings: 1,
    team: false,
    animations: LAYER_ANIMS
})));

export const ROOF_SOLDIER_SPECS = Object.freeze([
    { id: "n-roof-soldier-uncc", faction: "uncc", coat: "#4E5B42", accent: "#394430", hat: "helmet", skin: "#D4A686", seed: 5101 },
    { id: "n-roof-soldier-nalf", faction: "nalf", coat: "#B29A6E", accent: "#7B6846", hat: "helmet", skin: "#C08E68", seed: 5102 },
    { id: "n-roof-soldier-gec", faction: "gec", coat: "#45525E", accent: "#303942", hat: "alpine-hat", skin: "#D8AE90", seed: 5103 }
].map((s) => Object.freeze({
    ...s,
    layer: false,
    size: Object.freeze([48, 48]),
    anchor: Object.freeze([0.5, 0.56]),
    facings: 16,
    ppm: 5.8,
    team: false,
    animations: SOLDIER_ANIMS
})));

export const ROOFTOP_COMBAT_SPECS = Object.freeze([...ROOF_LAYER_SPECS, ...ROOF_SOLDIER_SPECS]);

export function spriteJsonForRooftop(spec) {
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
