/**
 * GV46 — Deterministic catalog of 23 1950s service vehicle sprites under
 * `art/shared/n-svc-<id>/` covering Airport (6), Town Works (9), and Others (8)
 * from `docs/gameplay/civil-services-and-flights.md`.
 *
 * 8 facings × 5 states (`parked`, `driving`, `working`, `crashed`, `burnt`),
 * strictly 1947–1956 period look, zero team colour (`team: false`),
 * zero red cross / red crescent, zero real airline, badge or maker.
 */

const SVC_ANIMS = Object.freeze({
    parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
    driving: Object.freeze({ frames: 4, fps: 10, loop: true }),
    working: Object.freeze({ frames: 4, fps: 6, loop: true }),
    crashed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    burnt: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const SERVICE_VEHICLE_SPECS = Object.freeze([
    // Airport (6)
    { id: "n-svc-fuel-lorry", group: "airport", kind: "fuel-lorry", size: 96, ppm: 12.8, body: "#D8A830", accent: "#32363C" },
    { id: "n-svc-stairs", group: "airport", kind: "stairs", size: 96, ppm: 12.0, body: "#E6E0D2", accent: "#3D6282" },
    { id: "n-svc-luggage-cart", group: "airport", kind: "luggage-cart", size: 64, ppm: 12.5, body: "#5C6874", accent: "#A88454" },
    { id: "n-svc-tug", group: "airport", kind: "tug", size: 64, ppm: 12.8, body: "#D4A42E", accent: "#2B2F36" },
    { id: "n-svc-fire-tender", group: "airport", kind: "fire-tender", size: 96, ppm: 12.5, body: "#B8342E", accent: "#ECE8DC" },
    { id: "n-svc-follow-me-car", group: "airport", kind: "follow-me-car", size: 64, ppm: 13.0, body: "#E2C032", accent: "#23252A" },
    { id: "n-svc-airport-bus", group: "airport", kind: "airport-bus", size: 96, ppm: 11.8, body: "#E6E0D2", accent: "#3D6282" },

    // Town works (9)
    { id: "n-svc-dust-cart", group: "town-works", kind: "dust-cart", size: 96, ppm: 12.5, body: "#4E6854", accent: "#888C88" },
    { id: "n-svc-sweeper", group: "town-works", kind: "sweeper", size: 64, ppm: 12.2, body: "#C87D2E", accent: "#42464C" },
    { id: "n-svc-water-cart", group: "town-works", kind: "water-cart", size: 96, ppm: 12.8, body: "#4E7896", accent: "#C8D0D4" },
    { id: "n-svc-tower-wagon", group: "town-works", kind: "tower-wagon", size: 96, ppm: 11.8, body: "#5E6B52", accent: "#B8944C" },
    { id: "n-svc-roller", group: "town-works", kind: "roller", size: 96, ppm: 12.5, body: "#3C4842", accent: "#A63C32" },
    { id: "n-svc-snow-plough", group: "town-works", kind: "snow-plough", size: 96, ppm: 11.8, body: "#C8682C", accent: "#363A40" },
    { id: "n-svc-telephone-van", group: "town-works", kind: "telephone-van", size: 64, ppm: 13.0, body: "#3B5E4A", accent: "#D4A838" },
    { id: "n-svc-gas-van", group: "town-works", kind: "gas-van", size: 64, ppm: 13.0, body: "#48627C", accent: "#C8A43C" },
    { id: "n-svc-post-van", group: "town-works", kind: "post-van", size: 64, ppm: 13.0, body: "#A6322E", accent: "#E6C84C" },
    { id: "n-svc-water-van", group: "town-works", kind: "water-van", size: 64, ppm: 10.6, body: "#3E6888", accent: "#D8C894" },

    // Others (8)
    { id: "n-svc-milk-float", group: "others", kind: "milk-float", size: 64, ppm: 12.8, body: "#ECEAE2", accent: "#5A8EB8" },
    { id: "n-svc-coal-lorry", group: "others", kind: "coal-lorry", size: 96, ppm: 12.5, body: "#4A443E", accent: "#222426" },
    { id: "n-svc-livestock-lorry", group: "others", kind: "livestock-lorry", size: 96, ppm: 12.5, body: "#58664C", accent: "#8C6844" },
    { id: "n-svc-school-bus", group: "others", kind: "school-bus", size: 96, ppm: 11.8, body: "#D8A42E", accent: "#26282C" },
    { id: "n-svc-coach", group: "others", kind: "coach", size: 96, ppm: 11.8, body: "#3B627C", accent: "#E8E2D2" },
    { id: "n-svc-hearse", group: "others", kind: "hearse", size: 96, ppm: 12.8, body: "#22252C", accent: "#C8CCD0" },
    { id: "n-svc-library-bus", group: "others", kind: "library-bus", size: 96, ppm: 11.8, body: "#6E4A42", accent: "#E8DEC8" },
    { id: "n-svc-radio-van", group: "others", kind: "radio-van", size: 64, ppm: 12.5, body: "#565E68", accent: "#C8CCD0" },
    { id: "n-svc-ice-cart", group: "others", kind: "ice-cart", size: 64, ppm: 10.6, body: "#DFE4E6", accent: "#6E5238" },
    { id: "n-svc-bread-van", group: "others", kind: "bread-van", size: 64, ppm: 10.6, body: "#F0E4CC", accent: "#8B4D36" },
    { id: "n-svc-beer-cart", group: "others", kind: "beer-cart", size: 96, ppm: 12.4, body: "#3A5442", accent: "#7E5834" },
    { id: "n-svc-newspaper-van", group: "others", kind: "newspaper-van", size: 64, ppm: 10.6, body: "#3D5268", accent: "#EAE2CC" },
    { id: "n-svc-removal-lorry", group: "others", kind: "removal-lorry", size: 96, ppm: 10.8, body: "#683E38", accent: "#E6DEC8" }
].map((s) => Object.freeze({
    ...s,
    size: Object.freeze([s.size, s.size]),
    anchor: Object.freeze([0.5, 0.64]),
    facings: 8,
    team: false,
    animations: SVC_ANIMS
})));

export function spriteJsonForServiceVehicle(spec) {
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
