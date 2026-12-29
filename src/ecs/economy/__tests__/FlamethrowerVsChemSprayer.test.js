/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { World } from "../../World.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { AnimalComponent, FarmComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { TransportComponent } from "../../transport/UnitTransportSystem.js";
import { ProjectileSystem } from "../../combat/ProjectileSystem.js";
import { UnitDeathSystem } from "../../combat/UnitDeathSystem.js";
import {
    CLOSED_VEHICLE_ARMOURS,
    hitOn,
    isChemicalSprayerWeapon,
    isFlameStreamWeapon
} from "../../combat/targeting.js";
import { ChemicalResidueSystem } from "../ChemicalResidueSystem.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TileMap } from "../../../map/TileMap.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { resolveWarheads } from "../../combat/damage.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import {
    captureFastCheckpoint,
    deserializeMatch,
    materializeCheckpoint,
    serializeMatch
} from "../../../core/SaveLoad.js";

const TILE = DEFAULT_TILE_SIZE;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));

const UNITS = normalizeDefinitions(readData("units"));
const WEAPONS = resolveWarheads(normalizeDefinitions(readData("weapons")), normalizeDefinitions(readData("warheads")));
const RULES = readData("rules");

function makeSetup({ width = 16, height = 16, sprayerRules = null, match = null } = {}) {
    const world = new World();
    world.simTimeMs = 1000;
    const tileMap = new TileMap({ width, height, tileSize: TILE });
    const proj = new ProjectileSystem(world, { tileMap, tileSize: TILE, friendlyFire: true });
    const death = new UnitDeathSystem(world, { unitDefs: UNITS });
    const blooms = [];
    const burnoffs = [];
    const treesBurned = [];
    const residue = new ChemicalResidueSystem(world, {
        tileMap,
        tileSize: TILE,
        unitDefs: UNITS,
        sprayerRules: sprayerRules ?? RULES.cherenkoviteSprayer,
        match,
        projectileSystem: proj,
        onBloomEffect: (e) => blooms.push(e),
        onBurnoffEffect: (e) => burnoffs.push(e),
        onTreeBurn: (e) => treesBurned.push(e)
    });
    world.addSystem(proj);
    world.addSystem(death);
    world.addSystem(residue);
    return { world, tileMap, proj, death, residue, blooms, burnoffs, treesBurned };
}

function addUnit(world, unitType, tx, ty, { faction = "factionA", armour = "none", hp = 100, unitClass = "infantry", openTop = false, isProne = false, crystalImmune = false } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(hp, armour));
    const u = new UnitComponent(unitType, faction, 100);
    u.unitClass = unitClass;
    if (openTop) u.openTop = true;
    if (isProne) u.isProne = true;
    if (crystalImmune) u.crystalImmune = true;
    e.addComponent(u);
    const mv = new MovementComponent();
    mv.movementClass = unitClass === "infantry" ? "infantry" : "tracked";
    e.addComponent(mv);
    world.refreshEntity(e);
    return e;
}

describe("AB33: UN flamethrowers vs Geneva Cherenkovite chemical sprayers", () => {
    test("chemical sprayers deal 0 damage to every closed vehicle class and sealed hazmat unit, full damage to infantry and open-top crews", () => {
        const { world } = makeSetup();
        const lance = { ...WEAPONS.get("chem-sprayer-lance"), id: "chem-sprayer-lance" };
        const jet = { ...WEAPONS.get("chem-sprayer-jet"), id: "chem-sprayer-jet" };
        expect(isChemicalSprayerWeapon(lance)).toBe(true);
        expect(isChemicalSprayerWeapon(jet)).toBe(true);

        const combat = new CombatComponent(lance.damage, 200, 1);
        combat.weapon = lance;
        combat.canAttackGround = true;
        combat.canAttackAir = true;

        for (const armour of CLOSED_VEHICLE_ARMOURS) {
            const closedTarget = addUnit(world, "line-tank", 5, 5, { armour, unitClass: armour === "aircraft" ? "air" : "vehicle", hp: 300 });
            expect(hitOn(combat, closedTarget)).toBe(0);
        }

        const hazmat = addUnit(world, "hazmat-trooper", 5, 5, { faction: "factionC", armour: "none", hp: 110 });
        expect(hitOn(combat, hazmat)).toBe(0);

        const seeder = addUnit(world, "bio-crystal-seeder", 5, 5, { faction: "factionC", armour: "none", hp: 110 });
        expect(hitOn(combat, seeder)).toBe(0);

        const customImmune = addUnit(world, "rifle", 5, 5, { faction: "factionC", armour: "none", hp: 100, crystalImmune: true });
        expect(hitOn(combat, customImmune)).toBe(0);

        const rifle = addUnit(world, "rifle", 5, 5, { faction: "factionA", armour: "none", hp: 100 });
        expect(hitOn(combat, rifle)).toBeGreaterThan(0);

        const proneRifle = addUnit(world, "rifle", 5, 5, { faction: "factionA", armour: "none", hp: 100, isProne: true });
        expect(hitOn(combat, proneRifle)).toBe(hitOn(combat, rifle));

        const openTopVehicle = addUnit(world, "pickup-truck", 6, 5, { faction: "factionB", armour: "light", unitClass: "vehicle", openTop: true, hp: 150 });
        expect(hitOn(combat, openTopVehicle)).toBe(hitOn(combat, rifle));
    });

    test("organic deaths from spray (soldier, animal, tree, crop, garrison) bloom regrowing crystal in 2-4 s and town spraying lowers trust", () => {
        const match = {
            neutralTowns: [{
                id: "town-1",
                name: "Millbridge",
                x: 6,
                y: 6,
                radius: 6,
                trust: { factionC: 50 }
            }]
        };
        const { world, tileMap, residue, blooms } = makeSetup({ match });
        tileMap.setTerrain(7, 6, TERRAIN.TREES);

        const farm = world.createEntity();
        farm.addComponent(new TransformComponent(5.5 * TILE, 7.5 * TILE));
        const farmComp = new FarmComponent(5, 7, 1, 1);
        farmComp.state.fields = [{ x: 6, y: 7 }];
        farm.addComponent(farmComp);
        world.refreshEntity(farm);

        const shooter = addUnit(world, "hazmat-trooper", 4, 6, { faction: "factionC", armour: "none", hp: 110 });
        const victim = addUnit(world, "rifle", 6, 6, { faction: "factionA", armour: "none", hp: 20 });
        victim.getComponent(HealthComponent).takeDamage(20);

        const deer = world.createEntity();
        deer.addComponent(new TransformComponent(5.5 * TILE, 6.5 * TILE));
        deer.addComponent(new HealthComponent(20, "none"));
        deer.addComponent(new AnimalComponent("deer"));
        deer.getComponent(HealthComponent).takeDamage(20);
        world.refreshEntity(deer);

        const bunker = world.createEntity();
        bunker.addComponent(new TransformComponent(6.5 * TILE, 5.5 * TILE));
        bunker.addComponent(new BuildingComponent("pillbox", "factionA", TILE, TILE));
        bunker.addComponent(new HealthComponent(200, "concrete"));
        const garrison = addUnit(world, "rifle", 6, 5, { faction: "factionA", armour: "none", hp: 10 });
        garrison.active = false;
        const transport = new TransportComponent({ capacity: 4 });
        transport.passengerIds.push(garrison.id);
        bunker.addComponent(transport);
        world.refreshEntity(bunker);

        const jet = { ...WEAPONS.get("chem-sprayer-jet"), id: "chem-sprayer-jet" };
        residue.handleImpact({
            x: 6.5 * TILE,
            y: 6.5 * TILE,
            weapon: jet,
            attacker: shooter,
            attackerSide: "factionC",
            hits: [
                { target: victim, damage: 20, killed: true },
                { target: deer, damage: 20, killed: true },
                { target: bunker, damage: 0, killed: false }
            ]
        });

        // Town trust dropped immediately on spraying in neutral town.
        expect(match.neutralTowns[0].trust.factionC).toBeLessThan(50);
        // Tree cleared to ground and queued for fast bloom.
        expect(tileMap.getTerrain(7, 6)).toBe(TERRAIN.GROUND);
        expect(garrison.getComponent(HealthComponent).isDead).toBe(true);
        expect(residue.pendingOrganicBlooms.length).toBeGreaterThanOrEqual(4);

        // Before 2 s nothing blooms yet.
        world.simTimeMs += 1500;
        world.update(0.1);
        expect(blooms).toHaveLength(0);

        // By 3.5 s (inside 2-4 s window), organic blooms mature into live regrowing crystal nodes.
        world.simTimeMs += 2000;
        world.update(0.1);
        expect(blooms.length).toBeGreaterThanOrEqual(4);
        const nodes = world.getEntitiesWith(ResourceNodeComponent).filter((e) => e.active);
        expect(nodes.length).toBeGreaterThanOrEqual(4);
        for (const n of nodes) {
            const rc = n.getComponent(ResourceNodeComponent);
            expect(rc.resourceType).toBe("crystal");
            expect(rc.regrows).toBe(true);
            expect(rc.harvest(10)).toBe(10);
        }
    });

    test("coated infantry killed by another weapon within 6 s triggers delayed fast organic bloom (deduped)", () => {
        const { world, proj, residue, blooms } = makeSetup();
        const shooter = addUnit(world, "hazmat-trooper", 4, 4, { faction: "factionC", armour: "none", hp: 110 });
        const rifle = addUnit(world, "rifle", 5, 4, { faction: "factionA", armour: "none", hp: 100 });
        const lance = { ...WEAPONS.get("chem-sprayer-lance"), id: "chem-sprayer-lance" };

        // Hit via ProjectileSystem._resolveImpact to coat the soldier.
        proj._resolveImpact({
            id: 1,
            type: "ballistic",
            x: 5.5 * TILE,
            y: 4.5 * TILE,
            attacker: shooter,
            attackerId: shooter.id,
            attackerSide: "factionC",
            weapon: lance,
            damage: lance.damage,
            damageType: "chem",
            canAttackGround: true,
            canAttackAir: false
        }, rifle);

        const hp = rifle.getComponent(HealthComponent);
        expect(hp.chemSprayCoatedUntilMs).toBeGreaterThan(world.simTimeMs);
        expect(hp.isDead).toBe(false);

        // Finished off by a normal non-chemical hit 1 s later.
        world.simTimeMs += 1000;
        hp.takeDamage(hp.currentHealth, "bullet");
        world.update(0.1);
        expect(residue.pendingOrganicBlooms).toHaveLength(1);

        // Duplicate call for same entity is ignored.
        residue.notifyCoatedOrganicDeath(rifle, 5.5 * TILE, 4.5 * TILE);
        expect(residue.pendingOrganicBlooms).toHaveLength(1);

        world.simTimeMs += 3100;
        world.update(0.1);
        expect(blooms).toHaveLength(1);
        expect(blooms[0].kind).toBe("organic-bloom");
    });

    test("slow ground crystal seeding takes 30-45 s, blocks invalid terrains/footprints, and obeys coverage cap", () => {
        const { world, tileMap, residue, blooms } = makeSetup({ width: 10, height: 10 });
        tileMap.setTerrain(1, 1, TERRAIN.WATER);
        tileMap.setTerrain(2, 1, TERRAIN.ROAD);
        tileMap.setTerrain(3, 1, TERRAIN.CLIFF);
        tileMap.setTerrain(4, 1, TERRAIN.BRIDGE);

        const building = world.createEntity();
        building.addComponent(new TransformComponent(5.5 * TILE, 1.5 * TILE));
        building.addComponent(new BuildingComponent("barracks", "factionA", TILE, TILE));
        building.addComponent(new HealthComponent(500, "concrete"));
        world.refreshEntity(building);

        expect(residue.canSeedGroundAt(1, 1)).toBe(false);
        expect(residue.canSeedGroundAt(2, 1)).toBe(false);
        expect(residue.canSeedGroundAt(3, 1)).toBe(false);
        expect(residue.canSeedGroundAt(4, 1)).toBe(false);
        expect(residue.canSeedGroundAt(5, 1)).toBe(false);
        expect(residue.canSeedGroundAt(6, 6)).toBe(true);

        const seeded = residue.seedCatalystMistArea(6.5 * TILE, 6.5 * TILE, 0.5, { attackerSide: "factionC" });
        expect(seeded).toEqual([{ tx: 6, ty: 6 }]);
        expect(residue.getGroundSeedStage(6, 6)).toBe(1);

        // Progress through wet seed stages 2 and 3 without prematurely blooming.
        world.simTimeMs += 15000;
        world.update(0.1);
        expect(residue.getGroundSeedStage(6, 6)).toBe(2);
        expect(blooms).toHaveLength(0);

        world.simTimeMs += 15000;
        world.update(0.1);
        expect(residue.getGroundSeedStage(6, 6)).toBe(3);
        expect(blooms).toHaveLength(0);

        // After full 36 s ground seed timer, crystal node spawns.
        world.simTimeMs += 7000;
        world.update(0.1);
        expect(blooms).toHaveLength(1);
        expect(blooms[0].kind).toBe("ground-seed");
        expect(tileMap.getTerrain(6, 6)).toBe(TERRAIN.CRYSTAL);

        // Coverage cap blocks additional seeding once maxMapCoverageShare is reached.
        residue.sprayerRules.maxMapCoverageShare = 0.01; // floor(100 * 0.01) = 1
        expect(residue.isAtCrystalCoverageCap()).toBe(true);
        expect(residue.canSeedGroundAt(7, 7)).toBe(false);
    });

    test("UN flamethrowers bypass wall splash block & prone reduction, clear garrisons, burn trees, ignite buildings, and sterilise wet seeds/blooms for 90 s", () => {
        const { world, tileMap, proj, residue, burnoffs, treesBurned } = makeSetup();
        const ignited = [];
        world.buildingFireSystem = {
            handleWeaponHit(target, shot) {
                ignited.push({ id: target.id, weapon: shot.weapon?.id });
                return true;
            }
        };

        const flame = { ...WEAPONS.get("flamethrower"), id: "flamethrower" };
        const bullet = { ...WEAPONS.get("rifle"), id: "rifle" };
        expect(isFlameStreamWeapon(flame)).toBe(true);
        expect(isFlameStreamWeapon(bullet)).toBe(false);

        const proneTarget = addUnit(world, "rifle", 6, 6, { faction: "factionC", armour: "none", hp: 100, isProne: true });
        const standTarget = addUnit(world, "rifle", 6, 6, { faction: "factionC", armour: "none", hp: 100, isProne: false });
        const flameCombat = new CombatComponent(flame.damage, 200, 1);
        flameCombat.weapon = flame;
        flameCombat.canAttackGround = true;
        const bulletCombat = new CombatComponent(bullet.damage, 200, 1);
        bulletCombat.weapon = bullet;
        bulletCombat.canAttackGround = true;
        expect(hitOn(flameCombat, proneTarget)).toBe(hitOn(flameCombat, standTarget));
        expect(hitOn(bulletCombat, proneTarget)).toBeLessThan(hitOn(bulletCombat, standTarget));

        const burner = addUnit(world, "crystal-burner", 5, 6, { faction: "factionA", armour: "none", hp: 120 });
        tileMap.setTerrain(7, 6, TERRAIN.TREES);
        residue.addWetSeed(6, 6, { plantedAtMs: world.simTimeMs, seedReadyAtMs: world.simTimeMs + 36000 });
        residue.notifyCoatedOrganicDeath(null, 6.5 * TILE, 6.5 * TILE, 3000);

        const bunker = world.createEntity();
        bunker.addComponent(new TransformComponent(6.5 * TILE, 6.5 * TILE));
        bunker.addComponent(new BuildingComponent("pillbox", "factionC", TILE, TILE));
        bunker.addComponent(new HealthComponent(300, "concrete"));
        const garrison = addUnit(world, "alpine-guard", 6, 6, { faction: "factionC", armour: "none", hp: 15 });
        garrison.active = false;
        const transport = new TransportComponent({ capacity: 4 });
        transport.passengerIds.push(garrison.id);
        bunker.addComponent(transport);
        world.refreshEntity(bunker);

        // Even with blockedBy: "wall", flame stream splashes past the wall, burns trees & wet seeds, clears garrison and triggers C20 fire hook.
        proj._resolveImpact({
            id: 2,
            type: "ballistic",
            blockedBy: "wall",
            x: 6.5 * TILE,
            y: 6.5 * TILE,
            attacker: burner,
            attackerId: burner.id,
            attackerSide: "factionA",
            weapon: flame,
            damage: flame.damage,
            damageType: "fire",
            canAttackGround: true,
            canAttackAir: false
        }, null);

        expect(ignited.some((i) => i.id === bunker.id)).toBe(true);
        expect(garrison.getComponent(HealthComponent).isDead).toBe(true);
        expect(residue.getWetSeed(6, 6)).toBeNull();
        expect(residue.pendingOrganicBlooms).toHaveLength(0);
        expect(residue.isTileScorched(6, 6)).toBe(true);
        expect(tileMap.getTerrain(7, 6)).toBe(TERRAIN.EARTH);
        expect(treesBurned).toEqual([{ tx: 7, ty: 6 }]);
        expect(burnoffs).toHaveLength(1);
    });

    test("Foam Tender wash-off removes unhardened wet seeds and pending blooms without scorching or harming live crystal", () => {
        const { world, residue } = makeSetup();
        residue.spawnRegrowingCrystal(5, 5, 100);
        residue.addWetSeed(6, 5, { plantedAtMs: world.simTimeMs, seedReadyAtMs: world.simTimeMs + 36000 });
        residue.notifyCoatedOrganicDeath(null, 6.5 * TILE, 5.5 * TILE, 3000);

        const res = residue.washResidueArea(6.5 * TILE, 5.5 * TILE, 2.2);
        expect(res.washedTiles).toEqual([{ tx: 6, ty: 5 }]);
        expect(res.washedBlooms).toBe(1);
        expect(residue.getWetSeed(6, 5)).toBeNull();
        expect(residue.pendingOrganicBlooms).toHaveLength(0);
        expect(residue.isTileScorched(6, 5)).toBe(false);
        expect(residue.countLiveCrystalTiles()).toBe(1);
    });

    test("SaveLoad, fast checkpoint and hashSimState preserve wet seeds, scorch locks and organic bloom queues identically", () => {
        const a = makeSetup();
        a.residue.addWetSeed(3, 4, { plantedAtMs: 1000, seedReadyAtMs: 37000, amount: 80 });
        a.residue.notifyCoatedOrganicDeath(null, 5.5 * TILE, 5.5 * TILE, 3000);
        a.residue.burnCrystalArea(8.5 * TILE, 8.5 * TILE, 0.5, 90);

        const hashBefore = hashSimState(a.world);
        const savedJson = serializeMatch({ world: a.world, tileMap: a.tileMap, era: "classic" });
        const fastJson = materializeCheckpoint(captureFastCheckpoint({ world: a.world, tileMap: a.tileMap, era: "classic" }));

        // Advance world A first (Entity.nextId is global, so each restored world must step sequentially).
        a.world.simTimeMs += 3500;
        a.world.update(0.1);
        a.world.simTimeMs += 34000;
        a.world.update(0.1);
        const hashAfterA = hashSimState(a.world);
        expect(a.residue.countLiveCrystalTiles()).toBe(2);

        const b = makeSetup();
        deserializeMatch(savedJson, { world: b.world });
        expect(hashSimState(b.world)).toBe(hashBefore);
        b.world.simTimeMs += 3500;
        b.world.update(0.1);
        b.world.simTimeMs += 34000;
        b.world.update(0.1);
        expect(hashSimState(b.world)).toBe(hashAfterA);
        expect(b.residue.countLiveCrystalTiles()).toBe(2);

        const c = makeSetup();
        deserializeMatch(fastJson, { world: c.world });
        expect(hashSimState(c.world)).toBe(hashBefore);
        c.world.simTimeMs += 3500;
        c.world.update(0.1);
        c.world.simTimeMs += 34000;
        c.world.update(0.1);
        expect(hashSimState(c.world)).toBe(hashAfterA);
        expect(c.residue.countLiveCrystalTiles()).toBe(2);
    });
});
