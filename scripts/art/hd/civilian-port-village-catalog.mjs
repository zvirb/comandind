/**
 * CV17 — Single source of truth catalog for 8 1950s coastal port & fishing
 * village buildings plus the neutral `n-1950-ferry` car ferry.
 */

export const PORT_VILLAGE_SPECS = Object.freeze([
    Object.freeze({ id: "n-1950-stilt-house", name: "Fishing stilt house A", kind: "stilt-a", width: 1, height: 1, headroomTiles: 1.8, facings: 4, ppm: 22.0, frameWidth: 96, frameHeight: 120 }),
    Object.freeze({ id: "n-1950-stilt-house-b", name: "Fishing stilt house B", kind: "stilt-b", width: 1, height: 1, headroomTiles: 1.8, facings: 4, ppm: 22.0, frameWidth: 96, frameHeight: 120 }),
    Object.freeze({ id: "n-1950-stilt-house-c", name: "Fishing stilt house C", kind: "stilt-c", width: 1, height: 1, headroomTiles: 1.8, facings: 4, ppm: 22.0, frameWidth: 96, frameHeight: 120 }),
    Object.freeze({ id: "n-1950-fishing-smokehouse", name: "Fishing smokehouse & slipway", kind: "smokehouse", width: 2, height: 2, headroomTiles: 2.0, facings: 4, ppm: 20.0, frameWidth: 128, frameHeight: 152 }),
    Object.freeze({ id: "n-1950-industrial-port", name: "Industrial port & grain quay", kind: "industrial-port", width: 8, height: 4, headroomTiles: 3.0, facings: 4, ppm: 14.0, frameWidth: 288, frameHeight: 288 }),
    Object.freeze({ id: "n-1950-ferry-port", name: "Car ferry port terminal", kind: "ferry-port", width: 5, height: 4, headroomTiles: 2.6, facings: 4, ppm: 16.5, frameWidth: 224, frameHeight: 240 }),
    Object.freeze({ id: "n-1950-coastguard-station", name: "Coastguard lookout station", kind: "coastguard", width: 2, height: 2, headroomTiles: 2.4, facings: 4, ppm: 20.0, frameWidth: 128, frameHeight: 160 }),
    Object.freeze({ id: "n-1950-small-shipyard", name: "Small coastal shipyard", kind: "small-shipyard", width: 3, height: 2, headroomTiles: 2.2, facings: 4, ppm: 18.0, frameWidth: 160, frameHeight: 176 })
]);

export const PORT_VILLAGE_CATALOG_ENTRIES = Object.freeze(
    Object.fromEntries(
        PORT_VILLAGE_SPECS.map((e) => [
            e.id,
            Object.freeze({
                name: e.name,
                width: e.width,
                height: e.height,
                headroomTiles: e.headroomTiles,
                facings: e.facings
            })
        ])
    )
);

export const FERRY_SPEC = Object.freeze({
    id: "n-1950-ferry",
    name: "Coastal car ferry",
    size: Object.freeze([192, 192]),
    anchor: Object.freeze([0.5, 0.56]),
    facings: 16,
    ppm: 14.5,
    team: false,
    animations: Object.freeze({
        idle: Object.freeze({ frames: 2, fps: 3, loop: true }),
        move: Object.freeze({ frames: 2, fps: 8, loop: true }),
        ramp: Object.freeze({ frames: 2, fps: 3, loop: true }),
        death: Object.freeze({ frames: 3, fps: 6, loop: false })
    })
});

export function spriteJsonForPortBuilding(spec) {
    const dxHalf = Math.min(2, spec.width / 2);
    const dzHalf = Math.min(2, spec.height / 2);
    return {
        size: [spec.frameWidth, spec.frameHeight],
        anchor: [0.5, 0.64],
        facings: spec.facings,
        facingIds: [0, 2, 4, 6],
        doors: [
            { facing: 0, dx: 0, dz: dzHalf },
            { facing: 2, dx: dxHalf, dz: 0 },
            { facing: 4, dx: 0, dz: -dzHalf },
            { facing: 6, dx: -dxHalf, dz: 0 }
        ],
        team: false,
        nightMask: true,
        animations: {
            lit: { frames: 4, fps: 4, loop: true },
            dark: { frames: 1, fps: 1, loop: true },
            damaged: { frames: 1, fps: 1, loop: true },
            ruined: { frames: 1, fps: 1, loop: true }
        }
    };
}

export function spriteJsonForFerry() {
    return {
        size: [...FERRY_SPEC.size],
        anchor: [...FERRY_SPEC.anchor],
        facings: FERRY_SPEC.facings,
        team: false,
        animations: Object.fromEntries(
            Object.entries(FERRY_SPEC.animations).map(([k, v]) => [k, { ...v }])
        ),
        density: 2,
        displayScale: 0.5,
        sizeFactor: 1
    };
}
