/**
 * @jest-environment node
 *
 * U62: a team covers its own retreat, with the real units and weapons.
 */
import { CommandComponent, HealthComponent, MovementComponent } from "../../Component.js";
import { aliveOf, at, field, lossOf, rollOf, T } from "../../../dev/teamFight.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { smokePatchesOf } from "../../combat/smoke.js";
import { hasPuff } from "../Retreat.js";

const [A, B] = ["factionA", "factionB"];
const many = (count, type) => Array(count).fill(type);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const ordersOf = (entity) => entity.getComponent(CommandComponent);
const isHeld = (entity) => Boolean(movementOf(entity).teamHold);

/** A team in contact with enemies to the east, about to go home to the west. */
function contact(kinds, foes, { retreats = [A], seed = 1, stance = "hold", hurt = [], rows = null, foeX = 57.5, goal = 12, x = 50 } = {}) {
    const g = field({ acts: [], retreats, seed, width: 80, height: 24, rows });
    const ours = kinds.map((type, i) => g.unit(type, x + Math.floor(i / 5) * 1.6, 8 + (i % 5) * 1.8, A));
    const bad = foes.map((type, i) => g.unit(type, foeX + Math.floor(i / 4) * 1.6 + g.world.nextRandom(), 8 + (i % 4) * 2.2, B));
    g.team(ours, A);
    if (bad.length > 0) g.order("stance", bad, { stance }, B);
    for (const i of hurt) ours[i].getComponent(HealthComponent).currentHealth *= 0.4;
    g.goHome = (more = {}) => g.order("move", ours, { x: goal * T, y: 11 * T, ...more });
    const acts = () => Object.values(g.match.teamwork?.groups ?? {}).some(({ acting }) => acting.retreat);
    return { ...g, ours, bad, acts };
}

/** Their smoke goes up somewhere else. */
function spendPuffs(g) {
    for (const tank of g.ours) g.world.smokeSystem.puff(tank, { x: 5 * T, y: 5 * T }, { puffTiles: 1, puffSeconds: 1, puffAgainSeconds: 600 });
}

/** What was seen while they went: smoke, who stood, and whether it acted at all. */
function leave(g, seconds = 50, each = () => {}) {
    const seen = { acted: false, patches: 0, held: new Set() };
    const roll = rollOf(g.ours);
    g.run(seconds, (step) => {
        const alive = aliveOf(g.world, roll);
        seen.acted ||= g.acts();
        seen.patches = Math.max(seen.patches, smokePatchesOf(g.world).length);
        for (const entity of alive) if (isHeld(entity)) seen.held.add(entity.id);
        each(step, alive);
        return alive.length === 0;
    });
    return { ...seen, home: aliveOf(g.world, roll).filter((entity) => at(entity).x < 30 * T).length };
}

describe("what a retreat is", () => {
    test("an order away from enemies in reach is one, and ends out of their reach", () => {
        const g = contact(many(4, "main-tank"), many(3, "main-tank"));
        g.goHome();
        const { acted, patches } = leave(g);
        expect(acted).toBe(true);
        expect(patches).toBeGreaterThan(0);
        expect(g.acts()).toBe(false);
        expect(g.ours.filter(({ active }) => active).some(isHeld)).toBe(false);
    });

    test.each([["towards the enemy", { goal: 58 }], ["with nobody near", { foeX: 74, x: 30 }]])("an order %s isn't", (_, options) => {
        const g = contact(many(4, "main-tank"), many(3, "main-tank"), options);
        g.goHome();
        expect(leave(g, 6).acted).toBe(false);
    });

    test("aircraft alone don't start one", () => {
        const g = contact(many(4, "main-tank"), ["ground-attack-plane", "ground-attack-plane"]);
        g.goHome();
        expect(leave(g, 15).acted).toBe(false);
    });
});

describe("who goes first", () => {
    test("half of the fit stand and shoot while they are stronger, the hurt never do", () => {
        const g = contact(many(6, "main-tank"), many(4, "rocket"), { hurt: [0, 1], foeX: 54 });
        spendPuffs(g);
        g.goHome();
        const { held, home } = leave(g);
        expect(held.size).toBeGreaterThan(0);
        expect(held.has(g.ours[0].id)).toBe(false);
        expect(held.has(g.ours[1].id)).toBe(false);
        expect(home).toBe(6);
    });

    test("nobody stands against a stronger enemy", () => {
        const g = contact(many(4, "light-tank"), many(8, "main-tank"));
        g.goHome();
        expect(leave(g).held.size).toBe(0);
    });
});

describe("smoke", () => {
    test("tanks have one puff each, and it is ready again after a minute", () => {
        const g = contact(many(2, "main-tank"), []);
        const [tank] = g.ours;
        const smoke = g.world.smokeSystem;
        const puff = () => smoke.puff(tank, at(tank), { puffTiles: 1, puffSeconds: 6, puffAgainSeconds: 60 });
        expect([tank, g.unit("rifle", 20, 20, A), g.unit("supply-truck", 24, 20, A)].map(hasPuff)).toEqual([true, false, false]);
        puff();
        expect(smokePatchesOf(g.world)).toHaveLength(1);
        g.run(7);
        expect(smokePatchesOf(g.world)).toHaveLength(0);
        expect(smoke.waitMs(tank)).toBeGreaterThan(50000);
        g.run(54);
        expect(smoke.waitMs(tank)).toBe(0);
    });

    test("a Smoke Truck lays its wall, and the tanks keep their puffs for where it doesn't help", () => {
        const g = contact(["smoke-truck", ...many(4, "main-tank")], many(4, "main-tank"));
        g.goHome();
        let first = null;
        leave(g, 20, () => { first ??= g.match.smoke?.patches?.[0] ? { ...g.match.smoke.patches[0] } : null; });
        expect(g.world.smokeSystem.waitMs(g.ours[0])).toBeGreaterThan(0);
        expect(first.radiusPx).toBeGreaterThan(T);
    });

    test("the first puff is for a hurt soldier beside the tank", () => {
        const g = contact(["main-tank", "rifle", "rifle"], many(3, "main-tank"), { hurt: [2], foeX: 54 });
        g.goHome();
        let near = null;
        leave(g, 12, () => {
            const [patch] = smokePatchesOf(g.world);
            if (near || !patch) return;
            near = [...g.ours].filter(({ active }) => active).sort((a, b) => Math.hypot(at(a).x - patch.x, at(a).y - patch.y) - Math.hypot(at(b).x - patch.x, at(b).y - patch.y))[0].id;
        });
        expect(near).toBe(g.ours[2].id);
    });
    test("without any smoke left they still get away", () => {
        const g = contact(many(6, "main-tank"), many(4, "rocket"));
        spendPuffs(g);
        g.goHome();
        expect(leave(g).home).toBe(6);
    });
});

describe("pursuers", () => {
    test("stop before a wall of smoke and go on once it is gone", () => {
        const g = contact(many(3, "light-tank"), ["main-tank"], { retreats: [], stance: "aggressive", foeX: 55 });
        const [foe] = g.bad;
        g.run(1);
        for (const y of [4, 7, 10, 13, 16, 19]) g.world.smokeSystem.puff(g.ours[0], { x: 52.5 * T, y: y * T }, { puffTiles: 2, puffSeconds: 8, puffAgainSeconds: 0 });
        g.goHome();
        g.run(6);
        expect(at(foe).x).toBeGreaterThan(52 * T);
        g.run(10);
        expect(at(foe).x).toBeLessThan(52 * T);
    });
});

describe("carriers", () => {
    test("wait for the soldiers beside them, who get in", () => {
        const g = contact(["apc", "main-tank", "rifle", "rifle"], many(2, "main-tank"), { foeX: 58 });
        g.goHome();
        let most = 0;
        leave(g, 30, () => { most = Math.max(most, g.ours[0].getComponent("TransportComponent")?.passengerIds.length ?? 0); });
        expect(most).toBeGreaterThan(0);
        expect(at(g.ours[0]).x).toBeLessThan(30 * T);
    });

    test("whoever doesn't get in within five seconds walks on to where they were sent", () => {
        const g = contact(["apc", "main-tank", "rifle", "rifle"], many(2, "main-tank"), { foeX: 58 });
        g.goHome();
        g.run(1);
        const soldier = g.ours[2];
        g.ours[0].getComponent("TransportComponent").capacity = 0;
        g.run(12);
        if (soldier.active) {
            expect(ordersOf(soldier).currentCommand).not.toBe("load_transport");
            expect(movementOf(soldier).targetX).toBeLessThan(20 * T);
        }
        expect(movementOf(g.ours[0]).teamHold).toBe(false);
    });
});

describe("the order wins", () => {
    test.each([["the same place once more", (g) => g.goHome()], ["a fast order", (g) => g.goHome({ fast: true })]])("%s: everybody at once, and nobody covers", (_, again) => {
        const g = contact(many(6, "main-tank"), many(8, "rocket"), { foeX: 54 });
        g.goHome();
        g.run(3, () => g.acts());
        expect(g.acts()).toBe(true);
        again(g);
        const { held, acted } = leave(g, 30);
        expect(acted).toBe(false);
        expect(held.size).toBe(0);
        expect(g.ours.filter(({ active }) => active).length).toBeGreaterThan(0);
    });

    test("another place is a new order, not a run", () => {
        const g = contact(many(6, "main-tank"), many(8, "rocket"), { foeX: 54 });
        g.goHome();
        g.run(3, () => g.acts());
        g.order("move", g.ours, { x: 12 * T, y: 20 * T });
        expect(g.ours.some((entity) => ordersOf(entity).commandTarget?.fast)).toBe(false);
    });

    test("a team set to fast doesn't cover itself", () => {
        const g = contact(many(6, "main-tank"), many(8, "rocket"), { foeX: 54 });
        g.order("team", [], { action: "pace", teamId: 1, pace: "fast" });
        g.goHome();
        expect(leave(g, 20).acted).toBe(false);
    });
});

test("with the way back blocked nobody is left standing for good", () => {
    const rows = Array.from({ length: 24 }, (_, y) => Array.from({ length: 80 }, (_unused, x) => (x === 40 && y !== 20 ? "#" : ".")).join(""));
    const g = contact(many(5, "main-tank"), many(3, "rocket"), { rows });
    g.goHome();
    expect(leave(g, 90).home).toBe(5);
});

test("one who is cut off behind the enemy doesn't keep the others", () => {
    const g = contact(many(5, "main-tank"), many(3, "rocket"));
    Object.assign(at(g.ours[4]), { x: 70 * T, y: 20 * T });
    g.goHome();
    const { acted, home } = leave(g);
    expect(acted).toBe(true);
    expect(home).toBeGreaterThanOrEqual(4);
});

test("the same retreat comes out the same", () => {
    const hashes = [0, 1].map(() => {
        const g = contact(["smoke-truck", ...many(4, "main-tank"), "rifle"], many(5, "main-tank"), { stance: "aggressive" });
        g.goHome();
        g.run(15);
        return hashSimState(g.world);
    });
    expect(hashes[0]).toBe(hashes[1]);
});

test("in 20 staged retreats with pursuers more come home than before", () => {
    const teams = [many(6, "main-tank"), many(6, "light-tank")];
    const foes = [many(8, "main-tank"), many(4, "main-tank")];
    const [withIt, without] = [[A], []].map((retreats) => {
        let [home, loss] = [0, 0];
        for (const kinds of teams) for (const bad of foes) for (let seed = 1; seed <= 5; seed++) {
            const g = contact(kinds, bad, { retreats, seed, stance: "aggressive", hurt: [0, 1] });
            const roll = rollOf(g.ours);
            g.run(2.5);
            g.goHome();
            home += leave(g).home;
            loss += lossOf(g.world, roll);
        }
        return { home, loss };
    });
    expect(withIt.home).toBeGreaterThan(without.home * 1.2);
    expect(withIt.loss).toBeLessThan(without.loss);
}, 120000);
