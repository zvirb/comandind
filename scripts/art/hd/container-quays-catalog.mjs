/**
 * Container quay HD PBR catalog (GA-B25, GB-B25, GC-B25).
 *
 * Each 1950s container quay is an 8x5 tile coastal building:
 *   - 3 rows on land (paved quay with rails, truck lanes & EMPTY marked container stacks)
 *   - 2 rows in the water (timber/concrete apron & fenders where the 12x3 container ship lies)
 *   - 2 harbour cranes drawn as animated turning/lifting parts
 *   - 4 shore directions (facing rows 0=S, 1=E, 2=N, 3=W)
 *   - States: build, idle, active, damaged, ruined
 */

export const CONTAINER_QUAY_ANIMS = Object.freeze({
    build: Object.freeze({ frames: 3, fps: 4, loop: false }),
    idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
    active: Object.freeze({ frames: 3, fps: 4, loop: true }),
    damaged: Object.freeze({ frames: 2, fps: 3, loop: true }),
    ruined: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const CONTAINER_QUAY_SPECS = Object.freeze([
    {
        id: "a-container-quay",
        faction: "factionA",
        name: "UNCC Army Port",
        variant: "uncc-army-port",
        footprint: Object.freeze([8, 5]),
        size: Object.freeze([320, 288]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 4,
        ppm: 18.0,
        deckColor: "#8A8D88",
        wallColor: "#636764",
        craneColor: "#6D7680",
        accentColor: "#2D4B73",
        team: true,
        cameo: true,
        animations: CONTAINER_QUAY_ANIMS
    },
    {
        id: "b-container-quay",
        faction: "factionB",
        name: "NALF Breakers' Wharf",
        variant: "nalf-breakers-wharf",
        footprint: Object.freeze([8, 5]),
        size: Object.freeze([320, 288]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 4,
        ppm: 18.0,
        deckColor: "#6B553E",
        wallColor: "#544842",
        craneColor: "#8A4A2E",
        accentColor: "#B35424",
        team: true,
        cameo: true,
        animations: CONTAINER_QUAY_ANIMS
    },
    {
        id: "c-container-quay",
        faction: "factionC",
        name: "GEC Free Port Quay",
        variant: "gec-free-port-quay",
        footprint: Object.freeze([8, 5]),
        size: Object.freeze([320, 288]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 4,
        ppm: 17.6,
        deckColor: "#C4C2B8",
        wallColor: "#5A626A",
        craneColor: "#D4D7DA",
        accentColor: "#286478",
        team: true,
        cameo: true,
        animations: CONTAINER_QUAY_ANIMS
    }
]);

export function spriteJsonForContainerQuay(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        facingIds: [0, 2, 4, 6],
        team: Boolean(spec.team),
        nightMask: true,
        footprint: { width: spec.footprint[0], height: spec.footprint[1], landRows: 3, waterRows: 2 },
        cranes: [
            { id: "crane-west", railX: -2.2, railZ: 0.25 },
            { id: "crane-east", railX: 2.2, railZ: 0.25 }
        ],
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        ),
        density: 2,
        displayScale: 0.5,
        sizeFactor: 1
    };
}
