/**
 * @jest-environment node
 *
 * U55: damaged ones drop back and healthy ones step up, with the real units and weapons.
 */
import fs from "node:fs";
import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, UnitComponent } from "../../Component.js";
import { RepairSystem } from "../../combat/RepairSystem.js";
import { aliveOf, at, field, lossOf, realData, rollOf, T } from "../../../dev/teamFight.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { healthShare } from "../TakeTurns.js";

const [A, B] = ["factionA", "factionB"];
const on = { acts: [], swaps: [A] };
const many = (count, type) => Array(count).fill(type);
const unitOf = (entity) => entity.getComponent(UnitComponent);
const tiles = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;
const hurt = (entity, share) => (entity.getComponent(HealthComponent).currentHealth = entity.getComponent(HealthComponent).maxHealth * share);
const turnsOf = (units) => units.map((entity) => unitOf(entity).teamTurn);
/** An enemy that can't be beaten, stays where it is and never shoots, so that the turns can be looked at in peace. */
const quiet = (entity) => {
    Object.assign(entity.getComponent(HealthComponent), { maxHealth: 1e9, currentHealth: 1e9 });
    entity.getComponent(CommandComponent).stance = "hold_fire";
    return entity;
};
/** Three tanks in front at x 16, three behind them at x 13, and a tank of the enemy at x 22. */
function rows({ type = "main-tank", foe = "main-tank", setup = {}, count = 3 } = {}) {
    const g = field({ ...on, ...setup });
    const front = many(count, type).map((kind, i) => g.unit(kind, 16, 11 + i * 2));
    const back = many(count, type).map((kind, i) => g.unit(kind, 13, 11 + i * 2));
    g.team([...front, ...back]);
    return { g, front, back, enemy: quiet(g.unit(foe, 22, 13, B)) };
}

describe("changing places", () => {
    test("a damaged tank goes behind a healthy one, which comes up first, and it shoots on", () => {
        const { g, front, back, enemy } = rows();
        hurt(front[1], 0.35);
        let wentWhen = null;
        const start = at(front[1]).x;
        g.run(12, () => {
            if (wentWhen === null && at(front[1]).x < start - 8) wentWhen = Math.min(...back.map((tank) => tiles(tank, enemy))) - tiles(front[1], enemy);
        });
        expect(wentWhen).toBeLessThan(1.8); // right behind it by then
        expect(tiles(front[1], enemy)).toBeGreaterThan(8);
        expect(Math.min(...back.map((tank) => tiles(tank, enemy)))).toBeLessThan(6.6);
        expect(turnsOf(front)).toEqual([null, "back", null]);
        expect(front[1].getComponent(CombatComponent).target?.id ?? enemy.id).toBe(enemy.id);
    });

    test.each([["at 45% it stays", 0.45, 1], ["nobody behind is 25 points better", 0.35, 0.55]])("%s", (_, own, others) => {
        const { g, front, back } = rows();
        hurt(front[1], own);
        back.forEach((tank) => hurt(tank, others));
        g.run(6);
        expect(turnsOf([...front, ...back])).toEqual(Array(6).fill(null));
    });

    test("never more than a third at once", () => {
        const { g, front, back } = rows();
        front.forEach((tank) => hurt(tank, 0.3));
        let most = 0;
        g.run(25, () => {
            const leaving = [...front, ...back].filter((tank) => ["wait", "back"].includes(unitOf(tank).teamTurn) && (unitOf(tank).teamTurn === "wait" || tank.getComponent(MovementComponent).isMoving));
            most = Math.max(most, leaving.length);
        });
        expect(most).toBeLessThanOrEqual(2);
        expect(turnsOf(front)).toEqual(["back", "back", "back"]);
    });

    test("on a way too narrow to pass nobody tries", () => {
        const lane = Array.from({ length: 30 }, (_, y) => (y === 12 ? "." : "#").repeat(50));
        const g = field({ ...on, rows: lane });
        const tanks = [16, 13, 10].map((x) => g.unit("main-tank", x, 12));
        g.team(tanks);
        quiet(g.unit("main-tank", 22, 12, B));
        hurt(tanks[0], 0.35);
        g.run(6);
        expect(turnsOf(tanks)).toEqual([null, null, null]);
    });

    test("who holds position stays, and the player's order ends it at once", () => {
        const { g, front, back } = rows();
        front[1].getComponent(CommandComponent).stance = "hold";
        hurt(front[1], 0.35);
        g.run(5);
        expect(turnsOf(front)).toEqual([null, null, null]);
        front[1].getComponent(CommandComponent).stance = "aggressive";
        g.run(2);
        expect(unitOf(front[1]).teamTurn).not.toBeNull();
        g.order("move", [...front, ...back], { x: 6 * T, y: 24 * T });
        g.run(2 / 15);
        expect(turnsOf([...front, ...back])).toEqual(Array(6).fill(null));
        expect(front.every((tank) => unitOf(tank).teamStep === null)).toBe(true);
    });
});

describe("nearly lost", () => {
    test("below 20% it goes out of reach and stays there", () => {
        const { g, front, enemy } = rows();
        hurt(front[1], 0.15);
        g.run(14);
        expect(tiles(front[1], enemy)).toBeGreaterThan(9);
        expect(unitOf(front[1]).teamTurn).toBe("out");
    });

    test("but not when the enemy that they were sent against is almost beaten", () => {
        const { g, front, enemy } = rows();
        hurt(front[1], 0.15);
        hurt(enemy, 0.2);
        front.forEach((tank) => Object.assign(tank.getComponent(CommandComponent), { currentCommand: "attack", commandTarget: { targetId: enemy.id } }));
        g.run(4);
        expect(unitOf(front[1]).teamTurn).toBeNull();
    });

    const withRepair = (x, off = []) => {
        const made = rows();
        const { g, front } = made;
        g.world.addSystem(new RepairSystem(g.world, { match: g.match, rules: realData().rules.repair, tileSize: T }));
        for (const goods of [g.match.resources?.[A]].filter(Boolean)) Object.assign(goods, { steel: 1000, concrete: 1000, copper: 1000, plastics: 1000 });
        for (const base of g.match.bases?.[A] ?? []) Object.assign(base.goods, { steel: 1000, concrete: 1000, copper: 1000, plastics: 1000 });
        const helper = g.unit("recovery-tank", x, 13);
        for (const behaviour of off) g.order("team", [], { action: "behaviour", teamId: unitOf(front[0]).teamId, behaviour, enabled: false });
        g.run(1);
        hurt(front[1], 0.15);
        return { ...made, helper };
    };

    test("a repair vehicle near mends it, and it comes back into the fight", () => {
        const { g, front, enemy, helper } = withRepair(6);
        let nearest = Infinity;
        g.run(60, () => {
            nearest = Math.min(nearest, tiles(front[1], helper));
            return healthShare(front[1]) >= 0.8 && unitOf(front[1]).teamTurn === null;
        });
        expect(nearest).toBeLessThan(2.5);
        expect(healthShare(front[1])).toBeGreaterThanOrEqual(0.8);
        expect(tiles(front[1], enemy)).toBeLessThan(10);
    });

    test("without materials it doesn't wait for ever", () => {
        const { g, front, enemy } = withRepair(6);
        for (const goods of [g.match.resources[A], ...(g.match.bases?.[A] ?? []).map((base) => base.goods)]) Object.assign(goods, { steel: 0, concrete: 0, copper: 0, plastics: 0 });
        g.run(15);
        g.world.removeEntity(enemy);
        g.run(10);
        expect(unitOf(front[1]).teamTurn).toBe("out");
        g.run(35);
        expect(unitOf(front[1]).teamTurn).toBeNull();
        expect(at(front[1]).x / T).toBeGreaterThan(11);
    });

    test.each([["far away", -1, []], ["switched off", 6, ["repair"]]])("a repair vehicle %s: it only goes out of reach", (_, x, off) => {
        const { g, front, helper } = x < 0 ? withRepair(6) : withRepair(x, off);
        if (x < 0) g.change.rules = { ...g.change.rules, repairTiles: 5 };
        g.run(15);
        expect(unitOf(front[1]).teamTurn).toBe("out");
        expect(at(front[1]).x / T).toBeLessThan(14);
        expect(tiles(front[1], helper)).toBeGreaterThan(2.5);
    });

    test("soldiers only with a doctor near", () => {
        for (const isNear of [true, false]) {
            const { g, front } = rows({ type: "rifle", foe: "lmg-gunner" });
            const doctor = isNear ? g.unit("un-doctor", 9, 13) : null;
            hurt(front[1], 0.15);
            g.run(10);
            expect(unitOf(front[1]).teamTurn).toBe(isNear ? "out" : null);
            if (doctor) expect(tiles(front[1], doctor)).toBeLessThan(1.9);
        }
    });
});

test("the same fight is the same again, and nothing of it is left afterwards", () => {
    const play = () => {
        const g = field(on);
        const units = many(8, "main-tank").map((type, i) => g.unit(type, 14 - (i % 2) * 3, 11 + Math.floor(i / 2) * 2));
        const foes = many(4, "main-tank").map((type, i) => g.unit(type, 24, 10 + i * 2, B));
        const [own, other] = [rollOf(units), rollOf(foes)];
        g.team(units);
        g.order("attack", foes, { x: 13 * T, y: 13 * T }, B);
        const hashes = [];
        g.run(60, (tick) => { if (tick % 15 === 0) hashes.push(hashSimState(g.world)); return aliveOf(g.world, other).length === 0; });
        g.run(20);
        return { hashes, left: aliveOf(g.world, own) };
    };
    const { hashes, left } = play();
    expect(left.length).toBeGreaterThan(0);
    for (const entity of left) expect(unitOf(entity)).toMatchObject({ teamTurn: null, teamStep: null });
    expect(play().hashes).toEqual(hashes);
});

test("in 20 staged fights more tanks survive, and the enemy loses as much", () => {
    const fight = (kinds, seed, swaps) => {
        const g = field({ seed, acts: [A], turns: [A], swaps });
        const place = (list, x, side, direction) => list.map((type, i) => g.unit(type, x + direction * (i % 2) * 2.5, 9 + Math.floor(i / 2) * 2.2, side));
        const [a, b] = [place(many(8, "main-tank"), 15, A, -1), place(kinds, 31, B, 1)];
        const [rollA, rollB] = [rollOf(a), rollOf(b)];
        g.team(a);
        g.order("attack", b, { x: 14 * T, y: 13 * T }, B);
        if (seed % 2) g.order("attack", a, { x: 31 * T, y: 13 * T });
        g.run(90, () => aliveOf(g.world, rollA).length === 0 || aliveOf(g.world, rollB).length === 0);
        return [aliveOf(g.world, rollA).length, aliveOf(g.world, rollB).length === 0 ? 1 : 0, lossOf(g.world, rollB)];
    };
    const foes = [many(7, "main-tank"), many(12, "rocket"), [...many(4, "main-tank"), ...many(5, "rocket")], [...many(3, "heavy-gun-tank")]];
    const seeds = Number(process.env.SEEDS ?? 5);
    const table = foes.map((kinds) => {
        const sum = [0, 0, 0, 0, 0, 0];
        for (let seed = 1; seed <= seeds; seed++) [[A], []].forEach((swaps, i) => fight(kinds, seed, swaps).forEach((value, k) => (sum[i * 3 + k] += value / seeds)));
        return [kinds.length + kinds[0], ...sum.map((value, k) => (k % 3 < 2 ? Math.round(value * 10) / 10 : Math.round(value)))];
    });
    if (process.env.TABLE) fs.writeFileSync(process.env.TABLE, JSON.stringify(table));
    const total = (i) => table.reduce((sum, row) => sum + row[i], 0);
    expect(total(1)).toBeGreaterThan(total(4));
    expect(total(2)).toBeGreaterThanOrEqual(total(5)); // as many fights won
    expect(total(3)).toBeGreaterThan(total(6) * 0.95);
}, 60000);
