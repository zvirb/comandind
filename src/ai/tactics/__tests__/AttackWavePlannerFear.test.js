import { Entity } from "../../../ecs/Entity.js";
import { World } from "../../../ecs/World.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../../ecs/Component.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../../ecs/System.js";
import { PathfindingSystem } from "../../../ecs/PathfindingSystem.js";
import { EmotionComponent } from "../../../ecs/emotion/EmotionComponent.js";
import { EmotionSystem } from "../../../ecs/emotion/EmotionSystem.js";
import { executeCommand } from "../../../core/CommandSystem.js";
import { VisibilityGrid } from "../../../fog/VisibilityGrid.js";
import { sightOf } from "../../../fog/RadarContacts.js";
import { DEFAULT_TILE_SIZE, TileMap } from "../../../map/TileMap.js";
import { AttackWavePlanner, WAVE_STATES, scoreTargetCandidate } from "../AttackWavePlanner.js";
import { extractMicroSnapshot } from "../UnitMicroController.js";

const TILE = DEFAULT_TILE_SIZE;

function makeArena(width = 40, height = 40) {
    Entity.nextId = 1;
    const tileMap = new TileMap({ width, height, tileSize: TILE });
    const world = new World();
    world.tileMap = tileMap;
    const pathfinding = new PathfindingSystem(world, tileMap);
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(pathfinding);
    world.addSystem(new CombatSystem(world, null, { tileMap }));
    world.addSystem(new EmotionSystem(world, { tileSize: TILE, tileMap }));
    const visibility = new VisibilityGrid(width, height);
    return { world, tileMap, pathfinding, visibility };
}

function addUnit(world, { faction = "factionA", unitType = "light-tank", tx = 5, ty = 10, health = 200, damage = 15, range = 200, speed = 180, loyalty = 600, sight = 6 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new VelocityComponent());
    const move = new MovementComponent(speed);
    move.movementClass = "tracked";
    e.addComponent(move);
    e.addComponent(new HealthComponent(health));
    const unit = new UnitComponent(unitType, faction, 0);
    unit.unitClass = "vehicle";
    unit.sight = sight;
    e.addComponent(unit);
    e.addComponent(new CombatComponent(damage, range, 1));
    e.addComponent(new CommandComponent());
    const em = new EmotionComponent({ unitId: e.id, simTimeMs: world.simTimeMs });
    em.loyalty = loyalty;
    em.nervePercent = 100;
    e.addComponent(em);
    world.refreshEntity(e);
    return e;
}

function addBuilding(world, { faction = "factionB", buildingType = "refinery", tx = 14, ty = 10 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(800));
    const b = new BuildingComponent(buildingType, faction, 0);
    b.footprintWidth = TILE * 2;
    b.footprintHeight = TILE * 2;
    e.addComponent(b);
    world.refreshEntity(e);
    return e;
}

function getVisibleEnemyIds(world, visibility, faction, tileSize = TILE) {
    const own = [];
    const foes = [];
    for (const e of world.entities) {
        if (!e.active || e.destroyed) continue;
        const u = e.getComponent(UnitComponent);
        const b = e.getComponent(BuildingComponent);
        const f = u?.faction || b?.faction;
        if (f === faction) own.push(e);
        else if (f) foes.push(e);
    }
    visibility.syncEntities(own, { tileSize, getSightRadius: (entity) => sightOf(entity, tileSize) });
    const ids = new Set();
    for (const e of foes) {
        const t = e.getComponent(TransformComponent);
        if (!t) continue;
        if (visibility.isTileVisible(faction, Math.floor(t.x / tileSize), Math.floor(t.y / tileSize))) {
            ids.add(e.id);
        }
    }
    return ids;
}

function stepMs(world, totalMs, dtMs = 100) {
    const steps = Math.ceil(totalMs / dtMs);
    for (let i = 0; i < steps; i++) {
        world.update(dtMs / 1000);
    }
}

describe("EM09 AttackWavePlanner reckons with fear (fog-honest)", () => {
    test("attacking AI wave where 1/3 panic retreats to recover and attacks again once steady", () => {
        const { world, pathfinding, visibility } = makeArena();
        const rallyPoint = { x: 4.5 * TILE, y: 10.5 * TILE };
        const aiSquad = [
            addUnit(world, { faction: "factionA", tx: 4, ty: 9 }),
            addUnit(world, { faction: "factionA", tx: 4, ty: 10 }),
            addUnit(world, { faction: "factionA", tx: 4, ty: 11 }),
            addUnit(world, { faction: "factionA", tx: 5, ty: 9 }),
            addUnit(world, { faction: "factionA", tx: 5, ty: 10 }),
            addUnit(world, { faction: "factionA", tx: 5, ty: 11 })
        ];
        addBuilding(world, { faction: "factionB", buildingType: "refinery", tx: 10, ty: 10 });
        addUnit(world, { faction: "factionB", tx: 10, ty: 12, damage: 0, range: 10 });

        const planner = new AttackWavePlanner({
            minWaveSize: 4,
            regroupCooldownMs: 1000,
            retreatArrivalDist: 90
        });

        // Step 1: Launch wave.
        const vis1 = getVisibleEnemyIds(world, visibility, "factionA");
        const snap1 = extractMicroSnapshot(world, "factionA", { visibleEnemyIds: vis1, tileSize: TILE });
        const launch = planner.update({
            simTimeMs: world.simTimeMs,
            availableUnits: snap1.friendlyUnits,
            enemyTargets: snap1.enemyTargets,
            enemyDefenders: snap1.enemyUnits,
            rallyPoint,
            retreatPoint: rallyPoint
        });
        expect(launch.state).toBe(WAVE_STATES.ATTACKING);
        expect(launch.action).toBe("attack");
        executeCommand({ type: launch.command.type, tick: world.tick, playerId: "factionA", seq: 0, payload: launch.command.payload }, { world, pathfindingSystem: pathfinding });

        // Move the wave slightly closer and drive 2 of 6 (exactly 1/3) into panic.
        stepMs(world, 600);
        aiSquad[0].getComponent(EmotionComponent).fear = 980;
        aiSquad[1].getComponent(EmotionComponent).fear = 980;
        stepMs(world, 100);

        const vis2 = getVisibleEnemyIds(world, visibility, "factionA");
        const snap2 = extractMicroSnapshot(world, "factionA", { visibleEnemyIds: vis2, tileSize: TILE });
        expect(snap2.friendlyUnits.filter((u) => u.panicking).length).toBe(2);

        const retreatRes = planner.update({
            simTimeMs: world.simTimeMs,
            availableUnits: snap2.friendlyUnits,
            enemyTargets: snap2.enemyTargets,
            enemyDefenders: snap2.enemyUnits,
            rallyPoint,
            retreatPoint: rallyPoint
        });
        expect(retreatRes.state).toBe(WAVE_STATES.RETREATING);
        expect(retreatRes.action).toBe("retreat");
        expect(retreatRes.reason).toBe("panic");
        executeCommand({ type: retreatRes.command.type, tick: world.tick, playerId: "factionA", seq: 1, payload: retreatRes.command.payload }, { world, pathfindingSystem: pathfinding });

        // Verify panicking units stored the retreat order and steady units march home.
        expect(aiSquad[0].getComponent(EmotionComponent).savedOrder?.type).toBe("move");

        // Let panic expire and survivors march back to rallyPoint (polling planner every 500 ms like SkirmishMatchAI).
        let sawRecovered = false;
        let regroup = null;
        for (let t = 0; t < 25000; t += 500) {
            stepMs(world, 500);
            const visLoop = getVisibleEnemyIds(world, visibility, "factionA");
            const snapLoop = extractMicroSnapshot(world, "factionA", { visibleEnemyIds: visLoop, tileSize: TILE });
            if (snapLoop.friendlyUnits.every((u) => !u.panicking)) sawRecovered = true;
            regroup = planner.update({
                simTimeMs: world.simTimeMs,
                availableUnits: snapLoop.friendlyUnits,
                enemyTargets: snapLoop.enemyTargets,
                enemyDefenders: snapLoop.enemyUnits,
                rallyPoint,
                retreatPoint: rallyPoint
            });
            if (regroup.command) {
                executeCommand({
                    type: regroup.command.type,
                    tick: world.tick,
                    playerId: "factionA",
                    seq: 2 + t,
                    payload: regroup.command.payload
                }, { world, pathfindingSystem: pathfinding });
            }
            if (regroup.state === WAVE_STATES.GATHERING) break;
        }
        expect(sawRecovered).toBe(true);
        expect(regroup.state).toBe(WAVE_STATES.GATHERING);

        // Once steady and past regroup cooldown, wave attacks again.
        stepMs(world, 1200);
        const vis4 = getVisibleEnemyIds(world, visibility, "factionA");
        const snap4 = extractMicroSnapshot(world, "factionA", { visibleEnemyIds: vis4, tileSize: TILE });
        const relaunch = planner.update({
            simTimeMs: world.simTimeMs,
            availableUnits: snap4.friendlyUnits,
            enemyTargets: snap4.enemyTargets,
            enemyDefenders: snap4.enemyUnits,
            rallyPoint,
            retreatPoint: rallyPoint
        });
        expect(relaunch.state).toBe(WAVE_STATES.ATTACKING);
        expect(relaunch.action).toBe("attack");
    });

    test("visible panicking enemy defenders make AI press borderline odds and prefer the routing target", () => {
        const steadyDefenders = [
            { id: 10, x: 500, y: 500, health: 100, maxHealth: 100, panicking: false },
            { id: 11, x: 520, y: 500, health: 100, maxHealth: 100, panicking: false },
            { id: 12, x: 540, y: 500, health: 100, maxHealth: 100, panicking: false },
            { id: 13, x: 560, y: 500, health: 100, maxHealth: 100, panicking: false },
            { id: 14, x: 580, y: 500, health: 100, maxHealth: 100, panicking: false }
        ];
        const routingDefenders = steadyDefenders.map((d, i) => ({ ...d, panicking: i < 4 }));

        const cand = { id: 99, type: "refinery", x: 520, y: 500, health: 500, maxHealth: 500 };
        expect(scoreTargetCandidate(cand, { enemyDefenders: routingDefenders })).toBeGreaterThan(
            scoreTargetCandidate(cand, { enemyDefenders: steadyDefenders })
        );

        const waveUnits = [
            { id: 1, x: 500, y: 500, health: 100, maxHealth: 100, panicking: false },
            { id: 2, x: 510, y: 500, health: 100, maxHealth: 100, panicking: false }
        ];
        // 2 vs 5 steady (0.4 < 0.5) => retreats.
        const steadyPlanner = new AttackWavePlanner({ minWaveSize: 2 });
        steadyPlanner.state = WAVE_STATES.ATTACKING;
        steadyPlanner.waveIds = new Set([1, 2]);
        steadyPlanner.initialWaveStrength = 2;
        steadyPlanner.currentTargetId = 99;
        expect(steadyPlanner.update({
            simTimeMs: 5000,
            availableUnits: waveUnits,
            enemyTargets: [cand],
            enemyDefenders: steadyDefenders
        }).state).toBe(WAVE_STATES.RETREATING);

        // 2 vs 5 where 4/5 visible defenders are panicking => presses attack!
        const pressPlanner = new AttackWavePlanner({ minWaveSize: 2 });
        pressPlanner.state = WAVE_STATES.ATTACKING;
        pressPlanner.waveIds = new Set([1, 2]);
        pressPlanner.initialWaveStrength = 2;
        pressPlanner.currentTargetId = 99;
        const pressRes = pressPlanner.update({
            simTimeMs: 5000,
            availableUnits: waveUnits,
            enemyTargets: [cand],
            enemyDefenders: routingDefenders
        });
        expect(pressRes.state).toBe(WAVE_STATES.ATTACKING);
        expect(pressRes.action).toBe("press");
    });

    test("unseen panicking enemies outside VisibilityGrid give zero extra knowledge", () => {
        const makeScenario = (hiddenPanicking) => {
            const { world, visibility } = makeArena();
            addUnit(world, { faction: "factionA", tx: 4, ty: 10, sight: 4 });
            addUnit(world, { faction: "factionA", tx: 4, ty: 11, sight: 4 });
            // Visible target within sight radius.
            const visibleTarget = addBuilding(world, { faction: "factionB", buildingType: "refinery", tx: 7, ty: 10 });
            // Hidden enemy far away in fog.
            const hiddenFoe = addUnit(world, { faction: "factionB", tx: 30, ty: 30, damage: 20 });
            if (hiddenPanicking) {
                const em = hiddenFoe.getComponent(EmotionComponent);
                em.fear = 980;
                em.panickingUntilMs = world.simTimeMs + 8000;
            }
            const visibleIds = getVisibleEnemyIds(world, visibility, "factionA");
            const snap = extractMicroSnapshot(world, "factionA", { visibleEnemyIds: visibleIds, tileSize: TILE });
            const planner = new AttackWavePlanner({ minWaveSize: 2 });
            const decision = planner.update({
                simTimeMs: world.simTimeMs,
                availableUnits: snap.friendlyUnits,
                enemyTargets: snap.enemyTargets,
                enemyDefenders: snap.enemyUnits,
                rallyPoint: { x: 4 * TILE, y: 10 * TILE }
            });
            return {
                enemyUnitIds: snap.enemyUnits.map((e) => e.id),
                enemyTargetIds: snap.enemyTargets.map((e) => e.id),
                visibleTargetId: visibleTarget.id,
                decision: {
                    state: decision.state,
                    action: decision.action,
                    targetId: decision.target?.id ?? null,
                    unitIds: decision.unitIds,
                    command: decision.command
                }
            };
        };

        const calm = makeScenario(false);
        const panicked = makeScenario(true);
        expect(calm.enemyUnitIds).toEqual([]);
        expect(panicked.enemyUnitIds).toEqual([]);
        expect(calm.enemyTargetIds).toEqual([calm.visibleTargetId]);
        expect(panicked.enemyTargetIds).toEqual([panicked.visibleTargetId]);
        expect(panicked.decision).toEqual(calm.decision);
    });
});
