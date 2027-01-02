/** Hurt units get behind the others and are mended between attacks (AI60). */

import { RepairQueue, coverPlace, refugePlace } from "../recovery.js";
import { evaluateUnitRetreat } from "../UnitMicroController.js";

const TILE = 48;
const at = (id, tx, ty = 20, extra = {}) => ({ id, x: tx * TILE, y: ty * TILE, ...extra });
const openMap = { tileSize: TILE, isPassable: () => true };

describe("cover for a wounded unit", () => {
    const hurt = at(1, 30);
    const comrades = [at(2, 28), at(3, 28, 21), at(4, 28, 19)];
    const enemyUnits = [at(90, 35)];
    const known = (extra = {}) => ({ units: [hurt, ...comrades], enemyUnits, wounded: new Set(), tileMap: openMap, ...extra });

    test("it goes behind its comrades, away from the enemy", () => {
        const place = coverPlace(hurt, known());
        expect(place.x).toBeLessThan(comrades[0].x - 2 * TILE);
        expect(Math.abs(place.y - hurt.y)).toBeLessThanOrEqual(2 * TILE);
    });

    test("there is none with a single comrade, among the wounded, far from everyone or where nobody can stand", () => {
        expect(coverPlace(hurt, known({ units: [hurt, comrades[0]] }))).toBeNull();
        expect(coverPlace(hurt, known({ wounded: new Set([2, 3]) }))).toBeNull();
        expect(coverPlace(at(1, 80), known())).toBeNull();
        expect(coverPlace(hurt, known({ tileMap: { tileSize: TILE, isPassable: () => false } }))).toBeNull();
    });

    test("behind its comrades it stays until it is well again or the enemy is gone, and doesn't run on", () => {
        const unit = at(1, 30, 20, { health: 20, maxHealth: 100, range: 240 });
        const enemy = at(90, 33, 20, { range: 240, damage: 30, canAttack: true });
        const options = { retreatPoint: { x: unit.x, y: unit.y }, wasRetreating: true };
        expect(evaluateUnitRetreat(unit, [enemy], { ...options, isCovered: true })).toMatchObject({ shouldRetreat: true, destination: options.retreatPoint });
        expect(evaluateUnitRetreat({ ...unit, health: 100 }, [enemy], { ...options, isCovered: true }).shouldRetreat).toBe(false);
        expect(evaluateUnitRetreat(unit, [], { ...options, isCovered: true }).shouldRetreat).toBe(false);
    });
});

test("the wounded at home gather behind the headquarters, nearer where the land ends", () => {
    const [headquarters, rally] = [at(1, 20), at(2, 30)];
    expect(refugePlace(headquarters, rally, openMap)).toEqual({ x: 13 * TILE, y: 20 * TILE });
    const shore = { tileSize: TILE, isPassable: (tx) => tx >= 15 };
    expect(refugePlace(headquarters, rally, shore)).toEqual({ x: 15 * TILE, y: 20 * TILE });
});

describe("the repair queue", () => {
    const bay = { id: 50, x: 0, y: 0 };
    const tank = (id, health, extra = {}) => ({ id, health, maxHealth: 100, movementClass: "tracked", ...extra });
    const step = (queue, units, simTimeMs = 0, extra = {}) => queue.update({ units, bay, mayGo: () => true, simTimeMs, ...extra });

    test("sends the worst hurt vehicles first, four at a time, and no soldiers", () => {
        const units = [tank(1, 60), tank(2, 30), tank(3, 50), tank(4, 40), tank(5, 65), tank(6, 90), tank(7, 10, { movementClass: "infantry" })];
        const queue = new RepairQueue();
        expect(step(queue, units).sent).toEqual([2, 4, 3, 1]);
        expect(step(queue, units, 1000)).toEqual({ sent: [], away: new Set([2, 4, 3, 1]) });
        units[1] = tank(2, 97);
        expect(step(queue, units, 2000)).toEqual({ sent: [5], away: new Set([4, 3, 1, 5]) });
    });

    test("one that isn't mended in time fights on and tries again later", () => {
        const queue = new RepairQueue();
        const units = [tank(1, 30)];
        step(queue, units);
        expect(step(queue, units, 100000)).toEqual({ sent: [], away: new Set() });
        expect(step(queue, units, 210000).sent).toEqual([1]);
    });

    test("nobody goes without a bay, or when needed elsewhere", () => {
        expect(step(new RepairQueue(), [tank(1, 30)], 0, { bay: undefined }).sent).toEqual([]);
        expect(step(new RepairQueue(), [tank(1, 30), tank(2, 30)], 0, { mayGo: (id) => id === 2 }).sent).toEqual([2]);
    });
});
