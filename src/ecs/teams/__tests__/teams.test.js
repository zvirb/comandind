/** @jest-environment node */
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import {
    AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent
} from "../../Component.js";
import { TransportComponent } from "../../transport/UnitTransportSystem.js";
import { WorkDangerSystem } from "../../economy/WorkDangerSystem.js";
import { applyCampaignCarryOver, captureCampaignCarryOver } from "../../../campaign/carryOver.js";
import { COMMAND_TYPES, CommandSystem, validateCommand } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState } from "../../../game/matchState.js";
import { mapFrom } from "../../../dev/testMaps.js";
import { TeamSystem } from "../TeamSystem.js";
import { cleanTeamName, freeTeamNumber, membersOf } from "../teams.js";

const T = 48;
const A = "factionA";
const B = "factionB";
const at = (entity) => entity.getComponent(TransformComponent);
const unitOf = (entity) => entity.getComponent(UnitComponent);
const tiles = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;
const ids = (units) => units.map(({ id }) => id);

/** Two sides on 80 x 30 open tiles, with `walls` as rectangles of rock. */
function game({ walls = [], saved = null } = {}) {
    if (!saved) Entity.nextId = 1;
    const map = mapFrom(Array.from({ length: 30 }, (_, y) => Array.from({ length: 80 }, (__, x) => (walls.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1) ? "#" : ".")).join("")));
    const world = new World({ seed: 3 });
    world.tileMap = map;
    let match = createMatchState({ factions: [A, B] });
    if (saved) match = deserializeMatch(saved, { world }).match;
    const pathfinding = new PathfindingSystem(world, map);
    for (const system of [
        new MovementSystem(world), new WorkDangerSystem(world, { match, tileMap: map, pathfinding }), new TeamSystem(world, { match, pathfinding, tileMap: map }),
        pathfinding, new UnitMovementSystem(world), new CombatSystem(world), new AISystem(world)
    ]) world.addSystem(system);
    const commands = new CommandSystem({ defaultPlayerId: A });
    const unit = (type, tx, ty, { side = A, speed = 100, armed = true, range = 5, movementClass = "tracked", health = 300 } = {}) => {
        const entity = world.createEntity();
        const [x, y] = [(tx + 0.5) * T, (ty + 0.5) * T];
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new VelocityComponent(0, 0, speed));
        entity.addComponent(new UnitComponent(type, side, 100, side, null, 0));
        entity.addComponent(new HealthComponent(health));
        entity.addComponent(Object.assign(new MovementComponent(), { speed, movementClass }));
        entity.addComponent(new CommandComponent());
        if (armed) {
            const ai = new AIComponent("guard");
            ai.setPost({ x, y });
            entity.addComponent(ai);
            entity.addComponent(new CombatComponent(armed === "harmless" ? 0 : 20, range * T, 1));
        }
        return world.refreshEntity(entity);
    };
    const results = [];
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            results.push(...commands.processTick(world.tick + 1, { world, match, pathfindingSystem: pathfinding }));
            world.stepFixedTick(1 / 15);
        }
    };
    /** Give a command, take one step, and hand back what became of it. */
    const order = (type, payload, playerId = A) => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId });
        run(1 / 15);
        return results.at(-1);
    };
    const team = (action, payload = {}, playerId = A) => order(COMMAND_TYPES.TEAM, { action, ...payload }, playerId);
    const make = (units, more = {}, playerId = A) => team("make", { entityIds: ids(units), ...more }, playerId);
    const teamOf = (id) => match.teams.list.find((one) => one.id === id);
    const die = (entity) => {
        entity.getComponent(HealthComponent).isDead = true;
        entity.active = false;
        world.removeEntity(entity);
    };
    const born = (type, tx, ty, options) => {
        const entity = unit(type, tx, ty, options);
        unitOf(entity).newSinceMs = world.simTimeMs;
        return entity;
    };
    return { world, map, match, commands, unit, run, order, team, make, teamOf, die, born };
}
const rifles = ({ unit }, count, options) => Array.from({ length: count }, (_, i) => unit("rifle", 5 + (i % 5) * 1.5, 5 + Math.floor(i / 5) * 1.5, { movementClass: "infantry", ...options }));

describe("commands about teams", () => {
    test("make: armed units and those who go along, never trucks and buildings; two with guns at least", () => {
        const g = game();
        const soldiers = rifles(g, 3);
        const medic = g.unit("medic", 12, 5, { armed: false, movementClass: "infantry" });
        const truck = g.unit("supply-truck", 14, 5, { armed: false });
        const harvester = g.unit("harvester", 16, 5, { armed: false });
        const foe = g.unit("rifle", 70, 20, { side: B });
        const made = g.make([...soldiers, medic, truck, harvester, foe]);
        expect(made).toMatchObject({ ok: true, teamId: 1, affectedIds: ids([...soldiers, medic]) });
        expect(g.teamOf(1)).toMatchObject({ side: A, number: 1, name: "1st Rifles", shape: null, fillUp: false, kinds: { rifle: 3, medic: 1 } });
        expect(ids(membersOf(g.world, 1))).toEqual(ids([...soldiers, medic]));

        expect(g.make([g.unit("rifle", 20, 5), truck])).toMatchObject({ ok: false, reason: "team_too_small" });
        expect(g.make([foe, g.unit("rifle", 71, 20, { side: B })])).toMatchObject({ ok: false });
        expect(g.match.teams.list).toHaveLength(1);
    });

    test("a unit is in one team: a new team takes it out of the old one, and a team without anybody is gone", () => {
        const g = game();
        const units = rifles(g, 5);
        g.make(units.slice(0, 3));
        const second = g.make(units.slice(2)).teamId;
        expect(ids(membersOf(g.world, 1))).toEqual(ids(units.slice(0, 2)));
        expect(ids(membersOf(g.world, second))).toEqual(ids(units.slice(2)));
        expect(g.teamOf(1).kinds).toEqual({ rifle: 2 });
        const third = g.make(units).teamId;
        expect(g.match.teams.list.map(({ id }) => id)).toEqual([third]);
        expect(g.teamOf(third)).toMatchObject({ number: 1, name: "1st Rifles" });
    });

    test("join and leave, also from another team; the last one who leaves ends it", () => {
        const g = game();
        const units = rifles(g, 5);
        g.make(units.slice(0, 2));
        g.make(units.slice(2, 4));
        expect(g.team("join", { teamId: 1, entityIds: ids(units.slice(3)) })).toMatchObject({ ok: true, affectedIds: ids(units.slice(3)) });
        expect(membersOf(g.world, 1)).toHaveLength(4);
        expect(membersOf(g.world, 2)).toHaveLength(1); // a team of one stays
        expect(g.teamOf(2)).toBeTruthy();
        expect(g.team("join", { teamId: 1, entityIds: ids([g.unit("harvester", 20, 20, { armed: false })]) })).toMatchObject({ ok: false, reason: "cannot_join" });
        expect(g.team("leave", { entityIds: [units[2].id] }).ok).toBe(true);
        expect(g.teamOf(2)).toBeUndefined();
        expect(g.team("leave", { entityIds: [units[2].id] })).toMatchObject({ ok: false, reason: "no_team" });
    });

    test("split up, name, shape and number", () => {
        const g = game();
        const units = rifles(g, 4);
        g.make(units.slice(0, 2));
        g.make(units.slice(2));
        expect(g.team("name", { teamId: 1, name: "  The\n Old\u202e Guard, and a very long name  " }).ok).toBe(true);
        expect(g.teamOf(1).name).toBe("The Old Guard, and a ver");
        expect(g.team("shape", { teamId: 1, shape: "wedge" }).ok).toBe(true);
        expect(g.team("number", { teamId: 1, number: 2 })).toMatchObject({ ok: false, reason: "number_taken" });
        expect(g.team("number", { teamId: 1, number: null }).ok).toBe(true);
        expect(g.team("number", { teamId: 2, number: 1 }).ok).toBe(true);
        expect(g.team("split", { teamId: 1 })).toMatchObject({ ok: true, affectedIds: ids(units.slice(0, 2)) });
        expect(g.match.teams.list).toHaveLength(1);
        expect(unitOf(units[0]).teamId).toBeNull();
    });

    test("nobody gives orders to the teams of the other side", () => {
        const g = game();
        g.make(rifles(g, 2));
        for (const [action, more] of [["split", {}], ["name", { name: "Mine" }], ["fill", { enabled: true }], ["shape", { shape: "box" }], ["number", { number: 4 }]]) {
            expect(g.team(action, { teamId: 1, ...more }, B)).toMatchObject({ ok: false, reason: "no_team" });
        }
        expect(g.teamOf(1)).toMatchObject({ name: "1st Rifles", fillUp: false, number: 1 });
    });

    test("malformed commands are refused", () => {
        const check = (payload) => validateCommand({ type: COMMAND_TYPES.TEAM, tick: 1, playerId: A, seq: 1, payload }).valid;
        expect(check({ action: "make", entityIds: [1, 2] })).toBe(true);
        for (const bad of [
            { action: "dance", teamId: 1 }, { action: "make" }, { action: "join", entityIds: [1] }, { action: "split" }, { action: "name", teamId: 1, name: " \n " },
            { action: "shape", teamId: 1, shape: "star" }, { action: "fill", teamId: 1 }, { action: "number", teamId: 1, number: 10 }
        ]) expect(check(bad)).toBe(false);
    });

    test("eleven teams: nine numbers, each free one used again, and every name once", () => {
        const g = game();
        const made = Array.from({ length: 11 }, (_, i) => g.make([g.unit("main-tank", 2 + i * 3, 10), g.unit("main-tank", 2 + i * 3, 12)]).teamId);
        expect(g.match.teams.list.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, null, null]);
        expect(new Set(g.match.teams.list.map(({ name }) => name)).size).toBe(11);
        expect(g.teamOf(made[10]).name).toBe("11th Armour");
        g.team("split", { teamId: made[3] });
        expect(freeTeamNumber(g.match, A)).toBe(4);
        expect(freeTeamNumber(g.match, A, [4])).toBeNull();
        expect(freeTeamNumber(g.match, B)).toBe(1);
        expect(g.make(rifles(g, 2), { number: null })).toMatchObject({ ok: true });
        expect(g.match.teams.list.at(-1).number).toBeNull();
    });

    test("two players at the same time have teams of their own with the same numbers", () => {
        const g = game();
        const [mine, theirs] = [rifles(g, 2, { armed: "harmless" }), [60, 62].map((x) => g.unit("main-tank", x, 20, { side: B }))];
        g.commands.enqueue(COMMAND_TYPES.TEAM, { action: "make", entityIds: ids(mine) }, { tick: g.world.tick + 1, playerId: A });
        g.commands.enqueue(COMMAND_TYPES.TEAM, { action: "make", entityIds: ids(theirs) }, { tick: g.world.tick + 1, playerId: B });
        g.run(1 / 15);
        expect(g.match.teams.list.map(({ side, number, name }) => [side, number, name])).toEqual([[A, 1, "1st Rifles"], [B, 1, "1st Armour"]]);
    });

    test("a team drives in its shape, others as before", () => {
        const g = game();
        const units = rifles(g, 3);
        const loner = g.unit("rifle", 15, 15);
        g.make(units);
        g.team("shape", { teamId: 1, shape: "column" });
        const formation = (unit) => unit.getComponent(CommandComponent).formation;
        g.order(COMMAND_TYPES.MOVE, { entityIds: ids(units), x: 40 * T, y: 10 * T });
        expect(units.map(formation)).toEqual(["column", "column", "column"]);
        g.order(COMMAND_TYPES.MOVE, { entityIds: ids(units), x: 40 * T, y: 10 * T, formation: "line" });
        expect(formation(units[0])).toBe("line");
        g.order(COMMAND_TYPES.MOVE, { entityIds: ids([...units, loner]), x: 40 * T, y: 10 * T });
        expect(formation(loner)).not.toBe("column");
    });
});

describe("what happens by itself", () => {
    test("who is captured leaves, who rides in a carrier stays, and the last loss ends the team", () => {
        const g = game();
        const units = rifles(g, 4, { armed: "harmless" });
        const carrier = g.unit("apc", 8, 9, { armed: false });
        carrier.addComponent(new TransportComponent({ capacity: 4 }));
        g.make(units);
        Object.assign(unitOf(units[0]), { playerId: B, faction: B });
        unitOf(units[1]).embarkedInId = carrier.id;
        units[1].active = false;
        g.run(1.1);
        expect(unitOf(units[0]).teamId).toBeNull();
        expect(ids(membersOf(g.world, 1))).toEqual(ids(units.slice(1)));
        units[1].getComponent(HealthComponent).currentHealth = 10; // wounded and healed again: still a member
        for (const unit of units.slice(1)) g.die(unit);
        g.run(1.1);
        expect(g.match.teams.list).toEqual([]);
    });

    test("a team that may fill up gets the next new unit of the kind that it lost, and only that many", () => {
        const g = game();
        const units = rifles(g, 3);
        g.make(units);
        const old = g.born("rifle", 30, 5, { movementClass: "infantry" }); // came out before the loss
        g.team("fill", { teamId: 1, enabled: true });
        g.run(1.1);
        g.die(units[2]);
        g.run(1.1);
        const tank = g.born("main-tank", 32, 8);
        const [first, second] = [g.born("rifle", 30, 10, { movementClass: "infantry" }), g.born("rifle", 30, 12, { movementClass: "infantry" })];
        g.run(4);
        expect([old, tank, first, second].map((unit) => unitOf(unit).teamId)).toEqual([null, null, 1, null]);
        g.run(20);
        expect(Math.min(...units.slice(0, 2).map((unit) => tiles(unit, first)))).toBeLessThanOrEqual(4.1);
        expect(unitOf(first)).toMatchObject({ teamId: 1, fillsTeamId: null, newSinceMs: null });
        expect(tiles(second, old)).toBeGreaterThan(5); // nobody else has moved
        expect(at(second).x / T).toBeCloseTo(30.5, 0);
        expect(g.teamOf(1)).toMatchObject({ kinds: { rifle: 3 }, gaps: {} });
    });

    test("nobody comes while the switch is off, after an order of the player's own, or for somebody who left", () => {
        const g = game();
        const units = rifles(g, 4);
        g.make(units);
        g.die(units[3]);
        g.run(1.1);
        const busy = g.born("rifle", 30, 10, { movementClass: "infantry" });
        g.run(3);
        expect(unitOf(busy).teamId).toBeNull();
        g.order(COMMAND_TYPES.MOVE, { entityIds: [busy.id], x: 32 * T, y: 12 * T });
        g.team("fill", { teamId: 1, enabled: true });
        g.run(4);
        expect(unitOf(busy)).toMatchObject({ teamId: null, fillsTeamId: null });
        g.team("leave", { entityIds: [units[0].id] });
        g.run(1.1);
        const [one, two] = [g.born("rifle", 30, 20, { movementClass: "infantry" }), g.born("rifle", 30, 22, { movementClass: "infantry" })];
        g.run(4);
        expect([one, two].map((unit) => unitOf(unit).teamId)).toEqual([1, null]);
    });

    test.each([
        ["no way round", [], false],
        ["a way round the guns", [[30, 9, 31, 13]], true]
    ])("known enemy guns on the way: %s", (_, walls, isSafe) => {
        // The gun covers the gap in a wall across the map. In the second map there is another gap far away
        const g = game({ walls: [[40, 0, 41, 2], [40, 6, 41, isSafe ? 25 : 29], ...walls] });
        const units = rifles(g, 3);
        g.make(units);
        g.team("fill", { teamId: 1, enabled: true });
        g.die(units[2]);
        g.match.knownGuns = { [A]: [{ id: 9999, x: 40.5 * T, y: 4.5 * T, r: 4 * T, until: 1e9 }] };
        g.run(1.1);
        const recruit = g.born("rifle", 60, 5, { movementClass: "infantry" });
        g.run(6);
        expect(unitOf(recruit).teamId).toBe(isSafe ? 1 : null);
        if (!isSafe) {
            expect(at(recruit).x / T).toBeGreaterThan(50);
            g.match.knownGuns[A] = []; // the gun is gone: now it goes
            g.run(14);
            expect(unitOf(recruit).teamId).toBe(1);
        }
    });

    test("without a way there it stays where it is", () => {
        const g = game({ walls: [[40, 0, 41, 29]] });
        const units = rifles(g, 3);
        g.make(units);
        g.team("fill", { teamId: 1, enabled: true });
        g.die(units[2]);
        g.run(1.1);
        const recruit = g.born("rifle", 60, 5, { movementClass: "infantry" });
        g.run(5);
        expect(unitOf(recruit)).toMatchObject({ teamId: null, fillsTeamId: null });
        expect(at(recruit).x / T).toBeCloseTo(60.5, 0);
    });
});

describe("keeping it", () => {
    /** A team with a loss and a recruit on the way. */
    function busyGame() {
        const g = game();
        const units = rifles(g, 4);
        g.make(units);
        g.team("name", { teamId: 1, name: "Alpha" });
        g.team("fill", { teamId: 1, enabled: true });
        g.die(units[3]);
        g.run(1.1);
        g.born("rifle", 40, 10, { movementClass: "infantry" });
        g.run(3);
        return g;
    }

    test("a saved match goes on with its teams", () => {
        const g = busyGame();
        const saved = serializeMatch({ world: g.world, match: g.match, seed: 3 });
        const loaded = game({ saved });
        expect(loaded.match.teams).toEqual(g.match.teams);
        expect(ids(membersOf(loaded.world, 1))).toEqual(ids(membersOf(g.world, 1)));
        loaded.run(25);
        const recruit = [...loaded.world.entities].at(-1);
        expect(unitOf(recruit)).toMatchObject({ teamId: 1, fillsTeamId: null });
    });

    test("the same commands give the same match, and teams count in its hash", () => {
        const [one, two] = [busyGame(), busyGame()];
        one.run(5);
        two.run(5);
        expect(hashSimState(one.world)).toBe(hashSimState(two.world));
        two.team("name", { teamId: 1, name: "Beta" });
        one.run(1 / 15);
        expect(hashSimState(one.world)).not.toBe(hashSimState(two.world));
    });

    test("matches saved before there were teams still load", () => {
        const g = game();
        rifles(g, 2);
        const old = JSON.parse(serializeMatch({ world: g.world, match: g.match, seed: 3 }));
        const loaded = game({ saved: JSON.stringify(old) });
        loaded.run(1.1);
        expect(loaded.match.teams).toBeUndefined();
        expect(loaded.make([...loaded.world.entities])).toMatchObject({ ok: true });
    });

    test("veterans keep their team in the next mission", () => {
        const g = game();
        const units = rifles(g, 4);
        for (const unit of units.slice(0, 3)) Object.assign(unitOf(unit), { rank: 2, xpMilli: 900000, experience: 900, veterancy: "veteran" });
        g.make(units.slice(0, 2));
        g.make(units.slice(2));
        g.make([g.unit("rifle", 20, 20), g.unit("rifle", 22, 20)]); // nobody of these comes along
        g.team("name", { teamId: 1, name: "Alpha" });
        const carryOver = captureCampaignCarryOver({ world: g.world, match: g.match, tileMap: g.map, playerSide: A });
        expect(carryOver.teams.map(({ id }) => id)).toEqual([1, 2]);
        const world = new World({ seed: 4 });
        const match = createMatchState({ factions: [A, B] });
        applyCampaignCarryOver({ carryOver: JSON.parse(JSON.stringify(carryOver)), world, match, playerSide: A });
        expect(match.teams).toMatchObject({ nextId: 3, list: [{ id: 1, name: "Alpha", number: 1, kinds: { rifle: 2 } }, { id: 2, kinds: { rifle: 2 } }] });
        expect([1, 2].map((id) => membersOf(world, id).length)).toEqual([2, 1]);
    });

    test("names keep letters of every language", () => {
        expect(cleanTeamName("  Žvirbuļi\t7  ")).toBe("Žvirbuļi 7");
        expect(cleanTeamName(null)).toBe("");
    });
});
