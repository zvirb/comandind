/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { World } from "../../World.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { ResourceNodeComponent } from "../../ResourceComponents.js";
import { TransportComponent } from "../../transport/UnitTransportSystem.js";
import { VolatileComponent, detonateVolatile } from "../../combat/volatility.js";
import { UnitDeathSystem } from "../../combat/UnitDeathSystem.js";
import { CrystalHazardSystem } from "../CrystalHazardSystem.js";
import { ChemicalResidueSystem } from "../ChemicalResidueSystem.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { damageAgainst, resolveWarheads } from "../../combat/damage.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));

const UNITS = normalizeDefinitions(readData("units"));
const WEAPONS = resolveWarheads(normalizeDefinitions(readData("weapons")), normalizeDefinitions(readData("warheads")));

function addInfantry(world, unitType, tx, ty, faction = "factionA", hp = 60) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(hp, "none"));
    const u = new UnitComponent(unitType, faction, 120);
    u.unitClass = "infantry";
    e.addComponent(u);
    const mv = new MovementComponent();
    mv.movementClass = "infantry";
    e.addComponent(mv);
    world.refreshEntity(e);
    return e;
}

function addVehicle(world, unitType, tx, ty, faction = "factionA", armour = "heavy", hp = 400) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(hp, armour));
    const u = new UnitComponent(unitType, faction, 500);
    u.unitClass = "vehicle";
    e.addComponent(u);
    world.refreshEntity(e);
    return e;
}

describe("AB11: Volatile Charge Sapper and Alpine Hazmat Trooper", () => {
    test("Volatile Charge Sapper explodes violently on non-projectile death, damaging friend and foe nearby", () => {
        const world = new World();
        world.addSystem(new UnitDeathSystem(world, { unitDefs: UNITS }));

        const sapper = addInfantry(world, "volatile-sapper", 5, 5, "factionC", 75);
        const sapperVol = new VolatileComponent({
            deathDamage: 65,
            deathRadius: 1.9,
            cookOffThreshold: 0.35,
            cookOffChance: 0.14
        });
        sapper.addComponent(sapperVol);
        world.refreshEntity(sapper);

        const nearbyAlly = addInfantry(world, "alpine-guard", 6, 5, "factionC", 80);
        const nearbyEnemy = addInfantry(world, "rifle", 4, 5, "factionA", 80);
        const farEnemy = addInfantry(world, "rifle", 12, 5, "factionA", 80);

        // Simulate a non-projectile death (e.g. crystal toxin or burn tick).
        sapper.getComponent(HealthComponent).takeDamage(75);
        world.update(0.1);

        expect(sapperVol.detonated).toBe(true);
        expect(nearbyAlly.getComponent(HealthComponent).currentHealth).toBeLessThan(80);
        expect(nearbyEnemy.getComponent(HealthComponent).currentHealth).toBeLessThan(80);
        expect(farEnemy.getComponent(HealthComponent).currentHealth).toBe(80);
    });

    test("detonateVolatile is idempotent when combat death runs before UnitDeathSystem", () => {
        const world = new World();
        world.addSystem(new UnitDeathSystem(world, { unitDefs: UNITS }));

        const sapper = addInfantry(world, "volatile-sapper", 5, 5, "factionC", 75);
        const sapperVol = new VolatileComponent({ deathDamage: 65, deathRadius: 1.9 });
        sapper.addComponent(sapperVol);
        world.refreshEntity(sapper);

        const enemy = addInfantry(world, "rifle", 4, 5, "factionA", 200);
        sapper.getComponent(HealthComponent).takeDamage(75);
        detonateVolatile(world, sapper, TILE);
        const hpAfterCombatDet = enemy.getComponent(HealthComponent).currentHealth;
        expect(hpAfterCombatDet).toBeLessThan(200);
        expect(sapperVol.detonated).toBe(true);

        // UnitDeathSystem runs after CombatSystem / ProjectileSystem and must NOT double-detonate.
        world.update(0.1);
        expect(enemy.getComponent(HealthComponent).currentHealth).toBe(hpAfterCombatDet);
    });

    test("Alpine Hazmat Trooper resists Cherenkovite dust while unsealed rifle takes damage", () => {
        const world = new World();
        world.addSystem(new CrystalHazardSystem(world, { tileSize: TILE, unitDefs: UNITS }));

        for (let x = 2; x <= 6; x++) {
            const node = world.createEntity();
            node.addComponent(new TransformComponent((x + 0.5) * TILE, 5.5 * TILE));
            node.addComponent(new ResourceNodeComponent("crystal", 200, 25, { variant: "green", rich: false }));
            world.refreshEntity(node);
        }

        const hazmat = addInfantry(world, "hazmat-trooper", 1, 5, "factionC", 90);
        const rifle = addInfantry(world, "rifle", 1, 5, "factionA", 90);
        world.update(0.1); // seed last tile

        hazmat.getComponent(TransformComponent).x = 5.5 * TILE;
        rifle.getComponent(TransformComponent).x = 5.5 * TILE;
        world.update(0.1);

        expect(hazmat.getComponent(HealthComponent).currentHealth).toBe(90);
        expect(rifle.getComponent(HealthComponent).currentHealth).toBeLessThan(90);
        expect(hazmat.getComponent(UnitComponent).inCrystalHazard).toBe(true);
    });

    test("chem-sprayer-lance deals 0 damage to closed vehicles, kills garrisoned infantry, seeds ground mist, and queues organic blooms unless scorched", () => {
        const world = new World();
        world.simTimeMs = 1000;
        const blooms = [];
        const residue = new ChemicalResidueSystem(world, {
            tileSize: TILE,
            unitDefs: UNITS,
            onOrganicSprayKill: (entry) => blooms.push(entry)
        });
        world.addSystem(residue);

        const hazmat = addInfantry(world, "hazmat-trooper", 4, 4, "factionC", 90);
        const lance = WEAPONS.get("chem-sprayer-lance");
        expect(damageAgainst(lance, "light")).toBe(0);
        expect(damageAgainst(lance, "heavy")).toBe(0);
        expect(damageAgainst(lance, "none")).toBeGreaterThan(0);

        const tank = addVehicle(world, "line-tank", 5, 4, "factionA", "heavy", 400);
        const victim = addInfantry(world, "rifle", 5, 4, "factionA", 15);
        victim.getComponent(HealthComponent).takeDamage(15);

        const bunker = world.createEntity();
        bunker.addComponent(new TransformComponent(6.5 * TILE, 4.5 * TILE));
        bunker.addComponent(new BuildingComponent("pillbox", "factionA", TILE, TILE));
        bunker.addComponent(new HealthComponent(300, "concrete"));
        const garrison = addInfantry(world, "rifle", 6, 4, "factionA", 20);
        garrison.active = false;
        const transport = new TransportComponent({ capacity: 4 });
        transport.passengerIds.push(garrison.id);
        bunker.addComponent(transport);
        world.refreshEntity(bunker);

        residue.handleImpact({
            x: 5.5 * TILE,
            y: 4.5 * TILE,
            weapon: { ...lance, id: "chem-sprayer-lance" },
            attacker: hazmat,
            attackerSide: "factionC",
            hits: [
                { target: tank, damage: damageAgainst(lance, "heavy"), killed: false },
                { target: victim, damage: 15, killed: true },
                { target: bunker, damage: damageAgainst(lance, "concrete"), killed: false }
            ]
        });

        expect(tank.getComponent(HealthComponent).currentHealth).toBe(400);
        expect(garrison.getComponent(HealthComponent).isDead).toBe(true);
        expect(residue.getWetSeed(5, 4)).not.toBeNull();
        expect(blooms).toHaveLength(2);
        expect(residue.pendingOrganicBlooms).toHaveLength(2);

        // Scorched tile from UN flamethrower blocks both ground wet seed and organic bloom.
        residue.burnCrystalArea(10.5 * TILE, 4.5 * TILE, 1.0, 90);
        const scorchedVictim = addInfantry(world, "rifle", 10, 4, "factionA", 15);
        scorchedVictim.getComponent(HealthComponent).takeDamage(15);
        residue.handleImpact({
            x: 10.5 * TILE,
            y: 4.5 * TILE,
            weapon: { ...lance, id: "chem-sprayer-lance" },
            attacker: hazmat,
            attackerSide: "factionC",
            hits: [{ target: scorchedVictim, damage: 15, killed: true }]
        });
        expect(residue.getWetSeed(10, 4)).toBeNull();
        expect(blooms).toHaveLength(2);
    });
});
