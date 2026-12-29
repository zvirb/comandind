/**
 * @jest-environment node
 */
import {
    STATION_DRAW_ORDER,
    MAX_TURN_STEP_DEG,
    MSG_NO_ROOM_FOR_CURVE,
    MSG_BOTH_ENDS_TAKEN,
    getStationLayerOrder,
    getStationTrackBed,
    rotateStationPreview,
    planStationJoin,
    computeTrainBerthPosition,
    createDoubleEndedTrain,
    stepDoubleEndedTrain,
    migrateLegacyStationTrack
} from "../stationTrack.js";

const TILE = 48;
const DIRS_8 = [
    ["N", 0, -1],
    ["NE", 1, -1],
    ["E", 1, 0],
    ["SE", 1, 1],
    ["S", 0, 1],
    ["SW", -1, 1],
    ["W", -1, 0],
    ["NW", -1, -1]
];

describe("EC70 trains drive into station, along platform, never turn on the spot", () => {
    test("draw order is strictly ground -> bed/rails -> platform -> train -> roof/crane/signs", () => {
        expect(getStationLayerOrder()).toEqual([
            "ground",
            "bed-and-rails",
            "platform-edge",
            "train",
            "roof-crane-signs"
        ]);
        expect(STATION_DRAW_ORDER.indexOf("train")).toBeLessThan(STATION_DRAW_ORDER.indexOf("roof-crane-signs"));
        expect(STATION_DRAW_ORDER.indexOf("train")).toBeGreaterThan(STATION_DRAW_ORDER.indexOf("platform-edge"));
    });

    test.each(["horizontal", "vertical"])(
        "all 8 compass directions join %s station at an end (no kink within 3 tiles)",
        (axis) => {
            const station = { x: 400, y: 400, axis };
            for (const [_dir, dx, dy] of DIRS_8) {
                const approach = { x: 400 + dx * 8 * TILE, y: 400 + dy * 8 * TILE };
                const plan = planStationJoin(station, approach, { canRotate: false, roomForCurve: true, tileSize: TILE });
                expect(plan.ok).toBe(true);
                expect(plan.maxKinkWithin3TilesDeg).toBe(0);
                // Portal is strictly one of the two ends of the bed
                const bed = getStationTrackBed(station, TILE);
                expect(bed.ends.some((e) => e.index === plan.endIndex)).toBe(true);
            }
        }
    );

    test("horizontal station approached from below auto-turns, curves when locked, red message when blocked, both ends taken", () => {
        const lying = { x: 400, y: 400, axis: "horizontal" };
        const fromBelow = { x: 400, y: 400 + 8 * TILE };

        // Free station auto-turns to vertical
        const auto = planStationJoin(lying, fromBelow, { canRotate: true, takenEnds: [], tileSize: TILE });
        expect(auto.ok).toBe(true);
        expect(auto.autoTurned).toBe(true);
        expect(auto.axis).toBe("vertical");

        // Locked station curves around with >= 3 tile lead-in
        const curved = planStationJoin(lying, fromBelow, { canRotate: false, roomForCurve: true, tileSize: TILE });
        expect(curved.ok).toBe(true);
        expect(curved.autoTurned).toBe(false);
        expect(curved.axis).toBe("horizontal");
        expect(curved.maxKinkWithin3TilesDeg).toBe(0);

        // Neither fits -> exact red ghost message
        const blocked = planStationJoin(lying, fromBelow, { canRotate: false, roomForCurve: false, tileSize: TILE });
        expect(blocked.ok).toBe(false);
        expect(blocked.ghostColor).toBe("red");
        expect(blocked.message).toBe(MSG_NO_ROOM_FOR_CURVE);

        // Second line takes the other end; third line refused
        const second = planStationJoin(lying, fromBelow, { canRotate: false, takenEnds: [0], tileSize: TILE });
        expect(second.ok).toBe(true);
        expect(second.endIndex).toBe(1);
        const third = planStationJoin(lying, fromBelow, { canRotate: false, takenEnds: [0, 1], tileSize: TILE });
        expect(third.ok).toBe(false);
        expect(third.message).toBe(MSG_BOTH_ENDS_TAKEN);

        // Manual pre-placement rotation marks both ends with stub rails
        const rot = rotateStationPreview(lying, TILE);
        expect(rot.station.axis).toBe("vertical");
        expect(rot.endStubs).toHaveLength(2);
    });

    test("double-ended train berths within bed, never turns > 15 deg, swaps lights, stops at torn track, migrates saves", () => {
        const stA = { x: 100, y: 200, axis: "horizontal" };
        const stB = { x: 500, y: 200, axis: "horizontal" };
        const berth = computeTrainBerthPosition(stA, 0, 2.4, TILE);
        expect(berth.withinBed).toBe(true);

        const centerline = [
            { x: 100, y: 200 },
            { x: 500, y: 200 }
        ];
        const train = createDoubleEndedTrain({ speed: 80, loadDurationSec: 1, facingAngle: 0 });
        let sawSwap = false;
        for (let i = 0; i < 12; i += 1) {
            const step = stepDoubleEndedTrain(train, centerline, 1, { stations: [stA, stB], tileSize: TILE });
            expect(step.turnStepDeg).toBeLessThanOrEqual(MAX_TURN_STEP_DEG);
            if (step.heading === -1) {
                sawSwap = true;
                expect(step.lights).toEqual({ front: "red", rear: "white" });
            }
        }
        expect(sawSwap).toBe(true);

        // Torn track stops train cleanly before the break
        const tornTrain = createDoubleEndedTrain({ speed: 120, facingAngle: 0 });
        const tornStep = stepDoubleEndedTrain(tornTrain, centerline, 2, { brokenAtDistance: 150 });
        expect(tornStep.stoppedForTornTrack).toBe(true);
        expect(tornTrain.distance).toBeLessThan(150);

        // Legacy save migration curves long-side track cleanly to an end
        const migrated = migrateLegacyStationTrack(stA, { x: 100, y: 500 }, { tileSize: TILE });
        expect(migrated.ok).toBe(true);
        expect(migrated.autoTurned).toBe(false);
        expect(migrated.maxKinkWithin3TilesDeg).toBe(0);
    });
});
