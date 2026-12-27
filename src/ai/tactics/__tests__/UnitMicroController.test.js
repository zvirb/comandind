/**
 * Simulation gate tests for AI09: Scripted unit micro (focus fire, wounded retreat, kiting).
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../../../ecs/Component.js";
import { EntityFactory } from "../../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../../ecs/PathfindingSystem.js";
import { ProjectileSystem } from "../../../ecs/combat/ProjectileSystem.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../../ecs/System.js";
import { World } from "../../../ecs/World.js";
import { DEFAULT_TILE_SIZE, TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { AIOpponent, createUnitMicroNode } from "../../behaviorTree/index.js";
import {
    MICRO_ACTIONS,
    UnitMicroController,
    computeKiteStep,
    createMicroControllerForDifficulty,
    evaluateUnitRetreat,
    extractMicroSnapshot,
    selectFocusFireAssignments
} from "../UnitMicroController.js";

const DT = 1 / 15;
const TILE = DEFAULT_TILE_SIZE;
const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

let gameData;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function createCombatArena() {
    const world = new World();
    const tileMap = new TileMap({ width: 64, height: 64, tileSize: TILE });
    const commandSystem = new CommandSystem({ defaultPlayerId: "factionA" });
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    const projectiles = new ProjectileSystem(world, { tileSize: TILE, friendlyFire: false });
    world.addSystem(new CombatSystem(world, projectiles));
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, gameData);
    return { world, tileMap, commandSystem, factory };
}

function liveUnitsOf(world, faction) {
    return Array.from(world.entities).filter((e) => {
        if (!e.active || e.destroyed) return false;
        const u = e.getComponent(UnitComponent);
        const h = e.getComponent(HealthComponent);
        return u && u.faction === faction && h && !h.isDead;
    });
}

function totalHpOf(units) {
    return units.reduce((sum, u) => sum + u.getComponent(HealthComponent).currentHealth, 0);
}

function stepArena(arena, ticks, onTick = null) {
    for (let t = 0; t < ticks; t++) {
        if (onTick) onTick(t);
        arena.commandSystem.processTick(arena.world.tick + 1, { world: arena.world });
        arena.world.update(DT);
    }
}

describe("UnitMicroController (AI09)", () => {
    test("focus fire kills enemies sooner and wins against spread-fire tanks in ECS sim", () => {
        const arena = createCombatArena();
        const { world, factory, commandSystem } = arena;
        const micro = new UnitMicroController({ enableRetreat: false, enableKiting: false });

        const aTanks = [];
        const bTanks = [];
        for (let i = 0; i < 4; i++) {
            const y = (16 + i * 1.4) * TILE;
            const a = factory.createPlayerUnit("main-tank", 16 * TILE, y, "factionA");
            const b = factory.createPlayerUnit("main-tank", 20 * TILE, y, "factionB");
            // Ready weapons immediately so the opening volley fires on tick 1.
            a.getComponent(CombatComponent).lastAttackTime = -2000;
            b.getComponent(CombatComponent).lastAttackTime = -2000;
            aTanks.push(a);
            bTanks.push(b);
        }

        // Force factionB to spread fire one-to-one so we test focus fire cleanly.
        for (let i = 0; i < 4; i++) {
            commandSystem.enqueue(
                COMMAND_TYPES.ATTACK,
                { entityIds: [bTanks[i].id], targetId: aTanks[i].id },
                { tick: 1, playerId: "factionB" }
            );
        }

        let firstEnemyDeathMs = null;
        let firstFriendlyDeathMs = null;
        stepArena(arena, 450, (t) => {
            if (t % 3 === 0) {
                const snap = extractMicroSnapshot(world, "factionA", { tileSize: TILE });
                const res = micro.update({
                    simTimeMs: snap.simTimeMs,
                    friendlyUnits: snap.friendlyUnits,
                    enemyUnits: snap.enemyUnits,
                    enemyTargets: snap.enemyTargets
                });
                for (const cmd of res.commands) {
                    commandSystem.enqueue(cmd.type, cmd.payload, { tick: world.tick + 1, playerId: "factionA" });
                }
            }
            if (firstEnemyDeathMs === null && liveUnitsOf(world, "factionB").length < 4) {
                firstEnemyDeathMs = world.simTimeMs;
            }
            if (firstFriendlyDeathMs === null && liveUnitsOf(world, "factionA").length < 4) {
                firstFriendlyDeathMs = world.simTimeMs;
            }
        });

        const survivorsA = liveUnitsOf(world, "factionA");
        const survivorsB = liveUnitsOf(world, "factionB");
        expect(firstEnemyDeathMs).not.toBeNull();
        expect(firstFriendlyDeathMs === null || firstEnemyDeathMs < firstFriendlyDeathMs).toBe(true);
        expect(survivorsA.length).toBeGreaterThan(survivorsB.length);
        expect(totalHpOf(survivorsA)).toBeGreaterThan(totalHpOf(survivorsB));
    });

    test("anti-overkill splits excess shooters onto the next target", () => {
        const { commands, targetByUnitId } = selectFocusFireAssignments(
            [
                { id: 1, x: 0, y: 0, range: 240, minRange: 0, damage: 50, currentTargetId: null, currentCommand: null },
                { id: 2, x: 0, y: 20, range: 240, minRange: 0, damage: 50, currentTargetId: null, currentCommand: null },
                { id: 3, x: 0, y: 40, range: 240, minRange: 0, damage: 50, currentTargetId: null, currentCommand: null }
            ],
            [
                { id: 10, x: 150, y: 0, health: 10, maxHealth: 100, damage: 20, canAttack: true },
                { id: 11, x: 160, y: 20, health: 100, maxHealth: 100, damage: 20, canAttack: true }
            ],
            { overkillFactor: 1.15 }
        );

        expect(targetByUnitId.get(1)).toBe(10);
        expect(targetByUnitId.get(2)).toBe(11);
        expect(targetByUnitId.get(3)).toBe(11);
        expect(commands).toHaveLength(2);
    });

    test("retreats wounded unit to safety with hysteresis and re-engages when healed", () => {
        const arena = createCombatArena();
        const { world, factory, commandSystem } = arena;
        const micro = new UnitMicroController({
            retreatHealthRatio: 0.3,
            reengageHealthRatio: 0.55,
            enableKiting: false
        });
        const retreatPoint = { x: 4 * TILE, y: 16 * TILE };

        const wounded = factory.createPlayerUnit("main-tank", 16 * TILE, 16 * TILE, "factionA");
        wounded.getComponent(HealthComponent).currentHealth = 110; // 24% HP
        const healthyA = factory.createPlayerUnit("main-tank", 16 * TILE, 17.5 * TILE, "factionA");
        const healthyB = factory.createPlayerUnit("main-tank", 16 * TILE, 19 * TILE, "factionA");
        const enemy = factory.createPlayerUnit("main-tank", 20 * TILE, 17.5 * TILE, "factionB");
        for (const u of [wounded, healthyA, healthyB, enemy]) {
            u.getComponent(CombatComponent).lastAttackTime = -2000;
        }

        const startX = wounded.getComponent(TransformComponent).x;
        let issuedRetreat = false;

        stepArena(arena, 60, (t) => {
            if (t % 3 === 0) {
                const snap = extractMicroSnapshot(world, "factionA", { tileSize: TILE });
                const res = micro.update({
                    simTimeMs: snap.simTimeMs,
                    friendlyUnits: snap.friendlyUnits,
                    enemyUnits: snap.enemyUnits,
                    enemyTargets: snap.enemyTargets,
                    retreatPoint
                });
                for (const cmd of res.commands) {
                    if (cmd.action === MICRO_ACTIONS.RETREAT && cmd.payload.entityIds.includes(wounded.id)) {
                        issuedRetreat = true;
                    }
                    commandSystem.enqueue(cmd.type, cmd.payload, { tick: world.tick + 1, playerId: "factionA" });
                }
            }
        });

        expect(issuedRetreat).toBe(true);
        expect(wounded.active).toBe(true);
        expect(wounded.getComponent(TransformComponent).x).toBeLessThan(startX - TILE * 2);

        // Hysteresis: healing to 45% (between 30% and 55%) keeps retreating while threatened.
        const midRetreat = evaluateUnitRetreat(
            { id: 1, x: 15 * TILE, y: 16 * TILE, health: 200, maxHealth: 450, range: 240 },
            [{ id: 9, x: 18 * TILE, y: 16 * TILE, range: 240, damage: 30, canAttack: true }],
            { retreatPoint, wasRetreating: true }
        );
        expect(midRetreat.shouldRetreat).toBe(true);

        // Once healed above 55%, the unit stops retreating and re-engages.
        const healed = evaluateUnitRetreat(
            { id: 1, x: 15 * TILE, y: 16 * TILE, health: 300, maxHealth: 450, range: 240 },
            [{ id: 9, x: 18 * TILE, y: 16 * TILE, range: 240, damage: 30, canAttack: true }],
            { retreatPoint, wasRetreating: true }
        );
        expect(healed.shouldRetreat).toBe(false);
    });

    test("kites slower shorter-range enemies in ECS sim and backs out of minRange", () => {
        // Test A: live shoot-and-scoot comparison (kiting scout vs stationary scout vs 2 rifles)
        const runSkirmish = (enableKiting) => {
            const arena = createCombatArena();
            const { world, tileMap, factory, commandSystem } = arena;
            const micro = new UnitMicroController({ enableRetreat: false, enableKiting });

            const scout = factory.createPlayerUnit("scout", 24 * TILE, 20 * TILE, "factionA");
            const rifleA = factory.createPlayerUnit("rifle", 27.5 * TILE, 19.6 * TILE, "factionB");
            const rifleB = factory.createPlayerUnit("rifle", 27.5 * TILE, 20.4 * TILE, "factionB");
            for (const u of [scout, rifleA, rifleB]) {
                u.getComponent(CombatComponent).lastAttackTime = -2000;
            }
            commandSystem.enqueue(
                COMMAND_TYPES.ATTACK,
                { entityIds: [rifleA.id, rifleB.id], targetId: scout.id },
                { tick: 1, playerId: "factionB" }
            );

            let kiteMoves = 0;
            stepArena(arena, 260, (t) => {
                if (t % 2 === 0) {
                    const snap = extractMicroSnapshot(world, "factionA", { tileSize: TILE });
                    const res = micro.update({
                        simTimeMs: snap.simTimeMs,
                        friendlyUnits: snap.friendlyUnits,
                        enemyUnits: snap.enemyUnits,
                        enemyTargets: snap.enemyTargets,
                        tileMap,
                        mapBounds: { minX: 2 * TILE, minY: 2 * TILE, maxX: 60 * TILE, maxY: 60 * TILE }
                    });
                    for (const cmd of res.commands) {
                        if (cmd.action === MICRO_ACTIONS.KITE) kiteMoves++;
                        commandSystem.enqueue(cmd.type, cmd.payload, { tick: world.tick + 1, playerId: "factionA" });
                    }
                }
            });

            return {
                kiteMoves,
                scoutHp: scout.active ? scout.getComponent(HealthComponent).currentHealth : 0,
                scoutX: scout.getComponent(TransformComponent).x
            };
        };

        const kitingRun = runSkirmish(true);
        const standRun = runSkirmish(false);
        expect(kitingRun.kiteMoves).toBeGreaterThan(0);
        expect(kitingRun.scoutX).toBeLessThan(standRun.scoutX - TILE);
        expect(kitingRun.scoutHp).toBeGreaterThan(standRun.scoutHp);

        // Test B: minRange violation forces back-off even while weapon is ready.
        const minStep = computeKiteStep(
            { id: 1, x: 500, y: 500, speed: 60, range: 384, minRange: 96, weaponReady: true, cooldownRemainingMs: 0 },
            [{ id: 2, x: 560, y: 500, speed: 40, range: 144, damage: 15, canAttack: true }]
        );
        expect(minStep.shouldKite).toBe(true);
        expect(minStep.reason).toBe("min-range");
        expect(minStep.destination.x).toBeLessThan(500);
    });

    test("respects fog of war, ignores buried/wall buildings, is deterministic, and runs via AIOpponent", () => {
        const arena = createCombatArena();
        const { world, factory, commandSystem } = arena;

        const tank = factory.createPlayerUnit("main-tank", 10 * TILE, 10 * TILE, "factionA");
        tank.getComponent(CombatComponent).lastAttackTime = -2000;
        const hiddenEnemy = factory.createPlayerUnit("main-tank", 30 * TILE, 10 * TILE, "factionB");
        const nearEnemy = factory.createPlayerUnit("rifle", 13 * TILE, 10 * TILE, "factionB");
        const buriedLine = factory.createBuilding("pipe", 12 * TILE, 11 * TILE, "factionB");
        buriedLine.getComponent(BuildingComponent).buried = true;

        // Implicit sight check hides the far enemy and buried pipe.
        const snapAuto = extractMicroSnapshot(world, "factionA", { tileSize: TILE });
        expect(snapAuto.enemyUnits.map((e) => e.id)).toEqual([nearEnemy.id]);
        expect(snapAuto.enemyTargets.map((e) => e.id)).toEqual([nearEnemy.id]);

        // Explicit visibleEnemyIds strictly restricts micro knowledge.
        const snapEmpty = extractMicroSnapshot(world, "factionA", { visibleEnemyIds: new Set(), tileSize: TILE });
        expect(snapEmpty.enemyUnits).toEqual([]);
        expect(snapEmpty.enemyTargets).toEqual([]);
        expect(snapEmpty.enemyUnits.some((e) => e.id === hiddenEnemy.id)).toBe(false);

        // Determinism + difficulty scaling + AI01 behaviour-tree node bridge.
        const runOnce = () => {
            const c = createMicroControllerForDifficulty("hard");
            const s = extractMicroSnapshot(world, "factionA", { tileSize: TILE });
            return c.update({
                simTimeMs: 2000,
                friendlyUnits: s.friendlyUnits,
                enemyUnits: s.enemyUnits,
                enemyTargets: s.enemyTargets
            });
        };
        expect(runOnce()).toEqual(runOnce());
        expect(createMicroControllerForDifficulty("easy").enableKiting).toBe(false);
        expect(createMicroControllerForDifficulty("brutal").enableKiting).toBe(true);

        const ai = new AIOpponent({
            playerId: "factionA",
            faction: "factionA",
            root: createUnitMicroNode(new UnitMicroController()),
            decisionIntervalMs: 100
        });
        const res = ai.update(100, { world, commandSystem, tick: 1 });
        expect(res.commands).toHaveLength(1);
        expect(res.commands[0].type).toBe(COMMAND_TYPES.ATTACK);
        expect(res.commands[0].payload.targetId).toBe(nearEnemy.id);
    });
});
