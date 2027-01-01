/**
 * @jest-environment node
 */
import fs from "node:fs";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import { Entity } from "../../Entity.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    UnitComponent
} from "../../Component.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { isInRange } from "../targeting.js";
import { effectiveCooldownMs } from "../turretAndFlank.js";
import {
    DEFAULT_RANGEFINDER_RULES,
    autoloaderDrumSize,
    effectiveProjectileSpeedTiles,
    hasPoweredFireControlStation,
    hasRangefinderSpotOnTarget,
    isAutoloaderGunner,
    isRangefinderGunner,
    rangefinderAccuracyBonus,
    rangefinderCooldownMultiplier,
    rangefinderDispersionMultiplier,
    rangefinderRangeBonusPx,
    recordAutoloaderShot
} from "../rangefinderFireControl.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TileMap } from "../../../map/TileMap.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";

const TILE = 48;
const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

async function createMatch(tileMap = new TileMap({ width: 48, height: 48, tileSize: TILE })) {
    Entity.nextId = 1;
    const data = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    const combat = new CombatSystem(world, null, { tileMap, combatRules: data.rules.combat });
    const projectiles = new ProjectileSystem(world, { tileMap, tileSize: TILE, combatRules: data.rules.combat });
    world.addSystem(combat);
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, data, null, { headless: true });
    return { world, data, tileMap, combat, projectiles, factory };
}

const at = (tx, ty = 20) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

describe("AB08: Geneva precision rangefinders, oscillating autoloaders and lighter armour", () => {
    test("stationary vs moving (unspotted): stationary GEC rangefinder gains range, 1.20x shell velocity, faster reload and 0 dispersion", async () => {
        const { world, factory, projectiles } = await createMatch();
        const gecPos = at(10, 20);
        const gec = factory.createPlayerUnit("main-tank", gecPos.x, gecPos.y, "factionC");
        const target = factory.createPlayerUnit("harvester", at(18.5, 20).x, at(18.5, 20).y, "factionA");

        expect(isRangefinderGunner(gec)).toBe(true);
        expect(isInRange(gec, target, null, 1, 2)).toBe(true);

        const c = gec.getComponent(CombatComponent);
        const baseVel = c.weapon.projectile.speed;
        expect(effectiveProjectileSpeedTiles(gec, target, c.weapon, { world, tileSize: TILE })).toBeCloseTo(baseVel * 1.20, 5);
        expect(effectiveCooldownMs(gec, c, 2, { world, tileSize: TILE, target })).toBe(
            Math.round((1000 / c.attackSpeed) * 0.82)
        );
        const pStat = projectiles.fire(gec, target);
        expect(pStat.speedPx).toBeCloseTo(baseVel * 1.20 * TILE, 2);

        // Inside accurateRange, stationary shot has zero movement dispersion or accuracy scatter.
        const closeTarget = factory.createPlayerUnit("harvester", at(13.5, 20).x, at(13.5, 20).y, "factionA");
        const pClose = projectiles.fire(gec, closeTarget);
        expect(pClose.scatterX).toBe(0);
        expect(pClose.scatterY).toBe(0);

        // Moving drops stationary range, velocity boost, and cadence bonus.
        gec.getComponent(MovementComponent).setTarget(at(10, 28).x, at(10, 28).y);
        expect(isInRange(gec, target, null, 1, 2)).toBe(false);
        expect(effectiveProjectileSpeedTiles(gec, target, c.weapon, { world, tileSize: TILE })).toBeCloseTo(baseVel, 5);
        expect(effectiveCooldownMs(gec, c, 2, { world, tileSize: TILE, target })).toBe(
            Math.round((1000 / c.attackSpeed) * 1.25)
        );
        world.destroy();
    });

    test("spotted vs unspotted: rangefinder car, balloon over hills, and Fire-Control Station boost range, velocity, reload and accuracy", async () => {
        const tileMap = new TileMap({ width: 48, height: 48, tileSize: TILE });
        for (let y = 14; y <= 26; y++) tileMap.setElevation(14, y, 2);
        const { world, factory } = await createMatch(tileMap);

        const gec = factory.createPlayerUnit("main-tank", at(10, 20).x, at(10, 20).y, "factionC");
        const target = factory.createPlayerUnit("harvester", at(19.3, 20).x, at(19.3, 20).y, "factionA");
        const c = gec.getComponent(CombatComponent);
        const baseVel = c.weapon.projectile.speed;

        // Unspotted at 9.3 tiles: outside stationary 8.75 tile reach.
        expect(hasRangefinderSpotOnTarget(gec, target, { world, tileMap, tileSize: TILE })).toBe(false);
        expect(isInRange(gec, target, tileMap, 1, 2)).toBe(false);

        // Ground spotter behind elevation-2 cliff ridge is blocked from spotting target.
        const groundCar = factory.createPlayerUnit("scout", at(12, 20).x, at(12, 20).y, "factionC");
        expect(hasRangefinderSpotOnTarget(gec, target, { world, tileMap, tileSize: TILE })).toBe(false);

        // Tethered Rangefinder Balloon spots over the ridge immediately!
        const balloon = factory.createBuilding("rangefinder-balloon", at(12, 18).x, at(12, 18).y, "factionC");
        expect(hasRangefinderSpotOnTarget(gec, target, { world, tileMap, tileSize: TILE })).toBe(true);
        expect(rangefinderRangeBonusPx(gec, target, { world, tileMap, tileSize: TILE })).toBeCloseTo(1.5 * TILE, 2);
        expect(isInRange(gec, target, tileMap, 1, 2)).toBe(true);
        expect(effectiveProjectileSpeedTiles(gec, target, c.weapon, { world, tileMap, tileSize: TILE })).toBeCloseTo(baseVel * 1.32, 5);
        expect(rangefinderCooldownMultiplier(gec, c, target, { world, tileMap, tileSize: TILE })).toBeCloseTo(0.85, 5);
        expect(rangefinderDispersionMultiplier(gec, target, { world, tileMap, tileSize: TILE })).toBe(0.5);
        expect(rangefinderAccuracyBonus(gec, target, { world, tileMap, tileSize: TILE })).toBe(0.15);

        // Moving tank while spotted keeps +0.75 range and 1.18x shell velocity.
        gec.getComponent(MovementComponent).setTarget(at(10, 28).x, at(10, 28).y);
        expect(rangefinderRangeBonusPx(gec, target, { world, tileMap, tileSize: TILE })).toBeCloseTo(0.75 * TILE, 2);
        expect(effectiveProjectileSpeedTiles(gec, target, c.weapon, { world, tileMap, tileSize: TILE })).toBeCloseTo(baseVel * 1.18, 5);
        gec.getComponent(MovementComponent).stop();

        // Losing the balloon removes the spotter link immediately.
        balloon.active = false;
        expect(hasRangefinderSpotOnTarget(gec, target, { world, tileMap, tileSize: TILE })).toBe(false);

        // Powered Fire-Control Station grants +0.5 tiles bonus; unpowered removes it.
        groundCar.active = false;
        const fcs = factory.createBuilding("fire-control-station", at(8, 20).x, at(8, 20).y, "factionC");
        expect(hasPoweredFireControlStation(gec, world)).toBe(true);
        expect(rangefinderRangeBonusPx(gec, target, { world, tileMap, tileSize: TILE })).toBeCloseTo(1.25 * TILE, 2);
        fcs.getComponent(BuildingComponent).powered = false;
        expect(hasPoweredFireControlStation(gec, world)).toBe(false);
        expect(rangefinderRangeBonusPx(gec, target, { world, tileMap, tileSize: TILE })).toBeCloseTo(0.75 * TILE, 2);
        world.destroy();
    });

    test("oscillating autoloader fires 6-round (light) and 8-round (heavy) drums at 0.62x burst then 1.45x drum reload", async () => {
        const { world, factory } = await createMatch();
        const light = factory.createPlayerUnit("light-tank", at(10, 20).x, at(10, 20).y, "factionC");
        const heavy = factory.createPlayerUnit("heavy-tank", at(10, 24).x, at(10, 24).y, "factionC");
        const unTank = factory.createPlayerUnit("light-tank", at(10, 28).x, at(10, 28).y, "factionA");

        expect(isAutoloaderGunner(light)).toBe(true);
        expect(isAutoloaderGunner(heavy)).toBe(true);
        expect(isAutoloaderGunner(unTank)).toBe(false);
        expect(autoloaderDrumSize(light)).toBe(6);
        expect(autoloaderDrumSize(heavy)).toBe(8);

        const lc = light.getComponent(CombatComponent);
        for (let i = 0; i < 5; i++) {
            expect(rangefinderCooldownMultiplier(light, lc, null, { world })).toBe(DEFAULT_RANGEFINDER_RULES.autoloaderIntraClipMultiplier);
            recordAutoloaderShot(light, lc);
        }
        expect(rangefinderCooldownMultiplier(light, lc, null, { world })).toBe(DEFAULT_RANGEFINDER_RULES.autoloaderIntraClipMultiplier);
        recordAutoloaderShot(light, lc); // 6th shot empties drum
        expect(rangefinderCooldownMultiplier(light, lc, null, { world })).toBe(DEFAULT_RANGEFINDER_RULES.autoloaderDrumReloadMultiplier);
        recordAutoloaderShot(light, lc); // 7th shot starts next drum
        expect(rangefinderCooldownMultiplier(light, lc, null, { world })).toBe(DEFAULT_RANGEFINDER_RULES.autoloaderIntraClipMultiplier);

        const hc = heavy.getComponent(CombatComponent);
        for (let i = 0; i < 8; i++) recordAutoloaderShot(heavy, hc);
        expect(rangefinderCooldownMultiplier(heavy, hc, null, { world })).toBe(DEFAULT_RANGEFINDER_RULES.autoloaderDrumReloadMultiplier);
        world.destroy();
    });

    test("lighter hull armour offset: GEC shared tanks spawn with 0.84x HP and thinner side/rear flank multipliers than UNCC", async () => {
        const { world, factory } = await createMatch();
        for (const [role, unHp, gecHp] of [
            ["light-tank", 300, 252],
            ["main-tank", 450, 378],
            ["heavy-tank", 850, 714],
            ["special-1", 400, 336]
        ]) {
            const un = factory.createPlayerUnit(role, at(5, 5).x, at(5, 5).y, "factionA");
            const gec = factory.createPlayerUnit(role, at(8, 5).x, at(8, 5).y, "factionC");
            expect(un.getComponent(HealthComponent).maxHealth).toBe(unHp);
            expect(gec.getComponent(HealthComponent).maxHealth).toBe(gecHp);
            expect(gec.getComponent(UnitComponent).flankArmour).toEqual(DEFAULT_RANGEFINDER_RULES.gecFlankArmour);
        }
        world.destroy();
    });

    test("SaveLoad and hashSimState preserve mid-drum autoloaderShotsFired state identically", async () => {
        const { world, factory } = await createMatch();
        const light = factory.createPlayerUnit("light-tank", at(10, 20).x, at(10, 20).y, "factionC");
        const lc = light.getComponent(CombatComponent);
        for (let i = 0; i < 4; i++) recordAutoloaderShot(light, lc);

        const hashA = hashSimState(world);
        const saved = serializeMatch({ world, era: "classic" });

        const worldB = new World();
        deserializeMatch(saved, { world: worldB });
        expect(hashSimState(worldB)).toBe(hashA);
        const restored = [...worldB.entities].find((e) => e.id === light.id);
        expect(restored.getComponent(CombatComponent).autoloaderShotsFired).toBe(4);
        world.destroy();
        worldB.destroy();
    });

    test("B08: GEC fire-control-station boosts local precision rangefinding inside 14 tiles only and shuts off without power", async () => {
        const { world, factory } = await createMatch();
        const fcs = factory.createBuilding("fire-control-station", at(10, 20).x, at(10, 20).y, "factionC");
        const nearTank = factory.createPlayerUnit("main-tank", at(22, 20).x, at(22, 20).y, "factionC"); // 12 tiles <= 14
        const farTank = factory.createPlayerUnit("main-tank", at(28, 20).x, at(28, 20).y, "factionC"); // 18 tiles > 14
        const nearTarget = factory.createPlayerUnit("harvester", at(26, 20).x, at(26, 20).y, "factionA");
        const farTarget = factory.createPlayerUnit("harvester", at(32, 20).x, at(32, 20).y, "factionA");
        const nearCombat = nearTank.getComponent(CombatComponent);
        const farCombat = farTank.getComponent(CombatComponent);
        const baseVel = nearCombat.weapon.projectile.speed;

        expect(hasPoweredFireControlStation(nearTank, world, { tileSize: TILE })).toBe(true);
        expect(hasPoweredFireControlStation(farTank, world, { tileSize: TILE })).toBe(false);

        // Near tank gains local range, accuracy, dispersion, reload and velocity bonuses.
        expect(rangefinderRangeBonusPx(nearTank, nearTarget, { world, tileSize: TILE })).toBeCloseTo(1.25 * TILE, 2);
        expect(rangefinderRangeBonusPx(farTank, farTarget, { world, tileSize: TILE })).toBeCloseTo(0.75 * TILE, 2);
        expect(rangefinderAccuracyBonus(nearTank, nearTarget, { world, tileSize: TILE })).toBeCloseTo(0.10, 5);
        expect(rangefinderAccuracyBonus(farTank, farTarget, { world, tileSize: TILE })).toBe(0);
        expect(rangefinderDispersionMultiplier(nearTank, nearTarget, { world, tileSize: TILE })).toBe(0.7);
        expect(rangefinderDispersionMultiplier(farTank, farTarget, { world, tileSize: TILE })).toBe(1);
        expect(rangefinderCooldownMultiplier(nearTank, nearCombat, nearTarget, { world, tileSize: TILE })).toBeCloseTo(0.92, 5);
        expect(rangefinderCooldownMultiplier(farTank, farCombat, farTarget, { world, tileSize: TILE })).toBe(1);
        expect(effectiveProjectileSpeedTiles(nearTank, nearTarget, nearCombat.weapon, { world, tileSize: TILE })).toBeCloseTo(baseVel * 1.26, 5);
        expect(effectiveProjectileSpeedTiles(farTank, farTarget, farCombat.weapon, { world, tileSize: TILE })).toBeCloseTo(baseVel * 1.20, 5);

        // Cutting power switches off all local bonuses immediately.
        fcs.getComponent(BuildingComponent).powered = false;
        expect(hasPoweredFireControlStation(nearTank, world, { tileSize: TILE })).toBe(false);
        expect(rangefinderAccuracyBonus(nearTank, nearTarget, { world, tileSize: TILE })).toBe(0);
        expect(rangefinderDispersionMultiplier(nearTank, nearTarget, { world, tileSize: TILE })).toBe(1);
        expect(rangefinderCooldownMultiplier(nearTank, nearCombat, nearTarget, { world, tileSize: TILE })).toBe(1);
        expect(effectiveProjectileSpeedTiles(nearTank, nearTarget, nearCombat.weapon, { world, tileSize: TILE })).toBeCloseTo(baseVel * 1.20, 5);
        world.destroy();
    });
});
