/**
 * 1950s Warship HD PBR catalog (GA-U29, GA-U30, GB-U31, GB-U32, GC-U29, GC-U30).
 *
 * Covers escorts (`frigate`, 5x2 tiles) and capital gunships (`cruiser`, 8x3 tiles).
 * Every faction gets its own distinct 1947-1956 hull silhouette, never a recolour.
 * Cruisers also emit an independent 16-facing `<id>-turret` sprite sheet.
 */

export const WARSHIP_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2, loop: true }),
    move: Object.freeze({ frames: 3, fps: 6, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 6, loop: false }),
    death: Object.freeze({ frames: 3, fps: 4, loop: false })
});

export const WARSHIP_TURRET_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    fire: Object.freeze({ frames: 2, fps: 12, loop: false })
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
    },
    {
        id: "b-frigate",
        faction: "factionB",
        role: "frigate",
        name: "NALF Armed Freighter",
        variant: "nalf-armed-freighter",
        footprint: Object.freeze([5, 2]),
        size: Object.freeze([224, 176]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 15.0,
        hullLength: 7.3,
        hullBeam: 2.55,
        hullColor: "#7B5B44",
        hullLowerColor: "#5A3F2D",
        deckColor: "#6B563E",
        bootColor: "#6E2E22",
        superColor: "#9E8D74",
        accentColor: "#C87D2F",
        team: true,
        cameo: true,
        animations: WARSHIP_ANIMS
    },
    {
        id: "c-frigate",
        faction: "factionC",
        role: "frigate",
        name: "GEC Fire-Control Frigate",
        variant: "gec-fire-control-frigate",
        footprint: Object.freeze([5, 2]),
        size: Object.freeze([224, 176]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 15.0,
        hullLength: 7.5,
        hullBeam: 2.22,
        hullColor: "#C9CFD2",
        hullLowerColor: "#7E8991",
        deckColor: "#59636B",
        bootColor: "#414D56",
        superColor: "#DCE1E3",
        accentColor: "#2980B9",
        team: true,
        cameo: true,
        animations: WARSHIP_ANIMS
    },
    {
        id: "a-cruiser",
        faction: "factionA",
        role: "cruiser",
        name: "UNCC Gun Cruiser",
        variant: "uncc-gun-cruiser",
        footprint: Object.freeze([8, 3]),
        size: Object.freeze([320, 240]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 15.2,
        hullLength: 11.4,
        hullBeam: 3.28,
        hullColor: "#64707C",
        hullLowerColor: "#4B5662",
        deckColor: "#464F58",
        bootColor: "#7F3029",
        superColor: "#9AA4AC",
        accentColor: "#2D4B73",
        team: true,
        cameo: true,
        animations: WARSHIP_ANIMS,
        turret: Object.freeze({
            id: "a-cruiser-turret",
            variant: "uncc-cruiser-turret",
            size: Object.freeze([128, 128]),
            anchor: Object.freeze([0.5, 0.615]),
            turretPivot: Object.freeze([0, -57]),
            ppm: 15.2,
            facings: 16,
            animations: WARSHIP_TURRET_ANIMS
        })
    },
    {
        id: "b-cruiser",
        faction: "factionB",
        role: "cruiser",
        name: "NALF Rocket Freighter",
        variant: "nalf-rocket-freighter",
        footprint: Object.freeze([8, 3]),
        size: Object.freeze([320, 240]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 15.2,
        hullLength: 11.2,
        hullBeam: 3.45,
        hullColor: "#75523A",
        hullLowerColor: "#533825",
        deckColor: "#5D4B38",
        bootColor: "#6E2E22",
        superColor: "#94846E",
        accentColor: "#D17A28",
        team: true,
        cameo: true,
        animations: WARSHIP_ANIMS,
        turret: Object.freeze({
            id: "b-cruiser-turret",
            variant: "nalf-cruiser-turret",
            size: Object.freeze([128, 128]),
            anchor: Object.freeze([0.5, 0.615]),
            turretPivot: Object.freeze([0, -62]),
            ppm: 15.2,
            facings: 16,
            animations: WARSHIP_TURRET_ANIMS
        })
    },
    {
        id: "c-cruiser",
        faction: "factionC",
        role: "cruiser",
        name: "GEC Chemical-Rocket Cruiser",
        variant: "gec-chemical-rocket-cruiser",
        footprint: Object.freeze([8, 3]),
        size: Object.freeze([320, 240]),
        anchor: Object.freeze([0.5, 0.52]),
        facings: 16,
        ppm: 15.2,
        hullLength: 11.6,
        hullBeam: 3.05,
        hullColor: "#CDD3D6",
        hullLowerColor: "#7C8790",
        deckColor: "#525C64",
        bootColor: "#3D4952",
        superColor: "#E1E5E7",
        accentColor: "#C0392B",
        team: true,
        cameo: true,
        animations: WARSHIP_ANIMS,
        turret: Object.freeze({
            id: "c-cruiser-turret",
            variant: "gec-cruiser-turret",
            size: Object.freeze([128, 128]),
            anchor: Object.freeze([0.5, 0.615]),
            turretPivot: Object.freeze([0, -59]),
            ppm: 15.2,
            facings: 16,
            animations: WARSHIP_TURRET_ANIMS
        })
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

export function spriteJsonForWarshipTurret(turretSpec) {
    return {
        size: [...turretSpec.size],
        anchor: [...turretSpec.anchor],
        facings: turretSpec.facings,
        team: true,
        turretPivot: [...turretSpec.turretPivot],
        animations: Object.fromEntries(
            Object.entries(turretSpec.animations).map(([name, cfg]) => [name, { ...cfg }])
        ),
        density: 2,
        displayScale: 0.5,
        sizeFactor: 1
    };
}
