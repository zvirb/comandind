/**
 * @jest-environment node
 *
 * Tests for U05: Shift-click waypoints, FIFO command queueing (move/attack/build),
 * queue replacement, advancement, waypoint polyline geometry, and save/load.
 */

import {
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../index.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import {
    QUEUEABLE_ORDERS,
    advanceUnitCommandQueue,
    getWaypointPolyline,
    queueUnitOrder
} from "../commandQueue.js";

function makeUnit(world, x = 0, y = 0) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent("tank", "factionA", 0, "factionA"));
    e.addComponent(new MovementComponent(60));
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

describe("U05 Waypoints and command queueing", () => {
    test("queues move, attack, and build orders in FIFO order without interrupting active order", () => {
        expect(QUEUEABLE_ORDERS).toEqual(expect.arrayContaining(["move", "attack", "build"]));
        const world = new World();
        const unit = makeUnit(world, 0, 0);

        const r1 = queueUnitOrder(unit, { command: "move", target: { x: 100, y: 0 }, queued: false });
        expect(r1.ok).toBe(true);
        expect(r1.active.command).toBe("move");
        expect(unit.getComponent(MovementComponent).targetX).toBe(100);

        const r2 = queueUnitOrder(unit, { command: "attack", target: { x: 200, y: 0 }, queued: true });
        const r3 = queueUnitOrder(unit, { command: "build", target: { x: 300, y: 50 }, queued: true });
        expect(r2.queuedCount).toBe(1);
        expect(r3.queuedCount).toBe(2);
        expect(unit.getComponent(CommandComponent).currentCommand).toBe("move");
        expect(unit.getComponent(CommandComponent).commandQueue.map((o) => o.command)).toEqual(["attack", "build"]);

        // Non-queued order replaces active order and clears queue.
        const replace = queueUnitOrder(unit, { command: "move", target: { x: 50, y: 50 }, queued: false });
        expect(replace.queuedCount).toBe(0);
        expect(unit.getComponent(MovementComponent).targetX).toBe(50);
    });

    test("advances move -> attack -> build chain and builds waypoint polyline segments", () => {
        const world = new World();
        const unit = makeUnit(world, 0, 0);
        const enemy = world.createEntity();
        enemy.addComponent(new TransformComponent(200, 0));
        const enemyHealth = new HealthComponent(100);
        enemy.addComponent(enemyHealth);
        world.refreshEntity(enemy);

        queueUnitOrder(unit, { command: "move", target: { x: 100, y: 0 }, queued: false });
        queueUnitOrder(unit, { command: "attack", target: { entity: enemy }, queued: true });
        queueUnitOrder(unit, { command: "build", target: { x: 300, y: 100 }, queued: true });

        const segments = getWaypointPolyline(unit);
        expect(segments).toHaveLength(3);
        expect(segments[0]).toEqual({ from: { x: 0, y: 0 }, to: { x: 100, y: 0 }, command: "move", index: 0 });
        expect(segments[1]).toEqual({ from: { x: 100, y: 0 }, to: { x: 200, y: 0 }, command: "attack", index: 1 });
        expect(segments[2]).toEqual({ from: { x: 200, y: 0 }, to: { x: 300, y: 100 }, command: "build", index: 2 });

        // Arrive at leg 1 -> advances to attack
        unit.getComponent(TransformComponent).x = 98;
        const step1 = advanceUnitCommandQueue(unit);
        expect(step1.advanced).toBe(true);
        expect(step1.currentCommand).toBe("attack");
        expect(step1.remaining).toBe(1);

        // Enemy destroyed -> advances to build and sets movement target
        enemyHealth.takeDamage(150);
        const step2 = advanceUnitCommandQueue(unit);
        expect(step2.advanced).toBe(true);
        expect(step2.currentCommand).toBe("build");
        expect(unit.getComponent(MovementComponent).targetX).toBe(300);

        // Arrive at build -> clears queue
        const pos = unit.getComponent(TransformComponent);
        pos.x = 300;
        pos.y = 100;
        const step3 = advanceUnitCommandQueue(unit);
        expect(step3).toEqual({ advanced: true, currentCommand: null, commandTarget: null, remaining: 0 });
        expect(getWaypointPolyline(unit)).toEqual([]);
    });

    test("preserves queued waypoints across save/load round-trip", () => {
        const world = new World();
        const unit = makeUnit(world, 10, 20);
        queueUnitOrder(unit, { command: "move", target: { x: 100, y: 20 }, queued: false });
        queueUnitOrder(unit, { command: "move", target: { x: 200, y: 80 }, queued: true });
        queueUnitOrder(unit, { command: "build", target: { x: 250, y: 120 }, queued: true });

        const saved = serializeMatch({ world, match: { players: null }, seed: 7 });
        const restored = new World();
        deserializeMatch(saved, { world: restored });
        const rUnit = [...restored.entities].find((e) => e.getComponent(CommandComponent));
        const rCmd = rUnit.getComponent(CommandComponent);
        expect(rCmd.currentCommand).toBe("move");
        expect(rCmd.commandQueue).toHaveLength(2);
        expect(rCmd.commandQueue.map((o) => o.command)).toEqual(["move", "build"]);
    });
});
