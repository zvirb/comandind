/**
 * @jest-environment node
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { World } from "../../ecs/World.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { ProjectileSystem } from "../../ecs/combat/ProjectileSystem.js";
import { UnitDeathSystem } from "../../ecs/combat/UnitDeathSystem.js";
import { BuildingFireComponent, BuildingFireSystem, FLAMMABILITY } from "../../ecs/combat/BuildingFireSystem.js";
import { OilFireSystem, startOilFire } from "../../ecs/combat/OilFireSystem.js";
import { AirUnitSystem } from "../../ecs/air/AirUnits.js";
import { serializeMatch, deserializeMatch } from "../../core/SaveLoad.js";
import { TileMap, TERRAIN } from "../TileMap.js";
import { MOISTURE_RAIN_CAP, WET_STEPS, getSoftGroundSpeedMultiplier } from "../wetGround.js";
import {
    BURN_STAGES,
    SHELL_STAGES,
    applyExplosionGroundMark,
    applyFireGroundMark,
    getBurnStage,
    getShellStage,
    isCraterWaterFilled,
    stepShelledAndBurntGround
} from "../shelledAndBurntGround.js";

const WEAPONS = JSON.parse(readFileSync(resolve(process.cwd(), "public/assets/data/weapons.json"), "utf8"));

function makeMap(biome = "temperate", size = 32, baseTerrain = TERRAIN.GROUND) {
    return new TileMap({ width: size, height: size, tileSize: 48, biome, baseTerrain });
}

function tileCenter(tx, ty, tileSize = 48) {
    return { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize };
}

describe("M21: Shelled and burnt ground", () => {
    test("weapon sizes produce expected shell marks: rifle none, tank small, artillery crater, bomb large crater, superweapon wide crater + burn", () => {
        const map = makeMap();

        // Rifle, machine gun, chem sprayer -> 0
        applyExplosionGroundMark(map, tileCenter(4, 4).x, tileCenter(4, 4).y, { weapon: WEAPONS.rifle });
        applyExplosionGroundMark(map, tileCenter(5, 4).x, tileCenter(5, 4).y, { weapon: WEAPONS["machine-gun"] });
        applyExplosionGroundMark(map, tileCenter(6, 4).x, tileCenter(6, 4).y, { weapon: WEAPONS["chem-sprayer-lance"] });
        expect(map.ground.getShelled(4, 4)).toBe(0);
        expect(map.ground.getShelled(5, 4)).toBe(0);
        expect(map.ground.getShelled(6, 4)).toBe(0);

        // Tank shell -> small churned mark
        applyExplosionGroundMark(map, tileCenter(10, 10).x, tileCenter(10, 10).y, { weapon: WEAPONS["main-cannon"] });
        expect(getShellStage(map.ground.getShelled(10, 10))).toBe(SHELL_STAGES.CHURNED);

        // Artillery -> small crater with churned skirt
        applyExplosionGroundMark(map, tileCenter(16, 10).x, tileCenter(16, 10).y, { weapon: WEAPONS["artillery-shell"] });
        expect(getShellStage(map.ground.getShelled(16, 10))).toBe(SHELL_STAGES.CRATER_SMALL);
        expect(map.ground.getShelled(17, 10)).toBeGreaterThan(0);

        // Bomb -> large crater
        applyExplosionGroundMark(map, tileCenter(22, 10).x, tileCenter(22, 10).y, { weapon: WEAPONS.bomb });
        expect(getShellStage(map.ground.getShelled(22, 10))).toBe(SHELL_STAGES.CRATER_LARGE);

        // Superweapon -> wide crater + thermal scorch
        applyExplosionGroundMark(map, tileCenter(16, 22).x, tileCenter(16, 22).y, {
            weapon: { warhead: "high-explosive", damage: 500, superweapon: true, splash: { radius: 6, edgeDamage: 0.2 } }
        });
        expect(getShellStage(map.ground.getShelled(16, 22))).toBe(SHELL_STAGES.CRATER_LARGE);
        expect(map.ground.getShelled(21, 22)).toBeGreaterThan(0);
        expect(map.ground.getBurnt(16, 22)).toBeGreaterThanOrEqual(160);
        expect(map.ground.getBurnt(20, 22)).toBeGreaterThan(0);
    });

    test("repeated shell hits on the same tile accumulate from churned earth to small crater to large crater", () => {
        const map = makeMap();
        const c = tileCenter(12, 12);

        applyExplosionGroundMark(map, c.x, c.y, { weapon: WEAPONS["main-cannon"] });
        expect(map.getShellStage(12, 12)).toBe(SHELL_STAGES.CHURNED);

        applyExplosionGroundMark(map, c.x, c.y, { weapon: WEAPONS["main-cannon"] });
        expect(map.getShellStage(12, 12)).toBe(SHELL_STAGES.CRATER_SMALL);

        for (let i = 0; i < 3; i++) {
            applyExplosionGroundMark(map, c.x, c.y, { weapon: WEAPONS["main-cannon"] });
        }
        expect(map.getShellStage(12, 12)).toBe(SHELL_STAGES.CRATER_LARGE);
    });

    test("grass, wheat, and trees burn black while desert sand, shore, road, and pit rock only darken", () => {
        const tempMap = makeMap("temperate", 32, TERRAIN.GROUND);
        tempMap.setTerrain(10, 10, TERRAIN.TREES);
        tempMap.setTerrain(14, 10, TERRAIN.SHORE);
        tempMap.setTerrain(18, 10, TERRAIN.ROAD);
        tempMap.stripMines = [{
            x: 20, y: 8, width: 5, height: 5,
            pitTiles: [{ x: 22, y: 10, depth: 1 }]
        }];
        const fakeWorld = { herds: { farms: new Map([[1, { wheat: [10 * 32 + 6] }]]) } };

        for (const [tx, ty] of [[4, 10], [6, 10], [10, 10], [14, 10], [18, 10], [22, 10]]) {
            const c = tileCenter(tx, ty);
            // Hit twice with intense flame to test ceilings
            applyFireGroundMark(tempMap, c.x, c.y, { radiusTiles: 0.7, intensity: 220, world: fakeWorld });
            applyFireGroundMark(tempMap, c.x, c.y, { radiusTiles: 0.7, intensity: 220, world: fakeWorld });
        }

        // Grass, wheat, trees burn black (stage 3, ceiling 255)
        expect(tempMap.getBurnStage(4, 10)).toBe(BURN_STAGES.BLACK_CHAR);
        expect(tempMap.getBurnStage(6, 10)).toBe(BURN_STAGES.BLACK_CHAR);
        expect(tempMap.getBurnStage(10, 10)).toBe(BURN_STAGES.BLACK_CHAR);

        // Shore, road, pit rock only darken (capped <= 135)
        expect(tempMap.ground.getBurnt(14, 10)).toBeLessThanOrEqual(135);
        expect(tempMap.ground.getBurnt(18, 10)).toBeLessThanOrEqual(135);
        expect(tempMap.ground.getBurnt(22, 10)).toBeLessThanOrEqual(135);
        expect(tempMap.ground.getBurnt(14, 10)).toBeGreaterThan(0);

        const desertMap = makeMap("desert", 16, TERRAIN.GROUND);
        const dc = tileCenter(8, 8);
        applyFireGroundMark(desertMap, dc.x, dc.y, { radiusTiles: 0.7, intensity: 240 });
        applyFireGroundMark(desertMap, dc.x, dc.y, { radiusTiles: 0.7, intensity: 240 });
        expect(desertMap.ground.getBurnt(8, 8)).toBeGreaterThan(0);
        expect(desertMap.ground.getBurnt(8, 8)).toBeLessThanOrEqual(135);
    });

    test("wet ground and mud resist burning compared to dry and normal ground", () => {
        const dryMap = makeMap("temperate", 16, TERRAIN.GROUND);
        dryMap.wetState = { ambient: 15, frozen: false, mudDryCarry: 0, churnCarry: 0 };
        const normalMap = makeMap("temperate", 16, TERRAIN.GROUND);
        const wetMap = makeMap("temperate", 16, TERRAIN.GROUND);
        wetMap.wetState = { ambient: 185, frozen: false, mudDryCarry: 0, churnCarry: 0 };
        const mudMap = makeMap("temperate", 16, TERRAIN.GROUND);
        mudMap.ground.setWet(8, 8, 240);

        const c = tileCenter(8, 8);
        applyFireGroundMark(dryMap, c.x, c.y, { radiusTiles: 0.6, intensity: 140 });
        applyFireGroundMark(normalMap, c.x, c.y, { radiusTiles: 0.6, intensity: 140 });
        applyFireGroundMark(wetMap, c.x, c.y, { radiusTiles: 0.6, intensity: 140 });
        applyFireGroundMark(mudMap, c.x, c.y, { radiusTiles: 0.6, intensity: 140 });

        expect(dryMap.ground.getBurnt(8, 8)).toBeGreaterThan(normalMap.ground.getBurnt(8, 8));
        expect(wetMap.ground.getBurnt(8, 8)).toBeLessThan(normalMap.ground.getBurnt(8, 8) * 0.5);
        expect(mudMap.ground.getBurnt(8, 8)).toBeLessThan(wetMap.ground.getBurnt(8, 8));
    });

    test("combat hooks: ProjectileSystem, AirUnitSystem napalm pass, UnitDeathSystem wreck, OilFireSystem, and BuildingFireSystem fuel blast", () => {
        const map = makeMap("temperate", 32, TERRAIN.GROUND);
        const world = new World();
        world.tileMap = map;
        world.simTimeMs = 0;

        // 1. ProjectileSystem direct flame hit -> burns ground, no crater; tank hit -> small churn
        const proj = new ProjectileSystem(world, { tileMap: map, tileSize: 48 });
        proj._resolveImpact({
            id: 1,
            type: "instant",
            canAttackGround: true,
            x: tileCenter(5, 5).x,
            y: tileCenter(5, 5).y,
            weapon: WEAPONS["tank-flamethrower"],
            damage: 32,
            damageType: "fire"
        }, null);
        expect(map.ground.getBurnt(5, 5)).toBeGreaterThan(0);
        expect(map.ground.getShelled(5, 5)).toBe(0);

        // Air target hit does not scar ground beneath it
        const airTarget = world.createEntity();
        airTarget.addComponent(new TransformComponent(tileCenter(12, 5).x, tileCenter(12, 5).y));
        airTarget.addComponent(new UnitComponent("orca", "factionB", 0));
        const airMv = new MovementComponent();
        airMv.movementClass = "air";
        airTarget.addComponent(airMv);
        airTarget.addComponent(new HealthComponent(100));
        world.refreshEntity(airTarget);
        proj._resolveImpact({
            id: 2,
            type: "instant",
            canAttackGround: true,
            x: tileCenter(12, 5).x,
            y: tileCenter(12, 5).y,
            weapon: WEAPONS["artillery-shell"],
            damage: 50,
            damageType: "high-explosive"
        }, airTarget);
        expect(map.ground.getShelled(12, 5)).toBe(0);

        // 2. AirUnitSystem napalm drop scorches a multi-tile line
        const airSys = new AirUnitSystem(world, {
            onPayloadDrop: () => {}
        });
        const napalmPlane = airSys.launchSupportPass({
            aircraftId: "a10-napalm",
            entryX: tileCenter(14, 15).x,
            entryY: tileCenter(14, 15).y,
            targetX: tileCenter(16, 15).x,
            targetY: tileCenter(16, 15).y,
            exitX: tileCenter(28, 15).x,
            exitY: tileCenter(15, 15).y,
            payload: { strike: "napalm" }
        });
        world.refreshEntity(napalmPlane);
        for (let i = 0; i < 30; i++) airSys.update(0.1);
        expect(map.ground.getBurnt(16, 15)).toBeGreaterThanOrEqual(160);
        expect(map.ground.getBurnt(18, 15)).toBeGreaterThan(0);
        // Does not spread fire far away
        expect(map.ground.getBurnt(28, 28)).toBe(0);

        // 3. UnitDeathSystem leaves explosion mark + smouldering burn under vehicle wreck
        const deathSys = new UnitDeathSystem(world, { unitDefs: { "line-tank": { class: "vehicle", armour: "heavy", health: 400 } } });
        const deadTank = world.createEntity();
        deadTank.addComponent(new TransformComponent(tileCenter(6, 22).x, tileCenter(6, 22).y));
        deadTank.addComponent(new UnitComponent("line-tank", "factionA", 0));
        const hp = new HealthComponent(400);
        hp.takeDamage(400);
        deadTank.addComponent(hp);
        world.refreshEntity(deadTank);
        deathSys.addEntity(deadTank);
        deathSys.update();
        const burntAfterDeath = map.ground.getBurnt(6, 22);
        expect(map.ground.getShelled(6, 22)).toBeGreaterThan(0);
        expect(burntAfterDeath).toBeGreaterThan(0);
        world.simTimeMs = 1100;
        deathSys.update();
        expect(map.ground.getBurnt(6, 22)).toBeGreaterThan(burntAfterDeath);

        // 4. OilFireSystem chars ground
        const oilSys = new OilFireSystem(world, { tileSize: 48 });
        const oilFireEntity = startOilFire(world, tileCenter(24, 6), { seconds: 5, radius: 1.5, damagePerSecond: 20, edgeDamage: 0.25 });
        world.simTimeMs = 1600;
        oilSys.addEntity(oilFireEntity);
        oilSys.update();
        expect(map.ground.getBurnt(24, 6)).toBeGreaterThan(0);

        // 5. BuildingFireSystem fuel explosion blasts & scorches
        const fireSys = new BuildingFireSystem(world, { tileMap: map, tileSize: 48 });
        const fuel = world.createEntity();
        fuel.addComponent(new TransformComponent(tileCenter(24, 24).x, tileCenter(24, 24).y));
        fuel.addComponent(new BuildingComponent("fuel-depot", "factionB", 48, 48));
        fuel.addComponent(new HealthComponent(200));
        fuel.addComponent(new BuildingFireComponent({
            flammability: FLAMMABILITY.FUEL,
            onFire: true,
            fireIntensity: 1,
            ignitedAtMs: 0,
            fuelAlarmAtMs: 0
        }));
        world.refreshEntity(fuel);
        fireSys.addEntity(fuel);
        world.simTimeMs = 10500;
        fireSys.update(0.1);
        expect(map.ground.getShelled(24, 24)).toBeGreaterThan(0);
        expect(map.ground.getBurnt(24, 24)).toBeGreaterThanOrEqual(160);
    });

    test("burnt grass grows back grey -> patchy green -> 0; rain speeds regrowth; craters persist, fill with rain, and clear on build", () => {
        const dryMap = makeMap("temperate", 16, TERRAIN.GROUND);
        const rainMap = makeMap("temperate", 16, TERRAIN.GROUND);
        dryMap.ground.setBurnt(8, 8, 240);
        dryMap.ground.setShelled(8, 8, 120);
        rainMap.ground.setBurnt(8, 8, 240);
        rainMap.ground.setShelled(8, 8, 120);

        // Step 180 s dry vs rain
        for (let t = 0; t < 180; t++) {
            stepShelledAndBurntGround(dryMap, 1, { rainAmount: 0, stepSeq: t });
            stepShelledAndBurntGround(rainMap, 1, { rainAmount: 1, stepSeq: t });
        }

        // Dry grass is in grey-ash stage after 3 minutes; rain-fed grass healed much faster
        expect(dryMap.getBurnStage(8, 8)).toBe(BURN_STAGES.GREY_ASH);
        expect(rainMap.ground.getBurnt(8, 8)).toBeLessThan(dryMap.ground.getBurnt(8, 8) * 0.4);

        // Craters never decay on their own, and rain fills them with water
        expect(dryMap.ground.getShelled(8, 8)).toBe(120);
        expect(rainMap.ground.getShelled(8, 8)).toBe(120);
        expect(isCraterWaterFilled(dryMap, 8, 8)).toBe(false);
        expect(isCraterWaterFilled(rainMap, 8, 8)).toBe(true);
        expect(rainMap.ground.getWet(8, 8)).toBe(MOISTURE_RAIN_CAP);

        // Dry burnt grass finishes patchy green -> 0
        for (let t = 180; t < 340; t++) {
            stepShelledAndBurntGround(dryMap, 1, { rainAmount: 0, stepSeq: t });
        }
        expect(dryMap.getBurnStage(8, 8)).toBe(BURN_STAGES.PATCHY_GREEN);
        for (let t = 340; t < 520; t++) {
            stepShelledAndBurntGround(dryMap, 1, { rainAmount: 0, stepSeq: t });
        }
        expect(dryMap.ground.getBurnt(8, 8)).toBe(0);
        expect(dryMap.ground.getShelled(8, 8)).toBe(120);

        // Building over a crater clears it
        dryMap.ground.clearRect(7, 7, 3, 3);
        expect(dryMap.ground.getShelled(8, 8)).toBe(0);
    });

    test("craters, burns, and standing crater rainwater are cosmetic only and never slow units down", () => {
        const map = makeMap("temperate", 16, TERRAIN.GROUND);
        map.ground.setShelled(8, 8, 220);
        map.ground.setBurnt(8, 8, 255);
        map.ground.setWet(8, 8, MOISTURE_RAIN_CAP); // rainwater in crater

        expect(map.isPassable(8, 8, "wheeled")).toBe(true);
        expect(map.isPassable(8, 8, "tracked")).toBe(true);
        expect(map.isPassable(8, 8, "infantry")).toBe(true);
        expect(getSoftGroundSpeedMultiplier(map, 8, 8, "wheeled")).toBe(1);
        expect(getSoftGroundSpeedMultiplier(map, 8, 8, "infantry")).toBe(1);
        expect(map.getWetStep(8, 8)).toBe(WET_STEPS.WET);
    });

    test("GroundSystem advances regrowth and crater rain fill and round-trips through SaveLoad identically", () => {
        const map = makeMap("temperate", 32, TERRAIN.GROUND);
        const world = new World();
        const gs = new GroundSystem(world, map.ground, { tileMap: map });
        world.addSystem(gs);
        world.tileMap = map;

        applyExplosionGroundMark(map, tileCenter(10, 10).x, tileCenter(10, 10).y, { weapon: WEAPONS["artillery-shell"] });
        applyFireGroundMark(map, tileCenter(10, 10).x, tileCenter(10, 10).y, { radiusTiles: 1.5, intensity: 210 });
        gs.applyRain(1, 30);

        const hashBefore = map.ground.hash();
        const raw = serializeMatch({ world, tileMap: map, groundState: map.ground });
        const restoredWorld = new World();
        const restored = deserializeMatch(raw, { world: restoredWorld });

        expect(restored.tileMap.ground.hash()).toBe(hashBefore);
        expect(restored.tileMap.ground.getShelled(10, 10)).toBe(map.ground.getShelled(10, 10));
        expect(restored.tileMap.ground.getBurnt(10, 10)).toBe(map.ground.getBurnt(10, 10));
        expect(restored.tileMap.isCraterWet(10, 10)).toBe(true);
    });

    test("single bomb/artillery blast keeps skirt tiles churned (<80) so blasts never stamp honeycomb crater grids", () => {
        const map = makeMap("temperate", 24, TERRAIN.GROUND);
        const bc = tileCenter(12, 12);
        applyExplosionGroundMark(map, bc.x, bc.y, { weapon: WEAPONS.bomb });
        expect(map.getShellStage(12, 12)).toBe(SHELL_STAGES.CRATER_LARGE);
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                if (dx === 0 && dy === 0) continue;
                expect(map.ground.getShelled(12 + dx, 12 + dy)).toBeLessThan(80);
            }
        }
        // Adjacent churned earth is still non-zero around the blast
        expect(map.ground.getShelled(13, 12)).toBeGreaterThan(0);
    });
});
