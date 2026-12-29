/**
 * GT12 — Catalog of 9 1950s Storyboard I campaign set-piece props under
 * `art/shared/n-story-<id>/`.
 *
 * Strictly 1947–1956 realistic look: riveted steel, slate-ivory concrete,
 * glass tubes, brass manifolds, canvas, wood. Zero team colour (`team: false`),
 * zero red-cross/red-crescent emblems (medicine uses pale blue `#7CC4E8` +
 * white only), zero chimney smoke on the Geneva sealed crystal furnaces.
 */

export const STORY_SETPIECE_SPECS = Object.freeze([
    {
        id: "n-story-station-one",
        kind: "station-one",
        label: "Station One (Crater Power Dome)",
        size: [256, 256],
        anchor: [0.5, 0.72],
        facings: 1,
        ppm: 18,
        animations: {
            idle: { frames: 4, fps: 4, loop: true },
            charging: { frames: 4, fps: 6, loop: true },
            "full-load": { frames: 4, fps: 8, loop: true },
            venting: { frames: 4, fps: 6, loop: true },
            breached: { frames: 4, fps: 8, loop: true },
            wreck: { frames: 1, fps: 1, loop: true }
        }
    },
    {
        id: "n-story-alpine-cooling-station",
        kind: "alpine-cooling-station",
        label: "Alpine Cooling Station",
        size: [144, 144],
        anchor: [0.5, 0.72],
        facings: 4,
        ppm: 19,
        animations: {
            active: { frames: 4, fps: 6, loop: true },
            wreck: { frames: 4, fps: 6, loop: true }
        }
    },
    {
        id: "n-story-smokeless-furnace-pad",
        kind: "smokeless-furnace-pad",
        label: "Geneva Sealed Crystal Furnace (Pad)",
        size: [160, 192],
        anchor: [0.5, 0.76],
        facings: 4,
        ppm: 18,
        animations: {
            cold: { frames: 2, fps: 2, loop: true },
            damaged: { frames: 1, fps: 1, loop: true },
            rubble: { frames: 1, fps: 1, loop: true }
        }
    },
    {
        id: "n-story-smokeless-furnace-lowloader",
        kind: "smokeless-furnace-lowloader",
        label: "Geneva Sealed Crystal Furnace (Low-Loader)",
        size: [144, 144],
        anchor: [0.5, 0.66],
        facings: 8,
        ppm: 15,
        animations: {
            parked: { frames: 1, fps: 1, loop: true },
            moving: { frames: 4, fps: 8, loop: true },
            wreck: { frames: 1, fps: 1, loop: true }
        }
    },
    {
        id: "n-story-gec-tank-un-band",
        kind: "gec-tank-un-band",
        label: "UN-Banded Geneva Precision Tank",
        size: [112, 112],
        anchor: [0.5, 0.62],
        facings: 8,
        ppm: 10.5,
        animations: {
            idle: { frames: 1, fps: 1, loop: true },
            move: { frames: 4, fps: 8, loop: true },
            fire: { frames: 2, fps: 8, loop: true }
        }
    },
    {
        id: "n-story-gec-light-tank-un-band",
        kind: "gec-light-tank-un-band",
        label: "UN-Banded Geneva Oscillating Tank",
        size: [112, 112],
        anchor: [0.5, 0.62],
        facings: 8,
        ppm: 10.5,
        animations: {
            idle: { frames: 1, fps: 1, loop: true },
            move: { frames: 4, fps: 8, loop: true },
            fire: { frames: 2, fps: 8, loop: true }
        }
    },
    {
        id: "n-story-truce-medical-tent",
        kind: "truce-medical-tent",
        label: "Truce Medical Tent (Pale Blue & White)",
        size: [160, 144],
        anchor: [0.5, 0.60],
        facings: 4,
        ppm: 18,
        animations: {
            open: { frames: 4, fps: 4, loop: true },
            closed: { frames: 1, fps: 1, loop: true },
            damaged: { frames: 1, fps: 1, loop: true }
        }
    },
    {
        id: "n-story-marsa-zarqa-evacuees",
        kind: "marsa-zarqa-evacuees",
        label: "Marsa Zarqa Evacuee Family",
        size: [80, 80],
        anchor: [0.5, 0.70],
        facings: 8,
        ppm: 10.5,
        animations: {
            idle: { frames: 2, fps: 3, loop: true },
            walk: { frames: 4, fps: 7, loop: true }
        }
    },
    {
        id: "n-story-marsa-zarqa-cart",
        kind: "marsa-zarqa-cart",
        label: "Marsa Zarqa Evacuee Handcart",
        size: [96, 96],
        anchor: [0.5, 0.68],
        facings: 8,
        ppm: 9.5,
        animations: {
            idle: { frames: 1, fps: 1, loop: true },
            push: { frames: 4, fps: 7, loop: true }
        }
    }
].map((s) => Object.freeze({
    ...s,
    team: false,
    size: Object.freeze(s.size),
    anchor: Object.freeze(s.anchor),
    animations: Object.freeze(
        Object.fromEntries(Object.entries(s.animations).map(([k, v]) => [k, Object.freeze(v)]))
    )
})));

export function spriteJsonForStorySetpiece(spec) {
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
