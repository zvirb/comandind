/**
 * GV61 — Catalog of 21 faction ship sinking/wreck sprites + 1 shared marine FX sheet.
 *
 * Output IDs use the `n-sea-sink-` prefix so `src/data/matchArt.js` (`needsSea`)
 * automatically packs them exclusively into `shared-sea-*.png` (zero land-map cost).
 *
 * Each ship sprite draws from its own existing 3D HD PBR model:
 *   - 5 sinking sequences (3 frames each): sink-bow, sink-stern, sink-roll, sink-break, sink-burn
 *   - 5 wreck states (1 frame each): wreck-upright, wreck-side, wreck-halves, wreck-mid, wreck-rusty
 */

export const SHIP_WRECK_ANIMS = Object.freeze({
    "sink-bow": Object.freeze({ frames: 3, fps: 4, loop: false }),
    "sink-stern": Object.freeze({ frames: 3, fps: 4, loop: false }),
    "sink-roll": Object.freeze({ frames: 3, fps: 4, loop: false }),
    "sink-break": Object.freeze({ frames: 3, fps: 4, loop: false }),
    "sink-burn": Object.freeze({ frames: 3, fps: 4, loop: false }),
    "wreck-upright": Object.freeze({ frames: 1, fps: 1, loop: true }),
    "wreck-side": Object.freeze({ frames: 1, fps: 1, loop: true }),
    "wreck-halves": Object.freeze({ frames: 1, fps: 1, loop: true }),
    "wreck-mid": Object.freeze({ frames: 1, fps: 1, loop: true }),
    "wreck-rusty": Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const SINK_FX_ANIMS = Object.freeze({
    foam: Object.freeze({ frames: 3, fps: 5, loop: true }),
    bubbles: Object.freeze({ frames: 3, fps: 6, loop: true }),
    steam: Object.freeze({ frames: 3, fps: 5, loop: true }),
    oil: Object.freeze({ frames: 3, fps: 3, loop: false }),
    driftwood: Object.freeze({ frames: 3, fps: 3, loop: true }),
    crates: Object.freeze({ frames: 3, fps: 3, loop: true }),
    "life-rings": Object.freeze({ frames: 3, fps: 3, loop: true })
});

export const SHIP_WRECK_SPECS = Object.freeze([
    // Gunboats (3x1)
    { id: "n-sea-sink-a-gunboat", source: "unit-model", sourceId: "a-gunboat", faction: "factionA", size: Object.freeze([144, 144]), ppm: 12.2, hullLen: 5.2, hullBeam: 1.7, sinkDepth: 1.2 },
    { id: "n-sea-sink-b-gunboat", source: "unit-model", sourceId: "b-gunboat", faction: "factionB", size: Object.freeze([144, 144]), ppm: 12.2, hullLen: 5.2, hullBeam: 1.7, sinkDepth: 1.2 },
    { id: "n-sea-sink-c-gunboat", source: "unit-model", sourceId: "c-gunboat", faction: "factionC", size: Object.freeze([144, 144]), ppm: 12.2, hullLen: 5.2, hullBeam: 1.7, sinkDepth: 1.2 },

    // Landing craft (5x3)
    { id: "n-sea-sink-a-landing-craft", source: "unit-model", sourceId: "a-landing-craft", faction: "factionA", size: Object.freeze([160, 160]), ppm: 11.4, hullLen: 6.4, hullBeam: 2.8, sinkDepth: 1.4 },
    { id: "n-sea-sink-b-landing-craft", source: "unit-model", sourceId: "b-landing-craft", faction: "factionB", size: Object.freeze([160, 160]), ppm: 11.4, hullLen: 6.4, hullBeam: 2.8, sinkDepth: 1.4 },
    { id: "n-sea-sink-c-landing-craft", source: "unit-model", sourceId: "c-landing-craft", faction: "factionC", size: Object.freeze([160, 160]), ppm: 11.4, hullLen: 6.4, hullBeam: 2.8, sinkDepth: 1.4 },

    // Frigates (5x2)
    { id: "n-sea-sink-a-frigate", source: "warship", sourceId: "a-frigate", faction: "factionA", size: Object.freeze([176, 176]), ppm: 10.8, hullLen: 7.4, hullBeam: 2.35, sinkDepth: 1.5 },
    { id: "n-sea-sink-b-frigate", source: "warship", sourceId: "b-frigate", faction: "factionB", size: Object.freeze([176, 176]), ppm: 10.8, hullLen: 7.3, hullBeam: 2.45, sinkDepth: 1.5 },
    { id: "n-sea-sink-c-frigate", source: "warship", sourceId: "c-frigate", faction: "factionC", size: Object.freeze([176, 176]), ppm: 10.8, hullLen: 7.5, hullBeam: 2.4, sinkDepth: 1.5 },

    // Cruisers (8x3)
    { id: "n-sea-sink-a-cruiser", source: "warship", sourceId: "a-cruiser", faction: "factionA", size: Object.freeze([208, 208]), ppm: 9.6, hullLen: 11.4, hullBeam: 3.1, sinkDepth: 1.8 },
    { id: "n-sea-sink-b-cruiser", source: "warship", sourceId: "b-cruiser", faction: "factionB", size: Object.freeze([208, 208]), ppm: 9.6, hullLen: 11.2, hullBeam: 3.2, sinkDepth: 1.8 },
    { id: "n-sea-sink-c-cruiser", source: "warship", sourceId: "c-cruiser", faction: "factionC", size: Object.freeze([208, 208]), ppm: 9.6, hullLen: 11.6, hullBeam: 3.1, sinkDepth: 1.8 },

    // Aircraft carriers (10x3)
    { id: "n-sea-sink-a-aircraft-carrier", source: "carrier", sourceId: "a-aircraft-carrier", faction: "factionA", size: Object.freeze([224, 224]), ppm: 8.8, hullLen: 14.4, hullBeam: 4.3, sinkDepth: 2.0 },
    { id: "n-sea-sink-b-aircraft-carrier", source: "carrier", sourceId: "b-aircraft-carrier", faction: "factionB", size: Object.freeze([224, 224]), ppm: 8.8, hullLen: 14.2, hullBeam: 4.1, sinkDepth: 2.0 },
    { id: "n-sea-sink-c-aircraft-carrier", source: "carrier", sourceId: "c-aircraft-carrier", faction: "factionC", size: Object.freeze([224, 224]), ppm: 8.8, hullLen: 14.4, hullBeam: 4.2, sinkDepth: 2.0 },

    // Container ships (12x3)
    { id: "n-sea-sink-a-container-ship", source: "container", sourceId: "a-container-ship", faction: "factionA", size: Object.freeze([224, 224]), ppm: 8.0, hullLen: 16.0, hullBeam: 3.9, sinkDepth: 1.9 },
    { id: "n-sea-sink-b-container-ship", source: "container", sourceId: "b-container-ship", faction: "factionB", size: Object.freeze([224, 224]), ppm: 8.0, hullLen: 16.0, hullBeam: 4.0, sinkDepth: 1.9 },
    { id: "n-sea-sink-c-container-ship", source: "container", sourceId: "c-container-ship", faction: "factionC", size: Object.freeze([224, 224]), ppm: 8.0, hullLen: 16.0, hullBeam: 3.9, sinkDepth: 1.9 },

    // Salvage vessels (4x2)
    { id: "n-sea-sink-a-salvage-barge", source: "salvage", sourceId: "a-salvage-barge", faction: "factionA", size: Object.freeze([160, 160]), ppm: 9.2, hullLen: 6.4, hullBeam: 3.0, sinkDepth: 1.3 },
    { id: "n-sea-sink-b-salvage-tug", source: "salvage", sourceId: "b-salvage-tug", faction: "factionB", size: Object.freeze([160, 160]), ppm: 9.2, hullLen: 6.4, hullBeam: 2.8, sinkDepth: 1.3 },
    { id: "n-sea-sink-c-salvage-pontoon", source: "salvage", sourceId: "c-salvage-pontoon", faction: "factionC", size: Object.freeze([160, 160]), ppm: 9.2, hullLen: 6.4, hullBeam: 3.2, sinkDepth: 1.3 }
]);

export const SINK_FX_SPEC = Object.freeze({
    id: "n-sea-sink-fx",
    kind: "fx",
    size: Object.freeze([96, 96]),
    ppm: 18.0,
    animations: SINK_FX_ANIMS
});

export function spriteJsonForShipWreck(spec) {
    return {
        size: [...spec.size],
        anchor: [0.5, 0.54],
        facings: 4,
        team: false,
        animations: Object.fromEntries(
            Object.entries(SHIP_WRECK_ANIMS).map(([name, cfg]) => [name, { ...cfg }])
        ),
        density: 2,
        displayScale: 0.5,
        sizeFactor: 1,
        sourceShipId: spec.sourceId
    };
}

export function spriteJsonForSinkFx() {
    return {
        size: [...SINK_FX_SPEC.size],
        anchor: [0.5, 0.5],
        facings: 1,
        team: false,
        animations: Object.fromEntries(
            Object.entries(SINK_FX_ANIMS).map(([name, cfg]) => [name, { ...cfg }])
        ),
        density: 2,
        displayScale: 0.5,
        sizeFactor: 1
    };
}
