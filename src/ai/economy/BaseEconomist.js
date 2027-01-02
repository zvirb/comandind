/**
 * What a computer player orders at its base in a real match (AI18): the steps of
 * its opening, mines and trucks to pay for them, then an army.
 *
 * It reads the base through `BaseBuildingSystem`, exactly what the build panel
 * shows a player, and answers with the same `BUILD` orders. Pure deterministic
 * module: no DOM, PIXI, clock or Math.random.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { HarvesterComponent, FarmComponent } from "../../ecs/ResourceComponents.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "../../ecs/economy/FoodHarvesterSystem.js";
import { MobileMineComponent, isOilRigEntity } from "../../ecs/economy/MobileMineSystem.js";
import { linesOf } from "../../ecs/economy/NetworkLines.js";
import { getPocketYieldPerMinute, isFiniteStripMineSite } from "../../map/stripMines.js";
import { getOilSeepYieldPerMinute } from "../../map/mapFeatures.js";
import { sideOf } from "../../ecs/combat/targeting.js";
import { isPlantRunning } from "../../ecs/economy/PowerGrid.js";
import { getFactionTradeRatio } from "../../ecs/economy/trade.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { canEndLine, hasBuildingCapability, hasUnitCapability, producerCapabilityForUnit, resolveForFaction, roleOf } from "../../data/capabilities.js";
import { atBase, baseAt, basesOf } from "../../game/baseStocks.js";
import { getFactionResources } from "../../game/matchState.js";
import { FARM_TIERS } from "../../game/resources.js";
import { MAX_SCOUTS, chooseNextCounterUnit } from "../army/ArmyComposer.js";
import { MIN_ROW_TILES } from "./wallRows.js";
import { arePrerequisitesMet } from "../buildOrders/buildOrders.js";

/** A step that can't be paid for this long is left out until it can. */
export const SKIP_AFTER_MS = 60000;
/** A building of the opening that it still can't pay after this long is worth a trade. */
export const TRADE_AFTER_MS = 600000;
/** How much of each a base likes to have, one against the other: what it has least of for this is dug first. */
const LIKED_STOCK = Object.freeze({ steel: 3.0, concrete: 1.8, copper: 1.4 });
/** How many tiles further a mine drives for something the base needs one rank more. */
const TILES_PER_RANK = 60;
/** Oil further than this from the drop-off is left alone: the tankers would drive all day, and nobody guards them. */
const SEEP_REACH_TILES = 60;
/** With less diesel than this in stock while the first rig pumps, a second one is wanted. */
const DIESEL_SHORT = 16;
/** One rig fills more tankers than one can carry off. */
const TANKERS_PER_RIG = 2;
/** After a try to lay a pipe from a rig, the next one waits this long: looking for a way is slow. */
const PIPE_RETRY_MS = 20000;
/** With two trucks for any army, both were empty at once far from home, and vehicles stood dry for minutes. */
const VEHICLES_PER_SUPPLY_TRUCK = 7;
const FOOD_TO_FARM = 28;
/** What a base should always have. Less than this is traded for, from goods it has more than twice this of. */
const TRADE_LEVEL = Object.freeze({ "dirty-energy": 8, food: 8, steel: 12, concrete: 10 });
const DIESEL_TO_BURN = 2;
/** Dirty coal burns from half of the liked energy until there is twice as much: the smoke is not worth more. */
const COAL_UNTIL = 2;
/** The share of its energy level below which a base is stuck. */
const NO_ENERGY = 0.5;
/** Clean energy reserve kept before letting spare clean energy cover dirty-energy costs. */
const CLEAN_RESERVE = 1;
/** High-water marks (~3-4 minutes of stock) above which surplus is rebalanced into the scarcest active material. */
const HIGH_WATER = Object.freeze({ steel: 92, concrete: 55, diesel: 65, copper: 48, food: 36, crystal: 12 });
const REBALANCE_TARGET = Object.freeze({ food: 24, concrete: 32, steel: 48, diesel: 36, copper: 28, crystal: 8 });
const REBALANCE_GOODS = Object.freeze(["food", "steel", "concrete", "diesel", "copper", "crystal"]);
/** What stays in the stock when a mine is paid to dig deeper (EC46), so that the base can go on building meanwhile. */
const DIG_KEEP = Object.freeze({ steel: 16, concrete: 10, diesel: 4, copper: 4 });
/** Before this many armed units stand, metal goes into the army and not into a deeper pit. */
const DIG_MIN_ARMY = 5;
/** It saves up for a deeper mine this long, and if that isn't enough, it spends as usual for as long again. */
const DIG_SAVE_MS = 180000;
const SECOND_BASE_MIN_MS = 480000;
const SECOND_BASE_MIN_ARMY = 8;

/**
 * Single weight table shared by AI41 (difficulty + faction tastes) and AI45
 * (the six computer-player styles). No bonus, discount or extra sight lives here.
 */
export const GROWTH_WEIGHTS = Object.freeze({
    levels: Object.freeze({
        easy: Object.freeze({
            growthStartMs: 420000,
            expandStartMs: 900000,
            maxBases: 1,
            maxMines: 2,
            maxTrucks: 2,
            maxFarms: 2,
            maxFactories: 1,
            maxBarracks: 1,
            gunBase: 1,
            aaBase: 0,
            wallBase: 0,
            surplusBuildShare: 0.95
        }),
        normal: Object.freeze({
            growthStartMs: 180000,
            expandStartMs: 450000,
            maxBases: 2,
            maxMines: 4,
            maxTrucks: 6,
            maxFarms: 3,
            maxFactories: 2,
            maxBarracks: 2,
            gunBase: 3,
            aaBase: 2,
            wallBase: 4,
            surplusBuildShare: 0.55
        }),
        hard: Object.freeze({
            growthStartMs: 120000,
            expandStartMs: 360000,
            maxBases: 2,
            maxMines: 5,
            maxTrucks: 7,
            maxFarms: 3,
            maxFactories: 2,
            maxBarracks: 2,
            gunBase: 4,
            aaBase: 2,
            wallBase: 6,
            surplusBuildShare: 0.45
        }),
        brutal: Object.freeze({
            growthStartMs: 75000,
            expandStartMs: 270000,
            maxBases: 3,
            maxMines: 6,
            maxTrucks: 8,
            maxFarms: 4,
            maxFactories: 3,
            maxBarracks: 2,
            gunBase: 5,
            aaBase: 3,
            wallBase: 8,
            surplusBuildShare: 0.35
        })
    }),
    factions: Object.freeze({
        factionA: Object.freeze({
            // UN Command: walls and guns
            gunMult: 1.35,
            aaMult: 1.0,
            wallMult: 1.75,
            defenceSpacingTiles: 3,
            defenceRingMinTiles: 5,
            defenceRingMaxTiles: 9,
            preferTechFirst: false,
            wallsBesideGuns: true,
            escortCount: 2
        }),
        factionB: Object.freeze({
            // Non-Aligned Liberation Front: many small guns spread out
            gunMult: 1.7,
            aaMult: 1.0,
            wallMult: 0,
            defenceSpacingTiles: 6,
            defenceRingMinTiles: 7,
            defenceRingMaxTiles: 13,
            preferTechFirst: false,
            wallsBesideGuns: false,
            escortCount: 2
        }),
        factionC: Object.freeze({
            // Geneva Energetics Commission: few and dear, tech & AA first
            gunMult: 0.7,
            aaMult: 1.5,
            wallMult: 0.5,
            defenceSpacingTiles: 5,
            defenceRingMinTiles: 5,
            defenceRingMaxTiles: 10,
            preferTechFirst: true,
            wallsBesideGuns: false,
            escortCount: 2
        })
    }),
    styles: Object.freeze({
        default: Object.freeze({ army: 3, defence: 3, economy: 3, order: 3, friends: 3 })
    })
});

/** Combine difficulty level, faction taste, and style weights from `GROWTH_WEIGHTS`. */
export function resolveGrowthPlan(faction, difficultyId = "normal", styleId = "default") {
    const levelKey = GROWTH_WEIGHTS.levels[difficultyId] ? difficultyId : "normal";
    const level = GROWTH_WEIGHTS.levels[levelKey];
    const taste = GROWTH_WEIGHTS.factions[faction] || GROWTH_WEIGHTS.factions.factionA;
    const styleKey = GROWTH_WEIGHTS.styles[styleId] ? styleId : "default";
    const style = GROWTH_WEIGHTS.styles[styleKey];
    const defScale = (style.defence ?? 3) / 3;
    const econScale = (style.economy ?? 3) / 3;
    let wantedTurrets = Math.max(levelKey === "easy" ? 1 : 2, Math.round(level.gunBase * taste.gunMult * defScale));
    const wantedAa = Math.max(levelKey === "easy" ? 0 : 1, Math.round(level.aaBase * taste.aaMult * defScale));
    if (levelKey !== "easy" && wantedTurrets + wantedAa < 4) {
        wantedTurrets = 4 - wantedAa;
    }
    // One whole row at least: fewer pieces close nothing off (AI62)
    const wallShare = Math.round(level.wallBase * taste.wallMult * defScale);
    const wantedWalls = wallShare > 0 ? Math.max(MIN_ROW_TILES, wallShare) : 0;
    const maxMines = Math.max(level.maxMines, Math.round(level.maxMines * econScale));
    return Object.freeze({
        ...level,
        ...taste,
        difficultyId: levelKey,
        faction: GROWTH_WEIGHTS.factions[faction] ? faction : "factionA",
        styleId: styleKey,
        style,
        wantedTurrets,
        wantedAa,
        wantedWalls,
        maxMines
    });
}

/**
 * What a computer player looks after at once, per Q25 difficulty level. No level has a largest army (Q18: no unit cap).
 * The easier two only add to theirs more slowly: `armyStart` units, and `armyPerMinute` more each minute.
 */
export const ECONOMY_BY_DIFFICULTY = Object.freeze({
    easy: Object.freeze({ maxMines: 1, maxTrucks: 2, wantedHarvesters: 0, maxFactories: 1, laysPipes: false, armyStart: 4, armyPerMinute: 0.5, unitsInLine: 1, allowTechTrade: false, proactiveTechTrade: false }),
    normal: Object.freeze({ maxMines: 2, maxTrucks: 3, wantedHarvesters: 1, maxFactories: 1, laysPipes: true, armyStart: 14, armyPerMinute: 1.5, unitsInLine: 1, allowTechTrade: true, proactiveTechTrade: false }),
    hard: Object.freeze({ maxMines: 3, maxTrucks: 6, wantedHarvesters: 2, maxFactories: 2, laysPipes: true, unitsInLine: 2, allowTechTrade: true, proactiveTechTrade: true }),
    brutal: Object.freeze({ maxMines: 3, maxTrucks: 6, wantedHarvesters: 2, maxFactories: 2, laysPipes: true, unitsInLine: 3, allowTechTrade: true, proactiveTechTrade: true })
});
const TECH_TRADE_LEVEL = Object.freeze({ diesel: 4, copper: 3 });
/** How many batches one trade for a missing material gives at most. */
const MAX_TRADE_BATCHES = 4;
const SURPLUS_GOODS = Object.freeze(["food", "steel", "concrete", "diesel", "copper", "crystal"]);

const add = (counts, id, n = 1) => { counts[id] = (counts[id] || 0) + n; };
const isAlive = (entity) => entity.active && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;

/** Everything the faction has, is putting up and has ordered. */
export function takeCensus(world, baseSystem, side, stock = null) {
    const census = {
        owned: {},
        queued: {},
        completed: new Set(),
        mines: [],
        activeMineTypes: new Set(),
        rigs: 0,
        pumping: 0,
        trucks: 0,
        tankers: 0,
        harvesters: 0,
        foodHarvesters: 0,
        combatVehicles: 0,
        army: 0,
        yards: 0,
        builders: 0,
        turrets: 0,
        aaSites: 0,
        guns: 0,
        walls: 0,
        bottleneck: null,
        needsFuel: false
    };
    const bDefs = baseSystem?.buildingDefs;
    const uDefs = baseSystem?.unitDefs;
    const addRoleCounts = (id, count = 1) => {
        const bRole = roleOf(id, bDefs, null, "buildings") ?? id;
        if (bRole === "turret") census.turrets += count;
        else if (bRole === "aa-site") census.aaSites += count;
        else if (bRole === "wall") census.walls += count;
    };
    for (const entity of world.entities) {
        if (!isAlive(entity)) continue;
        const building = entity.getComponent(BuildingComponent);
        if (building && (building.playerId ?? building.faction) === side) {
            add(census.owned, building.buildingType); // also while it goes up, or it would be ordered again
            if (!building.constructing) {
                census.completed.add(building.buildingType);
                if (building.isHeadquarters || hasBuildingCapability(building.buildingType, "headquarters", bDefs)) {
                    census.yards++;
                }
            }
            addRoleCounts(building.buildingType, 1);
        }
        const unit = entity.getComponent(UnitComponent);
        if (!unit || (unit.playerId ?? unit.faction) !== side) continue;
        add(census.owned, unit.unitType);
        const mine = entity.getComponent(MobileMineComponent);
        if (mine?.unitType === "oil-rig") {
            census.rigs++;
            if (mine.unpacked) census.pumping++;
        } else if (mine) {
            census.mines.push(mine);
            if (!mine.isSpent?.() && mine.resourceType) census.activeMineTypes.add(mine.resourceType);
        }
        const truck = entity.getComponent(MetalTruckComponent);
        if (truck) census[truck.unitType === "oil-tanker" ? "tankers" : "trucks"]++;
        if (entity.hasComponent(HarvesterComponent)) census.harvesters++;
        if (entity.hasComponent(FoodHarvesterComponent)) census.foodHarvesters++;
        const def = uDefs?.get(unit.unitType);
        if (def?.weapon) census.army++;
        if (def?.weapon && def?.fuel && def.class !== "air") census.combatVehicles++;
        if (unit.isBuilder || hasUnitCapability(unit.unitType, "builder", uDefs)) census.builders++;
        const fuel = entity.getComponent(FuelComponent);
        if (fuel && !mine?.unpacked && (fuel.stranded || fuel.level() < 0.5)) census.needsFuel = true;
    }
    const yard = baseSystem.yardOf(side);
    for (const id of yard.ready) {
        add(census.queued, id);
        addRoleCounts(id, 1);
    }
    for (const { itemId } of yard.sites ?? []) {
        add(census.queued, itemId); // put down, units still leave the ground
        addRoleCounts(itemId, 1);
    }
    const allQueues = [yard.queue, ...Object.values(yard.unitQueues || {})];
    for (const queue of allQueues) {
        for (const { itemId } of queue.items || []) {
            add(census.queued, itemId);
            if (bDefs?.has?.(itemId)) addRoleCounts(itemId, 1);
            if (uDefs?.get(itemId)?.weapon) census.army++;
            if (hasUnitCapability(itemId, "builder", uDefs)) census.builders++;
        }
        const head = queue?.items?.[0];
        if (!census.bottleneck && head?.paused && head.costs && stock) {
            for (const [res, amt] of Object.entries(head.costs)) {
                if (Number(amt) > 0 && Number(amt) > (Number(stock[res]) || 0)) {
                    census.bottleneck = res;
                    break;
                }
            }
        }
    }
    census.guns = census.turrets + census.aaSites;
    return census;
}

function nearestDropoffTile(world, side, fallbackTx, fallbackTy, tileSize) {
    if (!world || !side) return { tx: fallbackTx, ty: fallbackTy };
    let bestRefinery = null;
    let bestRefDist = Infinity;
    let bestHq = null;
    let bestHqDist = Infinity;
    for (const entity of world.entities || []) {
        if (!isAlive(entity)) continue;
        const b = entity.getComponent(BuildingComponent);
        if (!b || b.constructing || (b.playerId ?? b.faction) !== side) continue;
        const t = entity.getComponent(TransformComponent);
        if (!t) continue;
        const tx = t.x / tileSize;
        const ty = t.y / tileSize;
        const d = Math.hypot(tx - fallbackTx, ty - fallbackTy);
        if (b.isDropoff && !b.isHeadquarters && d < bestRefDist) {
            bestRefDist = d;
            bestRefinery = { tx, ty };
        } else if ((b.isHeadquarters || b.buildingType === "hq") && d < bestHqDist) {
            bestHqDist = d;
            bestHq = { tx, ty };
        }
    }
    return bestRefinery ?? bestHq ?? { tx: fallbackTx, ty: fallbackTy };
}

function haulWayTiles(site, seam, dropoff, tileMap) {
    let best = Math.hypot(seam.x - dropoff.tx, seam.y - dropoff.ty);
    if (Array.isArray(site?.ramps) && site.ramps.length > 0) {
        best = Infinity;
        for (const ramp of site.ramps) {
            const exit = ramp?.tiles?.[0];
            if (!exit) continue;
            let len = Math.hypot(seam.x - exit.x, seam.y - exit.y) + Math.hypot(exit.x - dropoff.tx, exit.y - dropoff.ty);
            if (tileMap && typeof tileMap.isPassable === "function") {
                const steps = Math.max(1, Math.ceil(Math.hypot(dropoff.tx - exit.x, dropoff.ty - exit.y)));
                let blocked = 0;
                let prevX = exit.x;
                let prevY = exit.y;
                for (let s = 1; s < steps; s++) {
                    const sx = Math.floor(exit.x + ((dropoff.tx - exit.x) * s) / steps);
                    const sy = Math.floor(exit.y + ((dropoff.ty - exit.y) * s) / steps);
                    // Both sides of a pit wall may be driveable, but a truck must detour to a ramp.
                    if (!tileMap.isPassable(sx, sy, "wheeled") || tileMap.isCliffEdge?.(prevX, prevY, sx, sy)) blocked++;
                    prevX = sx;
                    prevY = sy;
                }
                len += blocked * 2;
            }
            if (len < best) best = len;
        }
    }
    return Math.max(1, Number.isFinite(best) ? best : 1);
}

/**
 * The free patch of seam this base should dig next, judged by yield per minute
 * and haul way to the refinery (EC23), while favouring what the base is shortest of.
 * `taken` holds patches that other mines drive to.
 */
export function chooseSeam(world, stripMines, stock, fromX, fromY, tileSize, taken = new Set(), options = {}) {
    const dropoff = options.dropoff
        ? { tx: options.dropoff.x / tileSize, ty: options.dropoff.y / tileSize }
        : nearestDropoffTile(world, options.side, fromX / tileSize, fromY / tileSize, tileSize);
    const unpackedMines = [];
    for (const entity of world?.entities || []) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const mine = entity.getComponent(MobileMineComponent);
        if (mine && mine.unpacked) unpackedMines.push(mine);
    }
    const bestPerType = new Map();
    for (const site of stripMines || []) {
        for (const seam of site?.seamTiles || []) {
            const finite = isFiniteStripMineSite(site, seam);
            if (finite && (seam.depleted || seam.amount <= 0)) continue;
            const type = seam.resourceType ?? site.resourceType;
            if (!(type in LIKED_STOCK)) continue;
            const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
            if (taken.has(pocketId) || unpackedMines.some((m) => m.stripMineId === site.id && m.pocketId === pocketId)) continue;
            const x = (seam.x + 0.5) * tileSize;
            const y = (seam.y + 0.5) * tileSize;
            const distance = Math.hypot(x - fromX, y - fromY);
            const wayTiles = haulWayTiles(site, seam, dropoff, options.tileMap);
            const yieldPerMinute = getPocketYieldPerMinute(site, pocketId, options.miningRules);
            const timeCost = (wayTiles + 0.25 * (distance / tileSize)) / (yieldPerMinute / 90);
            const prev = bestPerType.get(type);
            if (prev && timeCost >= prev.timeCost) continue;
            bestPerType.set(type, { x, y, tx: seam.x, ty: seam.y, type, pocketId, siteId: site.id, seam, distance, wayTiles, yieldPerMinute, timeCost });
        }
    }
    const activeTypes = options.activeTypes instanceof Set ? options.activeTypes : null;
    const hasTier1Pair = Boolean(activeTypes && activeTypes.has("steel") && activeTypes.has("concrete"));
    if (Number.isFinite(options.maxTier) && options.maxTier < 2 && !hasTier1Pair && (bestPerType.has("steel") || bestPerType.has("concrete"))) {
        bestPerType.delete("copper");
    }
    const byNeed = [...bestPerType.values()].sort((a, b) => {
        if (activeTypes && activeTypes.size > 0) {
            const aCovered = activeTypes.has(a.type) ? 1 : 0;
            const bCovered = activeTypes.has(b.type) ? 1 : 0;
            if (aCovered !== bCovered) return aCovered - bCovered;
        }
        // Prefer Tier 1 solid materials (steel and concrete) before copper until both are covered.
        if (!hasTier1Pair) {
            const aT1 = a.type === "copper" ? 1 : 0;
            const bT1 = b.type === "copper" ? 1 : 0;
            if (aT1 !== bT1) return aT1 - bT1;
        }
        return (
            (stock[a.type] || 0) / LIKED_STOCK[a.type] - (stock[b.type] || 0) / LIKED_STOCK[b.type]
            || (a.type < b.type ? -1 : 1)
        );
    });
    let best = null;
    byNeed.forEach((seam, rank) => {
        const cost = seam.timeCost + rank * TILES_PER_RANK;
        if (!best || cost < best.cost) best = { ...seam, cost };
    });
    return best;
}

/**
 * The free oil seep in reach whose oil gets home fastest, or null. `taken`
 * holds seeps that other rigs of this side drive to.
 */
export function chooseSeep(world, dieselSeeps, fromX, fromY, tileSize, { side, taken = new Set(), rules } = {}) {
    const dropoff = nearestDropoffTile(world, side, fromX / tileSize, fromY / tileSize, tileSize);
    const unpackedRigs = [];
    for (const entity of world?.entities || []) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const mine = entity.getComponent(MobileMineComponent);
        if (mine && mine.unpacked && mine.pocketId === null) unpackedRigs.push(mine);
    }
    let best = null;
    for (const seep of dieselSeeps || []) {
        if (taken.has(seep.id) || (seep.finite && seep.amount <= 0) || unpackedRigs.some((m) => m.stripMineId === seep.id)) continue;
        const { x: tx, y: ty } = seep.seepTile ?? seep;
        const wayTiles = Math.hypot(tx - dropoff.tx, ty - dropoff.ty);
        if (wayTiles > SEEP_REACH_TILES) continue;
        const cost = wayTiles / getOilSeepYieldPerMinute(seep, rules);
        if (best && cost >= best.cost) continue;
        best = { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize, tx, ty, type: "diesel", pocketId: seep.id, siteId: seep.id, seam: seep, cost };
    }
    return best;
}

/** No more power plants than this, also where some building stays in the dark. */
const MAX_PLANTS = 8;

const sideOfBuilding = (building) => building.playerId ?? building.faction;
const isRefineryType = (type, buildingDefs) => hasBuildingCapability(type, "dropoff", buildingDefs) && !hasBuildingCapability(type, "headquarters", buildingDefs);

/** The refinery of a side that no power plant reaches, or undefined. */
const darkRefineryOf = (power, buildingDefs) => power?.dark?.find(({ entity, range }) => range === 0
    && isRefineryType(entity.getComponent(BuildingComponent).buildingType, buildingDefs));

/**
 * The building of a side beyond the reach of its power plants that gets one next, or null: a factory first, then a
 * refinery once a factory runs (AI61). Null too while a plant or substation is going up, which may be the one that
 * reaches it. Before the first factory a refinery in the dark can wait: a plant for it cost the whole opening.
 */
export function darkBuildingOf(world, side, power, buildingDefs) {
    const isFactory = ({ buildingType }) => hasBuildingCapability(buildingType, "build-vehicles", buildingDefs);
    const darkFactory = power?.dark?.find(({ entity, range }) => range === 0 && isFactory(entity.getComponent(BuildingComponent)));
    const hasFactory = () => [...world.entities].some((entity) => {
        const building = isAlive(entity) && entity.getComponent(BuildingComponent);
        return building && !building.constructing && sideOfBuilding(building) === side && isFactory(building);
    });
    const dark = darkFactory ?? (hasFactory() ? darkRefineryOf(power, buildingDefs) : null);
    if (!dark) return null;
    for (const entity of world.entities) {
        const building = isAlive(entity) && entity.getComponent(BuildingComponent);
        if (building?.constructing && sideOfBuilding(building) === side && buildingDefs.get(building.buildingType)?.powerRange > 0) return null;
    }
    return dark.entity;
}

export class BaseEconomist {
    constructor({ world, match, baseSystem, powerSystem = null, faction, playerId = faction, executor, difficulty = null, styleId = "default" }) {
        Object.assign(this, { world, match, baseSystem, powerSystem, faction, playerId: playerId ?? faction, executor });
        this.difficultyId = difficulty?.id || "normal";
        this.styleId = styleId || "default";
        this.profile = ECONOMY_BY_DIFFICULTY[this.difficultyId] || ECONOMY_BY_DIFFICULTY.normal;
        this.growthPlan = resolveGrowthPlan(this.faction, this.difficultyId, this.styleId);
        this.pipeRetryMs = new Map(); // rig id -> when to try for a pipe again
        this.unplaceableUntilMs = new Map(); // building id -> retry after ms
        this.waiting = null; // { itemId, sinceMs }: the step that can't be paid for
        this.openingDone = false;
        this.proactiveStep = false;
        this.lastWantedUnitCosts = null;
        this.lastPreTradeMs = -Infinity;
        this.digGoal = null; // the next level of a mine that it saves up for: see wantedDig
        this.digSinceMs = null; // when it began to save up for that
    }

    /** Back off a building that finished with no valid placement site so the AI doesn't re-queue and deadlock. */
    noteUnplaceableBuilding(itemId, simTimeMs) {
        if (itemId) this.unplaceableUntilMs.set(itemId, (Number(simTimeMs) || 0) + 60000);
    }

    /** What the base of the headquarters `yard` still has once everything ordered there is paid for. */
    stockOf(yard) {
        const { x, y } = yard.getComponent(TransformComponent);
        const base = baseAt(this.match, this.playerId, x, y) || basesOf(this.match, this.playerId)[0];
        const stock = atBase(this.match, this.playerId, base, (at) => ({ ...getFactionResources(at, this.playerId) }));
        for (const [type, amount] of Object.entries(this.baseSystem.needOf(this.playerId, base))) stock[type] = (stock[type] || 0) - amount;
        return stock;
    }

    /** Raw warehouse stock of `yard`'s base before subtracting reserved queue costs. */
    rawStockOf(yard) {
        const pos = yard?.getComponent?.(TransformComponent);
        const base = (pos && baseAt(this.match, this.playerId, pos.x, pos.y)) || basesOf(this.match, this.playerId)[0];
        return atBase(this.match, this.playerId, base, (at) => ({ ...getFactionResources(at, this.playerId) }));
    }

    unitId(role) {
        return resolveForFaction(role, "units", this.faction, this.baseSystem.unitDefs);
    }

    /** The unit's `BUILD` order, or null while it is locked, too dear or the lines are full. `keep` stays in the stock. */
    unitOrder(itemId, stock, keep = {}) {
        const def = this.baseSystem.unitDefs.get(itemId);
        if (!def || !this.unlocked.has(itemId) || !this.canPay(stock, def.costs, keep)) return null;
        const capability = producerCapabilityForUnit(def);
        const room = this.baseSystem.producersOf(this.playerId, capability).length * this.profile.unitsInLine;
        if (this.baseSystem.unitQueueOf(this.playerId, capability).length >= room) return null;
        return { itemId, category: "unit" };
    }

    canPay(stock, costs, keep = {}) {
        const cleanHave = stock["clean-energy"] || 0;
        const dirtyHave = stock["dirty-energy"] || 0;
        const cleanNeed = (costs?.["clean-energy"] || 0) + (keep?.["clean-energy"] || 0);
        const dirtyNeed = (costs?.["dirty-energy"] || 0) + (keep?.["dirty-energy"] || 0);
        if (cleanHave < cleanNeed) return false;
        const spareClean = Math.max(0, cleanHave - Math.max(CLEAN_RESERVE, cleanNeed));
        if (dirtyHave + spareClean < dirtyNeed) return false;
        return Object.entries(costs || {}).every(([type, amount]) => (
            amount <= 0
            || type === "clean-energy"
            || type === "dirty-energy"
            || (stock[type] || 0) >= amount + (keep[type] || 0)
        ));
    }

    effectiveDirtyEnergy(stock) {
        return (stock["dirty-energy"] || 0) + Math.max(0, (stock["clean-energy"] || 0) - CLEAN_RESERVE);
    }

    hasStandingVehicleFactory() {
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            if (
                b
                && (b.playerId ?? b.faction) === this.playerId
                && !b.constructing
                && hasBuildingCapability(b.buildingType, "build-vehicles", this.baseSystem.buildingDefs)
            ) {
                return true;
            }
        }
        return false;
    }

    currentTier() {
        return this.baseSystem.currentTierOf?.(this.playerId) ?? 1;
    }

    hasRepairOrQueued() {
        const repairId = resolveForFaction("repair", "buildings", this.faction, this.baseSystem.buildingDefs);
        if (!repairId) return true;
        const census = takeCensus(this.world, this.baseSystem, this.playerId);
        return (census.owned[repairId] || 0) + (census.queued[repairId] || 0) > 0;
    }

    isAtArmyCap(simTimeMs = 0) {
        const { armyStart = Infinity, armyPerMinute = 0 } = this.profile;
        if (!Number.isFinite(armyStart)) return false;
        let army = 0;
        const census = takeCensus(this.world, this.baseSystem, this.playerId);
        for (const counts of [census.owned, census.queued]) {
            for (const [id, count] of Object.entries(counts)) {
                if (this.baseSystem.unitDefs?.get(id)?.weapon) army += count;
            }
        }
        return army >= armyStart + (armyPerMinute * simTimeMs) / 60000;
    }

    hasPumpingRig() {
        return takeCensus(this.world, this.baseSystem, this.playerId).pumping > 0;
    }

    tier2DieselFloor(simTimeMs = 0) {
        if (this.hasRepairOrQueued()) {
            return this.isAtArmyCap(simTimeMs) ? 4 : 6;
        }
        const yardBusy = (this.baseSystem.yardOf(this.playerId)?.queue?.length ?? 0) > 0;
        if (this.hasPumpingRig() && (yardBusy || this.isAtArmyCap(simTimeMs))) {
            return 6;
        }
        return 10;
    }

    highWaterFor(type, compactMap = false, simTimeMs = 0) {
        if (!compactMap && type === "diesel" && this.currentTier() === 2) {
            return this.tier2DieselFloor(simTimeMs) + 2;
        }
        return this.capOf(type);
    }

    /** More than this of a material is a surplus, unless it saves up for a deeper mine. */
    capOf(type) {
        const wanted = this.digGoal?.costs[type];
        return wanted ? Math.max(HIGH_WATER[type], wanted + (DIG_KEEP[type] ?? 0)) : HIGH_WATER[type];
    }

    /**
     * The mine of this base that should dig deeper next (EC46): the one whose metal is shortest, one mine at a time, and
     * only once the side has as many mines as it wants, since another one costs less.
     */
    wantedDig(yard, stock, { hasSeam = false } = {}) {
        const depths = this.world.mineDepthSystem;
        if (!depths || this.currentTier() < 2 || !this.openingDone) return null;
        const census = takeCensus(this.world, this.baseSystem, this.playerId);
        const working = census.mines.filter((mine) => !mine.isSpent?.()).length;
        if (working === 0 || census.army < DIG_MIN_ARMY || census.mines.some(({ deeperMs }) => deeperMs > 0)) return null;
        if (hasSeam && working < Math.min(this.profile.maxMines, this.growthPlan.maxMines)) return null;
        const { x, y } = yard.getComponent(TransformComponent);
        const home = baseAt(this.match, this.playerId, x, y)?.id;
        let best = null;
        for (const entity of this.world.entities) {
            if (!isAlive(entity) || sideOf(entity) !== this.playerId) continue;
            const next = depths.nextOf(entity);
            if (!next || next.tier > this.currentTier()) continue;
            const at = entity.getComponent(TransformComponent);
            if (baseAt(this.match, this.playerId, at.x, at.y)?.id !== home) continue;
            const { resourceType } = entity.getComponent(MobileMineComponent);
            // Two levels of one mine cost more than one of each: a tie goes to the shallower one
            const share = (stock[resourceType] || 0) / (LIKED_STOCK[resourceType] ?? 1) + next.level * 4;
            if (!best || share < best.share || (share === best.share && entity.id < best.id)) best = { id: entity.id, share, costs: next.costs };
        }
        return best;
    }

    /** What orders for anything else leave in the stock while it saves up for a deeper mine. */
    digSavings(simTimeMs) {
        if (!this.digGoal) return null;
        this.digSinceMs ??= simTimeMs;
        const isSaving = (simTimeMs - this.digSinceMs) % (2 * DIG_SAVE_MS) < DIG_SAVE_MS;
        if (!isSaving) return null;
        const { costs } = this.digGoal;
        return Object.fromEntries(Object.entries(costs).map(([type, amount]) => [type, amount + (DIG_KEEP[type] ?? 0)]));
    }

    digOrder(stock) {
        const goal = this.digGoal;
        return goal && this.canPay(stock, goal.costs, DIG_KEEP) ? { type: COMMAND_TYPES.DIG_DEEPER, payload: { entityId: goal.id } } : null;
    }

    rebalanceTargetFor(type, compactMap = false, simTimeMs = 0) {
        if (!compactMap && type === "diesel" && this.currentTier() === 2) {
            return this.tier2DieselFloor(simTimeMs);
        }
        return REBALANCE_TARGET[type] ?? 40;
    }

    /**
     * The next command `{ type, payload }` of this base, or null: something to make, or a trade for what it lacks.
     * @param {{seen: object|null, hasSeam: boolean, hasSeep: boolean}} knows - enemies seen lately, and whether a
     *   free seam and a free oil seep are left
     */
    nextCommand(yard, simTimeMs, knows = {}) {
        const compactMap = Boolean(knows.compactMap);
        const stock = this.stockOf(yard);
        const rawStock = !compactMap ? this.rawStockOf(yard) : stock;
        this.digGoal = compactMap ? null : this.wantedDig(yard, stock, knows);
        const coal = this.coalOrder(stock);
        if (coal) return coal;
        const pipe = this.pipeOrder(stock, simTimeMs);
        if (pipe) return pipe;
        const activeResearch = this.baseSystem.researchOf?.(this.playerId);
        if (activeResearch?.paused && activeResearch.missingResource) {
            const helpResearch = this.tradeForResearch(yard, stock, activeResearch.missingResource, compactMap, simTimeMs);
            if (helpResearch) return helpResearch;
        }
        const research = this.researchOrder(yard, stock, simTimeMs);
        if (research) return research;
        const dig = this.digOrder(stock);
        if (dig) {
            this.digSinceMs = null;
            return dig;
        }
        if (this.currentTier() >= 2 && (simTimeMs === 0 || simTimeMs - this.lastPreTradeMs >= 4500)) {
            const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
            const capFor = (type) => 2 * this.capOf(type);
            const [giveType] = REBALANCE_GOODS
                .filter((type) => (stock[type] || 0) - ratio >= capFor(type))
                .sort((a, b) => (stock[b] || 0) / capFor(b) - (stock[a] || 0) / capFor(a));
            if (giveType) {
                if (giveType === "diesel" && this.effectiveDirtyEnergy(stock) < TRADE_LEVEL["dirty-energy"]) {
                    if (simTimeMs > 0) this.lastPreTradeMs = simTimeMs;
                    return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
                }
                let candidates = ["food", "concrete", "steel", "diesel", "copper"]
                    .filter((type) => type !== giveType && (stock[type] || 0) < this.capOf(type) * 1.25);
                if (candidates.length === 0 && (stock[giveType] || 0) >= capFor(giveType) * 1.25) {
                    candidates = ["food", "concrete", "steel", "diesel", "copper"]
                        .filter((type) => type !== giveType && (stock[type] || 0) < capFor(type));
                }
                const [receiveType] = candidates
                    .sort((a, b) => (stock[a] || 0) / (REBALANCE_TARGET[a] ?? 32) - (stock[b] || 0) / (REBALANCE_TARGET[b] ?? 32));
                if (receiveType) {
                    if (simTimeMs > 0) this.lastPreTradeMs = simTimeMs;
                    const count = Math.min(6, Math.max(1, Math.floor(((stock[giveType] || 0) - capFor(giveType) + ratio) / ratio)));
                    return {
                        type: COMMAND_TYPES.TRADE_RESOURCES,
                        payload: { giveType, receiveType, baseId: yard.id, ...(count > 1 ? { count } : {}) }
                    };
                }
            }
        }
        const canProduceVehicles = this.currentTier() >= 2
            && this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
            && this.hasStandingVehicleFactory()
            && this.baseSystem.unitQueueOf(this.playerId, "build-vehicles").length === 0;
        const dieselShortForVehicles = (stock.diesel || 0) < 3 && (compactMap || (rawStock.diesel || 0) < 8);
        if (canProduceVehicles && (dieselShortForVehicles || (stock.copper || 0) < 2)) {
            let needsFirstHarvesterTrade = false;
            if (this.profile.allowTechTrade && this.profile.wantedHarvesters > 0 && (dieselShortForVehicles || (stock.copper || 0) < 1)) {
                const census = takeCensus(this.world, this.baseSystem, this.playerId, stock);
                const harvesterId = this.unitId("harvester");
                const hasDropoff = [...census.completed].some((id) => (
                    hasBuildingCapability(id, "dropoff", this.baseSystem.buildingDefs)
                    && !hasBuildingCapability(id, "headquarters", this.baseSystem.buildingDefs)
                ));
                const haveHarvesters = census.harvesters + (harvesterId ? (census.queued[harvesterId] || 0) : 0);
                needsFirstHarvesterTrade = Boolean(harvesterId && hasDropoff && haveHarvesters === 0);
            }
            if (this.profile.proactiveTechTrade || needsFirstHarvesterTrade) {
                const techTrade = this.trade(yard, stock, { compactMap, simTimeMs });
                if (techTrade) return techTrade;
            }
        }
        let proactiveDieselCeil = Infinity;
        let urgentTier2Diesel = false;
        if (!compactMap && this.currentTier() === 2) {
            const atCap = this.isAtArmyCap(simTimeMs);
            const floor = this.tier2DieselFloor(simTimeMs);
            const canSpendDieselOnVehicle = !atCap && (stock.steel || 0) >= 16 && (stock.copper || 0) >= 6;
            proactiveDieselCeil = atCap ? floor + 3 : (canSpendDieselOnVehicle ? 14 : Math.max(9, floor + 3));
            urgentTier2Diesel = (stock.diesel || 0) >= proactiveDieselCeil;
        }
        if (!compactMap && (!this.proactiveStep || urgentTier2Diesel)) {
            if (REBALANCE_GOODS.some((type) => {
                const hw = this.highWaterFor(type, false, simTimeMs);
                if (type === "diesel" && this.currentTier() === 2) {
                    return (stock.diesel || 0) >= proactiveDieselCeil;
                }
                return (stock[type] || 0) >= hw * 1.15;
            })) {
                const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
                const reb = this.rebalanceSurplus(yard, stock, ratio, false, simTimeMs);
                if (reb) {
                    this.proactiveStep = true;
                    return reb;
                }
            }
            if (this.currentTier() >= 2 && this.profile.allowTechTrade && this.hasStandingVehicleFactory()) {
                const yardState = this.baseSystem.yardOf(this.playerId);
                if ((yardState?.queue?.length ?? 0) === 0) {
                    const census = takeCensus(this.world, this.baseSystem, this.playerId, stock);
                    const missingBuilding = (role) => {
                        const id = resolveForFaction(role, "buildings", this.faction, this.baseSystem.buildingDefs);
                        return Boolean(id && (census.owned[id] || 0) + (census.queued[id] || 0) === 0);
                    };
                    const needsAdvOrRadar = missingBuilding("power-adv") || missingBuilding("radar");
                    const needsRepair = missingBuilding("repair");
                    const shortForBuildings = (needsAdvOrRadar && ((stock.crystal || 0) < 6 || (stock.copper || 0) < 12))
                        || (needsRepair && (((stock.diesel || 0) < 10 && (rawStock.diesel || 0) < 10) || (stock.copper || 0) < 10));
                    if (shortForBuildings) {
                        const bldTrade = this.trade(yard, stock, { compactMap: false, forBuildings: true, simTimeMs });
                        if (bldTrade) {
                            this.proactiveStep = true;
                            return bldTrade;
                        }
                    }
                }
            }
        }
        this.proactiveStep = false;
        const farmUpgrade = this.farmUpgradeOrder(stock, simTimeMs);
        if (farmUpgrade) return farmUpgrade;
        this.lastWantedUnitCosts = null;
        const order = this.nextOrder(stock, simTimeMs, { ...knows, rawStock, yardId: yard?.id ?? null });
        if (!order) {
            const unitTrade = this.lastWantedUnitCosts
                ? this.tradeForUnit(yard, stock, this.lastWantedUnitCosts)
                : null;
            return unitTrade ?? this.trade(yard, stock, { compactMap, simTimeMs });
        }
        return { type: COMMAND_TYPES.BUILD, payload: order.category !== "unit" ? { ...order, buildingId: yard.id } : order };
    }

    /** Start the next tier's research at the HQ once the opening, economy baseline, power, and early squad are ready (B10). */
    researchOrder(yard, stock, simTimeMs = 0) {
        if (this.baseSystem.researchOf?.(this.playerId)) return null;
        const next = this.baseSystem.nextResearchOf?.(this.playerId);
        if (!next || !next.canStart) return null;
        const census = takeCensus(this.world, this.baseSystem, this.playerId);
        if (!this.openingDone && !this.executor.isComplete(census.owned)) return null;
        const workingMines = census.mines.filter((m) => !m.isSpent?.()).length;
        if (workingMines < 1 || census.trucks < 1) return null;
        const powerId = resolveForFaction("power", "buildings", this.faction, this.baseSystem.buildingDefs);
        const powerAdvId = resolveForFaction("power-adv", "buildings", this.faction, this.baseSystem.buildingDefs);
        const plantCount = (powerId ? (census.owned[powerId] || 0) : 0) + (powerAdvId ? (census.owned[powerAdvId] || 0) : 0);
        const power = this.powerSystem?.powerOf(this.playerId)?.total;
        if (power && power.totalConsumed > power.totalProduced && plantCount < 2) return null;
        if ((stock.food || 0) < 8 || (stock.concrete || 0) < 12 || (stock.steel || 0) < 16) return null;
        if (next.tier >= 3 && (census.rigs < 1 || (stock.diesel || 0) < 10 || (stock.copper || 0) < 10 || (stock["clean-energy"] || 0) < 2)) {
            return null;
        }
        let army = 0;
        for (const counts of [census.owned, census.queued]) {
            for (const [id, count] of Object.entries(counts)) {
                if (this.baseSystem.unitDefs?.get(id)?.weapon) army += count;
            }
        }
        const minArmy = this.profile.maxMines <= 1 ? 2 : 3;
        if (army < minArmy) return null;
        if (this.profile.maxMines <= 1 && simTimeMs < 8 * 60000) return null;
        return { type: COMMAND_TYPES.RESEARCH_TIER, payload: { tier: next.tier, buildingId: yard.id } };
    }

    /** Trade surplus stock or burn diesel when active tier research pauses waiting for a resource. */
    tradeForResearch(yard, stock, missingResource, compactMap = false, simTimeMs = 0) {
        if (!missingResource || missingResource === "clean-energy") return null;
        let wantCommodity = missingResource;
        if (missingResource === "dirty-energy") {
            if ((stock.diesel || 0) >= DIESEL_TO_BURN) {
                return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
            }
            wantCommodity = "diesel";
        }
        const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
        const isTier2DieselDrain = !compactMap && this.currentTier() === 2;
        const dieselFloor = isTier2DieselDrain ? this.tier2DieselFloor(simTimeMs) : 16;
        const floorFor = (type) => TRADE_LEVEL[type] ?? (type === "diesel" ? dieselFloor : 6);
        const [giveType] = SURPLUS_GOODS
            .filter((type) => type !== wantCommodity)
            .filter((type) => (stock[type] || 0) - ratio >= floorFor(type))
            .filter((type) => type !== "diesel" || (stock.diesel || 0) - ratio >= (isTier2DieselDrain ? dieselFloor : 24))
            .sort((a, b) => (stock[b] || 0) / floorFor(b) - (stock[a] || 0) / floorFor(a));
        if (!giveType) return null;
        return { type: COMMAND_TYPES.TRADE_RESOURCES, payload: { giveType, receiveType: wantCommodity, baseId: yard.id } };
    }

    /** Trade abundant surplus stock into the missing input needed for a saved-up tank/combat unit (AI42). */
    tradeForUnit(yard, stock, costs) {
        if (!costs || !this.profile.allowTechTrade) return null;
        const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
        const needed = SURPLUS_GOODS
            .filter((type) => (costs[type] || 0) > (stock[type] || 0))
            .sort((a, b) => ((costs[b] || 0) - (stock[b] || 0)) - ((costs[a] || 0) - (stock[a] || 0)));
        if (needed.length === 0) return null;
        const receiveType = needed[0];
        const floorFor = (type) => {
            if (type === "crystal") return 10;
            if (type === "diesel") return 24;
            return Math.max(TRADE_LEVEL[type] ?? 8, 12);
        };
        const [giveType] = SURPLUS_GOODS
            .filter((type) => type !== receiveType)
            .filter((type) => (stock[type] || 0) - ratio >= Math.max(floorFor(type) * 1.5, (costs[type] || 0) + ratio))
            .sort((a, b) => (stock[b] || 0) / floorFor(b) - (stock[a] || 0) / floorFor(a));
        if (!giveType) return null;
        return { type: COMMAND_TYPES.TRADE_RESOURCES, payload: { giveType, receiveType, baseId: yard.id } };
    }

    /** Upgrade completed farms to T2/T3 when spare clean energy and materials are available. */
    farmUpgradeOrder(stock, simTimeMs = 0) {
        const cleanHave = stock["clean-energy"] || 0;
        if (cleanHave <= 0) return null;
        const radarId = resolveForFaction("radar", "buildings", this.faction, this.baseSystem.buildingDefs);
        const techId = resolveForFaction("tech", "buildings", this.faction, this.baseSystem.buildingDefs);
        let hasRadar = false;
        let hasTech = false;
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            if (!b || (b.playerId ?? b.faction) !== this.playerId) continue;
            if (b.buildingType === radarId) hasRadar = true;
            if (b.buildingType === techId) hasTech = true;
        }
        if (!hasTech && simTimeMs < 16 * 60000) return null;
        if (hasRadar && !hasTech) return null;
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            const farm = entity.getComponent(FarmComponent);
            if (!b || !farm || b.constructing || (b.playerId ?? b.faction) !== this.playerId) continue;
            const tier = farm.state?.tier ?? 1;
            if (tier >= 3) continue;
            const nextCost = FARM_TIERS[tier + 1]?.upgradeCost;
            if (!nextCost) continue;
            const researchUsesClean = (this.baseSystem.researchOf?.(this.playerId)?.build?.cost?.["clean-energy"] || 0) > 0;
            if (cleanHave < (nextCost["clean-energy"] || 0) + (researchUsesClean ? 2 : 1)) continue;
            if (this.canPay(stock, nextCost)) {
                return { type: COMMAND_TYPES.UPGRADE_BUILDING, payload: { entityId: entity.id } };
            }
        }
        return null;
    }

    /** Burn dirty coal in every plant that can while energy is short, and stop once there is plenty. */
    coalOrder(stock) {
        const share = (stock["dirty-energy"] || 0) / TRADE_LEVEL["dirty-energy"];
        const enabled = share < NO_ENERGY;
        if (!enabled && share < COAL_UNTIL) return null;
        let plant = null;
        for (const entity of this.world.entities) {
            const building = entity.getComponent(BuildingComponent);
            if (!building || (building.playerId ?? building.faction) !== this.playerId || !isPlantRunning(entity)) continue;
            if (!this.baseSystem.buildingDefs.get(building.buildingType)?.dirtyCoal || building.burnsDirtyCoal === enabled) continue;
            if (!plant || entity.id < plant.id) plant = entity;
        }
        return plant && { type: COMMAND_TYPES.BURN_COAL, payload: { entityId: plant.id, enabled } };
    }

    /** One trade for what is shortest, vehicle/Tier-2 inputs once a factory stands, or diesel burnt for energy. */
    trade(yard, stock, { compactMap = false, forBuildings = false, simTimeMs = 0 } = {}) {
        const share = (type) => (stock[type] || 0) / (TRADE_LEVEL[type] ?? 6);
        const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
        let [short] = Object.keys(TRADE_LEVEL)
            .filter((type) => (stock[type] || 0) / TRADE_LEVEL[type] < 1)
            .sort((a, b) => share(a) - share(b));
        let receiveType = short;
        if (
            !short
            && this.profile.allowTechTrade
            && this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
            && this.hasStandingVehicleFactory()
        ) {
            const tier = this.currentTier();
            if (forBuildings && !compactMap && tier >= 2) {
                const census = takeCensus(this.world, this.baseSystem, this.playerId, stock);
                const missingBuilding = (role) => {
                    const id = resolveForFaction(role, "buildings", this.faction, this.baseSystem.buildingDefs);
                    return Boolean(id && (census.owned[id] || 0) + (census.queued[id] || 0) === 0);
                };
                let levels = TECH_TRADE_LEVEL;
                if (missingBuilding("power-adv") || missingBuilding("radar")) {
                    levels = { copper: 12, crystal: 6 };
                } else if (missingBuilding("repair")) {
                    levels = { diesel: 10, copper: 10 };
                }
                const allowedTech = ["diesel", "copper", "crystal"].filter((type) => levels[type] > 0);
                const techShort = allowedTech
                    .filter((type) => (stock[type] || 0) < levels[type])
                    .sort((a, b) => (stock[a] || 0) / levels[a] - (stock[b] || 0) / levels[b]);
                if (techShort.length > 0) {
                    receiveType = techShort[0];
                    short = receiveType;
                }
            } else {
                const allowedTech = tier >= 2
                    ? Object.keys(TECH_TRADE_LEVEL)
                    : (takeCensus(this.world, this.baseSystem, this.playerId).needsFuel ? ["diesel"] : []);
                const techShort = allowedTech
                    .filter((type) => (stock[type] || 0) < TECH_TRADE_LEVEL[type])
                    .sort((a, b) => (stock[a] || 0) / TECH_TRADE_LEVEL[a] - (stock[b] || 0) / TECH_TRADE_LEVEL[b]);
                if (techShort.length > 0) {
                    receiveType = techShort[0];
                    short = receiveType;
                }
            }
        }
        if (!short) {
            return this.rebalanceSurplus(yard, stock, ratio, compactMap, simTimeMs);
        }
        const energy = short === "dirty-energy";
        if (energy && (stock["dirty-energy"] || 0) >= 6) return this.rebalanceSurplus(yard, stock, ratio, compactMap, simTimeMs);
        if (energy && (stock.diesel || 0) >= DIESEL_TO_BURN) {
            return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
        }
        // Without energy no mine can be made and nothing more comes in: then it gives what it would rather keep
        const spare = energy && share(short) < NO_ENERGY ? 1 : 2;
        const floorFor = (type) => TRADE_LEVEL[type] ?? (type === "diesel" ? 16 : 6);
        const [giveType] = SURPLUS_GOODS.filter((type) => type !== short)
            .filter((type) => (stock[type] || 0) - ratio >= spare * floorFor(type))
            .filter((type) => type !== "diesel" || (stock.diesel || 0) - ratio >= 24)
            .sort((a, b) => (stock[b] || 0) / floorFor(b) - (stock[a] || 0) / floorFor(a));
        if (!giveType) return null;
        // One batch each time can't keep up with what lies far above the liked stock
        const surplus = stock[giveType] - this.capOf(giveType);
        const count = energy ? 1 : Math.min(MAX_TRADE_BATCHES, Math.ceil(surplus / ratio));
        return {
            type: COMMAND_TYPES.TRADE_RESOURCES,
            payload: { giveType, receiveType: energy ? "diesel" : receiveType, baseId: yard.id, ...(count > 1 ? { count } : {}) }
        };
    }

    /** Once floors are met, trade overflowing stock (~3-4m income) into the scarcest active material. */
    rebalanceSurplus(yard, stock, ratio, compactMap = false, simTimeMs = 0) {
        const isTier2DieselDrain = !compactMap && this.currentTier() === 2;
        const dieselFloor = isTier2DieselDrain ? this.tier2DieselFloor(simTimeMs) : 14;
        const overflow = REBALANCE_GOODS
            .filter((type) => {
                const hw = this.highWaterFor(type, compactMap, simTimeMs);
                if (isTier2DieselDrain && type === "diesel") {
                    return (stock.diesel || 0) >= dieselFloor + Math.min(ratio, 3) || (stock.diesel || 0) >= hw + 1;
                }
                return (stock[type] || 0) - ratio > hw;
            })
            .sort((a, b) => (stock[b] || 0) / this.highWaterFor(b, compactMap, simTimeMs) - (stock[a] || 0) / this.highWaterFor(a, compactMap, simTimeMs));
        if (overflow.length === 0) return null;
        const giveType = overflow[0];
        if (giveType === "diesel") {
            if (!isTier2DieselDrain && this.effectiveDirtyEnergy(stock) < TRADE_LEVEL["dirty-energy"] && (stock.diesel || 0) >= DIESEL_TO_BURN) {
                return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
            }
            if (isTier2DieselDrain && (stock.diesel || 0) - ratio < dieselFloor) {
                return (stock.diesel || 0) >= dieselFloor + DIESEL_TO_BURN
                    ? { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } }
                    : null;
            }
        }
        const hasFactory = this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
            && this.hasStandingVehicleFactory();
        const activePool = (hasFactory && this.currentTier() >= 2)
            ? ["food", "concrete", "steel", "diesel", "copper", "crystal"]
            : ["food", "concrete", "steel"];
        let targets = activePool.filter((type) => type !== giveType && (stock[type] || 0) < this.rebalanceTargetFor(type, compactMap, simTimeMs));
        if (targets.length > 0) {
            targets.sort((a, b) => (stock[a] || 0) / this.rebalanceTargetFor(a, compactMap, simTimeMs) - (stock[b] || 0) / this.rebalanceTargetFor(b, compactMap, simTimeMs));
        } else {
            // All target floors are met: rebalance into the lowest non-overflow active material (never pawn into crystal >= 12).
            targets = activePool
                .filter((type) => type !== giveType && (type !== "crystal" || (stock.crystal || 0) < 12) && (stock[type] || 0) < this.highWaterFor(type, compactMap, simTimeMs) * 0.85)
                .sort((a, b) => (stock[a] || 0) / this.highWaterFor(a, compactMap, simTimeMs) - (stock[b] || 0) / this.highWaterFor(b, compactMap, simTimeMs));
        }
        const giveHw = this.highWaterFor(giveType, compactMap, simTimeMs);
        if (targets.length === 0 && (stock[giveType] || 0) > giveHw * 1.4) {
            targets = activePool
                .filter((type) => type !== giveType && (type !== "crystal" || (stock.crystal || 0) < this.highWaterFor("crystal", compactMap, simTimeMs)))
                .sort((a, b) => (stock[a] || 0) / this.highWaterFor(a, compactMap, simTimeMs) - (stock[b] || 0) / this.highWaterFor(b, compactMap, simTimeMs));
        }
        if (targets.length === 0) {
            if (isTier2DieselDrain && giveType === "diesel" && (stock.diesel || 0) >= dieselFloor + DIESEL_TO_BURN) {
                return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
            }
            return null;
        }
        const safeRatio = Math.max(1, ratio);
        const maxBatches = isTier2DieselDrain && giveType === "diesel" ? 6 : 4;
        const count = !compactMap && (
            (isTier2DieselDrain && giveType === "diesel" && (stock.diesel || 0) >= dieselFloor + safeRatio * 2)
            || (stock[giveType] || 0) >= giveHw + safeRatio * 3
        )
            ? Math.min(maxBatches, Math.max(1, Math.floor(((stock[giveType] || 0) - (isTier2DieselDrain && giveType === "diesel" ? dieselFloor : giveHw * 0.85)) / safeRatio)))
            : 1;
        return {
            type: COMMAND_TYPES.TRADE_RESOURCES,
            payload: { giveType, receiveType: targets[0], baseId: yard.id, ...(count > 1 ? { count } : {}) }
        };
    }

    nextOrder(stock, simTimeMs, {
        seen = null,
        hasSeam = false,
        hasSeep = false,
        hasExpansionSite = false,
        homeResourcesTaken = false,
        yardId = null,
        underAttack = false,
        placementCooldowns = null,
        wantsWall = null,
        localCounts = null,
        compactMap = false,
        rawStock = stock
    } = {}) {
        const { baseSystem, playerId } = this;
        const plan = this.growthPlan;
        const census = takeCensus(this.world, baseSystem, playerId, stock);
        this.unlocked = new Set(baseSystem.unitOptionsOf(playerId).filter(({ unlocked }) => unlocked).map(({ id }) => id));
        const mineId = this.unitId("mobile-mine");
        const truckId = this.unitId("mine-truck");
        const coming = census.queued[mineId] || 0;
        const working = census.mines.filter((mine) => !mine.isSpent?.()).length + coming;
        const trucks = census.trucks + (census.queued[truckId] || 0);

        // Without a mine and a truck nothing comes in: they go before everything a factory could make
        if (hasSeam && working === 0) {
            const order = this.unitOrder(mineId, stock);
            if (order) return order;
        }
        if (trucks === 0) {
            const order = this.unitOrder(truckId, stock);
            if (order) return order;
        }

        const light = this.lightOrder(census, rawStock, placementCooldowns);
        if (light) return light;

        const step = this.openingStep(census, stock, simTimeMs);
        if (step.order || step.wait) return step.order;

        const rigId = this.unitId("oil-rig");
        const needFirstRig = hasSeep && Boolean(rigId && this.unlocked.has(rigId) && (census.rigs + (census.queued[rigId] || 0)) === 0);
        if (compactMap) {
            // Preserve origin/master compact-map economy pacing so 64x64/72x72 arenas never jam.
            const hasCopperMine = census.mines.some((mine) => !mine.isSpent?.() && mine.resourceType === "copper");
            const tier2MineCap = (this.currentTier() >= 2 && this.profile.allowTechTrade && !hasCopperMine)
                ? Math.min(3, this.profile.maxMines + 1)
                : this.profile.maxMines;
            const mineCap = (this.currentTier() >= 2 && (census.combatVehicles >= 5 || !hasCopperMine || simTimeMs >= 16 * 60000))
                ? tier2MineCap
                : Math.min(2, this.profile.maxMines);
            const needMine = hasSeam && working < mineCap;
            const keep = needMine
                ? (baseSystem.unitDefs.get(mineId)?.costs || {})
                : (needFirstRig ? (baseSystem.unitDefs.get(rigId)?.costs || {}) : {});
            if (hasSeam && working < mineCap && (stock.concrete || 0) < 12) {
                const order = this.unitOrder(mineId, stock);
                if (order) return order;
            }
            const oil = this.oilOrder(census, stock, hasSeep);
            if (oil) return oil;
            if (hasSeam && working < mineCap) {
                const order = this.unitOrder(mineId, stock);
                if (order) return order;
            }
            if (trucks < Math.min(this.profile.maxTrucks, working + 1)) {
                const order = this.unitOrder(truckId, stock, keep);
                if (order) return order;
            }
            return this.legacyBuildingOrder(census, stock, keep, simTimeMs)
                ?? this.foodHarvesterOrder(census, stock, keep, simTimeMs, { compactMap: true })
                ?? this.supplyOrder(census, stock, keep)
                ?? this.harvesterOrder(census, stock, keep, simTimeMs)
                ?? this.armyOrder(census, stock, keep, seen, simTimeMs);
        }

        const growthActive = census.combatVehicles >= 3 || census.army >= 5 || simTimeMs >= plan.growthStartMs;
        const firstWaveReady = census.combatVehicles >= 5 || census.army >= 8 || simTimeMs >= 480000;
        const baseMineCap = (growthActive && firstWaveReady)
            ? plan.maxMines
            : Math.min(2, plan.maxMines);
        const bottleneckNeedsMine = growthActive && (
            census.bottleneck === "steel"
            || census.bottleneck === "concrete"
            || census.bottleneck === "copper"
        );
        const missingCopperMine = growthActive && firstWaveReady && hasSeam && !census.activeMineTypes.has("copper") && working >= 2;
        const mineCap = bottleneckNeedsMine
            ? Math.min(plan.maxMines + 1, Math.max(baseMineCap, working + 1))
            : baseMineCap;
        const needMine = hasSeam && working < mineCap;
        let keep = needMine
            ? { ...(baseSystem.unitDefs.get(mineId)?.costs || {}) }
            : (needFirstRig ? { ...(baseSystem.unitDefs.get(rigId)?.costs || {}) } : {});
        const nextResearch = !baseSystem.researchOf?.(playerId) ? baseSystem.nextResearchOf?.(playerId) : null;
        if (
            (this.openingDone || this.executor.isComplete(census.owned))
            && census.army >= 3
            && nextResearch?.tier === 2
            && nextResearch?.canStart
        ) {
            keep = {
                ...keep,
                food: Math.max(keep.food || 0, 8),
                concrete: Math.max(keep.concrete || 0, 12),
                steel: Math.max(keep.steel || 0, 16)
            };
        }
        const savings = underAttack ? null : this.digSavings(simTimeMs);
        for (const [type, amount] of Object.entries(savings ?? {})) keep[type] = Math.max(keep[type] || 0, amount);
        if (hasSeam && working < mineCap && ((stock.concrete || 0) < 12 || missingCopperMine || bottleneckNeedsMine)) {
            const order = this.unitOrder(mineId, stock);
            if (order) return order;
        }

        const oil = this.oilOrder(census, stock, hasSeep);
        if (oil) return oil;

        if (hasSeam && working < mineCap) {
            const order = this.unitOrder(mineId, stock);
            if (order) return order;
        }
        const truckLimit = (growthActive && (firstWaveReady || bottleneckNeedsMine)) ? plan.maxTrucks : this.profile.maxTrucks;
        // Every level that a mine is deeper needs another truck
        const deeper = census.mines.reduce((sum, { level = 1 }) => sum + level - 1, 0);
        if (trucks < Math.min(truckLimit + Math.min(deeper, 4), working + 1 + deeper)) {
            const order = this.unitOrder(truckId, stock, keep);
            if (order) return order;
        }
        return this.expansionOrder(census, stock, keep, simTimeMs, { hasExpansionSite, homeResourcesTaken, compactMap })
            ?? this.buildingOrder(census, stock, keep, simTimeMs, { seen, underAttack, yardId, placementCooldowns, localCounts, wantsWall })
            ?? this.foodHarvesterOrder(census, stock, keep, simTimeMs, { compactMap: false })
            ?? this.supplyOrder(census, stock, keep)
            ?? this.harvesterOrder(census, stock, keep, simTimeMs)
            ?? this.armyOrder(census, stock, keep, seen, simTimeMs);
    }

    /**
     * A power plant for a factory or refinery that no other one reaches. In the dark they do nothing, so this goes before all
     * savings, and `stock` counts what is put aside for the units that wait in it.
     */
    lightOrder({ owned, queued }, stock, placementCooldowns) {
        const { baseSystem, playerId } = this;
        if (!darkBuildingOf(this.world, playerId, this.powerSystem?.powerOf(playerId), baseSystem.buildingDefs)) return null;
        const itemId = resolveForFaction("power", "buildings", this.faction, baseSystem.buildingDefs);
        const def = baseSystem.buildingDefs.get(itemId);
        const isComing = [...baseSystem.buildingDefs.values()].some(({ id, powerRange }) => powerRange > 0 && (queued[id] || 0) > 0);
        if (!def || isComing || (owned[itemId] || 0) >= MAX_PLANTS || (placementCooldowns?.size ?? 0) > 0) return null;
        if (!baseSystem.optionsOf(playerId).some(({ id, unlocked }) => id === itemId && unlocked)) return null;
        return this.canPay(stock, def.costs) ? { itemId, category: "building" } : null;
    }

    /** Send a builder vehicle when a free expansion site waits and the base is ready to grow (AI41). */
    expansionOrder(census, stock, keep, simTimeMs = 0, { hasExpansionSite = false, homeResourcesTaken = false, compactMap = false } = {}) {
        const plan = this.growthPlan;
        if (compactMap || !hasExpansionSite || plan.maxBases < 2) return null;
        if (this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        if (census.yards >= plan.maxBases || census.builders > 0) return null;
        const readyByTime = simTimeMs >= plan.expandStartMs && (census.army >= SECOND_BASE_MIN_ARMY || simTimeMs >= SECOND_BASE_MIN_MS + 120000);
        const forcedByTaken = homeResourcesTaken && simTimeMs >= plan.growthStartMs && census.army >= SECOND_BASE_MIN_ARMY;
        if (!readyByTime && !forcedByTaken) return null;
        const builderId = this.unitId("builder");
        if (!builderId) return null;
        return this.unitOrder(builderId, stock, keep);
    }

    /** The side's rigs that pump and have no pipe, torn ones left out: those are mended (LineNetworkController). */
    rigsWithoutPipe() {
        const ends = new Set(linesOf(this.world, this.playerId).flatMap(({ from, to }) => [from, to]));
        return [...this.world.entities].filter((entity) => isAlive(entity) && isOilRigEntity(entity) && sideOf(entity) === this.playerId
            && entity.getComponent(MobileMineComponent).unpacked && !ends.has(entity.id));
    }

    /** A pipe from a rig to the nearest building that takes its oil. */
    pipeOrder(stock, simTimeMs) {
        const { baseSystem, playerId, faction } = this;
        if (!this.profile.laysPipes) return null;
        const rig = this.rigsWithoutPipe().find(({ id }) => (this.pipeRetryMs.get(id) ?? 0) <= simTimeMs);
        const rule = baseSystem.rules?.lines?.pipeline;
        if (!rig || !rule || baseSystem.missingForLine(playerId, "pipeline").length > 0) return null;
        this.pipeRetryMs.set(rig.id, simTimeMs + PIPE_RETRY_MS);
        const at = rig.getComponent(TransformComponent);
        let end = null;
        for (const entity of this.world.entities) {
            const building = isAlive(entity) && entity.getComponent(BuildingComponent);
            if (!building || building.constructing || sideOf(entity) !== playerId || !canEndLine(building, rule.ends, baseSystem.buildingDefs, faction)) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            const way = Math.hypot(x - at.x, y - at.y);
            if (!end || way < end.way) end = { id: entity.id, way };
        }
        if (!end) return null;
        const payload = { kind: "pipeline", fromId: rig.id, toId: end.id, via: [], manual: false };
        const plan = baseSystem.planLine(playerId, payload);
        return plan.ok && this.canPay(stock, plan.costs) ? { type: COMMAND_TYPES.BUILD_LINE, payload } : null;
    }

    /** An oil rig as soon as tier 2 allows it, tankers where no pipe runs, and a second rig while diesel still runs short (EC51). */
    oilOrder({ rigs, pumping, tankers, queued }, stock, hasSeep) {
        const rigId = this.unitId("oil-rig");
        const tankerId = this.unitId("oil-tanker");
        if (!rigId || !tankerId) return null;
        const wantedTankers = tankers + (queued[tankerId] || 0);
        const allRigs = rigs + (queued[rigId] || 0);
        if (allRigs === 0) return hasSeep ? this.unitOrder(rigId, stock) : null;
        // Who lays pipes waits for the rig to stand: only one that no pipe reaches needs tankers
        const served = this.profile.laysPipes ? this.rigsWithoutPipe().length : allRigs;
        if (served > 0 && wantedTankers === 0) return this.unitOrder(tankerId, stock);
        if ((stock.diesel || 0) >= DIESEL_SHORT) return null;
        if (wantedTankers < Math.min(3, served * TANKERS_PER_RIG)) return this.unitOrder(tankerId, stock);
        return hasSeep && allRigs < 2 && pumping === allRigs ? this.unitOrder(rigId, stock) : null;
    }

    /** `{ order }` to give, `{ wait }` while it saves up for a step, or neither once the opening is through. */
    openingStep(census, stock, simTimeMs) {
        if (this.openingDone) return { wait: false };
        const { owned, queued, completed } = census;
        if (this.executor.isComplete(owned) || (simTimeMs >= 180000 && this.executor.hasReachedTier2(completed))) {
            this.openingDone = true;
            return { wait: false };
        }
        const step = this.executor.getNextStep({ ownedCounts: owned, queuedCounts: queued, completedBuildings: completed });
        if (!step) return { wait: !this.executor.isComplete(owned) }; // something it needs is still going up
        const isUnit = step.category === "unit";
        if (!isUnit && (this.unplaceableUntilMs.get(step.itemId) ?? 0) > simTimeMs) return { wait: false };
        if (!isUnit && this.baseSystem.yardOf(this.playerId).queue.length > 0) return { wait: true };
        const costs = (isUnit ? this.baseSystem.unitDefs : this.baseSystem.buildingDefs).get(step.itemId)?.costs;
        if (this.canPay(stock, costs)) {
            this.waiting = null;
            return { order: isUnit ? this.unitOrder(step.itemId, stock) : { itemId: step.itemId, category: "building" }, wait: true };
        }
        if (this.waiting?.itemId !== step.itemId) this.waiting = { itemId: step.itemId, sinceMs: simTimeMs };
        const waitedMs = simTimeMs - this.waiting.sinceMs;
        // Nothing digs up what it lacks: an army first, but then it saves up and trades for the building
        if (!isUnit && this.profile.allowTechTrade && waitedMs >= TRADE_AFTER_MS && waitedMs < TRADE_AFTER_MS + SKIP_AFTER_MS * 2) {
            this.lastWantedUnitCosts = costs;
            return { wait: true };
        }
        return { wait: waitedMs < SKIP_AFTER_MS };
    }

    /** Pre-AI41 build order, kept for compact (<96 tile) maps where a bigger base jams the arena. */
    legacyBuildingOrder({ owned, queued, completed, combatVehicles }, stock, keep, simTimeMs = 0) {
        const { baseSystem, faction, playerId } = this;
        const yard = baseSystem.yardOf(playerId);
        if (yard.queue.length + yard.ready.length + (yard.sites?.length ?? 0) > 0) return null;
        const wanted = [];
        const power = this.powerSystem?.powerOf(playerId)?.total;
        const lowPower = Boolean(power && power.totalConsumed > power.totalProduced);
        const powerAdvId = resolveForFaction("power-adv", "buildings", faction, baseSystem.buildingDefs);
        const hasFactory = [...completed].some((id) => hasBuildingCapability(id, "build-vehicles", baseSystem.buildingDefs));
        const techReady = combatVehicles >= 4 || simTimeMs >= 16 * 60000;
        const canBuildAdvPower = hasFactory && this.currentTier() >= 2;
        if (lowPower) wanted.push(canBuildAdvPower && (owned[powerAdvId] || 0) < 2 ? "power-adv" : "power");
        if ((stock.food || 0) < FOOD_TO_FARM) wanted.push("farm");
        const barracksId = resolveForFaction("barracks", "buildings", faction, baseSystem.buildingDefs);
        const hasBarracks = [...completed].some((id) => hasBuildingCapability(id, "build-infantry", baseSystem.buildingDefs))
            || Boolean(barracksId && (owned[barracksId] || 0) > 0);
        if (hasFactory && barracksId && !hasBarracks) wanted.push("barracks");
        if (hasFactory && techReady) {
            wanted.push("power-adv");
            wanted.push("radar");
            wanted.push("repair");
            wanted.push("airfield");
            wanted.push("tech");
            const techId = resolveForFaction("tech", "buildings", faction, baseSystem.buildingDefs);
            if (completed.has("tech") || (techId && completed.has(techId))) wanted.push("superweapon");
        }
        if (this.profile.maxFactories > 1 && combatVehicles >= 5) {
            wanted.push("barracks");
            if ((stock.steel || 0) >= 60 && (stock.concrete || 0) >= 40) wanted.push("factory");
        }
        const farmCap = this.profile.maxMines >= 3 && (stock.food || 0) < 12 ? 3 : 2;
        const radarId = resolveForFaction("radar", "buildings", faction, baseSystem.buildingDefs);
        const hasRadar = (owned[radarId] || 0) >= 1;
        for (const role of wanted) {
            const itemId = resolveForFaction(role, "buildings", faction, baseSystem.buildingDefs);
            const def = baseSystem.buildingDefs.get(itemId);
            if (!def || (queued[itemId] || 0) > 0 || (this.unplaceableUntilMs.get(itemId) ?? 0) > simTimeMs) continue;
            if (role === "power" && (owned[itemId] || 0) >= 2 && !lowPower) continue;
            if (role === "farm" && (owned[itemId] || 0) >= farmCap) continue;
            if (role === "power-adv" && (owned[itemId] || 0) >= (lowPower ? 2 : 1)) continue;
            if ((role === "radar" || role === "repair" || role === "airfield" || role === "tech" || role === "superweapon") && (owned[itemId] || 0) >= 1) continue;
            if (role === "barracks" && ((owned[itemId] || 0) >= 1 || hasBarracks)) continue;
            if (role === "factory" && (owned[itemId] || 0) >= this.profile.maxFactories) continue;
            if (!baseSystem.optionsOf(playerId).some(({ id, unlocked }) => id === itemId && unlocked)) continue;
            const roleKeep = (role === "farm" || role === "power-adv") && (owned[itemId] || 0) === 0 ? {} : keep;
            const buildKeep = hasRadar && (def.costs?.["clean-energy"] || 0) > 0
                ? { ...roleKeep, "clean-energy": Math.max(roleKeep?.["clean-energy"] || 0, 1) }
                : roleKeep;
            if (this.canPay(stock, def.costs, buildKeep)) return { itemId, category: "building" };
        }
        if (techReady) {
            const upgradeOpts = baseSystem.upgradeOptionsOf?.(playerId) || [];
            for (const opt of upgradeOpts) {
                if (!opt.unlocked || (queued[opt.id] || 0) > 0) continue;
                const upKeep = hasRadar && (opt.costs?.["clean-energy"] || 0) > 0
                    ? { ...keep, "clean-energy": Math.max(keep?.["clean-energy"] || 0, 1) }
                    : keep;
                if (this.canPay(stock, opt.costs, upKeep)) return { itemId: opt.id, category: "upgrade" };
            }
        }
        return null;
    }

    /** Power, farms, faction-styled defences, tech climb, producer scaling, and surplus drain (AI41). */
    buildingOrder(
        { owned, queued, completed, combatVehicles, army = 0, yards = 1, turrets = 0, aaSites = 0, walls = 0, bottleneck = null },
        stock,
        keep,
        simTimeMs = 0,
        { seen = null, underAttack = false, yardId = null, placementCooldowns = null, localCounts = null, wantsWall = null } = {}
    ) {
        const { baseSystem, faction, playerId } = this;
        const plan = this.growthPlan;
        const maxBarracks = plan.maxBarracks;
        const maxFactories = plan.maxFactories;
        const yard = baseSystem.yardOf(playerId);
        const yardIds = baseSystem.yardsOf?.(playerId)?.map(({ id }) => id) ?? [];
        const activeYardId = yardId ?? yardIds[0] ?? null;
        const isMainYard = !localCounts || activeYardId === null || yardIds[0] === activeYardId;
        const lineBusy = (activeYardId !== null && typeof baseSystem.lineOf === "function")
            ? baseSystem.lineOf(playerId, activeYardId).length > 0
            : (yard.queue.length > 0);
        const readyForYard = Array.isArray(yard.readyEntries) && activeYardId !== null
            ? yard.readyEntries.some((entry) => entry.payer === activeYardId || entry.payer === null)
            : (yard.ready.length > 0);
        const siteBusy = (yard.sites ?? []).some((s) => activeYardId === null || s.payer === activeYardId || s.payer === null);
        if (lineBusy || readyForYard || siteBusy) return null;

        const onCooldown = (itemId) => {
            if (!placementCooldowns) return false;
            const until = placementCooldowns.get(`${activeYardId ?? 0}:${itemId}`) ?? placementCooldowns.get(itemId) ?? -Infinity;
            return simTimeMs < until;
        };

        const power = this.powerSystem?.powerOf(playerId)?.total;
        const lowPower = Boolean(power && power.totalConsumed > power.totalProduced);
        const lowHeadroom = Boolean(power && (power.totalProduced - power.totalConsumed) < 25);
        const powerAdvId = resolveForFaction("power-adv", "buildings", faction, baseSystem.buildingDefs);
        const barracksId = resolveForFaction("barracks", "buildings", faction, baseSystem.buildingDefs);
        const factoryId = resolveForFaction("factory", "buildings", faction, baseSystem.buildingDefs);
        const refineryId = resolveForFaction("refinery", "buildings", faction, baseSystem.buildingDefs);
        const radarId = resolveForFaction("radar", "buildings", faction, baseSystem.buildingDefs);
        const techId = resolveForFaction("tech", "buildings", faction, baseSystem.buildingDefs);
        const farmId = resolveForFaction("farm", "buildings", faction, baseSystem.buildingDefs);
        const hasFactory = [...completed].some((id) => hasBuildingCapability(id, "build-vehicles", baseSystem.buildingDefs));
        const hasBarracks = [...completed].some((id) => hasBuildingCapability(id, "build-infantry", baseSystem.buildingDefs));
        const canBuildAdvPower = hasFactory && this.currentTier() >= 2;
        const growthActive = combatVehicles >= 3 || army >= 5 || simTimeMs >= plan.growthStartMs;
        const hasSurplus = (stock.steel || 0) >= HIGH_WATER.steel * plan.surplusBuildShare
            || (stock.concrete || 0) >= HIGH_WATER.concrete * plan.surplusBuildShare;
        const surplusRich = (stock.steel || 0) >= HIGH_WATER.steel * 0.8
            || (stock.concrete || 0) >= HIGH_WATER.concrete * 0.8;
        const firstWaveReady = combatVehicles >= 5 || army >= 8 || simTimeMs >= 480000 || (stock.steel || 0) >= HIGH_WATER.steel;
        const techReady = hasFactory && growthActive && firstWaveReady;

        const seenAir = Boolean(seen && Object.keys(seen).some((id) => {
            const def = baseSystem.unitDefs?.get(id);
            const uRole = roleOf(id, baseSystem.unitDefs, null, "units");
            return def?.class === "air" || def?.movementClass === "air" || uRole === "air" || uRole === "bomber";
        }));

        const infProducers = baseSystem.producersOf(playerId, "build-infantry").length;
        const vehProducers = baseSystem.producersOf(playerId, "build-vehicles").length;
        const infQueue = baseSystem.unitQueueOf(playerId, "build-infantry");
        const vehQueue = baseSystem.unitQueueOf(playerId, "build-vehicles");
        const infantryFull = infProducers > 0 && infQueue.length >= infProducers * this.profile.unitsInLine;
        const vehiclesFull = vehProducers > 0 && vehQueue.length >= vehProducers * this.profile.unitsInLine;

        const wanted = [];
        const localOverrides = new Set();
        if (!isMainYard && localCounts) {
            if (lowPower) wanted.push("power");
            if ((localCounts[refineryId] || 0) === 0 && !darkRefineryOf(this.powerSystem?.powerOf(playerId), baseSystem.buildingDefs)) {
                wanted.push("refinery");
                localOverrides.add("refinery");
            }
            if ((localCounts.turret || 0) < 2) wanted.push("turret");
            if ((localCounts["aa-site"] || 0) < 1) wanted.push("aa-site");
            if ((localCounts[farmId] || 0) < 1) wanted.push("farm");
            if ((localCounts.substation || 0) < 1) wanted.push("substation");
        }
        if (lowPower) wanted.push(canBuildAdvPower && (owned[powerAdvId] || 0) < 2 ? "power-adv" : "power");
        if ((stock.food || 0) < FOOD_TO_FARM || bottleneck === "food") wanted.push("farm");
        if (!hasBarracks && growthActive) wanted.push("barracks");
        if (underAttack) wanted.push("turret");
        if (seenAir) wanted.push("aa-site");
        if (growthActive && firstWaveReady && lowHeadroom) wanted.push(canBuildAdvPower && (owned[powerAdvId] || 0) < 3 ? "power-adv" : "power");

        const nearBuildOverflow = (stock.steel || 0) >= HIGH_WATER.steel * 0.85
            || (stock.concrete || 0) >= HIGH_WATER.concrete * 0.85;
        if (techReady) {
            const firstPowerAdv = canBuildAdvPower && (owned[powerAdvId] || 0) < 1;
            if (firstPowerAdv) wanted.push("power-adv");
            if (plan.preferTechFirst) {
                wanted.push("radar", "aa-site", "repair", "tech", "airfield", "turret", "substation", "rail-station", "wall");
            } else if (plan.wallsBesideGuns) {
                wanted.push("radar", "turret", "repair", "wall", "aa-site", "substation", "rail-station", "airfield", "tech");
            } else {
                wanted.push("radar", "turret", "repair", "aa-site", "substation", "rail-station", "airfield", "tech", "wall");
            }
            if (completed.has(techId)) wanted.push("superweapon");
        }

        const scaleTimeMs = plan.difficultyId === "normal" ? plan.expandStartMs : plan.growthStartMs;
        if (growthActive && simTimeMs >= scaleTimeMs && (combatVehicles >= 5 || army >= 8 || (plan.difficultyId !== "normal" && simTimeMs >= plan.expandStartMs))) {
            if (infantryFull || (hasSurplus && (owned[barracksId] || 0) < maxBarracks)) wanted.push("barracks");
            if (vehiclesFull || (hasSurplus && (owned[factoryId] || 0) < maxFactories)) wanted.push("factory");
        }
        if (growthActive && firstWaveReady && hasSurplus) {
            wanted.push("substation", "rail-station", "drain-turret", "drain-aa-site", "drain-wall", "farm", "power-adv");
        }

        const farmCap = firstWaveReady && (bottleneck === "food" || (stock.food || 0) < 12)
            ? plan.maxFarms
            : Math.min(2, plan.maxFarms);
        const powerAdvCap = (lowPower || lowHeadroom) ? 4 : (surplusRich ? 2 : 1);
        const coreTurretCap = (underAttack ? 2 : 0) + plan.wantedTurrets;
        const coreAaCap = (seenAir ? 2 : 0) + plan.wantedAa;
        const coreWallCap = plan.wantedWalls;
        const drainTurretCap = nearBuildOverflow
            ? Math.min(coreTurretCap + 5, Math.max(coreTurretCap + 3, turrets + 1))
            : (surplusRich ? coreTurretCap + 2 : coreTurretCap);
        const drainAaCap = nearBuildOverflow
            ? Math.min(coreAaCap + 4, Math.max(coreAaCap + 2, aaSites + 1))
            : (surplusRich ? coreAaCap + 2 : coreAaCap);
        const drainWallCap = plan.wantedWalls > 0
            ? (nearBuildOverflow ? Math.min(coreWallCap + 8, Math.max(coreWallCap + 4, walls + 2)) : (surplusRich ? coreWallCap + 4 : coreWallCap))
            : 0;
        const networkCap = Math.max(1, yards);
        const hasRadar = (owned[radarId] || 0) >= 1;
        const seenRoles = new Set();

        for (const rawRole of wanted) {
            const isDrain = rawRole.startsWith("drain-");
            const role = isDrain ? rawRole.slice(6) : rawRole;
            const isLocal = localOverrides.has(rawRole);
            const dedupeKey = isLocal ? `local:${role}` : rawRole;
            if (seenRoles.has(dedupeKey)) continue;
            seenRoles.add(dedupeKey);

            const itemId = resolveForFaction(role, "buildings", faction, baseSystem.buildingDefs);
            const def = baseSystem.buildingDefs.get(itemId);
            if (!def || (queued[itemId] || 0) > 0 || onCooldown(itemId)) continue;
            if (role === "power" && (owned[itemId] || 0) >= (lowPower ? 8 : (lowHeadroom ? 5 : 2))) continue;
            if (role === "power-adv" && (owned[itemId] || 0) >= powerAdvCap) continue;
            if (role === "farm" && !isLocal && (owned[itemId] || 0) >= farmCap) continue;
            if ((role === "radar" || role === "repair" || role === "airfield" || role === "tech" || role === "superweapon") && (owned[itemId] || 0) >= 1) continue;
            if (role === "substation" && (owned[itemId] || 0) >= networkCap) continue;
            if (role === "rail-station" && (owned[itemId] || 0) >= networkCap) continue;
            if (role === "barracks" && (owned[itemId] || 0) >= maxBarracks) continue;
            if (role === "factory" && (owned[itemId] || 0) >= maxFactories) continue;
            if (role === "turret" && turrets >= (isDrain ? drainTurretCap : coreTurretCap)) continue;
            if (role === "aa-site" && aaSites >= (isDrain ? drainAaCap : coreAaCap)) continue;
            if (!baseSystem.optionsOf(playerId).some(({ id, unlocked }) => id === itemId && unlocked)) continue;

            const roleKeep = ((role === "farm" || role === "power-adv") && (owned[itemId] || 0) === 0) || isLocal ? {} : keep;
            const buildKeep = hasRadar && (def.costs?.["clean-energy"] || 0) > 0
                ? { ...roleKeep, "clean-energy": Math.max(roleKeep?.["clean-energy"] || 0, 1) }
                : roleKeep;
            if (!this.canPay(stock, def.costs, buildKeep)) continue;
            // Asked last: looking for a place for a whole row takes a while
            if (role === "wall" && !wantsWall?.(itemId, (isDrain ? drainWallCap : coreWallCap) - walls)) continue;
            return { itemId, category: "building" };
        }
        if (techReady) {
            const upgradeOpts = baseSystem.upgradeOptionsOf?.(playerId) || [];
            for (const opt of upgradeOpts) {
                if (!opt.unlocked || (queued[opt.id] || 0) > 0) continue;
                const upKeep = hasRadar && (opt.costs?.["clean-energy"] || 0) > 0
                    ? { ...keep, "clean-energy": Math.max(keep?.["clean-energy"] || 0, 1) }
                    : keep;
                if (this.canPay(stock, opt.costs, upKeep)) return { itemId: opt.id, category: "upgrade" };
            }
        }
        return null;
    }

    /** Train one food-harvester per farm (up to 3 on normal/large maps, 2 on compact maps) once a farm and factory stand (HM03, AI41). */
    foodHarvesterOrder({ owned, queued, completed, foodHarvesters, combatVehicles, army = 0 }, stock, keep, simTimeMs = 0, { compactMap = false } = {}) {
        const foodHarvesterId = this.unitId("food-harvester");
        if (!foodHarvesterId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const farmId = resolveForFaction("farm", "buildings", this.faction, this.baseSystem.buildingDefs);
        const farmCount = [...completed].some((id) => hasBuildingCapability(id, "farm", this.baseSystem.buildingDefs))
            ? Math.max(1, owned[farmId] || 0)
            : 0;
        if (farmCount === 0) return null;
        const maxWanted = compactMap
            ? ((combatVehicles >= 4 || simTimeMs >= 16 * 60000) ? 2 : 1)
            : ((combatVehicles >= 5 || army >= 8 || simTimeMs >= 480000) ? 3 : ((combatVehicles >= 4) ? 2 : 1));
        const wanted = Math.min(maxWanted, farmCount);
        const have = foodHarvesters + (queued[foodHarvesterId] || 0);
        return have < wanted ? this.unitOrder(foodHarvesterId, stock, have === 0 ? {} : keep) : null;
    }

    /** Keep a supply truck behind the army (and more for larger forces), replacing lost ones (AI30). */
    supplyOrder({ owned, queued, combatVehicles, needsFuel }, stock, keep) {
        const supplyId = this.unitId("supply-truck");
        if (!supplyId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const wanted = combatVehicles >= 8 ? Math.max(2, Math.ceil(combatVehicles / VEHICLES_PER_SUPPLY_TRUCK)) : (combatVehicles >= 2 || needsFuel ? 1 : 0);
        const have = (owned[supplyId] || 0) + (queued[supplyId] || 0);
        return have < wanted ? this.unitOrder(supplyId, stock, keep) : null;
    }

    /** Train crystal harvesters once a dropoff refinery and vehicle factory stand (scaled by Q25 difficulty). */
    harvesterOrder({ queued, completed, harvesters, combatVehicles }, stock, keep, simTimeMs = 0) {
        if (this.profile.wantedHarvesters <= 0) return null;
        const harvesterId = this.unitId("harvester");
        if (!harvesterId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const hasDropoff = [...completed].some((id) => (
            hasBuildingCapability(id, "dropoff", this.baseSystem.buildingDefs)
            && !hasBuildingCapability(id, "headquarters", this.baseSystem.buildingDefs)
        ));
        if (!hasDropoff) return null;
        const have = harvesters + (queued[harvesterId] || 0);
        if (have >= 1 && combatVehicles < 5 && simTimeMs < 16 * 60000) return null;
        return have < this.profile.wantedHarvesters ? this.unitOrder(harvesterId, stock, keep) : null;
    }

    armyOrder({ owned, queued, completed }, stock, keep, seen, simTimeMs = 0) {
        const { baseSystem, faction } = this;
        const { armyStart = Infinity, armyPerMinute = 0 } = this.profile;
        const { unitDefs, buildingDefs, rules } = baseSystem;
        let army = 0;
        for (const counts of [owned, queued]) {
            for (const [id, count] of Object.entries(counts)) if (unitDefs.get(id)?.weapon) army += count;
        }
        if (army >= armyStart + (armyPerMinute * simTimeMs) / 60000) return null;
        const baseKeep = army >= 3
            ? {
                ...keep,
                food: Math.max(keep?.food || 0, 4),
                steel: Math.max(keep?.steel || 0, 6),
                concrete: Math.max(keep?.concrete || 0, 4),
                "dirty-energy": Math.max(keep?.["dirty-energy"] || 0, 2)
            }
            : keep;
        const armyKeep = { ...baseKeep, "clean-energy": Math.max(baseKeep?.["clean-energy"] || 0, 1) };
        const keepFor = (id) => ((unitDefs.get(id)?.costs?.["clean-energy"] || 0) > 0 ? armyKeep : baseKeep);
        const superweaponId = resolveForFaction("superweapon", "buildings", faction, buildingDefs);
        const hasSuperweapon = completed.has(superweaponId);
        const researchedTiers = baseSystem.researchedTiersOf?.(this.playerId) ?? [1];
        // A single plant can take several minutes to replace two clean energy.
        // Spend that surplus on a vehicle while retaining the emergency reserve.
        const cleanCeiling = CLEAN_RESERVE + (hasSuperweapon ? 1 : 2);
        // When clean energy piles up, steer production toward an affordable clean-energy combat unit,
        // and save steel instead of dumping it into rifles/scouts while waiting for that unit.
        if ((stock["clean-energy"] || 0) >= cleanCeiling) {
            const cleanChoice = chooseNextCounterUnit({
                faction, seenEnemies: seen, ownedUnits: owned, queuedUnits: queued, completedBuildings: completed,
                unitDefs, buildingDefs, techTiers: rules?.techTiers, researchedTiers,
                canAffordUnit: (id) => (unitDefs.get(id)?.costs?.["clean-energy"] || 0) > 0 && this.unitOrder(id, stock, keepFor(id)) !== null
            });
            if (cleanChoice) return this.unitOrder(cleanChoice.itemId, stock, keepFor(cleanChoice.itemId));
            for (const role of ["bomber", "heavy-tank", "air", "special-1", "special-2", "artillery", "apc"]) {
                const candidate = this.unitId(role);
                if (!candidate || (unitDefs.get(candidate)?.costs?.["clean-energy"] || 0) <= 0) continue;
                const cleanFallback = this.unitOrder(candidate, stock, keepFor(candidate));
                if (cleanFallback) return cleanFallback;
            }
            const hasCleanUnitUnlocked = ["bomber", "heavy-tank", "air", "special-1", "special-2", "artillery", "apc"]
                .some((role) => {
                    const candidate = this.unitId(role);
                    return candidate && this.unlocked.has(candidate) && (unitDefs.get(candidate)?.costs?.["clean-energy"] || 0) > 0;
                });
            const hasVehicleSlot = this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
                && this.baseSystem.unitQueueOf(this.playerId, "build-vehicles").length < this.baseSystem.producersOf(this.playerId, "build-vehicles").length * this.profile.unitsInLine;
            if (hasCleanUnitUnlocked && hasVehicleSlot && army >= 3 && (stock.steel || 0) < 22) return null;
        }
        // Pick the desired composition unit first so the AI saves up for tanks/tech instead of dumping steel into rifles.
        const scoutId = this.unitId("scout");
        const scouts = (owned[scoutId] || 0) + (queued[scoutId] || 0);
        const hasTanks = ["light-tank", "main-tank"]
            .map((role) => this.unitId(role))
            .some((id) => id && arePrerequisitesMet(id, completed, buildingDefs, unitDefs, rules?.techTiers, faction, researchedTiers));
        const capScouts = hasTanks && scouts >= MAX_SCOUTS && army >= 3;
        const wanted = chooseNextCounterUnit({
            faction, seenEnemies: seen, ownedUnits: owned, queuedUnits: queued, completedBuildings: completed,
            unitDefs, buildingDefs, techTiers: rules?.techTiers, researchedTiers
        });
        if (wanted) {
            const wKeep = keepFor(wanted.itemId);
            const direct = this.unitOrder(wanted.itemId, stock, wKeep);
            if (direct) return direct;
            // Only wait to save when the producer actually has a free slot, clean energy isn't the bottleneck, AND no resource is nearing overflow.
            const wantedDef = unitDefs.get(wanted.itemId);
            const cap = wantedDef ? producerCapabilityForUnit(wantedDef) : null;
            const hasFreeSlot = cap
                && this.baseSystem.unitQueueOf(this.playerId, cap).length < this.baseSystem.producersOf(this.playerId, cap).length * this.profile.unitsInLine;
            const cleanShort = (wantedDef?.costs?.["clean-energy"] || 0) > 0
                && (stock["clean-energy"] || 0) < (wantedDef.costs["clean-energy"] || 0) + (wKeep["clean-energy"] || 0);
            const nearOverflow = !capScouts && Object.entries(HIGH_WATER).some(([r, hw]) => (stock[r] || 0) >= hw * 0.7);
            const underPressure = Boolean(seen && Object.keys(seen).length > 0 && army < 6);
            if (!underPressure && army >= 3 && hasFreeSlot && !cleanShort && !this.canPay(stock, wantedDef?.costs, wKeep) && !nearOverflow) {
                this.lastWantedUnitCosts = wantedDef?.costs || null;
                return null;
            }
        }
        const choice = chooseNextCounterUnit({
            faction, seenEnemies: seen, ownedUnits: owned, queuedUnits: queued, completedBuildings: completed,
            unitDefs, buildingDefs, techTiers: rules?.techTiers, researchedTiers,
            canAffordUnit: (id) => (!capScouts || id !== scoutId) && this.unitOrder(id, stock, keepFor(id)) !== null
        });
        return choice ? this.unitOrder(choice.itemId, stock, keepFor(choice.itemId)) : null;
    }
}
