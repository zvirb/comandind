/**
 * GV114 — Deterministic catalog of 8 1950s civilian watercraft under `art/shared/<id>/`:
 *   Leisure craft:
 *     - n-1950-rowing-boat (1x1)
 *     - n-1950-sailboat (2x1, furled when moored, raised sail when sailing)
 *     - n-1950-motor-yacht (2x1 mahogany cabin cruiser)
 *     - n-1950-pleasure-launch (2x1 open harbour water-taxi/launch)
 *   Harbour service vessels:
 *     - n-1950-police-boat (2x1 harbour police launch with searchlight & beacon)
 *     - n-1950-fireboat (3x1 red/brass twin-monitor fireboat with active water jets)
 *   Passenger ships:
 *     - n-1950-coastal-liner (6x2 single-funnel coastal steamer)
 *     - n-1950-cruise-ship (10x3 grand twin-funnel 1950s ocean cruise liner)
 *
 * Strictly 1947–1956 realistic look, zero team colour (`team: false`),
 * 16 facings, zero red cross/crescent, zero real brands or shipping liveries.
 */

const WATERCRAFT_ANIMS = Object.freeze({
    moored: Object.freeze({ frames: 1, fps: 1, loop: true }),
    sailing: Object.freeze({ frames: 4, fps: 8, loop: true }),
    lit: Object.freeze({ frames: 4, fps: 6, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    sinking: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const CIVILIAN_WATERCRAFT_SPECS = Object.freeze([
    {
        id: "n-1950-rowing-boat",
        kind: "rowing-boat",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 16,
        ppm: 10.6,
        body: "#8A5E38",
        accent: "#E6DFCE",
        team: false,
        animations: WATERCRAFT_ANIMS
    },
    {
        id: "n-1950-sailboat",
        kind: "sailboat",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 16,
        ppm: 10.2,
        body: "#F0ECE2",
        accent: "#7B4E2D",
        team: false,
        animations: WATERCRAFT_ANIMS
    },
    {
        id: "n-1950-motor-yacht",
        kind: "motor-yacht",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.58]),
        facings: 16,
        ppm: 10.2,
        body: "#7C3F26",
        accent: "#EFE8D6",
        team: false,
        animations: WATERCRAFT_ANIMS
    },
    {
        id: "n-1950-pleasure-launch",
        kind: "pleasure-launch",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.58]),
        facings: 16,
        ppm: 10.2,
        body: "#ECE5D5",
        accent: "#2C5E7E",
        team: false,
        animations: WATERCRAFT_ANIMS
    },
    {
        id: "n-1950-police-boat",
        kind: "police-boat",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.58]),
        facings: 16,
        ppm: 9.8,
        body: "#1F3654",
        accent: "#EAECEF",
        team: false,
        animations: WATERCRAFT_ANIMS
    },
    {
        id: "n-1950-fireboat",
        kind: "fireboat",
        size: Object.freeze([128, 128]),
        anchor: Object.freeze([0.5, 0.58]),
        facings: 16,
        ppm: 10.0,
        body: "#A62820",
        accent: "#D9B043",
        team: false,
        animations: WATERCRAFT_ANIMS
    },
    {
        id: "n-1950-coastal-liner",
        kind: "coastal-liner",
        size: Object.freeze([192, 192]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 16,
        ppm: 9.6,
        body: "#20272E",
        accent: "#F2EFE7",
        team: false,
        animations: WATERCRAFT_ANIMS
    },
    {
        id: "n-1950-cruise-ship",
        kind: "cruise-ship",
        size: Object.freeze([256, 256]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 16,
        ppm: 9.4,
        body: "#F4F1E8",
        accent: "#1E3044",
        team: false,
        animations: WATERCRAFT_ANIMS
    }
]);

export function spriteJsonForCivilianWatercraft(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: false,
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([k, v]) => [k, { ...v }])
        )
    };
}
