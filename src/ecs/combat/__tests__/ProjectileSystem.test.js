import fs from "fs";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import {
    AISystem,
    CombatSystem,
    MovementSystem,
    UnitMovementSystem
} from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { TileMap } from "../../../map/TileMap.js";
import { EntityFactory } from "../../EntityFactory.js";
import {
    CombatComponent,
    CommandComponent,
    HealthComponent,
    TransformComponent
} from "../../Component.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { PROJECTILES, flightTime } from "../weapons.js";
import { damageAgainst } from "../damage.js";
import {
    BALLISTIC_HIT_RADIUS,
    ProjectileSystem
} from "../ProjectileSystem.js";

const TILE = 24;
const DT = 1 / 15;
const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

function createMatch(onImpact = null) {
    return new GameDataLoader({ fetchFn: readData }).loadGameData().then((data) => {
        data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
        const world = new World();
        world.addSystem(new MovementSystem(world));
        world.addSystem(new PathfindingSystem(world, new TileMap({ width: 64, height: 64 })));
        world.addSystem(new UnitMovementSystem(world));
        world.addSystem(new CombatSystem(world));
        const projectiles = new ProjectileSystem(world, { tileSize: TILE, onImpact });
        world.addSystem(projectiles);
        world.addSystem(new AISystem(world));
        const factory = new EntityFactory(world, data);
        return { world, factory, projectiles, data };
    });
}

const at = (tiles) => (32 + tiles) * TILE;

function stepTicks(world, count) {
    for (let i = 0; i < count; i++) {
        world.update(DT);
    }
}

describe("ProjectileSystem (C04)", () => {
    test("instant weapon hits immediately without spawning an in-flight projectile", async () => {
        const impacts = [];
        const { world, factory, projectiles } = await createMatch((imp) => impacts.push(imp));
        const shooter = factory.createPlayerUnit("rifle", at(0), at(0), "factionA");
        const target = factory.createPlayerUnit("rifle", at(2.5), at(0), "factionB");
        const health = target.getComponent(HealthComponent);
        const weapon = shooter.getComponent(CombatComponent).weapon;
        const expectedDamage = damageAgainst(weapon, health.armorType);
        const startHp = health.currentHealth;

        expect(weapon.projectile.type).toBe(PROJECTILES.INSTANT);
        projectiles.fire(shooter, target);

        expect(projectiles.getActiveProjectiles()).toHaveLength(0);
        expect(health.currentHealth).toBe(startHp - expectedDamage);
        expect(impacts).toHaveLength(1);
        expect(impacts[0].type).toBe(PROJECTILES.INSTANT);
        expect(impacts[0].damage).toBe(expectedDamage);
        expect(impacts[0].target).toBe(target);
        world.destroy();
    });

    test("ballistic shell travels with parabolic arc and damages stationary target on arrival", async () => {
        const impacts = [];
        const { world, factory, projectiles } = await createMatch((imp) => impacts.push(imp));
        const artillery = factory.createPlayerUnit("artillery", at(0), at(0), "factionA");
        const target = factory.createPlayerUnit("harvester", at(6), at(0), "factionB");
        const health = target.getComponent(HealthComponent);
        const weapon = artillery.getComponent(CombatComponent).weapon;
        const startHp = health.currentHealth;
        const expectedDamage = damageAgainst(weapon, health.armorType);
        const expectedFlight = flightTime(weapon, 6);

        expect(weapon.projectile.type).toBe(PROJECTILES.BALLISTIC);
        const p = projectiles.fire(artillery, target);

        // No instant damage on launch tick
        expect(projectiles.getActiveProjectiles()).toHaveLength(1);
        expect(health.currentHealth).toBe(startHp);

        // Advance roughly half flight time -> positive parabolic arc height
        const halfTicks = Math.max(1, Math.floor((expectedFlight * 0.5) / DT));
        stepTicks(world, halfTicks);
        expect(projectiles.getActiveProjectiles()).toHaveLength(1);
        expect(p.z).toBeGreaterThan(0);
        expect(health.currentHealth).toBe(startHp);

        // Advance past impact time
        const remainTicks = Math.ceil((expectedFlight * 0.6) / DT) + 2;
        stepTicks(world, remainTicks);
        expect(projectiles.getActiveProjectiles()).toHaveLength(0);
        expect(impacts).toHaveLength(1);
        expect(impacts[0].type).toBe(PROJECTILES.BALLISTIC);
        expect(impacts[0].target).toBe(target);
        expect(health.currentHealth).toBe(startHp - expectedDamage);
        world.destroy();
    });

    test("ballistic shell misses a target that moves beyond BALLISTIC_HIT_RADIUS before arrival", async () => {
        const impacts = [];
        const { world, factory, projectiles } = await createMatch((imp) => impacts.push(imp));
        const artillery = factory.createPlayerUnit("artillery", at(0), at(0), "factionA");
        const target = factory.createPlayerUnit("scout", at(6), at(0), "factionB");
        target.getComponent(CommandComponent).stance = "hold"; // else it drives up and shoots back
        const startHp = target.getComponent(HealthComponent).currentHealth;

        projectiles.fire(artillery, target);
        // Move target well away from launch coordinates before impact
        target.getComponent(TransformComponent).x += BALLISTIC_HIT_RADIUS + 40;
        stepTicks(world, 20);

        expect(projectiles.getActiveProjectiles()).toHaveLength(0);
        expect(impacts).toHaveLength(1);
        expect(impacts[0].target).toBeNull();
        expect(impacts[0].damage).toBe(0);
        expect(target.getComponent(HealthComponent).currentHealth).toBe(startHp);
        expect(projectiles.getPoolStats().inUse).toBe(0);
        world.destroy();
    });

    test("ballistic shell hits a building using its footprint edge distance", async () => {
        const impacts = [];
        const { world, factory, projectiles } = await createMatch((imp) => impacts.push(imp));
        const tank = factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
        const power = factory.createBuilding("power", at(4), at(0), "factionB");
        const startHp = power.getComponent(HealthComponent).currentHealth;

        projectiles.fire(tank, power);
        stepTicks(world, 10);

        expect(impacts).toHaveLength(1);
        expect(impacts[0].target).toBe(power);
        expect(power.getComponent(HealthComponent).currentHealth).toBeLessThan(startHp);
        world.destroy();
    });

    test("homing missile tracks a moving target and ignores recycled entity slots", async () => {
        const impacts = [];
        const { world, factory, projectiles } = await createMatch((imp) => impacts.push(imp));
        const shooter = factory.createPlayerUnit("rocket", at(0), at(0), "factionA");
        const air = factory.createPlayerUnit("air", at(3.5), at(0), "factionB");
        const startHp = air.getComponent(HealthComponent).currentHealth;

        // First missile tracks a maneuvering aircraft
        const m1 = projectiles.fire(shooter, air);
        expect(m1.type).toBe(PROJECTILES.HOMING);
        stepTicks(world, 2);
        air.getComponent(TransformComponent).y += 3.5 * TILE;
        stepTicks(world, 18);
        expect(impacts).toHaveLength(1);
        expect(impacts[0].target).toBe(air);
        expect(air.getComponent(HealthComponent).currentHealth).toBeLessThan(startHp);

        // Second missile whose target dies and whose object is recycled mid-flight
        const fragile = factory.createPlayerUnit("air", at(3.5), at(0), "factionB");
        projectiles.fire(shooter, fragile);
        fragile.active = false;
        world.removeEntity(fragile);
        world.cleanupEntities();
        const recycled = world.createEntity();
        expect(recycled).toBe(fragile);
        const decoyHealth = new HealthComponent(200);
        recycled.addComponent(new TransformComponent(at(5), at(0)));
        recycled.addComponent(decoyHealth);
        world.refreshEntity(recycled);

        stepTicks(world, 15);
        expect(projectiles.getActiveProjectiles()).toHaveLength(0);
        expect(decoyHealth.currentHealth).toBe(200);
        expect(impacts[1].target).toBeNull();
        expect(impacts[1].damage).toBe(0);
        world.destroy();
    });

    test("pools and reuses projectile records with zero leaked references", async () => {
        const { world, factory, projectiles } = await createMatch();
        const tank = factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
        const target = factory.createBuilding("power", at(4), at(0), "factionB");
        target.getComponent(HealthComponent).maxHealth = 10000;
        target.getComponent(HealthComponent).currentHealth = 10000;

        for (let volley = 0; volley < 25; volley++) {
            projectiles.fire(tank, target);
            stepTicks(world, 6);
        }

        const stats = projectiles.getPoolStats();
        expect(stats.inUse).toBe(0);
        expect(stats.reused).toBeGreaterThanOrEqual(20);
        expect(stats.created).toBeLessThanOrEqual(5);
        expect(world.componentPools.has("projectile")).toBe(true);

        const pooled = projectiles.pool.free[0];
        expect(pooled.attacker).toBeNull();
        expect(pooled.target).toBeNull();
        expect(pooled.weapon).toBeNull();
        expect(pooled.active).toBe(false);
        world.destroy();
    });

    test("shifts in-flight projectiles on map growth and stays deterministic", async () => {
        const a = await createMatch();
        const b = await createMatch();

        const shooterA = a.factory.createPlayerUnit("artillery", at(0), at(0), "factionA");
        const targetA = a.factory.createPlayerUnit("harvester", at(6), at(0), "factionB");
        const pA = a.projectiles.fire(shooterA, targetA);
        stepTicks(a.world, 3);
        const beforeX = pA.x;
        const beforeTargetX = pA.targetX;
        a.world.shiftPosition({ x: 240, y: 120, path: (p) => p, point: (p) => p });
        expect(pA.x).toBe(beforeX + 240);
        expect(pA.targetX).toBe(beforeTargetX + 240);
        expect(pA.y).toBeCloseTo(at(0) + 120, 5);

        // Identical determinism check on clean worlds
        const runPair = async () => {
            const m = await createMatch();
            const s = m.factory.createPlayerUnit("main-tank", at(0), at(0), "factionA");
            const t = m.factory.createPlayerUnit("harvester", at(4), at(0), "factionB");
            const p = m.projectiles.fire(s, t);
            stepTicks(m.world, 2);
            const mid = { x: p.x, y: p.y, z: p.z };
            stepTicks(m.world, 10);
            const hp = t.getComponent(HealthComponent).currentHealth;
            m.world.destroy();
            return { mid, hp };
        };
        const r1 = await runPair();
        const r2 = await runPair();
        expect(r1).toEqual(r2);

        a.world.destroy();
        b.world.destroy();
    });
});
