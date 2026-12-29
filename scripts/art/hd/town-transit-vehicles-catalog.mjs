/**
 * GV106 — Deterministic catalog of 5 missing 1950s town transit, haulage and
 * rural vehicles under `art/shared/<id>/`:
 *   - n-svc-tram (16 facings for curved rails; parked, driving, lit, crashed, burnt)
 *   - n-town-veh-donkey-cart (8 facings)
 *   - n-build-settler-cart (8 facings)
 *   - n-svc-timber-cart (8 facings)
 *   - n-svc-town-fuel-tanker (8 facings)
 *
 * Strictly 1947–1956 realistic look, zero team colour (`team: false`),
 * zero real brands or makers.
 */

const TRAM_ANIMS = Object.freeze({
    parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
    driving: Object.freeze({ frames: 4, fps: 10, loop: true }),
    lit: Object.freeze({ frames: 4, fps: 6, loop: true }),
    crashed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    burnt: Object.freeze({ frames: 1, fps: 1, loop: true })
});

const VEH_ANIMS = Object.freeze({
    parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
    driving: Object.freeze({ frames: 4, fps: 10, loop: true }),
    working: Object.freeze({ frames: 4, fps: 6, loop: true }),
    crashed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    burnt: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const TOWN_TRANSIT_VEHICLE_SPECS = Object.freeze([
    {
        id: "n-svc-tram",
        kind: "tram",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.64]),
        facings: 16,
        ppm: 10.6,
        body: "#EAE2CC",
        accent: "#8E342E",
        team: false,
        animations: TRAM_ANIMS
    },
    {
        id: "n-town-veh-donkey-cart",
        kind: "donkey-cart",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.64]),
        facings: 8,
        ppm: 9.8,
        body: "#8A6640",
        accent: "#7A7068",
        team: false,
        animations: VEH_ANIMS
    },
    {
        id: "n-build-settler-cart",
        kind: "settler-cart",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.64]),
        facings: 8,
        ppm: 10.6,
        body: "#D6CBB4",
        accent: "#7B5836",
        team: false,
        animations: VEH_ANIMS
    },
    {
        id: "n-svc-timber-cart",
        kind: "timber-cart",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.64]),
        facings: 8,
        ppm: 10.6,
        body: "#4E5C48",
        accent: "#6B492E",
        team: false,
        animations: VEH_ANIMS
    },
    {
        id: "n-svc-town-fuel-tanker",
        kind: "town-fuel-tanker",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.64]),
        facings: 8,
        ppm: 10.6,
        body: "#4A6274",
        accent: "#E6DEC8",
        team: false,
        animations: VEH_ANIMS
    }
].map((s) => Object.freeze(s)));

export function spriteJsonForTownTransitVehicle(spec) {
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
