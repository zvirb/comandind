/**
 * GV107 — Beach at work HD PBR catalog:
 *   - 3 faction 1950s supply dumps (3x3 tiles, setup + 5 fill levels + burning/burnt/ruined)
 *   - 3 towed harbour floating pier parts (16-facing straight piece + 4-facing ramp & crane head)
 *   - Neutral beach markers, floating crates/drums, and colourblind-readable sea-route icons
 */

export const SUPPLY_DUMP_ANIMS = Object.freeze({
    setup: Object.freeze({ frames: 2, fps: 4, loop: false }),
    level0: Object.freeze({ frames: 1, fps: 1, loop: true }),
    level1: Object.freeze({ frames: 1, fps: 1, loop: true }),
    level2: Object.freeze({ frames: 1, fps: 1, loop: true }),
    level3: Object.freeze({ frames: 1, fps: 1, loop: true }),
    level4: Object.freeze({ frames: 1, fps: 1, loop: true }),
    burning: Object.freeze({ frames: 2, fps: 6, loop: true }),
    burnt: Object.freeze({ frames: 1, fps: 1, loop: true }),
    ruined: Object.freeze({ frames: 1, fps: 1, loop: true })
});

export const BEACH_HARBOUR_SPECS = Object.freeze([
    {
        id: "a-supply-dump",
        kind: "supply-dump",
        faction: "factionA",
        name: "UNCC Beach Supply Dump",
        variant: "uncc-dump",
        footprint: Object.freeze([3, 3]),
        size: Object.freeze([192, 168]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 1,
        ppm: 18.0,
        team: true,
        animations: SUPPLY_DUMP_ANIMS
    },
    {
        id: "b-supply-dump",
        kind: "supply-dump",
        faction: "factionB",
        name: "NALF Beach Supply Dump",
        variant: "nalf-dump",
        footprint: Object.freeze([3, 3]),
        size: Object.freeze([192, 168]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 1,
        ppm: 18.0,
        team: true,
        animations: SUPPLY_DUMP_ANIMS
    },
    {
        id: "c-supply-dump",
        kind: "supply-dump",
        faction: "factionC",
        name: "GEC Beach Supply Dump",
        variant: "gec-dump",
        footprint: Object.freeze([3, 3]),
        size: Object.freeze([192, 168]),
        anchor: Object.freeze([0.5, 0.56]),
        facings: 1,
        ppm: 18.0,
        team: true,
        animations: SUPPLY_DUMP_ANIMS
    },
    {
        id: "n-towed-harbour-piece",
        kind: "towed-harbour-piece",
        faction: "neutral",
        name: "Towed Harbour Roadway Piece",
        size: Object.freeze([128, 112]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 18.0,
        team: false,
        animations: Object.freeze({
            idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
            tow: Object.freeze({ frames: 2, fps: 5, loop: true }),
            cracked: Object.freeze({ frames: 1, fps: 1, loop: true }),
            sunk: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    },
    {
        id: "n-towed-harbour-ramp",
        kind: "towed-harbour-ramp",
        faction: "neutral",
        name: "Towed Harbour Beach Ramp",
        size: Object.freeze([128, 112]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 4,
        ppm: 18.0,
        team: false,
        animations: Object.freeze({
            idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
            cracked: Object.freeze({ frames: 1, fps: 1, loop: true }),
            sunk: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    },
    {
        id: "n-towed-harbour-head",
        kind: "towed-harbour-head",
        faction: "neutral",
        name: "Towed Harbour Pier Head",
        size: Object.freeze([144, 128]),
        anchor: Object.freeze([0.5, 0.54]),
        facings: 4,
        ppm: 17.0,
        team: false,
        animations: Object.freeze({
            idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
            cracked: Object.freeze({ frames: 1, fps: 1, loop: true }),
            sunk: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    },
    {
        id: "n-beach-markers",
        kind: "beach-markers",
        faction: "neutral",
        name: "Beach Landing Markers",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.55]),
        facings: 1,
        ppm: 17.0,
        team: false,
        animations: Object.freeze({
            wide: Object.freeze({ frames: 1, fps: 1, loop: true }),
            narrow: Object.freeze({ frames: 1, fps: 1, loop: true }),
            hidden: Object.freeze({ frames: 1, fps: 1, loop: true }),
            tape: Object.freeze({ frames: 1, fps: 1, loop: true }),
            beached: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    },
    {
        id: "n-floating-cargo",
        kind: "floating-cargo",
        faction: "neutral",
        name: "Floating Crates and Drums",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 1,
        ppm: 22.0,
        team: false,
        animations: Object.freeze({
            crate: Object.freeze({ frames: 2, fps: 3, loop: true }),
            drum: Object.freeze({ frames: 2, fps: 3, loop: true })
        })
    },
    {
        id: "n-sea-route-icons",
        kind: "sea-route-icons",
        faction: "neutral",
        name: "Sea Route Colourblind Icons",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.5]),
        facings: 1,
        team: false,
        animations: Object.freeze({
            landing: Object.freeze({ frames: 1, fps: 1, loop: true }),
            wave: Object.freeze({ frames: 1, fps: 1, loop: true }),
            route: Object.freeze({ frames: 1, fps: 1, loop: true }),
            supply: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    }
]);

export function spriteJsonForBeachHarbour(spec) {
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
        ...(spec.footprint ? { footprintTiles: { width: spec.footprint[0], height: spec.footprint[1] } } : {})
    };
}
