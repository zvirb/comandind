/**
 * @jest-environment node
 *
 * Deterministic tests for AB32: tactical combat and scouting roles for all
 * 14 new 1950s soldiers across UNCC, NALF and GEC.
 */

import fs from "node:fs";
import path from "node:path";
import { World } from "../../World.js";
import { EntityFactory } from "../../EntityFactory.js";
import { CombatSystem } from "../../System.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { InfantrySuppressionSystem } from "../InfantrySuppressionSystem.js";
import { BuildingFireComponent } from "../BuildingFireSystem.js";
import { OilFireComponent } from "../OilFireSystem.js";
import { StealthSystem } from "../../StealthSystem.js";
import { computeHitChance } from "../accuracy.js";
import { canReach, hasDirectLineOfFire, hitOn, isInRange } from "../targeting.js";
import { hasRangefinderSpotOnTarget, rangefinderAccuracyBonus, rangefinderRangeBonusPx } from "../rangefinderFireControl.js";
import {
    commandeerTownVehicle,
    getCommandeerProfile
} from "../../economy/VehicleConversionSystem.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { evaluateVehicleKitOptions } from "../../../ui/selectionPanelModel.js";
import {
    ALPINE_MARKSMAN_HERO_SPEC,
    NEW_1950_SOLDIER_IDS,
    causesBirdFlush,
    computeSoldierSuppression,
    flashBlindAccuracyMultiplier,
    getRadioSpotterTightening,
    isHeavyMgBraced,
    setSoldierAmmoMode,
    soldierCooldownMultiplier,
    updateSoldierBraceState,
    validateSharpshooterBelowHero
} from "../soldierTactics.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const TILE_SIZE = 48;

const readDataAsync = async (url) => {
    const file = path.basename(String(url));
    const text = fs.readFileSync(path.join(DATA_DIR, file), "utf-8");
    return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(text),
        text: async () => text
    };
};

let cachedData = null;
async function loadGameData() {
    if (!cachedData) {
        cachedData = await new GameDataLoader({ fetchFn: readDataAsync }).loadGameData();
    }
    return cachedData;
}

async function makeWorld({ width = 40, height = 40, seed = 42 } = {}) {
    const data = await loadGameData();
    const tileMap = new TileMap({ width, height, tileSize: TILE_SIZE });
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            tileMap.setTerrain(x, y, TERRAIN.GROUND);
            tileMap.setElevation(x, y, 0);
        }
    }
    const world = new World({ seed });
    world.tileMap = tileMap;
    const projectiles = new ProjectileSystem(world, { tileSize: TILE_SIZE, tileMap, friendlyFire: true });
    const suppression = new InfantrySuppressionSystem(world, { tileSize: TILE_SIZE, projectileSystem: projectiles });
    const stealth = new StealthSystem(world, { tileSize: TILE_SIZE, projectileSystem: projectiles });
    const combat = new CombatSystem(world, projectiles, { tileMap });
    world.addSystem(stealth);
    world.addSystem(combat);
    world.addSystem(projectiles);
    world.addSystem(suppression);
    const factory = new EntityFactory(world, data, null, { headless: true });
    return { world, data, tileMap, factory, projectiles, suppression, stealth, combat };
}

function stepMs(world, totalMs, dtSec = 0.1) {
    const steps = Math.max(1, Math.round(totalMs / (dtSec * 1000)));
    for (let i = 0; i < steps; i++) {
        world.update(dtSec);
    }
}

describe("AB32: 1950s soldier tactical roles", () => {
    test("all 14 new 1950s soldiers load with structured abilities hydrated onto UnitComponent", async () => {
        const { factory, data } = await makeWorld();
        expect(NEW_1950_SOLDIER_IDS).toHaveLength(14);
        for (const id of NEW_1950_SOLDIER_IDS) {
            const raw = data.getUnitInfo(id);
            expect(raw).toBeTruthy();
            expect(raw.abilities).toBeTruthy();
            const fac = raw.factions[0];
            const entity = factory.createUnit(id, 4 * TILE_SIZE, 4 * TILE_SIZE, fac);
            expect(entity).toBeTruthy();
            const u = entity.getComponent(UnitComponent);
            expect(u.abilities).toEqual(raw.abilities);
        }
    });

    test("tripod HMG brace timer (1.5 s), immediate Garrison Blockhouse brace, and elevated C14 suppression", async () => {
        const { world, factory, projectiles, suppression } = await makeWorld();
        const hmg = factory.createUnit("machine-gunner", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        const lmg = factory.createUnit("lmg-gunner", 5 * TILE_SIZE, 12 * TILE_SIZE, "factionB");
        const auto = factory.createUnit("automatic-guard", 5 * TILE_SIZE, 14 * TILE_SIZE, "factionC");
        const target = factory.createUnit("rifle", 8 * TILE_SIZE, 10 * TILE_SIZE, "factionB");
        const target2 = factory.createUnit("rifle", 8 * TILE_SIZE, 12 * TILE_SIZE, "factionA");
        const target3 = factory.createUnit("rifle", 8 * TILE_SIZE, 14 * TILE_SIZE, "factionA");

        updateSoldierBraceState(hmg, false, 0);
        expect(isHeavyMgBraced(hmg, 1000, { world })).toBe(false);
        expect(soldierCooldownMultiplier(hmg, 1000, { world })).toBeGreaterThan(1);

        updateSoldierBraceState(hmg, false, 1500);
        expect(isHeavyMgBraced(hmg, 1500, { world })).toBe(true);
        expect(soldierCooldownMultiplier(hmg, 1500, { world })).toBeLessThan(1);

        // Moving resets brace.
        updateSoldierBraceState(hmg, true, 1600);
        expect(isHeavyMgBraced(hmg, 1600, { world })).toBe(false);

        // Inside Garrison Blockhouse it fires braced with zero setup wait.
        const hmgUnit = hmg.getComponent(UnitComponent);
        hmgUnit.garrisonedInBuildingType = "garrison-blockhouse";
        expect(isHeavyMgBraced(hmg, 1600, { world })).toBe(true);
        hmgUnit.garrisonedInBuildingType = null;
        updateSoldierBraceState(hmg, false, 0);

        // Suppression values exceed baseline rifleman (40).
        expect(computeSoldierSuppression(hmg, hmg.getComponent(CombatComponent).weapon, 2000, { world }).hitSuppression).toBe(65);
        expect(computeSoldierSuppression(lmg, lmg.getComponent(CombatComponent).weapon, 2000, { world }).hitSuppression).toBe(54);
        expect(computeSoldierSuppression(auto, auto.getComponent(CombatComponent).weapon, 2000, { world }).hitSuppression).toBe(54);

        // Two braced HMG hits pin infantry prone (65 * 2 = 130 >= 100).
        world.simTimeMs = 2000;
        projectiles.fire(hmg, target, hmg.getComponent(CombatComponent));
        projectiles.fire(hmg, target, hmg.getComponent(CombatComponent));
        expect(target.getComponent(UnitComponent).isProne).toBe(true);

        // LMG and Fortress Automatic Rifleman also pin in two hits (54 * 2 = 108 >= 100).
        projectiles.fire(lmg, target2, lmg.getComponent(CombatComponent));
        projectiles.fire(lmg, target2, lmg.getComponent(CombatComponent));
        projectiles.fire(auto, target3, auto.getComponent(CombatComponent));
        projectiles.fire(auto, target3, auto.getComponent(CombatComponent));
        expect(target2.getComponent(UnitComponent).isProne).toBe(true);
        expect(target3.getComponent(UnitComponent).isProne).toBe(true);
        expect(suppression).toBeTruthy();
    });

    test("petrol bomb arcs over concrete wall, ignites bunkers via C20 and leaves burning ground fire", async () => {
        const { world, tileMap, factory, projectiles } = await makeWorld();
        const bomber = factory.createUnit("petrol-bomber", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionB");
        factory.createBuilding("wall", 6.5 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        const pillbox = factory.createBuilding("turret", 7.8 * TILE_SIZE, 10 * TILE_SIZE, "factionA");

        expect(hasDirectLineOfFire(bomber, pillbox, { tileMap, world, tileSize: TILE_SIZE })).toBe(true);
        projectiles.fire(bomber, pillbox, bomber.getComponent(CombatComponent));
        stepMs(world, 2500);

        const fireComp = pillbox.getComponent(BuildingFireComponent);
        expect(fireComp?.onFire).toBe(true);
        const groundFires = world.getEntitiesWith(OilFireComponent);
        expect(groundFires.length).toBeGreaterThanOrEqual(1);
    });

    test("petrol bomb does not spawn burning oil patch on water", async () => {
        const { world, tileMap, factory, projectiles } = await makeWorld();
        tileMap.setTerrain(8, 10, TERRAIN.WATER);
        const bomber = factory.createUnit("petrol-bomber", 6 * TILE_SIZE, 10 * TILE_SIZE, "factionB");
        const target = factory.createUnit("main-tank", 8.5 * TILE_SIZE, 10.5 * TILE_SIZE, "factionA");
        projectiles.fire(bomber, target, bomber.getComponent(CombatComponent));
        stepMs(world, 2500);
        expect(world.getEntitiesWith(OilFireComponent)).toHaveLength(0);
    });

    test("rifle grenadier toggles frag/smoke via CommandSystem & UI model, clears walls and lays smoke patch", async () => {
        const { world, tileMap, factory, projectiles } = await makeWorld();
        const grenadier = factory.createUnit("rifle-grenadier", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        factory.createBuilding("wall", 6.5 * TILE_SIZE, 10 * TILE_SIZE, "factionB");
        const enemy = factory.createUnit("rifle", 8.2 * TILE_SIZE, 10 * TILE_SIZE, "factionB");
        const friendly = factory.createUnit("rifle", 4 * TILE_SIZE, 10 * TILE_SIZE, "factionA");

        expect(hasDirectLineOfFire(grenadier, enemy, { tileMap, world, tileSize: TILE_SIZE })).toBe(true);

        const panel = evaluateVehicleKitOptions([grenadier]);
        expect(panel).toMatchObject({
            mode: "converted",
            chassis: "rifle-grenadier",
            ammoModes: ["frag", "smoke"],
            activeAmmoMode: "frag"
        });

        const cmdSys = new CommandSystem({ world });
        cmdSys.enqueue(COMMAND_TYPES.CONVERT_VEHICLE, { entityIds: [grenadier.id], ammoMode: "smoke" }, { tick: world.tick + 1, playerId: "factionA" });
        world.tick++;
        cmdSys.processTick(world.tick, { world });
        expect(grenadier.getComponent(UnitComponent).ammoMode).toBe("smoke");
        expect(setSoldierAmmoMode(grenadier, "invalid")).toBe(false);

        const chanceBefore = computeHitChance({
            attacker: enemy,
            target: friendly,
            combat: enemy.getComponent(CombatComponent),
            weapon: enemy.getComponent(CombatComponent).weapon,
            distancePx: 4 * TILE_SIZE,
            tileSize: TILE_SIZE
        });
        projectiles.fire(grenadier, enemy, grenadier.getComponent(CombatComponent));
        stepMs(world, 2500);

        expect(Array.isArray(world.tacticalSmokePatches) && world.tacticalSmokePatches.length > 0).toBe(true);
        const chanceAfter = computeHitChance({
            attacker: enemy,
            target: friendly,
            combat: enemy.getComponent(CombatComponent),
            weapon: enemy.getComponent(CombatComponent).weapon,
            distancePx: 4 * TILE_SIZE,
            tileSize: TILE_SIZE
        });
        expect(chanceAfter).toBeLessThan(chanceBefore);
    });

    test("trench mortar extends from 7.5 to 9.0 tiles with friendly spotter and loses bonus when spotter dies", async () => {
        const { tileMap, factory } = await makeWorld();
        const mortar = factory.createUnit("trench-mortar", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        const target = factory.createUnit("rifle", 13.6 * TILE_SIZE, 10 * TILE_SIZE, "factionB"); // 8.6 tiles (> 7.5, <= 9.0)

        expect(isInRange(mortar, target, tileMap)).toBe(false);
        const spotter = factory.createUnit("radio-spotter", 10 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        expect(isInRange(mortar, target, tileMap)).toBe(true);

        spotter.getComponent(HealthComponent).takeDamage(9999);
        spotter.active = false;
        expect(isInRange(mortar, target, tileMap)).toBe(false);
    });

    test("facility shock guard flash-smoke reveals hidden saboteur and cuts raider/saboteur accuracy", async () => {
        const { world, factory, projectiles, stealth } = await makeWorld();
        const guard = factory.createUnit("facility-shock-guard", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionC");
        const saboteur = world.createEntity();
        saboteur.addComponent(new TransformComponent(10 * TILE_SIZE, 10 * TILE_SIZE));
        const sabUnit = new UnitComponent("saboteur", "factionB");
        sabUnit.unitClass = "infantry";
        saboteur.addComponent(sabUnit);
        saboteur.addComponent(new HealthComponent(60, "none"));
        saboteur.addComponent(new MovementComponent());
        world.refreshEntity(saboteur);
        const raider = factory.createUnit("smg-raider", 7.5 * TILE_SIZE, 10.2 * TILE_SIZE, "factionB");

        // Outside guard's 4-tile passive detector radius, saboteur starts hidden.
        expect(stealth.canSideSeeTarget("factionC", saboteur)).toBe(false);
        // Firing shock-smg blinds nearby raider; flash-smoke canister reveals hidden saboteur up to 3.5 tiles around burst.
        projectiles.fire(guard, raider, guard.getComponent(CombatComponent));
        expect(flashBlindAccuracyMultiplier(raider, world.simTimeMs)).toBeCloseTo(0.45, 5);
        stealth.triggerFlashSmokeReveal(10 * TILE_SIZE, 10 * TILE_SIZE, "factionC", { radiusTiles: 3.5, durationMs: 6000 });
        expect(stealth.canSideSeeTarget("factionC", saboteur)).toBe(true);
        const blindedChance = computeHitChance({
            attacker: raider,
            target: guard,
            combat: raider.getComponent(CombatComponent),
            weapon: raider.getComponent(CombatComponent).weapon,
            distancePx: 2.5 * TILE_SIZE,
            tileSize: TILE_SIZE
        });
        expect(blindedChance).toBeLessThan(0.6);
    });

    test("radio spotter tightens UNCC indirect fire & rangefinder soldier feeds tanks, mortars and upright missile battery", async () => {
        const { world, tileMap, factory } = await makeWorld();
        const howitzer = factory.createUnit("artillery", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        const enemy = factory.createUnit("main-tank", 13 * TILE_SIZE, 10 * TILE_SIZE, "factionB");

        expect(getRadioSpotterTightening(howitzer, enemy, { world, tileMap, tileSize: TILE_SIZE }).spotted).toBe(false);
        factory.createUnit("radio-spotter", 10 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        const tight = getRadioSpotterTightening(howitzer, enemy, { world, tileMap, tileSize: TILE_SIZE });
        expect(tight.spotted).toBe(true);
        expect(tight.dispersionMultiplier).toBeCloseTo(0.55, 5);
        expect(tight.hitChanceBonus).toBeCloseTo(0.2, 5);

        // Also tighten Rocket Barrage Battery, Battleship Turret and Railway Gun
        const fakeBar = world.createEntity();
        fakeBar.addComponent(new BuildingComponent("barrage-battery", "factionA"));
        const fakeRail = world.createEntity();
        fakeRail.addComponent(new BuildingComponent("railway-siege-gun", "factionA"));
        const fakeTurret = world.createEntity();
        fakeTurret.addComponent(new BuildingComponent("battleship-turret", "factionA"));
        for (const e of [fakeBar, fakeRail, fakeTurret]) {
            expect(getRadioSpotterTightening(e, enemy, { world, tileMap, tileSize: TILE_SIZE }).spotted).toBe(true);
        }

        // GEC Optical Rangefinder Soldier boosts precision-tank (main-tank), chemical-mortar (artillery) & upright-missile-battery
        const gecTank = factory.createUnit("main-tank", 20 * TILE_SIZE, 20 * TILE_SIZE, "factionC");
        const gecMortar = factory.createUnit("artillery", 20 * TILE_SIZE, 21 * TILE_SIZE, "factionC");
        const upright = world.createEntity();
        upright.addComponent(new TransformComponent(20 * TILE_SIZE, 22 * TILE_SIZE));
        upright.addComponent(new BuildingComponent("upright-missile-battery", "factionC"));
        upright.addComponent(new CombatComponent(60, 10 * TILE_SIZE, 0.25));
        world.refreshEntity(upright);
        const gecTarget = factory.createUnit("main-tank", 26 * TILE_SIZE, 20 * TILE_SIZE, "factionB");

        expect(hasRangefinderSpotOnTarget(gecTank, gecTarget, { world, tileMap, tileSize: TILE_SIZE })).toBe(false);
        factory.createUnit("rangefinder-spotter", 23 * TILE_SIZE, 20 * TILE_SIZE, "factionC");
        for (const unit of [gecTank, gecMortar, upright]) {
            expect(hasRangefinderSpotOnTarget(unit, gecTarget, { world, tileMap, tileSize: TILE_SIZE })).toBe(true);
            expect(rangefinderRangeBonusPx(unit, gecTarget, { world, tileMap, tileSize: TILE_SIZE })).toBeGreaterThanOrEqual(0.75 * TILE_SIZE);
            expect(rangefinderAccuracyBonus(unit, gecTarget, { world, tileMap, tileSize: TILE_SIZE })).toBeCloseTo(0.15, 5);
        }
    });

    test("wadi runner stays crouched-hidden, does not flush birds, and commandeers faster at lower trust cost", async () => {
        const { world, factory, stealth } = await makeWorld();
        const runner = factory.createUnit("wadi-runner", 10 * TILE_SIZE, 10 * TILE_SIZE, "factionB");
        const rifle = factory.createUnit("rifle", 11 * TILE_SIZE, 10 * TILE_SIZE, "factionB");

        expect(stealth.canSideSeeTarget("factionA", runner)).toBe(false);
        runner.getComponent(MovementComponent).isMoving = true;
        expect(stealth.canSideSeeTarget("factionA", runner)).toBe(true);

        expect(causesBirdFlush(runner, world.simTimeMs)).toBe(false);
        expect(causesBirdFlush(rifle, world.simTimeMs)).toBe(true);

        const fastProf = getCommandeerProfile(runner);
        const stdProf = getCommandeerProfile(rifle);
        expect(fastProf.durationMs).toBe(0);
        expect(fastProf.reachTiles).toBeGreaterThan(stdProf.reachTiles);
        expect(fastProf.trustPenalty).toBeLessThan(stdProf.trustPenalty);

        const town = { trust: { factionB: 0 } };
        const res = commandeerTownVehicle({
            soldier: runner,
            parkedVehicle: { kind: "car", x: 10.5 * TILE_SIZE, y: 10 * TILE_SIZE },
            town,
            world
        });
        expect(res.ok).toBe(true);
        expect(res.fastCommandeer).toBe(true);
        expect(res.trustDelta).toBe(-5);
    });

    test("wadi sharpshooter deals bonus vs gun crews/open-top/infantry and stays strictly below Alpine Marksman hero", async () => {
        const { data, factory } = await makeWorld();
        const sharpDef = data.getUnitInfo("wadi-sharpshooter");
        const sharpWeapon = data.getWeaponInfo(sharpDef.weapon);
        const bounds = validateSharpshooterBelowHero(sharpDef, sharpWeapon, ALPINE_MARKSMAN_HERO_SPEC);
        expect(bounds.ok).toBe(true);

        const sniper = factory.createUnit("wadi-sharpshooter", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionB");
        const sniperCombat = sniper.getComponent(CombatComponent);
        const enemyRifle = factory.createUnit("rifle", 9 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        const enemyMg = factory.createUnit("machine-gunner", 9 * TILE_SIZE, 11 * TILE_SIZE, "factionA");
        const openTruck = factory.createUnit("pickup-truck", 9 * TILE_SIZE, 12 * TILE_SIZE, "factionB");
        openTruck.getComponent(UnitComponent).attackKitId = "heavy-mg-technical";

        const baseDmg = hitOn(sniperCombat, enemyRifle, 1, sniper);
        const crewDmg = hitOn(sniperCombat, enemyMg, 1, sniper);
        const openTopDmg = hitOn(sniperCombat, openTruck, 1, sniper);
        expect(crewDmg).toBeGreaterThan(baseDmg);
        expect(openTopDmg).toBeGreaterThan(0);
    });

    test("foot AA gunner hits aircraft and gains ridge/roof range and accuracy bonuses", async () => {
        const { world, tileMap, factory } = await makeWorld();
        const aa = factory.createUnit("aa-gunner", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionB");
        const plane = factory.createUnit("air", 11.5 * TILE_SIZE, 10 * TILE_SIZE, "factionA"); // 6.5 tiles (> 6, <= 6.75)

        expect(canReach(aa.getComponent(CombatComponent), plane)).toBe(true);
        expect(isInRange(aa, plane, tileMap)).toBe(false);

        aa.getComponent(UnitComponent).onRoof = true;
        expect(isInRange(aa, plane, tileMap)).toBe(true);
        const roofChance = computeHitChance({
            attacker: aa,
            target: plane,
            combat: aa.getComponent(CombatComponent),
            weapon: aa.getComponent(CombatComponent).weapon,
            distancePx: 6.5 * TILE_SIZE,
            tileSize: TILE_SIZE
        });

        aa.getComponent(UnitComponent).onRoof = false;
        tileMap.setElevation(5, 10, 1);
        expect(isInRange(aa, plane, tileMap)).toBe(true);
        expect(roofChance).toBeGreaterThan(0.5);
        expect(world.entities.size).toBeGreaterThan(0);
    });

    test("foot wire-guided AT operator tracks moving tank while still, breaks wire on move and cannot hit air", async () => {
        const { world, factory, projectiles } = await makeWorld();
        const op = factory.createUnit("wire-missile-operator", 5 * TILE_SIZE, 10 * TILE_SIZE, "factionC");
        const tank = factory.createUnit("main-tank", 10 * TILE_SIZE, 10 * TILE_SIZE, "factionA");
        const plane = factory.createUnit("air", 9 * TILE_SIZE, 10 * TILE_SIZE, "factionA");

        expect(canReach(op.getComponent(CombatComponent), plane)).toBe(false);

        const impacts = [];
        projectiles.addImpactListener((imp) => { impacts.push(imp); });
        projectiles.fire(op, tank, op.getComponent(CombatComponent));
        expect(projectiles.getActiveProjectiles()).toHaveLength(1);

        // Move the operator mid-flight to sever the wire.
        op.getComponent(TransformComponent).x += TILE_SIZE;
        stepMs(world, 3000);
        expect(impacts.some((imp) => imp.wireBroken && imp.wireBreakReason === "shooter-moved")).toBe(true);
    });
});
