/**
 * @jest-environment node
 *
 * U53: whoever stands an attack best goes in front, with the real units and weapons.
 */
import fs from "node:fs";
import { AIComponent, CommandComponent, HealthComponent, MovementComponent, UnitComponent } from "../../Component.js";
import { aliveOf, at, field, lossOf, rollOf, T } from "../../../dev/teamFight.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { shieldedShare, standsBefore } from "../ShieldEachOther.js";

const B = "factionB";
const kind = (entity) => entity.getComponent(UnitComponent).unitType;
const many = (count, type) => Array(count).fill(type);
const tiles = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;
/** Somebody who can't be beaten and does no harm, so that places can be looked at in peace. */
const harmless = (entity) => {
    Object.assign(entity.getComponent(HealthComponent), { maxHealth: 1e9, currentHealth: 1e9 });
    entity.getComponent(CommandComponent).stance = "hold";
    return entity;
};
const unhurt = (...units) => units.forEach((entity) => Object.assign(entity.getComponent(HealthComponent), { maxHealth: 1e7, currentHealth: 1e7 }));
const isBehind = (soldier, tanks, enemy) => tanks.some((tank) => standsBefore(tank, at(enemy), soldier, { tileSize: T }));

describe("who goes in front of whom", () => {
    test.each([["machine guns", "lmg-gunner"], ["flames", "flame-tank"]])("%s: soldiers stand behind the tanks", (_, foe) => {
        const g = field();
        const tanks = [g.unit("main-tank", 11, 12), g.unit("main-tank", 11, 16)];
        const soldiers = [g.unit("rifle", 12, 12), g.unit("rifle", 12, 14), g.unit("rifle", 12, 16)];
        g.team([...tanks, ...soldiers]);
        unhurt(...tanks, ...soldiers);
        const enemy = harmless(g.unit(foe, 18, 14, B));
        soldiers.forEach((entity) => (entity.getComponent(CommandComponent).stance = "return_fire"));
        g.run(14);
        expect(soldiers.map((soldier) => isBehind(soldier, tanks, enemy))).toEqual([true, true, true]);
        for (const [entity, x, y] of [[soldiers[0], 12, 12], [soldiers[1], 12, 14], [soldiers[2], 12, 16], [tanks[0], 11, 12], [tanks[1], 11, 16]]) {
            expect(Math.hypot(at(entity).x / T - x - 0.5, at(entity).y / T - y - 0.5)).toBeLessThan(3.5);
        }
    });

    test("an anti-tank team: the soldiers are ahead of the tanks", () => {
        const g = field();
        const tanks = [g.unit("main-tank", 13, 12), g.unit("main-tank", 13, 16)];
        const soldiers = many(4, "rifle").map((type, i) => g.unit(type, 10, 11 + i * 2));
        g.team([...tanks, ...soldiers]);
        unhurt(...tanks, ...soldiers);
        const enemy = harmless(g.unit("rocket", 18, 14, B));
        g.run(6);
        expect(Math.max(...soldiers.map((unit) => tiles(unit, enemy)))).toBeLessThan(Math.max(...tanks.map((unit) => tiles(unit, enemy))) + 1);
        expect(g.teamwork.actionOf(tanks[0])).toBe("shield");
    });

    test("tanks: engineers, trucks and guns stand behind, while soldiers fight on", () => {
        const g = field();
        const tanks = [g.unit("main-tank", 12, 12), g.unit("main-tank", 12, 16)];
        const soft = [g.unit("engineer", 13, 12), g.unit("aa", 13, 16)];
        const rocket = g.unit("rocket", 12, 14);
        g.team([...tanks, ...soft, rocket]);
        unhurt(...tanks, ...soft, rocket);
        const enemy = harmless(g.unit("main-tank", 20, 14, B));
        let stepped = false;
        g.run(14, () => { stepped ||= Boolean(rocket.getComponent(UnitComponent).teamStep); });
        expect(soft.map((unit) => isBehind(unit, tanks, enemy))).toEqual([true, true]);
        expect(stepped).toBe(false);
    });

    test("mortars: nobody hides, they stand apart", () => {
        const g = field();
        const units = many(5, "rifle").map((type, i) => g.unit(type, 10 + (i % 2), 13 + Math.floor(i / 2)));
        g.team(units);
        unhurt(...units);
        units.forEach((entity) => (entity.getComponent(CommandComponent).stance = "return_fire"));
        harmless(g.unit("mortar-gunner", 20, 14, B));
        g.run(8);
        const gaps = units.flatMap((a, i) => units.slice(i + 1).map((b) => tiles(a, b)));
        expect(Math.min(...gaps)).toBeGreaterThan(1.4);
        expect(units.every((entity) => entity.getComponent(UnitComponent).shieldedBy === null)).toBe(true);
    });

    test("of mixed enemies the one that does most harm counts", () => {
        const g = field();
        const units = [g.unit("main-tank", 10, 12), g.unit("main-tank", 10, 14), ...many(2, "rifle").map((type, i) => g.unit(type, 10, 16 + i))];
        g.team(units);
        const [rocket, ...guns] = ["rocket", ...many(5, "lmg-gunner")].map((type, i) => g.unit(type, 18, 10 + i * 2, B));
        const look = () => g.shield.look({ side: "factionA", members: units, movers: units, world: g.world });
        g.run(1 / 15);
        expect(kind(look().worst)).toBe("rocket"); // one rocket costs more than one machine gun
        rocket.getComponent(HealthComponent).takeDamage(1e9);
        rocket.active = false;
        g.world.tick++; // they look at everybody once a step
        expect(guns).toContain(look().worst);
        expect(look().front.map(kind)).toEqual(["main-tank", "main-tank"]);
    });

    test("no tank, no soldier or no team: nothing to do", () => {
        for (const types of [many(4, "rifle"), many(4, "main-tank")]) {
            const g = field();
            const units = types.map((type, i) => g.unit(type, 10, 11 + i * 2));
            g.team(units);
            g.unit("lmg-gunner", 17, 14, B);
            g.run(4);
            expect(g.teamwork.actionOf(units[0])).toBeNull();
        }
        const g = field();
        const units = ["main-tank", "rifle", "rifle"].map((type, i) => g.unit(type, 10, 11 + i * 2));
        g.unit("lmg-gunner", 17, 14, B);
        g.run(4, () => { expect(units.some((entity) => entity.active && entity.getComponent(UnitComponent).teamStep)).toBe(false); });
    });

    test("an enemy from the side: they turn the line to it, once in ten seconds at most", () => {
        const g = field({ height: 40 });
        const tanks = [g.unit("main-tank", 20, 19), g.unit("main-tank", 22, 19)];
        const soldiers = [g.unit("rifle", 20, 21), g.unit("rifle", 22, 21)];
        g.team([...tanks, ...soldiers]);
        unhurt(...tanks, ...soldiers);
        soldiers.forEach((entity) => (entity.getComponent(CommandComponent).stance = "return_fire"));
        const enemy = harmless(g.unit("lmg-gunner", 21, 28, B)); // below them, where the soldiers are
        let begun = 0;
        let before = new Map();
        g.run(40, () => {
            for (const entity of [...tanks, ...soldiers]) {
                const { teamStep } = entity.getComponent(UnitComponent);
                const place = teamStep ? `${Math.round(teamStep.x)},${Math.round(teamStep.y)}` : null;
                if (place && place !== before.get(entity)) begun++;
                if (place) before.set(entity, place);
            }
        });
        expect(soldiers.map((soldier) => isBehind(soldier, tanks, enemy))).toEqual([true, true]);
        expect(begun).toBeLessThanOrEqual(8); // nobody dances
    });

    test("in a narrow street nobody walks through a wall", () => {
        const wall = "#".repeat(50);
        const street = ".".repeat(50);
        const g = field({ rows: [...many(12, wall), street, street, street, ...many(12, wall)] });
        const units = [g.unit("main-tank", 10, 13), g.unit("rifle", 12, 12), g.unit("rifle", 12, 14), g.unit("rifle", 13, 13)];
        g.team(units);
        unhurt(...units);
        harmless(g.unit("lmg-gunner", 18, 13, B));
        g.run(12, () => { for (const entity of units) expect(Math.abs(at(entity).y / T - 13.5)).toBeLessThan(1.6); });
        expect(g.teamwork.actionOf(units[0])).toBe("shield");
    });
});

describe("orders and cover", () => {
    test("on the way the soldiers let the tanks go ahead, and arrive where they were sent", () => {
        const g = field();
        const tank = g.unit("main-tank", 6, 14);
        const soldiers = [g.unit("rifle", 8, 13), g.unit("rifle", 8, 15)];
        g.team([tank, ...soldiers]);
        unhurt(tank, ...soldiers);
        harmless(g.unit("lmg-gunner", 26, 20, B));
        g.order("move", [tank, ...soldiers], { x: 30 * T, y: 14 * T });
        let held = 0;
        g.run(50, () => { if (soldiers.some((entity) => entity.getComponent(MovementComponent).teamCap !== null)) held++; });
        expect(held).toBeGreaterThan(0);
        for (const entity of [tank, ...soldiers]) {
            expect(at(entity).x / T).toBeGreaterThan(27);
            expect(entity.getComponent(MovementComponent).teamCap).toBeNull();
        }
    });

    test("whoever was sent against somebody goes there, and hold position stays", () => {
        const g = field();
        const units = [g.unit("main-tank", 10, 13), g.unit("rifle", 11, 13), g.unit("rifle", 11, 15)];
        g.team(units);
        unhurt(...units);
        const enemy = harmless(g.unit("lmg-gunner", 18, 14, B));
        g.order("stance", [units[2]], { stance: "hold" });
        g.order("attack", [units[1]], { targetId: enemy.id });
        g.run(14);
        expect(tiles(units[1], enemy)).toBeLessThan(5);
        expect(at(units[2])).toMatchObject({ x: 11.5 * T, y: 15.5 * T });
    });

    test("half a flat shot arrives behind a vehicle of the team, all of it beside one, behind a smaller one or with an arc", () => {
        const g = field();
        const [tank, soldier, other] = [g.unit("main-tank", 12, 10), g.unit("rifle", 10, 10), g.unit("main-tank", 9, 10)];
        const shot = { startX: 20 * T, startY: 10.5 * T, trajectory: "direct" };
        expect(shieldedShare(g.world, shot, soldier, T)).toBe(1); // no team shields it
        soldier.getComponent(UnitComponent).shieldedBy = [tank.id];
        expect(shieldedShare(g.world, shot, soldier, T)).toBe(0.5);
        expect(shieldedShare(g.world, { ...shot, trajectory: "ballistic" }, soldier, T)).toBe(1);
        expect(shieldedShare(g.world, { ...shot, startX: 10.5 * T, startY: 20 * T }, soldier, T)).toBe(1); // from the side
        expect(shieldedShare(g.world, { ...shot, startX: 1 * T }, soldier, T)).toBe(1); // from behind
        soldier.getComponent(UnitComponent).shieldedBy = [other.id]; // stands behind it
        expect(shieldedShare(g.world, shot, soldier, T)).toBe(1);
        expect(standsBefore(soldier, { x: 20 * T, y: 10.5 * T }, other)).toBe(false); // a soldier stops nothing for a tank
        tank.active = false;
        soldier.getComponent(UnitComponent).shieldedBy = [tank.id];
        expect(shieldedShare(g.world, shot, soldier, T)).toBe(1);
    });

    test("afterwards nothing of it is left, and the same fight is the same again", () => {
        const play = () => {
            const g = field({ seed: 5 });
            const units = ["main-tank", "main-tank", "rifle", "rifle", "rifle"].map((type, i) => g.unit(type, 10 + (i % 2), 11 + i * 1.5));
            const foes = many(4, "lmg-gunner").map((type, i) => g.unit(type, 24, 11 + i * 2, B));
            const [own, other] = [rollOf(units), rollOf(foes)];
            g.team(units);
            g.order("attack", foes, { x: 10 * T, y: 14 * T }, B);
            const hashes = [];
            g.run(60, (tick) => { if (tick % 15 === 0) hashes.push(hashSimState(g.world)); });
            return { g, hashes, left: aliveOf(g.world, own), foes: aliveOf(g.world, other) };
        };
        const { hashes, left, foes } = play();
        expect(foes).toEqual([]);
        expect(left.length).toBeGreaterThanOrEqual(2);
        for (const entity of left) {
            expect(entity.getComponent(UnitComponent)).toMatchObject({ teamStep: null, shieldedBy: null });
            expect(entity.getComponent(MovementComponent).teamCap).toBeNull();
            expect(entity.hasComponent(AIComponent)).toBe(true);
        }
        expect(play().hashes).toEqual(hashes);
    });
});

test("in 40 staged fights of equal cost a team that does it loses clearly less", () => {
    const own = ["main-tank", "main-tank", ...many(4, "rifle")]; // 2,200 in steel
    const foes = {
        "machine guns": many(10, "lmg-gunner"), "scout cars": many(6, "scout"), "flamethrowers": many(7, "crystal-burner"), "anti-tank teams": many(9, "rocket"),
        "mixed": [...many(4, "lmg-gunner"), "main-tank", ...many(4, "rifle")]
    };
    const fight = (foe, seed, acts) => {
        const g = field({ seed, acts });
        const place = (list, x, side, direction) => list.map((type, i) => {
            const k = (i * 5 + seed) % list.length;
            return g.unit(type, x + direction * Math.floor(k / 4) * 1.5, 10 + (k % 4) * 2, side);
        });
        const [a, b] = [place(own, 14, "factionA", -1), place(foe, 32, B, 1)];
        const [rollA, rollB] = [rollOf(a), rollOf(b)];
        g.team(a);
        g.team(b, B);
        g.order("attack", a, { x: 32 * T, y: 13 * T });
        if (seed % 2) g.order("attack", b, { x: 14 * T, y: 13 * T }, B); // they meet, or the others wait
        g.run(90, () => aliveOf(g.world, rollA).length === 0 || aliveOf(g.world, rollB).length === 0);
        return lossOf(g.world, rollA);
    };
    const table = Object.entries(foes).map(([name, foe]) => {
        const sum = [0, 0];
        for (let seed = 1; seed <= 8; seed++) [["factionA"], []].forEach((acts, i) => (sum[i] += fight(foe, seed, acts) / 8));
        return [name, ...sum.map(Math.round)];
    });
    const total = (i) => table.reduce((sum, row) => sum + row[i], 0);
    if (process.env.TABLE) fs.writeFileSync(process.env.TABLE, JSON.stringify(table));
    expect(total(1)).toBeLessThan(total(2) * 0.85);
    for (const [, on, off] of table) expect(on).toBeLessThan(off * 1.15 + 100); // and nowhere clearly more
}, 60000);
