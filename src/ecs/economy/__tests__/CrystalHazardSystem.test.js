/**
 * @jest-environment node
 */
import { World } from "../../World.js";
import { HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { ResourceNodeComponent } from "../../ResourceComponents.js";
import { VeterancySystem, awardEntityMilliXp } from "../../combat/veterancy.js";
import {
    CrystalHazardSystem,
    DEFAULT_CRYSTAL_HAZARD_RULES,
    canHealUnit,
    isCrystalImmune
} from "../CrystalHazardSystem.js";

const TILE = 48;

function addCrystal(world, tx, ty, { variant = "green", amount = 200 } = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    const node = new ResourceNodeComponent("crystal", amount, 25, { variant, rich: variant === "blue" });
    entity.addComponent(node);
    world.refreshEntity(entity);
    return { entity, node };
}

function addUnit(world, unitType, tx, ty, {
    faction = "factionA",
    unitClass = "infantry",
    movementClass = "infantry",
    health = 100,
    crystalImmune = false,
    cost = 100
} = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    const hp = new HealthComponent(health, unitClass === "infantry" ? "none" : "heavy");
    entity.addComponent(hp);
    const unit = new UnitComponent(unitType, faction, cost);
    unit.unitClass = unitClass;
    if (crystalImmune) unit.crystalImmune = true;
    entity.addComponent(unit);
    const mv = new MovementComponent();
    mv.movementClass = movementClass;
    entity.addComponent(mv);
    world.refreshEntity(entity);
    return { entity, hp, unit, pos: entity.getComponent(TransformComponent) };
}

describe("EC09 Cherenkovite infantry hazard", () => {
    test("unprotected infantry take deterministic crystal toxin damage on green and rich blue crystal", () => {
        const world = new World();
        const events = [];
        world.addSystem(new CrystalHazardSystem(world, {
            tileSize: TILE,
            onDamage: (e) => events.push(e)
        }));

        addCrystal(world, 2, 2, { variant: "green" });
        addCrystal(world, 5, 2, { variant: "blue" });

        const greenSoldier = addUnit(world, "rifle", 2, 2);
        const richSoldier = addUnit(world, "rifle", 5, 2);

        world.update(1); // 1 second
        expect(greenSoldier.hp.currentHealth).toBe(100 - DEFAULT_CRYSTAL_HAZARD_RULES.damagePerSecond);
        expect(richSoldier.hp.currentHealth).toBe(100 - DEFAULT_CRYSTAL_HAZARD_RULES.richDamagePerSecond);
        expect(greenSoldier.unit.inCrystalHazard).toBe(true);
        expect(richSoldier.unit.inCrystalHazard).toBe(true);
        expect(events).toHaveLength(2);
    });

    test("damage accumulation is identical across step sizes", () => {
        const run = (steps, dt) => {
            const world = new World();
            world.addSystem(new CrystalHazardSystem(world, { tileSize: TILE }));
            addCrystal(world, 1, 1, { variant: "green" });
            const soldier = addUnit(world, "rifle", 1, 1, { health: 100 });
            for (let i = 0; i < steps; i++) world.update(dt);
            return soldier.hp.currentHealth;
        };

        expect(run(20, 0.1)).toBe(88);
        expect(run(4, 0.5)).toBe(88);
        expect(run(1, 2.0)).toBe(88);
    });

    test("vehicles, embarked soldiers and sealed-suit infantry are immune", () => {
        const unitDefs = new Map([
            ["sealed-bio", { id: "sealed-bio", class: "infantry", abilities: { crystalImmune: true } }],
            ["rifle", { id: "rifle", class: "infantry" }]
        ]);
        const world = new World();
        world.addSystem(new CrystalHazardSystem(world, { tileSize: TILE, unitDefs }));
        addCrystal(world, 3, 3, { variant: "blue" });

        const tank = addUnit(world, "main-tank", 3, 3, { unitClass: "vehicle", movementClass: "tracked", health: 400 });
        const hazmat = addUnit(world, "hazmat-trooper", 3, 3, { faction: "factionC", health: 90 });
        const dataImmune = addUnit(world, "sealed-bio", 3, 3, { faction: "factionC", health: 90 });
        const embarked = addUnit(world, "rifle", 3, 3, { health: 80 });
        embarked.unit.embarkedInId = tank.entity.id;

        expect(isCrystalImmune(hazmat.entity, unitDefs)).toBe(true);
        expect(isCrystalImmune(dataImmune.entity, unitDefs)).toBe(true);
        expect(isCrystalImmune(tank.entity, unitDefs)).toBe(true);
        expect(isCrystalImmune(embarked.entity, unitDefs)).toBe(false);

        world.update(5);
        expect(tank.hp.currentHealth).toBe(400);
        expect(hazmat.hp.currentHealth).toBe(90);
        expect(dataImmune.hp.currentHealth).toBe(90);
        expect(embarked.hp.currentHealth).toBe(80);
        expect(hazmat.unit.inCrystalHazard).toBe(true);
        expect(embarked.unit.inCrystalHazard).toBe(false);
    });

    test("nobody heals inside live crystal, including sealed-suit veterans, and leaving resumes healing", () => {
        const world = new World();
        const vet = new VeterancySystem(world);
        world.addSystem(new CrystalHazardSystem(world, { tileSize: TILE }));
        world.addSystem(vet);

        const { node } = addCrystal(world, 4, 4, { variant: "green" });
        const hazmat = addUnit(world, "hazmat-trooper", 4, 4, { faction: "factionC", health: 100, cost: 100 });
        awardEntityMilliXp(hazmat.entity, 1000 * 1000); // Rank 5 -> selfHealPerSecond = 4
        hazmat.hp.takeDamage(20);
        const damagedHp = hazmat.hp.currentHealth;
        hazmat.unit.lastCombatMs = -100000;
        world.simTimeMs = 20000;

        world.update(3);
        expect(hazmat.unit.inCrystalHazard).toBe(true);
        expect(canHealUnit(hazmat.entity)).toBe(false);
        expect(hazmat.hp.currentHealth).toBe(damagedHp);

        // Move off crystal -> healing resumes.
        hazmat.pos.x = 8.5 * TILE;
        world.update(2);
        expect(hazmat.unit.inCrystalHazard).toBe(false);
        expect(canHealUnit(hazmat.entity)).toBe(true);
        expect(hazmat.hp.currentHealth).toBeGreaterThan(damagedHp);

        // Depleted crystal tile stops hazard damage and allows healing.
        hazmat.pos.x = 4.5 * TILE;
        const hpBeforeDepleted = hazmat.hp.currentHealth;
        node.harvest(200);
        expect(node.depleted).toBe(true);
        world.update(1);
        expect(hazmat.unit.inCrystalHazard).toBe(false);
        expect(hazmat.hp.currentHealth).toBeGreaterThanOrEqual(hpBeforeDepleted);
    });
});
