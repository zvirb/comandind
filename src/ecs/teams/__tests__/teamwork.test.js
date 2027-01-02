/** U51: who acts as a team, how well, and which behaviour may run. */
import { AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, UnitComponent } from "../../Component.js";
import { EmotionComponent } from "../../emotion/EmotionComponent.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { serializeMatch } from "../../../core/SaveLoad.js";
import { game, orderOf, spot } from "../../../dev/groupOrderGame.js";
import { THINK_STEPS, TeamworkSystem } from "../TeamworkSystem.js";
import { TEAM_BEHAVIOURS, actsWith, averageTeamwork, levelOf, settingsOf, teamworkOf } from "../teamwork.js";

const unitOf = (entity) => entity.getComponent(UnitComponent);
const ids = (entities) => entities?.map(({ id }) => id) ?? null;
const drill = (entities, teamwork) => entities.forEach((entity) => (unitOf(entity).teamwork = teamwork));

/** A match with a team of `count`, perfect at it, whose behaviours are in `log`. */
function teamGame({ count = 4, behaviours = ["shield"], teamwork = 1000, chance = null, ...options } = {}) {
    const g = game(options);
    const system = g.world.teamworkSystem;
    if (chance !== null) system.rules = { ...system.rules, levels: system.rules.levels.map((level) => ({ ...level, chance })) };
    const log = [];
    const situations = {};
    const add = (id, share = 1) => system.register({
        id,
        look: () => situations[id] ?? null,
        act: (group) => (log.push([id, g.world.tick, ids(group.members)]), share),
        end: (entities) => log.push([`${id} ends`, g.world.tick, ids(entities)])
    });
    for (const id of behaviours) add(id);
    const units = Array.from({ length: count }, (_, i) => g.unit("tank", 10 + i * 2, 10));
    const team = (action, payload = {}) => g.order("team", payload.units ?? [], { action, ...payload, units: undefined });
    const make = (members) => { team("make", { units: members }); g.run(1 / 15); };
    if (count > 0) make(units);
    drill(units, teamwork);
    const last = () => log[log.length - 1]?.[0] ?? null;
    return { ...g, system, log, situations, add, units, team, make, last, stateOf: () => g.match.teamwork?.groups["T1@a"] };
}

describe("who acts as a team", () => {
    test("a team, or two with the same patrol, ward, convoy or scouting order; nobody else, however near", () => {
        const g = game();
        const [a, b, c, d] = [10, 12, 14, 16].map((x) => g.unit("tank", x, 10));
        g.order("move", [a, b, c, d], spot(40, 10));
        g.run(1);
        expect([a, b, c, d].map((unit) => actsWith(g.world, unit))).toEqual([null, null, null, null]);
        g.order("patrol", [a, b], spot(30, 10));
        g.order("patrol", [c], spot(30, 14));
        g.run(1);
        expect(ids(actsWith(g.world, a))).toEqual(ids([a, b]));
        expect(actsWith(g.world, c)).toBeNull();
        g.order("patrol", [c], spot(30, 10)); // sent later, to the same place
        g.run(1);
        expect(ids(actsWith(g.world, c))).toEqual(ids([a, b, c]));
        g.order("guard", [b, c], { targetId: d.id });
        g.run(1);
        expect(actsWith(g.world, a)).toBeNull();
        expect(ids(actsWith(g.world, b))).toEqual(ids([b, c]));
        g.order("convoy", [a, d], spot(40, 10));
        g.order("scout", [b, c], spot(60, 20));
        g.run(1);
        expect([a, b].map((unit) => ids(actsWith(g.world, unit)))).toEqual([ids([a, d]), ids([b, c])]);
        g.order("team", [a, b], { action: "make" });
        g.run(1);
        expect(ids(actsWith(g.world, b))).toEqual(ids([a, b]));
        expect(actsWith(g.world, c)).toBeNull();
    });

    test("two sides with a patrol to the same place are two groups", () => {
        const g = game();
        const own = [g.unit("tank", 10, 10), g.unit("tank", 12, 10)];
        const other = [g.unit("tank", 60, 10, { side: "b" }), g.unit("tank", 62, 10, { side: "b" })];
        g.order("patrol", own, spot(30, 10));
        g.order("patrol", other, spot(30, 10), "b");
        g.run(0.5);
        expect(ids(actsWith(g.world, own[0]))).toEqual(ids(own));
        expect(ids(actsWith(g.world, other[0]))).toEqual(ids(other));
    });

    test("who is in panic, dead or in a carrier acts for itself", () => {
        const g = teamGame({ count: 3, behaviours: [] });
        const [a, b, c] = g.units;
        a.addComponent(Object.assign(new EmotionComponent(), { panickingUntilMs: g.world.simTimeMs + 5000 }));
        expect(actsWith(g.world, a)).toBeNull();
        expect(ids(actsWith(g.world, b))).toEqual(ids([b, c]));
        c.active = false;
        expect(actsWith(g.world, b)).toBeNull();
    });

    test("without a team and such an order the match stays exactly as it was", () => {
        const play = (withTeamwork) => {
            const g = game({ withTeamwork });
            const own = [0, 1, 2].map((i) => g.unit("tank", 10 + i, 10));
            const enemy = [0, 1, 2].map((i) => g.unit("tank", 30 + i, 12, { side: "b" }));
            g.world.teamworkSystem?.register({ id: "shield", look: () => ({ about: "all the time" }), act: () => {} });
            g.order("move", own, spot(28, 11));
            g.order("attack", enemy, { targetId: own[0].id }, "b");
            const hashes = [];
            g.run(20, () => hashes.push(hashSimState(g.world)));
            return [hashes, g.match.teamwork];
        };
        const [hashes, state] = play(true);
        expect(state).toBeUndefined();
        expect(hashes).toEqual(play(false)[0]);
    });
});

describe("how well", () => {
    test("the levels of the table, and a straight line between them", () => {
        expect([0, 300, 600, 1000].map((n) => levelOf(n))).toEqual([
            { index: 0, name: "Fresh", chance: 0.4, reactMs: 2500 }, { index: 1, name: "Drilled", chance: 0.6, reactMs: 1800 },
            { index: 2, name: "Practised", chance: 0.8, reactMs: 1100 }, { index: 3, name: "As one", chance: 0.95, reactMs: 500 }
        ]);
        expect(levelOf(150)).toMatchObject({ name: "Fresh", chance: 0.5, reactMs: 2150 });
        expect(levelOf(999).name).toBe("Practised");
    });

    test("1,000 situations on each level work about as often as the table says", () => {
        const share = (teamwork) => {
            const g = teamGame({ count: 2, teamwork });
            const members = g.units;
            let hits = 0;
            for (let i = 0; i < 1000; i++) {
                const state = { rolls: {} };
                g.system.works({ teamwork: averageTeamwork(members), now: i }, state, "shield", { enemies: [], about: "x" });
                if (state.rolls.shield.isHit) hits++;
            }
            return hits / 1000;
        };
        expect(share(0)).toBeCloseTo(0.4, 1);
        expect(share(300)).toBeCloseTo(0.6, 1);
        expect(share(600)).toBeCloseTo(0.8, 1);
        expect(share(1000)).toBeGreaterThan(0.92);
    });

    test("one recruit lowers the average a little, ten lower it a lot", () => {
        const g = game();
        const old = Array.from({ length: 10 }, (_, i) => g.unit("tank", 5 + i, 5));
        const fresh = Array.from({ length: 10 }, (_, i) => g.unit("tank", 5 + i, 8));
        drill(old, 1000);
        expect(averageTeamwork([...old, fresh[0]])).toBe(909);
        expect(averageTeamwork([...old, ...fresh])).toBe(500);
        expect(averageTeamwork([])).toBe(0);
    });

    test("whoever leaves, is taken into another team, or whose team is split up keeps half; rank stays", () => {
        const g = teamGame({ count: 6, behaviours: [], teamwork: 801 });
        const [a, b, c, d, e, f] = g.units;
        unitOf(a).rank = 3;
        g.team("leave", { units: [a] });
        g.make([b, c]);
        g.run(0.2);
        expect([a, b, c, d].map(teamworkOf)).toEqual([400, 400, 400, 801]);
        expect(unitOf(a).rank).toBe(3);
        Object.assign(unitOf(f), { playerId: "b", faction: "b" }); // captured
        g.team("split", { teamId: 2 });
        g.run(1.5);
        expect([b, c, d, e, f].map(teamworkOf)).toEqual([200, 200, 801, 801, 400]);
        g.make([a, b]); // from no team into one costs nothing
        expect([a, b].map(teamworkOf)).toEqual([400, 200]);
    });

    test("a fight together adds more than an order together, standing about and fighting alone add nothing", () => {
        const g = teamGame({ count: 3, behaviours: [], teamwork: 0 });
        g.run(60);
        expect(g.units.map(teamworkOf)).toEqual([0, 0, 0]);
        g.order("patrol", g.units, spot(60, 10));
        g.run(60);
        const moved = g.units.map(teamworkOf);
        expect(Math.min(...moved)).toBeGreaterThanOrEqual(4);
        expect(Math.max(...moved)).toBeLessThanOrEqual(7);
        const foe = g.unit("bunker", 40, 20, { side: "b", health: 1e9, damage: 0.0001, speed: 0 });
        g.order("attack", g.units, { targetId: foe.id });
        g.run(60);
        expect(Math.min(...g.units.map((unit, i) => teamworkOf(unit) - moved[i]))).toBeGreaterThanOrEqual(9);

        const alone = game();
        const one = alone.unit("tank", 10, 10);
        alone.order("patrol", [one], spot(60, 10));
        alone.run(60);
        expect(teamworkOf(one)).toBe(0);
    });
});

describe("one behaviour at a time", () => {
    const enemyAt = (g, tx = 70, ty = 25) => g.unit("gun", tx, ty, { side: "b", speed: 0, range: 1, health: 1e9 }).id;

    test("they react after their time, and a miss isn't rolled again for 20 seconds", () => {
        const g = teamGame({ teamwork: 600, chance: 1 });
        g.situations.shield = { enemies: [enemyAt(g)] };
        const start = g.world.simTimeMs;
        while (g.log.length === 0 && g.world.simTimeMs < start + 9000) g.run(1 / 15);
        expect(g.world.simTimeMs - start).toBeGreaterThan(1000);
        expect(g.world.simTimeMs - start).toBeLessThan(2300);

        const miss = teamGame({ chance: 0 });
        miss.situations.shield = { enemies: [enemyAt(miss)] };
        let rolls = 0;
        const next = miss.world.nextRandom.bind(miss.world);
        miss.world.nextRandom = () => (rolls++, next());
        miss.run(19);
        expect([rolls, miss.log]).toEqual([1, []]);
        miss.run(3);
        expect(rolls).toBe(2);
        miss.situations.shield = { enemies: [enemyAt(miss, 72, 25)] }; // others are a new situation
        miss.run(1);
        expect(rolls).toBe(3);
    });

    test("what works isn't rolled again while one of the enemies is still there", () => {
        const g = teamGame({ chance: 1 });
        const [x, y, z] = [enemyAt(g), enemyAt(g, 72), enemyAt(g, 74)];
        let rolls = 0;
        const next = g.world.nextRandom.bind(g.world);
        g.world.nextRandom = () => (rolls++, next());
        for (const enemies of [[x], [x, y], [y], [y, z], [z]]) {
            g.situations.shield = { enemies };
            g.run(8);
        }
        expect(rolls).toBe(1);
        expect(g.last()).toBe("shield");
        g.situations.shield = null;
        g.run(1);
        expect(g.last()).toBe("shield ends");
    });

    test("the first in the order wins, one that runs makes way for it, and others go along with any", () => {
        const g = teamGame({ behaviours: ["targets", "leapfrog", "shield", "mines"], chance: 1 });
        const enemies = [enemyAt(g)];
        Object.assign(g.situations, { leapfrog: { about: "wood" }, targets: { enemies } });
        g.run(3);
        expect(new Set(g.log.map(([id]) => id))).toEqual(new Set(["leapfrog", "targets"]));
        expect(g.system.actionOf(g.units[0])).toBe("leapfrog");
        g.situations.shield = { enemies };
        g.run(3);
        g.log.length = 0;
        g.run(2);
        expect(new Set(g.log.map(([id]) => id))).toEqual(new Set(["shield", "targets"]));
        g.situations.mines = { about: "mine at 12,10" };
        g.run(3);
        expect(g.log.filter(([id]) => id.endsWith("ends"))).toEqual([["shield ends", expect.any(Number), ids(g.units)]]);
        expect(g.system.actionOf(g.units[0])).toBe("mines");
    });

    test("a first one that misses leaves the turn to the next", () => {
        const g = teamGame({ behaviours: ["shield", "turns"], chance: 1 });
        g.situations.turns = g.situations.shield = { enemies: [enemyAt(g)] };
        const answers = [0.99999, 0];
        g.system.rules.levels.forEach((level) => (level.chance = 0.5));
        g.world.nextRandom = () => answers.shift() ?? 0;
        g.run(3);
        expect(new Set(g.log.map(([id]) => id))).toEqual(new Set(["turns"]));
    });

    test("holding position: only what doesn't move goes on, and whoever holds isn't among the movers", () => {
        const g = teamGame({ behaviours: ["shield", "armour"], chance: 1 });
        g.situations.shield = g.situations.armour = { enemies: [enemyAt(g)] };
        let movers = null;
        g.system.behaviours.find(({ id }) => id === "shield").act = (group) => { movers = ids(group.movers); };
        g.order("stance", g.units.slice(0, 1), { stance: "hold" });
        g.run(3);
        expect(movers).toEqual(ids(g.units.slice(1)));
        g.order("stance", g.units, { stance: "hold" });
        g.run(1);
        g.log.length = movers = 0;
        g.run(2);
        expect([movers, new Set(g.log.map(([id]) => id))]).toEqual([0, new Set(["armour"])]);
    });

    test("switches and pace: of the team, and the standard for new teams and groups without one", () => {
        const g = teamGame({ behaviours: ["shield", "leapfrog"], chance: 1 });
        g.situations.leapfrog = { about: "wood" };
        g.situations.shield = { enemies: [enemyAt(g)] };
        g.team("behaviour", { teamId: 1, behaviour: "shield", enabled: false });
        g.run(3);
        expect(g.last()).toBe("leapfrog");
        g.team("pace", { teamId: 1, pace: "fast" });
        g.run(1);
        expect(g.last()).toBe("leapfrog ends");
        g.team("behaviour", { teamId: 1, behaviour: "shield", enabled: true });
        g.run(2);
        expect(g.last()).toBe("shield");

        g.team("pace", { pace: "fast" });
        g.team("behaviour", { behaviour: "targets", enabled: false });
        g.run(0.2);
        expect(settingsOf(g.match, "a")).toEqual({ pace: "fast", off: ["targets"] });
        expect(settingsOf(g.match, "b")).toEqual({ pace: "careful", off: [] });
        g.make([g.unit("tank", 20, 20), g.unit("tank", 22, 20)]);
        expect(g.match.teams.list.map(({ pace, off }) => [pace, off])).toEqual([["fast", []], ["fast", ["targets"]]]);
        for (const payload of [{ action: "pace", pace: "quick" }, { action: "behaviour", behaviour: "dance", enabled: true }, { action: "behaviour", behaviour: "shield" }]) {
            expect(() => g.order("team", [], payload)).toThrow("Invalid command");
        }
    });

    test("an order of the player's ends it at once, and whoever leaves or panics is let go alone", () => {
        const g = teamGame({ chance: 1 });
        g.situations.shield = { enemies: [enemyAt(g)] };
        g.run(3);
        const [a, b] = g.units;
        a.addComponent(Object.assign(new EmotionComponent(), { panickingUntilMs: g.world.simTimeMs + 60000 }));
        g.team("leave", { units: [b] });
        g.run(1);
        const ends = () => g.log.filter(([id]) => id === "shield ends").map(([, , who]) => who).flat();
        expect(ends().sort()).toEqual(ids([a, b]));
        g.log.length = 0;
        g.order("move", [g.units[2]], spot(20, 20));
        g.run(1 / 15);
        expect(ends()).toEqual(ids(g.units.slice(2)));
        g.run(1);
        expect(g.last()).toBe("shield"); // they go on with it while they carry the order out
        g.units[3].getComponent(HealthComponent).takeDamage(1e9);
        g.run(1);
        expect(g.last()).toBe("shield ends"); // one alone is no team
    });

    test("a move takes at most a quarter longer, only mines take the time they need", () => {
        const late = (id) => {
            const g = teamGame({ behaviours: [id], chance: 1 });
            g.situations[id] = { about: "always" };
            for (const unit of g.units) unit.getComponent(MovementComponent).speed = 48;
            g.order("move", g.units, spot(50, 10)); // about 40 seconds
            let acting = 0;
            g.run(60, () => { if (g.stateOf()?.acting[id] && g.units.some((unit) => unit.getComponent(MovementComponent).isMoving)) acting++; });
            return acting / 15;
        };
        const shield = late("shield");
        expect(shield).toBeGreaterThan(5);
        expect(shield).toBeLessThan(12);
        expect(late("mines")).toBeGreaterThan(30);
    });

    test("only enemies that their side sees or that just hit one of them", () => {
        const g = teamGame({ chance: 1 });
        const id = enemyAt(g);
        g.situations.shield = { enemies: [id] };
        g.world.canSeeEntity = () => false;
        g.run(3);
        expect([g.log, g.stateOf()?.rolls ?? {}]).toEqual([[], {}]);
        Object.assign(g.units[0].getComponent(CombatComponent), { lastAttackerId: id, lastAttackedAtMs: g.world.simTimeMs });
        g.run(2);
        expect(g.last()).toBe("shield");
        g.run(6);
        expect(g.last()).toBe("shield ends");
    });

    test("only the ten have a place in the order", () => {
        const g = game();
        expect(() => g.world.teamworkSystem.register({ id: "dance" })).toThrow("unknown team behaviour");
        for (const id of Object.keys(TEAM_BEHAVIOURS).reverse()) g.world.teamworkSystem.register({ id, look: () => null });
        expect(g.world.teamworkSystem.behaviours.map(({ id }) => id)).toEqual(Object.keys(TEAM_BEHAVIOURS));
    });
});

describe("keeping it", () => {
    const shield = (log = []) => ({ id: "shield", look: ({ world }) => ({ enemies: [...world.entities].filter((entity) => unitOf(entity)?.playerId === "b").map(({ id }) => id) }), act: ({ members }) => log.push(ids(members)) });
    const play = () => {
        const g = teamGame({ behaviours: [], teamwork: 400 });
        g.world.teamworkSystem.register(shield());
        for (let i = 0; i < 3; i++) g.unit("gun", 60, 8 + i * 2, { side: "b" });
        g.team("pace", { teamId: 1, pace: "fast" });
        g.team("behaviour", { behaviour: "mines", enabled: false });
        g.order("move", g.units, spot(50, 10));
        g.run(4);
        return g;
    };
    const hashes = (g, seconds = 25) => {
        const list = [];
        g.run(seconds, () => list.push(hashSimState(g.world)));
        return list;
    };

    test("the same orders give the same match, and teamwork counts in its hash", () => {
        const [one, two] = [play(), play()];
        expect(hashes(one)).toEqual(hashes(two));
        const before = hashSimState(one.world);
        unitOf(one.units[0]).teamwork++;
        expect(hashSimState(one.world)).not.toBe(before);
        expect(hashSimState(two.world)).toBe(before);
        two.match.teamwork.sides.a.pace = "fast";
        expect(hashSimState(two.world)).not.toBe(before);
    });

    test("a saved match goes on with what it has rolled and is doing", () => {
        const g = play();
        const saved = JSON.parse(JSON.stringify(serializeMatch({ world: g.world, match: g.match, tileMap: g.map })));
        const loaded = game({ saved });
        const log = [];
        loaded.world.teamworkSystem.register(shield(log));
        expect(loaded.match.teamwork).toEqual(JSON.parse(JSON.stringify(g.match.teamwork)));
        expect([...loaded.world.entities].filter((entity) => unitOf(entity)?.teamId === 1).map(teamworkOf)).toEqual(g.units.map(teamworkOf));
        const rolled = JSON.stringify(Object.values(g.match.teamwork.groups)[0].rolls.shield.isHit);
        g.run(3);
        loaded.run(3);
        expect(JSON.stringify(Object.values(loaded.match.teamwork.groups)[0].rolls.shield.isHit)).toBe(rolled);
    });

    test("100 teams of 8 with all ten behaviours stay under 1 ms a step", () => {
        const g = game({ width: 120, height: 120 });
        const { world, match } = g;
        match.teams = { nextId: 101, list: [] };
        for (let t = 0; t < 100; t++) {
            match.teams.list.push({ id: t + 1, side: "a", number: null, name: `${t}`, shape: null, fillUp: false, kinds: {}, gaps: {} });
            for (let i = 0; i < 8; i++) {
                const unit = g.unit("tank", 5 + (t % 10) * 11 + i, 5 + Math.floor(t / 10) * 11);
                unitOf(unit).teamId = t + 1;
                unit.getComponent(MovementComponent).setTarget(3000, 3000);
                unit.getComponent(CommandComponent).issueCommand("move", { x: 3000, y: 3000 });
                expect(unit.hasComponent(CombatComponent)).toBe(true);
            }
        }
        const foe = g.unit("gun", 110, 110, { side: "b" });
        const system = world.teamworkSystem;
        expect(system).toBeInstanceOf(TeamworkSystem);
        for (const id of Object.keys(TEAM_BEHAVIOURS)) system.register({ id, look: () => ({ enemies: [foe.id] }), act: () => 0.5 });
        const rounds = [];
        for (let round = 0; round < 5; round++) {
            const start = process.hrtime.bigint();
            for (let i = 0; i < THINK_STEPS * 20; i++) {
                world.tick++;
                system.update();
            }
            rounds.push(Number(process.hrtime.bigint() - start) / 1e6 / (THINK_STEPS * 20));
        }
        expect(Math.min(...rounds)).toBeLessThan(1);
        expect(orderOf(foe)).toBeFalsy();
    });
});
