/**
 * GV62 — Catalog of 7 salvage-ship, diver, wreck-step, charge-blast and buoy
 * assets under `art/shared/<id>/`, plus DS10 build-menu cameos for the 3
 * faction salvage vessels (`a-salvage-barge`, `b-salvage-tug`, `c-salvage-pontoon`).
 */

const SALVAGE_SHIP_ANIMS = Object.freeze({
    sailing: Object.freeze({ frames: 4, fps: 8, loop: true }),
    working: Object.freeze({ frames: 4, fps: 6, loop: true }),
    towing: Object.freeze({ frames: 4, fps: 6, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    sinking: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const SALVAGE_SPECS = Object.freeze([
    {
        id: "a-salvage-barge",
        kind: "salvage-barge",
        faction: "factionA",
        size: Object.freeze([192, 192]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 16,
        ppm: 10.6,
        body: "#4A5A46",
        accent: "#C8A03C",
        team: true,
        cameo: true,
        animations: SALVAGE_SHIP_ANIMS
    },
    {
        id: "b-salvage-tug",
        kind: "salvage-tug",
        faction: "factionB",
        size: Object.freeze([192, 192]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 16,
        ppm: 10.6,
        body: "#6E4A36",
        accent: "#3A3A38",
        team: true,
        cameo: true,
        animations: SALVAGE_SHIP_ANIMS
    },
    {
        id: "c-salvage-pontoon",
        kind: "salvage-pontoon",
        faction: "factionC",
        size: Object.freeze([192, 192]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 16,
        ppm: 10.6,
        body: "#D6D8D4",
        accent: "#386E8C",
        team: true,
        cameo: true,
        animations: SALVAGE_SHIP_ANIMS
    },
    {
        id: "n-salvage-diver",
        kind: "diver",
        faction: "neutral",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.58]),
        facings: 8,
        ppm: 11.5,
        body: "#3A464C",
        accent: "#C89A34",
        team: false,
        cameo: false,
        animations: Object.freeze({
            idle: Object.freeze({ frames: 4, fps: 5, loop: true }),
            working: Object.freeze({ frames: 4, fps: 8, loop: true })
        })
    },
    {
        id: "n-salvage-wreck-steps",
        kind: "wreck-steps",
        faction: "neutral",
        size: Object.freeze([160, 160]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 4,
        ppm: 10.4,
        body: "#563E30",
        accent: "#2D424D",
        team: false,
        cameo: false,
        animations: Object.freeze({
            step1: Object.freeze({ frames: 1, fps: 1, loop: true }),
            step2: Object.freeze({ frames: 1, fps: 1, loop: true }),
            step3: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    },
    {
        id: "n-salvage-charge-blast",
        kind: "charge-blast",
        faction: "neutral",
        size: Object.freeze([128, 128]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 1,
        ppm: 10.8,
        body: "#E6F5FC",
        accent: "#5AAED0",
        team: false,
        cameo: false,
        animations: Object.freeze({
            active: Object.freeze({ frames: 6, fps: 12, loop: false })
        })
    },
    {
        id: "n-salvage-buoy",
        kind: "buoy",
        faction: "neutral",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 1,
        ppm: 14.0,
        body: "#B83228",
        accent: "#F2ECE0",
        team: false,
        cameo: false,
        animations: Object.freeze({
            lit: Object.freeze({ frames: 4, fps: 4, loop: true }),
            dark: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    }
]);

export function spriteJsonForSalvage(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: Boolean(spec.team),
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([k, v]) => [k, { ...v }])
        )
    };
}
