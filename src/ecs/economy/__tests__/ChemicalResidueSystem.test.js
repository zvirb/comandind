/**
 * @jest-environment node
 */
import { World } from "../../World.js";
import { HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { ResourceNodeComponent } from "../../ResourceComponents.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { CrystalHazardSystem, DEFAULT_CRYSTAL_HAZARD_RULES } from "../CrystalHazardSystem.js";
import {
    ChemicalResidueSystem,
    DEFAULT_CHEMICAL_RESIDUE_RULES
} from "../ChemicalResidueSystem.js";

const TILE = 48;

function makeWorld() {
    const world = new World();
    world.simTimeMs = 0;
    const tileMap = new TileMap({ width: 12, height: 12, tileSize: TILE });
    tileMap.setTerrain(1, 1, TERRAIN.WATER);
    return { world, tileMap };
}

function addInfantry(world, unitType, tx, ty, faction = "factionA", hp = 100) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    entity.addComponent(new HealthComponent(hp, "none"));
    const unit = new UnitComponent(unitType, faction, 100);
    unit.unitClass = "infantry";
    entity.addComponent(unit);
    const mv = new MovementComponent();
    mv.movementClass = "infantry";
    entity.addComponent(mv);
    world.refreshEntity(entity);
    return { entity, hp: entity.getComponent(HealthComponent), unit, pos: entity.getComponent(TransformComponent) };
}

describe("AB10 chemical mortar residue and UN flamethrower crystal burning", () => {
    test("chemical-mortar-shell leaves harvestable crystal residue that hurts crossing infantry", () => {
        const { world, tileMap } = makeWorld();
        const hazard = new CrystalHazardSystem(world, { tileSize: TILE });
        const residue = new ChemicalResidueSystem(world, { tileMap, tileSize: TILE });
        world.addSystem(hazard);
        world.addSystem(residue);

        // Water tile refuses residue deposition.
        residue.handleImpact({ weapon: { id: "chemical-mortar-shell" }, x: 1.5 * TILE, y: 1.5 * TILE });
        expect(world.getEntitiesWith(ResourceNodeComponent)).toHaveLength(0);

        // Passable ground spawns a harvestable green crystal residue patch.
        residue.handleImpact({ weapon: { id: "chemical-mortar-shell" }, x: 4.5 * TILE, y: 4.5 * TILE });
        const nodes = world.getEntitiesWith(ResourceNodeComponent);
        expect(nodes).toHaveLength(1);
        const node = nodes[0].getComponent(ResourceNodeComponent);
        expect(node.resourceType).toBe("crystal");
        expect(node.currentAmount).toBe(DEFAULT_CHEMICAL_RESIDUE_RULES.mortarResidueAmount);
        expect(node.ephemeralResidue).toBe(true);

        // Second shell tops up the existing residue node.
        residue.handleImpact({ weapon: { id: "chemical-mortar-shell" }, x: 4.5 * TILE, y: 4.5 * TILE });
        expect(node.currentAmount).toBe(
            DEFAULT_CHEMICAL_RESIDUE_RULES.mortarResidueAmount + DEFAULT_CHEMICAL_RESIDUE_RULES.mortarTopUpAmount
        );

        // Crossing unprotected infantry take CrystalHazardSystem toxin damage.
        const soldier = addInfantry(world, "rifle", 3, 4);
        world.update(0.1);
        soldier.pos.x = 4.5 * TILE;
        world.update(0.1);
        expect(soldier.hp.currentHealth).toBe(100 - DEFAULT_CRYSTAL_HAZARD_RULES.damagePerTile);
        expect(soldier.unit.inCrystalHazard).toBe(true);

        // Harvesters can harvest the residue patch.
        expect(node.harvest(25)).toBe(25);
    });

    test("UN flamethrower and flame tank burn back mortar residue, wet seed residue and live crystal, then scorch for 90 s", () => {
        const { world, tileMap } = makeWorld();
        const cleared = [];
        const depleted = [];
        const fakeProj = {
            listeners: [],
            addImpactListener(fn) { this.listeners.push(fn); },
            removeImpactListener(fn) { this.listeners = this.listeners.filter((f) => f !== fn); }
        };
        const residue = new ChemicalResidueSystem(world, {
            tileMap,
            tileSize: TILE,
            projectileSystem: fakeProj,
            onClearCrystal: (pos) => cleared.push(pos),
            onDepletedChange: (pos, d) => depleted.push({ pos, d })
        });
        world.addSystem(residue);

        // Place mortar patch, wet seed residue, and a live crystal node.
        residue.depositMortarResidue(5.5 * TILE, 5.5 * TILE);
        expect(residue.addWetSeed(6, 5, { seededBy: "hazmat-trooper" })).toBe(true);
        const liveCrystal = world.createEntity();
        liveCrystal.addComponent(new TransformComponent(5.5 * TILE, 6.5 * TILE));
        const liveNode = new ResourceNodeComponent("crystal", 150, 25, { variant: "green", rich: false });
        liveCrystal.addComponent(liveNode);
        world.refreshEntity(liveCrystal);

        // Fire infantry flamethrower at (5.5, 5.5): clears mortar patch and wet seed, burns 90 from crystal.
        for (const fn of fakeProj.listeners) {
            fn({ weapon: { id: "flamethrower" }, x: 5.5 * TILE, y: 5.5 * TILE });
        }
        expect(residue.getWetSeed(6, 5)).toBeNull();
        expect(cleared).toHaveLength(1);
        expect(liveNode.currentAmount).toBe(60); // 150 - 90
        expect(residue.isTileScorched(5, 5)).toBe(true);

        // Scorched tiles reject both mortar residue and wet seed residue during the 90 s window.
        expect(residue.depositMortarResidue(5.5 * TILE, 5.5 * TILE)).toBeNull();
        expect(residue.addWetSeed(5, 5, { seededBy: "hazmat-trooper" })).toBe(false);

        // Flame tank burns off the remaining 60 from the live crystal node.
        for (const fn of fakeProj.listeners) {
            fn({ weapon: { id: "tank-flamethrower" }, x: 5.5 * TILE, y: 6.5 * TILE });
        }
        expect(liveNode.depleted).toBe(true);
        expect(depleted).toHaveLength(1);

        // After 90 s scorched lock expires, residue can be deposited again.
        world.simTimeMs += DEFAULT_CHEMICAL_RESIDUE_RULES.scorchDurationMs;
        world.update(1);
        expect(residue.isTileScorched(5, 5)).toBe(false);
        expect(residue.depositMortarResidue(5.5 * TILE, 5.5 * TILE)).not.toBeNull();
    });
});
