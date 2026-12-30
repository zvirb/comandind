import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import {
    BuildingComponent,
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

function spawnCouncilTent(world, faction, x, y, { constructing = false, selling = false, hp = 400 } = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new HealthComponent(hp, "structure"));
    const b = new BuildingComponent("council-tent", 2, 2, faction);
    b.constructing = constructing;
    b.selling = selling;
    entity.addComponent(b);
    world.refreshEntity(entity);
    return entity;
}

describe("AB21 Council Tent emotion aura", () => {
    const T = 48;

    test("inside vs outside circle steadies NALF soldiers and vehicle crews, ignores enemies and unfinished tents", () => {
        // Fear fade comparison with an active tent (soldier + vehicle crew inside vs outside).
        // Start above shakenFear (400) so units do not count each other as calm friends.
        const { world } = buildBattleWorld(false);
        spawnCouncilTent(world, "factionB", 0, 0);
        const insideInf = spawnUnit(world, "factionB", 6 * T, 0, { unitType: "militia-fighter", unitClass: "infantry", damage: 0 });
        const insideCrew = spawnUnit(world, "factionB", 8 * T, 0, { unitType: "technical", unitClass: "vehicle", damage: 0 });
        const outsideInf = spawnUnit(world, "factionB", 9 * T, 0, { unitType: "militia-fighter", unitClass: "infantry", damage: 0 });
        for (const u of [insideInf, insideCrew, outsideInf]) {
            u.getComponent(EmotionComponent).fear = 500;
            u.getComponent(EmotionComponent).nextThinkTimeMs = 0;
        }
        world.stepFixedTick(0.05);
        // Clear fade = 30, tent bonus = 10 -> inside drops to 460, outside drops to 470.
        expect(insideInf.getComponent(EmotionComponent).fear).toBe(460);
        expect(insideCrew.getComponent(EmotionComponent).fear).toBe(460);
        expect(outsideInf.getComponent(EmotionComponent).fear).toBe(470);

        // Enemy soldier inside a NALF Council Tent circle receives no fear-fade bonus
        // (same result as standing beside any other enemy building of equal HP).
        const eSim = buildBattleWorld(false);
        spawnCouncilTent(eSim.world, "factionB", 0, 0, { hp: 400 });
        const enemyInside = spawnUnit(eSim.world, "factionA", 2 * T, 0, { unitType: "rifle", unitClass: "infantry", damage: 0 });
        enemyInside.getComponent(EmotionComponent).fear = 500;
        enemyInside.getComponent(EmotionComponent).nextThinkTimeMs = 0;

        const bSim = buildBattleWorld(false);
        const otherBuilding = bSim.world.createEntity();
        otherBuilding.addComponent(new TransformComponent(0, 0));
        otherBuilding.addComponent(new HealthComponent(400, "structure"));
        otherBuilding.addComponent(new BuildingComponent("barracks", 2, 2, "factionB"));
        bSim.world.refreshEntity(otherBuilding);
        const enemyBase = spawnUnit(bSim.world, "factionA", 2 * T, 0, { unitType: "rifle", unitClass: "infantry", damage: 0 });
        enemyBase.getComponent(EmotionComponent).fear = 500;
        enemyBase.getComponent(EmotionComponent).nextThinkTimeMs = 0;

        eSim.world.stepFixedTick(0.05);
        bSim.world.stepFixedTick(0.05);
        expect(enemyInside.getComponent(EmotionComponent).fear).toBe(enemyBase.getComponent(EmotionComponent).fear);

        // Panic line check: fear 850 (above 830, below 875) holds inside the circle and panics outside.
        const pSim = buildBattleWorld(false);
        spawnCouncilTent(pSim.world, "factionB", 0, 0);
        const calmInside = spawnUnit(pSim.world, "factionB", 5 * T, 0, { unitType: "militia-fighter", unitClass: "infantry", damage: 0 });
        const crewInside = spawnUnit(pSim.world, "factionB", 6 * T, 0, { unitType: "technical", unitClass: "vehicle", damage: 0 });
        const panicOutside = spawnUnit(pSim.world, "factionB", 9 * T, 0, { unitType: "militia-fighter", unitClass: "infantry", damage: 0 });
        const enemyNearTent = spawnUnit(pSim.world, "factionA", 3 * T, 0, { unitType: "rifle", unitClass: "infantry", damage: 0 });
        for (const u of [calmInside, crewInside, panicOutside, enemyNearTent]) {
            const em = u.getComponent(EmotionComponent);
            em.fear = 850;
            em.loyalty = 600;
            em.nextThinkTimeMs = 10000;
        }
        pSim.world.stepFixedTick(0.05);
        expect(calmInside.getComponent(EmotionComponent).panickingUntilMs).toBe(0);
        expect(crewInside.getComponent(EmotionComponent).panickingUntilMs).toBe(0);
        expect(panicOutside.getComponent(EmotionComponent).panickingUntilMs).toBeGreaterThan(0);
        expect(enemyNearTent.getComponent(EmotionComponent).panickingUntilMs).toBeGreaterThan(0);

        // Constructing and selling tents give no bonus.
        const uSim = buildBattleWorld(false);
        spawnCouncilTent(uSim.world, "factionB", 0, 0, { constructing: true });
        spawnCouncilTent(uSim.world, "factionB", 2 * T, 0, { selling: true });
        const u = spawnUnit(uSim.world, "factionB", T, 0, { unitType: "militia-fighter", unitClass: "infantry", damage: 0 });
        u.getComponent(EmotionComponent).fear = 300;
        u.getComponent(EmotionComponent).nextThinkTimeMs = 0;
        uSim.world.stepFixedTick(0.05);
        expect(u.getComponent(EmotionComponent).fear).toBe(270);
    });

    test("two overlapping Council Tents do not stack fade bonus or panic line bonus", () => {
        const oneSim = buildBattleWorld(false);
        spawnCouncilTent(oneSim.world, "factionB", 0, 0);
        const nearOne = spawnUnit(oneSim.world, "factionB", 2 * T, 0, { unitType: "militia-fighter", unitClass: "infantry", damage: 0 });
        nearOne.getComponent(EmotionComponent).fear = 300;
        nearOne.getComponent(EmotionComponent).nextThinkTimeMs = 0;

        const twoSim = buildBattleWorld(false);
        spawnCouncilTent(twoSim.world, "factionB", 0, 0);
        spawnCouncilTent(twoSim.world, "factionB", 3 * T, 0);
        const nearTwo = spawnUnit(twoSim.world, "factionB", 2 * T, 0, { unitType: "militia-fighter", unitClass: "infantry", damage: 0 });
        nearTwo.getComponent(EmotionComponent).fear = 300;
        nearTwo.getComponent(EmotionComponent).nextThinkTimeMs = 0;

        oneSim.world.stepFixedTick(0.05);
        twoSim.world.stepFixedTick(0.05);
        expect(nearOne.getComponent(EmotionComponent).fear).toBe(260);
        expect(nearTwo.getComponent(EmotionComponent).fear).toBe(nearOne.getComponent(EmotionComponent).fear);

        // At fear 880 (> 875 single-tent line, < 920 hypothetical double-tent line), unit near two tents still panics.
        const emTwo = nearTwo.getComponent(EmotionComponent);
        emTwo.fear = 880;
        emTwo.loyalty = 600;
        emTwo.nextThinkTimeMs = 10000;
        twoSim.world.stepFixedTick(0.05);
        expect(emTwo.panickingUntilMs).toBeGreaterThan(0);
    });

    test("destroyed Council Tent stops granting fear fade and panic line bonuses immediately", () => {
        const { world } = buildBattleWorld(false);
        const tent = spawnCouncilTent(world, "factionB", 0, 0, { hp: 400 });
        const fighter = spawnUnit(world, "factionB", 2 * T, 0, { unitType: "militia-fighter", unitClass: "infantry", damage: 0 });
        const em = fighter.getComponent(EmotionComponent);
        em.fear = 850;
        em.loyalty = 600;
        em.nextThinkTimeMs = 10000;

        // With tent intact, fighter holds steady at fear 850.
        world.stepFixedTick(0.05);
        expect(em.panickingUntilMs).toBe(0);

        // Once the tent reaches 0 HP (even before cleanup removes it), bonus ends immediately.
        tent.getComponent(HealthComponent).takeDamage(400);
        expect(tent.getComponent(HealthComponent).isDead).toBe(true);
        em.fear = 300;
        em.nextThinkTimeMs = 0;
        world.stepFixedTick(0.05);
        expect(em.fear).toBe(270);

        em.fear = 850;
        em.nextThinkTimeMs = 10000;
        world.stepFixedTick(0.05);
        expect(em.panickingUntilMs).toBeGreaterThan(0);
    });
});
