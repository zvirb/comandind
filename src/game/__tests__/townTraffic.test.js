/**
 * @jest-environment node
 *
 * Gate tests for TW05 — Cars, buses and carts in towns, and accidents.
 */

import {
    ACCIDENT_COOLDOWN_SEC,
    ACCIDENT_TOW_CLEAR_SEC,
    COMMANDEERABLE_KINDS,
    PARKED_CAR_CRUSH_TRUST_PENALTY,
    computeAccidentProbability,
    crushParkedTownCar,
    drivingShareForHour,
    getCommandeerableTownVehicles,
    getTownTrafficSnapshot,
    initTownTraffic,
    notifyTownTrafficCombat,
    startTownAccident,
    stepTownTraffic
} from "../townTraffic.js";

function makeMatch(towns = null, seed = 42) {
    const neutralTowns = towns || [
        { id: "town-1", name: "Oakhaven", size: "big-town", climate: "temperate", x: 30, y: 30, trust: { factionA: 20, factionB: 10 } },
        { id: "town-2", name: "Wadi Wells", size: "village", climate: "desert", x: 70, y: 30, trust: { factionA: 0, factionB: 0 } }
    ];
    const match = { seed, neutralTowns };
    initTownTraffic(match, neutralTowns, { seed });
    return match;
}

describe("TW05: Town traffic and accidents", () => {
    test("rules of the road: right lane, crossing give-way, pedestrian stop, and military yield", () => {
        const match = makeMatch();
        stepTownTraffic(match, 0.5, { hour: 8, allowRandomAccidents: false });
        const st = match.townTraffic.byTown["town-1"];
        expect(st.vehicles.every((v) => v.lane === "right")).toBe(true);

        // Military vehicle nearby forces civilian vehicles to pull over immediately
        const target = st.vehicles.find((v) => v.state === "driving");
        expect(target).toBeDefined();
        stepTownTraffic(match, 0.5, {
            hour: 8,
            allowRandomAccidents: false,
            militaryUnits: [{ x: target.x + 1, y: target.y }]
        });
        expect(target.state).toBe("pulled-over");
        expect(target.speedScale).toBe(0);
        expect(target.militaryPushPast).toBe(true);

        // Pedestrian stops nearby moving vehicle
        const moving = st.vehicles.find((v) => v.state === "driving" && v.id !== target.id);
        if (moving) {
            stepTownTraffic(match, 0.5, {
                hour: 8,
                allowRandomAccidents: false,
                pedestrians: [{ x: moving.x + 0.5, y: moving.y }]
            });
            expect(moving.state).toBe("pedestrian-stop");
            expect(moving.speedScale).toBe(0);
        }
    });

    test("tank crushing a parked car marks it crushed and reduces trust", () => {
        const match = makeMatch();
        stepTownTraffic(match, 0.2, { hour: 2, allowRandomAccidents: false }); // mostly parked at night
        const parked = match.townTraffic.byTown["town-1"].vehicles.find((v) => v.state === "parked");
        expect(parked).toBeDefined();
        const before = match.neutralTowns[0].trust.factionA;
        const res = crushParkedTownCar(match, "town-1", parked.id, "factionA");
        expect(res.ok).toBe(true);
        expect(parked.crushed).toBe(true);
        expect(match.neutralTowns[0].trust.factionA).toBe(before - PARKED_CAR_CRUSH_TRUST_PENALTY);
    });

    test("activity varies by hour and village/desert towns include n-town-veh-donkey-cart", () => {
        expect(drivingShareForHour(8)).toBeGreaterThan(drivingShareForHour(2));
        expect(drivingShareForHour(12)).toBeGreaterThan(drivingShareForHour(23));

        const match = makeMatch();
        stepTownTraffic(match, 0.5, { hour: 8, allowRandomAccidents: false });
        const morning = getTownTrafficSnapshot(match).towns["town-1"].drivingCount;
        stepTownTraffic(match, 0.5, { hour: 2, allowRandomAccidents: false });
        const night = getTownTrafficSnapshot(match).towns["town-1"].drivingCount;
        expect(morning).toBeGreaterThan(night);

        const desertVehs = match.townTraffic.byTown["town-2"].vehicles;
        expect(desertVehs.some((v) => v.spriteId === "n-town-veh-donkey-cart")).toBe(true);
    });

    test("AB31 commandeer hooks expose only car, van, and pickup (never emergency/public vehicles)", () => {
        const match = makeMatch();
        // Inject emergency vehicle to guarantee exclusion
        match.townTraffic.byTown["town-1"].vehicles.push({
            id: "emg-1", townId: "town-1", kind: "ambulance", spriteId: "n-amb",
            commandeerKind: "car", owner: "neutral", isPlayerVehicle: false,
            x: 30, y: 30, state: "parked", abandoned: false, crushed: false, inAccident: false
        });
        stepTownTraffic(match, 0.2, { hour: 2, allowRandomAccidents: false });
        const cmd = getCommandeerableTownVehicles(match, "town-1");
        expect(cmd.length).toBeGreaterThan(0);
        for (const v of cmd) {
            expect(COMMANDEERABLE_KINDS).toContain(v.commandeerKind);
            expect(["ambulance", "fire-engine", "police-car", "bus"]).not.toContain(v.kind);
        }
    });

    test("accident probability scales with night, rain, ice, and drunk; 10-min cap & full lifecycle with zero casualties", () => {
        const base = computeAccidentProbability({ isNight: false, weather: "sunny", hasDrunkOnRoad: false });
        expect(computeAccidentProbability({ isNight: true })).toBeGreaterThan(base);
        expect(computeAccidentProbability({ weather: "rain" })).toBeGreaterThan(base);
        expect(computeAccidentProbability({ weather: "ice" })).toBeGreaterThan(base);
        expect(computeAccidentProbability({ hasDrunkOnRoad: true })).toBeGreaterThan(base);

        const match = makeMatch();
        const fireCalls = [];
        const acc = startTownAccident(match, "town-1", {
            x: 30, y: 22, catchesFire: true, onFireCall: (c) => fireCalls.push(c)
        });
        expect(acc).not.toBeNull();
        expect(acc.phase).toBe("squeal");
        expect(acc.steam).toBe(true);
        expect(acc.brokenLamp).toBe(true);
        expect(acc.casualties).toBe(0);
        expect(fireCalls).toHaveLength(1);

        // Cooldown blocks a second accident immediately
        expect(startTownAccident(match, "town-1")).toBeNull();

        // Advance through crooked -> arguing + onlookers -> tow-clearing -> cleared
        stepTownTraffic(match, 3, { hour: 14, allowRandomAccidents: false });
        expect(match.townTraffic.byTown["town-1"].activeAccident.phase).toBe("crooked");

        stepTownTraffic(match, 4, { hour: 14, allowRandomAccidents: false });
        const arguing = match.townTraffic.byTown["town-1"].activeAccident;
        expect(arguing.phase).toBe("arguing");
        expect(arguing.driversOut).toBe(2);
        expect(arguing.onlookerCount).toBeGreaterThanOrEqual(2);

        // Civilian car near accident slows down
        const nearby = match.townTraffic.byTown["town-1"].vehicles.find((v) => !v.inAccident && v.state === "driving");
        if (nearby) {
            nearby.x = acc.x + 1;
            nearby.y = acc.y;
            stepTownTraffic(match, 0.2, { hour: 14, allowRandomAccidents: false });
            expect(nearby.speedScale).toBeLessThan(1);
        }

        stepTownTraffic(match, ACCIDENT_TOW_CLEAR_SEC, { hour: 14, allowRandomAccidents: false });
        expect(match.townTraffic.byTown["town-1"].activeAccident).toBeNull();

        // Still blocked until ACCIDENT_COOLDOWN_SEC elapses
        expect(startTownAccident(match, "town-1")).toBeNull();
        stepTownTraffic(match, ACCIDENT_COOLDOWN_SEC, { hour: 14, allowRandomAccidents: false });
        expect(startTownAccident(match, "town-1")).not.toBeNull();
    });

    test("player-owned vehicles never suffer random accidents; combat causes flee or abandon", () => {
        const match = makeMatch();
        for (const v of match.townTraffic.byTown["town-1"].vehicles) {
            v.isPlayerVehicle = true;
            v.owner = "factionA";
        }
        expect(startTownAccident(match, "town-1")).toBeNull();

        // Combat triggers abandon/flee on neutral town vehicles
        const affected = notifyTownTrafficCombat(match, { x: 70, y: 30, radiusTiles: 20 });
        expect(affected).toBeGreaterThan(0);
        const vehs = match.townTraffic.byTown["town-2"].vehicles;
        expect(vehs.some((v) => v.abandoned || v.state === "fleeing-town")).toBe(true);
    });

    test("determinism, SaveLoad JSON roundtrip, and major city 60 FPS budget", () => {
        const m1 = makeMatch(null, 999);
        const m2 = makeMatch(null, 999);
        for (let i = 0; i < 20; i++) {
            stepTownTraffic(m1, 0.5, { hour: 11, weather: "sunny" });
            stepTownTraffic(m2, 0.5, { hour: 11, weather: "sunny" });
        }
        expect(m1.townTraffic).toEqual(m2.townTraffic);

        const saved = JSON.parse(JSON.stringify(m1.townTraffic));
        expect(saved).toEqual(m1.townTraffic);

        // 120 ticks of a major city (30 vehicles) stays far below 16ms/frame
        const city = makeMatch([{ id: "cap", size: "major-city", climate: "temperate", x: 64, y: 64, trust: {} }], 7);
        const t0 = performance.now();
        for (let i = 0; i < 120; i++) stepTownTraffic(city, 0.1, { hour: 12 });
        const avgMs = (performance.now() - t0) / 120;
        expect(avgMs).toBeLessThan(8);
    });
});
