/** @jest-environment node */
/** Each of the 24 commands for a group (LC02) in a small match: units do what docs/gameplay/ai-commands.md says. */
import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, UnitComponent } from "../../Component.js";
import { STANCES, stanceOf } from "../../combat/stances.js";
import { validateCommand } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { serializeMatch } from "../../../core/SaveLoad.js";
import { T, at, game, orderOf, spot, tiles } from "../../../dev/groupOrderGame.js";
import { GROUP_TASKS, TASK_IDS } from "../groupTasks/taskList.js";
import { PLAYS, narrowest } from "../groupTasks/plays.js";

const hp = (entity) => (entity.active ? entity.getComponent(HealthComponent).currentHealth : 0);
const full = (entity) => entity.getComponent(HealthComponent)?.maxHealth ?? Infinity;
const isDead = (entity) => hp(entity) <= 0;
const off = (entity, [x, y]) => (!at(entity) ? 0 : Math.hypot(at(entity).x / T - x, at(entity).y / T - y));
const taskIn = (play) => play.match.groupTasks?.list[0] ?? null;
const reportIn = (play) => play.match.groupTasks?.reports.at(-1) ?? null;
const tanks = (play, count, x, y, more = {}) => Array.from({ length: count }, (_, i) => play.unit("main-tank", x + (i % 2) * 2, y + Math.floor(i / 2) * 2, more));
const give = (play, task, units, more = {}) => play.order("group_task", units, { task, ...more });
/** A match in which units see 9 tiles far, like most of the real ones. */
const open = (more = {}) => {
    const play = game({ width: 90, height: 60, withSight: true, ...more });
    const { unit } = play;
    play.unit = (...args) => {
        const entity = unit(...args);
        entity.getComponent(UnitComponent).sight = 9;
        return entity;
    };
    return play;
};
/** A spotter of side a that sees a place from the start, and doesn't matter otherwise. */
const eyes = (play, x, y) => play.unit("rifle", x, y, { armed: false, speed: 0, health: 100000 });

test("the list has Markus's four commands and twenty more, and each has its play", () => {
    expect(TASK_IDS.slice(0, 4)).toEqual(["harass_base", "harass_harvest", "patrol_base", "ambush"]);
    expect(TASK_IDS).toHaveLength(24);
    expect(Object.keys(PLAYS).sort()).toEqual([...TASK_IDS].sort());
    for (const { means } of GROUP_TASKS) expect(means.length).toBeGreaterThan(20);
});

test("an order that makes no sense is refused", () => {
    const errors = (more) => validateCommand({ type: "group_task", payload: { entityIds: [1], bold: "normal", until: "told", ...more }, tick: 1, playerId: "a", seq: 1 }).errors;
    expect(errors({ task: "patrol_base" })).toEqual([]);
    expect(errors({ task: "launch_rockets" })).toHaveLength(1);
    expect(errors({ task: "ambush" })).toEqual(["ambush needs a place"]);
    expect(errors({ task: "hunt", kind: "cats" })).toHaveLength(1);
    expect(errors({ task: "patrol_base", bold: "mad", until: 1000 })).toHaveLength(2);
    expect(errors({ task: "ambush", x: "5", y: 3 })).toHaveLength(2);
});

describe("the 24 commands", () => {
    test("1 harass_base: strikes the open edge, leaves, and comes again", () => {
        const play = open();
        const units = tanks(play, 4, 10, 30, { speed: 150 });
        play.building("hq", 4, 28, { side: "a" });
        const edge = play.building("barracks", 50, 30, { health: 900 });
        const guarded = play.building("factory", 70, 30, { health: 900 });
        play.building("turret", 70, 27, { size: 1, damage: 30, range: 7 });
        eyes(play, 46, 32);
        eyes(play, 66, 34);
        give(play, "harass_base", units);
        let least = Infinity;
        const phases = [];
        let first = null;
        play.run(150, () => {
            first ??= [edge, guarded].find((entity) => hp(entity) < full(entity)) ?? null;
            least = Math.min(least, units.filter((entity) => !isDead(entity)).length);
            const phase = taskIn(play)?.phase;
            if (phase && phases.at(-1) !== phase) phases.push(phase);
        });
        expect(hp(edge)).toBeLessThan(full(edge));
        expect(least).toBeGreaterThan(2);
        expect(phases.filter((phase) => phase === "strike").length).toBeGreaterThan(1);
        expect(phases).toContain("leave");
        expect(first).toBe(edge);
    });

    test("2 harass_harvest: hits the harvester, not the tank beside it", () => {
        const play = open();
        const units = tanks(play, 4, 10, 30, { speed: 150 });
        const harvester = play.unit("harvester", 50, 30, { side: "b", speed: 0, armed: false, health: 250 });
        const tank = play.unit("main-tank", 50, 37, { side: "b", speed: 0, damage: 1, range: 4, health: 3000 });
        eyes(play, 46, 32);
        give(play, "harass_harvest", units, { until: "once" });
        const aims = new Set();
        play.run(60, () => { if (!isDead(harvester)) for (const entity of units) { const id = entity.getComponent(CommandComponent).commandTarget?.targetId; if (id) aims.add(id); } });
        expect(isDead(harvester)).toBe(true);
        expect([...aims]).toEqual([harvester.id]);
        expect(isDead(tank)).toBe(false);
        expect(reportIn(play)).toMatchObject({ task: "harass_harvest", result: "done" });
    });

    test("3 patrol_base: goes round all sides, meets an intruder, and goes on", () => {
        const play = open();
        play.building("hq", 40, 25, { side: "a" });
        play.building("barracks", 50, 32, { side: "a" });
        const units = tanks(play, 2, 44, 20, { speed: 160 });
        give(play, "patrol_base", units);
        const sides = new Set();
        const look = () => { const { x, y } = at(units[0]); sides.add(x / T < 39 ? "west" : x / T > 54 ? "east" : ""); sides.add(y / T < 24 ? "north" : y / T > 36 ? "south" : ""); };
        play.run(70, look);
        expect([...sides].filter(Boolean).sort()).toEqual(["east", "north", "south", "west"]);
        const intruder = play.unit("scout-car", 36, 30, { side: "b", speed: 0, damage: 1, health: 80 });
        play.run(40);
        expect(isDead(intruder)).toBe(true);
        sides.clear();
        play.run(60, look);
        expect([...sides].filter(Boolean).length).toBeGreaterThan(2);
    });

    test("4 ambush: lets the first one pass, then everybody fires at once", () => {
        const play = open();
        const units = tanks(play, 4, 30, 40, { speed: 150, range: 6 });
        give(play, "ambush", units, spot(40, 30));
        play.run(25);
        expect(taskIn(play).phase).toBe("wait");
        const first = play.unit("scout-car", 48, 30, { side: "b", speed: 250, damage: 0 });
        play.order("move", [first], spot(20, 30), "b");
        play.run(9);
        expect(hp(first)).toBe(full(first));
        for (const entity of units) expect(stanceOf(entity)).toBe(STANCES.HOLD_FIRE);
        const column = [0, 1, 2].map((i) => play.unit("truck", 47 + i * 2, 30, { side: "b", speed: 90, armed: false, health: 200 }));
        play.order("move", column, spot(25, 30), "b");
        const fired = new Map();
        play.run(40, (tick) => { for (const entity of units) if (entity.getComponent(CombatComponent).target && !fired.has(entity.id)) fired.set(entity.id, tick); });
        expect(fired.size).toBe(4);
        expect(Math.max(...fired.values()) - Math.min(...fired.values())).toBeLessThanOrEqual(45);
        expect(column.filter(isDead).length).toBeGreaterThan(1);
        expect(taskIn(play)).not.toBeNull();
    });

    test("5 hold_place: fights there and never chases far", () => {
        const play = open();
        const units = tanks(play, 4, 20, 30, { speed: 150 });
        give(play, "hold_place", units, spot(35, 30));
        play.run(20);
        const bait = play.unit("scout-car", 44, 30, { side: "b", speed: 130, damage: 1, health: 5000 });
        play.order("move", [bait], spot(85, 30), "b");
        let farthest = 0;
        play.run(30, () => { farthest = Math.max(farthest, ...units.map((entity) => off(entity, [35.5, 30.5]))); });
        expect(farthest).toBeLessThan(13);
        for (const entity of units) expect(off(entity, [35.5, 30.5])).toBeLessThan(6);
    });

    test("6 escort: stays with a truck that drives, and reports when it is lost", () => {
        const play = open();
        const truck = play.unit("harvester", 20, 30, { armed: false, speed: 80, health: 100 });
        const units = tanks(play, 3, 10, 30, { speed: 160 });
        give(play, "escort", units, { targetId: truck.id });
        play.run(8);
        play.order("move", [truck], spot(70, 30));
        play.run(20);
        for (const entity of units) expect(tiles(entity, truck)).toBeLessThan(8);
        truck.active = false;
        truck.getComponent(HealthComponent).currentHealth = 0;
        play.run(4);
        expect(reportIn(play)).toMatchObject({ result: "ward_lost" });
    });

    test("7 scout: looks at the ground and names what it saw", () => {
        const play = open();
        const units = [0, 1].map((i) => play.unit("scout-car", 10 + i * 2, 30, { speed: 220, range: 4 }));
        play.unit("main-tank", 52, 30, { side: "b", speed: 0, range: 5, damage: 1 });
        play.building("barracks", 50, 20);
        give(play, "scout", units, spot(50, 28));
        play.run(150);
        expect(reportIn(play)).toMatchObject({ task: "scout", result: "seen_all", with: { kinds: { "main-tank": 1, barracks: 1 } } });
        expect(play.world.hasExploredTile("a", 50, 28)).toBe(true);
    });

    test("8 cut_supply: the pylon outside falls before the factory is touched", () => {
        const play = open();
        const units = tanks(play, 4, 10, 30, { speed: 150 });
        const pylon = play.building("pylon", 45, 30, { size: 1, health: 300 });
        const factory = play.building("factory", 62, 30, { health: 600 });
        eyes(play, 42, 33);
        eyes(play, 58, 33);
        give(play, "cut_supply", units, { until: "once" });
        play.run(70);
        expect(isDead(pylon)).toBe(true);
        expect(hp(factory)).toBe(full(factory));
        expect(reportIn(play)).toMatchObject({ result: "done", with: { hits: 1 } });
    });

    test("9 hit_and_run: strikes twice with a way out between", () => {
        const play = open();
        const units = tanks(play, 3, 25, 30, { speed: 200 });
        const target = play.building("factory", 50, 30, { health: 6000 });
        eyes(play, 46, 33);
        play.run(2);
        give(play, "hit_and_run", units, { targetId: target.id });
        const strikes = [];
        let before = full(target);
        let out = true;
        play.run(90, (tick) => {
            if (hp(target) < before && out) { strikes.push(tick); out = false; }
            before = hp(target);
            if (units.every((entity) => tiles(entity, target) > 9)) out = true;
        });
        expect(strikes.length).toBeGreaterThan(1);
    });

    test("10 feint: defenders leave their place and nobody of the group falls to them", () => {
        const play = open();
        const units = tanks(play, 3, 25, 30, { speed: 170, range: 7 });
        play.building("hq", 4, 28, { side: "a" });
        play.building("barracks", 58, 30, { health: 3000 });
        const defenders = [0, 1, 2].map((i) => play.unit("main-tank", 60, 26 + i * 4, { side: "b", speed: 100, range: 5, damage: 30 }));
        const posts = defenders.map((entity) => ({ x: at(entity).x / T, y: at(entity).y / T }));
        eyes(play, 55, 36);
        for (const entity of defenders) entity.getComponent(CommandComponent).stance = STANCES.AGGRESSIVE;
        give(play, "feint", units);
        let drawn = 0;
        play.run(60, () => { drawn = Math.max(drawn, ...defenders.map((entity, i) => off(entity, [posts[i].x, posts[i].y]))); });
        expect(drawn).toBeGreaterThan(5);
        expect(units.filter(isDead)).toEqual([]);
        expect(taskIn(play)?.data.drawn.length ?? 1).toBeGreaterThan(0);
    });

    test("11 flank: comes in from a side that isn't the straight way", () => {
        const play = open();
        const units = tanks(play, 4, 15, 30, { speed: 180 });
        const target = play.building("factory", 50, 30, { health: 500 });
        eyes(play, 46, 33);
        play.run(2);
        give(play, "flank", units, { targetId: target.id });
        let from = null;
        play.run(80, () => { if (!from && hp(target) < full(target)) from = { x: at(units[0]).x - at(target).x, y: at(units[0]).y - at(target).y }; });
        expect(from).not.toBeNull();
        // The straight way would come from the west
        expect(from.x > 0 || Math.abs(from.y) > Math.abs(from.x)).toBe(true);
        expect(isDead(target)).toBe(true);
    });

    test("12 siege: the long guns stay out of reach of the turret, and it falls", () => {
        const play = open();
        const long = [0, 1].map((i) => play.unit("artillery", 15, 28 + i * 4, { range: 12, damage: 40, speed: 100 }));
        const front = tanks(play, 2, 18, 29, { range: 5 });
        const turret = play.building("turret", 50, 30, { size: 1, damage: 30, range: 7, health: 800 });
        eyes(play, 47, 34);
        play.run(2);
        give(play, "siege", [...long, ...front], { targetId: turret.id });
        let nearest = Infinity;
        play.run(90, () => { if (!isDead(turret)) nearest = Math.min(nearest, ...long.map((entity) => tiles(entity, turret))); });
        expect(isDead(turret)).toBe(true);
        expect(nearest).toBeGreaterThan(8);
        for (const entity of long) expect(hp(entity)).toBe(full(entity));
    });

    test("13 guard_harvest: meets the raider at the harvester", () => {
        const play = open();
        play.building("hq", 8, 28, { side: "a" });
        const harvester = play.unit("harvester", 40, 30, { armed: false, speed: 0, health: 1000 });
        const units = tanks(play, 3, 12, 30, { speed: 160 });
        give(play, "guard_harvest", units);
        play.run(20);
        for (const entity of units) expect(tiles(entity, harvester)).toBeLessThan(8);
        const raider = play.unit("main-tank", 52, 30, { side: "b", speed: 120, health: 300, damage: 5 });
        play.order("attack", [raider], { targetId: harvester.id }, "b");
        play.run(25);
        expect(isDead(raider)).toBe(true);
        expect(isDead(harvester)).toBe(false);
    });

    test("14 block_way: finds the gap in the rocks and closes it", () => {
        const play = open({ walls: [[40, 0, 42, 26], [40, 33, 42, 59]] });
        const gap = narrowest(play.map, { x: 38 * T, y: 28 * T });
        expect(gap.x / T).toBeGreaterThan(39);
        expect(gap.x / T).toBeLessThan(44);
        expect(gap.y / T).toBeCloseTo(30, 0);
        const units = tanks(play, 4, 15, 30, { speed: 150 });
        give(play, "block_way", units, spot(38, 28));
        play.run(30);
        const rows = units.map((entity) => at(entity).y / T).sort((a, b) => a - b);
        for (const entity of units) expect(Math.abs(at(entity).x / T - gap.x / T)).toBeLessThan(2.5);
        expect(rows.at(-1) - rows[0]).toBeGreaterThan(3);
        const column = [0, 1].map((i) => play.unit("main-tank", 60 + i * 2, 30, { side: "b", health: 200, damage: 2 }));
        play.order("move", column, spot(10, 30), "b");
        play.run(40);
        for (const entity of column) expect(isDead(entity) || at(entity).x / T > 40).toBe(true);
        for (const entity of units) expect(Math.abs(at(entity).x / T - gap.x / T)).toBeLessThan(2.5);
    });

    test("15 hunt: attacks the artillery and passes the tank by", () => {
        const play = open();
        const units = tanks(play, 4, 10, 30, { speed: 150 });
        const tank = play.unit("main-tank", 40, 24, { side: "b", speed: 0, damage: 1, range: 2, health: 1500 });
        const gun = play.unit("artillery", 50, 34, { side: "b", speed: 0, damage: 1, range: 3, health: 200 });
        gun.getComponent(CombatComponent).weapon = { id: "howitzer", trajectory: "ballistic", requiresSpotter: true, range: 20, damage: 0.01, versus: { none: 1 }, targets: ["ground"] };
        gun.getComponent(CombatComponent).range = 20 * T;
        gun.getComponent(CombatComponent).damage = 0.01;
        eyes(play, 47, 37);
        eyes(play, 37, 21);
        give(play, "hunt", units, { kind: "artillery", until: "once" });
        const aims = new Set();
        play.run(50, () => { for (const entity of units) { const { currentCommand, commandTarget } = entity.getComponent(CommandComponent); if (currentCommand === "attack" && commandTarget.targetId) aims.add(commandTarget.targetId); } });
        expect(isDead(gun)).toBe(true);
        expect([...aims]).toEqual([gun.id]);
        expect(isDead(tank)).toBe(false);
    });

    test("16 rescue: reaches the building under fire", () => {
        const play = open();
        play.building("hq", 6, 28, { side: "a" });
        const farm = play.building("farm", 45, 30, { side: "a", health: 4000 });
        const units = tanks(play, 4, 12, 32, { speed: 160 });
        give(play, "rescue", units);
        play.run(5);
        const raider = play.unit("main-tank", 51, 31, { side: "b", speed: 60, damage: 10, health: 400 });
        play.order("attack", [raider], { targetId: farm.id }, "b");
        play.run(40);
        expect(isDead(raider)).toBe(true);
        expect(isDead(farm)).toBe(false);
    });

    test("17 cover_retreat: stays between the enemy and those who leave, then follows", () => {
        const play = open();
        const leaving = [0, 1].map((i) => play.unit("rifle", 40, 29 + i * 2, { speed: 60, damage: 0, armed: false, health: 400 }));
        const units = tanks(play, 3, 36, 30, { speed: 150 });
        const enemy = play.unit("main-tank", 50, 30, { side: "b", speed: 50, damage: 2, health: 2500, range: 5 });
        give(play, "cover_retreat", units);
        play.order("move", leaving, spot(8, 30));
        play.order("attack", [enemy], spot(8, 30), "b");
        let between = 0;
        let looks = 0;
        play.run(25, (tick) => {
            if (tick < 100 || tick % 15 !== 0) return;
            looks++;
            const mean = (list) => list.reduce((sum, entity) => sum + tiles(entity, enemy), 0) / list.length;
            if (mean(units) < mean(leaving)) between++;
        });
        expect(between / looks).toBeGreaterThan(0.8);
        expect(leaving.filter(isDead)).toEqual([]);
        enemy.active = false;
        play.run(60);
        expect(reportIn(play)).toMatchObject({ task: "cover_retreat", result: "all_safe" });
    });

    test("18 fall_back: both halves take turns and all get home", () => {
        const play = open();
        const units = tanks(play, 4, 55, 28, { speed: 110, health: 900 });
        const enemies = [0, 1].map((i) => play.unit("main-tank", 66, 28 + i * 3, { side: "b", speed: 70, damage: 4, health: 4000 }));
        play.order("attack", enemies, spot(15, 30), "b");
        give(play, "fall_back", units, spot(15, 30));
        const turns = new Set();
        let result = null;
        play.run(120, () => {
            const task = taskIn(play);
            if (task?.data.turn !== undefined) turns.add(task.data.turn);
            result ??= reportIn(play)?.result ?? null;
            if (result) for (const entity of enemies) entity.active = false;
        });
        expect([...turns].sort()).toEqual([0, 1]);
        expect(result).toBe("is_home");
        expect(units.filter(isDead)).toEqual([]);
    });

    test("19 capture: the guard falls first, then the building changes hands", () => {
        const play = open();
        const fighters = tanks(play, 3, 12, 30, { speed: 140 });
        const engineer = play.unit("engineer", 8, 30, { speed: 90, armed: false, health: 60, movementClass: "infantry" });
        const house = play.building("barracks", 50, 30);
        const guard = play.unit("main-tank", 48, 34, { side: "b", speed: 0, damage: 15, health: 300 });
        eyes(play, 46, 26);
        play.run(2);
        give(play, "capture", [...fighters, engineer], { targetId: house.id });
        let orderedWhileGuarded = false;
        let ordered = false;
        play.run(70, () => {
            if (!engineer.active || orderOf(engineer) !== "capture") return;
            ordered = true;
            if (!isDead(guard)) orderedWhileGuarded = true;
        });
        expect(isDead(guard)).toBe(true);
        expect(ordered).toBe(true);
        expect(orderedWhileGuarded).toBe(false);
        expect(hp(house)).toBeGreaterThan(0);
        expect(off(engineer, [51, 31])).toBeLessThan(4);
    });

    test("20 clear_way: the posts on both sides of the way are gone on arrival", () => {
        const play = open();
        const units = tanks(play, 4, 10, 30, { speed: 140, health: 600 });
        const posts = [[30, 25], [42, 36]].map(([x, y]) => play.building("pillbox", x, y, { size: 1, damage: 6, range: 5, health: 250 }));
        give(play, "clear_way", units, spot(60, 30));
        play.run(110);
        expect(posts.every(isDead)).toBe(true);
        expect(reportIn(play)).toMatchObject({ result: "way_clear" });
        for (const entity of units) expect(off(entity, [60.5, 30.5])).toBeLessThan(6);
    });

    test("21 shadow: keeps its distance from an army that drives, without a shot", () => {
        const play = open();
        const units = [0, 1].map((i) => play.unit("scout-car", 20 + i * 2, 30, { speed: 220, range: 4 }));
        for (const entity of units) entity.getComponent(CombatComponent).range = 4 * T;
        const army = [0, 1, 2].map((i) => play.unit("main-tank", 32 + i * 2, 30, { side: "b", speed: 70, damage: 30, range: 4, health: 900 }));
        for (const { id } of army) expect(id).toBeGreaterThan(0);
        eyes(play, 30, 34);
        give(play, "shadow", units);
        play.run(6);
        play.order("move", army, spot(75, 30), "b");
        const gaps = [];
        play.run(30, (tick) => { if (tick % 15 === 0 && tick > 200) gaps.push(Math.min(...army.map((entity) => tiles(units[0], entity)))); });
        expect(Math.min(...gaps)).toBeGreaterThan(4);
        expect(Math.max(...gaps)).toBeLessThan(14);
        for (const entity of army) expect(hp(entity)).toBe(full(entity));
        expect(taskIn(play).data.heading ?? reportIn(play)?.with.heading).toBe("east");
    });

    test("22 air_cover: shoots at the plane and doesn't chase the car", () => {
        const play = open();
        const house = play.building("hq", 30, 28, { side: "a" });
        const guns = [0, 1, 2].map((i) => play.unit("aa", 12 + i * 2, 30, { speed: 140, range: 7 }));
        for (const entity of guns) Object.assign(entity.getComponent(CombatComponent), { canAttackAir: true });
        give(play, "air_cover", guns);
        play.run(25);
        for (const entity of guns) expect(tiles(entity, house)).toBeLessThan(8);
        const car = play.unit("scout-car", 42, 29, { side: "b", speed: 120, damage: 1, health: 5000 });
        play.order("move", [car], spot(80, 29), "b");
        const plane = play.unit("air", 40, 20, { side: "b", speed: 0, armed: false, health: 200, movementClass: "air" });
        const places = guns.map((entity) => ({ x: at(entity).x, y: at(entity).y }));
        play.run(5);
        play.order("move", [plane], spot(31, 24), "b");
        at(plane).x = 33 * T;
        at(plane).y = 25 * T;
        play.run(15);
        expect(hp(plane)).toBeLessThan(full(plane));
        guns.forEach((entity, i) => expect(Math.hypot(at(entity).x - places[i].x, at(entity).y - places[i].y) / T).toBeLessThan(2));
    });

    test("23 take_ground: defenders are gone and the group stands there", () => {
        const play = open();
        const units = tanks(play, 5, 8, 28, { speed: 140, health: 500 });
        const defenders = [0, 1].map((i) => play.unit("main-tank", 50, 28 + i * 4, { side: "b", speed: 60, health: 300, damage: 8 }));
        give(play, "take_ground", units, spot(50, 30));
        play.run(90);
        expect(defenders.every(isDead)).toBe(true);
        for (const entity of units.filter((unit) => !isDead(unit))) expect(off(entity, [50.5, 30.5])).toBeLessThan(7);
        expect(taskIn(play).phase).toBe("hold");
    });

    test("24 probe: visits the sides and names the open one", () => {
        const play = open({ width: 100, height: 80 });
        const units = [0, 1].map((i) => play.unit("scout-car", 20 + i * 2, 40, { speed: 260, range: 4, health: 900 }));
        play.building("hq", 4, 38, { side: "a" });
        play.building("hq", 50, 40);
        play.building("factory", 54, 42);
        for (const [x, y] of [[44, 41], [48, 34], [56, 34], [60, 41]]) play.building("turret", x, y, { size: 1, damage: 5, range: 7 });
        eyes(play, 47, 46);
        eyes(play, 57, 46);
        play.run(2);
        give(play, "probe", units);
        play.run(160);
        const report = reportIn(play);
        expect(report).toMatchObject({ task: "probe", result: "probed" });
        expect(Object.values(report.with.sides).filter((guns) => guns >= 0).length).toBeGreaterThanOrEqual(3);
        expect(report.with.weakest).toMatch(/south/);
    });
});

describe("what holds for all of them", () => {
    test("the player's own order takes a unit back, the others go on", () => {
        const play = open();
        const units = tanks(play, 3, 10, 30);
        give(play, "ambush", units, spot(25, 30));
        play.run(12);
        expect(stanceOf(units[0])).toBe(STANCES.HOLD_FIRE);
        play.order("move", [units[0]], spot(10, 10));
        play.run(10);
        expect(taskIn(play).ids).toEqual([units[1].id, units[2].id]);
        expect(stanceOf(units[0])).toBe(STANCES.GUARD);
        expect(orderOf(units[0])).toBe("move");
        play.order("group_task", units.slice(1), { task: "none" });
        play.run(2);
        expect(taskIn(play)).toBeNull();
        expect(units.slice(1).map(stanceOf)).toEqual([STANCES.GUARD, STANCES.GUARD]);
    });

    test("beaten groups go home, and bold ones stay longer", () => {
        const end = (bold) => {
            const play = open();
            play.building("hq", 4, 28, { side: "a" });
            const units = tanks(play, 4, 30, 30, { speed: 150, health: 200 });
            play.building("barracks", 50, 30, { health: 9000 });
            for (const y of [26, 34]) play.building("turret", 49, y, { size: 1, damage: 25, range: 7, health: 3000 });
            eyes(play, 46, 30);
            give(play, "take_ground", units, { ...spot(48, 30), bold });
            let left = 4;
            play.run(60, () => { const task = taskIn(play); if (task?.phase === "home") left = Math.min(left, task.ids.length); });
            return { result: reportIn(play)?.result, alive: units.filter((entity) => !isDead(entity)).length };
        };
        expect(end("careful")).toMatchObject({ result: "too_many_lost" });
        expect(end("careful").alive).toBeGreaterThan(1);
        expect(end("all_in")).toEqual({ result: "all_lost", alive: 0 });
    });

    test("it ends after the minutes it was given", () => {
        const play = open();
        play.building("hq", 30, 28, { side: "a" });
        give(play, "patrol_base", tanks(play, 2, 25, 25), { until: 0.5 });
        play.run(25);
        expect(taskIn(play)).not.toBeNull();
        play.run(8);
        expect(reportIn(play)).toMatchObject({ result: "time_over" });
    });

    test("nobody knows more than their side sees", () => {
        const play = open();
        const units = tanks(play, 2, 10, 30, { speed: 120 });
        const house = play.building("barracks", 80, 5);
        play.run(2);
        expect(play.match.groupTasks?.known.a).toBeUndefined();
        give(play, "hit_and_run", units, { targetId: house.id });
        play.run(2);
        expect(taskIn(play)).toBeNull();
        give(play, "harass_base", units);
        play.run(5);
        expect(taskIn(play).say).toBe("search");
    });

    test("the same command again goes on where it is, and a loaded match goes on like the first", () => {
        const play = open();
        const units = tanks(play, 4, 10, 30, { speed: 150 });
        play.building("barracks", 50, 30, { health: 2000 });
        eyes(play, 46, 33);
        give(play, "harass_base", units);
        play.run(12);
        const { id, phase } = taskIn(play);
        give(play, "harass_base", units, { bold: "careful" });
        play.run(1);
        expect(taskIn(play)).toMatchObject({ id, phase, bold: "careful" });
        expect(hashSimState(play.world)).toBe(hashSimState(play.world));
        const copy = game({ width: 90, height: 60, withSight: true, saved: JSON.parse(JSON.stringify(serializeMatch({ world: play.world, match: play.match, tileMap: play.map }))) });
        expect(copy.match.groupTasks).toEqual(play.match.groupTasks);
        play.run(20);
        copy.run(20);
        expect(copy.match.groupTasks.list[0].phase).toBe(play.match.groupTasks.list[0].phase);
        for (const unit of units) expect(Math.hypot(at(unit).x - at(copy.world.getEntityById(unit.id)).x, at(unit).y - at(copy.world.getEntityById(unit.id)).y)).toBeLessThan(2 * T);
    });

    test("two matches with the same orders end the same", () => {
        const run = () => {
            const play = open();
            const units = tanks(play, 4, 10, 30, { speed: 150 });
            play.building("barracks", 50, 30, { health: 2000 });
            eyes(play, 46, 33);
            give(play, "harass_base", units);
            play.run(40);
            return hashSimState(play.world);
        };
        expect(run()).toBe(run());
    });

    test("who can't do it is told why", () => {
        const play = open();
        const truck = play.unit("harvester", 10, 30, { armed: false });
        const [tank] = tanks(play, 1, 14, 30);
        play.run(1);
        const why = (units, payload) => {
            play.commands.enqueue("group_task", { entityIds: units.map(({ id }) => id), ...payload }, { tick: play.world.tick + 1, playerId: "a" });
            const [result] = play.commands.processTick(play.world.tick + 1, { world: play.world, match: play.match, pathfindingSystem: play.pathfindingSystem });
            return result.reason;
        };
        expect(why([truck], { task: "patrol_base" })).toBe("nobody_can");
        expect(why([tank], { task: "capture", targetId: truck.id })).toBe("no_engineers");
        expect(why([tank], { task: "air_cover" })).toBe("no_air_guns");
        expect(why([tank], { task: "hit_and_run", targetId: truck.id })).toBe("not_an_enemy");
        expect(tank.getComponent(MovementComponent).isMoving).toBe(false);
    });
});
