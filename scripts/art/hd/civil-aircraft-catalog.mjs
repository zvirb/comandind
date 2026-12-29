/**
 * GV42 — Deterministic catalog of 13 1947–1956 civil aircraft under
 * `art/shared/n-air-<id>/` from `docs/gameplay/civil-services-and-flights.md`.
 *
 * 16 facings × 7 states (`parked`, `rolling`, `flying`, `doors-open`, `lit`,
 * `damaged`, `wreck`), zero team colour (`team: false`), zero red cross or
 * red crescent (air ambulance & rescue helicopter use pale blue `#7CC4E8`),
 * zero real airlines, badges or makers.
 */

const AIR_ANIMS = Object.freeze({
    parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
    rolling: Object.freeze({ frames: 4, fps: 10, loop: true }),
    flying: Object.freeze({ frames: 4, fps: 10, loop: true }),
    "doors-open": Object.freeze({ frames: 1, fps: 1, loop: true }),
    lit: Object.freeze({ frames: 2, fps: 4, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    wreck: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const CIVIL_AIRCRAFT_SPECS = Object.freeze([
    { id: "n-air-passenger-jet", kind: "passenger-jet", size: 144, ppm: 10.5, body: "#D2D7DC", accent: "#3B5978" },
    { id: "n-air-prop-airliner", kind: "prop-airliner", size: 144, ppm: 10.5, body: "#CED4DA", accent: "#324E6B" },
    { id: "n-air-small-airliner", kind: "small-airliner", size: 112, ppm: 10.0, body: "#D6DADF", accent: "#4A6252" },
    { id: "n-air-flying-boat", kind: "flying-boat", size: 144, ppm: 10.5, body: "#E2E0D6", accent: "#3B5B72" },
    { id: "n-air-mail-cargo", kind: "mail-cargo", size: 112, ppm: 10.0, body: "#C9CDD2", accent: "#6C4E3C" },
    { id: "n-air-crop-duster", kind: "crop-duster", size: 96, ppm: 10.5, body: "#DFB834", accent: "#34483A" },
    { id: "n-air-sports-plane", kind: "sports-plane", size: 96, ppm: 10.5, body: "#EAE3D2", accent: "#7C3430" },
    { id: "n-air-ambulance", kind: "air-ambulance", size: 112, ppm: 10.0, body: "#ECEFF2", accent: "#7CC4E8" },
    { id: "n-air-banner-plane", kind: "banner-plane", size: 112, ppm: 9.0, body: "#E8E2D4", accent: "#3F5E78" },
    { id: "n-air-rescue-heli", kind: "rescue-heli", size: 96, ppm: 10.2, body: "#ECF0F2", accent: "#7CC4E8" },
    { id: "n-air-city-heli", kind: "city-heli", size: 96, ppm: 10.2, body: "#35495C", accent: "#EAE2CC" },
    { id: "n-air-weather-balloon", kind: "weather-balloon", size: 64, ppm: 9.6, body: "#EAE6DC", accent: "#5A626A" },
    { id: "n-air-small-airship", kind: "small-airship", size: 128, ppm: 10.0, body: "#CED4DA", accent: "#48647C" }
].map((s) => Object.freeze({
    ...s,
    size: Object.freeze([s.size, s.size]),
    anchor: Object.freeze([0.5, 0.56]),
    facings: 16,
    team: false,
    animations: AIR_ANIMS
})));

export function spriteJsonForCivilAircraft(spec) {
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
