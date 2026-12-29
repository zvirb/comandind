/**
 * @jest-environment node
 *
 * Tests for U08: Attack-move (stops to engage enemies, resumes on clear,
 * clears on arrival) and force-fire (ground coords, allied units, walls, range
 * checks, and AA layer enforcement).
 */

import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../index.js";
import {
    ATTACK_MOVE_COMMAND,
    FORCE_FIRE_COMMAND,
    issueAttackMove,
    issueForceFire,
    resolveForceFireShot,
    stepAttackMove
} from "../attackMoveAndForceFire.js";

function makeTank(world, { faction = "factionA", x = 0, y = 0, range = 200, damage = 40, targets = ["ground"], canAttackAir = false } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent("main-tank", faction, 0, faction));
    e.addComponent(new HealthComponent(200));
    e.addComponent(new MovementComponent(60));
    e.addComponent(new CommandComponent());
    const combat = new CombatComponent(damage, range, 1);
    combat.weapon = { id: "cannon", damage, warhead: "ap", versus: { none: 1 }, targets };
    combat.canAttackGround = targets.includes("ground");
    combat.canAttackAir = canAttackAir;
    e.addComponent(combat);
    world.refreshEntity(e);
    return e;
}

describe("U08 Attack-move and force-fire", () => {
    test("attack-move pauses to engage enemies in range, resumes when clear, and clears on arrival", () => {
        const world = new World();
        const tank = makeTank(world, { faction: "factionA", x: 0, y: 0, range: 200 });
        const enemy = makeTank(world, { faction: "factionB", x: 120, y: 0 });

        const order = issueAttackMove(tank, { x: 400, y: 0 });
        expect(order.ok).toBe(true);
        expect(tank.getComponent(CommandComponent).currentCommand).toBe(ATTACK_MOVE_COMMAND);
        expect(tank.getComponent(MovementComponent).isMoving).toBe(true);

        // Enemy enters range -> pauses to engage
        const s1 = stepAttackMove(tank, [enemy]);
        expect(s1.engaging).toBe(true);
        expect(s1.target).toBe(enemy);
        expect(tank.getComponent(MovementComponent).isMoving).toBe(false);

        // Enemy destroyed -> resumes marching
        enemy.getComponent(HealthComponent).takeDamage(300);
        const s2 = stepAttackMove(tank, [enemy]);
        expect(s2.engaging).toBe(false);
        expect(s2.resumed).toBe(true);
        expect(tank.getComponent(MovementComponent).targetX).toBe(400);

        // Arrives at destination -> clears order
        tank.getComponent(TransformComponent).x = 398;
        const s3 = stepAttackMove(tank, [enemy]);
        expect(s3.arrived).toBe(true);
        expect(tank.getComponent(CommandComponent).currentCommand).toBeNull();
    });

    test("force-fire shoots ground coordinates in range and rejects out of range", () => {
        const world = new World();
        const tank = makeTank(world, { faction: "factionA", x: 0, y: 0, range: 200, damage: 45 });

        const cmd = issueForceFire(tank, { x: 150, y: 0 });
        expect(cmd.ok).toBe(true);
        expect(tank.getComponent(CommandComponent).currentCommand).toBe(FORCE_FIRE_COMMAND);

        const ok = resolveForceFireShot(tank, { x: 150, y: 0 });
        expect(ok.ok).toBe(true);
        expect(ok.mode).toBe("ground");
        expect(ok.damage).toBe(45);

        const far = resolveForceFireShot(tank, { x: 500, y: 0 });
        expect(far).toEqual({ ok: false, reason: "out_of_range" });
    });

    test("force-fire hits allies and walls while respecting ground-only vs air layer rules", () => {
        const world = new World();
        const tank = makeTank(world, { faction: "factionA", x: 0, y: 0, range: 200, damage: 40, targets: ["ground"] });
        const ally = makeTank(world, { faction: "factionA", x: 100, y: 0 });
        const wall = world.createEntity();
        wall.addComponent(new TransformComponent(80, 0));
        wall.addComponent(new BuildingComponent("wall", "factionA", 0, "factionA"));
        wall.addComponent(new HealthComponent(100));
        world.refreshEntity(wall);

        const aircraft = world.createEntity();
        aircraft.addComponent(new TransformComponent(100, 0));
        aircraft.addComponent(new UnitComponent("fighter", "factionA", 0, "factionA"));
        aircraft.addComponent(new HealthComponent(100));
        const airMove = new MovementComponent(120);
        airMove.movementClass = "air";
        aircraft.addComponent(airMove);
        world.refreshEntity(aircraft);

        const hitAlly = resolveForceFireShot(tank, { entity: ally });
        expect(hitAlly.ok).toBe(true);
        expect(hitAlly.damage).toBeGreaterThan(0);

        const hitWall = resolveForceFireShot(tank, { entity: wall });
        expect(hitWall.ok).toBe(true);
        expect(hitWall.damage).toBeGreaterThan(0);

        const hitAir = resolveForceFireShot(tank, { entity: aircraft });
        expect(hitAir).toEqual({ ok: false, reason: "cannot_hit" });
    });
});
