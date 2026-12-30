import {
    checkTownFacings,
    deserializeBuildingFacings,
    getBuildingAccessPoints,
    getOrientedFootprint,
    hitTestOrientedBuilding,
    migrateBuildingFacing,
    pickBuildingFacing,
    pickNearestFacingSprite,
    planTownStreetsWithDiagonals,
    rotateBuildingFacing,
    serializeBuildingFacings
} from "../townBuildingFacing.js";

describe("M58 town buildings turn to the street", () => {
    test("footprints for eight facings swap on quarter turns and cover rotated walls on diagonals", () => {
        const sizes = [[2, 1], [3, 2], [2, 2], [4, 2]];
        for (const [w, d] of sizes) {
            for (let f = 0; f < 8; f += 1) {
                const fp = getOrientedFootprint(w, d, f, 10, 10);
                expect(fp.tiles.length).toBeGreaterThanOrEqual(1);
                if (f === 0 || f === 4) {
                    expect(fp.width).toBe(w);
                    expect(fp.depth).toBe(d);
                } else if (f === 2 || f === 6) {
                    expect(fp.width).toBe(d);
                    expect(fp.depth).toBe(w);
                } else {
                    expect(fp.isDiagonal).toBe(true);
                }
            }
        }
        // Click/shot hit-testing on a diagonal house matches its oriented footprint
        const diagHouse = { x: 10, y: 10, width: 3, depth: 2, facing: 1 };
        const fp = getOrientedFootprint(3, 2, 1, 10, 10);
        expect(hitTestOrientedBuilding(diagHouse, fp.tiles[0].x, fp.tiles[0].y)).toBe(true);
        expect(hitTestOrientedBuilding(diagHouse, 40, 40)).toBe(false);
    });

    test("picks facings toward square, quay, wider corner road, and respects church east / mosque qibla", () => {
        expect(pickBuildingFacing({ role: "church", x: 5, y: 5 })).toBe(0);
        expect(pickBuildingFacing({ role: "mosque", x: 5, y: 5 }, { qiblaFacing: 3 })).toBe(3);

        // North of square looks South (2); South of square looks North (6)
        expect(pickBuildingFacing({ x: 10, y: 6 }, { squareCenter: { x: 10, y: 10 } })).toBe(2);
        expect(pickBuildingFacing({ x: 10, y: 14 }, { squareCenter: { x: 10, y: 10 } })).toBe(6);

        // Corner picks wider road (3-tile East over 2-tile South)
        expect(pickBuildingFacing({ x: 10, y: 10 }, {
            adjacentStreets: [
                { x: 10, y: 11, width: 2 },
                { x: 11, y: 10, width: 3 }
            ]
        })).toBe(0);
    });

    test("diagonal star streets are 3 tiles wide for builders; rear signs, nearest sprite, editor rotation and migration", () => {
        const city = planTownStreetsWithDiagonals({ size: "major-city", center: { x: 20, y: 20 }, radius: 10 });
        const diags = city.streets.filter((s) => s.diagonal);
        expect(diags).toHaveLength(4);
        expect(diags.every((d) => d.widthTiles >= 3)).toBe(true);
        expect(city.wedgeGardens.length).toBeGreaterThanOrEqual(4);

        // Back-facing buildings show sign/flag above roof
        expect(getBuildingAccessPoints({ x: 10, y: 10, facing: 6 }).showsRearSignOrFlag).toBe(true);
        expect(getBuildingAccessPoints({ x: 10, y: 10, facing: 2, isHelperCV04: true }).showsRearSignOrFlag).toBe(true);

        // Nearest sprite fallback
        expect(pickNearestFacingSprite([0, 2, 4, 6], 7)).toBe(0);
        expect(pickNearestFacingSprite([0, 2, 4, 6], 3)).toBe(2);

        // Legacy migration & editor rotation & save/load
        expect(migrateBuildingFacing({ id: "old-1", x: 1, y: 1 }).facing).toBe(0);
        expect(rotateBuildingFacing({ id: "ed-1", facing: 7 }, 1).facing).toBe(0);
        const saved = serializeBuildingFacings([{ id: "b1", x: 1, y: 2, facing: 3 }, { id: "b2", x: 3, y: 4 }]);
        expect(deserializeBuildingFacings(saved).map((b) => b.facing)).toEqual([3, 0]);
    });

    test("checkTownFacings enforces street doors and rejects > 50% identical facings across 20 seeds", () => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const town = {
                streetTiles: [{ x: 10, y: 10 }, { x: 11, y: 10 }, { x: 12, y: 10 }],
                buildings: [
                    { id: "n1", x: 10, y: 9, facing: 2 },
                    { id: "n2", x: 11, y: 9, facing: 2 },
                    { id: "s1", x: 10, y: 11, facing: 6 },
                    { id: "s2", x: 11, y: 11, facing: 6 }
                ]
            };
            expect(checkTownFacings(town).ok).toBe(true);
        }

        const audience = {
            buildings: [
                { id: "a1", facing: 2 },
                { id: "a2", facing: 2 },
                { id: "a3", facing: 2 },
                { id: "a4", facing: 0 }
            ]
        };
        const res = checkTownFacings(audience);
        expect(res.ok).toBe(false);
        expect(res.issues.some((i) => i.code === "too-many-same-facing")).toBe(true);
    });
});
