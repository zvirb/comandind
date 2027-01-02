/** @jest-environment node */
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import {
    AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent
} from "../../Component.js";
import { OilFireComponent } from "../../combat/OilFireSystem.js";
import { EscortSystem } from "../../orders/EscortSystem.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { TERRAIN } from "../../../map/TileMap.js";
import { mapFrom } from "../../../dev/testMaps.js";
import { CarrierDismountSystem } from "../CarrierDismountSystem.js";
import { TransportComponent, UnitTransportSystem, boardPassenger } from "../UnitTransportSystem.js";

const T = 48;
const at = (entity) => entity.getComponent(TransformComponent);
const tiles = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;
const versus = Object.fromEntries(["none", "light", "heavy", "building", "concrete"].map((armour) => [armour, 1]));
const RIFLE = { id: "rifle", warhead: "small-arms", targets: ["ground"], versus };
const ROCKET = { id: "rocket", warhead: "anti-tank", targets: ["ground"], versus };
const UNIT_DEFS = { "troop-carrier": { firingSlits: true } };

function addSystems(world, map) {
    world.tileMap = map;
    world.addSystem(new MovementSystem(world));
    world.addSystem(new CarrierDismountSystem(world, { tileMap: map, unitDefs: UNIT_DEFS }));
    world.addSystem(new EscortSystem(world, { tileMap: map }));
    world.addSystem(new PathfindingSystem(world, map));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    world.addSystem(new UnitTransportSystem(world, { tileSize: T, getNav: () => world.pathfindingSystem?.nav }));
    world.addSystem(new AISystem(world));
}

function runWorld(world, commands, seconds, each = () => {}) {
    for (let i = 0; i < Math.round(seconds * 15); i++) {
        commands.processTick(world.tick + 1, { world });
        world.stepFixedTick(1 / 15);
        each(world.tick);
    }
}

/** An open map of 60 by 24 tiles; `marks` puts other ground on single tiles, as { "x,y": "#" }. */
function game({ marks = {}, width = 60, height = 24 } = {}) {
    Entity.nextId = 1;
    const map = mapFrom(Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => marks[`${x},${y}`] ?? ".").join("")));
    const world = new World();
    addSystems(world, map);
    const commands = new CommandSystem({ defaultPlayerId: "a" });
    const unit = (type, tx, ty, { side = "a", speed = 60, health = 100, damage = 10, range = 5, weapon = RIFLE, movementClass = "infantry", seats = 0 } = {}) => {
        const entity = world.createEntity();
        const [x, y] = [(tx + 0.5) * T, (ty + 0.5) * T];
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new VelocityComponent(0, 0, speed));
        entity.addComponent(new UnitComponent(type, side, 100, side, side, 0));
        entity.addComponent(new HealthComponent(health));
        entity.addComponent(Object.assign(new MovementComponent(), { speed, movementClass }));
        entity.addComponent(new CommandComponent());
        if (seats > 0) entity.addComponent(new TransportComponent({ capacity: seats }));
        if (damage > 0 || seats > 0) {
            const ai = new AIComponent("guard");
            ai.setPost({ x, y });
            Object.assign(ai, { alertRadius: 8 * T, leashRadius: 12 * T });
            entity.addComponent(ai);
        }
        if (damage > 0) entity.addComponent(new CombatComponent(damage, range * T, 1, { ...weapon, damage }));
        return world.refreshEntity(entity);
    };
    const soldier = (carrier, options = {}) => {
        const entity = unit("rifle-infantry", 0, 0, options);
        expect(boardPassenger(world, carrier, entity).ok).toBe(true);
        return entity;
    };
    /** A carrier with soldiers on board, and `unarmed` others. */
    const carrier = (tx, ty, { armed = 4, unarmed = 0, type = "apc", ...options } = {}) => {
        const entity = unit(type, tx, ty, { speed: 100, health: 300, damage: 0, movementClass: "wheeled", seats: 8, ...options });
        const soldiers = Array.from({ length: armed }, () => soldier(entity));
        const others = Array.from({ length: unarmed }, () => soldier(entity, { damage: 0 }));
        return { entity, soldiers, others, transport: entity.getComponent(TransportComponent) };
    };
    const building = (type, tx, ty, { side = "b", health = 200, damage = 0 } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
        entity.addComponent(new BuildingComponent(type, side, T, T));
        entity.addComponent(new HealthComponent(health));
        if (damage > 0) entity.addComponent(new CombatComponent(damage, 5 * T, 1, { ...RIFLE, damage }));
        return world.refreshEntity(entity);
    };
    const order = (type, entities, payload = {}) => commands.enqueue(type, { entityIds: [entities].flat().map(({ id }) => id), ...payload }, { tick: world.tick + 1, playerId: "a" });
    const patrol = (entities, tx, ty) => order(COMMAND_TYPES.PATROL, entities, { x: (tx + 0.5) * T, y: (ty + 0.5) * T });
    const run = (seconds, each) => runWorld(world, commands, seconds, each);
    return { world, map, unit, soldier, carrier, building, order, patrol, run, commands };
}

const isOut = (entity) => entity.active && entity.getComponent(UnitComponent).embarkedInId === null;
const countOut = (entities) => entities.filter(isOut).length;
const kill = (entity) => { entity.active = false; entity.getComponent(HealthComponent).isDead = true; };

/** A carrier that is on its way east, and somebody at `distance` tiles in front of it. */
function meets({ distance = 4, enemy = {}, load = {}, ...options } = {}) {
    const all = game(options);
    const car = all.carrier(6, 12, load);
    all.patrol(car.entity, 50, 12);
    all.run(1);
    const x = at(car.entity).x / T - 0.5;
    const foe = all.unit(enemy.type ?? "rifle-infantry", x + distance, 12, { side: "b", speed: 0, damage: 1, health: 400, ...enemy });
    return { ...all, car, foe };
}

describe("when", () => {
    test("an enemy that its soldiers can hit: they get out within a few seconds, at the back and to both sides", () => {
        const { car, foe, run } = meets();
        const spots = [];
        run(6, () => car.soldiers.forEach((one, i) => { if (isOut(one)) spots[i] ??= { x: at(one).x, y: at(one).y, carX: at(car.entity).x }; }));
        expect(countOut(car.soldiers)).toBe(4);
        expect(car.transport.passengerIds).toEqual([]);
        for (const spot of spots) expect(spot.x).toBeLessThan(spot.carX);
        const aside = car.soldiers.map((one) => at(one).y - at(car.entity).y);
        expect(Math.min(...aside)).toBeLessThan(-T / 2);
        expect(Math.max(...aside)).toBeGreaterThan(T / 2);
        expect(foe.getComponent(HealthComponent).currentHealth).toBeLessThan(400);
    });

    test("an enemy in the woods ahead, farther than they can shoot", () => {
        const { car, foe, map, run } = meets({ distance: 7.5 });
        map.setTerrain(Math.floor(at(foe).x / T), 12, TERRAIN.TREES);
        let why;
        run(1, () => { why ??= car.transport.sortie?.why; });
        expect(why).toBe("hidden");
    });

    test("somebody with an anti-tank weapon aims at it", () => {
        const { car, foe, run } = meets({ distance: 8, enemy: { damage: 60, range: 9, weapon: ROCKET } });
        let why;
        run(3, () => { why ??= car.transport.sortie?.why; });
        expect(why).toBe("anti-tank");
        run(4);
        expect(countOut(car.soldiers)).toBeGreaterThan(0);
        expect(foe).toBeDefined();
    });

    test("it is down to a third of its health, and still shot at", () => {
        const { car, run } = meets({ distance: 8, enemy: { damage: 8, range: 9 } });
        car.entity.getComponent(HealthComponent).currentHealth = 100;
        let why;
        run(3, () => { why ??= car.transport.sortie?.why; });
        expect(why).toBe("damaged");
    });

    test("a wall across its way, which they pull down", () => {
        const marks = Object.fromEntries(Array.from({ length: 24 }, (_, y) => [`20,${y}`, "#"]).filter(([key]) => key !== "20,12"));
        const { carrier, building, patrol, run } = game({ marks });
        const wall = building("wall", 20, 12, { health: 150 });
        const car = carrier(17, 12);
        patrol(car.entity, 40, 12);
        let why;
        run(20, () => { why ??= car.transport.sortie?.why; });
        expect(why).toBe("blocked");
        expect(wall.active && !wall.getComponent(HealthComponent).isDead).toBe(false);
    });
});

describe("when not", () => {
    const staysClosed = ({ car, run }) => {
        let most = 0;
        run(8, () => { most = Math.max(most, countOut([...car.soldiers, ...car.others])); });
        expect(most).toBe(0);
    };

    test("it is the one that is guarded, also on patrol with others", () => {
        const all = meets();
        const guard = all.unit("main-tank", 4, 12, { speed: 100, movementClass: "tracked" });
        all.order(COMMAND_TYPES.GUARD, guard, { targetId: all.car.entity.id });
        all.car.transport.nextSortieMs = all.world.simTimeMs + 500;
        staysClosed(all);
    });

    test("a single scout far off", () => {
        const all = meets({ enemy: { type: "scout-car", movementClass: "wheeled" } });
        at(all.foe).y += 4 * T;
        staysClosed(all);
    });
    test("a helicopter", () => staysClosed(meets({ enemy: { movementClass: "air" } })));
    test("an enemy that they can't hurt", () => {
        const all = meets({ load: { armed: 0 } });
        all.car.soldiers.push(all.soldier(all.car.entity, { weapon: { id: "aa", warhead: "small-arms", targets: ["air"], versus } }));
        staysClosed(all);
    });
    test("light rifles against a carrier with firing slits", () => staysClosed(meets({ load: { type: "troop-carrier" } })));
    test("fire where they would step", () => {
        const all = meets();
        const fire = all.world.createEntity();
        fire.addComponent(new TransformComponent(at(all.car.entity).x, at(all.car.entity).y));
        fire.addComponent(new OilFireComponent({ seconds: 60, radius: 40, damagePerSecond: 0, edgeDamage: 0 }));
        all.world.refreshEntity(fire);
        staysClosed(all);
    });
    test("gas where they would step", () => {
        const all = meets();
        all.world.superweaponSystem = { activeClouds: [{ x: at(all.car.entity).x, y: at(all.car.entity).y, radiusPx: 40 * T }] };
        staysClosed(all);
    });
    test("no ground to step on", () => {
        const marks = {};
        for (let x = 0; x < 60; x++) for (let y = 0; y < 24; y++) if (y !== 12) marks[`${x},${y}`] = "#";
        const all = meets({ marks });
        for (let x = 0; x < 12; x++) if (Math.abs(x * T - at(all.car.entity).x) > 60) all.unit("crate", x, 12, { side: "a", speed: 0, damage: 0, movementClass: "wheeled" });
        all.world.carrierDismountSystem.groundBehind = () => null;
        staysClosed(all);
    });
    test("the player said so", () => {
        const all = meets();
        all.order(COMMAND_TYPES.CARRIER_MODE, all.car.entity, { mode: "stay" });
        staysClosed(all);
    });
    test("a carrier without such an order", () => {
        const all = game();
        const car = all.carrier(10, 12);
        all.unit("rifle-infantry", 14, 12, { side: "b", speed: 0, damage: 1 });
        staysClosed({ ...all, car });
    });
});

describe("who", () => {
    test("only the armed get out, and it keeps back with the others on board", () => {
        const { car, foe, run } = meets({ load: { armed: 2, unarmed: 2 } });
        const before = at(car.entity).x;
        run(8);
        expect(countOut(car.soldiers)).toBe(2);
        expect(countOut(car.others)).toBe(0);
        expect(at(car.entity).x).toBeLessThan(before);
        for (const one of car.soldiers) expect(tiles(one, foe)).toBeLessThan(tiles(car.entity, foe));
    });

    test("with nobody armed on board it drives back and calls for help, and goes on later", () => {
        const all = meets({ load: { armed: 0, unarmed: 3 }, enemy: { range: 6 } });
        const calls = [];
        all.world.workDangerSystem = { zonesFor: () => [], callGuards: (who, threat) => calls.push([who.id, threat.id]) };
        const before = tiles(all.car.entity, all.foe);
        all.run(5);
        expect(calls).toEqual([[all.car.entity.id, all.foe.id]]);
        expect(countOut(all.car.others)).toBe(0);
        expect(tiles(all.car.entity, all.foe)).toBeGreaterThan(before + 1);
        kill(all.foe);
        all.run(20);
        expect(all.car.transport.sortie).toBeNull();
        expect(at(all.car.entity).x / T).toBeGreaterThan(20);
    });

    test("when all its soldiers fell, it gets away with the others", () => {
        const { car, foe, run } = meets({ load: { armed: 2, unarmed: 1 } });
        run(6);
        car.soldiers.forEach(kill);
        const before = tiles(car.entity, foe);
        run(3);
        expect(car.transport.sortie.phase).toBe("back");
        expect(tiles(car.entity, foe)).toBeGreaterThan(before + 1);
    });

    test("the player lets everybody out by hand, and nobody is called back", () => {
        const all = meets({ load: { armed: 2, unarmed: 1 } });
        all.run(4);
        all.order(COMMAND_TYPES.UNLOAD_TRANSPORT, all.car.entity);
        all.run(1);
        expect(countOut([...all.car.soldiers, ...all.car.others])).toBe(3);
        kill(all.foe);
        all.run(15);
        expect(countOut([...all.car.soldiers, ...all.car.others])).toBe(3);
    });
});

describe("afterwards", () => {
    test("quiet for five seconds: they get back in, and it goes on with its patrol", () => {
        const { car, foe, run } = meets();
        run(6);
        kill(foe);
        run(4);
        expect(countOut(car.soldiers)).toBe(4);
        run(12);
        expect(countOut(car.soldiers)).toBe(0);
        expect(car.transport.sortie).toBeNull();
        expect(car.entity.getComponent(CommandComponent).currentCommand).toBe("patrol");
        run(15);
        expect(at(car.entity).x / T).toBeGreaterThan(30);
    });

    test("one that was lost leaves its seat empty, and a far one follows on foot and gets in at the next stop", () => {
        const { car, foe, run, map } = meets();
        run(6);
        kill(foe);
        kill(car.soldiers[0]);
        const far = car.soldiers[1];
        at(far).x = 55 * T;
        at(far).y = 2 * T;
        far.getComponent(MovementComponent).speed = 25;
        let left = null;
        run(27, (tick) => { if (!car.transport.sortie) left ??= tick; });
        expect(left).not.toBeNull();
        expect(car.transport.passengerIds).toHaveLength(2);
        expect(car.transport.lateIds).toEqual([far.id]);
        run(90);
        expect(car.transport.passengerIds).toContain(far.id);
        expect(car.transport.lateIds).toEqual([]);
        expect(map).toBeDefined();
    });

    test("wounded ones get in first", () => {
        const { world, carrier, unit, order, run } = game();
        const car = carrier(10, 12, { armed: 7 });
        const fit = unit("rifle-infantry", 10.8, 12);
        const wounded = unit("rifle-infantry", 9.2, 12);
        wounded.getComponent(HealthComponent).currentHealth = 20;
        for (const one of [fit, wounded]) one.getComponent(CommandComponent).issueCommand("load_transport", { targetId: car.entity.id });
        run(0.2);
        expect(car.transport.passengerIds).toContain(wounded.id);
        expect(car.transport.passengerIds).not.toContain(fit.id);
        expect([world, order]).toHaveLength(2);
    });

    test("not out again within ten seconds", () => {
        const { world, car, foe, run, unit } = meets();
        run(5);
        kill(foe);
        let inAt = null;
        let next = null;
        let outAgain = null;
        run(40, () => {
            if (inAt === null && !car.transport.sortie) {
                inAt = world.simTimeMs;
                next = unit("rifle-infantry", at(car.entity).x / T + 3, 12, { side: "b", speed: 0, damage: 1, health: 5000 });
            }
            if (next && outAgain === null) at(next).x = at(car.entity).x + 3 * T;
            if (inAt !== null && countOut(car.soldiers) > 0) outAgain ??= world.simTimeMs;
        });
        expect(outAgain - inAt).toBeGreaterThanOrEqual(10000);
    });

    test("its carrier is lost: the soldiers go on with the patrol on foot", () => {
        const { car, foe, run } = meets();
        run(6);
        car.entity.getComponent(HealthComponent).takeDamage(9999);
        run(0.3);
        kill(foe);
        run(30);
        for (const one of car.soldiers) {
            expect(one.active).toBe(true);
            expect(one.getComponent(CommandComponent).currentCommand).toBe("patrol");
            expect(at(one).x / T).toBeGreaterThan(18);
        }
    });
});

describe("with others", () => {
    test("two carriers on one patrol let their soldiers out, and wait for each other", () => {
        const all = game();
        const [one, two] = [all.carrier(8, 11), all.carrier(8, 14)];
        all.patrol([one.entity, two.entity], 50, 12);
        all.run(1);
        const foe = all.unit("rifle-infantry", at(one.entity).x / T + 4, 12, { side: "b", speed: 0, damage: 1, health: 4000 });
        all.run(7);
        expect(countOut(one.soldiers)).toBe(4);
        expect(countOut(two.soldiers)).toBe(4);
        kill(foe);
        two.soldiers.forEach((soldier) => { at(soldier).y = 23 * T; });
        let waited = true;
        all.run(20, () => { if (two.transport.sortie && at(one.entity).x / T > 20) waited = false; });
        expect(waited).toBe(true);
        all.run(25);
        expect(countOut([...one.soldiers, ...two.soldiers])).toBe(0);
    });

    test("an escort: the truck stays behind it while its soldiers are out, then both go on", () => {
        const all = game();
        const truck = all.unit("supply-truck", 8, 12, { damage: 0, speed: 60, movementClass: "wheeled", health: 300 });
        const car = all.carrier(10, 12);
        all.order(COMMAND_TYPES.GUARD, car.entity, { targetId: truck.id });
        all.order(COMMAND_TYPES.MOVE, truck, { x: 50 * T, y: 12.5 * T });
        all.run(3);
        const foe = all.unit("rifle-infantry", at(car.entity).x / T + 4, 12, { side: "b", speed: 0, damage: 1, health: 400, range: 4 });
        all.run(10);
        expect(countOut(car.soldiers)).toBe(4);
        expect(at(truck).x).toBeLessThan(at(car.entity).x);
        kill(foe);
        all.run(45);
        expect(countOut(car.soldiers)).toBe(0);
        expect(car.entity.getComponent(AIComponent).escortTargetId).toBe(truck.id);
        expect(at(truck).x / T).toBeGreaterThan(45);
    });
});

describe("the player", () => {
    test("an order in the middle ends it: the carrier drives off, and the soldiers stay", () => {
        const all = meets();
        all.run(6);
        all.order(COMMAND_TYPES.MOVE, all.car.entity, { x: 8 * T, y: 3 * T });
        all.run(15);
        expect(all.car.transport.sortie).toBeNull();
        expect(countOut(all.car.soldiers)).toBe(4);
        expect(at(all.car.entity).y / T).toBeLessThan(6);
    });

    test("an order to a soldier: it isn't called back, the others are", () => {
        const all = meets();
        all.run(6);
        all.order(COMMAND_TYPES.STOP, all.car.soldiers[0]);
        kill(all.foe);
        all.run(20);
        expect(all.car.soldiers.map(isOut)).toEqual([true, false, false, false]);
    });

    test("'stay inside' calls them back at once, and 'auto' is the start", () => {
        const all = meets();
        expect(all.car.transport.letOut).toBe("auto");
        all.run(6);
        all.order(COMMAND_TYPES.CARRIER_MODE, all.car.entity, { mode: "stay" });
        all.run(10);
        expect(countOut(all.car.soldiers)).toBe(0);
        expect(() => all.order(COMMAND_TYPES.CARRIER_MODE, all.car.entity, { mode: "never" })).toThrow("carrier mode");
    });
});

test("the same twice, and the same after saving in the middle", () => {
    const play = (saveAfter) => {
        const all = meets();
        let { world } = all;
        const { commands } = all;
        all.run(5);
        if (saveAfter) {
            const saved = JSON.parse(JSON.stringify(serializeMatch({ world })));
            world = new World();
            addSystems(world, all.map);
            deserializeMatch(saved, { world });
            expect(world.getEntityById(all.car.entity.id).getComponent(TransportComponent).sortie).toEqual(all.car.transport.sortie);
        }
        runWorld(world, commands, 0.2);
        const car = world.getEntityById(all.car.entity.id).getComponent(TransportComponent);
        kill(world.getEntityById(all.foe.id));
        runWorld(world, commands, 20);
        return { hash: hashSimState(world), seats: car.passengerIds.length, sortie: car.sortie };
    };
    const first = play(false);
    expect(play(false)).toEqual(first);
    expect(first.seats).toBe(4);
    const loaded = play(true);
    expect([loaded.seats, loaded.sortie]).toEqual([4, null]);
});
