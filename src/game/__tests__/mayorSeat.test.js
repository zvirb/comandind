/** @jest-environment node */
import LobbyLogic from "../../../game-server/rooms/LobbyLogic.js";
import {
    MAYOR_FACTION_ID,
    MAYOR_ORDERS,
    createMayorSeatState,
    disconnectMayor,
    evaluateWarEndMedals,
    getMayorVisionAreas,
    issueMayorOrder,
    reconnectMayor,
    restoreMayorSeat,
    sendVolunteers,
    serializeMayorSeat,
    simulateMayorMatch20Min,
    tradeWithArmy
} from "../mayorSeat.js";

describe("GM18 a person in the mayor's chair", () => {
    test("supports every TW21 order by hand, forbids attacks and building on army ground", () => {
        const s = createMayorSeatState({ controller: "human" });
        expect(s.aiPausesEnabled).toBe(false);
        expect(s.oneSitePerTownLimit).toBe(false);

        for (const order of MAYOR_ORDERS) {
            const res = issueMayorOrder(s, { townId: "t-north", order });
            expect(res.ok).toBe(true);
            expect(s.towns[0].activeOrder.order).toBe(order);
        }

        // Cannot attack
        expect(issueMayorOrder(s, { townId: "t-north", order: "attack" }).ok).toBe(false);

        // Cannot build on army ground
        const blocked = issueMayorOrder(s, {
            townId: "t-north",
            order: "build",
            target: "house",
            x: 10,
            y: 10,
            armyGrounds: [{ x: 12, y: 12, radius: 10 }]
        });
        expect(blocked.ok).toBe(false);
        expect(blocked.reason).toMatch(/army/i);

        // Allowed outside army ground
        const ok = issueMayorOrder(s, {
            townId: "t-north",
            order: "build",
            target: "house",
            x: 36,
            y: 26,
            armyGrounds: [{ x: 12, y: 12, radius: 10 }]
        });
        expect(ok.ok).toBe(true);

        // Confined by distance from own buildings / spawn point
        const far = issueMayorOrder(s, { townId: "t-north", order: "build", target: "house", x: 60, y: 60 });
        expect(far.ok).toBe(false);
        expect(far.code).toBe("too-far-from-base");
        // Chains outward from an own building
        expect(issueMayorOrder(s, { townId: "t-north", order: "build", target: "house", x: 41, y: 26 }).ok).toBe(true);

        // No spawn point, no first building
        const noSpawn = createMayorSeatState({ spawnPoint: null });
        const refused = issueMayorOrder(noSpawn, { townId: "t-north", order: "build", target: "house", x: 33, y: 25 });
        expect(refused.ok).toBe(false);
        expect(refused.code).toBe("no-spawn-point");
    });

    test("disconnect hands off to AI immediately (TW19/TW31 limits on) and reconnect restores human", () => {
        const s = createMayorSeatState({ controller: "human" });
        disconnectMayor(s);
        expect(s.controller).toBe("ai");
        expect(s.aiPausesEnabled).toBe(true);
        expect(s.oneSitePerTownLimit).toBe(true);

        reconnectMayor(s);
        expect(s.controller).toBe("human");
        expect(s.aiPausesEnabled).toBe(false);
        expect(s.oneSitePerTownLimit).toBe(false);
    });

    test("army trade, GM11 volunteers leaving jobs empty, town-only vision, and war-end medals", () => {
        const s = createMayorSeatState({ coin: 100 });
        expect(tradeWithArmy(s, { armySide: "factionA", sellService: "bread", quantity: 2 }).coinDelta).toBe(24);
        expect(tradeWithArmy(s, { armySide: "factionB", buyItem: "guards", quantity: 1 }).ok).toBe(true);
        expect(s.guards).toBe(2);
        expect(tradeWithArmy(s, { armySide: "factionB", buyItem: "steel", quantity: 1 }).ok).toBe(true);
        expect(tradeWithArmy(s, { armySide: "factionB", buyItem: "quiet", quantity: 1 }).ok).toBe(true);
        expect(s.truceTimers.factionB).toBe(120);

        const beforeJobs = s.towns[0].filledJobs;
        const beforeOpen = s.towns[0].openJobs;
        const vol = sendVolunteers(s, { townId: "t-north", armySide: "factionA", count: 5 });
        expect(vol.count).toBe(5);
        expect(vol.jobsVacated).toBe(5);
        expect(s.towns[0].filledJobs).toBe(beforeJobs - 5);
        expect(s.towns[0].openJobs).toBe(beforeOpen + 5);

        const vision = getMayorVisionAreas(s);
        expect(vision).toHaveLength(2);
        expect(vision[0].townId).toBe("t-north");

        // Medals across thresholds while army winner stays independent.
        s.towns[0].population = 180;
        s.towns[1].population = 130;
        expect(evaluateWarEndMedals(s, { winningArmy: "factionB" })).toEqual({
            armyWinner: "factionB",
            population: 310,
            medal: "gold"
        });
    });

    test("online lobby seats two armies and a civilian mayor together", () => {
        const { LobbyState } = LobbyLogic;
        const lobby = new LobbyState({ hostId: "p1", code: "MAYOR2" });
        lobby.addPlayer("p1", { name: "Commander A", faction: "factionA" });
        lobby.addPlayer("p2", { name: "Commander B", faction: "factionB" });
        lobby.addPlayer("p3", { name: "Mayor", faction: MAYOR_FACTION_ID });
        lobby.updatePlayer("p3", { faction: MAYOR_FACTION_ID });

        const snap = lobby.snapshot();
        const factions = snap.players.map((p) => p.faction);
        expect(factions).toEqual(["factionA", "factionB", "civilian"]);
    });

    test("20-minute recorded match runs cleanly and save/load matches identically", () => {
        const run = simulateMayorMatch20Min({ seed: 42 });
        expect(run.durationSec).toBe(1200);
        expect(run.state.timeline).toHaveLength(20);
        expect(run.state.volunteersSent).toHaveLength(1);
        expect(run.result.armyWinner).toBe("factionA");
        expect(["bronze", "silver", "gold"]).toContain(run.result.medal);

        const copy = restoreMayorSeat(serializeMayorSeat(run.state));
        expect(copy).toEqual(run.state);
    });
});
