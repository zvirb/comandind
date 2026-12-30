/**
 * GV63 — Catalog of sailors, swimming soldiers, rubber boat and life ring
 * for U42 (abandon ship) and U43 (sailors on land), built on the shared
 * GV30/GV45 `infantry-rig.mjs` pipeline (`ppm = 8.8`, 50 deg ortho camera).
 *
 * Naming intentionally avoids the `n-sea-` prefix so `animalSounds.test.js`
 * never mistakes human survivors or rubber boats for sea animals.
 * Strictly 1947-1956 realistic look, zero blood, zero real brands.
 */

const SAILOR_ANIMS = Object.freeze({
    jump: Object.freeze({ frames: 2, fps: 8, loop: false }),
    swim: Object.freeze({ frames: 4, fps: 7, loop: true }),
    tire: Object.freeze({ frames: 3, fps: 3, loop: true }),
    wave: Object.freeze({ frames: 3, fps: 5, loop: true }),
    climb: Object.freeze({ frames: 2, fps: 5, loop: false }),
    crawl: Object.freeze({ frames: 3, fps: 5, loop: true }),
    exhausted: Object.freeze({ frames: 2, fps: 2, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 7, loop: true }),
    run: Object.freeze({ frames: 4, fps: 10, loop: true }),
    pistol: Object.freeze({ frames: 2, fps: 8, loop: false }),
    repair: Object.freeze({ frames: 3, fps: 5, loop: true }),
    fall: Object.freeze({ frames: 2, fps: 6, loop: false })
});

const SOLDIER_SWIM_ANIMS = Object.freeze({
    swim: Object.freeze({ frames: 4, fps: 7, loop: true }),
    tire: Object.freeze({ frames: 3, fps: 3, loop: true }),
    wave: Object.freeze({ frames: 3, fps: 5, loop: true }),
    crawl: Object.freeze({ frames: 3, fps: 5, loop: true })
});

const BOAT_ANIMS = Object.freeze({
    empty: Object.freeze({ frames: 1, fps: 1, loop: true }),
    crew1: Object.freeze({ frames: 2, fps: 3, loop: true }),
    crew2: Object.freeze({ frames: 2, fps: 3, loop: true }),
    crew3: Object.freeze({ frames: 2, fps: 3, loop: true }),
    crew4: Object.freeze({ frames: 2, fps: 3, loop: true })
});

const RING_ANIMS = Object.freeze({
    floating: Object.freeze({ frames: 3, fps: 4, loop: true }),
    empty: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const SAILOR_SPECS = Object.freeze([
    {
        id: "a-sailor",
        kind: "sailor",
        faction: "factionA",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.72]),
        facings: 8,
        ppm: 8.8,
        team: true,
        uniformColor: "#263B54",
        vestColor: "#1D2C40",
        helmetColor: "#F2EFE8",
        bootsColor: "#1C1E22",
        skinColor: "#D2A17E",
        accentColor: "#E8E4DA",
        hat: "dixie-cap",
        bagColor: "#8C7B5A",
        animations: SAILOR_ANIMS
    },
    {
        id: "b-sailor",
        kind: "sailor",
        faction: "factionB",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.72]),
        facings: 8,
        ppm: 8.8,
        team: true,
        uniformColor: "#3D464E",
        vestColor: "#2A2E33",
        helmetColor: "#2F353C",
        bootsColor: "#231E1A",
        skinColor: "#C89572",
        accentColor: "#B33A2E",
        hat: "watch-cap",
        bagColor: "#6B5238",
        animations: SAILOR_ANIMS
    },
    {
        id: "c-sailor",
        kind: "sailor",
        faction: "factionC",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.72]),
        facings: 8,
        ppm: 8.8,
        team: true,
        uniformColor: "#586872",
        vestColor: "#42515A",
        helmetColor: "#EAECE8",
        bootsColor: "#24282C",
        skinColor: "#D4A686",
        accentColor: "#2A7A94",
        hat: "peaked-cap",
        bagColor: "#5C4936",
        animations: SAILOR_ANIMS
    },
    {
        id: "a-soldier-swim",
        kind: "soldier-swim",
        faction: "factionA",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.68]),
        facings: 8,
        ppm: 8.8,
        team: true,
        uniformColor: "#6E6A4E",
        vestColor: "#52503B",
        helmetColor: "#4A5240",
        bootsColor: "#2A241E",
        skinColor: "#D2A17E",
        accentColor: "#C8B88A",
        hat: "helmet",
        animations: SOLDIER_SWIM_ANIMS
    },
    {
        id: "b-soldier-swim",
        kind: "soldier-swim",
        faction: "factionB",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.68]),
        facings: 8,
        ppm: 8.8,
        team: true,
        uniformColor: "#3D3A38",
        vestColor: "#2A2726",
        helmetColor: "#3A322E",
        bootsColor: "#1E1C1A",
        skinColor: "#C89572",
        accentColor: "#9E2E26",
        hat: "cap",
        animations: SOLDIER_SWIM_ANIMS
    },
    {
        id: "c-soldier-swim",
        kind: "soldier-swim",
        faction: "factionC",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.68]),
        facings: 8,
        ppm: 8.8,
        team: true,
        uniformColor: "#8C9396",
        vestColor: "#586268",
        helmetColor: "#687076",
        bootsColor: "#24282C",
        skinColor: "#D4A686",
        accentColor: "#2E7890",
        hat: "helmet",
        animations: SOLDIER_SWIM_ANIMS
    },
    {
        id: "n-rubber-boat",
        kind: "rubber-boat",
        faction: "neutral",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.60]),
        facings: 8,
        ppm: 10.4,
        team: false,
        animations: BOAT_ANIMS
    },
    {
        id: "n-life-ring",
        kind: "life-ring",
        faction: "neutral",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 1,
        ppm: 12.0,
        team: false,
        animations: RING_ANIMS
    }
]);

export function spriteJsonForSailor(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: Boolean(spec.team),
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}
