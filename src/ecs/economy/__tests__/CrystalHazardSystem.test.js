/**
 * @jest-environment node
 */
import { World } from "../../World.js";
import { HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { ResourceNodeComponent } from "../../ResourceComponents.js";
import { VeterancySystem, awardEntityMilliXp } from "../../combat/veterancy.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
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
    test("unprotected infantry take toxin damage per crystal tile entered, and zero when stationary on spawn tile", () => {
        const world = new World();
        const events = [];
        world.addSystem(new CrystalHazardSystem(world, {
            tileSize: TILE,
            onDamage: (e) => events.push(e)
        }));

        addCrystal(world, 2, 2, { variant: "green" });
        addCrystal(world, 5, 2, { variant: "blue" });

        const spawnedOnCrystal = addUnit(world, "rifle", 2, 2);
        const greenWalker = addUnit(world, "rifle", 1, 2);
        const richWalker = addUnit(world, "rifle", 4, 2);

        // First tick initializes tile tracking: no spawn damage, heal-block active.
        world.update(0.1);
        expect(spawnedOnCrystal.hp.currentHealth).toBe(100);
        expect(spawnedOnCrystal.unit.inCrystalHazard).toBe(true);
        expect(greenWalker.unit.inCrystalHazard).toBe(false);

        // Walk onto green and rich blue crystal tiles.
        greenWalker.pos.x = 2.5 * TILE;
        richWalker.pos.x = 5.5 * TILE;
        world.update(0.5);

        expect(spawnedOnCrystal.hp.currentHealth).toBe(100);
        expect(greenWalker.hp.currentHealth).toBe(100 - DEFAULT_CRYSTAL_HAZARD_RULES.damagePerTile);
        expect(richWalker.hp.currentHealth).toBe(100 - DEFAULT_CRYSTAL_HAZARD_RULES.richDamagePerTile);
        expect(greenWalker.unit.inCrystalHazard).toBe(true);
        expect(richWalker.unit.inCrystalHazard).toBe(true);
        expect(events).toHaveLength(2);
    });

    test("crossing a 3-tile crystal strip deals identical damage regardless of step size", () => {
        const run = (steps) => {
            const world = new World();
            world.addSystem(new CrystalHazardSystem(world, { tileSize: TILE }));
            addCrystal(world, 1, 1, { variant: "green" });
            addCrystal(world, 2, 1, { variant: "green" });
            addCrystal(world, 3, 1, { variant: "green" });
            const soldier = addUnit(world, "rifle", 0, 1, { health: 100 });
            world.update(0.1);
            const startX = 0.5 * TILE;
            const endX = 4.5 * TILE;
            for (let i = 1; i <= steps; i++) {
                soldier.pos.x = startX + ((endX - startX) * i) / steps;
                world.update(0.1);
            }
            return soldier.hp.currentHealth;
        };

        const expected = 100 - 3 * DEFAULT_CRYSTAL_HAZARD_RULES.damagePerTile;
        expect(run(20)).toBe(expected);
        expect(run(4)).toBe(expected);
        expect(run(1)).toBe(expected);
    });

    test("vehicles, embarked soldiers and sealed-suit infantry take zero damage crossing rich crystal", () => {
        const unitDefs = new Map([
            ["sealed-bio", { id: "sealed-bio", class: "infantry", abilities: { crystalImmune: true } }],
            ["rifle", { id: "rifle", class: "infantry" }]
        ]);
        const world = new World();
        world.addSystem(new CrystalHazardSystem(world, { tileSize: TILE, unitDefs }));
        addCrystal(world, 3, 3, { variant: "blue" });

        const tank = addUnit(world, "main-tank", 2, 3, { unitClass: "vehicle", movementClass: "tracked", health: 400 });
        const hazmat = addUnit(world, "hazmat-trooper", 2, 3, { faction: "factionC", health: 90 });
        const dataImmune = addUnit(world, "sealed-bio", 2, 3, { faction: "factionC", health: 90 });
        const embarked = addUnit(world, "rifle", 2, 3, { health: 80 });
        embarked.unit.embarkedInId = tank.entity.id;

        expect(isCrystalImmune(hazmat.entity, unitDefs)).toBe(true);
        expect(isCrystalImmune(dataImmune.entity, unitDefs)).toBe(true);
        expect(isCrystalImmune(tank.entity, unitDefs)).toBe(true);
        expect(isCrystalImmune(embarked.entity, unitDefs)).toBe(false);

        world.update(0.1);
        for (const u of [tank, hazmat, dataImmune, embarked]) u.pos.x = 3.5 * TILE;
        world.update(0.5);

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

    test("infantry movement cost prefers open ground over crystal while keeping crystal passable", () => {
        const map = new TileMap({ width: 5, height: 1 });
        map.setTerrain(1, 0, TERRAIN.GROUND);
        map.setTerrain(2, 0, TERRAIN.CRYSTAL);
        expect(map.isPassable(2, 0, "infantry")).toBe(true);
        expect(map.getMovementCost(2, 0, "infantry")).toBeGreaterThan(map.getMovementCost(1, 0, "infantry"));
        expect(map.getMovementCost(2, 0, "infantry")).toBe(4.5);
    });
});
