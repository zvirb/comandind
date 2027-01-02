/**
 * @jest-environment node
 *
 * U54: tanks turn their thick side to the enemy, and back away, with the real units and weapons.
 */
import fs from "node:fs";
import { CommandComponent, HealthComponent, MovementComponent } from "../../Component.js";
import { at, field, T } from "../../../dev/teamFight.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { armourZone, flankArmourOf } from "../../combat/turretAndFlank.js";
import { hullOf } from "../../../pathfinding/Handling.js";
import { bestFacing, hasThickSide } from "../ThickSide.js";

const [A, B] = ["factionA", "factionB"];
const on = { acts: [], turns: [A] };
const move = (entity) => entity.getComponent(MovementComponent);
const healthOf = (entity) => entity.getComponent(HealthComponent);
const lasting = (...units) => units.forEach((entity) => Object.assign(healthOf(entity), { maxHealth: 1e7, currentHealth: 1e7 }));
/** It holds its place and can't be beaten, while the share of its health that a hit costs stays as it is. */
const still = (...units) => {
    for (const entity of units) {
        entity.getComponent(CommandComponent).stance = "hold";
        healthOf(entity).currentHealth = 1e7;
    }
};
const hull = (entity) => hullOf(move(entity), at(entity));
const zoneTo = (entity, gun) => {
    const { hullX, hullY } = hull(entity);
    const [dx, dy] = [at(gun).x - at(entity).x, at(gun).y - at(entity).y];
    return armourZone(flankArmourOf(entity), (hullX * dx + hullY * dy) / Math.hypot(dx, dy)).zone;
};
const face = (entity, degrees) => {
    const angle = degrees * Math.PI / 180;
    Object.assign(move(entity), { hullX: Math.cos(angle), hullY: Math.sin(angle), aimX: 0, aimY: 0 });
    at(entity).rotation = angle;
};
/** Two tanks of a team; the second stands out of the way. */
const pair = (g, x, y, degrees, type = "main-tank") => {
    const units = [g.unit(type, x, y), g.unit(type, x, y + 3)];
    g.team(units);
    still(...units);
    units.forEach((entity) => face(entity, degrees));
    return units;
};

describe("which way is best", () => {
    const armour = { frontArcDeg: 120, sideArcDeg: 270, frontMultiplier: 1, sideMultiplier: 1.25, rearMultiplier: 1.5 };
    const gun = (degrees, harm = 10) => ({ x: Math.cos(degrees * Math.PI / 180), y: Math.sin(degrees * Math.PI / 180), harm });
    const degreesOf = ({ x, y }) => Math.round(Math.atan2(y, x) * 180 / Math.PI);

    test("one gun: towards it, and no fidgeting when that is so already", () => {
        expect(degreesOf(bestFacing([gun(90)], armour, { x: 1, y: 0 }))).toBe(90);
        expect(bestFacing([gun(20)], armour, { x: 1, y: 0 })).toBeNull();
    });

    test("two guns: between them if the front covers both, else to the worse one", () => {
        expect(degreesOf(bestFacing([gun(0), gun(100)], armour, { x: -1, y: 0 }))).toBe(50);
        expect(degreesOf(bestFacing([gun(0, 30), gun(170, 10)], armour, { x: 0, y: -1 }))).toBe(0);
    });
});

describe("tanks that stand", () => {
    test("turn their front to one gun, and a team that doesn't do it stays as it was", () => {
        for (const turns of [[A], []]) {
            const g = field({ ...on, turns });
            const [tank] = pair(g, 12, 12, 90);
            const gun = g.unit("rocket", 18, 12, B);
            still(gun);
            g.run(8);
            expect(zoneTo(tank, gun)).toBe(turns.length > 0 ? "front" : "side");
        }
    });

    test("two guns from two sides: the front covers both", () => {
        const g = field(on);
        const [tank] = pair(g, 20, 14, 180);
        const guns = [g.unit("rocket", 25, 14, B), g.unit("rocket", 20, 9, B)];
        still(...guns);
        g.run(10);
        expect(guns.map((gun) => zoneTo(tank, gun))).toEqual(["front", "front"]);
    });

    test("a gun that drives round them keeps looking at the front", () => {
        const g = field(on);
        const [tank] = pair(g, 20, 14, 0);
        const gun = g.unit("main-tank", 26, 14, B);
        still(gun);
        gun.getComponent(CommandComponent).stance = "hold_fire";
        g.run(3);
        for (const [x, y] of [[24, 20], [20, 21], [15, 19]]) {
            g.order("move", [gun], { x: x * T, y: y * T }, B);
            g.run(9);
            expect(zoneTo(tank, gun)).toBe("front");
        }
    });

    test("a hidden gun: only once it has fired", () => {
        const g = field(on);
        const [tank, other] = pair(g, 12, 12, 180);
        const gun = g.unit("rocket", 18, 12, B);
        still(gun);
        g.world.canSeeEntity = (side, entity) => side !== A || entity !== gun;
        gun.getComponent(CommandComponent).stance = "hold_fire";
        g.run(6);
        expect(zoneTo(tank, gun)).toBe("rear");
        gun.getComponent(CommandComponent).stance = "hold";
        g.run(10);
        expect([zoneTo(tank, gun), zoneTo(other, gun)]).toEqual(["front", "front"]);
    });

    test("rifles don't matter to them, and light cars and casemates take no part", () => {
        const g = field(on);
        const [tank] = pair(g, 12, 12, 90);
        still(g.unit("rifle", 16, 12, B));
        g.run(6);
        expect(zoneTo(tank, { getComponent: () => ({ x: 16 * T, y: 12 * T }) })).toBe("side");
        expect(["scout", "ambush-gun", "rifle", "main-tank"].map((type) => hasThickSide(g.unit(type, 30, 20)))).toEqual([false, false, false, true]);
    });
});

/** Two tanks stand before guns and are sent away. What a staged retreat costs, and how the first tank drove. */
function retreat({ turns = [A], guns = [["rocket", 18, 12]], from = [14, 12], to = [2, 12], facing = 0, type = "main-tank", seed = 1, seconds = 14, rows = null, before = () => {} }) {
    const g = field({ ...on, turns, seed, rows });
    const [x, y] = from;
    const units = pair(g, x, y, facing, type);
    lasting(...units);
    const foes = guns.map(([kind, gx, gy]) => g.unit(kind, gx, gy, B));
    still(...foes);
    for (const entity of units) entity.getComponent(CommandComponent).stance = "hold_fire";
    anyGun(g);
    g.run(3);
    before(g, units, foes);
    for (const entity of units) healthOf(entity).currentHealth = healthOf(entity).maxHealth;
    const start = { x: at(units[0]).x, y: at(units[0]).y };
    const track = [];
    g.order("move", units, { x: to[0] * T, y: to[1] * T });
    g.run(seconds, () => {
        const { hullX } = hull(units[0]);
        track.push({ gone: Math.hypot(at(units[0]).x - start.x, at(units[0]).y - start.y) / T, share: move(units[0]).backShare, hullX });
    });
    return { g, units, foes, track, lost: units.reduce((sum, entity) => sum + healthOf(entity).maxHealth - healthOf(entity).currentHealth, 0) };
}

// A hit on a tank with endless health costs a tiny share of it: here every gun counts
const anyGun = (g) => (g.thick.rules = { ...g.thick.rules, leastShare: 0 });

describe("on the way back", () => {
    test("a tank drives backwards for about 8 tiles at most, then turns and goes on", () => {
        const { track, units } = retreat({ guns: [["main-tank", 20, 12], ["main-tank", 20, 14]], from: [18, 12], to: [3, 12], seconds: 30 });
        const back = track.filter(({ share }) => share > 0);
        expect(back.length).toBeGreaterThan(20);
        expect(Math.max(...back.map(({ gone }) => gone))).toBeLessThan(8.6);
        expect(back.at(-1).hullX).toBeGreaterThan(0.8); // its nose still looks at the guns
        expect(track.at(-1).share).toBe(0);
        expect(Math.hypot(at(units[0]).x / T - 3, at(units[0]).y / T - 12)).toBeLessThan(3);
    });

    test("it is slower that way", () => {
        const speed = (turns) => {
            const { track } = retreat({ turns, guns: [["main-tank", 20, 12]], from: [18, 12], to: [3, 12], facing: turns.length > 0 ? 0 : 180 });
            return Math.max(...track.slice(15, 75).map(({ gone }, i, all) => (i > 0 ? (gone - all[i - 1].gone) * 15 : 0)));
        };
        const share = speed([A]) / speed([]);
        expect(share).toBeGreaterThan(0.6);
        expect(share).toBeLessThan(0.8);
    });

    test("forwards it drives as always", () => {
        const { track } = retreat({ guns: [["main-tank", 30, 12]], from: [14, 12], to: [24, 12] });
        expect(track.every(({ share }) => share === 0)).toBe(true);
        expect(track.at(-1).gone).toBeGreaterThan(5);
    });

    test("with its tail to the gun already it just drives on", () => {
        const { track } = retreat({ guns: [["rocket", 22, 12]], from: [17, 12], to: [3, 12], facing: 180, before: (g, units) => {
            units.forEach((entity) => face(entity, 180));
            g.thick.turn = () => {};
        } });
        expect(track.filter(({ share }) => share > 0).length).toBeLessThan(track.length / 2);
        expect(track.at(-1).gone).toBeGreaterThan(8);
    });

    test("with a wall behind it, it gets round it", () => {
        const rows = Array.from({ length: 30 }, (_, y) => Array.from({ length: 50 }, (__, x) => (x === 12 && y > 5 && y < 20 ? "#" : ".")).join(""));
        const { units } = retreat({ rows, guns: [["main-tank", 22, 12]], from: [15, 12], to: [6, 12], seconds: 50 });
        expect(at(units[0]).x / T).toBeLessThan(11);
    });

    test("a new order ends it at once, and nothing of it is left", () => {
        const { g, units } = retreat({ guns: [["main-tank", 20, 12]], from: [18, 12], to: [3, 12], seconds: 4 });
        expect(move(units[0]).backShare).toBeGreaterThan(0);
        g.order("move", units, { x: 30 * T, y: 24 * T });
        g.run(2 / 15);
        expect(move(units[0]).backShare).toBe(0);
    });

    test("the same retreat is the same again", () => {
        const play = () => hashSimState(retreat({ guns: [["main-tank", 20, 12]], from: [18, 12], to: [3, 12], seconds: 8 }).g.world);
        expect(play()).toBe(play());
    });
});

test("20 staged retreats cost less than before", () => {
    const foes = [["rocket", "rocket"], ["main-tank", "main-tank"], ["main-tank", "rocket", "rocket"], ["heavy-gun-tank"]];
    const table = foes.map((kinds) => {
        const sum = [0, 0];
        for (let place = 1; place <= 5; place++) {
            [[A], []].forEach((turns, i) => {
                const guns = kinds.map((kind, k) => [kind, 21 + (place % 3), 10 + k * 2 + (place % 2)]);
                // Some shots miss, so each retreat is played with several dice
                for (let dice = 0; dice < 4; dice++) sum[i] += retreat({ turns, seed: place + dice * 10, guns, from: [18, 11], to: [2, 8 + place], facing: place * 15 - 45, seconds: 25 }).lost / 20;
            });
        }
        return [kinds.join("+"), ...sum.map(Math.round)];
    });
    if (process.env.TABLE) fs.writeFileSync(process.env.TABLE, JSON.stringify(table));
    const total = (i) => table.reduce((sum, row) => sum + row[i], 0);
    expect(total(1)).toBeLessThan(total(2) * 0.95);
    for (const [, withIt, without] of table) expect(withIt).toBeLessThan(without * 1.1);
}, 60000);
