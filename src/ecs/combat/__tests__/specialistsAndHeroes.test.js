/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { World } from "../../World.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../Component.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { createMatchState } from "../../../game/matchState.js";
import { EmotionComponent } from "../../emotion/EmotionComponent.js";
import { DEFAULT_EMOTION_RULES, canUnitPanic, computePanicLine, stepEmotionState } from "../../emotion/emotionDefaults.js";
import { EmotionSystem } from "../../emotion/EmotionSystem.js";
import { FuelComponent } from "../../supply/fuel.js";
import { BaseBuildingSystem } from "../../building/BaseBuildingSystem.js";
import { SelectionSystem } from "../../SelectionSystem.js";
import { CombatSystem, UnitMovementSystem } from "../../System.js";
import { SpecialistAndHeroSystem } from "../SpecialistAndHeroSystem.js";
import {
    DEFAULT_U17_RULES,
    SatchelChargeComponent,
    canAlpineMarksmanTarget,
    canHijackEnemyVehicle,
    countLivingHeroesForSide,
    getRaidLeaderReloadMultiplier,
    getRaidLeaderSpeedMultiplier,
    hasFriendlyRaidLeaderAura,
    hasFriendlyWallCommanderAura,
    hydrateHeroCombatDefaults,
    isHeroUnitId
} from "../specialistsAndHeroes.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));

function spawnUnit(world, unitType, tx, ty, {
    faction = "factionA",
    playerId = faction,
    unitClass = "infantry",
    movementClass = unitClass === "infantry" ? "infantry" : "tracked",
    health = 100,
    maxHealth = health,
    speed = 40,
    armed = false,
    range = 4 * TILE,
    attackSpeed = 1,
    damage = 10,
    attackKitId = null,
    fuel = null
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new VelocityComponent(0, 0, speed));
    const hp = new HealthComponent(maxHealth, unitClass === "infantry" ? "none" : "heavy");
    hp.currentHealth = health;
    e.addComponent(hp);
    const u = new UnitComponent(unitType, faction, 200, playerId);
    u.unitClass = unitClass;
    if (attackKitId) u.attackKitId = attackKitId;
    e.addComponent(u);
    const mv = new MovementComponent();
    mv.movementClass = movementClass;
    mv.speed = speed;
    e.addComponent(mv);
    e.addComponent(new CommandComponent());
    e.addComponent(new SelectableComponent(10));
    if (armed) {
        const c = new CombatComponent(damage, range, attackSpeed);
        c.canAttackGround = true;
        c.canAttackAir = false;
        e.addComponent(c);
    }
    if (fuel) {
        e.addComponent(new FuelComponent(fuel));
    }
    world.refreshEntity(e);
    return { entity: e, unit: u, hp, mv, pos: e.getComponent(TransformComponent) };
}

function spawnBuilding(world, buildingType, tx, ty, {
    faction = "factionA",
    playerId = faction,
    w = 3,
    h = 3,
    health = 1000
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + w * 0.5) * TILE, (ty + h * 0.5) * TILE));
    const hp = new HealthComponent(health, "concrete");
    e.addComponent(hp);
    const b = new BuildingComponent(buildingType, faction, 800, playerId);
    b.footprintWidth = w * TILE;
    b.footprintHeight = h * TILE;
    b.isHeadquarters = buildingType === "hq" || buildingType === "command-post";
    e.addComponent(b);
    e.addComponent(new SelectableComponent(5));
    world.refreshEntity(e);
    return { entity: e, b, hp };
}

describe("U17: Saboteur, vehicle theft and the three heroes", () => {
    test("NALF Saboteur plants a timed satchel charge, survives, reveals itself, persists across save/load and wrecks the building", () => {
        const world = new World();
        const revealed = [];
        world.stealthSystem = { notifyEntityFired: (e) => revealed.push(e.id) };
        const detonations = [];
        world.addSystem(new SpecialistAndHeroSystem(world, {
            tileSize: TILE,
            onSatchelDetonated: (ev) => detonations.push(ev)
        }));

        const target = spawnBuilding(world, "ore-works", 10, 10, { faction: "factionA", health: 1200 });
        const sab = spawnUnit(world, "saboteur", 9, 11, { faction: "factionB" });
        sab.entity.getComponent(CommandComponent).issueCommand("capture", { targetId: target.entity.id });

        world.simTimeMs = 1000;
        world.update(0.5);
        expect(target.entity.hasComponent(SatchelChargeComponent)).toBe(true);
        expect(sab.entity.active).toBe(true); // survives to escape!
        expect(revealed).toContain(sab.entity.id);

        // Save mid-fuse and restore into a second world.
        world.simTimeMs = 2000;
        world.update(1);
        const midFuse = target.entity.getComponent(SatchelChargeComponent).fuseRemainingMs;
        expect(midFuse).toBe(DEFAULT_U17_RULES.satchelFuseMs - 1000);

        const saved = serializeMatch({ world });
        const world2 = new World();
        world2.addSystem(new SpecialistAndHeroSystem(world2, { tileSize: TILE }));
        deserializeMatch(saved, { world: world2 });

        world2.simTimeMs = 5000;
        world2.update(3);
        const restoredB = world2.getEntityById(target.entity.id);
        expect(restoredB.getComponent(HealthComponent).isDead).toBe(true);
        expect(restoredB.hasComponent(SatchelChargeComponent)).toBe(false);

        world.simTimeMs = 5000;
        world.update(3);
        expect(target.hp.isDead).toBe(true);
        expect(detonations).toHaveLength(1);
        expect(detonations[0].destroyed).toBe(true);
    });

    test("NALF Salvage Mechanic steals badly damaged enemy ground vehicles (NALF-exclusive) and rejects invalid targets", () => {
        const world = new World();
        const hijacks = [];
        world.addSystem(new SpecialistAndHeroSystem(world, {
            tileSize: TILE,
            onVehicleHijacked: (ev) => hijacks.push(ev)
        }));

        const thief = spawnUnit(world, "salvage-mechanic", 5, 5, { faction: "factionB" });
        const unEng = spawnUnit(world, "field-engineer", 5, 5, { faction: "factionA" });
        const gecEng = spawnUnit(world, "survey-engineer", 5, 5, { faction: "factionC" });

        const healthyTank = spawnUnit(world, "main-tank", 6, 5, { faction: "factionA", unitClass: "vehicle", health: 500, maxHealth: 500 });
        const damagedTank = spawnUnit(world, "main-tank", 5.8, 5, {
            faction: "factionA",
            unitClass: "vehicle",
            health: 120,
            maxHealth: 500,
            fuel: { range: 100, tank: 4, current: 0 }
        });
        const neutralCar = spawnUnit(world, "road-car", 6, 5, { faction: "neutral", unitClass: "vehicle", movementClass: "wheeled", health: 30, maxHealth: 150 });
        const friendlyDamaged = spawnUnit(world, "troop-truck", 6, 5, { faction: "factionB", unitClass: "vehicle", movementClass: "wheeled", health: 30, maxHealth: 200 });
        const damagedPlane = spawnUnit(world, "jet-fighter", 6, 5, { faction: "factionA", unitClass: "air", movementClass: "air", health: 20, maxHealth: 165 });
        const damagedShip = spawnUnit(world, "gunboat", 6, 5, { faction: "factionA", unitClass: "vehicle", movementClass: "naval", health: 40, maxHealth: 300 });
        const damagedSoldier = spawnUnit(world, "rifle", 6, 5, { faction: "factionA", unitClass: "infantry", health: 10, maxHealth: 80 });

        expect(canHijackEnemyVehicle(damagedTank.entity, unEng.entity, { world }).ok).toBe(false);
        expect(canHijackEnemyVehicle(damagedTank.entity, gecEng.entity, { world }).ok).toBe(false);
        expect(canHijackEnemyVehicle(healthyTank.entity, thief.entity, { world }).ok).toBe(false);
        expect(canHijackEnemyVehicle(neutralCar.entity, thief.entity, { world }).ok).toBe(false);
        expect(canHijackEnemyVehicle(friendlyDamaged.entity, thief.entity, { world }).ok).toBe(false);
        expect(canHijackEnemyVehicle(damagedPlane.entity, thief.entity, { world }).ok).toBe(false);
        expect(canHijackEnemyVehicle(damagedShip.entity, thief.entity, { world }).ok).toBe(false);
        expect(canHijackEnemyVehicle(damagedSoldier.entity, thief.entity, { world }).ok).toBe(false);
        expect(canHijackEnemyVehicle(damagedTank.entity, thief.entity, { world }).ok).toBe(true);

        // SelectionSystem right-click resolution supports both Saboteur & NALF theft.
        const sel = new SelectionSystem(world, null, null, null, null, null, { playerFaction: "factionB" });
        sel.selectedEntities = new Set([thief.entity]);
        sel.getEntityAtPosition = () => damagedTank.entity;
        expect(sel.resolveRightClickOrder({ worldPos: { x: 5.8 * TILE, y: 5 * TILE } })?.kind).toBe("capture");

        // Drain fuel and issue steal order.
        damagedTank.entity.getComponent(FuelComponent).amount = 0;
        damagedTank.entity.getComponent(FuelComponent).stranded = true;
        thief.entity.getComponent(CommandComponent).issueCommand("capture", { targetId: damagedTank.entity.id });
        world.update(0.5);

        expect(hijacks).toHaveLength(1);
        expect(thief.entity.active).toBe(false); // mechanic climbed inside
        expect(damagedTank.unit.faction).toBe("factionB");
        expect(damagedTank.unit.playerId).toBe("factionB");
        expect(damagedTank.unit.formerFaction).toBe("factionA");
        expect(damagedTank.entity.getComponent(FuelComponent).amount).toBeGreaterThan(0);
        expect(damagedTank.entity.getComponent(FuelComponent).stranded).toBe(false);
    });

    test("GEC Alpine Marksman (Q67) has the longest soldier range and targets only soldiers / open crews", () => {
        const world = new World();
        world.addSystem(new CombatSystem(world));
        const marksman = spawnUnit(world, "alpine-marksman", 2, 10, { faction: "factionC", armed: false });
        hydrateHeroCombatDefaults(marksman.entity, TILE);
        const combat = marksman.entity.getComponent(CombatComponent);
        expect(combat.range).toBeGreaterThanOrEqual(11.5 * TILE);

        const enemyTank = spawnUnit(world, "main-tank", 8, 10, { faction: "factionA", unitClass: "vehicle", health: 500 });
        const enemyRifle = spawnUnit(world, "rifle", 12, 10, { faction: "factionA", unitClass: "infantry", health: 90 });

        expect(canAlpineMarksmanTarget(enemyTank.entity)).toBe(false);
        expect(canAlpineMarksmanTarget(enemyRifle.entity)).toBe(true);

        const combatSys = world.systems[0];
        const chosen = combatSys.findTarget(marksman.entity);
        expect(chosen?.id).toBe(enemyRifle.entity.id);
    });

    test("UNCC Wall Commander (EM04) steadies nearby soldiers and vehicle crews; heroes never panic", () => {
        const world = new World();
        const emSys = new EmotionSystem(world, { tileSize: TILE, rules: DEFAULT_EMOTION_RULES });
        world.addSystem(emSys);

        const commander = spawnUnit(world, "wall-commander", 10, 10, { faction: "factionA" });
        const nearSoldier = spawnUnit(world, "rifle", 12, 10, { faction: "factionA" });
        const farSoldier = spawnUnit(world, "rifle", 25, 10, { faction: "factionA" });
        for (const s of [nearSoldier, farSoldier]) {
            const em = new EmotionComponent({ unitId: s.entity.id, simTimeMs: 0, rules: DEFAULT_EMOTION_RULES });
            em.fear = 500;
            em.nextThinkTimeMs = 0;
            s.entity.addComponent(em);
            world.refreshEntity(s.entity);
        }

        expect(hasFriendlyWallCommanderAura(nearSoldier.entity, world, TILE)).toBe(true);
        expect(hasFriendlyWallCommanderAura(farSoldier.entity, world, TILE)).toBe(false);
        expect(canUnitPanic(commander.entity, DEFAULT_EMOTION_RULES)).toBe(false);
        expect(computePanicLine(600, DEFAULT_EMOTION_RULES, { nearWallCommander: true }))
            .toBeGreaterThan(computePanicLine(600, DEFAULT_EMOTION_RULES));
        expect(stepEmotionState({ fear: 400, anger: 0, pride: 200, loyalty: 600, rank: 0, nervePercent: 100 }, { nearWallCommander: true }, DEFAULT_EMOTION_RULES).fear)
            .toBeLessThan(stepEmotionState({ fear: 400, anger: 0, pride: 200, loyalty: 600, rank: 0, nervePercent: 100 }, { nearWallCommander: false }, DEFAULT_EMOTION_RULES).fear);

        world.simTimeMs = 500;
        world.update(0.5);
        expect(nearSoldier.entity.getComponent(EmotionComponent).fear)
            .toBeLessThan(farSoldier.entity.getComponent(EmotionComponent).fear);
    });

    test("NALF Raid Leader boosts speed and reload of nearby cars, raiders and AB31 attack kits only", () => {
        const world = new World();
        world.addSystem(new UnitMovementSystem(world));
        spawnUnit(world, "raid-leader", 10, 10, { faction: "factionB" });

        const kitCar = spawnUnit(world, "road-car", 12, 10, {
            faction: "factionB",
            unitClass: "vehicle",
            movementClass: "wheeled",
            speed: 50,
            attackKitId: "twin-gun-raider-car"
        });
        const farCar = spawnUnit(world, "road-car", 25, 10, {
            faction: "factionB",
            unitClass: "vehicle",
            movementClass: "wheeled",
            speed: 50,
            attackKitId: "twin-gun-raider-car"
        });
        const raider = spawnUnit(world, "smg-raider", 11, 10, { faction: "factionB" });
        const heavyTank = spawnUnit(world, "salvaged-tank", 11, 10, { faction: "factionB", unitClass: "vehicle", movementClass: "tracked" });

        expect(hasFriendlyRaidLeaderAura(kitCar.entity, world, TILE)).toBe(true);
        expect(hasFriendlyRaidLeaderAura(raider.entity, world, TILE)).toBe(true);
        expect(hasFriendlyRaidLeaderAura(farCar.entity, world, TILE)).toBe(false);
        expect(hasFriendlyRaidLeaderAura(heavyTank.entity, world, TILE)).toBe(false);
        expect(getRaidLeaderSpeedMultiplier(kitCar.entity, world, TILE)).toBeGreaterThan(1);
        expect(getRaidLeaderReloadMultiplier(kitCar.entity, world, TILE)).toBeLessThan(1);
        expect(getRaidLeaderSpeedMultiplier(heavyTank.entity, world, TILE)).toBe(1);
        expect(getRaidLeaderReloadMultiplier(heavyTank.entity, world, TILE)).toBe(1);

        kitCar.mv.setTarget(20 * TILE, 10 * TILE);
        farCar.mv.setTarget(33 * TILE, 10 * TILE);
        world.update(0.1);
        expect(kitCar.entity.getComponent(VelocityComponent).vx)
            .toBeGreaterThan(farCar.entity.getComponent(VelocityComponent).vx);
    });

    test("BaseBuildingSystem enforces one living or queued hero per side at a time", () => {
        const units = normalizeDefinitions(readJson("units"));
        const buildings = normalizeDefinitions(readJson("buildings"));
        const rules = readJson("rules");
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        match.researchedTiers = { factionA: [1, 2, 3, 4], factionB: [1, 2, 3, 4] };
        const refusals = [];
        const base = new BaseBuildingSystem(world, {
            match,
            tileMap: null,
            entityFactory: { gameData: { units, buildings, rules, getUnitInfo: (id) => units.get(id) } },
            buildingDefs: buildings,
            unitDefs: units,
            rules,
            onRefused: (_side, msg) => refusals.push(msg)
        });
        world.addSystem(base);

        // Give factionA full Tier 4 prerequisite chain + barracks so wall-commander is unlocked.
        spawnBuilding(world, "ore-works", 1, 8, { faction: "factionA", w: 4, h: 4 });
        spawnBuilding(world, "tank-works", 6, 8, { faction: "factionA", w: 5, h: 5 });
        spawnBuilding(world, "radar-station", 12, 8, { faction: "factionA", w: 2, h: 2 });
        spawnBuilding(world, "field-workshop", 15, 8, { faction: "factionA", w: 5, h: 5 });
        spawnBuilding(world, "hut-camp", 2, 2, { faction: "factionA", w: 3, h: 2 });
        spawnBuilding(world, "ordnance-office", 6, 2, { faction: "factionA", w: 3, h: 3 });

        expect(isHeroUnitId("wall-commander", units.get("wall-commander"))).toBe(true);
        expect(base.hasLivingOrQueuedHero("factionA")).toBe(false);
        expect(base.startUnit("factionA", "wall-commander")).toBe(true);
        expect(base.hasLivingOrQueuedHero("factionA")).toBe(true);
        expect(base.startUnit("factionA", "wall-commander")).toBe(false);
        expect(refusals[refusals.length - 1]).toContain("one hero");

        // Cancel queue, spawn living hero, verify blocked until dead.
        base.cancelBuilding("factionA", "wall-commander");
        expect(base.hasLivingOrQueuedHero("factionA")).toBe(false);
        const hero = spawnUnit(world, "wall-commander", 4, 4, { faction: "factionA" });
        expect(countLivingHeroesForSide(world, "factionA", units)).toBe(1);
        expect(base.unitOptionsOf("factionA").find((o) => o.id === "wall-commander")?.heroLimitReached).toBe(true);
        expect(base.startUnit("factionA", "wall-commander")).toBe(false);

        // Another faction's hero count is independent.
        spawnUnit(world, "raid-leader", 12, 12, { faction: "factionB" });
        expect(countLivingHeroesForSide(world, "factionB", units)).toBe(1);

        // Once killed, factionA can train a replacement hero.
        hero.hp.takeDamage(9999);
        expect(base.hasLivingOrQueuedHero("factionA")).toBe(false);
        expect(base.startUnit("factionA", "wall-commander")).toBe(true);
    });
});
