import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import {
    CombatComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { CombatSystem } from "../../System.js";
import { ProjectileSystem } from "../../combat/ProjectileSystem.js";
import { EmotionComponent } from "../EmotionComponent.js";
import { EmotionSystem } from "../EmotionSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { GameScene } from "../../../scenes/GameScene.js";
import { UIUpdateManager } from "../../../core/UIUpdateManager.js";

function spawnUnit(world, faction, x, y, {
    unitType = "rifle",
    unitClass = "infantry",
    hp = 100,
    damage = 10,
    range = 240,
    attackSpeed = 1,
    weapon = null,
    rules
} = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new HealthComponent(hp, "light"));
    const unit = new UnitComponent(unitType, faction, 100);
    unit.unitClass = unitClass;
    entity.addComponent(unit);
    if (damage > 0) {
        entity.addComponent(new CombatComponent(damage, range, attackSpeed, weapon));
    }
    entity.addComponent(new EmotionComponent({ unitId: entity.id, simTimeMs: world.simTimeMs, rules }));
    world.refreshEntity(entity);
    return entity;
}

function buildBattleWorld(useProjectiles = true) {
    Entity.nextId = 1;
    const world = new World();
    const projectileSystem = useProjectiles ? new ProjectileSystem(world, { tileSize: 48 }) : null;
    const combatSystem = new CombatSystem(world, projectileSystem);
    const emotionSystem = new EmotionSystem(world, { tileSize: 48 });
    world.addSystem(combatSystem);
    if (projectileSystem) world.addSystem(projectileSystem);
    world.addSystem(emotionSystem);
    return { world, combatSystem, projectileSystem, emotionSystem };
}

describe("EM02 EmotionSystem", () => {
    test("feelings rise from hits, kills, friend deaths within 6 tiles, outnumbered pressure, and fade over time", () => {
        const { world, emotionSystem } = buildBattleWorld(false);
        const shooter = spawnUnit(world, "factionA", 0, 0, { hp: 100, damage: 60 });
        const victim = spawnUnit(world, "factionB", 48, 0, { hp: 100, damage: 0 });
        const nearFriend = spawnUnit(world, "factionB", 48 + 5 * 48, 0, { hp: 100, damage: 0 });
        const farFriend = spawnUnit(world, "factionB", 48 + 7 * 48, 0, { hp: 100, damage: 0 });

        // Non-lethal hit raises fear on victim.
        emotionSystem.recordDamage({ attackerId: shooter.id, attackerSide: "factionA", target: victim, damage: 50, maxHealth: 100, killed: false });
        world.stepFixedTick(0.05);
        expect(victim.getComponent(EmotionComponent).fear).toBeGreaterThan(0);

        // Lethal hit gives shooter pride and hits nearFriend (<= 6 tiles) but not farFriend (> 6 tiles).
        victim.getComponent(HealthComponent).takeDamage(100);
        victim.active = false;
        emotionSystem.recordDamage({ attackerId: shooter.id, attackerSide: "factionA", target: victim, damage: 50, maxHealth: 100, killed: true });
        world.stepFixedTick(0.05);
        expect(shooter.getComponent(EmotionComponent).pride).toBeGreaterThan(200);
        expect(nearFriend.getComponent(EmotionComponent).anger).toBe(90);
        expect(nearFriend.getComponent(EmotionComponent).fear).toBeGreaterThan(0);
        expect(farFriend.getComponent(EmotionComponent).anger).toBe(0);

        // Remove enemies and let feelings fade over several seconds.
        shooter.active = false;
        const peakFear = nearFriend.getComponent(EmotionComponent).fear;
        const peakAnger = nearFriend.getComponent(EmotionComponent).anger;
        for (let i = 0; i < 60; i++) world.stepFixedTick(0.1);
        expect(nearFriend.getComponent(EmotionComponent).fear).toBeLessThan(peakFear);
        expect(nearFriend.getComponent(EmotionComponent).anger).toBeLessThan(peakAnger);
    });

    test("outnumbered units gain fear and calm friends relieve fear", () => {
        const { world } = buildBattleWorld(false);
        const alone = spawnUnit(world, "factionA", 0, 0, { hp: 100, damage: 0 });
        for (let i = 0; i < 4; i++) {
            spawnUnit(world, "factionB", 96 + i * 24, 0, { hp: 200, damage: 0 });
        }
        // Run 2 seconds (4 emotion steps)
        for (let i = 0; i < 40; i++) world.stepFixedTick(0.05);
        const aloneFear = alone.getComponent(EmotionComponent).fear;
        expect(aloneFear).toBeGreaterThan(0);

        // Compare with a unit supported by 4 calm friends in clear air.
        const backed = buildBattleWorld(false);
        const shaken = spawnUnit(backed.world, "factionA", 0, 0, { hp: 100, damage: 0 });
        shaken.getComponent(EmotionComponent).fear = 200;
        for (let i = 0; i < 4; i++) {
            spawnUnit(backed.world, "factionA", 48, i * 24, { hp: 100, damage: 0 });
        }
        const solo = buildBattleWorld(false);
        const soloShaken = spawnUnit(solo.world, "factionA", 0, 0, { hp: 100, damage: 0 });
        soloShaken.getComponent(EmotionComponent).fear = 200;
        for (let i = 0; i < 20; i++) {
            backed.world.stepFixedTick(0.05);
            solo.world.stepFixedTick(0.05);
        }
        expect(shaken.getComponent(EmotionComponent).fear).toBeLessThan(soloShaken.getComponent(EmotionComponent).fear);
    });

    test("entity recycled from pool starts with fresh emotions (E05)", () => {
        const { world } = buildBattleWorld(false);
        const first = spawnUnit(world, "factionA", 0, 0, { damage: 0 });
        const em1 = first.getComponent(EmotionComponent);
        em1.fear = 750;
        em1.anger = 620;
        em1.pride = 900;
        em1.loyalty = 950;
        first.active = false;
        world.stepFixedTick(0.05);

        const second = spawnUnit(world, "factionA", 48, 0, { damage: 0 });
        const em2 = second.getComponent(EmotionComponent);
        expect(em2.fear).toBe(0);
        expect(em2.anger).toBe(0);
        expect(em2.pride).toBe(200);
        expect(em2.loyalty).toBe(600);
        expect(em2.panickingUntilMs).toBe(0);
        expect(em2.savedOrder).toBeNull();
    });

    test("same 20v20 battle produces identical hashSimState across runs, save/load halfway, and replay", () => {
        function populate(world) {
            for (let i = 0; i < 20; i++) {
                const row = Math.floor(i / 5);
                const col = i % 5;
                spawnUnit(world, "factionA", col * 48, row * 48, { hp: 120, damage: 15, range: 300, attackSpeed: 1.5 });
                spawnUnit(world, "factionB", 240 + col * 48, row * 48, { hp: 120, damage: 15, range: 300, attackSpeed: 1.5 });
            }
        }

        const runA = buildBattleWorld(true);
        populate(runA.world);
        const runB = buildBattleWorld(true);
        populate(runB.world);
        const recorder = new ReplayRecorder({ seed: 7, tickHz: 15 });

        let midSave = null;
        for (let tick = 1; tick <= 120; tick++) {
            runA.world.stepFixedTick(1 / 15);
            runB.world.stepFixedTick(1 / 15);
            const hA = hashSimState(runA.world);
            expect(hashSimState(runB.world)).toBe(hA);
            recorder.recordCheckpoint(tick, hA);
            if (tick === 60) {
                midSave = serializeMatch({ world: runA.world, seed: 7 });
            }
        }
        const finalHash = hashSimState(runA.world);
        recorder.finish({ finalTick: 120, finalHash });

        // Ensure emotions actually changed during the battle.
        const activeEmotions = [...runA.world.entities].map((e) => e.getComponent(EmotionComponent)).filter(Boolean);
        expect(activeEmotions.some((em) => em.fear > 0 || em.pride > 200 || em.anger > 0)).toBe(true);

        // Save/load halfway into a fresh world and verify final hash matches uninterrupted run.
        const loaded = buildBattleWorld(true);
        deserializeMatch(midSave, { world: loaded.world });
        for (let tick = 61; tick <= 120; tick++) {
            loaded.world.stepFixedTick(1 / 15);
        }
        expect(hashSimState(loaded.world)).toBe(finalHash);

        // Replay with checkpoints verifies 0 desyncs.
        const replayWorld = buildBattleWorld(true);
        populate(replayWorld.world);
        const player = new ReplayPlayer(recorder.toJSON(), { speed: 1 });
        for (let tick = 1; tick <= 120; tick++) {
            player.stepFrame({ world: replayWorld.world });
        }
        expect(player.desyncs).toEqual([]);
        expect(hashSimState(replayWorld.world)).toBe(finalHash);
    });

    test("1,000 fighting units stay under 1 ms per turn on average in EmotionSystem", () => {
        const { world, emotionSystem } = buildBattleWorld(false);
        const tile = 48;
        for (let i = 0; i < 500; i++) {
            const xA = (i % 25) * tile;
            const yA = Math.floor(i / 25) * tile;
            spawnUnit(world, "factionA", xA, yA, { hp: 500, damage: 5, range: 240, attackSpeed: 0.8 });
            const xB = (30 + (i % 25)) * tile;
            const yB = Math.floor(i / 25) * tile;
            spawnUnit(world, "factionB", xB, yB, { hp: 500, damage: 5, range: 240, attackSpeed: 0.8 });
        }

        // Warm up once, then measure 60 turns of EmotionSystem.update().
        world.stepFixedTick(1 / 15);
        let totalMs = 0;
        const turns = 60;
        for (let i = 0; i < turns; i++) {
            world.tick++;
            world.simTimeMs += 67;
            const t0 = performance.now();
            emotionSystem.update();
            totalMs += performance.now() - t0;
        }
        const avgMs = totalMs / turns;
        expect(avgMs).toBeLessThan(1.0);
    });

    test("debug panel formats one emotion line per selected unit", () => {
        document.body.innerHTML = `
            <div id="performance-monitor">
                <span id="fps">0</span>
                <span id="draw-calls">0</span>
                <span id="sprite-count">0</span>
                <span id="memory">0 MB</span>
                <div id="debug-emotions"></div>
            </div>
        `;
        const { world } = buildBattleWorld(false);
        const u1 = spawnUnit(world, "factionA", 0, 0, { unitType: "rifle" });
        const u2 = spawnUnit(world, "factionA", 48, 0, { unitType: "main-tank" });
        u1.getComponent(EmotionComponent).fear = 320;
        u2.getComponent(EmotionComponent).pride = 610;

        const uiUpdateManager = new UIUpdateManager();
        const scene = new GameScene({}, {
            uiUpdateManager,
            performanceMonitor: { getFPS: () => 60, getMemoryUsage: () => 42 },
            application: { renderer: { drawCalls: 1 }, stage: { children: [] } }
        });
        scene.world = world;
        scene.selectionSystem = { selectedEntities: new Set([u2, u1]) };

        scene.updatePerformanceUI();
        uiUpdateManager.forceUpdate();
        const text = document.getElementById("debug-emotions").textContent;
        const lines = text.split("\n").filter(Boolean);
        expect(lines).toHaveLength(2);
        expect(lines[0]).toBe(`#${u1.id} rifle: F:320 A:0 P:200 L:600`);
        expect(lines[1]).toBe(`#${u2.id} main-tank: F:0 A:0 P:610 L:600`);
    });
});
