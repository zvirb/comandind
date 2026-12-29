/**
 * GV14 — Deterministic catalog of 36 see-through neglected-building overlays
 * under `art/shared/n-neglect-<climate>-<strength>-v<1..4>/` for B17.
 *
 * 3 climates (`temperate`: moss, ivy, grass in cracks; `desert`: drifted sand,
 * dust, dry weeds; `winter`: pale lichen, icicles, un-cleared snow) × 3
 * strengths (`light`, `medium`, `heavy`) × 4 seeded variants (`v1`..`v4`).
 *
 * Zero team colour (`team: false`), transparent interior, thickest at the
 * foot of walls and corners, thin on upper roof edges.
 */

const CLIMATES = ["temperate", "desert", "winter"];
const STRENGTHS = ["light", "medium", "heavy"];
const VARIANTS = [1, 2, 3, 4];

const entries = [];
let seed = 1401;
for (const climate of CLIMATES) {
    for (const strength of STRENGTHS) {
        for (const variant of VARIANTS) {
            entries.push(Object.freeze({
                id: `n-neglect-${climate}-${strength}-v${variant}`,
                climate,
                strength,
                variant,
                size: Object.freeze([96, 96]),
                anchor: Object.freeze([0.5, 0.72]),
                facings: 1,
                team: false,
                seed: seed++,
                animations: Object.freeze({
                    idle: Object.freeze({ frames: 1, fps: 1, loop: true })
                })
            }));
        }
    }
}

export const NEGLECTED_OVERLAY_SPECS = Object.freeze(entries);

export function spriteJsonForNeglectedOverlay(spec) {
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
