/**
 * GV23 — Deterministic catalog of 26 1950s town event props and people sprites
 * under `art/shared/n-event-<id>/`.
 *
 * Covers every item listed in GV23 for TW08–TW10: market stalls, football,
 * brass band, carousel, circus tent, stage, lanterns, wedding & funeral props,
 * snow figure, kites, ballot box, bread queue, protest signs, refugee handcart,
 * white flag, barricade, flood boat, sandbags, broken water main, well & bucket.
 *
 * Strictly 1947–1956 look, zero team colour (`team: false`), zero real-world
 * brands or slogans, zero red cross / red crescent markers.
 */

export const TOWN_EVENT_SPECS = Object.freeze([
    { id: "n-event-market-stall-produce", kind: "market-stall-produce", size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 11.0, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-event-market-stall-awning", kind: "market-stall-awning", size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 11.0, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-event-football-goal", kind: "football-goal", size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 11.5, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-event-football-player", kind: "football-player", size: [48, 48], anchor: [0.5, 0.72], facings: 8, ppm: 8.8, animations: { play: { frames: 4, fps: 8, loop: true } } },
    { id: "n-event-brass-band-stand", kind: "brass-band-stand", size: [96, 96], anchor: [0.5, 0.72], facings: 4, ppm: 12.0, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-event-brass-musician", kind: "brass-musician", size: [48, 48], anchor: [0.5, 0.72], facings: 8, ppm: 8.8, animations: { play: { frames: 4, fps: 7, loop: true } } },
    { id: "n-event-mini-carousel", kind: "mini-carousel", size: [96, 96], anchor: [0.5, 0.72], facings: 4, ppm: 12.0, animations: { spin: { frames: 4, fps: 6, loop: true } } },
    { id: "n-event-circus-tent", kind: "circus-tent", size: [96, 96], anchor: [0.5, 0.74], facings: 4, ppm: 11.5, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-event-stage", kind: "stage", size: [96, 96], anchor: [0.5, 0.72], facings: 4, ppm: 12.0, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-event-feast-lanterns", kind: "feast-lanterns", size: [64, 64], anchor: [0.5, 0.74], facings: 4, ppm: 11.0, animations: { glow: { frames: 4, fps: 4, loop: true } } },
    { id: "n-event-wedding-arch", kind: "wedding-arch", size: [64, 64], anchor: [0.5, 0.74], facings: 4, ppm: 11.5, animations: { idle: { frames: 2, fps: 2, loop: true } } },
    { id: "n-event-wedding-table", kind: "wedding-table", size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 11.5, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-event-funeral-hearse", kind: "funeral-hearse", size: [96, 96], anchor: [0.5, 0.64], facings: 8, ppm: 13.5, animations: { parked: { frames: 1, fps: 1, loop: true }, driving: { frames: 4, fps: 8, loop: true } } },
    { id: "n-event-funeral-wreath", kind: "funeral-wreath", size: [48, 48], anchor: [0.5, 0.74], facings: 4, ppm: 14.0, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-event-snow-figure", kind: "snow-figure", size: [48, 48], anchor: [0.5, 0.74], facings: 4, ppm: 12.5, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-event-kite-flier", kind: "kite-flier", size: [64, 64], anchor: [0.5, 0.76], facings: 8, ppm: 8.6, animations: { fly: { frames: 4, fps: 6, loop: true } } },
    { id: "n-event-ballot-box", kind: "ballot-box", size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 11.5, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-event-bread-queue", kind: "bread-queue", size: [64, 64], anchor: [0.5, 0.72], facings: 4, ppm: 9.8, animations: { queue: { frames: 4, fps: 4, loop: true } } },
    { id: "n-event-protester", kind: "protester", size: [48, 48], anchor: [0.5, 0.76], facings: 8, ppm: 8.4, animations: { march: { frames: 4, fps: 7, loop: true } } },
    { id: "n-event-refugee-handcart", kind: "refugee-handcart", size: [64, 64], anchor: [0.5, 0.70], facings: 8, ppm: 9.8, animations: { push: { frames: 4, fps: 7, loop: true } } },
    { id: "n-event-white-flag", kind: "white-flag", size: [48, 48], anchor: [0.5, 0.78], facings: 4, ppm: 10.5, animations: { wave: { frames: 4, fps: 6, loop: true } } },
    { id: "n-event-street-barricade", kind: "street-barricade", size: [64, 64], anchor: [0.5, 0.70], facings: 4, ppm: 11.5, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-event-flood-boat", kind: "flood-boat", size: [64, 64], anchor: [0.5, 0.64], facings: 8, ppm: 12.0, animations: { row: { frames: 4, fps: 6, loop: true } } },
    { id: "n-event-sandbag-wall", kind: "sandbag-wall", size: [64, 64], anchor: [0.5, 0.70], facings: 4, ppm: 12.0, animations: { idle: { frames: 1, fps: 1, loop: true } } },
    { id: "n-event-broken-water-main", kind: "broken-water-main", size: [64, 64], anchor: [0.5, 0.70], facings: 4, ppm: 11.5, animations: { spray: { frames: 4, fps: 8, loop: true } } },
    { id: "n-event-well-bucket", kind: "well-bucket", size: [64, 64], anchor: [0.5, 0.74], facings: 4, ppm: 11.5, animations: { draw: { frames: 4, fps: 5, loop: true } } }
].map((s) => Object.freeze({
    ...s,
    team: false,
    size: Object.freeze(s.size),
    anchor: Object.freeze(s.anchor),
    animations: Object.freeze(
        Object.fromEntries(Object.entries(s.animations).map(([k, v]) => [k, Object.freeze(v)]))
    )
})));

export function spriteJsonForEventAsset(spec) {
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
