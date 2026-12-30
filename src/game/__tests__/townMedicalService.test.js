/**
 * @jest-environment node
 */

import {
    ENGINE_DESTROY_TRUST_PENALTY,
    ENGINE_REPLACE_SEC,
    HOLD_BACK_TILES,
    QUIET_RESUME_SEC
} from "../fireBrigade.js";
import {
    HELICOPTER_MIN_YEAR,
    HOSPITAL_HEAL_SEC,
    MEDICAL_LIVERY,
    STRETCHER_BEARER_COUNT,
    STRETCHER_LOAD_SEC,
    canUseRescueHelicopter,
    createMedicalServiceState,
    deserializeMedicalService,
    destroyMedicalVehicle,
    getHospitalLifeSnapshot,
    hashMedicalService,
    reportInjury,
    serializeMedicalService,
    stepMedicalService
} from "../townMedicalService.js";

describe("TW14 townMedicalService", () => {
    test("uses pale-blue band and lamp livery with no red cross or crescent", () => {
        expect(MEDICAL_LIVERY.noRedCross).toBe(true);
        expect(MEDICAL_LIVERY.noRedCrescent).toBe(true);
        expect(MEDICAL_LIVERY.emblem).toBe("pale-blue-band-and-lamp");
    });

    test("call, road dispatch, stretcher pickup, hospital admission, healing, and walk home", () => {
        const svc = createMedicalServiceState({ townId: "aldorf", townSize: "big-town", x: 0, y: 0 });
        const vic = reportInjury(svc, { x: 8, y: 0, homeX: 10, homeY: 0, cause: "accident" });

        stepMedicalService(svc, 1);
        expect(svc.vehicles[0].state).toBe("en-route");
        expect(svc.vehicles[0].bellOn).toBe(true);

        // Drive to victim and start stretcher loading.
        stepMedicalService(svc, 2);
        expect(vic.status).toBe("loading");
        expect(svc.events.find((e) => e.type === "stretcher").bearers).toBe(STRETCHER_BEARER_COUNT);

        // Finish loading and drive to hospital.
        stepMedicalService(svc, STRETCHER_LOAD_SEC);
        expect(vic.status).toBe("in-transit");
        stepMedicalService(svc, 5);
        expect(vic.status).toBe("healing");
        expect(svc.occupiedBeds).toBe(1);

        // Heal and walk home.
        stepMedicalService(svc, HOSPITAL_HEAL_SEC);
        expect(vic.status).toBe("walking-home");
        expect(svc.occupiedBeds).toBe(0);

        stepMedicalService(svc, 10);
        expect(vic.status).toBe("recovered");
    });

    test("waits three streets away during fighting and turns back under fire", () => {
        const svc = createMedicalServiceState({ townId: "aldorf", townSize: "small-town", x: 0, y: 0 });
        const vic = reportInjury(svc, { x: 20, y: 0, cause: "shells" });

        // Active fight right next to victim: ambulance holds back.
        stepMedicalService(svc, 5, { fights: [{ x: 20, y: 0 }] });
        expect(svc.vehicles[0].state).toBe("holding-back");
        expect(20 - svc.vehicles[0].x).toBeGreaterThanOrEqual(HOLD_BACK_TILES - 0.01);

        // Quiet period passes: stays held until full QUIET_RESUME_SEC, then resumes approach.
        stepMedicalService(svc, QUIET_RESUME_SEC - 1, { fights: [] });
        expect(svc.vehicles[0].state).toBe("holding-back");
        // Next 1s tick triggers resume and begins approaching (still > 0 tiles away).
        stepMedicalService(svc, 1, { fights: [] });
        expect(svc.vehicles[0].state).toBe("en-route");

        // Under direct fire: turns back and releases victim to waiting.
        stepMedicalService(svc, 1, { underFireVehicleIds: [svc.vehicles[0].id] });
        expect(svc.vehicles[0].state).toBe("returning");
        expect(vic.status).toBe("waiting");
        expect(vic.waitReason).toBe("under-fire");
    });

    test("respects bed capacity and soldier trust rules", () => {
        const svc = createMedicalServiceState({
            townId: "clinic-town",
            townSize: "small-town",
            x: 0,
            y: 0,
            beds: 1,
            trust: { factionA: 60, factionB: 25, factionC: 5 }
        });

        const trusted = reportInjury(svc, { x: 4, y: 0, isSoldier: true, side: "factionA", cause: "shells" });
        const neutral = reportInjury(svc, { x: 4, y: 0, isSoldier: true, side: "factionB", cause: "fire" });
        const distrusted = reportInjury(svc, { x: 4, y: 0, isSoldier: true, side: "factionC", cause: "gas" });

        expect(distrusted.status).toBe("refused-distrust");

        // Admit trusted soldier to the only bed.
        stepMedicalService(svc, 2);
        stepMedicalService(svc, STRETCHER_LOAD_SEC);
        stepMedicalService(svc, 5);
        expect(trusted.status).toBe("healing");
        expect(svc.occupiedBeds).toBe(1);

        // Second accepted soldier waits because beds are full.
        stepMedicalService(svc, 1);
        expect(neutral.status).toBe("waiting");
        expect(neutral.waitReason).toBe("beds-full");
    });

    test("no-hospital village stabilizes on site without crashing", () => {
        const village = createMedicalServiceState({ townId: "andermatt", townSize: "village", x: 0, y: 0 });
        expect(village.hasHospital).toBe(false);
        const vic = reportInjury(village, { x: 3, y: 0, cause: "animal" });

        stepMedicalService(village, 2);
        stepMedicalService(village, STRETCHER_LOAD_SEC);
        expect(vic.status).toBe("stabilized");
        expect(village.vehicles[0].state).toBe("returning");
    });

    test("rescue helicopter works late-match in city/mountains only, never early", () => {
        const city = createMedicalServiceState({ townId: "bern", townSize: "major-city", x: 0, y: 0 });
        const vic = reportInjury(city, { x: 30, y: 0, roadReachable: false, cause: "accident" });

        expect(canUseRescueHelicopter(city, { year: 1950 })).toBe(false);
        stepMedicalService(city, 1, { year: 1950 });
        expect(vic.status).toBe("waiting");
        expect(vic.waitReason).toBe("no-helicopter");

        stepMedicalService(city, 1, { year: HELICOPTER_MIN_YEAR });
        expect(city.helicopter.state).toBe("en-route");
        expect(vic.status).toBe("assigned");

        stepMedicalService(city, 5, { year: HELICOPTER_MIN_YEAR });
        stepMedicalService(city, STRETCHER_LOAD_SEC, { year: HELICOPTER_MIN_YEAR });
        stepMedicalService(city, 5, { year: HELICOPTER_MIN_YEAR });
        expect(vic.status).toBe("healing");
    });

    test("lost vehicle penalizes trust across towns and is replaced after cooldown", () => {
        const townA = createMedicalServiceState({ townId: "a", townSize: "small-town", trust: { factionB: 50 } });
        const townB = createMedicalServiceState({ townId: "b", townSize: "small-town", trust: { factionB: 40 } });
        const vehId = townA.vehicles[0].id;

        const destroyed = destroyMedicalVehicle(townA, vehId, { attackerSide: "factionB", allTowns: [townA, townB] });
        expect(destroyed).toBe(true);
        expect(townA.vehicles[0].state).toBe("lost");
        expect(townA.trust.factionB).toBe(50 - ENGINE_DESTROY_TRUST_PENALTY);
        expect(townB.trust.factionB).toBe(40 - ENGINE_DESTROY_TRUST_PENALTY);

        stepMedicalService(townA, ENGINE_REPLACE_SEC);
        expect(townA.vehicles[0].state).toBe("idle");
    });

    test("hospital life snapshot reflects epidemic queues/tents and save/replay hash determinism", () => {
        const svc = createMedicalServiceState({ townId: "bern", townSize: "major-city", epidemic: true });
        svc.occupiedBeds = 6;
        const life = getHospitalLifeSnapshot(svc, { simTimeSec: 500 });
        expect(life.hasHospital).toBe(true);
        expect(life.visitors).toBe(6);
        expect(life.gardenPatients).toBe(3);
        expect(life.nurseShift).toBe(1);
        expect(life.epidemicQueue).toBeGreaterThanOrEqual(4);
        expect(life.triageTents).toBeGreaterThanOrEqual(1);

        const saved = serializeMedicalService(svc);
        const loaded = deserializeMedicalService(saved);
        expect(hashMedicalService(loaded)).toBe(hashMedicalService(svc));
    });
});
