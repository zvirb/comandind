/**
 * Tests for C16: High-ground downhill bonus, direct-fire cliff & concrete blast
 * wall blocking, and indirect ballistic fire (mortar/howitzer/rocket-truck/chemical-mortar)
 * arcing cleanly over ridges and walls.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { elevationRangeBonus, hasDirectLineOfFire, isInRange } from "../targeting.js";
import {
    INDIRECT_FIRE_UNITS,
    INDIRECT_UNIT_WEAPONS,
    TRAJECTORIES,
    isIndirectWeapon,
    weaponTrajectory
} from "../weapons.js";
import { isSolidBlastWall } from "../lineOfFire.js";

const TILE = 48;
const DT = 1 / 15;
const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

async function createRig(tileMap = new TileMap({ width: 40, height: 40, tileSize: TILE })) {
    const data = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    const projectiles = new ProjectileSystem(world, { tileSize: TILE, tileMap });
    const combat = new CombatSystem(world, projectiles, { tileMap, rimRangeBonusTiles: 1 });
    world.addSystem(combat);
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, data);
    return { world, factory, projectiles, combat, data, tileMap };
}

const centerOf = (tx, ty) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

function makeWall(world, buildingType, faction, tx, ty, { armor = "concrete", isWall = true, constructing = false } = {}) {
    const e = world.createEntity();
    const pos = centerOf(tx, ty);
    e.addComponent(new TransformComponent(pos.x, pos.y));
    e.addComponent(new HealthComponent(300, armor));
    const b = new BuildingComponent(buildingType, faction);
    b.isWall = isWall;
    b.footprintWidth = TILE;
    b.footprintHeight = TILE;
    b.constructing = constructing;
    e.addComponent(b);
    return world.refreshEntity(e);
}

function makeIndirectUnit(world, data, unitType, faction, tx, ty) {
    const e = world.createEntity();
    const pos = centerOf(tx, ty);
    e.addComponent(new TransformComponent(pos.x, pos.y));
    e.addComponent(new HealthComponent(160, "light"));
    e.addComponent(new UnitComponent(unitType, faction));
    const weaponId = INDIRECT_UNIT_WEAPONS[unitType];
    const weapon = data.weapons.get(weaponId);
    e.addComponent(new CombatComponent(weapon.damage, weapon.range * TILE, 1 / weapon.reload, weapon, weapon.minRange * TILE));
    return world.refreshEntity(e);
}

function stepTicks(world, count) {
    for (let i = 0; i < count; i++) world.update(DT);
}

describe("High-ground downhill bonus & direct vs indirect trajectories (C16)", () => {
    test("weapon definitions classify direct vs indirect ballistic trajectories accurately", async () => {
        const { world, data } = await createRig();
        expect(INDIRECT_FIRE_UNITS).toEqual(
            expect.arrayContaining(["artillery", "mortar-gunner", "siege-howitzer", "rocket-truck", "chemical-mortar"])
        );
        for (const id of ["rifle", "rocket", "machine-gun", "light-gun", "light-cannon", "main-cannon", "heavy-cannon", "turret-gun", "flak", "aa-missile", "air-missile"]) {
            expect(weaponTrajectory(data.weapons.get(id))).toBe(TRAJECTORIES.DIRECT);
            expect(isIndirectWeapon(data.weapons.get(id))).toBe(false);
        }
        for (const id of ["artillery-shell", "mortar-shell", "howitzer-shell", "rocket-salvo", "chemical-mortar-shell", "bomb"]) {
            expect(weaponTrajectory(data.weapons.get(id))).toBe(TRAJECTORIES.BALLISTIC);
            expect(isIndirectWeapon(data.weapons.get(id))).toBe(true);
        }
        world.destroy();
    });

    test("elevated ground units gain flat +1 tile downhill range bonus (0 flat, 0 uphill, 0 air)", async () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: TILE });
        map.setElevation(10, 10, 2);
        map.setElevation(15, 10, 0);
        map.setElevation(12, 10, 2);
        const { world, factory } = await createRig(map);

        const highTank = factory.createPlayerUnit("main-tank", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const lowTarget = factory.createPlayerUnit("scout", centerOf(15, 10).x, centerOf(15, 10).y, "factionB");
        const flatTarget = factory.createPlayerUnit("scout", centerOf(12, 10).x, centerOf(12, 10).y, "factionB");
        const highAir = factory.createPlayerUnit("air", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");

        // Flat +1 tile bonus even from elevation 2 -> elevation 0
        expect(elevationRangeBonus(highTank, lowTarget, map, 1)).toBe(TILE);
        // Same-level or uphill yields 0
        expect(elevationRangeBonus(highTank, flatTarget, map, 1)).toBe(0);
        expect(elevationRangeBonus(lowTarget, highTank, map, 1)).toBe(0);
        // Aircraft get 0 downhill bonus
        expect(elevationRangeBonus(highAir, lowTarget, map, 1)).toBe(0);

        // Place lowTarget at 5.5 tiles downhill (main-tank base range is 5 tiles)
        lowTarget.getComponent(TransformComponent).x = (10 + 5.5 + 0.5) * TILE;
        expect(isInRange(highTank, lowTarget, map, 1)).toBe(true);
        expect(isInRange(lowTarget, highTank, map, 1)).toBe(false);
        world.destroy();
    });

    test("direct-fire weapons are blocked by cliffs from low ground, clear downhill, and block on concrete blast walls", async () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: TILE });
        // Elevated crater rim ridge at x = 12 (elevation 1)
        for (let y = 8; y <= 14; y++) map.setElevation(12, y, 1);

        const { world, factory, projectiles } = await createRig(map);
        const lowRifle = factory.createPlayerUnit("rifle", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const lowTank = factory.createPlayerUnit("main-tank", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const lowRocket = factory.createPlayerUnit("rocket", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const ridgeTarget = factory.createPlayerUnit("scout", centerOf(12, 12).x, centerOf(12, 12).y, "factionB");
        const farTarget = factory.createPlayerUnit("scout", centerOf(14, 10).x, centerOf(14, 10).y, "factionB");

        // Instant rifle shot blocked by ridge/plateau edge
        const rifleHp = farTarget.getComponent(HealthComponent).currentHealth;
        const rifleRes = projectiles.fire(lowRifle, farTarget);
        expect(rifleRes).toMatchObject({ blocked: true, blockedBy: "cliff", hit: false });
        expect(farTarget.getComponent(HealthComponent).currentHealth).toBe(rifleHp);

        // Low tank blocked shooting up onto cliff edge
        expect(hasDirectLineOfFire(lowTank, ridgeTarget, { tileMap: map, world })).toBe(false);
        projectiles.fire(lowTank, farTarget);
        stepTicks(world, 15);
        expect(farTarget.getComponent(HealthComponent).currentHealth).toBe(rifleHp);

        // Low rocket (homing, direct trajectory) blocked by ridge
        projectiles.fire(lowRocket, farTarget);
        stepTicks(world, 20);
        expect(farTarget.getComponent(HealthComponent).currentHealth).toBe(rifleHp);

        // Elevated tank on the rim shoots downhill cleanly onto low-ground target!
        const rimTank = factory.createPlayerUnit("main-tank", centerOf(12, 10).x, centerOf(12, 10).y, "factionA");
        expect(hasDirectLineOfFire(rimTank, farTarget, { tileMap: map, world })).toBe(true);
        projectiles.fire(rimTank, farTarget);
        stepTicks(world, 15);
        expect(farTarget.getComponent(HealthComponent).currentHealth).toBeLessThan(rifleHp);

        // Solid concrete blast wall blocks direct fire; enemy wall absorbs hit, friendly wall does not take friendly fire
        const flatMap = new TileMap({ width: 32, height: 32, tileSize: TILE });
        const wRig = await createRig(flatMap);
        const shooter = wRig.factory.createPlayerUnit("main-tank", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const rifleman = wRig.factory.createPlayerUnit("rifle", centerOf(10, 11).x, centerOf(10, 11).y, "factionA");
        const behindEnemy = wRig.factory.createPlayerUnit("scout", centerOf(14, 10).x, centerOf(14, 10).y, "factionB");
        const behindRifle = wRig.factory.createPlayerUnit("scout", centerOf(12, 11).x, centerOf(12, 11).y, "factionB");

        const enemyWall = makeWall(wRig.world, "blast-wall", "factionB", 12, 10);
        const friendlyWall = makeWall(wRig.world, "perimeter-fence", "factionA", 11, 11);
        const wireFence = makeWall(wRig.world, "wire-fence", "factionB", 12, 14);
        const rubble = makeWall(wRig.world, "rubble-barricade", "factionB", 12, 16);

        expect(isSolidBlastWall(enemyWall)).toBe(true);
        expect(isSolidBlastWall(friendlyWall)).toBe(true);
        expect(isSolidBlastWall(wireFence)).toBe(false);
        expect(isSolidBlastWall(rubble)).toBe(false);

        const wallHp0 = enemyWall.getComponent(HealthComponent).currentHealth;
        const behindHp0 = behindEnemy.getComponent(HealthComponent).currentHealth;
        wRig.projectiles.fire(shooter, behindEnemy);
        stepTicks(wRig.world, 15);
        expect(behindEnemy.getComponent(HealthComponent).currentHealth).toBe(behindHp0);
        expect(enemyWall.getComponent(HealthComponent).currentHealth).toBeLessThan(wallHp0);

        const friendlyWallHp0 = friendlyWall.getComponent(HealthComponent).currentHealth;
        const rifleRes2 = wRig.projectiles.fire(rifleman, behindRifle);
        expect(rifleRes2).toMatchObject({ blocked: true, blockedBy: "wall" });
        expect(behindRifle.getComponent(HealthComponent).currentHealth).toBe(behindHp0);
        expect(friendlyWall.getComponent(HealthComponent).currentHealth).toBe(friendlyWallHp0);

        // Non-solid wire fence does NOT block direct fire
        const openA = wRig.factory.createPlayerUnit("rifle", centerOf(10, 14).x, centerOf(10, 14).y, "factionA");
        const openB = wRig.factory.createPlayerUnit("scout", centerOf(13, 14).x, centerOf(13, 14).y, "factionB");
        expect(hasDirectLineOfFire(openA, openB, { tileMap: flatMap, world: wRig.world })).toBe(true);

        // Explicit attack on the wall itself hits the wall
        const wallHpBeforeDirect = enemyWall.getComponent(HealthComponent).currentHealth;
        wRig.projectiles.fire(shooter, enemyWall);
        stepTicks(wRig.world, 15);
        expect(enemyWall.getComponent(HealthComponent).currentHealth).toBeLessThan(wallHpBeforeDirect);

        world.destroy();
        wRig.world.destroy();
    });

    test("CombatSystem skips wall/cliff-occluded targets for direct-fire units and picks unoccluded targets", async () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: TILE });
        map.setTerrain(12, 10, TERRAIN.CLIFF);
        const { world, factory, combat } = await createRig(map);

        const tank = factory.createPlayerUnit("main-tank", centerOf(10, 10).x, centerOf(10, 10).y, "factionA");
        const hiddenBehindCliff = factory.createPlayerUnit("main-tank", centerOf(14, 10).x, centerOf(14, 10).y, "factionB");
        const openFlank = factory.createPlayerUnit("scout", centerOf(10, 13).x, centerOf(10, 13).y, "factionB");

        expect(combat.canFireAt(tank, hiddenBehindCliff)).toBe(false);
        expect(combat.canFireAt(tank, openFlank)).toBe(true);
        stepTicks(world, 2);
        expect(tank.getComponent(CombatComponent).target).toBe(openFlank);
        world.destroy();
    });

    test("mortar, siege howitzer, rocket truck, and chemical mortar fire indirectly over ridges and blast walls", async () => {
        const map = new TileMap({ width: 40, height: 40, tileSize: TILE });
        // Solid cliff ridge AND concrete blast wall separating shooters from targets
        for (let y = 5; y <= 25; y++) {
            map.setElevation(14, y, 2);
            map.setTerrain(15, y, TERRAIN.CLIFF);
        }
        const { world, factory, projectiles, combat, data } = await createRig(map);
        makeWall(world, "blast-wall", "factionB", 13, 10);
        makeWall(world, "blast-wall", "factionB", 13, 12);
        makeWall(world, "blast-wall", "factionB", 13, 14);
        makeWall(world, "blast-wall", "factionB", 13, 16);

        const unitTypes = ["mortar-gunner", "siege-howitzer", "rocket-truck", "chemical-mortar"];
        for (let i = 0; i < unitTypes.length; i++) {
            const ty = 10 + i * 2;
            const shooter = makeIndirectUnit(world, data, unitTypes[i], "factionA", 11, ty);
            const target = factory.createPlayerUnit("harvester", centerOf(17, ty).x, centerOf(17, ty).y, "factionB");
            const hp0 = target.getComponent(HealthComponent).currentHealth;

            expect(combat.canFireAt(shooter, target)).toBe(true);
            const p = projectiles.fire(shooter, target);
            expect(p.trajectory).toBe(TRAJECTORIES.BALLISTIC);
            expect(p.peakHeight).toBeGreaterThanOrEqual(36);

            stepTicks(world, 3);
            expect(p.z).toBeGreaterThan(0);

            stepTicks(world, 25);
            expect(target.getComponent(HealthComponent).currentHealth).toBeLessThan(hp0);
        }

        // Standard artillery also acquires and hits behind ridge + wall through CombatSystem
        const arty = factory.createPlayerUnit("artillery", centerOf(11, 18).x, centerOf(11, 18).y, "factionA");
        const artyTarget = factory.createPlayerUnit("harvester", centerOf(17, 18).x, centerOf(17, 18).y, "factionB");
        const artyHp0 = artyTarget.getComponent(HealthComponent).currentHealth;
        expect(combat.canFireAt(arty, artyTarget)).toBe(true);
        stepTicks(world, 30);
        expect(artyTarget.getComponent(HealthComponent).currentHealth).toBeLessThan(artyHp0);

        world.destroy();
    });
});
