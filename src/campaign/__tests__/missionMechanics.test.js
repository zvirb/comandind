/**
 * @jest-environment node
 */

import {
    DEFAULT_BUILDER_UNIT,
    PROOF_TARGETS,
    createEvacueeGroup,
    createNoBasePhaseState,
    createObjectiveItem,
    createPhotoObjectiveState,
    createTruceZone,
    deserializeMissionMechanics,
    dropObjectiveItem,
    evaluateEvacueeOutcome,
    evaluateFireInTruce,
    evaluateStealthDetection,
    getCrystalCompassReading,
    hashMissionMechanics,
    isTruceActive,
    loseEvacuees,
    pickupObjectiveItem,
    serializeMissionMechanics,
    stepCameraCapture,
    stepEvacueeGroup,
    stepNoBasePhase,
    stepObjectiveItem
} from "../missionMechanics.js";

describe("CM10 missionMechanics", () => {
    test("allowNoBase squad phase survives without base and unlocks builder at safe camp", () => {
        const phase = createNoBasePhaseState({
            allowNoBase: true,
            safeCampZone: { x: 20, y: 0, radius: 3 }
        });
        const r1 = stepNoBasePhase(phase, [{ id: 1, x: 5, y: 0 }], { hasBase: false });
        expect(r1.defeatedForNoBase).toBe(false);
        expect(r1.unlockedBuilder).toBe(false);

        const r2 = stepNoBasePhase(phase, [{ id: 1, x: 20, y: 0 }], { hasBase: false });
        expect(r2.unlockedBuilder).toBe(true);
        expect(phase.spawnEvents[0].unitType).toBe(DEFAULT_BUILDER_UNIT);
    });

    test("civilian evacuee group crosses gate to relief camp and checks survival thresholds", () => {
        const group = createEvacueeGroup({
            id: "marsa-zarqa",
            total: 10,
            minSurvivors: 7,
            x: 0,
            y: 0,
            gate: { x: 10, y: 0, radius: 1 },
            reliefCamp: { id: "field-hospital", x: 20, y: 0, radius: 1 },
            speedTilesPerSec: 5
        });

        stepEvacueeGroup(group, 2);
        expect(group.passedGate).toBe(true);
        expect(group.stage).toBe("moving-to-camp");

        loseEvacuees(group, 2);
        expect(evaluateEvacueeOutcome(group)).toBe("pending");

        stepEvacueeGroup(group, 2);
        expect(evaluateEvacueeOutcome(group)).toBe("success");
        expect(group.arrived).toBe(8);

        // Loss threshold triggers failure.
        const doomed = createEvacueeGroup({ total: 5, minSurvivors: 4 });
        loseEvacuees(doomed, 2);
        expect(evaluateEvacueeOutcome(doomed)).toBe("failed");
    });

    test("night stealth cone alarm, magnetic compass truck swing, and channelled photography", () => {
        const cones = [{ id: "sl-1", x: 0, y: 0, range: 15, dirDeg: 0, halfAngleDeg: 30, active: true }];
        expect(evaluateStealthDetection({ x: 10, y: 1 }, cones).alarmRaised).toBe(true);
        expect(evaluateStealthDetection({ x: -5, y: 0 }, cones).alarmRaised).toBe(false);

        const compass = getCrystalCompassReading(
            { x: 0, y: 0 },
            [{ id: "trk-1", x: 0, y: 10, carryingCrystal: true }, { id: "trk-2", x: 5, y: 0, carryingCrystal: false }]
        );
        expect(compass.swinging).toBe(true);
        expect(compass.truckId).toBe("trk-1");
        expect(compass.angleDeg).toBe(90);

        const photos = createPhotoObjectiveState({ targets: PROOF_TARGETS, channelDurationSec: 4 });
        expect(stepCameraCapture(photos, { targetTag: "cold-smokeless-furnace", hasSightline: true, dtSec: 2 }).capturedNow).toBe(false);
        // Sightline break resets channel.
        stepCameraCapture(photos, { targetTag: "cold-smokeless-furnace", hasSightline: false, dtSec: 1 });
        expect(photos.progressSec).toBe(0);
        // Full channel captures target.
        expect(stepCameraCapture(photos, { targetTag: "cold-smokeless-furnace", hasSightline: true, dtSec: 4 }).capturedNow).toBe(true);
        expect(photos.captured["cold-smokeless-furnace"]).toBe(true);
    });

    test("film-roll drops on carrier death, supports friendly handoff/extraction or enemy seizure", () => {
        const film = createObjectiveItem({
            id: "film-roll",
            carrierId: 1,
            friendlySide: "factionB",
            exitZone: { id: "the-cairo-lantern", x: 30, y: 0, radius: 2 }
        });

        // Carrier dies -> drops film.
        stepObjectiveItem(film, { carrier: { id: 1, alive: false, x: 12, y: 0 } });
        expect(film.state).toBe("dropped");

        // Friendly courier picks up and extracts at The Cairo Lantern.
        dropObjectiveItem(film, { x: 12, y: 0 });
        expect(pickupObjectiveItem(film, { id: 2, side: "factionB", x: 12, y: 0 })).toBe(true);
        expect(film.state).toBe("carried");
        stepObjectiveItem(film, { carrier: { id: 2, alive: true, x: 30, y: 0 } });
        expect(film.state).toBe("extracted");

        // Enemy pickup seizes film.
        const seized = createObjectiveItem({ friendlySide: "factionB" });
        pickupObjectiveItem(seized, { id: 9, side: "factionC", x: 0, y: 0 });
        expect(seized.state).toBe("seized");
        expect(seized.seizedByEnemy).toBe(true);
    });

    test("truce hold-fire zone suppresses fire and save/load hash is deterministic", () => {
        const zone = createTruceZone({ x: 10, y: 10, radius: 8, startSec: 0, endSec: 60 });
        expect(isTruceActive(zone, 30)).toBe(true);
        const inside = evaluateFireInTruce(zone, {
            attacker: { side: "factionA", x: 10, y: 10 },
            target: { side: "factionB", x: 12, y: 10 },
            simTimeSec: 30
        });
        expect(inside.suppressed).toBe(true);
        expect(inside.violated).toBe(true);

        const after = evaluateFireInTruce(zone, {
            attacker: { side: "factionA", x: 10, y: 10 },
            target: { side: "factionB", x: 12, y: 10 },
            simTimeSec: 90
        });
        expect(after.suppressed).toBe(false);

        const saved = serializeMissionMechanics({ zone });
        const loaded = deserializeMissionMechanics(saved);
        expect(hashMissionMechanics(loaded)).toBe(hashMissionMechanics({ zone }));
    });
});
