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

export const OFFSHORE_RIG_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    move: Object.freeze({ frames: 2, fps: 10, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 12, loop: false }),
    death: Object.freeze({ frames: 3, fps: 10, loop: false }),
    deploy: Object.freeze({ frames: 3, fps: 8, loop: false }),
    pump: Object.freeze({ frames: 3, fps: 8, loop: true }),
    harvest: Object.freeze({ frames: 3, fps: 8, loop: true })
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
    },
    {
        id: "b-offshore-oil-rig",
        faction: "factionB",
        role: "offshore-oil-rig",
        name: "NALF Landing Craft Rig",
        variant: "nalf-landing-craft-rig",
        footprint: Object.freeze([2.6, 1.8]),
        size: Object.freeze([224, 224]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 16,
        ppm: 15.0,
        hullLength: 6.0,
        hullBeam: 3.3,
        hullColor: "#785842",
        hullLowerColor: "#523B2B",
        deckColor: "#806646",
        steelColor: "#594A3E",
        accentColor: "#C87D2F",
        team: true,
        cameo: true,
        animations: OFFSHORE_RIG_ANIMS
    },
    {
        id: "b-tanker-barge",
        faction: "factionB",
        role: "tanker-barge",
        name: "NALF Drum Raft",
        variant: "nalf-drum-raft",
        footprint: Object.freeze([2.4, 1.6]),
        size: Object.freeze([192, 168]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 16.2,
        hullLength: 5.6,
        hullBeam: 3.05,
        hullColor: "#6F533C",
        hullLowerColor: "#4E3929",
        deckColor: "#8E6C42",
        drumColor: "#9E432C",
        bottleColor: "#5E7B64",
        team: true,
        cameo: true,
        animations: OFFSHORE_CRAFT_ANIMS
    },
    {
        id: "c-offshore-oil-rig",
        faction: "factionC",
        role: "offshore-oil-rig",
        name: "GEC Pontoon Drilling Barge",
        variant: "gec-pontoon-drilling-barge",
        footprint: Object.freeze([2.6, 1.8]),
        size: Object.freeze([224, 224]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 16,
        ppm: 15.0,
        hullLength: 5.9,
        hullBeam: 3.4,
        hullColor: "#CBD1D4",
        hullLowerColor: "#78838B",
        deckColor: "#545E66",
        superColor: "#E0E4E6",
        accentColor: "#2980B9",
        team: true,
        cameo: true,
        animations: OFFSHORE_RIG_ANIMS
    },
    {
        id: "c-tanker-barge",
        faction: "factionC",
        role: "tanker-barge",
        name: "GEC Pontoon Chemical Tanker",
        variant: "gec-pontoon-chemical-tanker",
        footprint: Object.freeze([2.4, 1.6]),
        size: Object.freeze([192, 168]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 16.2,
        hullLength: 5.9,
        hullBeam: 3.15,
        hullColor: "#C8CFD3",
        hullLowerColor: "#7A858D",
        deckColor: "#525C64",
        sphereColor: "#E3E7E9",
        accentColor: "#C0392B",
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
