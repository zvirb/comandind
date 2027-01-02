/**
 * Gate tests for C22:
 * - Flat shots stop at standing buildings (and damage them) and partly in woods
 * - Arcing shells clear buildings and woods
 * - Blocked units switch targets or step around cover unless stance is `hold`
 * - Accuracy falls with distance and movement over 1,000 shots; misses scatter,
 *   kick up dust, can hit bystanders, never hit friends by bullets, and missed
 *   shells hurt everyone near
 * - Same seed produces identical fights (including SaveLoad mid-fight)
 * - Equal-group fight duration stays within 10% of pre-C22 baseline
 * - 300 fighting units add <= 1.0 ms per step
 * - Plain-English tooltips ("Accurate up to X tiles"), never percentages
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import { Entity } from "../../Entity.js";
import { SelectionSystem } from "../../SelectionSystem.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { sideOf } from "../targeting.js";
import { formatWeaponAccuracyTooltip } from "../accuracy.js";
import { isBlockingBuilding } from "../lineOfFire.js";

const TILE = 48;
const DT = 1 / 15;
const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

async function loadData(weaponMutator = null) {
    const loader = new GameDataLoader({ fetchFn: readData });
    const raw = await loader.fetchRawData();
    if (weaponMutator) weaponMutator(raw.weapons);
    loader.applyRawData(raw);
    loader.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    return loader;
}

function createRig({
    data,
    seed = 1,
    tileMap = new TileMap({ width: 48, height: 48, tileSize: TILE }),
    combatRules = undefined,
    friendlyFire = true,
    onImpact = null,
    onFire = null,
    withPathfinding = true,
    withAI = false
} = {}) {
    Entity.nextId = 1;
    const world = new World({ seed });
    const rules = combatRules === undefined ? data.rules.combat : combatRules;
    world.addSystem(new MovementSystem(world));
    if (withPathfinding) world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    const projectiles = new ProjectileSystem(world, {
        tileSize: TILE,
        tileMap,
        friendlyFire,
        combatRules: rules,
        onImpact,
        onFire
    });
    const combat = new CombatSystem(world, projectiles, {
        tileMap,
        rimRangeBonusTiles: data.rules.bolideAnomaly?.rimRangeBonusTiles ?? 1,
        combatRules: rules
    });
    world.addSystem(combat);
    world.addSystem(projectiles);
    if (withAI) world.addSystem(new AISystem(world));
    const factory = new EntityFactory(world, data);
    return { world, factory, projectiles, combat, tileMap, data };
}

const centerOf = (tx, ty) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });
const stepTicks = (world, count) => {
    for (let i = 0; i < count; i++) world.update(DT);
};

function makeCustomWeapon(world, faction, tx, ty, weapon, armor = "none", hp = 200) {
    const e = world.createEntity();
    const pos = centerOf(tx, ty);
    e.addComponent(new TransformComponent(pos.x, pos.y));
    e.addComponent(new HealthComponent(hp, armor));
    e.addComponent(new UnitComponent("rifle", faction));
    e.addComponent(new MovementComponent());
    e.addComponent(new CommandComponent());
    e.addComponent(new CombatComponent(weapon.damage, weapon.range * TILE, 1 / weapon.reload, weapon, (weapon.minRange ?? 0) * TILE));
    return world.refreshEntity(e);
}

describe("C22 line of fire: buildings, woods, and arcing shells", () => {
    test("flat shots stop at standing buildings and damage them; flat pads and wire fences allow fire through", async () => {
        const data = await loadData();
        const rig = createRig({ data, seed: 42 });
        const { world, factory, projectiles } = rig;

        // Standing barracks blocks rifle, main-cannon, and rocket
        const barracks = factory.createBuilding("barracks", centerOf(12, 10).x, centerOf(12, 10).y, "factionB");
        expect(isBlockingBuilding(barracks)).toBe(true);
        const barracksHp0 = barracks.getComponent(HealthComponent).currentHealth;

        const rifle = factory.createPlayerUnit("rifle", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const tank = factory.createPlayerUnit("main-tank", centerOf(9, 10).x, centerOf(9, 10).y, "factionA");
        const rocket = factory.createPlayerUnit("rocket", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const targetBehind = factory.createPlayerUnit("harvester", centerOf(13.5, 10).x, centerOf(13.5, 10).y, "factionB");
        const targetHp0 = targetBehind.getComponent(HealthComponent).currentHealth;

        const rifleRes = projectiles.fire(rifle, targetBehind);
        expect(rifleRes).toMatchObject({ blocked: true, blockedBy: "building", hit: true });
        expect(barracks.getComponent(HealthComponent).currentHealth).toBeLessThan(barracksHp0);
        expect(targetBehind.getComponent(HealthComponent).currentHealth).toBe(targetHp0);

        const hpAfterRifle = barracks.getComponent(HealthComponent).currentHealth;
        projectiles.fire(tank, targetBehind);
        stepTicks(world, 20);
        expect(barracks.getComponent(HealthComponent).currentHealth).toBeLessThan(hpAfterRifle);
        expect(targetBehind.getComponent(HealthComponent).currentHealth).toBe(targetHp0);

        const hpAfterTank = barracks.getComponent(HealthComponent).currentHealth;
        projectiles.fire(rocket, targetBehind);
        stepTicks(world, 25);
        expect(barracks.getComponent(HealthComponent).currentHealth).toBeLessThan(hpAfterTank);
        expect(targetBehind.getComponent(HealthComponent).currentHealth).toBe(targetHp0);

        // Flat repair bay does NOT block direct fire
        const repairBay = factory.createBuilding("repair", centerOf(12, 20).x, centerOf(12, 20).y, "factionB");
        expect(repairBay.getComponent(BuildingComponent).flat).toBe(true);
        expect(isBlockingBuilding(repairBay)).toBe(false);
        const openRifle = factory.createPlayerUnit("rifle", centerOf(10, 20).x, centerOf(10, 20).y, "factionA");
        const openTarget = factory.createPlayerUnit("rifle", centerOf(12, 20).x, centerOf(12, 20).y, "factionB");
        expect(rig.combat.canFireAt(openRifle, openTarget)).toBe(true);

        // Non-solid wire fence does NOT block direct fire
        const fence = world.createEntity();
        fence.addComponent(new TransformComponent(centerOf(12, 28).x, centerOf(12, 28).y));
        fence.addComponent(new HealthComponent(100, "concrete"));
        const fb = new BuildingComponent("wire-fence", "factionB");
        fb.footprintWidth = TILE;
        fb.footprintHeight = TILE;
        fence.addComponent(fb);
        world.refreshEntity(fence);
        expect(isBlockingBuilding(fence)).toBe(false);

        const fShooter = factory.createPlayerUnit("rifle", centerOf(11, 28).x, centerOf(11, 28).y, "factionA");
        const fTarget = factory.createPlayerUnit("rifle", centerOf(13, 28).x, centerOf(13, 28).y, "factionB");
        expect(rig.combat.canFireAt(fShooter, fTarget)).toBe(true);
        world.destroy();
    });

    test("woods stop a growing share of flat shots by number of tree tiles crossed", async () => {
        const data = await loadData();
        const trial = (woodCount) => {
            const tileMap = new TileMap({ width: 32, height: 16, tileSize: TILE });
            for (let dx = 1; dx <= woodCount; dx++) {
                tileMap.setTerrain(5 + dx, 8, TERRAIN.TREES);
            }
            const rig = createRig({
                data,
                seed: 12345,
                tileMap,
                combatRules: { ...data.rules.combat, accuracyEnabled: false, treeBlockChance: 0.25 }
            });
            const longInstant = {
                id: "test-rifle",
                name: "Test rifle",
                damage: 10,
                range: 10,
                accurateRange: 10,
                minRange: 0,
                reload: 1,
                targets: ["ground"],
                projectile: { type: "instant" },
                splash: null,
                warhead: "small-arms",
                versus: { none: 1, light: 1, heavy: 1, wood: 1, concrete: 1, aircraft: 0 },
                trajectory: "direct"
            };
            const shooter = makeCustomWeapon(rig.world, "factionA", 5, 8, longInstant);
            const target = makeCustomWeapon(rig.world, "factionB", 13, 8, longInstant, "none", 100000);
            let blocked = 0;
            const shots = 400;
            for (let i = 0; i < shots; i++) {
                const res = rig.projectiles.fire(shooter, target);
                if (res.blockedBy === "woods") blocked++;
            }
            rig.world.destroy();
            return blocked / shots;
        };

        const b0 = trial(0);
        const b1 = trial(1);
        const b3 = trial(3);
        const b6 = trial(6);

        expect(b0).toBe(0);
        expect(b1).toBeGreaterThan(0.1);
        expect(b3).toBeGreaterThan(b1);
        expect(b6).toBeGreaterThan(b3);
    });

    test("arcing shells clear both standing buildings and thick woods", async () => {
        const data = await loadData();
        const tileMap = new TileMap({ width: 40, height: 30, tileSize: TILE });
        for (let tx = 11; tx <= 14; tx++) {
            tileMap.setTerrain(tx, 10, TERRAIN.TREES);
            tileMap.setTerrain(tx, 14, TERRAIN.TREES);
            tileMap.setTerrain(tx, 18, TERRAIN.TREES);
        }
        const rig = createRig({ data, seed: 77, tileMap });
        const { world, factory, projectiles } = rig;

        const barracksB = factory.createBuilding("barracks", centerOf(13, 10).x, centerOf(13, 10).y, "factionB");
        const bHp0 = barracksB.getComponent(HealthComponent).currentHealth;

        const shells = [
            { weaponId: "artillery-shell", ty: 10 },
            { weaponId: "mortar-shell", ty: 14 },
            { weaponId: "howitzer-shell", ty: 18 }
        ];

        for (const { weaponId, ty } of shells) {
            const w = data.weapons.get(weaponId);
            const shooter = makeCustomWeapon(world, "factionA", 10, ty, w, "light", 300);
            const target = factory.createPlayerUnit("harvester", centerOf(16.5, ty).x, centerOf(16.5, ty).y, "factionB");
            const hp0 = target.getComponent(HealthComponent).currentHealth;

            expect(rig.combat.canFireAt(shooter, target)).toBe(true);
            const p = projectiles.fire(shooter, target);
            expect(p.blockedBy).toBeNull();
            stepTicks(world, 30);
            expect(target.getComponent(HealthComponent).currentHealth).toBeLessThan(hp0);
        }

        // Standing barracks in the way took no direct shell hit from the artillery arc
        expect(barracksB.getComponent(HealthComponent).currentHealth).toBe(bHp0);
        world.destroy();
    });
});

describe("C22 target switching, stepping around cover, and hold stance", () => {
    test("blocked shooter picks an unblocked enemy when one is in range", async () => {
        const data = await loadData();
        const rig = createRig({ data, seed: 10 });
        const { world, factory } = rig;

        const shooter = factory.createPlayerUnit("rifle", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        factory.createBuilding("barracks", centerOf(11.5, 10).x, centerOf(11.5, 10).y, "factionB");
        const blocked = factory.createPlayerUnit("rifle", centerOf(13, 10).x, centerOf(13, 10).y, "factionB");
        const clear = factory.createPlayerUnit("rifle", centerOf(10, 12).x, centerOf(10, 12).y, "factionB");

        expect(rig.combat.canFireAt(shooter, blocked)).toBe(false);
        expect(rig.combat.canFireAt(shooter, clear)).toBe(true);
        stepTicks(world, 2);
        expect(shooter.getComponent(CombatComponent).target).toBe(clear);
        world.destroy();
    });

    test("blocked unit steps around a house to get a clear line; hold stance stays put", async () => {
        const data = await loadData();
        const rig = createRig({ data, seed: 15, withAI: true });
        const { world, factory } = rig;

        // Place a grid-aligned 2x2 barracks (tiles x=11..12, y=10..11) between shooter and sole enemy
        factory.createBuilding("barracks", 12 * TILE, 11 * TILE, "factionA");
        const mover = factory.createUnit("rifle", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const holder = factory.createUnit("rifle", centerOf(10, 11).x, centerOf(10, 11).y, "factionA");
        holder.getComponent(CommandComponent).stance = "hold";
        const holdX = holder.getComponent(TransformComponent).x;
        const holdY = holder.getComponent(TransformComponent).y;
        const enemy = factory.createPlayerUnit("harvester", centerOf(13, 10).x, centerOf(13, 10).y, "factionB");
        const enemyHp0 = enemy.getComponent(HealthComponent).currentHealth;
        const startY = mover.getComponent(TransformComponent).y;

        stepTicks(world, 120);

        expect(Math.abs(mover.getComponent(TransformComponent).y - startY)).toBeGreaterThan(20);
        expect(enemy.getComponent(HealthComponent).currentHealth).toBeLessThan(enemyHp0);
        expect(holder.getComponent(TransformComponent).x).toBe(holdX);
        expect(holder.getComponent(TransformComponent).y).toBe(holdY);
        world.destroy();
    });
});

describe("C22 hit rates, miss scatter, dust impacts, and collateral safety", () => {
    test("hit rates fall with distance and when shooter or target moves over 1,000 shots", async () => {
        const data = await loadData();
        const measure = (distTiles, shooterMoving, targetMoving) => {
            const rig = createRig({ data, seed: 2026 });
            const shooter = rig.factory.createPlayerUnit("rifle", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
            const target = rig.factory.createPlayerUnit("rifle", centerOf(10 + distTiles, 10).x, centerOf(10, 10).y, "factionB");
            target.getComponent(HealthComponent).maxHealth = 100000;
            target.getComponent(HealthComponent).currentHealth = 100000;
            if (shooterMoving) shooter.getComponent(MovementComponent).isMoving = true;
            if (targetMoving) target.getComponent(MovementComponent).isMoving = true;

            let hits = 0;
            const shots = 1000;
            for (let i = 0; i < shots; i++) {
                const res = rig.projectiles.fire(shooter, target);
                if (!res.missed) hits++;
            }
            rig.world.destroy();
            return hits / shots;
        };

        const nearStill = measure(1.5, false, false);
        const farStill = measure(4.8, false, false);
        const shooterMove = measure(4.8, true, false);
        const targetMove = measure(4.8, false, true);
        const nearMove = measure(1.5, true, true);
        const farMove = measure(4.8, true, true);

        expect(nearStill).toBe(1);
        expect(nearStill).toBeGreaterThan(farStill);
        expect(farStill).toBeGreaterThan(shooterMove);
        expect(farStill).toBeGreaterThan(targetMove);
        expect(nearMove).toBeGreaterThan(farMove);
    });

    test("missed bullets kick up dust, hit enemy bystanders, and never hit friendly units", async () => {
        const data = await loadData();
        const impacts = [];
        const rig = createRig({
            data,
            seed: 55,
            combatRules: { ...data.rules.combat, farAccuracy: 0.05, minDistanceAccuracy: 0.05, strayBulletHitRadiusPx: 26 },
            onImpact: (imp) => impacts.push(imp)
        });
        const { world, factory, projectiles } = rig;

        const shooter = factory.createPlayerUnit("rifle", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const target = factory.createPlayerUnit("rifle", centerOf(14.8, 10).x, centerOf(14.8, 10).y, "factionB");
        const targetPos = target.getComponent(TransformComponent);
        target.getComponent(HealthComponent).maxHealth = 100000;
        target.getComponent(HealthComponent).currentHealth = 100000;

        // Place dense rings of friendly and enemy bystanders around the miss zone
        const friends = [];
        const enemies = [];
        for (let i = 0; i < 8; i++) {
            const angle = (i / 8) * Math.PI * 2;
            const fx = targetPos.x + Math.cos(angle) * 42;
            const fy = targetPos.y + Math.sin(angle) * 42;
            const f = factory.createPlayerUnit("rifle", fx, fy, "factionA");
            f.getComponent(HealthComponent).maxHealth = 10000;
            f.getComponent(HealthComponent).currentHealth = 10000;
            friends.push(f);

            const ex = targetPos.x + Math.cos(angle + Math.PI / 8) * 42;
            const ey = targetPos.y + Math.sin(angle + Math.PI / 8) * 42;
            const e = factory.createPlayerUnit("rifle", ex, ey, "factionB");
            e.getComponent(HealthComponent).maxHealth = 10000;
            e.getComponent(HealthComponent).currentHealth = 10000;
            enemies.push(e);
        }

        let missedCount = 0;
        for (let i = 0; i < 500; i++) {
            const res = projectiles.fire(shooter, target);
            if (res.missed) missedCount++;
        }

        expect(missedCount).toBeGreaterThan(350);
        // Dust impact events fired at scattered points near target
        const scattered = impacts.filter((imp) => Math.hypot(imp.x - targetPos.x, imp.y - targetPos.y) > 10);
        expect(scattered.length).toBe(missedCount);

        // Enemies near miss zone took collateral hits
        const enemyDamage = enemies.reduce((sum, e) => sum + (10000 - e.getComponent(HealthComponent).currentHealth), 0);
        expect(enemyDamage).toBeGreaterThan(0);

        // Friends took ZERO damage from bullets
        const friendDamage = friends.reduce((sum, f) => sum + (10000 - f.getComponent(HealthComponent).currentHealth), 0);
        expect(friendDamage).toBe(0);
        world.destroy();
    });

    test("missed shells (artillery and direct tank cannon) hurt everyone nearby including friends", async () => {
        const data = await loadData();
        const rig = createRig({
            data,
            seed: 99,
            friendlyFire: true,
            combatRules: { ...data.rules.combat, farAccuracy: 0.05, minDistanceAccuracy: 0.05, missedShellBlastRadiusTiles: 0.9 }
        });
        const { world, factory, projectiles } = rig;

        // 1. Missed artillery shell with splash
        const arty = factory.createPlayerUnit("artillery", centerOf(6, 10).x, centerOf(6, 10).y, "factionA");
        const artyTarget = factory.createPlayerUnit("harvester", centerOf(14, 10).x, centerOf(14, 10).y, "factionB");
        artyTarget.getComponent(HealthComponent).maxHealth = 10000;
        artyTarget.getComponent(HealthComponent).currentHealth = 10000;
        const artyFriends = [];
        const artyEnemies = [];
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const fx = centerOf(14, 10).x + Math.cos(a) * 52;
            const fy = centerOf(14, 10).y + Math.sin(a) * 52;
            const f = factory.createPlayerUnit("main-tank", fx, fy, "factionA");
            const e = factory.createPlayerUnit("main-tank", fx + 10, fy + 10, "factionB");
            f.getComponent(HealthComponent).maxHealth = f.getComponent(HealthComponent).currentHealth = 5000;
            e.getComponent(HealthComponent).maxHealth = e.getComponent(HealthComponent).currentHealth = 5000;
            artyFriends.push(f);
            artyEnemies.push(e);
        }
        for (let i = 0; i < 12; i++) {
            projectiles.fire(arty, artyTarget);
            stepTicks(world, 30);
        }
        expect(artyFriends.some((f) => f.getComponent(HealthComponent).currentHealth < 5000)).toBe(true);
        expect(artyEnemies.some((e) => e.getComponent(HealthComponent).currentHealth < 5000)).toBe(true);

        // 2. Missed direct main-cannon shell (no splash field) still blasts nearby friend & foe
        const tank = factory.createPlayerUnit("main-tank", centerOf(6, 25).x, centerOf(6, 25).y, "factionA");
        const tankTarget = factory.createPlayerUnit("harvester", centerOf(11, 25).x, centerOf(11, 25).y, "factionB");
        tankTarget.getComponent(HealthComponent).maxHealth = 10000;
        tankTarget.getComponent(HealthComponent).currentHealth = 10000;
        const tankFriends = [];
        const tankEnemies = [];
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const fx = centerOf(11, 25).x + Math.cos(a) * 46;
            const fy = centerOf(11, 25).y + Math.sin(a) * 46;
            const f = factory.createPlayerUnit("main-tank", fx, fy, "factionA");
            const e = factory.createPlayerUnit("main-tank", fx + 6, fy + 6, "factionB");
            f.getComponent(HealthComponent).maxHealth = f.getComponent(HealthComponent).currentHealth = 5000;
            e.getComponent(HealthComponent).maxHealth = e.getComponent(HealthComponent).currentHealth = 5000;
            tankFriends.push(f);
            tankEnemies.push(e);
        }
        for (let i = 0; i < 16; i++) {
            projectiles.fire(tank, tankTarget);
            stepTicks(world, 15);
        }
        expect(tankFriends.some((f) => f.getComponent(HealthComponent).currentHealth < 5000)).toBe(true);
        expect(tankEnemies.some((e) => e.getComponent(HealthComponent).currentHealth < 5000)).toBe(true);
        world.destroy();
    });
});

describe("C22 determinism, balance tuning, performance, and tooltips", () => {
    test("same seed produces identical battle and SaveLoad mid-fight; different seed diverges", async () => {
        const data = await loadData();
        const makeMap = () => {
            const tileMap = new TileMap({ width: 32, height: 32, tileSize: TILE });
            tileMap.setTerrain(15, 14, TERRAIN.TREES);
            tileMap.setTerrain(15, 15, TERRAIN.TREES);
            tileMap.setTerrain(15, 16, TERRAIN.TREES);
            return tileMap;
        };
        const setupBattle = (seed, withPathfinding = true) => {
            const tileMap = makeMap();
            const rig = createRig({ data, seed, tileMap, withPathfinding, withAI: true });
            rig.factory.createBuilding("barracks", centerOf(16, 12).x, centerOf(16, 12).y, "neutral");
            for (let i = 0; i < 12; i++) {
                const row = i % 4;
                const col = Math.floor(i / 4);
                rig.factory.createUnit("rifle", centerOf(13 - col, 13 + row).x, centerOf(13 - col, 13 + row).y, "factionA");
                rig.factory.createUnit("rifle", centerOf(16 + col, 13 + row).x, centerOf(16 + col, 13 + row).y, "factionB");
            }
            return rig;
        };

        const runA = setupBattle(20261227, true);
        const runB = setupBattle(20261227, true);
        const runDiff = setupBattle(99999, true);

        for (let tick = 1; tick <= 60; tick++) {
            runA.world.update(DT);
            runB.world.update(DT);
            runDiff.world.update(DT);
            expect(hashSimState(runB.world)).toBe(hashSimState(runA.world));
        }

        const expectedHash = hashSimState(runA.world);
        expect(hashSimState(runDiff.world)).not.toBe(expectedHash);

        // SaveLoad mid-fight (matching SaveLoad.test.js / EmotionSystem.test.js: without PathfindingSystem's unserialized plan/crowd state)
        const saveRun = setupBattle(20261227, false);
        let midSave = null;
        for (let tick = 1; tick <= 25; tick++) {
            saveRun.world.update(DT);
        }
        expect(saveRun.projectiles.getActiveProjectiles()).toHaveLength(0);
        midSave = serializeMatch({ world: saveRun.world, seed: 20261227 });

        const restored = createRig({ data, seed: 1, tileMap: makeMap(), withPathfinding: false, withAI: true });
        deserializeMatch(midSave, { world: restored.world });
        for (let tick = 26; tick <= 60; tick++) {
            saveRun.world.update(DT);
            restored.world.update(DT);
            expect(hashSimState(restored.world)).toBe(hashSimState(saveRun.world));
        }

        runA.world.destroy();
        runB.world.destroy();
        runDiff.world.destroy();
        saveRun.world.destroy();
        restored.world.destroy();
    });

    test("equal-group fight duration stays within 10% of pre-C22 baseline", async () => {
        const baselineData = await loadData((weapons) => {
            weapons.rifle.damage = 8;
            weapons.rocket.damage = 18;
            weapons["main-cannon"].damage = 30;
            weapons["main-cannon"].reload = 1.5;
        });
        const liveData = await loadData();

        const runEqualFight = (data, roster, gapTiles, seed, accuracyEnabled) => {
            const tileMap = new TileMap({ width: 40, height: 40, tileSize: TILE });
            const rig = createRig({
                data,
                seed,
                tileMap,
                combatRules: { ...data.rules.combat, accuracyEnabled },
                withAI: true
            });
            roster.forEach((type, idx) => {
                const row = idx % 4;
                const col = Math.floor(idx / 4);
                rig.factory.createUnit(type, centerOf(12 - col, 16 + row).x, centerOf(12 - col, 16 + row).y, "factionA");
                rig.factory.createUnit(type, centerOf(12 + gapTiles + col, 16 + row).x, centerOf(12 + gapTiles + col, 16 + row).y, "factionB");
            });
            let ticks = 0;
            while (ticks < 1200) {
                rig.world.update(DT);
                ticks++;
                let a = 0;
                let b = 0;
                for (const e of rig.world.entities) {
                    if (!e.active) continue;
                    const s = sideOf(e);
                    if (s === "factionA") a++;
                    else if (s === "factionB") b++;
                }
                if (a === 0 || b === 0) break;
            }
            rig.world.destroy();
            return ticks;
        };

        const meanTicks = (data, roster, gap, accEnabled) => {
            let sum = 0;
            const runs = 20;
            for (let s = 1; s <= runs; s++) {
                sum += runEqualFight(data, roster, gap, 100 + s, accEnabled);
            }
            return sum / runs;
        };

        const rifleRoster = Array(8).fill("rifle");
        const baseRifle = meanTicks(baselineData, rifleRoster, 8, false);
        const c22Rifle = meanTicks(liveData, rifleRoster, 8, true);
        expect(Math.abs(c22Rifle - baseRifle) / baseRifle).toBeLessThanOrEqual(0.10);

        const tankRoster = Array(4).fill("main-tank");
        const baseTank = meanTicks(baselineData, tankRoster, 10, false);
        const c22Tank = meanTicks(liveData, tankRoster, 10, true);
        expect(Math.abs(c22Tank - baseTank) / baseTank).toBeLessThanOrEqual(0.10);
    });

    test("300 fighting units add no more than 1 ms per simulation step", async () => {
        const data = await loadData();
        const bench = (accuracyEnabled) => {
            const tileMap = new TileMap({ width: 48, height: 48, tileSize: TILE });
            const rig = createRig({
                data,
                seed: 7,
                tileMap,
                combatRules: { ...data.rules.combat, accuracyEnabled },
                withPathfinding: false,
                withAI: false
            });
            for (let i = 0; i < 150; i++) {
                const row = i % 15;
                const col = Math.floor(i / 15);
                const a = rig.factory.createPlayerUnit("rifle", centerOf(10 + col, 15 + row).x, centerOf(10 + col, 15 + row).y, "factionA");
                const b = rig.factory.createPlayerUnit("rifle", centerOf(22 + col, 15 + row).x, centerOf(22 + col, 15 + row).y, "factionB");
                a.getComponent(HealthComponent).maxHealth = a.getComponent(HealthComponent).currentHealth = 50000;
                b.getComponent(HealthComponent).maxHealth = b.getComponent(HealthComponent).currentHealth = 50000;
                // Keep opposite rows in range to sustain constant 300-unit fighting
                a.getComponent(TransformComponent).x = centerOf(18 + (col % 2) * 0.5, 15 + row).x;
                b.getComponent(TransformComponent).x = centerOf(20.5 + (col % 2) * 0.5, 15 + row).x;
            }
            stepTicks(rig.world, 5);
            const steps = 40;
            const t0 = performance.now();
            stepTicks(rig.world, steps);
            const elapsed = performance.now() - t0;
            rig.world.destroy();
            return elapsed / steps;
        };

        const baseMs = bench(false);
        const c22Ms = bench(true);
        expect(c22Ms - baseMs).toBeLessThanOrEqual(1.0);
    });

    test("weapon, build-card, and unit hover tooltips use plain tiles without percentages", async () => {
        const data = await loadData();
        expect(formatWeaponAccuracyTooltip(data.weapons.get("main-cannon"))).toBe("Accurate up to 6.4 tiles");

        for (const weapon of data.weapons.values()) {
            const tip = formatWeaponAccuracyTooltip(weapon);
            expect(tip).toMatch(/^Accurate up to \d+(\.\d+)? tiles?$/);
            expect(tip).not.toContain("%");
        }

        for (const def of [...data.units.values(), ...data.buildings.values()]) {
            if (!def.weaponInfo) continue;
            expect(def.text).toContain("Accurate up to ");
            expect(def.text).not.toContain("%");
        }

        const rig = createRig({ data, seed: 3 });
        const tank = rig.factory.createPlayerUnit("main-tank", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const canvas = { title: "" };
        const fakeStage = { children: [], addChild() {}, addChildAt() {}, removeChild() {}, getChildIndex: () => 0 };
        const selection = new SelectionSystem(rig.world, null, null, fakeStage, canvas, null, { tileSize: TILE });
        selection.updateHoverState(tank);
        expect(canvas.title).toContain("Accurate up to 6.4 tiles");
        expect(canvas.title).not.toContain("%");
        selection.updateHoverState(null);
        expect(canvas.title).toBe("");
        selection.destroy();
        rig.world.destroy();
    });
});
