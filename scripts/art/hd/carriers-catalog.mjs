/**
 * Aircraft carrier HD PBR catalog (GA-U33, GB-U35, GC-U33).
 *
 * Each 1950s carrier represents a 10x3 tile warship with an EMPTY flight deck
 * so NV11 draws real embarked planes on the deck positions described by
 * `flightDeck` (`parkingSpots`, `launchPoint`, `landingPoint`).
 */

export const CARRIER_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 3, loop: true }),
    move: Object.freeze({ frames: 2, fps: 8, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 10, loop: false }),
    lift: Object.freeze({ frames: 2, fps: 4, loop: true }),
    damaged: Object.freeze({ frames: 2, fps: 4, loop: true }),
    death: Object.freeze({ frames: 3, fps: 6, loop: false })
});

export const CARRIER_SPECS = Object.freeze([
    {
        id: "a-aircraft-carrier",
        faction: "factionA",
        role: "aircraft-carrier",
        name: "UNCC Fleet Carrier",
        variant: "uncc-fleet",
        pennantNumber: "14",
        size: Object.freeze([320, 320]),
        anchor: Object.freeze([0.5, 0.54]),
        facings: 16,
        ppm: 15.0,
        hullLength: 14.4,
        hullBeam: 3.4,
        deckBeam: 4.3,
        hullColor: "#6F7B86",
        bootColor: "#7E3028",
        deckColor: "#3D444B",
        superColor: "#DCE1E5",
        team: true,
        cameo: true,
        flightDeck: Object.freeze({
            capacity: 6,
            parkingSpots: Object.freeze([
                { id: "spot-1", x: -0.22, y: 1.0, z: -0.34 },
                { id: "spot-2", x: 0.16, y: 1.0, z: -0.30 },
                { id: "spot-3", x: -0.24, y: 1.0, z: -0.06 },
                { id: "spot-4", x: -0.22, y: 1.0, z: 0.18 },
                { id: "spot-5", x: 0.14, y: 1.0, z: 0.22 },
                { id: "spot-6", x: -0.04, y: 1.0, z: 0.42 }
            ]),
            launchPoint: Object.freeze({ x: -0.08, y: 1.0, z: -0.78 }),
            landingPoint: Object.freeze({ x: 0.08, y: 1.0, z: 0.72 })
        }),
        animations: CARRIER_ANIMS
    },
    {
        id: "b-aircraft-carrier",
        faction: "factionB",
        role: "aircraft-carrier",
        name: "NALF Merchant Carrier",
        variant: "nalf-merchant",
        pennantNumber: "07",
        size: Object.freeze([320, 320]),
        anchor: Object.freeze([0.5, 0.54]),
        facings: 16,
        ppm: 14.8,
        hullLength: 14.2,
        hullBeam: 3.7,
        deckBeam: 4.1,
        hullColor: "#6A5346",
        bootColor: "#5A251D",
        deckColor: "#5D4835",
        superColor: "#9D8B78",
        team: true,
        cameo: true,
        flightDeck: Object.freeze({
            capacity: 4,
            parkingSpots: Object.freeze([
                { id: "spot-1", x: -0.18, y: 1.0, z: -0.28 },
                { id: "spot-2", x: 0.14, y: 1.0, z: -0.06 },
                { id: "spot-3", x: -0.18, y: 1.0, z: 0.18 },
                { id: "spot-4", x: 0.08, y: 1.0, z: 0.42 }
            ]),
            launchPoint: Object.freeze({ x: 0.0, y: 1.0, z: -0.76 }),
            landingPoint: Object.freeze({ x: 0.0, y: 1.0, z: 0.72 })
        }),
        animations: CARRIER_ANIMS
    },
    {
        id: "c-aircraft-carrier",
        faction: "factionC",
        role: "aircraft-carrier",
        name: "GEC Turboprop Carrier",
        variant: "gec-turboprop",
        pennantNumber: "03",
        size: Object.freeze([320, 320]),
        anchor: Object.freeze([0.5, 0.54]),
        facings: 16,
        ppm: 14.8,
        hullLength: 13.6,
        hullBeam: 3.3,
        deckBeam: 4.1,
        hullColor: "#5A6774",
        bootColor: "#78312B",
        deckColor: "#3A444E",
        superColor: "#EDE9DD",
        team: true,
        cameo: true,
        flightDeck: Object.freeze({
            capacity: 4,
            parkingSpots: Object.freeze([
                { id: "spot-1", x: -0.18, y: 1.0, z: -0.30 },
                { id: "spot-2", x: 0.12, y: 1.0, z: -0.08 },
                { id: "spot-3", x: -0.18, y: 1.0, z: 0.16 },
                { id: "spot-4", x: 0.06, y: 1.0, z: 0.40 }
            ]),
            launchPoint: Object.freeze({ x: -0.04, y: 1.0, z: -0.76 }),
            landingPoint: Object.freeze({ x: 0.04, y: 1.0, z: 0.70 })
        }),
        animations: CARRIER_ANIMS
    }
]);

export function spriteJsonForCarrier(spec) {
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
        footprintTiles: { length: 10, width: 3 },
        flightDeck: {
            capacity: spec.flightDeck.capacity,
            parkingSpots: spec.flightDeck.parkingSpots.map((s) => ({ ...s })),
            launchPoint: { ...spec.flightDeck.launchPoint },
            landingPoint: { ...spec.flightDeck.landingPoint }
        }
    };
}
