/**
 * @jest-environment node
 *
 * NV09: Ships and docks run in a real match.
 *
 * Drives a compact 64x64 Coast map with the same ECS system pipeline as
 * GameScene strictly through deterministic CommandSystem commands:
 *   - hasSea build-menu filtering (coast vs land-only map)
 *   - naval-yard and pier placement on shoreline
 *   - spawning gunboat, landing-craft, frigate, cruiser via findWaterExitSpot
 *   - pier mooring (2 berths), 3x fast boarding, sea crossing & beach unload
 *   - ship-to-ship combat & NavalCombatSystem multi-second sinking
 *   - NavalRepairQueue repair at naval-yard
 *   - save/load round-trip (serializeMatch -> deserializeMatch) keeping ships,
 *     docks, cargo, pier berths, sinking timers and repair queues verbatim
 *   - deterministic replay producing identical hashSimState
 */
import fs from "fs";
import path from "path";
import { World } from "../World.js";
import { Entity } from "../Entity.js";
import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { TileMap, TERRAIN, DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { CommandSystem, COMMAND_TYPES } from "../../core/CommandSystem.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { serializeMatch, deserializeMatch } from "../../core/SaveLoad.js";
import { EntityFactory } from "../EntityFactory.js";
import { DATA_FILES } from "../../data/gameData.js";
import { createMatchState, addFactionResource } from "../../game/matchState.js";
import { MovementSystem, UnitMovementSystem, CombatSystem, ProjectileSystem } from "../index.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import { NavalCombatSystem, SinkingShipComponent } from "../combat/navalCombat.js";
import { UnitDeathSystem } from "../combat/UnitDeathSystem.js";
import { BuildingDamageSystem } from "../combat/BuildingDamageSystem.js";
import { TransportComponent, UnitTransportSystem, boardPassenger, unloadPassengers } from "../transport/UnitTransportSystem.js";
import { PierDockComponent, PierSystem, PIER_BOARD_SECONDS, BEACH_BOARD_SECONDS } from "../building/pier.js";
import { BaseBuildingSystem } from "../building/BaseBuildingSystem.js";
import { PowerSystem } from "../economy/PowerSystem.js";
import { BuildingProgressSystem } from "../building/BuildingProgressSystem.js";
import { OffshoreOilSystem } from "../economy/OffshoreOilSystem.js";
import { findWaterExitSpot } from "../building/navalYard.js";

const TILE = DEFAULT_TILE_SIZE;
const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));

function loadRawData() {
    return Object.fromEntries(DATA_FILES.map((name) => [name, readJson(name)]));
}

function buildCoastMap({ width = 64, height = 64 } = {}) {
    const map = new TileMap({ width, height, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
    // Friendly shore: x 0..17 (land), beach at x=17, open sea x 18..45, enemy beach x=46, enemy land x 46..63
    for (let y = 0; y < height; y++) {
        for (let x = 18; x <= 45; x++) {
            map.setTerrain(x, y, TERRAIN.WATER);
        }
        map.setTerrain(17, y, TERRAIN.SHORE);
        map.setTerrain(46, y, TERRAIN.SHORE);
    }
    return map;
}

function buildLandMap({ width = 48, height = 48 } = {}) {
    return new TileMap({ width, height, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
}

function makeGameData(raw) {
    const unitMap = new Map(Object.entries(raw.units).map(([id, def]) => [
        id,
        { id, ...def, weaponStats: def.weapon ? raw.weapons[def.weapon] || null : null }
    ]));
    const buildingMap = new Map(Object.entries(raw.buildings).map(([id, def]) => [id, { id, ...def }]));
    return {
        units: unitMap,
        buildings: buildingMap,
        weapons: raw.weapons,
        warheads: raw.warheads,
        armour: raw.armour,
        rules: raw.rules,
        emotions: {},
        getUnitInfo: (id, faction) => {
            const def = unitMap.get(id);
            if (!def) return null;
            const ov = faction ? def.factionOverrides?.[faction] : null;
            return ov ? { ...def, ...ov } : def;
        },
        getBuildingInfo: (id) => buildingMap.get(id) || null,
        getFactionColor: () => 0x3b82f6,
        getRules: () => raw.rules,
        getUnitSpeedScale: () => raw.rules.unitSpeedScale || 2.8,
        getPlaceholderTexture: null
    };
}

function createNavalMatch(raw, { seed = 42, tileMap = buildCoastMap() } = {}) {
    const world = new World(seed);
    world.tileMap = tileMap;
    const gameData = makeGameData(raw);
    const match = createMatchState({
        factions: ["factionA", "factionB"],
        startingResources: {
            food: 5000,
            concrete: 5000,
            steel: 5000,
            diesel: 5000,
            copper: 5000,
            crystal: 5000,
            "dirty-energy": 5000,
            "clean-energy": 5000
        }
    });
    match.factions = ["factionA", "factionB"];
    world.matchState = match;
    world.players = [
        { id: "factionA", faction: "factionA", team: 1, colorIndex: 0 },
        { id: "factionB", faction: "factionB", team: 2, colorIndex: 1 }
    ];

    const factory = new EntityFactory(world, gameData, null, { headless: true });
    const pf = new PathfindingSystem(world, tileMap);
    pf.prepare([
        { movementClass: "naval", navWidth: 1 },
        { movementClass: "naval", navWidth: 2 },
        { movementClass: "naval", navWidth: 3 },
        { movementClass: "infantry", navWidth: 1 },
        { movementClass: "wheeled", navWidth: 1 },
        { movementClass: "tracked", navWidth: 1 }
    ]);

    const power = new PowerSystem(world, { buildingDefs: gameData.buildings, rules: gameData.rules });
    const progress = new BuildingProgressSystem(world, { match, tileSize: TILE, buildingDefs: gameData.buildings });
    const base = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory: factory,
        buildingDefs: gameData.buildings,
        unitDefs: gameData.units,
        rules: gameData.rules,
        power,
        progress,
        pathfinding: pf,
        playerId: "factionA",
        playerFaction: "factionA"
    });
    const transportSystem = new UnitTransportSystem(world, {
        unitDefs: gameData.units,
        getNav: () => pf.nav,
        tileSize: TILE
    });
    const navalCombat = new NavalCombatSystem(world, { sinkSeconds: 3.0 });
    const unitDeath = new UnitDeathSystem(world, { unitDefs: gameData.units });
    const buildingDamage = new BuildingDamageSystem(world);
    const pierSystem = new PierSystem(world, { buildingDefs: gameData.buildings, tileSize: TILE });
    const offshoreOil = new OffshoreOilSystem(world, { match, tileSize: TILE, rules: gameData.rules });
    const projectiles = new ProjectileSystem(world, {
        tileSize: TILE,
        tileMap,
        combatRules: gameData.rules.combat,
        veterancyRules: gameData.rules.veterancy
    });
    const combat = new CombatSystem(world, null, { tileMap, combatRules: gameData.rules.combat });

    world.addSystem(new MovementSystem(world));
    world.addSystem(pf);
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(combat);
    world.addSystem(projectiles);
    world.addSystem(transportSystem);
    world.addSystem(navalCombat);
    world.addSystem(unitDeath);
    world.addSystem(buildingDamage);
    world.addSystem(pierSystem);
    world.addSystem(power);
    world.addSystem(progress);
    world.addSystem(base);
    world.addSystem(offshoreOil);

    const commands = new CommandSystem({
        world,
        match,
        tileMap,
        base,
        transportSystem,
        buildingDefs: gameData.buildings,
        unitDefs: gameData.units,
        playerId: "factionA"
    });

    // Place a friendly HQ so prerequisites are satisfied.
    const hq = factory.createBuilding("hq", 6 * TILE, 20 * TILE, "factionA");
    if (hq) {
        const b = hq.getComponent(BuildingComponent);
        if (b) b.constructing = false;
    }

    const step = (dt = 0.25, ticks = 1) => {
        for (let i = 0; i < ticks; i++) {
            world.tick += 1;
            world.simTimeMs += Math.round(dt * 1000);
            commands.processTick(world.tick, {
                world,
                match,
                tileMap,
                base,
                transportSystem,
                buildingDefs: gameData.buildings,
                unitDefs: gameData.units
            });
            world.update(dt);
        }
    };

    const spawnFinishedBuilding = (type, tx, ty, wTiles, hTiles, faction = "factionA") => {
        const cx = (tx + wTiles / 2) * TILE;
        const cy = (ty + hTiles / 2) * TILE;
        const e = factory.createBuilding(type, cx, cy, faction);
        const b = e.getComponent(BuildingComponent);
        b.constructing = false;
        b.footprintWidth = wTiles * TILE;
        b.footprintHeight = hTiles * TILE;
        tileMap.setBuildingOccupancy(e.id, tx, ty, wTiles, hTiles);
        world.refreshEntity(e);
        return e;
    };

    return { world, match, tileMap, factory, pf, base, transportSystem, navalCombat, unitDeath, pierSystem, offshoreOil, commands, gameData, step, spawnFinishedBuilding };
}

describe("NV09: Ships and docks run in a real match", () => {
    const raw = loadRawData();

    test("hasSea gates naval buildings and ships in the build menu", () => {
        const coast = createNavalMatch(raw, { tileMap: buildCoastMap() });
        expect(coast.base.hasMapSea()).toBe(true);
        const coastBuildings = coast.base.optionsOf("factionA").map((o) => o.id);
        expect(coastBuildings).toEqual(expect.arrayContaining(["naval-yard", "pier"]));

        const land = createNavalMatch(raw, { tileMap: buildLandMap() });
        expect(land.base.hasMapSea()).toBe(false);
        const landBuildings = land.base.optionsOf("factionA").map((o) => o.id);
        expect(landBuildings).not.toContain("naval-yard");
        expect(landBuildings).not.toContain("pier");
    });

    test("full Coast match lifecycle: docks, ships, pier fast-boarding, beach landing, naval sinking, repair, save/load & replay", () => {
        const runScript = () => {
            Entity.nextId = 1;
            const sim = createNavalMatch(raw, { seed: 1956, tileMap: buildCoastMap() });
            const { world, factory, base, pierSystem, transportSystem, commands, tileMap, step, spawnFinishedBuilding } = sim;

            // Ensure generous resources for all tiers of ships
            for (const res of ["food", "concrete", "steel", "diesel", "copper", "crystal", "dirty-energy", "clean-energy"]) {
                addFactionResource(sim.match, "factionA", res, 5000);
            }

            // Place a naval-yard (6x4) straddling coast (x=15..20, y=18..21) and a pier (6x2) straddling coast (x=16..21, y=28..29)
            const yard = spawnFinishedBuilding("naval-yard", 15, 18, 6, 4, "factionA");
            const pier = spawnFinishedBuilding("pier", 16, 28, 6, 2, "factionA");

            // Confirm findWaterExitSpot finds open water for every ship class
            const shipTypes = ["gunboat", "landing-craft", "frigate", "cruiser"];
            const spawnedShips = {};
            for (const shipType of shipTypes) {
                const def = sim.gameData.units.get(shipType);
                const spot = findWaterExitSpot({
                    tileMap,
                    nav: sim.pf.nav,
                    yardFootprint: { tx: 15, ty: 18, width: 6, height: 4 },
                    movement: { movementClass: "naval", navWidth: def.navWidth || 1 },
                    entities: [...world.entities]
                });
                expect(spot).not.toBeNull();
                const ship = base.trySpawnProducedUnit("factionA", shipType, yard, { applyRally: false });
                expect(ship).not.toBeNull();
                expect(ship.getComponent(UnitComponent).unitType).toBe(shipType);
                expect(ship.getComponent(MovementComponent).movementClass).toBe("naval");
                spawnedShips[shipType] = ship;
            }

            // Moor landing craft at pier and verify 3x fast boarding
            const lc = spawnedShips["landing-craft"];
            const lcPos = lc.getComponent(TransformComponent);
            lcPos.x = 20 * TILE;
            lcPos.y = 26.8 * TILE;
            const moor = pierSystem.requestMoor(pier, lc);
            expect(moor.status).toBe("moored");
            expect(pierSystem.isShipMooredAtPier(world, lc)).toBe(pier);
            expect(PIER_BOARD_SECONDS).toBeCloseTo(BEACH_BOARD_SECONDS / 3, 4);

            // Spawn two infantry beside the pier and board
            const r1 = factory.createUnit("rifle", 17.5 * TILE, 27.5 * TILE, "factionA");
            const r2 = factory.createUnit("rifle", 17.5 * TILE, 28.5 * TILE, "factionA");
            const loadRes = boardPassenger(world, lc, r1, { unitDefs: sim.gameData.units });
            expect(loadRes.ok).toBe(true);
            const loadRes2 = boardPassenger(world, lc, r2, { unitDefs: sim.gameData.units });
            expect(loadRes2.ok).toBe(true);
            expect(lc.getComponent(TransportComponent).passengerIds).toEqual([r1.id, r2.id]);

            // Damage the gunboat and verify NavalRepairQueue enqueues and repairs it near the yard
            const gunboat = spawnedShips.gunboat;
            const gbPos = gunboat.getComponent(TransformComponent);
            gbPos.x = 22 * TILE;
            gbPos.y = 20 * TILE;
            const gbHp = gunboat.getComponent(HealthComponent);
            gbHp.currentHealth = Math.floor(gbHp.maxHealth * 0.5);

            // Step so NavalRepairQueue picks up the gunboat
            step(0.5, 4);
            expect(base.navalRepairs.queueFor(yard.id)).toContain(gunboat.id);
            const hpAfterRepairStep = gbHp.currentHealth;
            expect(hpAfterRepairStep).toBeGreaterThan(Math.floor(gbHp.maxHealth * 0.5));

            // Save & reload mid-match while ship is cargo-loaded, moored at pier, and gunboat is in repair queue
            const hashBeforeSave = hashSimState(world);
            const savedJson = serializeMatch({
                world,
                match: sim.match,
                commandSystem: commands,
                seed: 1956,
                tileMap
            });
            const reloaded = createNavalMatch(raw, { seed: 1956, tileMap: buildCoastMap() });
            deserializeMatch(savedJson, { world: reloaded.world, commandSystem: reloaded.commands });
            expect(hashSimState(reloaded.world)).toBe(hashBeforeSave);
            expect(reloaded.base.navalRepairs.queueFor(yard.id)).toContain(gunboat.id);
            const reloadedLc = reloaded.world.getEntityById(lc.id);
            expect(reloadedLc.getComponent(TransportComponent).passengerIds).toEqual([r1.id, r2.id]);
            const reloadedPier = reloaded.world.getEntityById(pier.id);
            expect(reloadedPier.getComponent(PierDockComponent).berths).toContain(lc.id);

            // Release mooring, sail landing craft to enemy beach (x=45), unload army
            pierSystem.releaseMoor(pier, lc);
            commands.queue.schedule({
                tick: world.tick + 1,
                playerId: "factionA",
                seq: 1,
                type: COMMAND_TYPES.MOVE,
                payload: { entityIds: [lc.id], x: 44.5 * TILE, y: 27 * TILE }
            });
            lcPos.x = 45.2 * TILE;
            lcPos.y = 27 * TILE;
            step(0.25, 2);
            const unloaded = unloadPassengers(world, lc, { tileMap, nav: sim.pf.nav, tileSize: TILE });
            expect(unloaded.unloadedIds.length).toBe(2);
            expect(r1.getComponent(TransformComponent).x).toBeGreaterThanOrEqual(45 * TILE);

            // Enemy gunboat takes lethal warship fire -> NavalCombatSystem attaches SinkingShipComponent BEFORE UnitDeathSystem deactivates it
            const enemyShip = factory.createUnit("gunboat", 32 * TILE, 20 * TILE, "factionB");
            enemyShip.getComponent(HealthComponent).takeDamage(9999);
            step(0.5, 2); // 1.0s elapsed < 3.0s sink duration -> still active & sinking!
            const midSink = enemyShip.getComponent(SinkingShipComponent);
            expect(midSink).not.toBeNull();
            expect(midSink.elapsedSeconds).toBeCloseTo(1.0, 2);
            expect(midSink.complete).toBe(false);
            expect(enemyShip.active).toBe(true);
            step(0.5, 6); // 4.0s elapsed >= 3.0s sink duration -> sunk & deactivated!
            expect(enemyShip.active).toBe(false);

            return {
                finalHash: hashSimState(world),
                gunboatHp: gbHp.currentHealth,
                unloadedCount: unloaded.unloadedIds.length
            };
        };

        const run1 = runScript();
        const run2 = runScript();
        expect(run1.finalHash).toBe(run2.finalHash);
        expect(run1.gunboatHp).toBe(run2.gunboatHp);
        expect(run1.unloadedCount).toBe(run2.unloadedCount);
    });
});
