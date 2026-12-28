/**
 * GV43 — Deterministic catalog of 14 1950s ambulances, police, and rescue
 * vehicles under `art/shared/n-emg-<id>/` per
 * `docs/gameplay/civil-services-and-flights.md`.
 *
 * 16 facings × 7 states (`parked`, `driving`, `lamp-on`, `doors-open`,
 * `stretcher`, `crashed`, `burnt`).
 * Strictly 1947–1956 look, zero team colour (`team: false`),
 * **NO red cross and NO red crescent** (white/cream + pale-blue band/lamp),
 * zero real airline, badge or maker.
 */

const EMG_ANIMS = Object.freeze({
    parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
    driving: Object.freeze({ frames: 2, fps: 8, loop: true }),
    "lamp-on": Object.freeze({ frames: 2, fps: 6, loop: true }),
    "doors-open": Object.freeze({ frames: 1, fps: 1, loop: true }),
    stretcher: Object.freeze({ frames: 2, fps: 4, loop: true }),
    crashed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    burnt: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const EMERGENCY_VEHICLE_SPECS = Object.freeze([
    // Health (5) — white/cream + pale-blue band/lamp, zero red cross/crescent
    { id: "n-emg-ambulance-van", group: "health", kind: "ambulance-van", size: 64, ppm: 9.4, body: "#F0ECE2", accent: "#7CC4E8" },
    { id: "n-emg-ambulance-estate", group: "health", kind: "ambulance-estate", size: 64, ppm: 9.4, body: "#EDEAE0", accent: "#7CC4E8" },
    { id: "n-emg-ambulance-rough", group: "health", kind: "ambulance-rough", size: 96, ppm: 11.8, body: "#E6E0D0", accent: "#6EB8DF" },
    { id: "n-emg-doctor-car", group: "health", kind: "doctor-car", size: 64, ppm: 9.6, body: "#F2EFE6", accent: "#7CC4E8" },
    { id: "n-emg-mobile-clinic", group: "health", kind: "mobile-clinic", size: 96, ppm: 11.2, body: "#EFECE2", accent: "#7CC4E8" },

    // Police (5)
    { id: "n-emg-police-car", group: "police", kind: "police-car", size: 64, ppm: 12.0, body: "#22262E", accent: "#ECEAE2" },
    { id: "n-emg-police-motorcycle", group: "police", kind: "police-motorcycle", size: 48, ppm: 12.5, body: "#262A32", accent: "#ECEAE2" },
    { id: "n-emg-prisoner-van", group: "police", kind: "prisoner-van", size: 96, ppm: 12.0, body: "#2D3642", accent: "#646C76" },
    { id: "n-emg-horse-patrol", group: "police", kind: "horse-patrol", size: 64, ppm: 12.2, body: "#62402A", accent: "#28364A" },
    { id: "n-emg-police-bicycle", group: "police", kind: "police-bicycle", size: 48, ppm: 13.0, body: "#262A32", accent: "#C8CCD0" },

    // Rescue & water (4)
    { id: "n-emg-harbour-launch", group: "rescue", kind: "harbour-launch", size: 96, ppm: 11.8, body: "#2C3E52", accent: "#ECE8DC" },
    { id: "n-emg-rescue-truck", group: "rescue", kind: "rescue-truck", size: 96, ppm: 11.6, body: "#A6322C", accent: "#C8CCD0" },
    { id: "n-emg-mountain-sledge", group: "rescue", kind: "mountain-sledge", size: 64, ppm: 12.0, body: "#8E643C", accent: "#7CC4E8" },
    { id: "n-emg-lifeboat", group: "rescue", kind: "lifeboat", size: 96, ppm: 11.5, body: "#C85A28", accent: "#ECE8DC" }
].map((s) => Object.freeze({
    ...s,
    size: Object.freeze([s.size, s.size]),
    anchor: Object.freeze([0.5, 0.64]),
    facings: 16,
    team: false,
    animations: EMG_ANIMS
})));

export function spriteJsonForEmergencyVehicle(spec) {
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
