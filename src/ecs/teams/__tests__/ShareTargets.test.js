/** @jest-environment node */
import { aliveOf, field, lossOf, rollOf } from "../../../dev/teamFight.js";
import { CombatComponent, CommandComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { hitOn } from "../../combat/targeting.js";
import { shareOut } from "../ShareTargets.js";

const [A, B] = ["factionA", "factionB"];
const T = 48;
const targetOf = (entity) => entity.getComponent(CombatComponent).target;
const count = (units, enemy) => units.filter((unit) => targetOf(unit) === enemy).length;

/** Counts what a side shoots at somebody beyond what it takes to destroy them, shells in the air included. */
function countWaste(f, side) {
    const { projectiles } = f;
    const sum = { all: 0, waste: 0, doomed: 0 };
    const { fire } = projectiles;
    projectiles.fire = function (attacker, target, combat, options) {
        const isOurs = attacker.getComponent(UnitComponent)?.faction === side;
        let needed = 0;
        let hit = 0;
        if (isOurs) {
            hit = hitOn(attacker.getComponent(CombatComponent), target, 1, attacker);
            needed = target.getComponent(HealthComponent).currentHealth;
            for (const shot of projectiles.getActiveProjectiles()) if (shot.targetId === target.id && !shot.missed && shot.attacker) needed -= hitOn(shot.attacker.getComponent(CombatComponent) ?? combat, target, 1, shot.attacker) * shot.damageScale;
        }
        const shot = fire.call(projectiles, attacker, target, combat, options);
        if (isOurs && !shot?.missed) {
            sum.all += hit;
            if (needed <= 0) sum.doomed += hit;
            sum.waste += Math.max(0, hit - Math.max(0, needed));
        }
        return shot;
    };
    return sum;
}

/** Two equal sides drive at each other. */
function fight({ kinds, foes = kinds }, shares, seed) {
    const f = field({ acts: [], shares, seed, width: 60 });
    const row = (list, x, side) => list.map((type, i) => f.unit(type, x + (i % 2) * (side === A ? -1.3 : 1.3), 15 + Math.ceil(i / 2) * (i % 2 ? 1.3 : -1.3), side));
    const [ours, theirs] = [row(kinds, 20, A), row(foes, 34, B)];
    f.team(ours, A);
    f.team(theirs, B);
    const waste = countWaste(f, A);
    const rolls = [ours, theirs].map(rollOf);
    f.order("attack", ours, { x: 34 * T, y: 15 * T }, A);
    f.order("attack", theirs, { x: 20 * T, y: 15 * T }, B);
    f.run(90, () => rolls.some((roll) => aliveOf(f.world, roll).length === 0));
    const [left, leftFoes] = rolls.map((roll) => aliveOf(f.world, roll).length);
    return { won: left > 0 && leftFoes === 0 ? 1 : left === 0 && leftFoes > 0 ? 0 : 0.5, waste: waste.waste, doomed: waste.doomed, all: waste.all, loss: lossOf(f.world, rolls[0]), foeLoss: lossOf(f.world, rolls[1]) };
}

const KINDS = {
    "10 tanks": { kinds: Array(10).fill("main-tank") },
    "5 tanks, 5 rocket teams": { kinds: [...Array(5).fill("main-tank"), ...Array(5).fill("rocket")] },
    "5 tanks, 6 riflemen, 3 rocket teams": { kinds: [...Array(5).fill("main-tank"), ...Array(6).fill("rifle"), ...Array(3).fill("rocket")] },
    "10 tanks against 4 scouts, 12 riflemen, 3 tanks": { kinds: Array(10).fill("main-tank"), foes: [...Array(4).fill("scout"), ...Array(12).fill("rifle"), ...Array(3).fill("main-tank")] }
};

describe("who shoots at what", () => {
    const guns = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, keeps: null }));
    const enemy = (id, need, danger = 10, worth = 1) => ({ id, need, danger, worth });
    const tally = (picks) => [...picks.values()].reduce((sum, id) => ({ ...sum, [id]: (sum[id] ?? 0) + 1 }), {});

    test("more guns than enemies: none gets more than it takes while another lacks some", () => {
        expect(tally(shareOut(guns(6), [enemy(10, 100), enemy(11, 100)], () => 40))).toEqual({ 10: 3, 11: 3 });
        expect(shareOut(guns(9), [enemy(10, 10), enemy(11, 400)], () => 40).size).toBe(9); // and nobody stays idle
    });

    test("more enemies than guns: together at one after the other, the nearly dead first", () => {
        const many = [enemy(10, 300), enemy(11, 80), enemy(12, 300), enemy(13, 300)];
        expect(tally(shareOut(guns(3), many, () => 40))).toEqual({ 11: 3 });
    });

    test("each goes where it does well", () => {
        const good = { 1: 10, 2: 10, 3: 11, 4: 11 };
        const picks = shareOut(guns(4), [enemy(10, 200), enemy(11, 200)], (gun, target) => (good[gun.id] === target.id ? 50 : 5));
        expect(Object.fromEntries(picks)).toEqual(good);
    });

    test("all at the one that is the great danger, also those who do little to it", () => {
        const shot = (gun, target) => (gun.id === 1 && target.id === 10 ? 5 : 40);
        expect(tally(shareOut(guns(4), [enemy(10, 900, 100), enemy(11, 100, 10)], shot))).toEqual({ 10: 4 });
    });

    test("who can't hurt anybody gets nothing, and a gun goes on with its target while that needs it", () => {
        expect(shareOut(guns(2), [enemy(10, 100)], (gun) => (gun.id === 1 ? 0 : 20))).toEqual(new Map([[2, 10]]));
        const keeps = [{ id: 1, keeps: 11 }, { id: 2, keeps: 11 }, { id: 3, keeps: 99 }];
        expect(shareOut(keeps, [enemy(10, 100), enemy(11, 30)], () => 40)).toEqual(new Map([[1, 11], [2, 10], [3, 10]]));
    });
});

describe("in a match", () => {
    /** Tanks in a column that hold their place, and what stands before them. */
    function stand(kinds, foes, options = {}) {
        const f = field({ acts: [], shares: [A], ...options });
        const ours = kinds.map((type, i) => f.unit(type, 15, 9 + i * 1.5, A));
        const theirs = foes.map(([type, x, y, health]) => {
            const foe = f.unit(type, x, y, B);
            if (health) foe.getComponent(HealthComponent).currentHealth = health;
            foe.getComponent(CombatComponent).damage = 1; // they look dangerous to nobody
            return foe;
        });
        f.team(ours, A);
        return { ...f, ours, theirs };
    }

    test("they spread over two enemies that one shot each would destroy, and nobody leaves the place", () => {
        const g = stand(Array(4).fill("main-tank"), [["main-tank", 18, 10, 20], ["main-tank", 18, 13, 20]]);
        const places = g.ours.map((one) => one.getComponent(TransformComponent).x);
        g.run(0.8);
        expect(Math.max(...g.theirs.map((foe) => count(g.ours, foe)))).toBeLessThan(4);
        expect(g.ours.map((one) => one.getComponent(TransformComponent).x)).toEqual(places);
    });

    test("shells in the air count: nobody aims at an enemy that they will destroy", () => {
        const g = stand(Array(3).fill("main-tank"), [["main-tank", 18, 10, 30], ["main-tank", 18, 13]]);
        const { sharing, projectiles, ours, theirs } = g;
        const combat = ours[0].getComponent(CombatComponent);
        projectiles.fire(ours[0], theirs[0], combat, {});
        expect(sharing.inTheAir(theirs).get(theirs[0].id)).toBeGreaterThanOrEqual(30);
        expect(sharing.inTheAir(theirs).get(theirs[1].id)).toBe(0);
        const group = { members: ours, side: A, now: 0, notes: {} };
        const situation = { enemies: theirs.map(({ id }) => id), list: theirs, guns: ours };
        sharing.act(group, situation);
        expect(ours.map(targetOf)).toEqual([theirs[1], theirs[1], theirs[1]]);
    });

    test("the player's target is everybody's, except for those who can't reach it", () => {
        const g = stand([...Array(4).fill("main-tank"), "rifle"], [["main-tank", 19.5, 11], ["main-tank", 18, 10, 20]]);
        g.order("attack", [g.ours[0]], { targetId: g.theirs[0].id });
        g.run(3);
        expect(count(g.ours.slice(0, 4), g.theirs[0])).toBe(4);
        expect(targetOf(g.ours[4])).not.toBe(g.theirs[0]);
        expect(g.ours[1].getComponent(CommandComponent)?.commandTarget?.targetId).toBeUndefined(); // an aim, no order
    });

    test("when a target is gone they take the next one, and far off enemies are nobody's target", () => {
        const g = stand(Array(3).fill("main-tank"), [["main-tank", 18, 10], ["main-tank", 18, 13], ["main-tank", 45, 11]]);
        g.run(0.8);
        const first = targetOf(g.ours[0]);
        expect(g.theirs.slice(0, 2)).toContain(first);
        g.world.removeEntity(first);
        g.run(1);
        const other = g.theirs.slice(0, 2).find((foe) => foe !== first);
        expect(count(g.ours, other)).toBe(3);
        g.world.removeEntity(other);
        g.run(1);
        expect(count(g.ours, g.theirs[2])).toBe(0);
    });
});

test("40 staged fights: a third less goes into the ground, and equal teams win more often", () => {
    const sum = { with: {}, without: {} };
    for (const [name, kind] of Object.entries(KINDS)) {
        for (let seed = 1; seed <= 10; seed++) {
            for (const [key, shares] of [["with", [A]], ["without", []]]) {
                const { won, waste, doomed } = fight(kind, shares, seed);
                const all = sum[key];
                all.doomed = (all.doomed ?? 0) + doomed;
                if (kind.foes) all.crowd = (all.crowd ?? 0) + waste;
                else all.won = (all.won ?? 0) + won;
                all[name] = (all[name] ?? 0) + won;
            }
        }
    }
    expect(sum.with.doomed).toBeLessThan(sum.without.doomed * 0.67); // shots at somebody whom the shells in the air destroy
    expect(sum.with.crowd).toBeLessThan(sum.without.crowd * 0.67); // all damage beyond what was needed, many guns against small fry
    expect(sum.with.won).toBeGreaterThanOrEqual(sum.without.won + 6); // of 30 equal fights
});

test("300 units in 20 teams take about half a millisecond a step", () => {
    const f = field({ acts: [], shares: [A, B], width: 80, height: 60 });
    const teams = [];
    for (let t = 0; t < 20; t++) {
        const side = t % 2 ? B : A;
        const units = Array.from({ length: 15 }, (_, i) => f.unit(i % 3 ? "rifle" : "main-tank", 10 + Math.floor(t / 2) * 7 + (i % 3) * 1.2, (side === A ? 20 : 28) + Math.floor(i / 3) * 1.2, side));
        for (const unit of units) unit.getComponent(HealthComponent).currentHealth = unit.getComponent(HealthComponent).maxHealth = 1e6;
        teams.push(units);
        f.team(units, side);
    }
    let spent = 0;
    let acted = 0;
    for (const name of ["look", "act"]) {
        const own = f.sharing[name];
        f.sharing[name] = function (...args) {
            const from = process.hrtime.bigint();
            const result = own.apply(this, args);
            spent += Number(process.hrtime.bigint() - from) / 1e6;
            if (name === "act") acted++;
            return result;
        };
    }
    f.run(15); // warm up
    acted = 0;
    const rounds = [1, 2, 3].map(() => { // the best one, for a machine that is busy with something else
        spent = 0;
        f.run(5);
        return spent / 75;
    });
    expect(acted).toBeGreaterThan(100);
    expect(Math.min(...rounds)).toBeLessThan(process.env.CI ? 1.5 : 0.6);
}, 60000);
