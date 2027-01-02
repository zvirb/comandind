/** @jest-environment node */
import fs from "fs";
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { TileMap } from "../../../map/TileMap.js";
import { EntityFactory } from "../../EntityFactory.js";
import {
    AIComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent
} from "../../Component.js";
import { COMMAND_TYPES, CommandSystem, VALID_STANCES } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState } from "../../../game/matchState.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import {
    DEFAULT_GUARD_ALERT_TILES,
    DEFAULT_GUARD_LEASH_TILES,
    RETALIATION_MEMORY_MS,
    STANCES,
    canAutoTargetInStance,
    canChaseInStance,
    isProvokedBy,
    isValidStance,
    normalizeStance,
    recordIncomingFire,
    stanceAlertRadiusPx,
    stanceChaseLimitPx,
    stanceOf
} from "../stances.js";

const TILE = 48;
const DT = 1 / 15;
const ORIGIN_X = 16;
const ORIGIN_Y = 24;
const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

let cachedData = null;

async function loadData() {
    if (!cachedData) {
        cachedData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    }
    return cachedData;
}

function buildSimWorld({ withProjectiles = false } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 64, height: 48, tileSize: TILE });
    const pathfinding = new PathfindingSystem(world, tileMap);
    world.addSystem(new MovementSystem(world));
    world.addSystem(pathfinding);
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    let projectiles = null;
    if (withProjectiles) {
        projectiles = new ProjectileSystem(world, { tileSize: TILE });
        world.addSystem(projectiles);
    }
    world.addSystem(new AISystem(world));
    return { world, tileMap, pathfinding, projectiles };
}

async function setup({ withProjectiles = false } = {}) {
    Entity.nextId = 1;
    const data = await loadData();
    const { world, tileMap, pathfinding, projectiles } = buildSimWorld({ withProjectiles });
    const factory = new EntityFactory(world, data, null, { headless: true });
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    const match = createMatchState({ factionA: { credits: 1000 }, factionB: { credits: 1000 } });

    const atX = (tiles) => (ORIGIN_X + tiles) * TILE;
    const atY = (tiles) => (ORIGIN_Y + tiles) * TILE;
    // The distances below are laid out for a tank that reaches 5 tiles, whatever its gun does in the data
    const withTestRange = (entity, id) => {
        if (id === "main-tank") entity.getComponent(CombatComponent).range = 5 * TILE;
        return entity;
    };
    const unit = (id, tilesX, side = "factionA", tilesY = 0) => withTestRange(factory.createUnit(id, atX(tilesX), atY(tilesY), side), id);
    const playerUnit = (id, tilesX, side = "factionA", tilesY = 0) => withTestRange(factory.createPlayerUnit(id, atX(tilesX), atY(tilesY), side), id);
    const setStance = (entities, stance, playerId = "factionA") => {
        const list = Array.isArray(entities) ? entities : [entities];
        commands.enqueue(COMMAND_TYPES.STANCE, { entityIds: list.map((e) => e.id), stance }, { tick: world.tick + 1, playerId });
        commands.processTick(world.tick + 1, { world, match, pathfindingSystem: pathfinding });
    };
    const issue = (type, payload, playerId = "factionA") => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId });
        commands.processTick(world.tick + 1, { world, match, pathfindingSystem: pathfinding });
    };
    const run = (seconds) => {
        const steps = Math.round(seconds * 15);
        for (let i = 0; i < steps; i++) {
            commands.processTick(world.tick + 1, { world, match, pathfindingSystem: pathfinding });
            world.stepFixedTick(DT);
        }
    };
    const tileX = (entity) => entity.getComponent(TransformComponent).x / TILE - ORIGIN_X;
    const targetOf = (entity) => entity.getComponent(CombatComponent).target;
    const healthOf = (entity) => entity.getComponent(HealthComponent).currentHealth;

    return { world, tileMap, pathfinding, projectiles, factory, commands, match, at: atX, atX, atY, unit, playerUnit, setStance, issue, run, tileX, targetOf, healthOf };
}

describe("stance helpers and validation (U07)", () => {
    test("exports the four stances and normalizes space-separated return fire", () => {
        expect(VALID_STANCES).toEqual(["aggressive", "guard", "hold", "return_fire", "hold_fire"]);
        expect(normalizeStance("return fire")).toBe(STANCES.RETURN_FIRE);
        expect(isValidStance("return fire")).toBe(true);
        expect(isValidStance("aggressive")).toBe(true);
        expect(isValidStance("guard")).toBe(true);
        expect(isValidStance("hold")).toBe(true);
        expect(isValidStance("berserk")).toBe(false);
        expect(canChaseInStance(STANCES.HOLD)).toBe(false);
        expect(canChaseInStance("hold_fire")).toBe(false);
        expect(canChaseInStance(STANCES.AGGRESSIVE)).toBe(true);
        expect(canChaseInStance(STANCES.GUARD)).toBe(true);
        expect(canChaseInStance(STANCES.RETURN_FIRE)).toBe(true);
        expect(stanceAlertRadiusPx({ alertRadius: 200 }, STANCES.AGGRESSIVE)).toBe(400);
        expect(stanceAlertRadiusPx({ alertRadius: 200 }, STANCES.GUARD)).toBe(200);
        expect(stanceAlertRadiusPx({ alertRadius: 200 }, STANCES.HOLD)).toBe(0);
        expect(stanceChaseLimitPx({ leashRadius: 300 }, STANCES.AGGRESSIVE)).toBe(Infinity);
        expect(stanceChaseLimitPx({ leashRadius: 300 }, STANCES.GUARD)).toBe(300);
        expect(stanceChaseLimitPx({ leashRadius: 300 }, STANCES.RETURN_FIRE)).toBe(150);
        expect(stanceChaseLimitPx({ leashRadius: 300 }, STANCES.HOLD)).toBe(0);
    });

    test("retaliation memory ignores friendly and allied fire and expires after RETALIATION_MEMORY_MS", async () => {
        const { world, unit } = await setup();
        world.match = {
            players: [
                { id: "factionA", faction: "factionA", team: "1" },
                { id: "factionC", faction: "factionC", team: "1" },
                { id: "factionB", faction: "factionB", team: "2" }
            ]
        };
        const defender = unit("main-tank", 0, "factionA");
        const ally = unit("main-tank", 1, "factionA");
        const allyTeam = unit("main-tank", 1, "factionC");
        const enemy = unit("main-tank", 2, "factionB");

        expect(recordIncomingFire(defender, ally.id, "factionA", 1000)).toBe(false);
        expect(isProvokedBy(defender.getComponent(CombatComponent), ally.id, 1000)).toBe(false);

        expect(recordIncomingFire(defender, allyTeam.id, "factionC", 1000)).toBe(false);
        expect(isProvokedBy(defender.getComponent(CombatComponent), allyTeam.id, 1000)).toBe(false);

        expect(recordIncomingFire(defender, enemy.id, "factionB", 1000)).toBe(true);
        expect(isProvokedBy(defender.getComponent(CombatComponent), enemy.id, 1000)).toBe(true);
        expect(isProvokedBy(defender.getComponent(CombatComponent), enemy.id, 1000 + RETALIATION_MEMORY_MS)).toBe(false);
    });
});

describe("aggressive stance (U07)", () => {
    test("auto-targets in range, spots enemies beyond guard alert, chases past guard leash, and holds new ground", async () => {
        const sim = await setup();
        const tank = sim.unit("main-tank", 0, "factionA");
        const nearEnemy = sim.unit("harvester", 4, "factionB");
        sim.setStance(tank, STANCES.AGGRESSIVE);

        sim.run(0.5);
        expect(sim.targetOf(tank)).toBe(nearEnemy);
        nearEnemy.active = false;
        sim.world.cleanupEntities();

        // Enemy stands 13 tiles away (past 8-tile guard alert, inside 16-tile aggressive alert)
        const scout = sim.unit("harvester", DEFAULT_GUARD_ALERT_TILES + 5, "factionB");
        sim.setStance(scout, STANCES.HOLD);
        sim.run(3);
        expect(sim.tileX(tank)).toBeGreaterThan(2);

        // Retreating enemy pulls attacker far beyond the 12-tile guard leash
        sim.issue(COMMAND_TYPES.MOVE, { entityIds: [scout.id], x: sim.atX(DEFAULT_GUARD_LEASH_TILES + 12), y: sim.atY(0) }, "factionB");
        sim.run(22);
        expect(sim.tileX(tank)).toBeGreaterThan(DEFAULT_GUARD_LEASH_TILES + 3);

        // Once the enemy dies, the aggressive unit stays on the ground it took instead of snapping back
        scout.active = false;
        sim.world.cleanupEntities();
        sim.run(2);
        const settledX = sim.tileX(tank);
        expect(settledX).toBeGreaterThan(DEFAULT_GUARD_LEASH_TILES + 3);
        sim.run(10);
        expect(Math.abs(sim.tileX(tank) - settledX)).toBeLessThan(0.5);
    });
});

describe("guard stance (U07)", () => {
    test("default guard ignores unreachable enemies, clamps pursuit to leash, and walks back when outside leash", async () => {
        const sim = await setup();
        const tank = sim.unit("main-tank", 0, "factionA");
        expect(stanceOf(tank)).toBe(STANCES.GUARD);

        // Unreachable enemy far past leash + weapon range is ignored (no oscillation at leash boundary)
        const unreachable = sim.unit("harvester", DEFAULT_GUARD_LEASH_TILES + 10, "factionB");
        sim.setStance(unreachable, STANCES.HOLD);
        sim.run(5);
        expect(Math.abs(sim.tileX(tank))).toBeLessThan(0.2);

        // Enemy inside alert radius (7 tiles) draws the guard out; retreating beyond leash is clamped at leash
        unreachable.active = false;
        sim.world.cleanupEntities();
        const runner = sim.unit("harvester", 7, "factionB");
        sim.setStance(runner, STANCES.HOLD);
        sim.run(2);
        expect(sim.tileX(tank)).toBeGreaterThan(1);
        sim.issue(COMMAND_TYPES.MOVE, { entityIds: [runner.id], x: sim.atX(DEFAULT_GUARD_LEASH_TILES + 10), y: sim.atY(0) }, "factionB");
        sim.run(12);
        expect(sim.tileX(tank)).toBeLessThanOrEqual(DEFAULT_GUARD_LEASH_TILES + 0.5);

        // Manually placed beyond leash radius, a guard breaks off pursuit and walks back inside leash toward post
        tank.getComponent(TransformComponent).x = sim.atX(DEFAULT_GUARD_LEASH_TILES + 3);
        const beyond = sim.unit("harvester", DEFAULT_GUARD_LEASH_TILES + 11, "factionB");
        sim.setStance(beyond, STANCES.HOLD);
        sim.run(8);
        expect(sim.tileX(tank)).toBeLessThan(DEFAULT_GUARD_LEASH_TILES);
    });

    test("explicit GUARD order returns strictly to its guarded post after an in-leash kill", async () => {
        const sim = await setup();
        const tank = sim.unit("main-tank", 0, "factionA");
        sim.issue(COMMAND_TYPES.GUARD, { entityIds: [tank.id], x: sim.atX(0), y: sim.atY(0) }, "factionA");

        const target = sim.unit("rifle", 7, "factionB");
        sim.setStance(target, STANCES.HOLD);
        sim.run(3);
        expect(sim.tileX(tank)).toBeGreaterThan(1);
        sim.run(15);
        expect(target.active).toBe(false);

        sim.run(12);
        expect(Math.abs(sim.tileX(tank))).toBeLessThan(0.5);
    });
});

describe("hold stance (U07)", () => {
    test("fires in range, never chases outside range, stops active chase, and still obeys explicit orders", async () => {
        const sim = await setup();
        const tank = sim.unit("main-tank", 0, "factionA");
        sim.setStance(tank, STANCES.HOLD);

        // Fires on enemy inside weapon range
        const inRange = sim.unit("harvester", 4, "factionB");
        sim.setStance(inRange, STANCES.HOLD);
        sim.run(2);
        expect(sim.targetOf(tank)).toBe(inRange);
        expect(sim.healthOf(inRange)).toBeLessThan(inRange.getComponent(HealthComponent).maxHealth);

        // Retreats out of range -> hold unit drops target and refuses to chase
        sim.issue(COMMAND_TYPES.MOVE, { entityIds: [inRange.id], x: sim.atX(9), y: sim.atY(0) }, "factionB");
        sim.run(8);
        expect(Math.abs(sim.tileX(tank))).toBeLessThan(0.1);
        expect(sim.targetOf(tank)).toBeNull();

        // Switching an autonomously chasing unit to hold stops movement immediately
        const chaser = sim.unit("main-tank", 0, "factionA", 6);
        const runner = sim.unit("harvester", 7, "factionB", 6);
        sim.setStance(runner, STANCES.HOLD);
        sim.run(1);
        expect(chaser.getComponent(MovementComponent).isMoving).toBe(true);
        sim.setStance(chaser, STANCES.HOLD);
        expect(chaser.getComponent(MovementComponent).isMoving).toBe(false);
        const frozenX = sim.tileX(chaser);
        sim.run(3);
        expect(Math.abs(sim.tileX(chaser) - frozenX)).toBeLessThan(0.1);

        // Explicit ATTACK order still overrides hold stance and pursues the target
        sim.issue(COMMAND_TYPES.ATTACK, { entityIds: [tank.id], targetId: inRange.id }, "factionA");
        sim.run(6);
        expect(sim.tileX(tank)).toBeGreaterThan(1.5);
    });
});

describe("return_fire stance (U07)", () => {
    test("ignores unprovoked enemies, retaliates against projectile/direct attackers only, and forgets after timeout", async () => {
        const sim = await setup({ withProjectiles: true });
        const defender = sim.unit("main-tank", 0, "factionA");
        const bystander = sim.unit("harvester", 3.5, "factionB");
        const shooter = sim.unit("main-tank", 4.5, "factionB");
        sim.setStance(defender, STANCES.RETURN_FIRE);
        sim.setStance(bystander, STANCES.HOLD);
        sim.setStance(shooter, STANCES.HOLD);

        // Before being hit, defender ignores both enemies
        expect(canAutoTargetInStance(defender, bystander, sim.world.simTimeMs)).toBe(false);
        expect(sim.targetOf(defender)).toBeNull();

        // Once hit by shooter's projectile, defender retaliates against shooter only
        sim.run(2.5);
        expect(sim.healthOf(defender)).toBeLessThan(defender.getComponent(HealthComponent).maxHealth);
        expect(sim.targetOf(defender)).toBe(shooter);
        expect(sim.healthOf(shooter)).toBeLessThan(shooter.getComponent(HealthComponent).maxHealth);
        expect(sim.healthOf(bystander)).toBe(bystander.getComponent(HealthComponent).maxHealth);

        // Switching an already-firing unit to return_fire drops an unprovoked target immediately
        const guardTank = sim.unit("main-tank", 0, "factionA", 8);
        const passiveFoe = sim.unit("harvester", 3, "factionB", 8);
        sim.setStance(passiveFoe, STANCES.HOLD);
        sim.run(0.5);
        expect(sim.targetOf(guardTank)).toBe(passiveFoe);
        sim.setStance(guardTank, STANCES.RETURN_FIRE);
        expect(sim.targetOf(guardTank)).toBeNull();
    });

    test("closes within short retaliation leash when hit from outside range, never exceeds it, and returns to post", async () => {
        const sim = await setup({ withProjectiles: false });
        const defender = sim.unit("main-tank", 0, "factionA");
        const attacker = sim.unit("main-tank", 7, "factionB");
        sim.setStance(defender, STANCES.RETURN_FIRE);
        sim.setStance(attacker, STANCES.HOLD);

        // Direct incoming hit from 7 tiles away (outside defender's 5-tile range, inside 6-tile leash + 5-tile range)
        recordIncomingFire(defender, attacker.id, "factionB", sim.world.simTimeMs);
        sim.run(4);
        expect(sim.tileX(defender)).toBeGreaterThan(1);
        expect(sim.tileX(defender)).toBeLessThanOrEqual(DEFAULT_GUARD_LEASH_TILES * 0.5 + 0.5);

        // Once retaliation memory expires and attacker is out of memory, defender returns to post
        sim.run(RETALIATION_MEMORY_MS / 1000 + 2);
        // Simulate attacker disappearing so defender stands down back at post
        attacker.active = false;
        sim.world.cleanupEntities();
        sim.run(8);
        expect(Math.abs(sim.tileX(defender))).toBeLessThan(0.5);
    });
});

describe("player units and determinism (U07)", () => {
    test("createPlayerUnit has an AIComponent from the start and obeys stance rules", async () => {
        const sim = await setup();
        const playerTank = sim.playerUnit("main-tank", 0, "factionA");
        expect(playerTank.hasComponent(AIComponent)).toBe(true);

        sim.setStance(playerTank, "return fire");
        expect(playerTank.getComponent(CommandComponent).stance).toBe(STANCES.RETURN_FIRE);

        const foe = sim.unit("harvester", 4, "factionB");
        sim.setStance(foe, STANCES.HOLD);
        sim.run(2);
        expect(sim.targetOf(playerTank)).toBeNull();
        expect(sim.healthOf(foe)).toBe(foe.getComponent(HealthComponent).maxHealth);

        sim.setStance(playerTank, STANCES.AGGRESSIVE);
        sim.run(1);
        expect(sim.targetOf(playerTank)).toBe(foe);
    });

    test("matches hashSimState deterministically across identical runs and mid-battle SaveLoad with all stances", async () => {
        async function runBattle({ withProjectiles = false, saveAt = null } = {}) {
            const sim = await setup({ withProjectiles });
            const agg = sim.unit("main-tank", -2, "factionA", -4);
            const grd = sim.unit("main-tank", -2, "factionA", 0);
            const hld = sim.unit("main-tank", -2, "factionA", 4);
            const ret = sim.unit("main-tank", -2, "factionA", 8);
            sim.setStance(agg, STANCES.AGGRESSIVE);
            sim.setStance(grd, STANCES.GUARD);
            sim.setStance(hld, STANCES.HOLD);
            sim.setStance(ret, STANCES.RETURN_FIRE);

            const enemies = [
                sim.unit("main-tank", 4, "factionB", -4),
                sim.unit("main-tank", 4, "factionB", 0),
                sim.unit("main-tank", 4, "factionB", 4),
                sim.unit("main-tank", 4, "factionB", 8)
            ];
            for (const e of enemies) sim.setStance(e, STANCES.GUARD, "factionB");

            if (saveAt === null) {
                sim.run(4);
                return hashSimState(sim.world);
            }

            sim.run(saveAt);
            const saved = serializeMatch({
                world: sim.world,
                match: sim.match,
                commandSystem: sim.commands,
                seed: 20261228,
                tileMap: sim.tileMap,
                meta: { mode: "skirmish" }
            });
            const fresh = buildSimWorld({ withProjectiles });
            const freshCmds = new CommandSystem({ defaultPlayerId: "factionA" });
            const restored = deserializeMatch(saved, { world: fresh.world, commandSystem: freshCmds });
            const remaining = Math.round((4 - saveAt) * 15);
            for (let i = 0; i < remaining; i++) {
                freshCmds.processTick(fresh.world.tick + 1, {
                    world: fresh.world,
                    match: restored.match,
                    pathfindingSystem: fresh.pathfinding
                });
                fresh.world.stepFixedTick(DT);
            }
            return hashSimState(fresh.world);
        }

        // Identical uninterrupted runs match bit-for-bit with projectiles enabled
        const projA = await runBattle({ withProjectiles: true });
        const projB = await runBattle({ withProjectiles: true });
        expect(projB).toBe(projA);

        // Mid-battle SaveLoad round-trip (direct hit mode, since SaveLoad does not serialize in-flight projectiles)
        const directA = await runBattle({ withProjectiles: false });
        const directLoaded = await runBattle({ withProjectiles: false, saveAt: 2 });
        expect(directLoaded).toBe(directA);
    });
});
