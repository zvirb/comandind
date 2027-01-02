/** How long a depot across the water lasts, read from what goes missing (UI88). */
import { SupplyUse } from "../seaSupplyHud.js";

const MINUTE = 60000;

test("the rate is what has gone in the last minutes, and a delivery doesn't hide it", () => {
    const use = new SupplyUse();
    use.look(1, { diesel: 30 }, 0);
    expect(use.look(1, { diesel: 24 }, MINUTE).diesel).toBeCloseTo(6);
    expect(use.look(1, { diesel: 48 }, MINUTE + 5000).diesel).toBeGreaterThan(5);
    expect(use.look(1, { diesel: 48 }, 10 * MINUTE).diesel).toBeUndefined();
});

test("what has run out keeps its rate, so that empty isn't the same as unused", () => {
    const use = new SupplyUse();
    use.look(1, { food: 4 }, 0);
    use.look(1, { food: 0 }, MINUTE);
    expect(use.look(1, { food: 0 }, 20 * MINUTE).food).toBeCloseTo(4);
    use.forget(() => false);
    expect(use.look(1, { food: 0 }, 21 * MINUTE)).toEqual({});
});
