/**
 * @jest-environment node
 *
 * U57: half of a team moves while the other half covers it, with the real units and weapons.
 */
import { CommandComponent, HealthComponent, MovementComponent, UnitComponent } from "../../Component.js";
import { aliveOf, at, field, lossOf, rollOf, T } from "../../../dev/teamFight.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { halvesOf } from "../Leapfrog.js";

const [A, B] = ["factionA", "factionB"];
const many = (count, type) => Array(count).fill(type);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const isHeld = (entity) => movementOf(entity).teamHold;
const moving = (units) => units.some((entity) => entity.active && movementOf(entity).isMoving);

/** Nobody sees further than their own eyes. Side A remembers an enemy at `x`, unless it is null. */
function road(kinds, { x = 42, foes = [], rows = null, width = 90, height = 24, leaps = [A], seed = 1, perRow = 4, startX = 10, y = 9, goal = 78 } = {}) {
    const g = field({ acts: [], leaps, seed, rows, width, height });
    const ours = kinds.map((type, i) => g.unit(type, startX - Math.floor(i / perRow) * 1.6, y + (i % perRow) * 1.6));
    const bad = foes.map(([type, fx, fy]) => g.unit(type, fx, fy, B));
    const sideOf = (entity) => entity.getComponent(UnitComponent)?.faction;
    g.world.canSeeEntity = (side, entity) => !at(entity) || sideOf(entity) === side || [...g.world.entities].some((one) => one.active && at(one) && sideOf(one) === side
        && Math.hypot(at(one).x - at(entity).x, at(one).y - at(entity).y) < (one.getComponent(UnitComponent).sight || 7) * T);
    g.team(ours, A);
    if (bad.length > 0) g.order("stance", bad, { stance: "hold" }, B);
    if (x !== null) (g.match.teamwork ??= { groups: {}, sides: {} }).dangers = { [A]: { known: { x: x * T, y: 11 * T, reach: 6 * T, ms: 0 } } };
    g.order("move", ours, { x: goal * T, y: (y + 2) * T });
    return { ...g, ours, bad };
}

/** Until all stand at the end: how long it took, and for how long each of them was held. */
function drive(g, each = () => {}, seconds = 260) {
    let steps = 0;
    const held = g.ours.map(() => 0);
    g.run(seconds, () => {
        steps++;
        g.ours.forEach((entity, i) => { if (entity.active && isHeld(entity)) held[i]++; });
        each();
        return steps > 30 && !moving(g.ours);
    });
    return { seconds: steps / 15, held: held.map((count) => count / 15) };
}

describe("the halves", () => {
    const one = (id, more = {}) => ({ id, side: id, killsTanks: false, isLoaded: false, ...more });
    const sizes = (halves) => [0, 1].map((half) => Object.values(halves).filter((own) => own === half).length);

    test.each([2, 3, 5, 8, 13, 20])("%i units, and no half without anything against tanks", (count) => {
        const members = Array.from({ length: count }, (_, i) => one(i + 1, { killsTanks: i < 2 }));
        const halves = halvesOf(members);
        const [first, second] = sizes(halves);
        expect(first + second).toBe(count);
        expect(Math.abs(first - second)).toBeLessThanOrEqual(1);
        expect(halves[1]).not.toBe(halves[2]);
    });

    test("the loaded ones go with the half that stands first", () => {
        const halves = halvesOf([one(1), one(2), one(3, { isLoaded: true }), one(4, { isLoaded: true })]);
        expect(halves).toEqual({ 1: 0, 2: 0, 3: 1, 4: 1 });
    });
});

describe("on the way", () => {
    test.each([[2, "main-tank"], [5, "main-tank"], [12, "main-tank"]])("near a known danger, %i units: one half stands while the other drives, and they swap", (count, type) => {
        const g = road(many(count, type));
        let [both, turns, last, isMixed] = [0, 0, null, false];
        const { held } = drive(g, () => {
            const standing = g.ours.filter(isHeld).map(({ id }) => id).join();
            if (!standing) return;
            if (standing.split(",").length === count) both++;
            if (g.ours.some((entity) => !isHeld(entity))) isMixed = true;
            if (standing !== last) turns++;
            last = standing;
        });
        expect(isMixed).toBe(true);
        expect(turns).toBeGreaterThanOrEqual(2);
        expect(both).toBeLessThan(15); // hardly ever all of them
        expect(held.filter((seconds) => seconds > 1).length).toBeGreaterThan(count / 2 - 1);
        expect(g.ours.some(isHeld)).toBe(false);
    });

    test("on safe ground they drive as always, and so does a team set to fast", () => {
        for (const [options, isFast] of [[{ x: null }, false], [{}, true], [{ x: 42, leaps: [] }, false]]) {
            const g = road(many(6, "main-tank"), options);
            if (isFast) g.order("team", [], { action: "pace", teamId: g.ours[0].getComponent(UnitComponent).teamId, pace: "fast" });
            expect(drive(g).held).toEqual(Array(6).fill(0));
        }
    });

    test.each([["tanks", many(8, "main-tank")], ["mixed speeds", [...many(3, "main-tank"), ...many(3, "rifle"), "scout", "rocket"]]])("%s take a quarter longer at most", (_, kinds) => {
        const plain = drive(road(kinds, { leaps: [] })).seconds;
        const own = drive(road(kinds)).seconds;
        expect(own).toBeLessThanOrEqual(plain * 1.25);
    });

    test("a danger is forgotten after three minutes, and a place where somebody was hit by nobody knows whom counts as one", () => {
        const g = road(many(4, "main-tank"), { x: null, foes: [["main-tank", 60, 20]] });
        const places = () => Object.values(g.match.teamwork?.dangers?.[A] ?? {});
        g.run(1);
        expect(places()).toEqual([]);
        const combat = g.ours[0].components.get("CombatComponent");
        g.run(3, () => { Object.assign(combat, { lastAttackerId: g.bad[0].id, lastAttackedAtMs: g.world.simTimeMs }); });
        expect(places().length).toBeGreaterThan(0);
        for (const place of places()) place.ms = g.world.simTimeMs - 181000;
        combat.lastAttackedAtMs = -1e6;
        g.run(1);
        expect(places()).toEqual([]);
    });

    test.each([["a bridge", 2], ["a street", 3]])("through %s of %i tiles everybody gets there", (_, wide) => {
        const rows = Array.from({ length: 24 }, (_row, y) => Array.from({ length: 90 }, (_cell, x) => (x >= 34 && x < 48 && (y < 11 || y >= 11 + wide) ? "#" : ".")).join(""));
        const g = road(many(8, "main-tank"), { rows });
        const plain = drive(road(many(8, "main-tank"), { rows, leaps: [] })).seconds;
        expect(drive(g).seconds).toBeLessThanOrEqual(plain * 1.25);
        for (const entity of g.ours) expect(at(entity).x / T).toBeGreaterThan(70);
    });

    test("a new order lets everybody go at once", () => {
        const g = road(many(6, "main-tank"));
        g.run(60, () => g.ours.some(isHeld));
        expect(g.ours.some(isHeld)).toBe(true);
        g.order("move", g.ours, { x: 10 * T, y: 11 * T });
        g.run(2 / 15);
        expect(g.ours.some(isHeld)).toBe(false);
    });
});

describe("contact", () => {
    const ambush = [["rocket", 42, 7], ["rocket", 43.5, 16], ["rocket", 42, 17], ["rocket", 43, 6], ["rifle", 42, 5], ["rifle", 43, 18]];

    test.each([["while the first half drives", 44], ["while the second half drives", 50]])("%s: whoever has an enemy in range stands and shoots", (_, x) => {
        const g = road([...many(5, "main-tank"), ...many(3, "rifle")], { x, foes: [["rifle", x, 11], ["rifle", x, 12]] });
        let stood = false;
        drive(g, () => { stood ||= g.ours.some((entity) => entity.active && isHeld(entity) && entity.components.get("CombatComponent").target?.active); });
        expect(stood).toBe(true);
        expect(g.bad.every((entity) => !entity.active)).toBe(true);
    });

    test("against a stronger enemy nobody stops", () => {
        const g = road(many(3, "light-tank"), { x: null, foes: many(4, "heavy-tank").map((type, i) => [type, 42, 8 + i * 2]) });
        let stood = 0;
        drive(g, () => { if (g.ours.some((entity) => entity.active && isHeld(entity) && entity.components.get("CombatComponent").target?.active)) stood++; });
        expect(stood).toBeLessThan(5);
    });

    test("with an order to attack nobody waits once they have an enemy in range", () => {
        const g = road(many(6, "main-tank"), { foes: [["main-tank", 42, 11]] });
        g.order("attack", g.ours, { x: 78 * T, y: 11 * T });
        let waited = 0;
        g.run(80, () => {
            if (g.ours.some((entity) => g.leapfrog.hasTarget(entity)) && g.ours.some(isHeld)) waited++;
        });
        expect(waited).toBeLessThan(15); // until they think about it again
        expect(g.bad[0].active).toBe(false);
    });

    test("20 staged ambushes: they lose less", () => {
        const kinds = [...many(5, "main-tank"), ...many(4, "rifle"), ...many(3, "rocket")];
        const sum = { with: 0, without: 0 };
        for (let seed = 1; seed <= 20; seed++) {
            const foes = seed % 2 ? ambush : [["main-tank", 42, 7], ["main-tank", 43.5, 16], ["main-tank", 42, 17]];
            for (const [key, leaps] of [["with", [A]], ["without", []]]) {
                const g = road(kinds, { foes, seed, leaps });
                const roll = rollOf(g.ours);
                g.run(110, () => aliveOf(g.world, roll).length === 0);
                sum[key] += lossOf(g.world, roll);
            }
        }
        expect(sum.with).toBeLessThan(sum.without * 0.6);
    }, 60000);

    test("the same drive twice ends the same", () => {
        const play = () => {
            const g = road(many(7, "main-tank"), { foes: ambush });
            g.run(40);
            return [hashSimState(g.world), g.teamwork.hash(), g.ours.map((entity) => entity.getComponent(HealthComponent)?.currentHealth)];
        };
        expect(play()).toEqual(play());
    });
});
