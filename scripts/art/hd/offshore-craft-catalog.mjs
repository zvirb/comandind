/**
 * 1950s Amphibious Offshore Craft HD PBR catalog (GA-U26, GB-U27, GB-U28, GC-U25, GC-U26).
 *
 * Strictly 1947-1956 wheeled/pontoon amphibians (NO hover skirts — inspired by the
 * 1952 US Army BARC lighter). Every faction gets its own distinct hull silhouette.
 */

export const OFFSHORE_CRAFT_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
    move: Object.freeze({ frames: 3, fps: 6, loop: true }),
    load: Object.freeze({ frames: 2, fps: 4, loop: true }),
    unload: Object.freeze({ frames: 2, fps: 4, loop: true }),
    death: Object.freeze({ frames: 3, fps: 4, loop: false })
});

export const OFFSHORE_CRAFT_SPECS = Object.freeze([
    {
        id: "a-tanker-barge",
        faction: "factionA",
        role: "tanker-barge",
        name: "UNCC Amphibious Tanker",
        variant: "uncc-amphibious-tanker",
        footprint: Object.freeze([2.4, 1.6]),
        size: Object.freeze([192, 168]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 16.5,
        hullLength: 5.8,
        hullBeam: 3.1,
        hullColor: "#636B5E",
        hullLowerColor: "#484F45",
        deckColor: "#50564D",
        tankColor: "#8A8F86",
        sphereColor: "#D6DCE0",
        team: true,
        cameo: true,
        animations: OFFSHORE_CRAFT_ANIMS
    }
]);

export function spriteJsonForOffshoreCraft(spec) {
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
        sizeFactor: 2,
        footprintTiles: { length: spec.footprint[0], width: spec.footprint[1] }
    };
}
