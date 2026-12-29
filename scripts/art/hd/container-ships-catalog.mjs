/**
 * Container ship HD PBR catalog (GA-U36, GB-U38, GC-U36).
 *
 * Each 1950s vessel represents a 12x3 tile ship (the largest unit in the game),
 * left with an EMPTY flat cargo deck so GV87 containers render dynamically on
 * the marked positions described by `containerSlots` (3 vertical layers).
 */

export const CONTAINER_SHIP_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 3, loop: true }),
    move: Object.freeze({ frames: 2, fps: 8, loop: true }),
    load: Object.freeze({ frames: 2, fps: 5, loop: true }),
    deep: Object.freeze({ frames: 2, fps: 3, loop: true }),
    drift: Object.freeze({ frames: 2, fps: 2, loop: true }),
    death: Object.freeze({ frames: 3, fps: 6, loop: false })
});

/** Build 3-layer deck container slot coordinates normalized to hull length/width. */
function buildContainerSlots({ rows = 6, cols = 3, layers = 3, zStart = -0.52, zEnd = 0.24, xSpan = 0.62, yBase = 0.52, yStep = 0.26 } = {}) {
    const slots = [];
    for (let layer = 0; layer < layers; layer++) {
        for (let r = 0; r < rows; r++) {
            const zFrac = rows === 1 ? (zStart + zEnd) / 2 : zStart + (r / (rows - 1)) * (zEnd - zStart);
            for (let c = 0; c < cols; c++) {
                const xFrac = cols === 1 ? 0 : -xSpan / 2 + (c / (cols - 1)) * xSpan;
                slots.push({
                    layer,
                    row: r,
                    col: c,
                    // Normalized hull offsets (+z = bow? model uses -z forward / +z aft; consistent with sprite pivot)
                    x: Number(xFrac.toFixed(3)),
                    y: Number((yBase + layer * yStep).toFixed(3)),
                    z: Number(zFrac.toFixed(3))
                });
            }
        }
    }
    return slots;
}

export const CONTAINER_SHIP_SPECS = Object.freeze([
    {
        id: "a-container-ship",
        faction: "factionA",
        role: "container-ship",
        name: "UNCC Converted Tanker",
        variant: "uncc-tanker",
        size: Object.freeze([320, 320]),
        anchor: Object.freeze([0.5, 0.54]),
        facings: 16,
        ppm: 13.8,
        hullLength: 16.0,
        hullBeam: 3.9,
        hullColor: "#6B7784",
        hullLowerColor: "#535F6B",
        deckColor: "#48515A",
        bootColor: "#7F3029",
        superColor: "#D6DCE0",
        accentColor: "#2D4B73",
        team: true,
        cameo: true,
        containerSlots: Object.freeze({
            layers: 3,
            rows: 6,
            cols: 3,
            slots: Object.freeze(buildContainerSlots({ rows: 6, cols: 3, layers: 3, zStart: -0.56, zEnd: 0.24, xSpan: 0.58, yBase: 0.56, yStep: 0.28 }))
        }),
        animations: CONTAINER_SHIP_ANIMS
    },
    {
        id: "b-container-ship",
        faction: "factionB",
        role: "container-ship",
        name: "NALF Deck-Cargo Freighter",
        variant: "nalf-freighter",
        size: Object.freeze([320, 320]),
        anchor: Object.freeze([0.5, 0.54]),
        facings: 16,
        ppm: 13.6,
        hullLength: 16.0,
        hullBeam: 4.0,
        hullColor: "#6B5244",
        hullLowerColor: "#50392E",
        deckColor: "#5C4734",
        bootColor: "#5A241C",
        superColor: "#9E8C78",
        accentColor: "#B35424",
        team: true,
        cameo: true,
        containerSlots: Object.freeze({
            layers: 3,
            rows: 6,
            cols: 3,
            slots: Object.freeze(buildContainerSlots({ rows: 6, cols: 3, layers: 3, zStart: -0.54, zEnd: 0.22, xSpan: 0.60, yBase: 0.54, yStep: 0.28 }))
        }),
        animations: CONTAINER_SHIP_ANIMS
    },
    {
        id: "c-container-ship",
        faction: "factionC",
        role: "container-ship",
        name: "GEC Box Liner",
        variant: "gec-liner",
        size: Object.freeze([320, 320]),
        anchor: Object.freeze([0.5, 0.54]),
        facings: 16,
        ppm: 13.6,
        hullLength: 16.0,
        hullBeam: 3.85,
        hullColor: "#5A6774",
        hullLowerColor: "#46525E",
        deckColor: "#3D464F",
        bootColor: "#78312B",
        superColor: "#EDE9DD",
        accentColor: "#2C5E72",
        team: true,
        cameo: true,
        containerSlots: Object.freeze({
            layers: 3,
            rows: 6,
            cols: 3,
            slots: Object.freeze(buildContainerSlots({ rows: 6, cols: 3, layers: 3, zStart: -0.55, zEnd: 0.23, xSpan: 0.58, yBase: 0.55, yStep: 0.28 }))
        }),
        animations: CONTAINER_SHIP_ANIMS
    }
]);

export function spriteJsonForContainerShip(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: Boolean(spec.team),
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        ),
        density: 2,
        displayScale: 0.5,
        sizeFactor: 1,
        footprintTiles: { length: 12, width: 3 },
        containerSlots: {
            layers: spec.containerSlots.layers,
            rows: spec.containerSlots.rows,
            cols: spec.containerSlots.cols,
            slots: spec.containerSlots.slots.map((s) => ({ ...s }))
        }
    };
}
