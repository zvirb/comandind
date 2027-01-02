/**
 * @jest-environment node
 *
 * U59: what a team does when one of them hits a mine, with the real units.
 */
import { CommandComponent, CombatComponent, HealthComponent, MovementComponent, UnitComponent } from "../../Component.js";
import { aliveOf, at, field, rollOf, T } from "../../../dev/teamFight.js";
import { hashSimState } from "../../../core/fixedPoint.js";

const [A, B] = ["factionA", "factionB"];
const many = (count, type) => Array(count).fill(type);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const healthOf = (entity) => entity.getComponent(HealthComponent).currentHealth;

/** A team in a line that drives east along row 15, through the mines at `spots`: [x, y, kind]. */
function road(kinds, spots, { mined = [A], rows = null, goal = 58, start = 14 } = {}) {
    const g = field({ acts: [], mined, width: 70, height: 30, rows });
    const ours = kinds.map((type, i) => g.unit(type, start - i * 2, 15));
    g.team(ours, A);
    const mines = spots.map(([x, y, kind = "single-mine"]) => g.world.mineSystem.spawnMineEntity({ kind, x: (x + 0.5) * T, y: (y + 0.5) * T, faction: B }));
    const roll = rollOf(ours);
    const go = (more = {}) => g.order("move", ours, { x: goal * T, y: 15.5 * T, ...more });
    go();
    const phase = () => Object.values(g.match.teamwork?.groups ?? {}).map(({ notes }) => notes.mines?.phase).find(Boolean) ?? null;
    const signs = () => g.world.mineSystem.signsOf(A);
    /** Drives on, and whoever has no health left is gone. */
    const drive = (seconds, each = () => false) => g.run(seconds, () => {
        for (const entity of aliveOf(g.world, roll)) if (healthOf(entity) <= 0) g.world.removeEntity(entity);
        return each();
    });
    return { ...g, ours, mines, go, phase, signs, drive, alive: () => aliveOf(g.world, roll) };
}

const isThere = (goal = 58) => (entity) => Math.abs(at(entity).x / T - goal) < 4;
const wall = (x, from, to) => Array.from({ length: to - from }, (_, i) => [x, from + i, "minefield"]);
/** A road 5 tiles wide between walls. */
const LANE = Array.from({ length: 30 }, (_, y) => (y >= 12 && y < 19 ? "." : "#").repeat(70));

describe("one hits a mine", () => {
    test("nobody knows about it before", () => {
        const g = road(many(4, "main-tank"), [[30, 15, "minefield"]]);
        g.drive(8);
        expect(g.phase()).toBe(null);
        expect(g.signs()).toHaveLength(0);
        expect(g.world.mineSystem.getAvoidZonesForEntity(g.ours[0])).toHaveLength(0);
    });

    test("all stop, back out in their own tracks, and go round in one line", () => {
        const g = road(many(4, "main-tank"), [[30, 15, "minefield"]]);
        g.drive(60, () => g.phase() === "back");
        expect(g.signs()).toHaveLength(1);
        const were = g.ours.map((entity) => at(entity).x);
        const headings = g.ours.map((entity) => Math.cos(at(entity).rotation));
        g.drive(25, () => g.phase() !== "back");
        g.ours.forEach((entity, i) => {
            expect(at(entity).x).toBeLessThan(were[i] - T);
        });
        // Backwards: nobody turns round for it, other than the two at the blast, who had begun to already
        expect(g.ours.filter((entity, i) => Math.cos(at(entity).rotation) * headings[i] > 0.5).length).toBeGreaterThanOrEqual(2);
        expect(g.phase()).toBe("file");
        g.drive(120, () => g.alive().every(isThere()));
        expect(g.alive().filter(isThere())).toHaveLength(4);
        expect(g.ours.filter((entity) => healthOf(entity) < entity.getComponent(HealthComponent).maxHealth)).toHaveLength(1);
        expect(g.ours.some((entity) => movementOf(entity).teamHold || movementOf(entity).backShare > 0 || entity.getComponent(UnitComponent).teamStep)).toBe(false);
    });

    test.each([["the first", 30, 15], ["one in the middle", 30, 16.6], ["the last", 9, 15]])("%s", (_, x, y) => {
        const g = road(many(5, "light-tank"), [[x, y, "minefield"]], { start: 16 });
        g.drive(150, () => g.signs().length > 0 && g.alive().every(isThere()));
        expect(g.alive().filter(isThere())).toHaveLength(5);
    });

    test("the last of them lost doesn't keep the others", () => {
        const g = road([...many(3, "main-tank"), "scout"], [[30, 15, "minefield"]]);
        g.ours[0].getComponent(HealthComponent).currentHealth = 1;
        g.drive(150, () => g.alive().length === 3 && g.alive().every(isThere()));
        expect(g.alive().filter(isThere())).toHaveLength(3);
    });
});

describe("who finds mines", () => {
    test.each(["field-engineer", "breaching-tank"])("%s clears a lane, and all go through it", (type) => {
        const g = road([...many(4, "light-tank"), type], wall(30, 8, 23));
        let hasLane = false;
        g.drive(150, () => {
            hasLane ||= g.signs().some(({ lane }) => lane) || g.phase() === "clear";
            return hasLane && g.alive().every(isThere());
        });
        expect(hasLane).toBe(true);
        expect(g.alive().filter(isThere())).toHaveLength(5);
        expect(g.world.mineSystem.getActiveMines().length).toBeGreaterThan(5); // only the lane
    });

    test("the sign is gone once all of it is cleared", () => {
        const g = road([...many(3, "light-tank"), "field-engineer"], [[30, 15, "minefield"]]);
        g.drive(150, () => g.signs().length > 0);
        g.drive(150, () => g.alive().every(isThere()));
        expect(g.world.mineSystem.getActiveMines()).toHaveLength(0);
        expect(g.signs()).toHaveLength(0);
        expect(g.match.mineSigns).toBeUndefined();
    });
});

describe("the whole side knows", () => {
    test("a second team goes round the sign, and nobody of it is hit", () => {
        const g = road(many(3, "light-tank"), [[30, 15, "minefield"]]);
        g.drive(150, () => g.signs().length > 0 && g.alive().every(isThere()));
        const second = [0, 1, 2].map((i) => g.unit("light-tank", 14 - i * 2, 15));
        g.team(second, A);
        g.order("move", second, { x: 50 * T, y: 15.5 * T });
        g.drive(60);
        expect(second.map(healthOf)).toEqual(second.map((entity) => entity.getComponent(HealthComponent).maxHealth));
        expect(second.every(isThere(50))).toBe(true);
    });

    test("the other side is told nothing", () => {
        const g = road(many(2, "light-tank"), [[30, 15]]);
        g.drive(40, () => g.signs().length > 0);
        expect(g.world.mineSystem.signsOf(B)).toHaveLength(0);
    });
});

describe("no way round", () => {
    const blocked = () => {
        const g = road(many(3, "main-tank"), wall(30, 12, 19).map(([x, y]) => [x, y]), { rows: LANE });
        g.drive(100, () => g.phase() === "wait");
        return g;
    };

    test("they stop before it and ask once, and the same order again means drive through", () => {
        const g = blocked();
        expect(g.phase()).toBe("wait");
        g.drive(20);
        expect(g.asked).toHaveLength(1);
        expect(g.asked[0]).toMatchObject({ side: A });
        expect(g.alive().every((entity) => at(entity).x < 30 * T)).toBe(true);
        g.go();
        g.drive(60, () => g.alive().every(isThere()));
        expect(g.alive().filter(isThere()).length).toBeGreaterThan(0);
        expect(g.asked).toHaveLength(1);
    });

    test("another order is another order", () => {
        const g = blocked();
        g.order("move", g.ours, { x: 6 * T, y: 15.5 * T });
        g.drive(40);
        expect(g.alive().every(isThere(6))).toBe(true);
    });

    test("computer players drive on without asking", () => {
        const g = road(many(3, "main-tank"), wall(30, 12, 19), { rows: LANE });
        g.match.players = [{ id: A, isHuman: false }, { id: B, isHuman: false }];
        g.drive(150, () => g.signs().length > 0 && g.alive().every(isThere()));
        expect(g.asked).toHaveLength(0);
        expect(g.alive().filter(isThere()).length).toBeGreaterThan(0);
    });
});

test("under fire whoever is nearly through goes straight on", () => {
    const g = road(many(3, "main-tank"), [[30, 15, "minefield"]]);
    g.drive(60, () => at(g.ours[0]).x > 27 * T);
    Object.assign(at(g.ours[0]), { x: 32.2 * T, y: 15.5 * T });
    g.world.mineSystem.putSign(A, { x: 30.5 * T, y: 15.5 * T });
    for (const entity of g.ours) Object.assign(entity.getComponent(CombatComponent), { lastAttackedAtMs: g.world.simTimeMs, lastAttackerId: 9999 });
    g.drive(3, () => g.phase() === "back");
    const x = at(g.ours[0]).x;
    g.drive(2);
    expect(at(g.ours[0]).x).toBeGreaterThan(x);
    expect(movementOf(g.ours[0]).backShare).toBe(0);
});

test("a new order ends it at once", () => {
    const g = road(many(4, "main-tank"), [[30, 15, "minefield"]]);
    g.drive(60, () => g.phase() === "back");
    g.order("move", g.ours, { x: 20 * T, y: 24 * T });
    g.drive(0.2);
    expect(g.ours.some((entity) => movementOf(entity).backShare > 0 || entity.getComponent(UnitComponent).teamStep)).toBe(false);
    expect(g.ours.every((entity) => entity.getComponent(CommandComponent).commandTarget.y > 20 * T)).toBe(true);
});

test("signs move with the ground when the map grows, and count for the state", () => {
    const g = road(many(2, "light-tank"), []);
    const before = hashSimState(g.world);
    g.world.mineSystem.putSign(A, { x: 100, y: 200 });
    g.signs()[0].lane = { ax: 0, ay: 200, bx: 200, by: 200 };
    expect(hashSimState(g.world)).not.toBe(before);
    g.world.mineSystem.shiftPosition({ point: ({ x, y }) => ({ x: x + 48, y: y + 96 }) });
    expect(g.signs()[0]).toMatchObject({ x: 148, y: 296, lane: { ax: 48, ay: 296, bx: 248, by: 296 } });
});

test("in staged minefields half as many vehicles are lost as before", () => {
    const fields = {
        one: [[30, 15, "minefield"]], wall: wall(30, 11, 20),
        deep: Array.from({ length: 27 }, (_, i) => [29 + (i % 3) * 2, 11 + Math.floor(i / 3)]),
        belt: Array.from({ length: 18 }, (_, i) => [28 + (i % 3) * 2, 10 + Math.floor(i / 3) * 2])
    };
    const teams = [many(5, "scout"), many(5, "light-tank"), [...many(4, "light-tank"), "field-engineer"], [...many(4, "light-tank"), "breaching-tank"]];
    const [withIt, before] = [true, false].map((isOn) => {
        let lost = 0;
        for (const start of [13, 15]) for (const kinds of teams) for (const spots of Object.values(fields)) {
            const g = road(kinds, spots, { mined: isOn ? [A] : [], start });
            if (!isOn) g.world.mineSystem.putSign = () => {};
            g.drive(150, () => g.alive().every(isThere()));
            lost += 5 - g.alive().filter(isThere()).length;
        }
        return lost;
    });
    expect({ withIt, before, isHalf: withIt <= before * 0.5 }).toEqual({ withIt, before, isHalf: true });
}, 120000);
