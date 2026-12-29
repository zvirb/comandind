/**
 * @jest-environment node
 */
import {
    MINE_TIERS,
    ARMY_MINE_RATE_PER_MIN,
    MAX_MAYOR_PATCH_ROAD_TILES,
    createTownMineState,
    initTownMines,
    claimPatchForTown,
    claimPatchForArmy,
    resolveSimultaneousPatchClaim,
    assignMayorMinePatches,
    openTownMine,
    upgradeTownMine,
    triggerGalleryCrack,
    rescueTrappedMiners,
    stepTownMine,
    buyTownOre,
    driveOutTownMiners
} from "../townMine.js";

describe("TW44 the town's own mine: from small pit to winding tower", () => {
    test("patch ownership, army conflict, simultaneous claim, and 10-seed mayor patch fairness", () => {
        const patch = { id: "s1", claimedBy: null };
        expect(claimPatchForArmy(patch, "factionA").ok).toBe(true);
        expect(claimPatchForTown(patch, "town-1").ok).toBe(false);

        const p2 = { id: "s2", claimedBy: null };
        const sim = resolveSimultaneousPatchClaim(
            p2,
            { kind: "army", id: "factionB", tick: 10, distance: 8 },
            { kind: "town", id: "town-1", tick: 10, distance: 5 }
        );
        expect(sim.winner).toEqual({ kind: "town", id: "town-1" });
        expect(sim.rejected.id).toBe("factionB");

        // 10 seeds: army seams strictly untouched & every mayor gets 1 patch <= 40 tiles by road
        const armySeams = [{ id: "a-seam-1", metal: 5000 }, { id: "b-seam-1", metal: 5000 }];
        for (let seed = 1; seed <= 10; seed += 1) {
            const res = assignMayorMinePatches(
                [{ id: "t-mayor", x: 64, y: 64, isPlayerMayor: true }],
                armySeams,
                { seed }
            );
            expect(res.armySeams).toEqual(armySeams);
            expect(res.mayorPatches).toHaveLength(1);
            expect(res.mayorPatches[0].roadTilesFromTown).toBeLessThanOrEqual(MAX_MAYOR_PATCH_ROAD_TILES);
        }
    });

    test("iron/copper/stone with & without foundry, coal gallery town-only, half staff, far walk, city 2 mines, AI 1 mine", () => {
        const town = { id: "city-1", x: 50, y: 50 };
        initTownMines(town);
        const p1 = { id: "p1", claimedBy: null };
        const p2 = { id: "p2", claimedBy: null };

        // AI limited to 1 mine
        expect(openTownMine(town, p1, { tier: "town-mine", ore: "iron-ore", step: 4, isAi: true }).ok).toBe(true);
        expect(openTownMine(town, p2, { tier: "town-mine", ore: "copper-ore", step: 4, isAi: true }).ok).toBe(false);

        // Human player city allows 2 mines and upgrades to winding tower (45/min < army 60/min)
        expect(openTownMine(town, p2, { tier: "town-mine", ore: "copper-ore", step: 4, isAi: false }).ok).toBe(true);
        expect(upgradeTownMine(town, town.mineState.mines[0].id, { step: 4 }).ok).toBe(true);
        expect(MINE_TIERS["winding-tower"].ratePerMin).toBeLessThan(ARMY_MINE_RATE_PER_MIN);

        // Without foundry -> raw ore
        stepTownMine(town, 60, { powerOn: true, hasFoundry: false });
        expect(town.mineState.stock["iron-ore"]).toBeCloseTo(45, 5);
        expect(town.mineState.stock["copper-ore"]).toBeCloseTo(20, 5);

        // With foundry -> steel & copper smelted at home
        stepTownMine(town, 60, { powerOn: true, hasFoundry: true });
        expect(town.mineState.stock.steel).toBeCloseTo(27, 5);
        expect(town.mineState.stock.copper).toBeCloseTo(12, 5);

        // Half staff + far miners reduce output
        town.mineState.mines[1].staffedWorkers = 6; // half of 12
        town.mineState.mines[1].minerDistanceTiles = 18;
        stepTownMine(town, 60, { powerOn: true, hasFoundry: false });
        expect(town.mineState.mines[1].lastOutputPerMin).toBeLessThan(10);

        // Coal gallery stays town-only (armies cannot buy coal)
        expect(openTownMine(town, null, { tier: "coal-drift", step: 2 }).ok).toBe(true);
        expect(buyTownOre(town, "factionA", "coal", 10).ok).toBe(false);
    });

    test("no power floods mine & stops output; crack warns, traps, and rescues; no way out blocks bunker", () => {
        const town = { id: "t-hazard" };
        initTownMines(town);
        openTownMine(town, null, { tier: "town-mine", ore: "stone", step: 2 });
        const m = town.mineState.mines[0];

        // No power for 5 minutes -> flooded -> 0 output
        stepTownMine(town, 300, { powerOn: false });
        expect(m.flooded).toBe(true);
        expect(m.lastOutputPerMin).toBe(0);

        // Power restored -> pumps drain & mine resumes
        stepTownMine(town, 300, { powerOn: true });
        expect(m.flooded).toBe(false);
        expect(m.lastOutputPerMin).toBe(20);

        // No way out fills bunker and blocks route
        stepTownMine(town, 600, { powerOn: true, hasWayOut: false });
        expect(m.blockedRoute).toBe(true);

        // Gallery crack -> warning -> collapse -> trap -> rescue within window
        expect(triggerGalleryCrack(m)).toBe(true);
        stepTownMine(town, 100, { powerOn: true });
        expect(m.collapsed).toBe(true);
        expect(m.trappedMiners).toBeGreaterThan(0);
        const r = rescueTrappedMiners(m, 150, 1);
        expect(r.rescued).toBeGreaterThan(0);
        expect(m.collapsed).toBe(false);
    });

    test("driving miners out lowers ALL towns' trust; TW20 10% ore buy cap; save/load round-trip", () => {
        const t1 = { id: "t1", trust: { factionA: 60 }, mineState: createTownMineState() };
        const t2 = { id: "t2", trust: { factionA: 55 }, mineState: createTownMineState() };
        openTownMine(t1, null, { tier: "town-mine", ore: "iron-ore", step: 2 });
        t1.mineState.stock["iron-ore"] = 100;

        // TW20 cap: 10% of 100 = 10 coins
        const buy = buyTownOre(t1, "factionA", "iron-ore", 50, { sideOwnIncomePerMin: 100 });
        expect(buy.ok).toBe(true);
        expect(buy.coinsPaid).toBeCloseTo(10, 5);

        // Driving miners out hits EVERY town
        const res = driveOutTownMiners({ neutralTowns: [t1, t2] }, t1, "factionA", 20);
        expect(res.affectedTowns).toEqual(["t1", "t2"]);
        expect(t1.trust.factionA).toBe(40);
        expect(t2.trust.factionA).toBe(35);

        // Save/load round-trip
        const restored = createTownMineState(JSON.parse(JSON.stringify(t1.mineState)));
        expect(restored).toEqual(t1.mineState);
    });
});
