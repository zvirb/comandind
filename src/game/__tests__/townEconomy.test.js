/**
 * @jest-environment node
 */
import { World } from "../../ecs/World.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { createMatchState } from "../matchState.js";
import { placeNeutralTowns } from "../neutralTowns.js";
import { createCivilianSide } from "../civilianSide.js";
import {
    TOWN_BUILDING_COST,
    canTownAfford,
    dispatchTownCart,
    quoteTownTrade,
    robTownCart,
    spendTownStock,
    stepTownCarts,
    stepTownEconomy,
    tradeWithTown
} from "../townEconomy.js";

function makeEconMatch(seed = 12) {
    const match = createMatchState({ factions: ["factionA", "factionB"], startingResources: { steel: 100, food: 100 } });
    const towns = placeNeutralTowns({
        width: 128,
        height: 128,
        startPositions: [{ x: 24, y: 64 }, { x: 104, y: 64 }],
        seed
    });
    match.neutralTowns = towns;
    match.civilianSide = createCivilianSide({ towns, seed });
    return match;
}

describe("TW20 what towns live on: stock, work, carts and trade", () => {
    test("no free buildings and a peaceful town earns enough for 4..8 buildings in an hour", () => {
        const match = makeEconMatch(1);
        const t = match.neutralTowns[0];
        const m = match.civilianSide.mayors[t.id];
        m.purse = 0;
        expect(canTownAfford(m, { purse: TOWN_BUILDING_COST })).toBe(false);
        expect(spendTownStock(m, { purse: TOWN_BUILDING_COST })).toBe(false);

        stepTownEconomy(match, 3600);
        const buildingsAffordable = m.purse / TOWN_BUILDING_COST;
        expect(buildingsAffordable).toBeGreaterThanOrEqual(4);
        expect(buildingsAffordable).toBeLessThanOrEqual(8);
    });

    test("inter-town carts deliver cargo on arrival and robbery steals cargo while lowering global trust", () => {
        const match = makeEconMatch(2);
        const [a, b] = match.neutralTowns;
        const mA = match.civilianSide.mayors[a.id];
        const mB = match.civilianSide.mayors[b.id];
        mA.stock.food = 50;
        const bFoodBefore = mB.stock.food;

        const cart = dispatchTownCart(match, a.id, b.id, { food: 15 });
        expect(cart).not.toBeNull();
        expect(mA.stock.food).toBe(35);
        stepTownCarts(match, 60);
        expect(mB.stock.food).toBe(bFoodBefore + 15);
        expect(match.townCarts).toHaveLength(0);

        const cart2 = dispatchTownCart(match, a.id, b.id, { steel: 5 });
        const rob = robTownCart(match, cart2.id, "factionB");
        expect(rob.ok).toBe(true);
        expect(rob.stolen.steel).toBe(5);
        expect(a.trust.factionB).toBeLessThan(0);
    });

    test("dynamic market prices, distrust refusal, empty stock, and 10% side-income cap", () => {
        const match = makeEconMatch(3);
        const t = match.neutralTowns[0];
        const m = match.civilianSide.mayors[t.id];
        m.stock.food = 10; // scarce
        const scarce = quoteTownTrade(t, m, "steel", 10, "food", { viewerSide: "factionA" });
        m.stock.food = 80; // abundant
        const abundant = quoteTownTrade(t, m, "steel", 10, "food", { viewerSide: "factionA" });
        expect(abundant.rate).toBeGreaterThan(scarce.rate);

        // Empty stock
        m.stock.food = 0;
        expect(quoteTownTrade(t, m, "steel", 10, "food", { viewerSide: "factionA" }).reason).toBe("empty_stock");

        // Distrust refusal
        m.stock.food = 60;
        t.trust.factionB = -25;
        expect(quoteTownTrade(t, m, "steel", 10, "food", { viewerSide: "factionB" }).reason).toBe("distrusted");

        // Trade <= 10% cap
        const ok = tradeWithTown(match, t.id, "factionA", "steel", 10, "food", { sideTotalIncome: 100 });
        expect(ok.ok).toBe(true);
        const blocked = tradeWithTown(match, t.id, "factionA", "steel", 10, "food", { sideTotalIncome: 100 });
        expect(blocked.reason).toBe("trade_cap_reached");
    });

    test("save/load preserves active town carts and mayor stock", () => {
        const match = makeEconMatch(4);
        const [a, b] = match.neutralTowns;
        dispatchTownCart(match, a.id, b.id, { timber: 5 });
        const saved = serializeMatch({ world: new World(), match, seed: 4 });
        const loaded = deserializeMatch(saved, { world: new World() });
        expect(loaded.match.townCarts).toEqual(match.townCarts);
        expect(loaded.match.civilianSide.mayors[a.id].stock).toEqual(match.civilianSide.mayors[a.id].stock);
    });
});
