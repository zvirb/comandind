/**
 * 1950s Warship HD PBR catalog (GA-U29, GA-U30, GB-U31, GB-U32, GC-U29, GC-U30).
 *
 * Covers escorts (`frigate`, 5x2 tiles) and capital gunships (`cruiser`, 8x3 tiles).
 * Every faction gets its own distinct 1947-1956 hull silhouette, never a recolour.
 */

export const WARSHIP_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
    move: Object.freeze({ frames: 3, fps: 6, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 6, loop: false }),
    death: Object.freeze({ frames: 3, fps: 4, loop: false })
});

export const WARSHIP_SPECS = Object.freeze([
    {
        id: "a-frigate",
        faction: "factionA",
        role: "frigate",
        name: "UNCC Flak Frigate",
        variant: "uncc-flak-frigate",
        footprint: Object.freeze([5, 2]),
        size: Object.freeze([224, 176]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 15.2,
        hullLength: 7.4,
        hullBeam: 2.35,
        hullColor: "#6C7884",
        hullLowerColor: "#505C68",
        deckColor: "#46505A",
        bootColor: "#7F3029",
        superColor: "#9BA6AE",
        accentColor: "#2D4B73",
        team: true,
        cameo: true,
        animations: WARSHIP_ANIMS
    }
]);

export function spriteJsonForWarship(spec) {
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
        footprintTiles: { length: spec.footprint[0], width: spec.footprint[1] }
    };
}
