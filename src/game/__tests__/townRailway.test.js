/** @jest-environment node */
import {
    MSG_HALT_NO_LEAVE,
    MSG_NO_FUEL,
    MSG_NO_STAFF,
    MSG_STATION_NO_LINE,
    MSG_TRACK_TORN,
    PASSENGER_TIMETABLE_SEC,
    buildTownStation,
    createTownRailwayState,
    evaluateTrackConnectivity,
    getStationArrivalCap,
    layTrackSegment,
    previewStationPlacement,
    requestArmyLineUse,
    restoreTownRailway,
    runArmyTrainOnTownLine,
    runTownTrainOnArmyLine,
    serializeTownRailway,
    tearTrackAt,
    tickTownRailway
} from "../townRailway.js";

describe("TW43 the town's own railway: stations, track, passenger and goods trains", () => {
    test("wayside halt requires owner leave; station without a line warns before payment and brings nobody", () => {
        const s = createTownRailwayState({ step: "small-town", mapWidth: 24, mapHeight: 16 });
        const denied = previewStationPlacement(s, { kind: "wayside-halt", x: 10, y: 8, ownerAgreed: false });
        expect(denied.ok).toBe(false);
        expect(denied.reason).toBe(MSG_HALT_NO_LEAVE);

        const allowed = previewStationPlacement(s, { kind: "wayside-halt", x: 10, y: 8, ownerAgreed: true });
        expect(allowed.ok).toBe(true);
        expect(allowed.warning).toBe(MSG_STATION_NO_LINE);
        expect(allowed.arrivalCap).toBe(0);
    });

    test("line to map edge and to another town unlock 16/min (big town) and 24/min (city great station)", () => {
        const s = createTownRailwayState({ step: "city", origin: { x: 10, y: 8 }, mapWidth: 24, mapHeight: 16 });
        layTrackSegment(s, { x: 0, y: 8 }, { x: 10, y: 8 });
        const st1 = buildTownStation(s, { kind: "railway-station", x: 10, y: 8 });
        expect(st1.ok).toBe(true);
        expect(st1.warning).toBeNull();
        expect(getStationArrivalCap(s)).toBe(16);

        const st2 = buildTownStation(s, { kind: "great-station", x: 10, y: 8 });
        expect(st2.ok).toBe(true);
        expect(getStationArrivalCap(s)).toBe(24);

        // Also reaches another town without touching map edge.
        const s2 = createTownRailwayState({ step: "big-town", origin: { x: 5, y: 5 }, mapWidth: 32, mapHeight: 32 });
        layTrackSegment(s2, { x: 5, y: 5 }, { x: 14, y: 5 });
        buildTownStation(s2, { kind: "railway-station", x: 5, y: 5 });
        expect(evaluateTrackConnectivity(s2, { otherTowns: [{ x: 14, y: 5 }] }).reachedTown).toBe(true);
    });

    test("passenger timetable (3 min), goods/ore train, fares/freight, fuel and trained staff checks", () => {
        const s = createTownRailwayState({ step: "big-town", origin: { x: 8, y: 8 }, mapWidth: 20, mapHeight: 16, coal: 20, diesel: 0, coin: 0, trainedStaff: 4 });
        layTrackSegment(s, { x: 0, y: 8 }, { x: 8, y: 8 });
        buildTownStation(s, { kind: "railway-station", x: 8, y: 8 });
        s.waitingPassengers = 16;
        s.waitingCargo = 10;

        const r1 = tickTownRailway(s, PASSENGER_TIMETABLE_SEC);
        expect(r1.haltReason).toBeNull();
        expect(r1.events.some((e) => e.kind === "passenger-arrival" && e.count === 16)).toBe(true);
        expect(r1.events.some((e) => e.kind === "goods-departed" && e.units === 10)).toBe(true);
        expect(s.coin).toBeGreaterThan(0);

        // Out of fuel halts train with explicit reason.
        s.coal = 0;
        s.diesel = 0;
        const noFuel = tickTownRailway(s, 30);
        expect(noFuel.haltReason).toBe(MSG_NO_FUEL);

        // No trained staff halts train with explicit reason.
        s.coal = 20;
        s.trainedStaff = 0;
        const noStaff = tickTownRailway(s, 30);
        expect(noStaff.haltReason).toBe(MSG_NO_STAFF);
    });

    test("torn track halts trains and crew mends when quiet; army & town line permissions work both ways", () => {
        const s = createTownRailwayState({ step: "big-town", origin: { x: 8, y: 8 }, mapWidth: 20, mapHeight: 16, coin: 0 });
        layTrackSegment(s, { x: 0, y: 8 }, { x: 8, y: 8 });
        buildTownStation(s, { kind: "railway-station", x: 8, y: 8 });

        requestArmyLineUse(s, { armySide: "factionA", decision: "price", tollCoin: 12 });
        expect(runArmyTrainOnTownLine(s, "factionA").tollPaid).toBe(12);
        expect(s.coin).toBe(12);

        requestArmyLineUse(s, { armySide: "factionB", decision: "no" });
        expect(runArmyTrainOnTownLine(s, "factionB").ok).toBe(false);
        expect(runTownTrainOnArmyLine(s, { armyAgreed: false }).ok).toBe(false);
        expect(runTownTrainOnArmyLine(s, { armyAgreed: true }).ok).toBe(true);

        tearTrackAt(s, 4, 8);
        expect(tickTownRailway(s, 10, { inDanger: true }).haltReason).toBe(MSG_TRACK_TORN);
        const mended = tickTownRailway(s, 25, { inDanger: false });
        expect(mended.events.some((e) => e.kind === "track-mended")).toBe(true);
        expect(evaluateTrackConnectivity(s).connected).toBe(true);
    });

    test("save/load round-trip and deterministic replay match identically", () => {
        const run = (withSave) => {
            let s = createTownRailwayState({ step: "big-town", origin: { x: 8, y: 8 }, mapWidth: 20, mapHeight: 16 });
            layTrackSegment(s, { x: 0, y: 8 }, { x: 8, y: 8 });
            buildTownStation(s, { kind: "railway-station", x: 8, y: 8 });
            s.waitingCargo = 8;
            tickTownRailway(s, 90);
            if (withSave) s = restoreTownRailway(serializeTownRailway(s));
            tickTownRailway(s, 120);
            return s;
        };
        expect(run(true)).toEqual(run(false));
    });
});
