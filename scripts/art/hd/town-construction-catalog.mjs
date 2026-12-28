/**
 * GV47 — Deterministic catalog of 20 1950s towns-under-construction sprites
 * under `art/shared/n-build-<id>/` for TW19–TW21 (`docs/gameplay/civilian-side.md`).
 *
 * Covers the 4 building stages, cleared ruin plot, brick/timber pile,
 * 3 material carriers, 3 tradespeople, refugee tent, cellar entrance,
 * sandbagged door, siren mast, gate barrier, sign board, fleeing family,
 * and packed evacuation bus.
 *
 * Strictly 1947–1956 period look, zero team colour (`team: false`),
 * zero real brands or slogans.
 */

export const TOWN_CONSTRUCTION_SPECS = Object.freeze([
    { id: "n-build-marked-plot", kind: "marked-plot", size: [96, 96], anchor: [0.5, 0.68], facings: 4, ppm: 14.5, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-build-foundation", kind: "foundation", size: [96, 96], anchor: [0.5, 0.68], facings: 4, ppm: 14.5, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-build-walls-scaffolding", kind: "walls-scaffolding", size: [96, 96], anchor: [0.5, 0.72], facings: 4, ppm: 13.5, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-build-roof-framing", kind: "roof-framing", size: [96, 96], anchor: [0.5, 0.74], facings: 4, ppm: 12.8, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-build-cleared-ruin-plot", kind: "cleared-ruin-plot", size: [96, 96], anchor: [0.5, 0.68], facings: 4, ppm: 14.5, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-build-brick-timber-pile", kind: "brick-timber-pile", size: [64, 64], anchor: [0.5, 0.70], facings: 4, ppm: 12.0, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-build-materials-handcart", kind: "materials-handcart", size: [64, 64], anchor: [0.5, 0.70], facings: 8, ppm: 9.8, animations: { push: { frames: 4, fps: 7, loop: true } } },
    { id: "n-build-materials-horse-cart", kind: "materials-horse-cart", size: [96, 96], anchor: [0.5, 0.64], facings: 8, ppm: 12.5, animations: { parked: { frames: 1, fps: 1, loop: true }, driving: { frames: 4, fps: 8, loop: true } } },
    { id: "n-build-materials-lorry", kind: "materials-lorry", size: [96, 96], anchor: [0.5, 0.64], facings: 8, ppm: 12.5, animations: { parked: { frames: 1, fps: 1, loop: true }, driving: { frames: 4, fps: 10, loop: true } } },
    { id: "n-build-mason", kind: "mason", size: [48, 48], anchor: [0.5, 0.72], facings: 8, ppm: 8.8, animations: { work: { frames: 4, fps: 7, loop: true } } },
    { id: "n-build-carpenter", kind: "carpenter", size: [48, 48], anchor: [0.5, 0.72], facings: 8, ppm: 8.8, animations: { work: { frames: 4, fps: 7, loop: true } } },
    { id: "n-build-roofer", kind: "roofer", size: [48, 48], anchor: [0.5, 0.72], facings: 8, ppm: 8.8, animations: { work: { frames: 4, fps: 7, loop: true } } },
    { id: "n-build-refugee-tent", kind: "refugee-tent", size: [96, 96], anchor: [0.5, 0.72], facings: 4, ppm: 14.0, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-build-cellar-entrance", kind: "cellar-entrance", size: [64, 64], anchor: [0.5, 0.70], facings: 4, ppm: 12.0, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-build-sandbagged-door", kind: "sandbagged-door", size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 11.8, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-build-siren-mast", kind: "siren-mast", size: [64, 64], anchor: [0.5, 0.78], facings: 4, ppm: 10.5, animations: { alert: { frames: 4, fps: 6, loop: true } } },
    { id: "n-build-gate-barrier", kind: "gate-barrier", size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 11.5, animations: { open: { frames: 1, fps: 1, loop: true }, closed: { frames: 1, fps: 1, loop: true } } },
    { id: "n-build-sign-board", kind: "sign-board", size: [48, 48], anchor: [0.5, 0.74], facings: 4, ppm: 11.8, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-build-fleeing-family", kind: "fleeing-family", size: [64, 64], anchor: [0.5, 0.72], facings: 8, ppm: 9.2, animations: { walk: { frames: 4, fps: 7, loop: true } } },
    { id: "n-build-evacuation-bus", kind: "evacuation-bus", size: [96, 96], anchor: [0.5, 0.64], facings: 8, ppm: 11.8, animations: { parked: { frames: 1, fps: 1, loop: true }, driving: { frames: 4, fps: 10, loop: true } } }
].map((s) => Object.freeze({
    ...s,
    team: false,
    size: Object.freeze(s.size),
    anchor: Object.freeze(s.anchor),
    animations: Object.freeze(
        Object.fromEntries(Object.entries(s.animations).map(([k, v]) => [k, Object.freeze(v)]))
    )
})));

export function spriteJsonForConstructionAsset(spec) {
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
