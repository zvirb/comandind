/**
 * BR04 — 1950s Bridges HD PBR catalog:
 *   - `br-1950-truss`: riveted triangular steel truss bridge (end/span/pier/damaged/fallen)
 *   - `br-1950-pontoon`: floating steel/timber pontoon bridge (ramp/boat/broken, bobbing)
 *   - `br-1950-lift`: vertical-lift tower bridge with counterweights & red/green signal lamp
 */

export const BRIDGE_SPECS = Object.freeze([
    {
        id: "br-1950-truss",
        kind: "truss",
        faction: "neutral",
        name: "1950s Steel Truss Bridge",
        size: Object.freeze([144, 144]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 2,
        facingIds: Object.freeze([0, 2]),
        ppm: 17.5,
        team: false,
        animations: Object.freeze({
            end: Object.freeze({ frames: 1, fps: 1, loop: true }),
            span: Object.freeze({ frames: 1, fps: 1, loop: true }),
            pier: Object.freeze({ frames: 1, fps: 1, loop: true }),
            damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
            fallen: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    },
    {
        id: "br-1950-pontoon",
        kind: "pontoon",
        faction: "neutral",
        name: "1950s Pontoon Bridge",
        size: Object.freeze([128, 128]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 2,
        facingIds: Object.freeze([0, 2]),
        ppm: 18.0,
        team: false,
        animations: Object.freeze({
            ramp: Object.freeze({ frames: 1, fps: 1, loop: true }),
            boat: Object.freeze({ frames: 2, fps: 3, loop: true }),
            broken: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    },
    {
        id: "br-1950-lift",
        kind: "lift",
        faction: "factionA",
        name: "1950s Vertical-Lift Bridge",
        size: Object.freeze([192, 208]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 2,
        facingIds: Object.freeze([0, 2]),
        ppm: 15.8,
        team: true,
        animations: Object.freeze({
            closed: Object.freeze({ frames: 1, fps: 1, loop: true }),
            raising: Object.freeze({ frames: 3, fps: 4, loop: false }),
            open: Object.freeze({ frames: 1, fps: 1, loop: true }),
            lowering: Object.freeze({ frames: 3, fps: 4, loop: false }),
            damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
            fallen: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    }
]);

export function spriteJsonForBridge(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        facingIds: [...spec.facingIds],
        team: Boolean(spec.team),
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        ),
        density: 2,
        displayScale: 0.5,
        sizeFactor: 1
    };
}
