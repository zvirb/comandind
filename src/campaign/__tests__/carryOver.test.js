/** @jest-environment node */

import fs from "node:fs";
import path from "node:path";
import { World } from "../../ecs/World.js";
import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../ecs/Component.js";
import { AnimalComponent, FarmComponent, HarvesterComponent, ResourceNodeComponent } from "../../ecs/ResourceComponents.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { LinePostComponent } from "../../ecs/economy/NetworkLines.js";
import {
    BUILDING_DAMAGE_STATES,
    BuildingDamageSystem,
    RubbleComponent
} from "../../ecs/combat/BuildingDamageSystem.js";
import { EmotionComponent } from "../../ecs/emotion/EmotionComponent.js";
import { setEntityVeterancyRank } from "../../ecs/combat/veterancy.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TileMap } from "../../map/TileMap.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { CommandSystem } from "../../core/CommandSystem.js";
import { FORMAT_ERROR_CODES } from "../../core/formatEnvelope.js";
import { createMatchState, addFactionResource } from "../../game/matchState.js";
import { basesOf } from "../../game/baseStocks.js";
import {
    applyCampaignCarryOver,
    captureCampaignCarryOver,
    computeCarriedStockpile,
    decodeExploredMask,
    deserializeCampaignCarryOver,
    encodeExploredMask,
    resolveCarryOverRules,
    serializeCampaignCarryOver
} from "../index.js";

const RULES = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/rules.json"), "utf8")
);
const TILE = DEFAULT_TILE_SIZE;

function makeBuilding(world, {
    type,
    owner,
    faction = owner,
    tx,
    ty,
    w = 1,
    h = 1,
    maxHealth = 1000,
    currentHealth = maxHealth,
    isHeadquarters = false,
    isDropoff = false,
    isWall = false,
    formerFaction = null,
    rallyPoint = null,
    selling = false,
    constructing = false,
    farmTier = 0,
    farmRipe = 0
}) {
    const entity = world.createEntity();
    const cx = (tx + w / 2) * TILE;
    const cy = (ty + h / 2) * TILE;
    entity.addComponent(new TransformComponent(cx, cy));
    const health = new HealthComponent(maxHealth, isWall ? "concrete" : "heavy");
    health.currentHealth = currentHealth;
    entity.addComponent(health);
    const b = new BuildingComponent(type, faction, 100, owner);
    b.footprintWidth = w * TILE;
    b.footprintHeight = h * TILE;
    b.isHeadquarters = isHeadquarters;
    b.isDropoff = isDropoff;
    b.isWall = isWall;
    b.formerFaction = formerFaction;
    b.selling = selling;
    b.constructing = constructing;
    entity.addComponent(b);
    entity.addComponent(new SelectableComponent(5));
    const cmd = new CommandComponent();
    if (rallyPoint) cmd.rallyPoint = { ...rallyPoint };
    entity.addComponent(cmd);
    if (farmTier > 0) {
        const farm = new FarmComponent(tx, ty, w, h);
        farm.state.tier = farmTier;
        farm.ripe = farmRipe;
        entity.addComponent(farm);
    }
    world.refreshEntity(entity);
    return entity;
}

function makeUnit(world, {
    type,
    owner,
    faction = owner,
    tx,
    ty,
    cost = 500,
    maxHealth = 400,
    rank = 0,
    loyalty = null,
    healthRatio = 1,
    withCombat = true
}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    entity.addComponent(new VelocityComponent(0, 0, 60));
    entity.addComponent(new HealthComponent(maxHealth, "heavy"));
    const u = new UnitComponent(type, faction, cost, owner);
    u.playerControlled = owner === "factionA";
    u.unitClass = type.includes("infantry") || type.includes("rifle") ? "infantry" : "vehicle";
    entity.addComponent(u);
    const m = new MovementComponent();
    m.movementClass = u.unitClass === "infantry" ? "infantry" : "tracked";
    m.navWidth = 1;
    m.speed = 60;
    entity.addComponent(m);
    entity.addComponent(new SelectableComponent(10));
    entity.addComponent(new CommandComponent());
    const em = new EmotionComponent({ unitId: entity.id, simTimeMs: world.simTimeMs });
    if (loyalty !== null) em.loyalty = loyalty;
    entity.addComponent(em);
    if (withCombat) {
        entity.addComponent(new CombatComponent(30, 5 * TILE, 1, { targets: ["ground"] }));
        entity.addComponent(new AIComponent("guard"));
    }
    if (rank > 0) {
        setEntityVeterancyRank(entity, rank, RULES.veterancy);
        const h = entity.getComponent(HealthComponent);
        h.currentHealth = Math.max(1, Math.round(h.maxHealth * healthRatio));
    } else {
        entity.getComponent(HealthComponent).currentHealth = Math.max(1, Math.round(maxHealth * healthRatio));
    }
    world.refreshEntity(entity);
    return entity;
}

describe("Campaign carry-over (CM01 / Q58)", () => {
    test("reads 25% share and 200 cap directly from public/assets/data/rules.json", () => {
        const cfg = resolveCarryOverRules(RULES);
        expect(cfg.stockpileShare).toBe(0.25);
        expect(cfg.stockpileCap).toBe(200);

        const pool = computeCarriedStockpile({
            steel: 160,
            concrete: 1200,
            food: 95,
            crystal: 0,
            diesel: 800
        }, RULES);
        expect(pool.steel).toBe(40);
        expect(pool.concrete).toBe(200);
        expect(pool.food).toBe(23);
        expect(pool.crystal).toBe(0);
        expect(pool.diesel).toBe(200);
    });

    test("round-trips binary explored masks losslessly via RLE encoding", () => {
        const src = new Uint8Array(64 * 64);
        src.fill(1, 0, 17);
        src.fill(1, 200, 355);
        src[4095] = 1;
        const encoded = encodeExploredMask(src);
        expect(encoded.encoding).toBe("rle");
        expect(encoded.runs.length).toBeLessThan(20);
        const decoded = decodeExploredMask(encoded, src.length);
        expect(Array.from(decoded)).toEqual(Array.from(src));
    });

    test("win -> save -> load -> start next mission preserves base, ground, explored map, veterans, and capped stockpile while resetting timers/orders/production", () => {
        const map = new TileMap({ width: 64, height: 64, tileSize: TILE, biome: "temperate" });
        map.setTerrain(20, 20, TERRAIN.CRYSTAL);
        map.setTerrain(21, 20, TERRAIN.CRYSTAL);
        map.ground.setBurnt(15, 15, 180);
        map.ground.setShelled(16, 17, 200);

        const world = new World({ seed: 1956 });
        world.tick = 1800;
        world.simTimeMs = 120000;
        const match = createMatchState({
            startingCredits: 1000,
            factions: ["factionA", "factionB"],
            researchedTiers: { factionA: [1, 2], factionB: [1] }
        });
        addFactionResource(match, "factionA", "steel", 160);
        addFactionResource(match, "factionA", "concrete", 1200);
        addFactionResource(match, "factionA", "food", 95);
        addFactionResource(match, "factionA", "diesel", 80);
        match.upgrades = { factionA: ["transport-speed"], factionB: [] };
        match.construction = {
            factionA: { queue: { items: [{ itemId: "barracks", remainingMs: 4000 }] }, ready: ["power"] }
        };
        match.tierResearch = { factionA: { targetTier: 3, remainingMs: 12000 }, factionB: null };

        const cmdSys = new CommandSystem({ defaultPlayerId: "factionA" });
        cmdSys.enqueue("move", { entityIds: [99], x: 40 * TILE, y: 40 * TILE }, { tick: 1801 });

        // Player buildings: HQ, damaged factory with rally point, critical turret, walls, captured building, Tier 2 farm, substations + line post, selling building (omitted)
        const hq = makeBuilding(world, {
            type: "hq",
            owner: "factionA",
            tx: 10,
            ty: 10,
            w: 5,
            h: 5,
            maxHealth: 1000,
            currentHealth: 720,
            isHeadquarters: true,
            isDropoff: true
        });
        const rally = { x: 25 * TILE, y: 16 * TILE };
        const factory = makeBuilding(world, {
            type: "factory",
            owner: "factionA",
            tx: 18,
            ty: 10,
            w: 3,
            h: 3,
            maxHealth: 800,
            currentHealth: 350,
            rallyPoint: rally
        });
        const turret = makeBuilding(world, {
            type: "turret",
            owner: "factionA",
            tx: 24,
            ty: 12,
            w: 1,
            h: 1,
            maxHealth: 300,
            currentHealth: 40
        });
        const wallA = makeBuilding(world, {
            type: "wall",
            owner: "factionA",
            tx: 16,
            ty: 15,
            w: 1,
            h: 1,
            maxHealth: 400,
            currentHealth: 260,
            isWall: true
        });
        const captured = makeBuilding(world, {
            type: "radar",
            owner: "factionA",
            faction: "factionA",
            formerFaction: "factionC",
            tx: 10,
            ty: 18,
            w: 2,
            h: 2,
            maxHealth: 500,
            currentHealth: 410
        });
        const farm = makeBuilding(world, {
            type: "farm",
            owner: "factionA",
            tx: 10,
            ty: 24,
            w: 3,
            h: 3,
            maxHealth: 400,
            currentHealth: 400,
            farmTier: 2,
            farmRipe: 0.65
        });
        const subA = makeBuilding(world, { type: "substation", owner: "factionA", tx: 6, ty: 10, w: 1, h: 1, maxHealth: 200 });
        const subB = makeBuilding(world, { type: "substation", owner: "factionA", tx: 6, ty: 16, w: 1, h: 1, maxHealth: 200 });
        const post = world.createEntity();
        post.addComponent(new TransformComponent(6.5 * TILE, 13.5 * TILE));
        post.addComponent(new HealthComponent(60, "wood"));
        post.addComponent(new BuildingComponent("pylon", "factionA", 10, "factionA"));
        post.addComponent(new LinePostComponent("power-line", subA.id, subB.id, 0, [[6, 13]]));
        world.refreshEntity(post);

        const sellingBld = makeBuilding(world, {
            type: "power",
            owner: "factionA",
            tx: 2,
            ty: 2,
            w: 2,
            h: 2,
            maxHealth: 300,
            selling: true
        });

        // Farm livestock
        const cow = world.createEntity();
        cow.addComponent(new TransformComponent(11 * TILE, 28 * TILE));
        cow.addComponent(new HealthComponent(40));
        cow.addComponent(new AnimalComponent("cattle", { farmId: farm.id, home: { x: 11 * TILE, y: 28 * TILE }, age: 20, seed: 7 }));
        world.refreshEntity(cow);

        // Unpacked Mobile Mine on finite strip-mine seam
        const stripMines = [{
            id: "steel-p0",
            resourceType: "steel",
            finite: true,
            x: 30,
            y: 14,
            width: 4,
            height: 4,
            seamTiles: [{ x: 30, y: 14, pocketId: 1, resourceType: "steel", amount: 55, maxAmount: 110, depleted: false }]
        }];
        const mineEntity = world.createEntity();
        mineEntity.addComponent(new TransformComponent(30.5 * TILE, 14.5 * TILE));
        mineEntity.addComponent(new VelocityComponent(0, 0, 0));
        mineEntity.addComponent(new HealthComponent(450, "heavy"));
        mineEntity.getComponent(HealthComponent).currentHealth = 380;
        const mineUnit = new UnitComponent("mobile-mine", "factionA", 300, "factionA");
        mineUnit.playerControlled = true;
        mineEntity.addComponent(mineUnit);
        mineEntity.addComponent(new MobileMineComponent({
            unitType: "mobile-mine",
            unpacked: true,
            seamTileX: 30,
            seamTileY: 14,
            stripMineId: "steel-p0",
            pocketId: 1,
            resourceType: "steel",
            storedAmount: 34,
            storeCapacity: 60,
            digRate: 3,
            digIntervalMs: 2000
        }));
        world.refreshEntity(mineEntity);

        // Standing enemy building
        const enemyBarracks = makeBuilding(world, {
            type: "barracks",
            owner: "factionB",
            tx: 48,
            ty: 48,
            w: 3,
            h: 3,
            maxHealth: 600,
            currentHealth: 520
        });

        // Depleted and partially harvested resource nodes
        const depletedNode = world.createEntity();
        depletedNode.addComponent(new TransformComponent(20.5 * TILE, 20.5 * TILE));
        const depComp = new ResourceNodeComponent("crystal", 200, 25);
        depComp.addAmount(-200);
        depletedNode.addComponent(depComp);
        world.refreshEntity(depletedNode);

        const partialNode = world.createEntity();
        partialNode.addComponent(new TransformComponent(21.5 * TILE, 20.5 * TILE));
        const partComp = new ResourceNodeComponent("crystal", 200, 25);
        partComp.addAmount(-115);
        partialNode.addComponent(partComp);
        world.refreshEntity(partialNode);

        // Active rubble left from destroyed enemy outpost
        const rubble = world.createEntity();
        rubble.addComponent(new TransformComponent(36.5 * TILE, 36.5 * TILE));
        rubble.addComponent(new RubbleComponent("power", "factionB", 2 * TILE, 2 * TILE, 115000, 20000, "factionB"));
        world.refreshEntity(rubble);

        // Units: two ranked player veterans (far away with active orders), one unranked tank, one unranked harvester, one enemy veteran
        const vetTank = makeUnit(world, {
            type: "main-tank",
            owner: "factionA",
            tx: 44,
            ty: 40,
            cost: 500,
            maxHealth: 500,
            rank: 2,
            loyalty: 740,
            healthRatio: 0.55
        });
        const expectedVetTankHp = vetTank.getComponent(HealthComponent).currentHealth;
        const expectedVetTankMaxHp = vetTank.getComponent(HealthComponent).maxHealth;
        const expectedVetTankLoyalty = vetTank.getComponent(EmotionComponent).loyalty;
        vetTank.getComponent(CommandComponent).issueCommand("move", { x: 60 * TILE, y: 60 * TILE });
        vetTank.getComponent(MovementComponent).setTarget(60 * TILE, 60 * TILE);
        vetTank.getComponent(CombatComponent).target = enemyBarracks;

        makeUnit(world, {
            type: "rifle-infantry",
            owner: "factionA",
            tx: 42,
            ty: 38,
            cost: 100,
            maxHealth: 100,
            rank: 5,
            healthRatio: 1
        });
        makeUnit(world, {
            type: "rookie-tank",
            owner: "factionA",
            tx: 14,
            ty: 16,
            cost: 500,
            maxHealth: 500,
            rank: 0
        });
        const rookieHarvester = makeUnit(world, {
            type: "harvester",
            owner: "factionA",
            tx: 18,
            ty: 20,
            cost: 800,
            maxHealth: 600,
            rank: 0,
            withCombat: false
        });
        rookieHarvester.addComponent(new HarvesterComponent());
        const enemyVet = makeUnit(world, {
            type: "enemy-tank",
            owner: "factionB",
            tx: 50,
            ty: 44,
            cost: 500,
            maxHealth: 500,
            rank: 3
        });

        // VisibilityGrid with scouted distant tile (44, 40)
        const vis = new VisibilityGrid(64, 64, { tileMap: map });
        vis.addSource(vetTank.id, "factionA", 44, 40, 4);
        expect(vis.isTileExplored("factionA", 44, 40)).toBe(true);

        // Win -> capture -> serialize JSON -> deserialize JSON -> start next mission
        const capturedData = captureCampaignCarryOver({
            world,
            match,
            tileMap: map,
            stripMines,
            visibilityGrid: vis,
            playerSide: "factionA",
            playerFaction: "factionA",
            rules: RULES,
            seed: 1956,
            biome: "temperate",
            missionId: "a-m1"
        });
        const json = serializeCampaignCarryOver(capturedData, {
            era: "classic",
            campaign: { chapter: "first-war", mission: 1 }
        });
        const loaded = deserializeCampaignCarryOver(json);

        // Fresh Mission 2 world & systems
        const nextWorld = new World({ seed: 1957 });
        const damageSys = new BuildingDamageSystem(nextWorld);
        nextWorld.addSystem(damageSys);
        const nextMatch = createMatchState({
            startingCredits: 0,
            factions: ["factionA", "factionB"]
        });
        const nextCmdSys = new CommandSystem({ defaultPlayerId: "factionA" });
        const applied = applyCampaignCarryOver({
            carryOver: loaded,
            world: nextWorld,
            match: nextMatch,
            commandSystem: nextCmdSys,
            rules: RULES,
            keepEnemyBuildings: true
        });

        // 1. Buildings preserved at exact positions with exact health, damage state, rally point, farm/mine/wall/captured/line state
        const findBuilding = (id) => nextWorld.getEntityById(id);
        expect(findBuilding(hq.id).getComponent(HealthComponent).currentHealth).toBe(720);
        expect(findBuilding(hq.id).getComponent(BuildingComponent).damageState).toBe(BUILDING_DAMAGE_STATES.INTACT);
        expect(findBuilding(factory.id).getComponent(HealthComponent).currentHealth).toBe(350);
        expect(findBuilding(factory.id).getComponent(BuildingComponent).damageState).toBe(BUILDING_DAMAGE_STATES.DAMAGED);
        expect(findBuilding(factory.id).getComponent(BuildingComponent).smoking).toBe(true);
        expect(findBuilding(factory.id).getComponent(CommandComponent).rallyPoint).toEqual(rally);
        expect(findBuilding(turret.id).getComponent(HealthComponent).currentHealth).toBe(40);
        expect(findBuilding(turret.id).getComponent(BuildingComponent).damageState).toBe(BUILDING_DAMAGE_STATES.CRITICAL);
        expect(findBuilding(turret.id).getComponent(BuildingComponent).burning).toBe(true);
        expect(findBuilding(wallA.id).getComponent(BuildingComponent).isWall).toBe(true);
        expect(findBuilding(captured.id).getComponent(BuildingComponent).formerFaction).toBe("factionC");
        expect(findBuilding(captured.id).getComponent(BuildingComponent).playerId).toBe("factionA");
        expect(findBuilding(farm.id).getComponent(FarmComponent).state.tier).toBe(2);
        expect(findBuilding(farm.id).getComponent(FarmComponent).ripe).toBeCloseTo(0.65);
        expect(findBuilding(post.id).getComponent(LinePostComponent).from).toBe(subA.id);
        expect(findBuilding(sellingBld.id)).toBeNull();
        expect(findBuilding(enemyBarracks.id).getComponent(HealthComponent).currentHealth).toBe(520);

        // Farm livestock preserved
        const nextCow = nextWorld.getEntityById(cow.id);
        expect(nextCow.getComponent(AnimalComponent).farmId).toBe(farm.id);

        // Unpacked mobile mine preserved with storedAmount and seam binding
        const nextMine = nextWorld.getEntityById(mineEntity.id);
        expect(nextMine.getComponent(MobileMineComponent).unpacked).toBe(true);
        expect(nextMine.getComponent(MobileMineComponent).storedAmount).toBe(34);
        expect(nextMine.getComponent(MobileMineComponent).seamTileX).toBe(30);
        expect(applied.stripMines[0].seamTiles[0].amount).toBe(55);

        // 2. Ground, depleted/partial resource nodes, rubble, and explored areas preserved
        expect(applied.tileMap.getTerrain(20, 20)).toBe(TERRAIN.CRYSTAL);
        expect(applied.tileMap.ground.getBurnt(15, 15)).toBe(180);
        expect(applied.tileMap.ground.getShelled(16, 17)).toBe(200);
        expect(nextWorld.getEntityById(depletedNode.id).getComponent(ResourceNodeComponent).depleted).toBe(true);
        expect(nextWorld.getEntityById(depletedNode.id).getComponent(ResourceNodeComponent).currentAmount).toBe(0);
        expect(nextWorld.getEntityById(partialNode.id).getComponent(ResourceNodeComponent).currentAmount).toBe(85);
        expect(nextWorld.getEntityById(rubble.id).getComponent(RubbleComponent).durationMs).toBe(0);
        expect(nextWorld.tick).toBe(0);
        expect(nextWorld.simTimeMs).toBe(0);
        // Advance 35s and confirm carried-over rubble does not expire
        nextWorld.simTimeMs = 35000;
        damageSys.update();
        expect(nextWorld.getEntityById(rubble.id).active).toBe(true);

        // Explored far tile stays explored even though the veteran relocated to HQ (no live sight there)
        expect(applied.visibilityGrid.isTileExplored("factionA", 44, 40)).toBe(true);
        expect(applied.visibilityGrid.isTileVisible("factionA", 44, 40)).toBe(false);
        expect(applied.visibilityGrid.isTileVisible("factionA", 12, 12)).toBe(true);

        // 3. Veterans carried over at HQ with rank, health, loyalty, and fresh orders; rookies & enemies excluded
        const allUnits = Array.from(nextWorld.entities).filter((e) => {
            const u = e.getComponent(UnitComponent);
            return u && !e.hasComponent(MobileMineComponent);
        });
        const unitTypes = allUnits.map((e) => e.getComponent(UnitComponent).unitType).sort();
        expect(unitTypes).toEqual(["main-tank", "rifle-infantry"]);
        expect(unitTypes).not.toContain("rookie-tank");
        expect(unitTypes).not.toContain("harvester");
        expect(unitTypes).not.toContain("enemy-tank");

        const nextVetTank = allUnits.find((e) => e.getComponent(UnitComponent).unitType === "main-tank");
        expect(nextVetTank.getComponent(UnitComponent).rank).toBe(2);
        expect(nextVetTank.getComponent(HealthComponent).currentHealth).toBe(expectedVetTankHp);
        expect(nextVetTank.getComponent(HealthComponent).maxHealth).toBe(expectedVetTankMaxHp);
        expect(nextVetTank.getComponent(EmotionComponent).loyalty).toBe(expectedVetTankLoyalty);
        expect(nextVetTank.getComponent(CommandComponent).currentCommand).toBeNull();
        expect(nextVetTank.getComponent(MovementComponent).isMoving).toBe(false);
        expect(nextVetTank.getComponent(CombatComponent).target).toBeNull();

        const hqPos = findBuilding(hq.id).getComponent(TransformComponent);
        const vetPos = nextVetTank.getComponent(TransformComponent);
        const distFromHqTiles = Math.hypot(vetPos.x - hqPos.x, vetPos.y - hqPos.y) / TILE;
        expect(distFromHqTiles).toBeLessThan(8);
        expect(nextVetTank.getComponent(UnitComponent).unitType).toBe("main-tank");

        // 4. Stockpile 25% share + cap enforced; synced into base depot stock
        expect(nextMatch.resources.factionA.steel).toBe(40);
        expect(nextMatch.resources.factionA.concrete).toBe(200);
        expect(nextMatch.resources.factionA.food).toBe(23);
        expect(nextMatch.resources.factionA.diesel).toBe(20);
        expect(nextMatch.resources.factionA.crystal).toBe(0);
        expect(nextMatch.credits.factionA).toBe(200); // 25% of 1000 = 250 -> capped at 200
        expect(basesOf(nextMatch, "factionA")[0].goods.concrete).toBe(200);
        expect(basesOf(nextMatch, "factionA")[0].goods.steel).toBe(40);

        // 5. Timers, command queue, unfinished construction & research reset; completed tech persists
        expect(nextCmdSys.queue.size()).toBe(0);
        expect(nextMatch.construction).toEqual({});
        expect(nextMatch.tierResearch.factionA).toBeNull();
        expect(nextMatch.researchedTiers.factionA).toEqual([1, 2]);
        expect(nextMatch.upgrades.factionA).toEqual(["transport-speed"]);
        // Also assert enemy unit was never spawned
        expect(enemyVet.getComponent(UnitComponent).rank).toBe(3);
    });

    test("keepEnemyBuildings: false omits enemy structures and frees their tile occupancy", () => {
        const map = new TileMap({ width: 32, height: 32, tileSize: TILE });
        const world = new World({ seed: 42 });
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        const hq = makeBuilding(world, { type: "hq", owner: "factionA", tx: 4, ty: 4, w: 5, h: 5, isHeadquarters: true });
        const enemy = makeBuilding(world, { type: "barracks", owner: "factionB", tx: 20, ty: 20, w: 3, h: 3 });

        const snap = captureCampaignCarryOver({ world, match, tileMap: map, playerSide: "factionA", rules: RULES });
        const nextWorld = new World({ seed: 43 });
        const applied = applyCampaignCarryOver({
            carryOver: snap,
            world: nextWorld,
            match: createMatchState({ factions: ["factionA", "factionB"] }),
            keepEnemyBuildings: false,
            rules: RULES
        });

        expect(nextWorld.getEntityById(hq.id)).not.toBeNull();
        expect(nextWorld.getEntityById(enemy.id)).toBeNull();
        expect(applied.tileMap.buildingGrid[applied.tileMap.index(20, 20)]).toBe(0);
        expect(applied.tileMap.buildingGrid[applied.tileMap.index(4, 4)]).toBe(hq.id);
    });

    test("deserializeCampaignCarryOver rejects tampered checksums and cross-era units", () => {
        const world = new World({ seed: 9 });
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        makeUnit(world, { type: "a-2050-main-tank", owner: "factionA", tx: 4, ty: 4, rank: 1 });
        const snap = captureCampaignCarryOver({ world, match, playerSide: "factionA", rules: RULES });

        const classicJson = serializeCampaignCarryOver(snap, { era: "classic" });
        expect(() => deserializeCampaignCarryOver(classicJson)).toThrow(expect.objectContaining({
            code: FORMAT_ERROR_CODES.ERA_MISMATCH
        }));

        const validJson = serializeCampaignCarryOver(snap, { era: "2050" });
        const tampered = JSON.parse(validJson);
        tampered.carryOver.credits = 99999;
        expect(() => deserializeCampaignCarryOver(JSON.stringify(tampered))).toThrow(expect.objectContaining({
            code: FORMAT_ERROR_CODES.CHECKSUM_MISMATCH
        }));
    });
});
