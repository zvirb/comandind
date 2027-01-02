/**
 * @jest-environment node
 *
 * U58: soldiers look into a town, a wood, a pass or over a bridge before the tanks drive in, with the real units.
 */
import { BuildingComponent, CombatComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { aliveOf, at, field, lossOf, rollOf, T } from "../../../dev/teamFight.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { createTownInfluenceState } from "../../../game/townInfluence.js";
import { TransportComponent, boardPassenger } from "../../transport/UnitTransportSystem.js";

const [A, B] = ["factionA", "factionB"];
const many = (count, type) => Array(count).fill(type);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const isOnFoot = (entity) => movementOf(entity).movementClass === "infantry";

const WIDTH = 80;
const line = (...parts) => parts.map(([length, c]) => c.repeat(length)).join("").padEnd(WIDTH, ".");
/** A road along rows 11 to 13, and from x 30 to 44 something on both sides of it. */
const between = (c, road = ".") => Array.from({ length: 25 }, (_, y) => (y >= 11 && y <= 13 ? line([30, "."], [14, road]) : line([30, "."], [14, c])));
const LAND = {
    wood: between("^"),
    pass: between("#"),
    bridge: Array.from({ length: 25 }, (_, y) => (y >= 11 && y <= 13 ? line([30, "."], [10, "b"]) : line([30, "."], [10, "~"]))),
    open: between("."),
    town: between(".")
};

/** A team that drives east along row 12. Nobody sees further than their own eyes. */
function road(kinds, land, { foes = [], checks = [A], seed = 1, goal = 66, startX = 14, trust = null, mined = [] } = {}) {
    const g = field({ acts: [], checks, mined, seed, rows: LAND[land] });
    if (land === "town") {
        for (const [x, y] of [[31, 8], [35, 8], [40, 8], [31, 15], [36, 15], [41, 15]]) {
            const house = g.world.createEntity();
            house.addComponent(new TransformComponent((x + 1) * T, (y + 1) * T));
            house.addComponent(new HealthComponent(250, "wood"));
            house.addComponent(Object.assign(new BuildingComponent("n-1950-chalet", "neutral", 0, "neutral"), { isCivilian: true, townId: "t1", constructing: false }));
            g.map.setBuildingOccupancy(house.id, x, y, 2, 2);
        }
        g.match.neutralTowns = [{ id: "t1", influenceState: createTownInfluenceState(trust === null ? {} : { deedsTrust: { [A]: trust } }) }];
    }
    const ours = kinds.map((type, i) => g.unit(type, startX - Math.floor(i / 3) * 1.7, 10.8 + (i % 3) * 1.2));
    const bad = foes.map(([type, x, y]) => g.unit(type, x, y, B));
    const sideOf = (entity) => entity.getComponent(UnitComponent)?.faction;
    g.world.canSeeEntity = (side, entity) => !at(entity) || sideOf(entity) === side || [...g.world.entities].some((one) => one.active && at(one) && sideOf(one) === side
        && Math.hypot(at(one).x - at(entity).x, at(one).y - at(entity).y) < (one.getComponent(UnitComponent).sight || 7) * T);
    g.team(ours, A);
    if (bad.length > 0) g.order("stance", bad, { stance: "hold" }, B);
    const go = (more = {}, x = goal) => g.order("move", ours, { x: x * T, y: 12.5 * T, ...more });
    go();
    const roll = rollOf(ours);
    const notes = () => Object.values(g.match.teamwork?.groups ?? {}).map((group) => group.notes.check).find(Boolean) ?? null;
    const isThere = (entity) => Math.abs(at(entity).x / T - goal) < 5;
    return { ...g, ours, bad, roll, go, notes, isThere, alive: () => aliveOf(g.world, roll), phase: () => notes()?.phase ?? null };
}

/** Who was first beyond x 31, how long vehicles stood, and the most of them on the place at once. */
function drive(g, { seconds = 150, until = null } = {}) {
    const phases = [];
    let [first, steps, most] = [null, 0, 0];
    const isIn = (entity) => at(entity).x > 30 * T && at(entity).x < 40 * T;
    g.run(seconds, () => {
        const phase = g.phase();
        if (phase && phase !== phases.at(-1)) phases.push(phase);
        const ours = [...g.world.entities].filter((one) => one.active && one.getComponent(UnitComponent)?.faction === A);
        if (ours.some((entity) => movementOf(entity).teamHold && !isOnFoot(entity))) steps++;
        first ??= ours.find((entity) => at(entity).x > 31 * T)?.getComponent(UnitComponent).unitType ?? null;
        most = Math.max(most, ours.filter((entity) => !isOnFoot(entity) && isIn(entity)).length);
        return until ? until() : g.alive().every(g.isThere);
    });
    return { phases, first, seconds: steps / 15, most };
}
const isFree = (units) => units.every((entity) => !entity.active || (!movementOf(entity).teamHold && movementOf(entity).teamCap === null && !entity.getComponent(UnitComponent).teamStep
    && (entity.getComponent(CombatComponent)?.watchRad ?? 0) === 0));
const SQUAD = [...many(3, "main-tank"), ...many(4, "rifle")];

describe("who goes first", () => {
    test.each(["town", "wood", "pass", "bridge"])("soldiers look into a %s, then all drive on", (land) => {
        const g = road(SQUAD, land);
        const { phases, first, seconds, most } = drive(g);
        expect(phases).toEqual(land === "bridge" ? ["go", "cross", "done"] : ["go", "done"]);
        expect(first).toBe("rifle");
        expect(seconds).toBeGreaterThan(4);
        expect(seconds).toBeLessThan(land === "bridge" ? 60 : 31);
        expect(g.alive().filter(g.isThere)).toHaveLength(7);
        expect(isFree(g.ours)).toBe(true);
        if (land === "bridge") expect(most).toBe(1);
    });

    test("nobody stops in open country", () => {
        expect(drive(road(SQUAD, "open"))).toMatchObject({ phases: [], seconds: 0 });
    });

    test("without soldiers a light car looks, but not over a bridge", () => {
        expect(drive(road([...many(3, "main-tank"), "patrol-car"], "wood"))).toMatchObject({ phases: ["go", "done"], first: "patrol-car" });
        expect(drive(road([...many(3, "main-tank"), "patrol-car"], "bridge")).phases).toEqual(["slow", "done"]);
    });

    test("tanks alone drive through more slowly with their guns to both sides", () => {
        const g = road(many(4, "main-tank"), "wood");
        const sides = new Set();
        let pace = Infinity;
        const { phases, seconds } = drive(g, { until: () => {
            if (g.phase() === "slow") for (const entity of g.ours) {
                sides.add(Math.sign(entity.getComponent(CombatComponent).watchRad));
                pace = Math.min(pace, movementOf(entity).teamCap / movementOf(entity).speed);
            }
            return g.alive().every(g.isThere);
        } });
        expect(phases).toEqual(["slow", "done"]);
        expect([...sides].sort()).toEqual([-1, 1]);
        expect(pace).toBeCloseTo(0.85);
        expect(seconds).toBe(0);
        expect(isFree(g.ours)).toBe(true);
    });

    test("soldiers get out of their carrier, look, and get in again", () => {
        const g = road([...many(3, "main-tank"), "apc"], "wood");
        const carrier = g.ours[3].getComponent(TransportComponent);
        const riders = many(4, "rifle").map(() => g.unit("rifle", 5, 5));
        for (const rider of riders) expect(boardPassenger(g.world, g.ours[3], rider).ok).toBe(true);
        let out = 0;
        const { phases, first } = drive(g, { until: () => {
            out = Math.max(out, riders.filter(({ active }) => active).length);
            return g.alive().every(g.isThere);
        } });
        expect(phases).toEqual(["go", "board", "done"]);
        expect(first).toBe("rifle");
        expect(out).toBe(4);
        expect(carrier.passengerIds).toHaveLength(4);
    });
});

describe("when nobody checks", () => {
    test("where one of the side was in the last three minutes", () => {
        const g = road(SQUAD, "wood");
        drive(g);
        const back = (seconds) => {
            g.run(seconds);
            g.go({}, 14);
            const { phases } = drive(g, { until: () => g.alive().every((entity) => at(entity).x < 20 * T) });
            return phases;
        };
        expect(back(1)).toEqual([]);
        g.go();
        g.run(60);
        expect(Object.keys(g.match.teamwork.beenTo[A]).length).toBeGreaterThan(0);
        expect(back(190)).toContain("go");
        g.run(200);
        expect(g.match.teamwork.beenTo?.[A]).toBeUndefined();
    });

    test("in a town that trusts the side, or beside an own building", () => {
        expect(drive(road(SQUAD, "town", { trust: 60 })).phases).toEqual([]);
        const g = road(SQUAD, "town");
        const own = g.world.createEntity();
        own.addComponent(new TransformComponent(33 * T, 17 * T));
        own.addComponent(new BuildingComponent("barracks", A, 0, A));
        g.map.setBuildingOccupancy(own.id, 32, 15, 2, 2);
        expect(g.check.kindAt({ x: 33 * T, y: 12.5 * T, ux: 1, uy: 0 }, A)).toBeNull();
        expect(g.check.kindAt({ x: 41.5 * T, y: 12.5 * T, ux: 1, uy: 0 }, A)).toBe("town");
    });

    test("on an order to go fast", () => {
        const g = road(SQUAD, "wood", { checks: [] });
        g.go({ fast: true });
        g.run(1);
        g.check.look = Object.getPrototypeOf(g.check).look;
        expect(drive(g).phases).toEqual([]);
    });
});

describe("what they find", () => {
    const AMBUSH = [["rocket", 33, 9.5], ["rocket", 34, 15.5], ["rocket", 36, 9.5]];

    test("goes on the map of their side, and the vehicles shoot from the edge", () => {
        const g = road([...many(3, "main-tank"), ...many(4, "rifle")], "wood", { foes: AMBUSH });
        let deepest = 0;
        drive(g, { until: () => {
            if (g.phase() === "found") deepest = Math.max(deepest, ...g.alive().filter((entity) => !isOnFoot(entity)).map((entity) => at(entity).x / T));
            return g.phase() === "done";
        } });
        expect(g.match.scouting.finds[A].length).toBeGreaterThan(0);
        expect(g.match.scouting.finds[A][0]).toMatchObject({ type: "rocket" });
        expect(g.match.scouting.finds[B]).toBeUndefined();
        expect(deepest).toBeLessThan(30);
        expect(aliveOf(g.world, g.roll.slice(0, 3))).toHaveLength(3);
    });

    test("a hidden car that they pass is not found", () => {
        const g = road(SQUAD, "wood", { foes: [["mirage-raider", 42, 20]] });
        g.order("stance", g.bad, { stance: "hold_fire" }, B);
        const { phases } = drive(g);
        expect(phases).toEqual(["go", "done"]);
        expect(g.match.scouting?.finds?.[A] ?? []).toHaveLength(0);
    });

    test("an engineer clears the mines on a bridge before anybody drives over it", () => {
        const g = road([...many(3, "main-tank"), ...many(2, "rifle"), "field-engineer"], "bridge");
        for (const x of [33, 37]) g.world.mineSystem.spawnMineEntity({ kind: "minefield", x: (x + 0.5) * T, y: 12.5 * T, faction: B });
        drive(g);
        expect(g.world.mineSystem.getActiveMines()).toHaveLength(0);
        expect(g.alive().filter((entity) => !isOnFoot(entity))).toHaveLength(3);
        expect(g.alive().filter((entity) => !isOnFoot(entity)).every((entity) => entity.getComponent(HealthComponent).currentHealth === entity.getComponent(HealthComponent).maxHealth)).toBe(true);
    });
});

test("no place takes longer than half a minute", () => {
    const g = road(SQUAD, "wood");
    g.run(60, () => g.phase() === "go");
    for (const { id } of g.notes().lookers) g.world.getEntityById(id).getComponent(MovementComponent).speed = 1; // they don't get there
    let [held, phase] = [0, "go"];
    g.run(90, () => {
        if (g.ours.slice(0, 3).some((entity) => movementOf(entity).teamHold)) held++;
        phase = g.phase();
        return phase === null;
    });
    expect(phase).toBeNull();
    expect(held / 15).toBeLessThanOrEqual(31);
    expect(isFree(g.ours)).toBe(true);
});

test("a new order ends the check at once, and nobody is left standing", () => {
    const g = road(SQUAD, "wood");
    g.run(60, () => g.ours.slice(0, 3).some((entity) => movementOf(entity).teamHold));
    g.go({}, 8);
    g.run(1);
    expect(isFree(g.ours)).toBe(true);
    g.run(60);
    expect(g.alive().every((entity) => at(entity).x < 16 * T)).toBe(true);
});

test("the same drive gives the same match, and squares are part of its hash", () => {
    const hashes = [1, 2].map(() => {
        const g = road(SQUAD, "town", { foes: [["rocket", 36, 15]] });
        g.run(45);
        return hashSimState(g.world);
    });
    expect(hashes[0]).toBe(hashes[1]);
    const g = road(SQUAD, "wood");
    g.run(30);
    const before = JSON.stringify(g.teamwork.hash());
    g.match.teamwork.beenTo[A]["99,99"] = 5;
    expect(JSON.stringify(g.teamwork.hash())).not.toBe(before);
});

test("in staged ambushes fewer than two thirds as many vehicles are lost", () => {
    const AMBUSHES = [
        [["rocket", 33, 9.5], ["rocket", 34, 15.5], ["rocket", 36, 9.5], ["rocket", 37, 15.5], ["rocket", 39, 9.5], ["rocket", 40, 15.5]],
        [["mirage-raider", 42, 10], ["mirage-raider", 43, 15], ["rocket", 37, 9.5], ["rocket", 38, 15.5]]
    ];
    const lost = [0, 0];
    const cost = [0, 0];
    for (const kinds of [SQUAD, [...many(4, "main-tank"), ...many(2, "rifle"), ...many(2, "rocket")]]) {
        const cars = kinds.filter((kind) => kind === "main-tank").length;
        for (const land of ["wood", "town", "bridge"]) for (const ambush of AMBUSHES) for (const seed of [1, 2]) {
            [[], [A]].forEach((checks, i) => {
                const foes = ambush.map(([kind, x, y]) => [kind, x + (land === "bridge" ? 8 : 0), y]);
                const g = road(kinds, land, { foes, checks, seed });
                drive(g, { seconds: 110 });
                lost[i] += cars - aliveOf(g.world, g.roll.slice(0, cars)).length;
                cost[i] += lossOf(g.world, g.roll);
            });
        }
    }
    expect(lost[1]).toBeLessThan(lost[0] * 2 / 3);
    expect(cost[1]).toBeLessThan(cost[0]);
});
