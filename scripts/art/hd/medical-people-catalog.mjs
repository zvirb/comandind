/**
 * GV44 — Deterministic catalog of 16 1950s doctors, nurses, ambulance crews,
 * and patients under `art/shared/n-med-<id>/` per
 * `docs/gameplay/civil-services-and-flights.md`.
 *
 * Strictly 1947–1956 look:
 * - Ward nurses wear dress, apron, and white cap (NOT modern coloured scrubs).
 * - Operating theatre surgeon & nurse wear plain green cotton scrubs, cap & mask.
 * - **NO red cross and NO red crescent** (pale-blue badge/armband `#7CC4E8`).
 * - Zero team colour (`team: false`), men & women across all 4 regions.
 */

const STAFF_ANIMS = Object.freeze({
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    run: Object.freeze({ frames: 4, fps: 12, loop: true }),
    "kneel-bandage": Object.freeze({ frames: 2, fps: 3, loop: true }),
    "comfort-wash": Object.freeze({ frames: 2, fps: 3, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 2, loop: true })
});

const BEARER_ANIMS = Object.freeze({
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    carry: Object.freeze({ frames: 4, fps: 7, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 2, loop: true })
});

const PATIENT_ANIMS = Object.freeze({
    walk: Object.freeze({ frames: 4, fps: 6, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 2, loop: true })
});

export const MEDICAL_PEOPLE_SPECS = Object.freeze([
    { id: "n-med-doctor-man", role: "doctor", region: "temperate", coat: "#F0ECE2", accent: "#7CC4E8", hat: "none", skin: "#D6A888", garment: "coat", size: [48, 48], ppm: 8.8, seed: 9901, animations: STAFF_ANIMS },
    { id: "n-med-doctor-woman", role: "doctor", region: "desert", coat: "#F0ECE2", accent: "#7CC4E8", hat: "headscarf", skin: "#C2926C", garment: "dress", size: [48, 48], ppm: 8.8, seed: 9902, animations: STAFF_ANIMS },
    { id: "n-med-surgeon", role: "surgeon", region: "alpine", coat: "#587A62", accent: "#88A892", hat: "scrub-cap", skin: "#D6A88A", garment: "scrubs", size: [48, 48], ppm: 8.8, seed: 9903, animations: STAFF_ANIMS },
    { id: "n-med-theatre-nurse", role: "theatre-nurse", region: "winter", coat: "#587A62", accent: "#ECEAE2", hat: "scrub-cap", skin: "#D8AE92", garment: "dress", size: [48, 48], ppm: 8.8, seed: 9904, animations: STAFF_ANIMS },
    { id: "n-med-ward-nurse-temperate", role: "ward-nurse", region: "temperate", coat: "#4E78A0", accent: "#F2EFE8", hat: "nurse-cap", skin: "#DAB092", garment: "apron", size: [48, 48], ppm: 8.8, seed: 9905, animations: STAFF_ANIMS },
    { id: "n-med-ward-nurse-desert", role: "ward-nurse", region: "desert", coat: "#688EAA", accent: "#F2EFE8", hat: "nurse-cap", skin: "#BE8E68", garment: "apron", size: [48, 48], ppm: 8.8, seed: 9906, animations: STAFF_ANIMS },
    { id: "n-med-matron", role: "matron", region: "alpine", coat: "#2C425E", accent: "#F2EFE8", hat: "nurse-cap", skin: "#D6AA8C", garment: "apron", size: [48, 48], ppm: 8.8, seed: 9907, animations: STAFF_ANIMS },
    { id: "n-med-midwife", role: "midwife", region: "winter", coat: "#4E687A", accent: "#F0ECE2", hat: "headscarf", skin: "#D8AE92", garment: "apron", size: [48, 48], ppm: 8.8, seed: 9908, animations: STAFF_ANIMS },
    { id: "n-med-ambulance-driver", role: "driver", region: "temperate", coat: "#3A4E62", accent: "#7CC4E8", hat: "peaked-cap", skin: "#D2A284", garment: "coat", size: [48, 48], ppm: 8.8, seed: 9909, animations: STAFF_ANIMS },
    { id: "n-med-stretcher-bearers", role: "bearers", region: "temperate", coat: "#3E5266", accent: "#7CC4E8", hat: "peaked-cap", skin: "#D4A688", garment: "coat", size: [64, 64], ppm: 9.2, seed: 9910, animations: BEARER_ANIMS },
    { id: "n-med-chemist", role: "chemist", region: "desert", coat: "#ECE8DC", accent: "#5C6874", hat: "none", skin: "#C2926C", garment: "coat", size: [48, 48], ppm: 8.8, seed: 9911, animations: STAFF_ANIMS },
    { id: "n-med-hospital-porter", role: "porter", region: "alpine", coat: "#5C6872", accent: "#7CC4E8", hat: "flatcap", skin: "#D0A080", garment: "coat", size: [48, 48], ppm: 8.8, seed: 9912, animations: STAFF_ANIMS },
    { id: "n-med-patient-pyjamas-man", role: "patient-pyjamas", region: "temperate", coat: "#88A6BC", accent: "#D8E4EE", hat: "none", skin: "#D6A888", garment: "coat", size: [48, 48], ppm: 8.8, seed: 9913, animations: PATIENT_ANIMS },
    { id: "n-med-patient-pyjamas-woman", role: "patient-pyjamas", region: "desert", coat: "#B89894", accent: "#ECE2DE", hat: "headscarf", skin: "#C49570", garment: "dress", size: [48, 48], ppm: 8.8, seed: 9914, animations: PATIENT_ANIMS },
    { id: "n-med-patient-crutches", role: "patient-crutches", region: "winter", coat: "#7C8A98", accent: "#8C623C", hat: "none", skin: "#D8AE92", garment: "coat", size: [48, 48], ppm: 8.8, seed: 9915, animations: PATIENT_ANIMS },
    { id: "n-med-patient-wheelchair", role: "patient-wheelchair", region: "alpine", coat: "#6C7C88", accent: "#383C42", hat: "none", skin: "#D6AA8C", garment: "coat", size: [64, 64], ppm: 10.6, seed: 9916, animations: PATIENT_ANIMS }
].map((s) => Object.freeze({
    ...s,
    size: Object.freeze(s.size),
    anchor: Object.freeze([0.5, 0.72]),
    facings: 8,
    team: false
})));

export function spriteJsonForMedicalPerson(spec) {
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
