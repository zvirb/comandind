/** Every base has its own stock, and the total always is what they hold together. */

import { addFactionResource, burnFactionDiesel, canFactionAfford, createMatchState, spendFactionResources } from "../matchState.js";
import { atBase, baseAt, basesOf, deliverAt, updateBases } from "../baseStocks.js";
import { planFlow } from "../lineOrders.js";

const F = "factionA";
const near = { id: 1, x: 0, y: 0 };
const far = { id: 2, x: 5000, y: 0 };
const make = (startingResources = { steel: 10 }) => createMatchState({ startingResources });
const steel = (match) => basesOf(match, F).map(({ goods }) => goods.steel);

test("goods wait for the first base, and later deliveries stay where they are brought", () => {
    const match = make();
    expect(updateBases(match, F, [], 960)).toEqual([]);
    updateBases(match, F, [near], 960);
    expect(steel(match)).toEqual([10]);
    updateBases(match, F, [near, far], 960);
    deliverAt(match, F, 4900, 0, "steel", 7);
    expect(steel(match)).toEqual([10, 7]);
    expect(match.resources[F].steel).toBe(17);
    expect(baseAt(match, F, 2500, 9000, 960)).toBeNull();
});

test("a base spends only its own goods, and smog from burnt fuel reaches the match", () => {
    const match = make({ steel: 10, diesel: 20 });
    updateBases(match, F, [near, far], 960);
    const [first, second] = basesOf(match, F);
    expect(atBase(match, F, second, (stock) => canFactionAfford(stock, F, { steel: 5 }))).toBe(false);
    expect(atBase(match, F, first, (stock) => spendFactionResources(stock, F, { steel: 4 }))).toBe(true);
    expect(match.resources[F].steel).toBe(6);
    atBase(match, F, first, (stock) => burnFactionDiesel(stock, F));
    expect(match.pollution).toBeGreaterThan(0);
    expect(first.goods.diesel).toBe(match.resources[F].diesel);
});

test("bases that grow together share, a destroyed one takes its goods with it, the last one keeps them", () => {
    const match = make();
    updateBases(match, F, [near, far], 960);
    deliverAt(match, F, 5000, 0, "steel", 7);
    const bridge = [near, { id: 3, x: 900, y: 0 }];
    updateBases(match, F, [...bridge, far], 960);
    expect(steel(match)).toEqual([10, 7]);
    updateBases(match, F, bridge, 960, new Set([2]));
    expect(match.resources[F].steel).toBe(10);
    updateBases(match, F, [], 960, new Set([1, 3]));
    expect(match.resources[F].steel).toBe(10);
    updateBases(match, F, [far], 960);
    expect(steel(match)).toEqual([10]);
});

test("a base that is packed up hands its goods on, and a change of the total alone lands in the oldest base", () => {
    const match = make();
    updateBases(match, F, [near, far], 960);
    deliverAt(match, F, 5000, 0, "steel", 7);
    addFactionResource(match, F, "steel", 5);
    updateBases(match, F, [near, far], 960);
    expect(steel(match)).toEqual([15, 7]);
    addFactionResource(match, F, "steel", -18);
    updateBases(match, F, [near, far], 960);
    expect(steel(match)).toEqual([0, 4]);
    updateBases(match, F, [near], 960);
    expect(steel(match)).toEqual([4]);
});

test("a line first brings what is missing, then evens out, and follows the player's order", () => {
    const none = { a: 0, b: 0 };
    expect(planFlow({ a: 20, b: 2 }, { a: 0, b: 8 })).toEqual({ amount: 6, urgent: true });
    expect(planFlow({ a: 5, b: 30 }, { a: 9, b: 0 })).toEqual({ amount: -4, urgent: true });
    expect(planFlow({ a: 20, b: 2 }, none)).toEqual({ amount: 9, urgent: false });
    expect(planFlow({ a: 20, b: 2 }, { a: 18, b: 0 }).amount).toBe(0);
    expect(planFlow({ a: 2, b: 20 }, none, "forward").amount).toBe(2);
    expect(planFlow({ a: 2, b: 20 }, none, "back").amount).toBe(-20);
    expect(planFlow({ a: 20, b: 2 }, { a: 0, b: 8 }, "off").amount).toBe(0);
});
