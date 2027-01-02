/**
 * Deterministic headless AI vs AI match harness (AI08, AI31).
 *
 * Runs full skirmish matches without DOM or PIXI using the real match ECS
 * systems: competitive skirmish map generation, `BaseBuildingSystem`,
 * `MatchEconomy`, `PowerSystem`, `SupplySystem`, `PathfindingSystem`,
 * `CombatSystem`, `ProjectileSystem`, `EmotionSystem`, `SkirmishMatchAI`,
 * and `evaluateMatchOutcome` (GM02).
 *
 * Pure deterministic simulation time (`1 / DEFAULT_SIM_TICK_HZ`) — never
 * DOM, PIXI, Date.now(), performance.now(), or Math.random().
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createNoise2D } from "simplex-noise";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { createRngFn } from "../../core/seededRandom.js";
import { roleOf } from "../../data/capabilities.js";
import {
    NEUTRAL_FACTION,
    RESOURCE_IDS,
    movementClassOf,
    navWidthOf,
    normalizeDefinitions,
    parseColor,
    rosterForFaction,
    startingLoadoutForFaction
} from "../../data/gameData.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { FallingAircraftSystem } from "../../ecs/air/FallingAircraft.js";
import { BuildingDamageSystem } from "../../ecs/combat/BuildingDamageSystem.js";
import { InfantrySuppressionSystem } from "../../ecs/combat/InfantrySuppressionSystem.js";
import { ProjectileSystem } from "../../ecs/combat/ProjectileSystem.js";
import { SuperweaponSystem } from "../../ecs/combat/SuperweaponSystem.js";
import { VeterancySystem } from "../../ecs/combat/veterancy.js";
import { GuardFatigueSystem } from "../../ecs/GuardFatigueSystem.js";
import { EmotionSystem } from "../../ecs/emotion/EmotionSystem.js";
import { Entity } from "../../ecs/Entity.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { SupplySystem } from "../../ecs/supply/SupplySystem.js";
import { AISystem, CombatSystem, MovementSystem, System, UnitMovementSystem } from "../../ecs/System.js";
import { World } from "../../ecs/World.js";
import { AIR_STATES, AircraftComponent } from "../../ecs/air/AirUnits.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { resolveWarheads } from "../../ecs/combat/damage.js";
import { RepairSystem } from "../../ecs/combat/RepairSystem.js";
import { SpecialistAndHeroSystem } from "../../ecs/combat/SpecialistAndHeroSystem.js";
import { MineSystem } from "../../ecs/combat/MineSystem.js";
import { sideOf } from "../../ecs/combat/targeting.js";
import { resolveWeapons } from "../../ecs/combat/weapons.js";
import { DayNightSystem } from "../../ecs/DayNightSystem.js";
import { StealthSystem } from "../../ecs/StealthSystem.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { WildlifeSystem } from "../../ecs/economy/WildlifeSystem.js";
import { MatchEconomy } from "../../ecs/economy/MatchEconomy.js";
import { PollutionSystem } from "../../ecs/economy/PollutionSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { TransportSystem } from "../../ecs/economy/TransportSystem.js";
import { GroundSystem } from "../../ecs/GroundSystem.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { WeatherSystem } from "../../ecs/WeatherSystem.js";
import { WindSystem } from "../../ecs/WindSystem.js";
import { createMatchState, getFactionResources, getStartingUnitSpecs } from "../../game/matchState.js";
import { ShortageTracker } from "../../game/shortageWarnings.js";
import { SetEndSystem } from "../../ecs/SetEndSystem.js";
import { NON_VITAL_BUILDING_IDS, evaluateMatchOutcome } from "../../game/winConditions.js";
import { placeMapFeatures } from "../../map/mapFeatures.js";
import { placeStripMineSites } from "../../map/stripMines.js";
import { DEFAULT_TILE_SIZE, TileMap } from "../../map/TileMap.js";
import { DEFAULT_FAIRNESS_RADIUS, PLAYER_COUNTS, ResourcePlacer, normalizeSeed } from "../../mapgen/index.js";
import { START_DISTANCE, expansionFields, skirmishTerrain } from "../../mapgen/SkirmishTerrain.js";
import { baseTile, tileKind } from "../../mapgen/TileIds.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { SkirmishMatchAI } from "../SkirmishMatchAI.js";

const SIM_DT_SEC = 1 / DEFAULT_SIM_TICK_HZ;
const DEFAULT_MAP_TILES = 72;
const STARTING_AREA_SIZE = 8;
const STARTING_EDGE_MARGIN = 14;
const MINE_CLEAR_MARGIN = 4;
/** An armed unit falls alone when fewer than so many armed comrades are this near. */
const COMRADES_LEAST = 2;
const COMRADE_TILES = 8;
const NON_VITAL_SET = new Set(NON_VITAL_BUILDING_IDS);

class ActorTrackerSystem extends System {
    matchesEntity(entity) {
        return entity.hasComponent(BuildingComponent) || entity.hasComponent(UnitComponent);
    }
}

let cachedRawData = null;

function loadDefaultRawData() {
    if (cachedRawData) return cachedRawData;
    const dataDir = path.resolve(process.cwd(), "public/assets/data");
    const readJson = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));
    cachedRawData = {
        units: readJson("units.json"),
        buildings: readJson("buildings.json"),
        weapons: readJson("weapons.json"),
        warheads: readJson("warheads.json"),
        armour: readJson("armour.json"),
        factions: readJson("factions.json"),
        rules: readJson("rules.json"),
        emotions: readJson("emotions.json"),
        buildOrders: readJson("buildOrders.json")
    };
    return cachedRawData;
}

function toNormalizedMap(input, fallbackRaw) {
    if (input instanceof Map) {
        const copy = new Map();
        for (const [id, def] of input.entries()) {
            copy.set(id, { ...def, id: def.id ?? id });
        }
        return copy;
    }
    return normalizeDefinitions(input || fallbackRaw);
}

function ensureWeaponsResolved(defs, weaponsMap) {
    const needsResolve = new Map();
    const out = new Map();
    for (const [id, def] of defs.entries()) {
        if (def.weapon && def.weaponInfo === undefined) {
            needsResolve.set(id, def);
        } else {
            out.set(id, def);
        }
    }
    if (needsResolve.size > 0) {
        const resolved = resolveWeapons(needsResolve, weaponsMap);
        for (const [id, def] of resolved.entries()) out.set(id, def);
    }
    return out;
}

export function createHeadlessGameData(overrides = {}) {
    const defaults = loadDefaultRawData();
    const rawWeapons = overrides.weapons ?? defaults.weapons;
    const rawWarheads = overrides.warheads ?? defaults.warheads;
    const normalWarheads = toNormalizedMap(rawWarheads, defaults.warheads);
    const weapons = resolveWarheads(toNormalizedMap(rawWeapons, defaults.weapons), normalWarheads);
    const armour = toNormalizedMap(overrides.armour, defaults.armour);
    const factions = toNormalizedMap(overrides.factions, defaults.factions);
    const units = ensureWeaponsResolved(toNormalizedMap(overrides.unitDefs, defaults.units), weapons);
    const buildings = ensureWeaponsResolved(toNormalizedMap(overrides.buildingDefs, defaults.buildings), weapons);
    const rules = overrides.rules || defaults.rules;
    const emotions = overrides.emotions || defaults.emotions;
    const buildOrders = overrides.buildOrders || defaults.buildOrders;
    const tileSize = Math.max(rules.tileSize || DEFAULT_TILE_SIZE, DEFAULT_TILE_SIZE);

    return {
        units,
        buildings,
        weapons,
        warheads: normalWarheads,
        armour,
        factions,
        rules,
        emotions,
        buildOrders,
        getWeaponInfo: (id) => weapons.get(id) || null,
        getArmourInfo: (id) => armour.get(id) || null,
        getUnitInfo: (id) => units.get(id) || null,
        getBuildingInfo: (id) => buildings.get(id) || null,
        getResourceInfo: (id) => rules.resources?.[id] || { id: id || "crystal" },
        getAvailableUnits: () => [...units.values()],
        getAvailableBuildings: () => [...buildings.values()],
        getUnitsByFaction: (factionId) => rosterForFaction(units, factionId, "units"),
        getBuildingsByFaction: (factionId) => rosterForFaction(buildings, factionId, "buildings"),
        getFactionColor: (factionId) => parseColor((factions.get(factionId) || factions.get(NEUTRAL_FACTION))?.color),
        getTileSize: () => tileSize
    };
}

function buildStartingPositions(width, height, playerCount) {
    const positions = [];
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const radius = Math.floor(Math.min(width, height) * START_DISTANCE);
    const margin = Math.min(STARTING_EDGE_MARGIN, Math.floor(Math.min(width, height) / 4));
    for (let i = 0; i < playerCount; i++) {
        const angle = (i * 2 * Math.PI) / playerCount;
        const offsetX = Math.cos(angle) * radius;
        const offsetY = Math.sin(angle) * radius;
        const x = centerX + Math.sign(offsetX) * Math.round(Math.abs(offsetX));
        const y = centerY + Math.sign(offsetY) * Math.round(Math.abs(offsetY));
        positions.push({
            playerId: i,
            x: Math.max(margin, Math.min(width - margin, x)),
            y: Math.max(margin, Math.min(height - margin, y)),
            team: i % 2
        });
    }
    return positions;
}

function clearStartingAreas(terrain, width, height, positions, resources = null) {
    for (const pos of positions) {
        for (let y = pos.y - STARTING_AREA_SIZE; y <= pos.y + STARTING_AREA_SIZE; y++) {
            for (let x = pos.x - STARTING_AREA_SIZE; x <= pos.x + STARTING_AREA_SIZE; x++) {
                if (x < 0 || x >= width || y < 0 || y >= height) continue;
                if (Math.hypot(x - pos.x, y - pos.y) <= STARTING_AREA_SIZE) {
                    terrain[y][x] = "sand-1";
                }
            }
        }
    }
    if (Array.isArray(resources) && positions.length > 0) {
        for (let i = resources.length - 1; i >= 0; i--) {
            const field = resources[i];
            if (!Array.isArray(field)) continue;
            const filtered = field.filter((node) => !node || !positions.some((pos) => (
                Math.abs(Math.trunc(node.x) - pos.x) <= 2 && Math.abs(Math.trunc(node.y) - pos.y) <= 2
            )));
            if (filtered.length === 0) resources.splice(i, 1);
            else if (filtered.length !== field.length) resources[i] = filtered;
        }
    }
}

function clearAroundMines(terrain, stripMines) {
    const inPit = (x, y) => stripMines.some((site) => (
        x >= site.x - 1 && x <= site.x + site.width && y >= site.y - 1 && y <= site.y + site.height
    ));
    for (const site of stripMines) {
        for (let y = site.y - MINE_CLEAR_MARGIN; y < site.y + site.height + MINE_CLEAR_MARGIN; y++) {
            for (let x = site.x - MINE_CLEAR_MARGIN; x < site.x + site.width + MINE_CLEAR_MARGIN; x++) {
                const kind = tileKind(terrain[y]?.[x]);
                if ((kind === "water" || kind === "rock" || kind === "tree") && !inPit(x, y)) {
                    terrain[y][x] = baseTile("dirt");
                }
            }
        }
    }
}

/** Generate a competitive skirmish map synchronously without logging or wall-clock timestamps. */
function generateHeadlessSkirmishMap({ seed, factionCount, width = DEFAULT_MAP_TILES, height = DEFAULT_MAP_TILES, biome = "temperate" }) {
    const normSeed = normalizeSeed(seed);
    const playerCount = PLAYER_COUNTS.find((n) => n >= factionCount) || 8;
    const climate = biome === "winter" ? "arctic" : biome;
    const noise = {
        elevation: createNoise2D(createRngFn(normSeed)),
        moisture: createNoise2D(createRngFn(normSeed + 1000)),
        temperature: createNoise2D(createRngFn(normSeed + 2000)),
        detail: createNoise2D(createRngFn(normSeed + 3000))
    };
    const terrain = skirmishTerrain({ width, height, playerCount, climate, noise });
    const startingPositions = buildStartingPositions(width, height, playerCount);
    const placer = new ResourcePlacer(width, height, {
        resourceDensity: 0.08,
        playerPositions: startingPositions,
        resourceTypes: ["green", "blue"],
        expansionResources: true,
        balanceRadius: DEFAULT_FAIRNESS_RADIUS,
        symmetricStartingResources: true,
        expansionFields: expansionFields(width, height, playerCount),
        seed: normSeed + 7919
    });
    const resources = placer.placeResources(terrain, startingPositions);
    clearStartingAreas(terrain, width, height, startingPositions, resources);
    const stripMines = placeStripMineSites(terrain, startingPositions, {
        width,
        height,
        seed: normSeed,
        resources
    });
    clearAroundMines(terrain, stripMines);
    const features = placeMapFeatures(terrain, startingPositions, {
        width,
        height,
        climate,
        resources,
        stripMines
    });
    return {
        terrain,
        resources,
        startingPositions,
        stripMines,
        dieselSeeps: features.dieselSeeps,
        wildHerds: features.wildHerds,
        blossomTrees: features.blossomTrees,
        marineOilSeeps: features.marineOilSeeps || [],
        bolideCraters: features.bolideCraters || [],
        metadata: { width, height, algorithm: "skirmish", climate, playerCount, seed: normSeed }
    };
}

function createEmptyStats(openingId) {
    return {
        openingId,
        buildingsBuilt: 0,
        buildingsLost: 0,
        unitsBuilt: 0,
        unitsLost: 0,
        unitsLostAlone: 0, // armed ones with hardly a comrade around
        damageDealt: 0,
        commandsIssued: 0,
        attacksIssued: 0,
        resourcesGathered: 0,
        resourcesSpent: 0,
        crystalGathered: 0,
        refineryBuilt: false,
        hasHeadquarters: false,
        tier2ReachedAtMs: null,
        maxTierReached: 1,
        tier2ResearchedAtMs: null
    };
}

function isCountedBuilding(building, buildingDefs) {
    if (!building || NON_VITAL_SET.has(building.buildingType)) return false;
    const def = buildingDefs.get(building.buildingType);
    if (def?.isWall || def?.linePost) return false;
    const role = roleOf(building.buildingType, buildingDefs, building.faction, "buildings");
    return !NON_VITAL_SET.has(role);
}

function sumStock(match, faction) {
    const pool = getFactionResources(match, faction);
    let total = 0;
    for (const id of RESOURCE_IDS) {
        total += Number(pool[id]) || 0;
    }
    return total;
}

/**
 * Run a single deterministic headless AI vs AI skirmish match using the real
 * game ECS systems, without drawing.
 */
export function runHeadlessMatch({
    seed = 1,
    predators = "normal",
    mapData: providedMapData = null,
    factions = ["factionA", "factionB"],
    maxGameMinutes = 20,
    mapTiles = DEFAULT_MAP_TILES,
    attackThreshold,
    openingIds = null,
    buildOrders = null,
    buildingDefs = null,
    unitDefs = null,
    weapons = null,
    warheads = null,
    armour = null,
    emotions = null,
    rules = null,
    difficulties = null,
    enableMicro = true,
    biome = "temperate",
    timeOfDay = "cycle",
    weather = false,
    winCondition = "destroy-buildings",
    setEndMinutes = 0,
    stopAfterTier2Minutes = null,
    stopWhen = null,
    onStep = null // ({ world, match, commandSystem, entityFactory, baseSystem, gameData }) before every step, for a scripted player
} = {}) {
    Entity.nextId = 1;

    const maxMs = Math.max(1, Number(maxGameMinutes) || 20) * 60 * 1000;
    const tiles = Number.isInteger(mapTiles) && mapTiles >= 48 ? mapTiles : DEFAULT_MAP_TILES;
    const gameData = createHeadlessGameData({
        buildingDefs,
        unitDefs,
        weapons,
        warheads,
        armour,
        emotions,
        rules,
        buildOrders
    });
    const tileSize = gameData.getTileSize();
    const mapData = providedMapData || generateHeadlessSkirmishMap({
        seed,
        factionCount: factions.length,
        width: tiles,
        height: tiles,
        biome
    });
    const tileGrid = mapDataToTileGrid(mapData, tileSize);
    tileGrid.stripMines = JSON.parse(JSON.stringify(tileGrid.stripMines || []));
    tileGrid.dieselSeeps = JSON.parse(JSON.stringify(tileGrid.dieselSeeps || []));
    const tileMap = TileMap.fromTileGrid(tileGrid);

    const world = new World();
    const actorTracker = new ActorTrackerSystem(world);
    world.addSystem(actorTracker);
    const match = createMatchState({
        startingCredits: gameData.rules.startingCredits,
        startingResources: gameData.rules.startingResources,
        factions,
        timeOfDay,
        weather,
        setEndMinutes,
        setEndRules: gameData.rules.setEnd
    });
    const commandSystem = new CommandSystem({ defaultPlayerId: factions[0] });
    const entityFactory = new EntityFactory(world, gameData, null, { headless: true });

    // Real match systems in GameScene.enter() order (zero rendering systems).
    world.addSystem(new DayNightSystem(world, {
        match,
        tileMap,
        rules: gameData.rules?.dayNight,
        towns: [],
        factions
    }));
    world.addSystem(new StealthSystem(world, {
        tileSize,
        unitDefs: gameData.units,
        buildingDefs: gameData.buildings
    }));
    world.addSystem(new WindSystem(world, {
        getSeed: () => mapData.metadata?.seed ?? seed,
        match,
        rules: gameData.rules?.wind
    }));
    const groundSystem = new GroundSystem(world, tileMap.ground, {
        tileMap,
        rules: gameData.rules?.wetGround,
        battleGroundRules: gameData.rules?.battleGround,
        crystalGroundRules: gameData.rules?.crystalGround,
        trackRules: gameData.rules?.tracksAndTrails
    });
    world.addSystem(groundSystem);
    world.addSystem(new WeatherSystem(world, {
        match,
        getSeed: () => mapData.metadata?.seed ?? seed,
        biome: tileMap.biome,
        rules: gameData.rules.weather,
        groundSystem,
        dayNight: world.dayNight
    }));
    world.addSystem(new MovementSystem(world));
    const pathfindingSystem = new PathfindingSystem(world, tileMap);
    pathfindingSystem.prepare(gameData.getAvailableUnits().map((unit) => ({
        movementClass: movementClassOf(unit),
        navWidth: navWidthOf(unit)
    })));
    world.addSystem(pathfindingSystem);
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world, null, {
        tileMap,
        rimRangeBonusTiles: gameData.rules.bolideAnomaly?.rimRangeBonusTiles ?? 1
    }));
    const projectileSystem = new ProjectileSystem(world, {
        tileSize,
        friendlyFire: gameData.rules.friendlyFire,
        tileMap,
        getCraters: () => tileGrid.bolideCraters || tileMap.bolideCraters || [],
        anomalyRules: gameData.rules.bolideAnomaly,
        veterancyRules: gameData.rules.veterancy
    });
    world.addSystem(projectileSystem);
    world.stealthSystem?.attachProjectileSystem(projectileSystem);
    world.addSystem(new InfantrySuppressionSystem(world, {
        tileSize,
        unitDefs: gameData.units,
        projectileSystem
    }));
    world.addSystem(new FallingAircraftSystem(world, {
        rules: gameData.rules.aircraftCrashes, unitDefs: gameData.units, buildingDefs: gameData.buildings,
        tileMap, tileSize, versus: gameData.warheads?.get("high-explosive")?.versus ?? null
    }));
    const buildingDamageSystem = new BuildingDamageSystem(world);
    world.addSystem(buildingDamageSystem);
    world.addSystem(new AISystem(world));
    world.addSystem(new VeterancySystem(world, { rules: gameData.rules.veterancy }));
    world.addSystem(new EmotionSystem(world, {
        rules: gameData.emotions,
        tileSize,
        tileMap,
        matchState: match
    }));
    world.addSystem(new GuardFatigueSystem(world, {
        match, tileSize, getClock: () => world.dayNight?.getClock() ?? null, getProjectiles: () => projectileSystem
    }));

    const powerSystem = new PowerSystem(world, {
        buildingDefs: gameData.buildings,
        tileSize,
        match,
        rules: gameData.rules
    });
    world.addSystem(new BaseStockSystem(world, { match, tileSize, buildingDefs: gameData.buildings }));
    world.addSystem(powerSystem);
    world.addSystem(new SuperweaponSystem(world, {
        match,
        tileMap,
        buildingDefs: gameData.buildings,
        unitDefs: gameData.units,
        powerSystem,
        rules: gameData.rules?.superweapons
    }));
    world.addSystem(new PollutionSystem(world, { match, buildingDefs: gameData.buildings }));
    const progressSystem = new BuildingProgressSystem(world, {
        match,
        tileSize,
        buildingDefs: gameData.buildings
    });
    world.addSystem(progressSystem);
    const repairSystem = new RepairSystem(world, { match, rules: gameData.rules.repair, tileSize });
    world.addSystem(repairSystem);
    world.addSystem(new SpecialistAndHeroSystem(world, { tileSize }));
    world.addSystem(new MineSystem(world, { match, tileMap, tileSize }));
    const baseSystem = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory,
        buildingDefs: gameData.buildings,
        unitDefs: gameData.units,
        rules: gameData.rules,
        power: powerSystem,
        progress: progressSystem,
        pathfinding: pathfindingSystem
    });
    world.addSystem(baseSystem);
    const transportSystem = new TransportSystem(world, {
        match,
        rules: gameData.rules,
        base: baseSystem,
        entityFactory,
        tileSize
    });
    world.addSystem(transportSystem);
    const economy = new MatchEconomy({
        world,
        match,
        tileMap,
        terrain: { grid: tileGrid, invalidateTile() {} },
        entityFactory,
        pathfinding: pathfindingSystem
    });
    baseSystem.onFarmUpgraded = (farm) => economy.herds.stock(farm);
    economy.populate(mapData.resources, biome);
    world.addSystem(new WildlifeSystem(world, match, tileMap, {
        biome, seed: mapData.metadata?.seed ?? seed, starts: mapData.startingPositions, predators
    }));
    const shortageTracker = new ShortageTracker({ rules: gameData.rules });
    const warningsByFaction = Object.fromEntries(factions.map((f) => [f, []]));
    const supplySystem = new SupplySystem(world, {
        match,
        rules: gameData.rules.supply,
        upgrades: gameData.rules.upgrades,
        tileMap,
        buildingDefs: gameData.buildings,
        unitDefs: gameData.units,
        onEvent: (event) => shortageTracker.notifySupplyEvent(event, match, world.simTimeMs)
    });
    world.addSystem(supplySystem);
    world.addSystem(new SetEndSystem(world, {
        match, tileSize, buildingDefs: gameData.buildings, unitDefs: gameData.units, rules: gameData.rules.setEnd
    }));

    // Spawn starting loadout for every faction (builder/MCV + mobile-mine + mine-truck).
    const startingUnitIds = new Set();
    for (let i = 0; i < factions.length; i++) {
        const faction = factions[i];
        const loadout = startingLoadoutForFaction(gameData.units, faction);
        const specs = getStartingUnitSpecs({
            startPosition: mapData.startingPositions[i],
            faction,
            tileSize,
            loadout
        });
        for (const spec of specs) {
            const entity = entityFactory.createUnit(spec.unitId, spec.x, spec.y, faction);
            if (entity) startingUnitIds.add(entity.id);
        }
    }

    const playerEntries = factions.map((faction) => ({
        faction,
        isHuman: false,
        aiDifficulty: difficulties?.[faction] || "normal",
        ...(openingIds?.[faction] ? { openingId: openingIds[faction] } : {}),
        ...(Number.isFinite(attackThreshold) && attackThreshold > 0 ? { attackThreshold } : {}),
        enableMicro
    }));
    const skirmishAI = new SkirmishMatchAI({
        world,
        match,
        commandSystem,
        baseSystem,
        powerSystem,
        transportSystem,
        supplySystem,
        tileMap,
        stripMines: tileGrid.stripMines,
        dieselSeeps: tileGrid.dieselSeeps,
        startingPositions: mapData.startingPositions,
        players: playerEntries,
        humanPlayerFaction: null,
        seed: mapData.metadata?.seed ?? seed,
        buildOrders: gameData.buildOrders
    });

    const statsByFaction = new Map();
    const executorByFaction = new Map();
    const lastStockByFaction = new Map();
    const lastCrystalByFaction = new Map();
    for (const ctrl of skirmishAI.controllers) {
        statsByFaction.set(ctrl.faction, createEmptyStats(ctrl.executor.opening?.id || "default"));
        executorByFaction.set(ctrl.faction, ctrl.executor);
        lastStockByFaction.set(ctrl.faction, sumStock(match, ctrl.faction));
        lastCrystalByFaction.set(ctrl.faction, Number(getFactionResources(match, ctrl.faction)?.crystal) || 0);
    }
    for (const f of factions) {
        if (!statsByFaction.has(f)) statsByFaction.set(f, createEmptyStats("default"));
    }

    const seenBuildings = new Set();
    const deadBuildings = new Set();
    const seenUnits = new Set(startingUnitIds);
    const deadUnits = new Set();
    const knownSides = new Set(factions);

    let lossThisTick = false;
    commandSystem.onOrder = (cmd) => {
        const st = statsByFaction.get(cmd.playerId);
        if (!st) return;
        st.commandsIssued++;
        if (cmd.type === COMMAND_TYPES.ATTACK) st.attacksIssued++;
    };
    const recordBuildingLost = (entity, building) => {
        if (!entity || !building || building.selling || !statsByFaction.has(building.faction)) return;
        if (!isCountedBuilding(building, gameData.buildings) || deadBuildings.has(entity.id)) return;
        deadBuildings.add(entity.id);
        statsByFaction.get(building.faction).buildingsLost++;
        lossThisTick = true;
    };
    const isArmed = (unit) => !!gameData.units.get(unit.unitType)?.weapon;
    /** An armed unit that falls with hardly a comrade around it was fed into the fight on its own. */
    const noteLoss = (entity, u) => {
        if (!isArmed(u)) return;
        const at = entity.getComponent(TransformComponent);
        const comrades = [...actorTracker.entities].filter((other) => {
            const unit = other.getComponent(UnitComponent);
            if (!unit || other === entity || !other.active || sideOf(other) !== u.faction || !isArmed(unit)) return false;
            const { x, y } = other.getComponent(TransformComponent);
            return !other.getComponent(HealthComponent)?.isDead && Math.hypot(x - at.x, y - at.y) <= COMRADE_TILES * tileSize;
        });
        if (comrades.length < COMRADES_LEAST) statsByFaction.get(u.faction).unitsLostAlone++;
    };
    projectileSystem.onImpact = (impact) => {
        const attackerSide = impact.attackerSide;
        const attackerStats = attackerSide ? statsByFaction.get(attackerSide) : null;
        for (const hit of impact.hits || []) {
            if (!hit || !hit.target) continue;
            if (attackerStats && hit.damage > 0) {
                const targetSide = sideOf(hit.target);
                if (targetSide && targetSide !== attackerSide && targetSide !== NEUTRAL_FACTION) {
                    attackerStats.damageDealt += hit.damage;
                    const at = hit.target.getComponent(TransformComponent);
                    shortageTracker.notifyBaseAttack(
                        targetSide,
                        match,
                        at?.x ?? impact.x,
                        at?.y ?? impact.y,
                        world.simTimeMs,
                        tileSize
                    );
                }
            }
            if (!hit.killed) continue;
            lossThisTick = true;
            const b = hit.target.getComponent(BuildingComponent);
            if (b) {
                recordBuildingLost(hit.target, b);
                continue;
            }
            const u = hit.target.getComponent(UnitComponent);
            if (u && statsByFaction.has(u.faction) && !deadUnits.has(hit.target.id)) {
                noteLoss(hit.target, u);
                deadUnits.add(hit.target.id);
                statsByFaction.get(u.faction).unitsLost++;
            }
        }
    };
    buildingDamageSystem.onDestroy = ({ entity }) => {
        if (entity) recordBuildingLost(entity, entity.getComponent(BuildingComponent));
    };

    let outcome = "timeout";
    let reason = "max-game-time";
    let winner = null;

    while (world.simTimeMs < maxMs) {
        lossThisTick = false;
        onStep?.({ world, match, commandSystem, entityFactory, baseSystem, gameData });
        skirmishAI.update(SIM_DT_SEC, { tick: world.tick });
        commandSystem.processTick(world.tick + 1, {
            world,
            match,
            buildingDefs: gameData.buildings,
            pathfindingSystem,
            supplySystem,
            sellBuilding: (entity) => progressSystem.sell(entity),
            onEvent: (event) => baseSystem.handleCommand(event)
        });
        world.update(SIM_DT_SEC);
        const shortageEvents = shortageTracker.step({
            world,
            match,
            baseSystem,
            powerSystem,
            repairSystem,
            supplySystem,
            buildingDefs: gameData.buildings,
            unitDefs: gameData.units,
            tileSize
        });
        for (const ev of shortageEvents) {
            skirmishAI.onShortageWarning(ev);
            warningsByFaction[ev.side]?.push({
                timeSec: Math.round(ev.timeMs / 1000),
                warningId: ev.warningId,
                resource: ev.resource,
                baseId: ev.baseId,
                title: ev.title,
                detail: ev.detail,
                stoppedCount: ev.stoppedCount,
                isReminder: ev.isReminder,
                isPredictive: ev.isPredictive
            });
        }

        const completedByFaction = new Map();
        for (const entity of actorTracker.entities) {
            const building = entity.getComponent(BuildingComponent);
            if (building && statsByFaction.has(building.faction)) {
                const st = statsByFaction.get(building.faction);
                const counted = isCountedBuilding(building, gameData.buildings);
                if (counted && !seenBuildings.has(entity.id)) {
                    seenBuildings.add(entity.id);
                    st.buildingsBuilt++;
                }
                const hp = entity.getComponent(HealthComponent);
                if (counted && hp?.isDead && !deadBuildings.has(entity.id)) {
                    deadBuildings.add(entity.id);
                    st.buildingsLost++;
                    lossThisTick = true;
                }
                if (entity.active && !entity.destroyed && !building.constructing && !hp?.isDead) {
                    if (!completedByFaction.has(building.faction)) completedByFaction.set(building.faction, new Set());
                    const set = completedByFaction.get(building.faction);
                    set.add(building.buildingType);
                    set.add(roleOf(building.buildingType, gameData.buildings, building.faction, "buildings"));
                }
                continue;
            }
            const unit = entity.getComponent(UnitComponent);
            if (unit && statsByFaction.has(unit.faction)) {
                const air = entity.getComponent(AircraftComponent);
                if (air && (air.state === AIR_STATES.OFF_MAP_PASS || air.state === AIR_STATES.COMPLETE)) continue;
                const st = statsByFaction.get(unit.faction);
                if (!seenUnits.has(entity.id)) {
                    seenUnits.add(entity.id);
                    st.unitsBuilt++;
                }
                const hp = entity.getComponent(HealthComponent);
                if (hp?.isDead && !deadUnits.has(entity.id)) {
                    noteLoss(entity, unit);
                    deadUnits.add(entity.id);
                    st.unitsLost++;
                    lossThisTick = true;
                }
            }
        }

        for (const f of factions) {
            const st = statsByFaction.get(f);
            const currStock = sumStock(match, f);
            const prevStock = lastStockByFaction.get(f) ?? currStock;
            if (currStock > prevStock) st.resourcesGathered += currStock - prevStock;
            else if (currStock < prevStock) st.resourcesSpent += prevStock - currStock;
            lastStockByFaction.set(f, currStock);

            const currCrystal = Number(getFactionResources(match, f)?.crystal) || 0;
            const prevCrystal = lastCrystalByFaction.get(f) ?? currCrystal;
            if (currCrystal > prevCrystal) st.crystalGathered += currCrystal - prevCrystal;
            lastCrystalByFaction.set(f, currCrystal);

            const executor = executorByFaction.get(f);
            const completed = completedByFaction.get(f);
            const completedRoles = new Set([...(completed || [])].map((id) => roleOf(id, gameData.buildings, f, "buildings")));
            st.hasHeadquarters = Boolean(completed && (completedRoles.has("hq") || completed.has("headquarters")));
            if (completed && (completedRoles.has("refinery") || completed.has("dropoff"))) st.refineryBuilt = true;
            if (st.tier2ReachedAtMs === null && executor && completed && executor.hasReachedTier2(completed)) {
                st.tier2ReachedAtMs = Math.round(world.simTimeMs);
            }
            const openTier = baseSystem.currentTierOf(f);
            if (openTier > st.maxTierReached) st.maxTierReached = openTier;
            if (st.tier2ResearchedAtMs === null && openTier >= 2) {
                st.tier2ResearchedAtMs = Math.round(world.simTimeMs);
            }
        }

        if (lossThisTick || world.tick % 5 === 0 || world.simTimeMs >= maxMs) {
            const evalRes = evaluateMatchOutcome({
                world,
                match,
                winCondition,
                players: playerEntries,
                playerFaction: null,
                knownSides,
                singlePlayer: false,
                buildingDefs: gameData.buildings,
                unitDefs: gameData.units
            });
            if (evalRes.over) {
                winner = evalRes.winner;
                outcome = evalRes.outcome;
                reason = evalRes.reason === "destroy-buildings" ? "buildings-destroyed" : evalRes.reason;
                break;
            }
            if (
                Number.isFinite(stopAfterTier2Minutes)
                && stopAfterTier2Minutes > 0
                && world.simTimeMs >= stopAfterTier2Minutes * 60 * 1000
                && factions.every((f) => statsByFaction.get(f)?.tier2ReachedAtMs !== null)
            ) {
                outcome = "milestone";
                reason = "tier2-milestone";
                break;
            }
            if (typeof stopWhen === "function" && stopWhen({ world, match, statsByFaction })) {
                outcome = "milestone";
                reason = "stop-when";
                break;
            }
        }
    }

    const stats = {};
    for (const f of factions) {
        const s = statsByFaction.get(f);
        stats[f] = {
            ...s,
            damageDealt: Math.round(s.damageDealt),
            resourcesGathered: Math.round(s.resourcesGathered),
            resourcesSpent: Math.round(s.resourcesSpent)
        };
    }

    const durationMs = Math.round(world.simTimeMs);
    const ticks = world.tick;
    const setEnd = match.setEnd;
    skirmishAI.destroy();
    world.destroy();

    return {
        seed,
        winner,
        outcome,
        reason,
        durationMs,
        durationSeconds: Number((durationMs / 1000).toFixed(1)),
        ticks,
        factions: [...factions],
        stats,
        ...(setEnd ? { setEnd } : {}),
        warningsByFaction
    };
}

/** Summarize a list of completed headless match results. */
export function summarizeHeadlessMatches(matches) {
    const winsByFaction = {};
    let completedCount = 0;
    let totalDurationMs = 0;
    let maxDurationMs = 0;

    for (const m of matches) {
        if (m.outcome === "victory" && m.winner) {
            completedCount++;
            winsByFaction[m.winner] = (winsByFaction[m.winner] || 0) + 1;
        }
        totalDurationMs += m.durationMs;
        if (m.durationMs > maxDurationMs) maxDurationMs = m.durationMs;
    }

    return {
        matches,
        completedCount,
        allFinishedInTime: matches.every((m) => m.outcome === "victory"),
        winsByFaction,
        averageDurationMs: matches.length ? Math.round(totalDurationMs / matches.length) : 0,
        maxDurationMs
    };
}

/** Run a batch of headless matches across multiple seeds synchronously and summarize outcomes. */
export function runHeadlessBatch(seeds, options = {}) {
    const matches = seeds.map((seed) => runHeadlessMatch({ ...options, seed }));
    return summarizeHeadlessMatches(matches);
}

const MAP_OVERRIDE_KEYS = ["buildingDefs", "unitDefs", "weapons", "warheads", "armour", "factions"];

function serializeWorkerJob(job = {}) {
    const out = { ...job };
    for (const key of MAP_OVERRIDE_KEYS) {
        if (out[key] instanceof Map) out[key] = Object.fromEntries(out[key]);
    }
    return out;
}

/**
 * Run headless matches across a bounded pool of native Node ESM worker processes
 * to avoid `babel-jest` VM slowdown while executing full real match ECS systems.
 */
export async function runHeadlessMatchesParallel(jobs, { concurrency } = {}) {
    if (!Array.isArray(jobs) || jobs.length === 0) return [];
    const defaultWorkers = process.env.JEST_WORKER_ID ? 2 : Math.min(4, os.cpus()?.length || 2);
    const workerCount = Math.max(1, Math.min(jobs.length, Number(concurrency) || defaultWorkers));
    const workerPath = path.resolve(process.cwd(), "src/ai/headless/headlessWorker.js");

    return new Promise((resolve, reject) => {
        const results = new Array(jobs.length);
        const procs = [];
        let next = 0;
        let done = 0;
        let settled = false;

        const cleanup = () => {
            for (const p of procs) {
                if (!p.killed && p.exitCode === null) p.kill();
            }
        };
        const fail = (err) => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(err);
        };
        const dispatch = (proc) => {
            if (next < jobs.length) {
                const idx = next++;
                proc.stdin.write(`${JSON.stringify({ idx, opts: serializeWorkerJob(jobs[idx]) })}\n`);
            } else {
                proc.stdin.end();
            }
        };

        for (let i = 0; i < workerCount; i++) {
            const proc = spawn(process.execPath, [workerPath], {
                cwd: process.cwd(),
                stdio: ["pipe", "pipe", "pipe"]
            });
            procs.push(proc);
            let buf = "";
            let stderr = "";

            proc.stderr.on("data", (chunk) => {
                stderr += chunk.toString();
            });
            proc.stdout.on("data", (chunk) => {
                if (settled) return;
                buf += chunk.toString();
                let nl;
                while ((nl = buf.indexOf("\n")) >= 0) {
                    const line = buf.slice(0, nl);
                    buf = buf.slice(nl + 1);
                    if (!line.trim()) continue;
                    let msg;
                    try {
                        msg = JSON.parse(line);
                    } catch (err) {
                        fail(new Error(`Invalid worker output: ${err.message}\n${line}`));
                        return;
                    }
                    results[msg.idx] = msg.res;
                    done++;
                    if (done === jobs.length) {
                        settled = true;
                        cleanup();
                        resolve(results);
                        return;
                    }
                    dispatch(proc);
                }
            });
            proc.on("error", fail);
            proc.on("exit", (code) => {
                if (!settled && done < jobs.length && code !== 0) {
                    fail(new Error(`Headless worker exited with code ${code}${stderr ? `: ${stderr.trim()}` : ""}`));
                }
            });
            dispatch(proc);
        }
    });
}

/** Run a batch of headless matches in parallel native Node workers and summarize outcomes. */
export async function runHeadlessBatchParallel(seeds, options = {}) {
    const { concurrency, ...matchOptions } = options;
    const matches = await runHeadlessMatchesParallel(
        seeds.map((seed) => ({ ...matchOptions, seed })),
        { concurrency }
    );
    return summarizeHeadlessMatches(matches);
}
