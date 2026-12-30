/**
 * @jest-environment node
 */
import { World } from "../../World.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { ResourceNodeComponent } from "../../ResourceComponents.js";
import { VeterancySystem, awardEntityMilliXp } from "../../combat/veterancy.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { placeNeutralTowns } from "../../../game/neutralTowns.js";
import { stepTownMedicalRest } from "../../../game/townMedicalRest.js";
import { createGuardFatigueState } from "../../guardFatigue.js";
import { CrystalHazardSystem } from "../CrystalHazardSystem.js";
import {
    CrystalSicknessSystem,
    DEFAULT_CRYSTAL_SICKNESS_RULES,
    isFieldHospitalEntity,
    isUnDoctorEntity
} from "../CrystalSicknessSystem.js";

const TILE = 48;

function addCrystal(world, tx, ty, { variant = "blue", amount = 200 } = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    entity.addComponent(new ResourceNodeComponent("crystal", amount, 25, { variant, rich: variant === "blue" }));
    world.refreshEntity(entity);
    return entity;
}

function addUnit(world, unitType, tx, ty, {
    faction = "factionA",
    unitClass = "infantry",
    movementClass = "infantry",
    health = 100,
    armed = true,
    team = null,
    abilities = null,
    cost = 100
} = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    const hp = new HealthComponent(health, unitClass === "infantry" ? "none" : "heavy");
    entity.addComponent(hp);
    const unit = new UnitComponent(unitType, faction, cost, faction, team);
    unit.unitClass = unitClass;
    if (abilities) unit.abilities = abilities;
    entity.addComponent(unit);
    const mv = new MovementComponent();
    mv.movementClass = movementClass;
    entity.addComponent(mv);
    if (armed) entity.addComponent(new CombatComponent(10, 4 * TILE, 1));
    world.refreshEntity(entity);
    return { entity, hp, unit, pos: entity.getComponent(TransformComponent) };
}

function addBuilding(world, buildingType, tx, ty, {
    faction = "factionA",
    w = 3,
    h = 2,
    isHeadquarters = false
} = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + w * 0.5) * TILE, (ty + h * 0.5) * TILE));
    entity.addComponent(new HealthComponent(600, "concrete"));
    const b = new BuildingComponent(buildingType, faction, 700, faction);
    b.footprintWidth = w * TILE;
    b.footprintHeight = h * TILE;
    b.isHeadquarters = isHeadquarters;
    b.constructing = false;
    b.selling = false;
    entity.addComponent(b);
    world.refreshEntity(entity);
    return entity;
}

describe("AB20 crystal sickness, UN Doctors and Field Hospital", () => {
    test("soldiers crossing crystal stay sick when they leave and cannot self-heal past the sick cap", () => {
        const world = new World();
        world.addSystem(new CrystalHazardSystem(world, { tileSize: TILE }));
        world.addSystem(new CrystalSicknessSystem(world, { tileSize: TILE }));
        world.addSystem(new VeterancySystem(world));

        for (let x = 1; x <= 6; x++) addCrystal(world, x, 2, { variant: "blue" });
        const soldier = addUnit(world, "rifle", 0, 2, { health: 100 });
        awardEntityMilliXp(soldier.entity, 1000 * 1000); // Rank 5 (+30% maxHealth -> 130, self-heal = 4 HP/s)
        soldier.unit.lastCombatMs = -100000;
        world.simTimeMs = 20000;

        world.update(0.1);
        const startMax = soldier.hp.maxHealth;
        soldier.pos.x = 7.5 * TILE; // walk across 6 rich tiles (12 toxin damage -> 12 sick HP)
        world.update(0.5);

        expect(soldier.hp.currentHealth).toBe(startMax - 12);
        expect(soldier.hp.crystalSickHp).toBe(12);
        expect(soldier.hp.getEffectiveMaxHealth()).toBe(startMax - 12);

        // Take additional ordinary damage and try self-heal + direct heal + town rest.
        soldier.hp.takeDamage(20);
        expect(soldier.hp.currentHealth).toBe(startMax - 32);
        expect(soldier.hp.heal(200)).toBe(20);
        expect(soldier.hp.currentHealth).toBe(startMax - 12);

        // Veterancy self-heal cannot push past effective max either.
        soldier.hp.takeDamage(10);
        world.update(5);
        expect(soldier.hp.currentHealth).toBe(startMax - 12);

        // Town medical rest also respects the crystal-sick ceiling.
        const town = { id: "t1", x: 10, y: 10, radiusTiles: 8, trust: { factionA: 80 } };
        const townSoldier = {
            id: 1,
            side: "factionA",
            unitClass: "infantry",
            x: 10,
            y: 10,
            hp: 70,
            maxHp: 100,
            crystalSickHp: 15,
            hasOrder: false,
            healRemainderMilli: 0,
            fatigue: createGuardFatigueState({ id: 1 })
        };
        stepTownMedicalRest(town, [townSoldier], 10000, { simTimeMs: 0 });
        expect(townSoldier.hp).toBe(85);
    });

    test("vehicles, embarked soldiers and sealed-suit infantry never get sick", () => {
        const unitDefs = new Map([
            ["sealed-bio", { id: "sealed-bio", class: "infantry", abilities: { crystalImmune: true } }]
        ]);
        const world = new World();
        world.addSystem(new CrystalHazardSystem(world, { tileSize: TILE, unitDefs }));
        addCrystal(world, 3, 3, { variant: "blue" });

        const tank = addUnit(world, "main-tank", 2, 3, { unitClass: "vehicle", movementClass: "tracked", health: 400 });
        const hazmat = addUnit(world, "hazmat-trooper", 2, 3, { faction: "factionC", health: 90 });
        const sealed = addUnit(world, "sealed-bio", 2, 3, { faction: "factionC", health: 90 });
        const embarked = addUnit(world, "rifle", 2, 3, { health: 80 });
        embarked.unit.embarkedInId = tank.entity.id;

        world.update(0.1);
        for (const u of [tank, hazmat, sealed, embarked]) u.pos.x = 3.5 * TILE;
        world.update(0.5);

        for (const u of [tank, hazmat, sealed, embarked]) {
            expect(u.hp.crystalSickHp).toBe(0);
            expect(u.hp.currentHealth).toBe(u.hp.maxHealth);
        }
    });

    test("unarmed UN Doctor heals and cures one soldier at a time and raises neutral town trust", () => {
        const world = new World();
        const match = {
            neutralTowns: placeNeutralTowns({ width: 64, height: 64, seed: 42, playerCount: 2 })
        };
        const town = match.neutralTowns[0];
        town.trust = { factionA: 10 };

        world.addSystem(new CrystalSicknessSystem(world, { match, tileSize: TILE }));

        const doctor = addUnit(world, "un-doctor", town.x, town.y, {
            faction: "factionA",
            armed: false,
            health: 85,
            abilities: { treatsCrystalSickness: true, nonCombatant: true }
        });
        expect(isUnDoctorEntity(doctor.entity)).toBe(true);

        const armedFake = addUnit(world, "un-doctor", town.x + 1, town.y, {
            faction: "factionA",
            armed: true
        });
        expect(isUnDoctorEntity(armedFake.entity)).toBe(false);

        const patientA = addUnit(world, "rifle", town.x + 0.6, town.y, { health: 100 });
        const patientB = addUnit(world, "rifle", town.x - 0.6, town.y, { health: 100 });
        patientA.hp.addCrystalSickness(20);
        patientA.hp.takeDamage(10); // 70 HP, 20 sick (lower ratio -> treated first)
        patientB.hp.addCrystalSickness(20); // 80 HP, 20 sick

        // First 1 s: only patientA is treated.
        world.simTimeMs = 1000;
        world.update(1);
        expect(doctor.unit.treatingTargetId).toBe(patientA.entity.id);
        expect(patientA.hp.crystalSickHp).toBe(20 - DEFAULT_CRYSTAL_SICKNESS_RULES.doctorCurePerSec);
        expect(patientA.hp.currentHealth).toBeGreaterThan(70);
        expect(patientB.hp.crystalSickHp).toBe(20);
        expect(patientB.hp.currentHealth).toBe(80);
        expect(town.trust.factionA).toBeGreaterThan(10);

        // Next 3 s: patientA reaches full health and 0 sickness, doctor switches to patientB.
        for (let i = 2; i <= 5; i++) {
            world.simTimeMs = i * 1000;
            world.update(1);
        }
        expect(patientA.hp.crystalSickHp).toBe(0);
        expect(patientA.hp.currentHealth).toBe(100);
        expect(patientB.hp.crystalSickHp).toBeLessThan(20);
        expect(patientB.hp.currentHealth).toBeGreaterThan(80);
    });

    test("Field Hospital simultaneously heals and cures every soldier beside it, including neutral and allied troops", () => {
        const world = new World();
        world.addSystem(new CrystalSicknessSystem(world, { tileSize: TILE }));

        const hospital = addBuilding(world, "field-hospital", 10, 10, { faction: "factionA", w: 3, h: 2 });
        expect(isFieldHospitalEntity(hospital)).toBe(true);

        const s1 = addUnit(world, "rifle", 11, 13, { faction: "factionA", health: 100 });
        const s2 = addUnit(world, "rifle", 12, 13, { faction: "factionB", health: 100 });
        const s3 = addUnit(world, "rifle", 10, 9, { faction: "neutral", health: 100 });
        for (const s of [s1, s2, s3]) {
            s.hp.addCrystalSickness(24);
            s.hp.takeDamage(10);
        }

        world.update(1);
        for (const s of [s1, s2, s3]) {
            expect(s.hp.crystalSickHp).toBe(24 - DEFAULT_CRYSTAL_SICKNESS_RULES.hospitalCurePerSec);
            expect(s.hp.currentHealth).toBeGreaterThan(66);
        }
    });

    test("on NALF and GEC sickness wears off slowly near own HQ only (never in open field or for UNCC)", () => {
        const world = new World();
        world.addSystem(new CrystalSicknessSystem(world, { tileSize: TILE }));

        addBuilding(world, "command-post", 5, 5, { faction: "factionA", w: 5, h: 5, isHeadquarters: true });
        addBuilding(world, "command-trailer", 20, 5, { faction: "factionB", w: 5, h: 5, isHeadquarters: true });
        addBuilding(world, "assay-institute", 35, 5, { faction: "factionC", w: 5, h: 5, isHeadquarters: true });

        const unAtHq = addUnit(world, "rifle", 11, 7, { faction: "factionA", health: 100 });
        const nalfAtHq = addUnit(world, "rifle", 26, 7, { faction: "factionB", health: 100 });
        const nalfFar = addUnit(world, "rifle", 26, 30, { faction: "factionB", health: 100 });
        const gecAtHq = addUnit(world, "rifle", 41, 7, { faction: "factionC", health: 100 });

        for (const s of [unAtHq, nalfAtHq, nalfFar, gecAtHq]) s.hp.addCrystalSickness(20);

        world.update(2);

        expect(unAtHq.hp.crystalSickHp).toBe(20);
        expect(nalfFar.hp.crystalSickHp).toBe(20);
        expect(nalfAtHq.hp.crystalSickHp).toBe(20 - 2 * DEFAULT_CRYSTAL_SICKNESS_RULES.hqWearOffPerSec);
        expect(gecAtHq.hp.crystalSickHp).toBe(20 - 2 * DEFAULT_CRYSTAL_SICKNESS_RULES.hqWearOffPerSec);
        // Wear-off clears the ceiling only, without auto-healing lost HP.
        expect(nalfAtHq.hp.currentHealth).toBe(80);
        expect(gecAtHq.hp.currentHealth).toBe(80);
    });

    test("save and load preserve crystal sickness, carry counters and active doctor treatment identically", () => {
        const makeWorld = () => {
            const world = new World();
            world.addSystem(new CrystalSicknessSystem(world, { tileSize: TILE }));
            return world;
        };

        const wA = makeWorld();
        const docA = addUnit(wA, "un-doctor", 5, 5, { faction: "factionA", armed: false, health: 85 });
        const patA = addUnit(wA, "rifle", 5.5, 5, { faction: "factionA", health: 100 });
        patA.hp.addCrystalSickness(25);
        patA.hp.takeDamage(10);

        // Advance half a second so fractional carries are non-zero.
        wA.simTimeMs = 500;
        wA.update(0.5);
        expect(docA.unit.treatingTargetId).toBe(patA.entity.id);

        const saved = serializeMatch({ world: wA });
        const wB = makeWorld();
        deserializeMatch(saved, { world: wB });
        wB.simTimeMs = 500;

        // Advance both worlds identically.
        wA.simTimeMs = 1500;
        wB.simTimeMs = 1500;
        wA.update(1);
        wB.update(1);

        const patB = wB.getEntityById(patA.entity.id);
        const docB = wB.getEntityById(docA.entity.id);
        expect(patB.getComponent(HealthComponent).crystalSickHp).toBe(patA.hp.crystalSickHp);
        expect(patB.getComponent(HealthComponent).currentHealth).toBe(patA.hp.currentHealth);
        expect(patB.getComponent(HealthComponent).crystalSickCarryMilli).toBe(patA.hp.crystalSickCarryMilli);
        expect(patB.getComponent(UnitComponent).medicalHealCarryMilli).toBe(patA.unit.medicalHealCarryMilli);
        expect(docB.getComponent(UnitComponent).treatingTargetId).toBe(docA.unit.treatingTargetId);
    });
});
