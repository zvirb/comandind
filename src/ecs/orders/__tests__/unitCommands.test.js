/** @jest-environment node */
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import {
    AIComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { COMMAND_TYPES, CommandSystem, VALID_STANCES } from "../../../core/CommandSystem.js";
import { KeyMap } from "../../../core/keyMap.js";
import { STANCES, canAutoTargetInStance, isValidStance, normalizeStance, recordIncomingFire } from "../../combat/stances.js";
import { STANCE_WORDS } from "../../../ui/cardKinds.js";
import { MatchShortcuts } from "../../../scenes/matchShortcuts.js";
import {
    advancePatrolStep,
    buildPatrolLegs,
    computeScatterTargets,
    updateEscortGuard
} from "../unitCommands.js";

const TILE = 48;
const DT = 1 / 15;

function makeUnit(world, {
    type = "tank",
    side = "factionA",
    tx = 10,
    ty = 10,
    speed = 120,
    range = 200,
    damage = 20,
    armed = true,
    movementClass = "tracked"
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new UnitComponent(type, side, 100, side, side, 0));
    e.addComponent(new HealthComponent(200));
    const move = new MovementComponent(speed, movementClass);
    e.addComponent(move);
    e.addComponent(new CommandComponent());
    const ai = new AIComponent("guard");
    ai.setPost({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });
    ai.alertRadius = 240;
    ai.leashRadius = 360;
    e.addComponent(ai);
    if (armed) {
        const combat = new CombatComponent(damage, range, 1.0);
        e.addComponent(combat);
    }
    world.refreshEntity(e);
    return e;
}

function makeWorld() {
    Entity.nextId = 1;
    const world = new World();
    const tileMap = new TileMap({ width: 48, height: 48, tileSize: TILE });
    world.tileMap = tileMap;
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    world.addSystem(new AISystem(world));
    return { world, tileMap };
}

function tick(world, commands, seconds = 1) {
    const steps = Math.max(1, Math.round(seconds * 15));
    for (let i = 0; i < steps; i++) {
        commands.processTick(world.tick + 1, { world });
        world.stepFixedTick(DT);
    }
}

describe("U24 Core RTS unit commands", () => {
    test("Scatter (X) disperses units to distinct passable neighbouring tiles and avoids blocked tiles", () => {
        const { world, tileMap } = makeWorld();
        const commands = new CommandSystem({ defaultPlayerId: "factionA" });

        // Surround east side with water (impassable to ground) to prove obstacle avoidance.
        tileMap.setTerrain(11, 10, TERRAIN.WATER);
        tileMap.setTerrain(11, 9, TERRAIN.WATER);
        tileMap.setTerrain(11, 11, TERRAIN.WATER);

        const units = [
            makeUnit(world, { tx: 10, ty: 10 }),
            makeUnit(world, { tx: 10, ty: 10 }),
            makeUnit(world, { tx: 10, ty: 10 }),
            makeUnit(world, { tx: 10, ty: 10 })
        ];
        // Put one unit on hold to verify scatter breaks hold stance.
        commands.enqueue(COMMAND_TYPES.STANCE, { entityIds: [units[0].id], stance: STANCES.HOLD }, { tick: world.tick + 1 });
        tick(world, commands, 0.2);
        expect(units[0].getComponent(CommandComponent).stance).toBe(STANCES.HOLD);

        const targets = computeScatterTargets(world, units, tileMap);
        const tileKeys = new Set();
        for (const unit of units) {
            const spot = targets.get(unit.id);
            expect(spot).toBeDefined();
            expect(tileMap.isPassable(spot.tx, spot.ty, "tracked")).toBe(true);
            tileKeys.add(`${spot.tx},${spot.ty}`);
        }
        expect(tileKeys.size).toBe(units.length);

        const res = commands.enqueue(COMMAND_TYPES.SCATTER, { entityIds: units.map((u) => u.id) }, { tick: world.tick + 1 });
        expect(res.type).toBe(COMMAND_TYPES.SCATTER);
        const results = commands.processTick(world.tick + 1, { world });
        expect(results[0].ok).toBe(true);
        expect(units[0].getComponent(CommandComponent).stance).not.toBe(STANCES.HOLD);
    });

    test("Patrol (L) loops A <-> B and 3-point queued loops, engages enemies and resumes patrol", () => {
        const { world } = makeWorld();
        const commands = new CommandSystem({ defaultPlayerId: "factionA" });

        const scout = makeUnit(world, { tx: 5, ty: 10, speed: 240, range: 180 });
        const startPos = { x: scout.getComponent(TransformComponent).x, y: scout.getComponent(TransformComponent).y };
        const legB = { x: 8.5 * TILE, y: 10.5 * TILE };

        // Start 2-leg A <-> B patrol.
        commands.enqueue(COMMAND_TYPES.PATROL, { entityIds: [scout.id], x: legB.x, y: legB.y }, { tick: world.tick + 1 });
        tick(world, commands, 0.1);
        const ai = scout.getComponent(AIComponent);
        expect(ai.behaviorType).toBe("patrol");
        expect(ai.patrolLegs).toHaveLength(2);
        expect(ai.patrolIndex).toBe(1);

        // Append a 3rd leg with queued: true to form a cyclic loop.
        const legC = { x: 8.5 * TILE, y: 13.5 * TILE };
        const appended = buildPatrolLegs(startPos, legC, ai.patrolLegs, true);
        expect(appended).toHaveLength(3);
        commands.enqueue(COMMAND_TYPES.PATROL, { entityIds: [scout.id], x: legC.x, y: legC.y, queued: true }, { tick: world.tick + 1 });
        tick(world, commands, 0.1);
        expect(ai.patrolLegs).toHaveLength(3);

        // Place an enemy near leg B; scout should pause patrol while combat.target is active.
        const enemy = makeUnit(world, { type: "enemy", side: "factionB", tx: 7, ty: 10, armed: false });
        const combat = scout.getComponent(CombatComponent);
        combat.target = enemy;
        const paused = advancePatrolStep(scout, ai, scout.getComponent(CommandComponent), scout.getComponent(MovementComponent), combat);
        expect(paused.engaging).toBe(true);

        // Enemy destroyed -> patrol resumes and cycles through leg B -> leg C -> leg A.
        combat.target = null;
        enemy.active = false;
        enemy.destroyed = true;
        const pos = scout.getComponent(TransformComponent);
        pos.x = legB.x;
        pos.y = legB.y;
        const toC = advancePatrolStep(scout, ai, scout.getComponent(CommandComponent), scout.getComponent(MovementComponent), combat);
        expect(toC.advanced).toBe(true);
        expect(ai.patrolIndex).toBe(2);

        pos.x = legC.x;
        pos.y = legC.y;
        const toA = advancePatrolStep(scout, ai, scout.getComponent(CommandComponent), scout.getComponent(MovementComponent), combat);
        expect(toA.advanced).toBe(true);
        expect(ai.patrolIndex).toBe(0);
    });

    test("Escort/Guard (targetId) follows a moving friendly truck and guards last position when destroyed", () => {
        const { world } = makeWorld();
        const commands = new CommandSystem({ defaultPlayerId: "factionA" });

        const truck = makeUnit(world, { type: "truck", side: "factionA", tx: 10, ty: 10, armed: false, speed: 120 });
        const guard = makeUnit(world, { type: "tank", side: "factionA", tx: 10, ty: 11, speed: 160 });

        commands.enqueue(COMMAND_TYPES.GUARD, { entityIds: [guard.id], targetId: truck.id }, { tick: world.tick + 1 });
        tick(world, commands, 0.1);
        const ai = guard.getComponent(AIComponent);
        expect(ai.escortTargetId).toBe(truck.id);
        expect(guard.getComponent(CommandComponent).commandTarget).toEqual({ targetId: truck.id });

        // Move truck far east; guard should follow.
        const truckPos = truck.getComponent(TransformComponent);
        truckPos.x = 20.5 * TILE;
        truckPos.y = 10.5 * TILE;
        const step = updateEscortGuard(world, guard, ai, guard.getComponent(CommandComponent), guard.getComponent(MovementComponent));
        expect(step.active).toBe(true);
        expect(ai.spawnX).toBe(truckPos.x);
        expect(guard.getComponent(MovementComponent).targetX).toBe(truckPos.x);

        // Destroy truck; guard clears escortTargetId and stays at last known position.
        truck.getComponent(HealthComponent).isDead = true;
        truck.active = false;
        const lost = updateEscortGuard(world, guard, ai, guard.getComponent(CommandComponent), guard.getComponent(MovementComponent));
        expect(lost.lost).toBe(true);
        expect(ai.escortTargetId).toBeNull();
        expect(guard.getComponent(CommandComponent).commandTarget).toEqual({ x: truckPos.x, y: truckPos.y });
    });

    test("Hold Fire stance preserves ambush even under incoming fire until explicitly ordered to attack", () => {
        const { world } = makeWorld();
        const commands = new CommandSystem({ defaultPlayerId: "factionA" });

        expect(VALID_STANCES).toContain(STANCES.HOLD_FIRE);
        expect(normalizeStance("hold fire")).toBe(STANCES.HOLD_FIRE);
        expect(isValidStance("hold_fire")).toBe(true);
        expect(STANCE_WORDS.hold_fire).toMatchObject({ action: "holdFire" });

        const sniper = makeUnit(world, { type: "sniper", side: "factionA", tx: 10, ty: 10, range: 300 });
        const enemy = makeUnit(world, { type: "rifle", side: "factionB", tx: 12, ty: 10, range: 250 });

        commands.enqueue(COMMAND_TYPES.STANCE, { entityIds: [sniper.id], stance: STANCES.HOLD_FIRE }, { tick: world.tick + 1 });
        tick(world, commands, 0.2);
        expect(sniper.getComponent(CommandComponent).stance).toBe(STANCES.HOLD_FIRE);
        expect(canAutoTargetInStance(sniper, enemy, world.simTimeMs)).toBe(false);

        // Enemy fires on sniper -> still holds fire!
        recordIncomingFire(sniper, enemy.id, "factionB", world.simTimeMs);
        tick(world, commands, 0.5);
        expect(sniper.getComponent(CombatComponent).target).toBeNull();
        expect(canAutoTargetInStance(sniper, enemy, world.simTimeMs)).toBe(false);

        // Explicit attack order on that target allows firing on it only.
        commands.enqueue(COMMAND_TYPES.ATTACK, { entityIds: [sniper.id], targetId: enemy.id }, { tick: world.tick + 1 });
        tick(world, commands, 0.1);
        expect(canAutoTargetInStance(sniper, enemy, world.simTimeMs)).toBe(true);
        const bystander = makeUnit(world, { type: "rifle", side: "factionB", tx: 11, ty: 11, range: 250 });
        expect(canAutoTargetInStance(sniper, bystander, world.simTimeMs)).toBe(false);
    });

    test("KeyMap and MatchShortcuts bind X (scatter), L (patrol), Y (holdFire) and G + unit (escort)", () => {
        const keyMap = new KeyMap();
        expect(keyMap.match({ code: "KeyX", key: "x" })).toEqual({ id: "scatter", index: 0 });
        expect(keyMap.match({ code: "KeyL", key: "l" })).toEqual({ id: "patrol", index: 0 });
        expect(keyMap.match({ code: "KeyY", key: "y" })).toEqual({ id: "holdFire", index: 0 });

        const { world } = makeWorld();
        const guard = makeUnit(world, { type: "tank", side: "factionA", tx: 5, ty: 5 });
        const truck = makeUnit(world, { type: "truck", side: "factionA", tx: 6, ty: 5, armed: false });

        const enqueued = [];
        let pendingPick = null;
        const scene = {
            playerId: "factionA",
            world,
            commandSystem: { enqueue: (type, payload, meta) => enqueued.push({ type, payload, meta }) },
            selectionSystem: {
                commandsDisabled: false,
                selectedEntities: new Set([guard]),
                pickPoint: (cb) => { pendingPick = cb; },
                finishPick: () => {},
                showCommandMarker: jest.fn(),
                getEntityAtPosition: (x, y) => (Math.hypot(x - truck.getComponent(TransformComponent).x, y - truck.getComponent(TransformComponent).y) < 20 ? truck : null)
            },
            showNotice: jest.fn(),
            baseControls: { endTool: jest.fn() }
        };
        const shortcuts = new MatchShortcuts(scene);

        shortcuts.run({ id: "scatter", index: 0 });
        expect(enqueued.at(-1)).toMatchObject({ type: COMMAND_TYPES.SCATTER, payload: { entityIds: [guard.id] } });

        shortcuts.run({ id: "holdFire", index: 0 });
        expect(enqueued.at(-1)).toMatchObject({ type: COMMAND_TYPES.STANCE, payload: { entityIds: [guard.id], stance: "hold_fire" } });

        shortcuts.run({ id: "patrol", index: 0 });
        expect(typeof pendingPick).toBe("function");
        pendingPick({ x: 300, y: 400 });
        expect(enqueued.at(-1)).toMatchObject({ type: COMMAND_TYPES.PATROL, payload: { entityIds: [guard.id], x: 300, y: 400 } });

        // G + click friendly truck -> Escort (targetId)
        shortcuts.run({ id: "guard", index: 0 });
        pendingPick({ x: truck.getComponent(TransformComponent).x, y: truck.getComponent(TransformComponent).y });
        expect(enqueued.at(-1)).toMatchObject({ type: COMMAND_TYPES.GUARD, payload: { entityIds: [guard.id], targetId: truck.id } });
    });
});
