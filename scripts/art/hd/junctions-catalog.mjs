/**
 * GT10 — Catalog of the five capturable map junctions under `art/shared/<id>/`:
 *   - n-junction-rail (4x3)
 *   - n-junction-port (5x3)
 *   - n-junction-dam (5x2)
 *   - n-junction-oil-terminal (4x3)
 *   - n-junction-radio-station (3x3)
 *
 * Each has `team: true` for its owner capture flag mask (neutral shows plain
 * cloth, captured shows owner colour) and 4 states (`idle`, `active`, `damaged`, `ruined`).
 */

const JUNCTION_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 4, fps: 4, loop: true }),
    active: Object.freeze({ frames: 4, fps: 8, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    ruined: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const JUNCTION_SPECS = Object.freeze([
    {
        id: "n-junction-rail",
        kind: "rail",
        width: 4,
        height: 3,
        size: Object.freeze([256, 224]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 2,
        ppm: 12.0,
        team: true,
        animations: JUNCTION_ANIMS
    },
    {
        id: "n-junction-port",
        kind: "port",
        width: 5,
        height: 3,
        size: Object.freeze([288, 256]),
        anchor: Object.freeze([0.5, 0.64]),
        facings: 2,
        ppm: 11.4,
        team: true,
        animations: JUNCTION_ANIMS
    },
    {
        id: "n-junction-dam",
        kind: "dam",
        width: 5,
        height: 2,
        size: Object.freeze([288, 224]),
        anchor: Object.freeze([0.5, 0.64]),
        facings: 2,
        ppm: 11.8,
        team: true,
        animations: JUNCTION_ANIMS
    },
    {
        id: "n-junction-oil-terminal",
        kind: "oil-terminal",
        width: 4,
        height: 3,
        size: Object.freeze([256, 224]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 2,
        ppm: 11.8,
        team: true,
        animations: JUNCTION_ANIMS
    },
    {
        id: "n-junction-radio-station",
        kind: "radio-station",
        width: 3,
        height: 3,
        size: Object.freeze([224, 256]),
        anchor: Object.freeze([0.5, 0.68]),
        facings: 2,
        ppm: 12.4,
        team: true,
        animations: JUNCTION_ANIMS
    }
]);

export function spriteJsonForJunction(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: true,
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([k, v]) => [k, { ...v }])
        )
    };
}
