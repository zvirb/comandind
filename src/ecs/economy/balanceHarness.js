/**
 * Deterministic 2-hour resource balance harness and crystal audit (EC59).
 *
 * Runs real match ECS systems on compact 64x64 skirmish maps across all 4 tech
 * tiers ([0, 30, 60, 90] minutes), separating earned income from trades and
 * energy conversions, sampling stock every 10s, and checking the EC59 gate:
 * - No material used by a tier lies unused for > 5 minutes of its earned income.
 * - No material used by a tier is empty (<= 0) for > 25% of the tier window.
 *
 * Pure Node/ESM simulation (zero DOM, PIXI, wall-clock timers, or Math.random).
 * Reusable by QA03 and QA06.
 */

import { STREET_TILES } from "../building/streets.js";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createNoise2D } from "simplex-noise";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { createRngFn } from "../../core/seededRandom.js";
import { resolveForFaction, roleOf } from "../../data/capabilities.js";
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
import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { RepairSystem } from "../combat/RepairSystem.js";
import { SpecialistAndHeroSystem } from "../combat/SpecialistAndHeroSystem.js";
import { resolveWarheads } from "../combat/damage.js";
import { resolveWeapons } from "../combat/weapons.js";
import { Entity } from "../Entity.js";
import { EntityFactory } from "../EntityFactory.js";
import { SupplySystem } from "../supply/SupplySystem.js";
import { FuelComponent } from "../supply/fuel.js";
import { MovementSystem, UnitMovementSystem } from "../System.js";
import { World } from "../World.js";
import { BaseBuildingSystem } from "../building/BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../building/BuildingProgressSystem.js";
import { tierSpec } from "../building/techTree.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import { blocksHaulRamp, overlappingRefineryDock } from "../keepClearZones.js";
import { BaseStockSystem } from "./BaseStockSystem.js";
import { MatchEconomy } from "./MatchEconomy.js";
import { PollutionSystem } from "./PollutionSystem.js";
import { PowerSystem } from "./PowerSystem.js";
import { TransportSystem } from "./TransportSystem.js";
import { createMatchState, getFactionResources, getStartingUnitSpecs } from "../../game/matchState.js";
import { placeMapFeatures } from "../../map/mapFeatures.js";
import { placeStripMineSites } from "../../map/stripMines.js";
import { DEFAULT_TILE_SIZE, TileMap } from "../../map/TileMap.js";
import { DEFAULT_FAIRNESS_RADIUS, PLAYER_COUNTS, ResourcePlacer, normalizeSeed } from "../../mapgen/index.js";
import { START_DISTANCE, expansionFields, skirmishTerrain } from "../../mapgen/SkirmishTerrain.js";
import { baseTile, tileKind } from "../../mapgen/TileIds.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { SkirmishMatchAI } from "../../ai/SkirmishMatchAI.js";

const DEFAULT_TICK_HZ = 5;
const SAMPLE_EVERY_SEC = 10;
const AI_STEP_EVERY_SEC = 1;
const ATTRITION_EVERY_SEC = 4;
const GARRISON_COMBAT_CAP = 5;
const DEFAULT_MAP_TILES = 64;
const STARTING_AREA_SIZE = 8;
const STARTING_EDGE_MARGIN = 12;
const MINE_CLEAR_MARGIN = 4;

const TIER_GATEWAY_BUILDINGS = Object.freeze({
    2: ["refinery", "factory", "farm", "power-adv"],
    3: ["radar", "airfield"],
    4: ["tech", "repair"]
});

let cachedRawData = null;

export function loadBalanceRawData() {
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

function createBalanceGameData(overrides = {}) {
    const defaults = loadBalanceRawData();
    const normalWarheads = toNormalizedMap(overrides.warheads, defaults.warheads);
    const weapons = resolveWarheads(toNormalizedMap(overrides.weapons, defaults.weapons), normalWarheads);
    const armour = toNormalizedMap(overrides.armour, defaults.armour);
    const factions = toNormalizedMap(overrides.factions, defaults.factions);
    const units = ensureWeaponsResolved(toNormalizedMap(overrides.units ?? overrides.unitDefs, defaults.units), weapons);
    const buildings = ensureWeaponsResolved(toNormalizedMap(overrides.buildings ?? overrides.buildingDefs, defaults.buildings), weapons);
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

function generateBalanceMap({ seed, width = DEFAULT_MAP_TILES, height = DEFAULT_MAP_TILES, biome = "temperate" }) {
    const normSeed = normalizeSeed(seed);
    const playerCount = PLAYER_COUNTS[0];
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

function emptyResourceMap() {
    const out = {};
    for (const id of RESOURCE_IDS) out[id] = 0;
    return out;
}

/**
 * Determine which resources are actually spent in a given tech tier (1..4)
 * across buildings, units, upgrades, and lines for a faction.
 */
export function usedResourcesByTier(buildingDefs, unitDefs, rules = {}, faction = null) {
    const byTier = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set() };
    const collect = (tier, costs, factions) => {
        if (!costs || typeof costs !== "object") return;
        if (faction && Array.isArray(factions) && !factions.includes(faction)) return;
        const t = Math.max(1, Math.min(4, Number(tier) || 1));
        for (const [res, amt] of Object.entries(costs)) {
            if (Number(amt) > 0 && RESOURCE_IDS.includes(res)) {
                for (let k = t; k <= 4; k++) byTier[k].add(res);
            }
        }
    };
    const entries = (defs) => (defs instanceof Map ? [...defs.values()] : Object.values(defs || {}));
    for (const b of entries(buildingDefs)) collect(b.tier, b.costs, b.factions);
    for (const u of entries(unitDefs)) collect(u.tier, u.costs, u.factions);
    for (const up of Object.values(rules?.upgrades || {})) collect(up.tier, up.costs, up.factions);
    for (const targetTier of [2, 3, 4]) {
        const spec = tierSpec(rules?.techTiers, targetTier);
        collect(Math.max(1, targetTier - 1), spec.costs, null);
    }
    return {
        1: [...byTier[1]].sort(),
        2: [...byTier[2]].sort(),
        3: [...byTier[3]].sort(),
        4: [...byTier[4]].sort()
    };
}

/** The nearest free place, `lane` tiles away from every other building. */
function findFreeBuildSpot(world, tileMap, buildingDefs, type, originTx, originTy, lane = 1) {
    const def = buildingDefs.get(type);
    if (!def) return null;
    const w = def.width || 2;
    const h = def.height || 2;
    const occupied = [];
    for (const entity of world.entities) {
        if (!entity.active || entity.destroyed) continue;
        const b = entity.getComponent(BuildingComponent);
        const tr = entity.getComponent(TransformComponent);
        if (!b || !tr) continue;
        const bw = Math.round((b.footprintWidth || tileMap.tileSize) / tileMap.tileSize);
        const bh = Math.round((b.footprintHeight || tileMap.tileSize) / tileMap.tileSize);
        occupied.push({
            x0: Math.floor(tr.x / tileMap.tileSize - bw / 2),
            y0: Math.floor(tr.y / tileMap.tileSize - bh / 2),
            x1: Math.ceil(tr.x / tileMap.tileSize + bw / 2),
            y1: Math.ceil(tr.y / tileMap.tileSize + bh / 2)
        });
    }
    const maxR = 16;
    for (let r = 3; r <= maxR; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const tx = originTx + dx;
                const ty = originTy + dy;
                if (tx < 2 || ty < 2 || tx + w >= tileMap.width - 2 || ty + h >= tileMap.height - 2) continue;
                const x0 = tx - lane;
                const y0 = ty - lane;
                const x1 = tx + w + lane;
                const y1 = ty + h + lane;
                if (occupied.some((o) => x0 < o.x1 && x1 > o.x0 && y0 < o.y1 && y1 > o.y0)) continue;
                // A driveable pit or haul ramp is not a legal building site.
                // Keep the two-tile truck approach clear when forcing a tier open.
                if (!tileMap.isBuildable(tx, ty, w, h)) continue;
                if (overlappingRefineryDock({ tx, ty, width: w, height: h }, world.entities, tileMap.tileSize)) continue;
                if (blocksHaulRamp(tileMap, tx, ty, w, h)) continue;
                return {
                    x: (tx + w / 2) * tileMap.tileSize,
                    y: (ty + h / 2) * tileMap.tileSize
                };
            }
        }
    }
    return null;
}

/**
 * Run a single 2-hour balance simulation for one `(seed, faction)` across all 4
 * tech tier windows using real match ECS systems.
 */
export function runBalanceSimulation({
    seed = 101,
    faction = "factionA",
    maxGameMinutes = 120,
    tierOpenMinutes = [0, 30, 60, 90],
    mapTiles = DEFAULT_MAP_TILES,
    difficulty = "hard",
    biome = "temperate",
    enableAttrition = true,
    tickHz = DEFAULT_TICK_HZ,
    onSample = null,
    overrides = {}
} = {}) {
    Entity.nextId = 1;
    const dtSec = 1 / Math.max(1, Number(tickHz) || DEFAULT_TICK_HZ);
    const gameData = createBalanceGameData(overrides);
    const tileSize = gameData.getTileSize();
    const mapData = generateBalanceMap({ seed, width: mapTiles, height: mapTiles, biome });
    const tileGrid = mapDataToTileGrid(mapData, tileSize);
    tileGrid.stripMines = JSON.parse(JSON.stringify(tileGrid.stripMines || []));
    tileGrid.dieselSeeps = JSON.parse(JSON.stringify(tileGrid.dieselSeeps || []));
    const tileMap = TileMap.fromTileGrid(tileGrid);

    const world = new World();
    const match = createMatchState({
        startingCredits: gameData.rules.startingCredits,
        startingResources: gameData.rules.startingResources,
        factions: [faction],
        timeOfDay: "cycle"
    });
    const commandSystem = new CommandSystem({ defaultPlayerId: faction });
    const entityFactory = new EntityFactory(world, gameData, null, { headless: true });

    world.addSystem(new MovementSystem(world));
    const pathfindingSystem = new PathfindingSystem(world, tileMap);
    pathfindingSystem.prepare(gameData.getAvailableUnits().map((u) => ({
        movementClass: movementClassOf(u),
        navWidth: navWidthOf(u)
    })));
    world.addSystem(pathfindingSystem);
    world.addSystem(new UnitMovementSystem(world));

    const powerSystem = new PowerSystem(world, {
        buildingDefs: gameData.buildings,
        tileSize,
        match,
        rules: gameData.rules,
        factions: [faction]
    });
    const energyEarned = emptyResourceMap();
    const origStoreEnergy = powerSystem._storeEnergy.bind(powerSystem);
    powerSystem._storeEnergy = function wrappedStoreEnergy(building, side, type, carry, ms, seconds, opts = {}) {
        const before = Number(getFactionResources(this.match, side)?.[type]) || 0;
        origStoreEnergy(building, side, type, carry, ms, seconds, opts);
        const after = Number(getFactionResources(this.match, side)?.[type]) || 0;
        if (side === faction && after > before) energyEarned[type] += after - before;
    };
    world.addSystem(new BaseStockSystem(world, { match, tileSize, buildingDefs: gameData.buildings }));
    world.addSystem(powerSystem);
    world.addSystem(new PollutionSystem(world, {
        match,
        buildingDefs: gameData.buildings,
        rules: gameData.rules.smog,
        getMap: () => tileMap
    }));
    const progressSystem = new BuildingProgressSystem(world, { match, tileSize, buildingDefs: gameData.buildings });
    const refundIn = emptyResourceMap();
    const origFinishSale = progressSystem.finishSale.bind(progressSystem);
    progressSystem.finishSale = function wrappedFinishSale(entity, building) {
        const before = { ...getFactionResources(this.match, faction) };
        origFinishSale(entity, building);
        const after = getFactionResources(this.match, faction);
        for (const id of RESOURCE_IDS) {
            const d = (Number(after[id]) || 0) - (Number(before[id]) || 0);
            if (d > 0) refundIn[id] += d;
        }
    };
    world.addSystem(progressSystem);
    world.addSystem(new RepairSystem(world, { match, rules: gameData.rules.repair, tileSize }));
    world.addSystem(new SpecialistAndHeroSystem(world, { tileSize }));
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
    const pipeEarned = emptyResourceMap();
    const origPumpFromRig = transportSystem.pumpFromRig.bind(transportSystem);
    transportSystem.pumpFromRig = function wrappedPumpFromRig(side, line, info, seconds) {
        const before = Number(getFactionResources(this.match, side)?.diesel) || 0;
        origPumpFromRig(side, line, info, seconds);
        const after = Number(getFactionResources(this.match, side)?.diesel) || 0;
        if (side === faction && after > before) pipeEarned.diesel += after - before;
    };
    world.addSystem(transportSystem);
    const economy = new MatchEconomy({
        world,
        match,
        tileMap,
        terrain: { grid: tileGrid, invalidateTile() {} },
        entityFactory,
        pathfinding: pathfindingSystem
    });
    const startPos = mapData.startingPositions[0];
    if (Array.isArray(tileGrid.wildHerds) && tileGrid.wildHerds.length > 2) {
        tileGrid.wildHerds = [...tileGrid.wildHerds]
            .sort((a, b) => Math.hypot(a.x - startPos.x, a.y - startPos.y) - Math.hypot(b.x - startPos.x, b.y - startPos.y))
            .slice(0, 2);
    }
    baseSystem.onFarmUpgraded = (farm) => economy.herds.stock(farm);
    economy.populate(mapData.resources, biome);
    const supplySystem = new SupplySystem(world, {
        match,
        rules: gameData.rules.supply,
        upgrades: gameData.rules.upgrades,
        tileMap
    });
    world.addSystem(supplySystem);

    const loadout = startingLoadoutForFaction(gameData.units, faction);
    for (const spec of getStartingUnitSpecs({ startPosition: startPos, faction, tileSize, loadout })) {
        entityFactory.createUnit(spec.unitId, spec.x, spec.y, faction);
    }

    // Precompute 6 passable garrison staging spots 8-11 tiles from startPos so combat units never block producer exits.
    const stagingSpots = [];
    for (let i = 0; i < 24 && stagingSpots.length < 6; i++) {
        const angle = (i / 24) * Math.PI * 2;
        const distTiles = 8 + (i % 4);
        const tx = Math.max(2, Math.min(tileMap.width - 3, Math.round(startPos.x + Math.cos(angle) * distTiles)));
        const ty = Math.max(2, Math.min(tileMap.height - 3, Math.round(startPos.y + Math.sin(angle) * distTiles)));
        if (tileMap.isPassable(tx, ty, "wheeled")) {
            stagingSpots.push({ x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize });
        }
    }
    if (stagingSpots.length === 0) {
        stagingSpots.push({ x: (startPos.x + 0.5) * tileSize, y: (startPos.y + 0.5) * tileSize });
    }
    let nextStageIdx = 0;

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
        startingPositions: [startPos],
        players: [{ faction, isHuman: false, aiDifficulty: difficulty, enableMicro: false }],
        humanPlayerFaction: null,
        seed: mapData.metadata.seed,
        buildOrders: gameData.buildOrders,
        applyStartingBonus: false
    });

    const tradeIn = emptyResourceMap();
    const tradeOut = emptyResourceMap();
    const spent = emptyResourceMap();
    const earnedTotal = emptyResourceMap();
    const recordTradeEvent = (event) => {
        if (event?.type === COMMAND_TYPES.TRADE_RESOURCES) {
            const count = Number(event.count) || 1;
            const giveAmt = (Number(event.ratio) || 4) * count;
            if (event.giveType in tradeOut) tradeOut[event.giveType] += giveAmt;
            if (event.receiveType in tradeIn) tradeIn[event.receiveType] += count;
        } else if (event?.type === COMMAND_TYPES.CONVERT_ENERGY) {
            if (event.mode === "dirty") {
                // Burning diesel in a dirty power plant is energy production, not a bank trade.
                energyEarned["dirty-energy"] += 3;
            }
        }
    };

    // Tier tracking buckets: [0..30m], [30..60m], [60..90m], [90..120m]
    const tierBoundariesSec = [...tierOpenMinutes.slice(1), maxGameMinutes].map((m) => m * 60);
    const createBucket = (tier) => ({
        tier,
        samples: 0,
        stockSum: emptyResourceMap(),
        stockMax: emptyResourceMap(),
        emptySamples: emptyResourceMap(),
        blockedSamples: emptyResourceMap(),
        earnedStart: emptyResourceMap(),
        earnedEnd: emptyResourceMap(),
        tradeInStart: emptyResourceMap(),
        tradeInEnd: emptyResourceMap(),
        tradeOutStart: emptyResourceMap(),
        tradeOutEnd: emptyResourceMap(),
        spentStart: emptyResourceMap(),
        spentEnd: emptyResourceMap(),
        unitsBuilt: 0,
        unitsLost: 0,
        buildingsForced: []
    });
    const buckets = [1, 2, 3, 4].map((t) => createBucket(t));
    const openedTiers = new Set([1]);
    let currentTierIdx = 0;
    let prevStock = { ...getFactionResources(match, faction) };
    let prevHarvCrystal = 0;
    let prevTruckByType = {};
    let prevFoodDelivered = 0;
    let prevEnergyEarned = emptyResourceMap();
    let prevPipeEarned = emptyResourceMap();
    let prevTradeIn = emptyResourceMap();
    let prevTradeOut = emptyResourceMap();
    let prevRefundIn = emptyResourceMap();
    let seenUnitIds = new Set();
    let unitsBuiltTotal = 0;
    let unitsLostTotal = 0;
    let currentForcedBuildings = [];

    const ensureTierOpen = (tier) => {
        if (openedTiers.has(tier)) return;
        openedTiers.add(tier);
        const owned = new Set();
        let origin = { tx: startPos.x, ty: startPos.y };
        for (const entity of world.entities) {
            if (!entity.active || entity.destroyed) continue;
            const b = entity.getComponent(BuildingComponent);
            if (!b || (b.playerId ?? b.faction) !== faction) continue;
            const role = roleOf(b.buildingType, gameData.buildings, faction, "buildings");
            owned.add(role);
            if (role === "hq") {
                const tr = entity.getComponent(TransformComponent);
                origin = { tx: Math.floor(tr.x / tileSize), ty: Math.floor(tr.y / tileSize) };
            }
        }
        const needed = TIER_GATEWAY_BUILDINGS[tier] || [];
        for (const role of needed) {
            if (owned.has(role)) continue;
            const bType = resolveForFaction(role, "buildings", faction, gameData.buildings) ?? role;
            // With a street to its neighbours, as a computer player would build it, so that metal trucks still get through
            const spot = findFreeBuildSpot(world, tileMap, gameData.buildings, bType, origin.tx, origin.ty, STREET_TILES);
            if (!spot) continue;
            const created = entityFactory.createBuilding(bType, spot.x, spot.y, faction);
            if (created) {
                const bc = created.getComponent(BuildingComponent);
                if (bc) bc.constructing = false;
                if (role === "farm") economy.herds.stock(created);
                currentForcedBuildings.push(bType);
                owned.add(role);
            }
        }
        baseSystem.markTierResearched(faction, tier);
    };

    const maxTicks = Math.round(maxGameMinutes * 60 / dtSec);
    const sampleTicks = Math.max(1, Math.round(SAMPLE_EVERY_SEC / dtSec));
    const aiTicks = Math.max(1, Math.round(AI_STEP_EVERY_SEC / dtSec));
    const attritionTicks = Math.max(1, Math.round(ATTRITION_EVERY_SEC / dtSec));
    let activePool = getFactionResources(match, faction);

    const copyResourceMap = (dst, src) => {
        for (const id of RESOURCE_IDS) dst[id] = Number(src?.[id]) || 0;
    };
    const recordFlowDelta = () => {
        const curr = getFactionResources(match, faction);
        const prodCrystal = Number(economy.harvesterSystem.economicStats?.deliveredByType?.crystal) || 0;
        const prodFood = Number(economy.foodHarvesterSystem.stats?.totalDelivered) || 0;
        const truckMap = economy.truckSystem.stats?.deliveredByType || {};
        for (const id of RESOURCE_IDS) {
            const cVal = Number(curr[id]) || 0;
            const dStock = cVal - (prevStock[id] || 0);
            const dProd = id === "crystal"
                ? prodCrystal - prevHarvCrystal
                : (id === "food"
                    ? prodFood - prevFoodDelivered
                    : (id === "dirty-energy" || id === "clean-energy"
                        ? energyEarned[id] - prevEnergyEarned[id]
                        : (Number(truckMap[id]) || 0) - (prevTruckByType[id] || 0) + (id === "diesel" ? pipeEarned.diesel - prevPipeEarned.diesel : 0)));
            const dTradeIn = tradeIn[id] - prevTradeIn[id];
            const dTradeOut = tradeOut[id] - prevTradeOut[id];
            const dRefundIn = refundIn[id] - prevRefundIn[id];
            const netDelta = dStock - dTradeIn + dTradeOut - dRefundIn;
            const dEarned = Math.max(dProd, netDelta);
            const dSpent = Math.max(0, dEarned - netDelta);
            earnedTotal[id] += dEarned;
            spent[id] += dSpent;
            prevStock[id] = cVal;
            prevTradeIn[id] = tradeIn[id];
            prevTradeOut[id] = tradeOut[id];
            prevRefundIn[id] = refundIn[id];
            if (id !== "crystal" && id !== "food" && id !== "dirty-energy" && id !== "clean-energy") {
                prevTruckByType[id] = Number(truckMap[id]) || 0;
            }
        }
        prevHarvCrystal = prodCrystal;
        prevFoodDelivered = prodFood;
        prevEnergyEarned["dirty-energy"] = energyEarned["dirty-energy"];
        prevEnergyEarned["clean-energy"] = energyEarned["clean-energy"];
        prevPipeEarned.diesel = pipeEarned.diesel;
        activePool = curr;
    };

    const ctrl = skirmishAI.controllers[0];
    for (let tick = 1; tick <= maxTicks; tick++) {
        const simSec = tick * dtSec;
        while (currentTierIdx < 3 && simSec >= tierBoundariesSec[currentTierIdx]) {
            recordFlowDelta();
            const prevBucket = buckets[currentTierIdx];
            copyResourceMap(prevBucket.earnedEnd, earnedTotal);
            copyResourceMap(prevBucket.tradeInEnd, tradeIn);
            copyResourceMap(prevBucket.tradeOutEnd, tradeOut);
            copyResourceMap(prevBucket.spentEnd, spent);
            prevBucket.unitsBuilt = unitsBuiltTotal - prevBucket.unitsBuilt;
            prevBucket.unitsLost = unitsLostTotal - prevBucket.unitsLost;
            prevBucket.buildingsForced = currentForcedBuildings;
            currentForcedBuildings = [];

            currentTierIdx++;
            ensureTierOpen(currentTierIdx + 1);

            const nextBucket = buckets[currentTierIdx];
            copyResourceMap(nextBucket.earnedStart, earnedTotal);
            copyResourceMap(nextBucket.tradeInStart, tradeIn);
            copyResourceMap(nextBucket.tradeOutStart, tradeOut);
            copyResourceMap(nextBucket.spentStart, spent);
            nextBucket.unitsBuilt = unitsBuiltTotal;
            nextBucket.unitsLost = unitsLostTotal;
        }

        if (ctrl && (tick === 1 || tick % aiTicks === 0)) {
            skirmishAI._stepOpeningUnits(ctrl, world.simTimeMs, world.tick);
            skirmishAI._stepBaseBuilding(ctrl, world.simTimeMs, world.tick);
        }
        commandSystem.processTick(world.tick + 1, {
            world,
            match,
            buildingDefs: gameData.buildings,
            pathfindingSystem,
            supplySystem,
            sellBuilding: (entity) => progressSystem.sell(entity),
            onEvent: (event) => {
                recordTradeEvent(event);
                baseSystem.handleCommand(event);
            }
        });
        world.update(dtSec);
        if (tick === 1 || tick % aiTicks === 0) recordFlowDelta();

        if (enableAttrition && tick % attritionTicks === 0) {
            const producerPositions = [];
            for (const entity of world.entities) {
                if (!entity.active || entity.destroyed) continue;
                const b = entity.getComponent(BuildingComponent);
                if (!b || (b.playerId ?? b.faction) !== faction) continue;
                if (b.buildingType === "barracks" || b.buildingType === "factory" || b.buildingType === "airfield") {
                    const btr = entity.getComponent(TransformComponent);
                    if (btr) producerPositions.push(btr);
                }
            }
            const combatUnits = [];
            for (const entity of world.entities) {
                if (!entity.active || entity.destroyed) continue;
                const u = entity.getComponent(UnitComponent);
                if (!u || (u.playerId ?? u.faction) !== faction) continue;
                const isNew = !seenUnitIds.has(entity.id);
                if (isNew) {
                    seenUnitIds.add(entity.id);
                    unitsBuiltTotal++;
                }
                const def = gameData.units.get(u.unitType);
                if (!def?.weapon) continue;
                combatUnits.push(entity);
                const tr = entity.getComponent(TransformComponent);
                const nearProducer = tr && producerPositions.some((p) => Math.hypot(tr.x - p.x, tr.y - p.y) <= 4 * tileSize);
                if (tr && (isNew || nearProducer)) {
                    const spot = stagingSpots[nextStageIdx % stagingSpots.length];
                    nextStageIdx++;
                    tr.x = spot.x;
                    tr.y = spot.y;
                    tr.prevX = spot.x;
                    tr.prevY = spot.y;
                }
                const move = entity.getComponent(MovementComponent);
                if (move?.isMoving) move.stop();
                const fuel = entity.getComponent(FuelComponent);
                if (fuel) fuel.burn(1.5);
            }
            combatUnits.sort((a, b) => a.id - b.id);
            const excess = combatUnits.length - GARRISON_COMBAT_CAP;
            for (let i = 0; i < excess; i++) {
                combatUnits[i].active = false;
                unitsLostTotal++;
            }
            if (combatUnits.length > 0) {
                const victim = combatUnits[combatUnits.length - 1];
                const hp = victim.getComponent(HealthComponent);
                if (hp && !hp.isDead && hp.currentHealth > hp.maxHealth * 0.7) {
                    hp.takeDamage(Math.round(hp.maxHealth * 0.15));
                }
            }
        }

        if (tick % sampleTicks === 0) {
            const bucket = buckets[currentTierIdx];
            onSample?.({ world, tileMap, economy, pathfindingSystem, tier: bucket.tier });
            bucket.samples++;
            const yard = baseSystem.yardOf(faction);
            const blockedSet = new Set();
            for (const q of [yard.queue, ...Object.values(yard.unitQueues || {})]) {
                const head = q?.items?.[0];
                if (head?.paused && head.costs) {
                    for (const [res, amt] of Object.entries(head.costs)) {
                        if (Number(amt) > 0 && (Number(activePool[res]) || 0) < Number(amt)) {
                            blockedSet.add(res);
                        }
                    }
                }
            }
            const activeResearch = baseSystem.researchOf(faction);
            if (activeResearch?.paused && activeResearch.missingResource) {
                blockedSet.add(activeResearch.missingResource);
            }
            for (const id of RESOURCE_IDS) {
                const val = Number(activePool[id]) || 0;
                bucket.stockSum[id] += val;
                if (val > bucket.stockMax[id]) bucket.stockMax[id] = val;
                if (val <= 0) bucket.emptySamples[id]++;
                if (blockedSet.has(id)) bucket.blockedSamples[id]++;
            }
        }
    }

    recordFlowDelta();
    const lastBucket = buckets[currentTierIdx];
    copyResourceMap(lastBucket.earnedEnd, earnedTotal);
    copyResourceMap(lastBucket.tradeInEnd, tradeIn);
    copyResourceMap(lastBucket.tradeOutEnd, tradeOut);
    copyResourceMap(lastBucket.spentEnd, spent);
    lastBucket.unitsBuilt = unitsBuiltTotal - lastBucket.unitsBuilt;
    lastBucket.unitsLost = unitsLostTotal - lastBucket.unitsLost;
    lastBucket.buildingsForced = currentForcedBuildings;

    const usedMap = usedResourcesByTier(gameData.buildings, gameData.units, gameData.rules, faction);
    const tierReports = buckets.map((b, idx) => {
        const windowMin = idx === 0
            ? tierOpenMinutes[1]
            : (idx === 3 ? maxGameMinutes - tierOpenMinutes[3] : tierOpenMinutes[idx + 1] - tierOpenMinutes[idx]);
        const resources = {};
        for (const id of RESOURCE_IDS) {
            const earned = b.earnedEnd[id] - b.earnedStart[id];
            const tIn = b.tradeInEnd[id] - b.tradeInStart[id];
            const tOut = b.tradeOutEnd[id] - b.tradeOutStart[id];
            const sp = b.spentEnd[id] - b.spentStart[id];
            const earnedPerMin = windowMin > 0 ? earned / windowMin : 0;
            const spentPerMin = windowMin > 0 ? sp / windowMin : 0;
            const meanStock = b.samples > 0 ? b.stockSum[id] / b.samples : 0;
            const emptyShare = b.samples > 0 ? b.emptySamples[id] / b.samples : 0;
            const blockedShare = b.samples > 0 ? b.blockedSamples[id] / b.samples : 0;
            const unusedMinutes = earnedPerMin > 0
                ? meanStock / earnedPerMin
                : (meanStock > 0 ? Infinity : 0);
            resources[id] = {
                usedInTier: usedMap[b.tier].includes(id),
                earned: Math.round(earned),
                earnedPerMin: Number(earnedPerMin.toFixed(2)),
                tradeIn: Math.round(tIn),
                tradeOut: Math.round(tOut),
                spent: Math.round(sp),
                spentPerMin: Number(spentPerMin.toFixed(2)),
                meanStock: Number(meanStock.toFixed(2)),
                maxStock: Math.round(b.stockMax[id]),
                emptyShare: Number(emptyShare.toFixed(4)),
                blockedShare: Number(blockedShare.toFixed(4)),
                unusedMinutes: Number.isFinite(unusedMinutes) ? Number(unusedMinutes.toFixed(2)) : null,
                unusedInfinite: !Number.isFinite(unusedMinutes)
            };
        }
        return {
            tier: b.tier,
            windowMinutes: windowMin,
            samples: b.samples,
            unitsBuilt: b.unitsBuilt,
            unitsLost: b.unitsLost,
            buildingsForced: b.buildingsForced,
            resources
        };
    });

    const finalStock = { ...getFactionResources(match, faction) };
    skirmishAI.destroy();
    world.destroy();

    return {
        seed,
        faction,
        maxGameMinutes,
        difficulty,
        finalStock,
        tiers: tierReports
    };
}

/**
 * Audit crystal harvest income across 1, 2, and 4 harvesters on a real map
 * using the live HarvesterAISystem + ResourceFieldSystem.
 */
export function runCrystalAudit({
    seed = 101,
    harvesterCounts = [1, 2, 4],
    minutes = 30,
    mapTiles = DEFAULT_MAP_TILES,
    overrides = {}
} = {}) {
    const gameData = createBalanceGameData(overrides);
    const tileSize = gameData.getTileSize();
    const crystalFieldUnits = gameData.rules?.mining?.crystalFieldUnits ?? 50;
    const results = [];

    for (const count of harvesterCounts) {
        Entity.nextId = 1;
        const mapData = generateBalanceMap({ seed, width: mapTiles, height: mapTiles });
        const tileGrid = mapDataToTileGrid(mapData, tileSize);
        const tileMap = TileMap.fromTileGrid(tileGrid);
        const world = new World();
        const match = createMatchState({
            startingResources: gameData.rules.startingResources,
            factions: ["factionA"]
        });
        const entityFactory = new EntityFactory(world, gameData, null, { headless: true });
        world.addSystem(new MovementSystem(world));
        const pathfinding = new PathfindingSystem(world, tileMap);
        pathfinding.prepare([{ movementClass: "tracked", navWidth: 2 }, { movementClass: "wheeled", navWidth: 1 }]);
        world.addSystem(pathfinding);
        world.addSystem(new UnitMovementSystem(world));
        world.addSystem(new BaseStockSystem(world, { match, tileSize, buildingDefs: gameData.buildings }));
        const economy = new MatchEconomy({
            world,
            match,
            tileMap,
            terrain: { grid: tileGrid, invalidateTile() {} },
            entityFactory,
            pathfinding
        });
        economy.populate(mapData.resources, "temperate");

        const startPos = mapData.startingPositions[0];
        const hq = entityFactory.createBuilding("hq", (startPos.x + 0.5) * tileSize, (startPos.y + 0.5) * tileSize, "factionA");
        if (hq) hq.getComponent(BuildingComponent).constructing = false;
        const refSpot = findFreeBuildSpot(world, tileMap, gameData.buildings, "refinery", startPos.x, startPos.y)
            || { x: (startPos.x + 5.5) * tileSize, y: (startPos.y + 0.5) * tileSize };
        const ref = entityFactory.createBuilding("refinery", refSpot.x, refSpot.y, "factionA");
        if (ref) ref.getComponent(BuildingComponent).constructing = false;

        for (let i = 0; i < count; i++) {
            entityFactory.createUnit(
                "harvester",
                refSpot.x + (i % 2 === 0 ? -2.5 : 2.5) * tileSize,
                refSpot.y + (Math.floor(i / 2) + 2.5) * tileSize,
                "factionA"
            );
        }

        const totalTicks = Math.round(minutes * 60 * DEFAULT_TICK_HZ);
        const dtAudit = 1 / DEFAULT_TICK_HZ;
        for (let t = 0; t < totalTicks; t++) {
            world.update(dtAudit);
        }
        const totalCrystal = Number(economy.harvesterSystem.economicStats?.deliveredByType?.crystal) || 0;
        const trips = Number(economy.harvesterSystem.economicStats?.tripsCompleted) || 0;
        results.push({
            harvesters: count,
            minutes,
            crystalFieldUnits,
            expectedPerFullLoad: Math.max(1, Math.round(700 / crystalFieldUnits)),
            totalCrystal,
            crystalPerMin: Number((totalCrystal / minutes).toFixed(2)),
            crystalPerMinPerHarvester: Number((totalCrystal / minutes / count).toFixed(2)),
            trips,
            avgPerTrip: trips > 0 ? Number((totalCrystal / trips).toFixed(2)) : 0
        });
        world.destroy();
    }
    return results;
}

/**
 * Evaluate the EC59 balance gate across all simulation results.
 * - unusedMinutes <= 5.0 (no material used by a tier lies unused > 5 min of income)
 * - emptyShare <= 0.25 (no material used by a tier is empty > 25% of the time)
 */
export function evaluateBalanceGate(results, { maxUnusedMinutes = 5.0, maxEmptyShare = 0.25 } = {}) {
    const failures = [];
    for (const run of results) {
        for (const tier of run.tiers) {
            for (const [resId, metrics] of Object.entries(tier.resources)) {
                if (!metrics.usedInTier) continue;
                if (metrics.unusedInfinite || metrics.unusedMinutes > maxUnusedMinutes) {
                    failures.push({
                        seed: run.seed,
                        faction: run.faction,
                        tier: tier.tier,
                        resource: resId,
                        check: "unusedMinutes",
                        value: metrics.unusedInfinite ? "Infinity" : metrics.unusedMinutes,
                        limit: maxUnusedMinutes,
                        earnedPerMin: metrics.earnedPerMin,
                        meanStock: metrics.meanStock
                    });
                }
                if (metrics.emptyShare > maxEmptyShare) {
                    failures.push({
                        seed: run.seed,
                        faction: run.faction,
                        tier: tier.tier,
                        resource: resId,
                        check: "emptyShare",
                        value: metrics.emptyShare,
                        limit: maxEmptyShare,
                        earnedPerMin: metrics.earnedPerMin,
                        spentPerMin: metrics.spentPerMin
                    });
                }
            }
        }
    }
    return {
        passed: failures.length === 0,
        failures
    };
}

/** Run balance simulations across native Node ESM worker processes. */
export async function runBalanceSuiteParallel(jobs, { concurrency } = {}) {
    if (!Array.isArray(jobs) || jobs.length === 0) return [];
    const cpuCount = os.cpus()?.length || 4;
    const defaultWorkers = process.env.CI
        ? Math.max(2, Math.min(3, cpuCount - 1))
        : (process.env.JEST_WORKER_ID ? Math.min(6, cpuCount) : Math.min(10, cpuCount));
    const workerCount = Math.max(1, Math.min(jobs.length, Number(concurrency) || defaultWorkers));
    const workerPath = path.resolve(process.cwd(), "src/ecs/economy/balanceWorker.js");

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
                proc.stdin.write(`${JSON.stringify({ idx, job: jobs[idx] })}\n`);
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
            proc.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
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
                        fail(new Error(`Invalid balance worker output: ${err.message}\n${line}`));
                        return;
                    }
                    if (msg.error) {
                        fail(new Error(`Balance worker error: ${msg.error}`));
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
                    fail(new Error(`Balance worker exited with code ${code}${stderr ? `: ${stderr.trim()}` : ""}`));
                }
            });
            dispatch(proc);
        }
    });
}
