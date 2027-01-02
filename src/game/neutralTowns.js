/**
 * Pure deterministic simulation for neutral towns that can be fed and lit (GM05).
 *
 * No PIXI or DOM access. All positions are in tile coordinates unless noted,
 * and every calculation uses only plain arithmetic so saves, replays, and
 * multiplayer clients stay identical from the same seed.
 *
 * Builds the foundation for CV09 (town layout), TW18 (civilian side),
 * TW19-TW45 (living economy & building), GM39 (build a town), and GM18
 * (a person in the mayor's chair).
 */

import { NEUTRAL_FACTION } from "../data/gameData.js";
import { stepTownTraffic } from "./townTraffic.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { stepDoctorTownTrust } from "../ecs/economy/CrystalSicknessSystem.js";
import { lookupBuildingDef } from "../ecs/economy/PowerGrid.js";
import { applyTownSupplyToLayout } from "../mapgen/townLayout.js";
import { TOWN_DRY_TERRAINS } from "./townPlotRules.js";

const DEFAULT_TOWN_NAMES = Object.freeze([
    "Millbridge",
    "Harborview",
    "Oakhaven",
    "Ashford",
    "Crossroads",
    "Redwell",
    "Pinebrook",
    "Saltmarsh",
    "Fairfield",
    "Stonegate",
    "Riverbend"
]);

const TOWN_CLIMATES = new Set(["temperate", "desert", "winter"]);

export const TOWN_DEFAULTS = Object.freeze({
    radius: 6,
    food: 60,
    foodCapacity: 120,
    foodUsePerSec: 0.4,
    power: 40,
    powerCapacity: 100,
    powerUsePerSec: 0.5,
    foodTrustPerUnit: 0.35,
    powerTrustPerUnit: 0.25,
    neglectTrustDecayPerSec: 0.08,
    supplyReachTiles: 6,
    minTrust: -100,
    maxTrust: 100
});

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

function makeRng(seed) {
    let s = (Math.trunc(Number(seed)) >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function clampPadToMap(x, y, w, h, mapW, mapH) {
    const px = clamp(Math.round(x), 1, Math.max(1, mapW - w - 1));
    const py = clamp(Math.round(y), 1, Math.max(1, mapH - h - 1));
    return { x: px, y: py, w, h };
}

function isClearOfStarts(x, y, starts, minDist) {
    for (const s of starts) {
        if (Math.hypot(x - s.x, y - s.y) < minDist) return false;
    }
    return true;
}

/**
 * Determine how many neutral towns belong on a map for `playerCount` players (GM05).
 * Always returns 5..11 inclusive.
 */
export function townCountForPlayers(playerCount = 2) {
    const n = Math.trunc(Number(playerCount) || 2);
    if (n <= 2) return 5;
    if (n === 3) return 7;
    if (n <= 6) return 9;
    return 11;
}

export function createTownRecord({ id, name, x, y, climate, mapW, mapH }) {
    const stationPad = clampPadToMap(x + 4, y - 1, 4, 3, mapW, mapH);
    const substationPad = clampPadToMap(x - 7, y - 1, 3, 3, mapW, mapH);
    return {
        id,
        name,
        x: Math.round(x),
        y: Math.round(y),
        radius: TOWN_DEFAULTS.radius,
        climate: TOWN_CLIMATES.has(climate) ? climate : "temperate",
        food: TOWN_DEFAULTS.food,
        foodCapacity: TOWN_DEFAULTS.foodCapacity,
        foodUsePerSec: TOWN_DEFAULTS.foodUsePerSec,
        power: TOWN_DEFAULTS.power,
        powerCapacity: TOWN_DEFAULTS.powerCapacity,
        powerUsePerSec: TOWN_DEFAULTS.powerUsePerSec,
        powered: false,
        lit: true,
        poweredBy: null,
        trust: {},
        stationPad,
        substationPad,
        buildingIds: []
    };
}

function isDryLevelCenter(tileMap, cx, cy) {
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    let h = null;
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const tx = ix + dx;
            const ty = iy + dy;
            if (!tileMap.inBounds(tx, ty)) return false;
            if (!TOWN_DRY_TERRAINS.has(tileMap.getTerrain(tx, ty))) return false;
            const elev = tileMap.getHeight(tx, ty);
            if (elev < 0) return false;
            if (h === null) h = elev;
            else if (elev !== h) return false;
        }
    }
    return true;
}

function countDryLevelArea(tileMap, cx, cy, radius = 8) {
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    if (!tileMap.inBounds(ix, iy)) return 0;
    const baseH = tileMap.getHeight(ix, iy);
    if (baseH < 0) return 0;
    let count = 0;
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const tx = ix + dx;
            const ty = iy + dy;
            if (!tileMap.inBounds(tx, ty)) continue;
            if (!TOWN_DRY_TERRAINS.has(tileMap.getTerrain(tx, ty))) continue;
            if (tileMap.getHeight(tx, ty) === baseH) count++;
        }
    }
    return count;
}

function isClearOfTowns(x, y, placed, minDist = 14) {
    for (const t of placed) {
        if (Math.hypot(x - t.x, y - t.y) < minDist) return false;
    }
    return true;
}

function snapTownCenterToDryLand(tileMap, idealX, idealY, { starts, minStartClear, placed, margin }) {
    const ix = clamp(Math.round(idealX), margin, Math.max(margin, tileMap.width - margin));
    const iy = clamp(Math.round(idealY), margin, Math.max(margin, tileMap.height - margin));
    if (isDryLevelCenter(tileMap, ix, iy)
        && countDryLevelArea(tileMap, ix, iy, 8) >= 16
        && isClearOfStarts(ix, iy, starts, minStartClear)
        && isClearOfTowns(ix, iy, placed, 14)) {
        return { x: ix, y: iy };
    }
    const maxR = Math.max(tileMap.width, tileMap.height);
    let best = null;
    let bestScore = -1;
    for (let r = 1; r <= maxR; r++) {
        let foundIdealAtRing = false;
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
                const cx = ix + dx;
                const cy = iy + dy;
                if (cx < margin || cx > tileMap.width - margin || cy < margin || cy > tileMap.height - margin) continue;
                if (!isDryLevelCenter(tileMap, cx, cy)) continue;
                if (!isClearOfStarts(cx, cy, starts, minStartClear)) continue;
                if (!isClearOfTowns(cx, cy, placed, 14)) continue;
                const area = countDryLevelArea(tileMap, cx, cy, 8);
                if (area >= 16) {
                    if (area > bestScore) {
                        bestScore = area;
                        best = { x: cx, y: cy };
                    }
                    foundIdealAtRing = true;
                } else if (bestScore < 16 && area > bestScore) {
                    bestScore = area;
                    best = { x: cx, y: cy };
                }
            }
        }
        if (foundIdealAtRing) return best;
    }
    return best || { x: ix, y: iy };
}

/**
 * Place 5..11 neutral towns rotationally symmetrically so every player is
 * equidistant from the town set (within <=5% variance), with reserved
 * `stationPad` (4x3) and `substationPad` (3x3) beside each town.
 */
export function placeNeutralTowns({
    width = 128,
    height = 128,
    startPositions = [],
    seed = 1,
    climate = "temperate",
    tileMap = null
} = {}) {
    const mapW = Math.max(32, Math.trunc(Number(width) || 128));
    const mapH = Math.max(32, Math.trunc(Number(height) || 128));
    const starts = Array.isArray(startPositions) && startPositions.length > 0
        ? startPositions
        : [
            { x: Math.round(mapW * 0.25), y: Math.round(mapH * 0.5) },
            { x: Math.round(mapW * 0.75), y: Math.round(mapH * 0.5) }
        ];
    const count = townCountForPlayers(starts.length);
    const rng = makeRng(seed);
    const cx = mapW / 2;
    const cy = mapH / 2;
    const margin = 10;
    const avgStartDist = starts.reduce((sum, s) => sum + Math.hypot(s.x - cx, s.y - cy), 0) / starts.length;
    const minStartClear = Math.max(10, Math.min(18, avgStartDist * 0.35));

    // Deterministic rotation angle offset per seed
    const baseAngle = rng() * Math.PI * 2;
    const towns = [];

    // Town 0 at exact center (equidistant from all symmetric starts), snapped onto dry level land if tileMap is provided
    const centerPos = tileMap
        ? snapTownCenterToDryLand(tileMap, cx, cy, { starts, minStartClear, placed: towns, margin })
        : { x: cx, y: cy };
    towns.push(createTownRecord({
        id: "town-1",
        name: DEFAULT_TOWN_NAMES[0],
        x: centerPos.x,
        y: centerPos.y,
        climate,
        mapW,
        mapH
    }));

    // Ring towns arranged symmetrically around map center
    const ringCount = count - 1;
    const ringRadius = clamp(
        avgStartDist * 0.58,
        Math.min(mapW, mapH) * 0.16,
        Math.min(mapW, mapH) * 0.36
    );
    const useDualRing = ringCount >= 8 && Math.min(mapW, mapH) >= 96;
    for (let i = 0; i < ringCount; i++) {
        let angle;
        let r = ringRadius;
        if (useDualRing && i >= 4) {
            const innerIdx = i - 4;
            const innerTotal = ringCount - 4;
            angle = baseAngle + (innerIdx / innerTotal) * Math.PI * 2 + Math.PI / innerTotal;
            r = ringRadius * 0.55;
        } else {
            const outerTotal = useDualRing ? 4 : ringCount;
            angle = baseAngle + (i / outerTotal) * Math.PI * 2;
        }
        let tx = clamp(cx + Math.cos(angle) * r, margin, mapW - margin);
        let ty = clamp(cy + Math.sin(angle) * r, margin, mapH - margin);
        // Pull inward slightly if a ring town lands too close to any player start
        for (let tries = 0; tries < 6 && !isClearOfStarts(tx, ty, starts, minStartClear); tries++) {
            r *= 0.85;
            tx = clamp(cx + Math.cos(angle) * r, margin, mapW - margin);
            ty = clamp(cy + Math.sin(angle) * r, margin, mapH - margin);
        }
        if (tileMap) {
            const snapped = snapTownCenterToDryLand(tileMap, tx, ty, { starts, minStartClear, placed: towns, margin });
            tx = snapped.x;
            ty = snapped.y;
        }
        towns.push(createTownRecord({
            id: `town-${i + 2}`,
            name: DEFAULT_TOWN_NAMES[(i + 1) % DEFAULT_TOWN_NAMES.length],
            x: tx,
            y: ty,
            climate,
            mapW,
            mapH
        }));
    }

    return towns;
}

function getTown(match, townId) {
    if (!match || !Array.isArray(match.neutralTowns)) return null;
    return match.neutralTowns.find((t) => t && t.id === townId) || null;
}

function adjustTrust(town, sideId, delta) {
    if (!town || !sideId || sideId === NEUTRAL_FACTION) return 0;
    if (!town.trust || typeof town.trust !== "object") town.trust = {};
    const prev = Number(town.trust[sideId] || 0);
    const next = clamp(prev + delta, TOWN_DEFAULTS.minTrust, TOWN_DEFAULTS.maxTrust);
    town.trust[sideId] = Math.round(next * 100) / 100;
    return town.trust[sideId];
}

/**
 * Deliver food from `sideId` (truck, train, or scripted convoy) to a town.
 * Raises the town's trust in `sideId`.
 */
export function deliverTownFood(match, townId, sideId, amount) {
    const town = getTown(match, townId);
    const qty = Math.max(0, Number(amount) || 0);
    if (!town || qty <= 0) return { delivered: 0, food: town?.food ?? 0, trust: town?.trust?.[sideId] ?? 0 };
    const room = Math.max(0, town.foodCapacity - town.food);
    const delivered = Math.min(room, qty);
    town.food = Math.round((town.food + delivered) * 100) / 100;
    const trust = delivered > 0
        ? adjustTrust(town, sideId, delivered * TOWN_DEFAULTS.foodTrustPerUnit)
        : (town.trust?.[sideId] ?? 0);
    return { delivered, food: town.food, trust };
}

/**
 * Deliver power from `sideId` (power line or substation) to a town.
 * Sets `powered = true`, records `poweredBy`, and raises trust in `sideId`.
 */
export function deliverTownPower(match, townId, sideId, amount) {
    const town = getTown(match, townId);
    const qty = Math.max(0, Number(amount) || 0);
    if (!town || qty <= 0) return { delivered: 0, power: town?.power ?? 0, trust: town?.trust?.[sideId] ?? 0 };
    const room = Math.max(0, town.powerCapacity - town.power);
    const delivered = Math.min(room, qty);
    town.power = Math.round((town.power + delivered) * 100) / 100;
    if (sideId && sideId !== NEUTRAL_FACTION) {
        town.powered = true;
        town.poweredBy = sideId;
    }
    town.lit = town.powered || town.power > 0;
    const trust = delivered > 0
        ? adjustTrust(town, sideId, delivered * TOWN_DEFAULTS.powerTrustPerUnit)
        : (town.trust?.[sideId] ?? 0);
    return { delivered, power: town.power, trust };
}

/**
 * Shelling or bombing a neutral town immediately lowers the attacker's trust
 * in **every town on the map at once** (direct hit town takes a heavier hit).
 */
export function recordTownAttack(match, townId, attackerSide, damage = 0) {
    if (!match || !Array.isArray(match.neutralTowns)) return false;
    if (!attackerSide || attackerSide === NEUTRAL_FACTION) return false;
    const dmg = Math.max(0, Number(damage) || 0);
    const directPenalty = Math.max(8, dmg * 0.25);
    const globalPenalty = Math.max(4, dmg * 0.12);
    for (const town of match.neutralTowns) {
        if (!town) continue;
        const pen = town.id === townId ? directPenalty : globalPenalty;
        adjustTrust(town, attackerSide, -pen);
    }
    return true;
}

function findPowerSupplier(town, world, powerSystem, tileSize) {
    if (!world || !powerSystem) return null;
    const tx = (town.x + 0.5) * tileSize;
    const ty = (town.y + 0.5) * tileSize;
    const sx = (town.substationPad.x + town.substationPad.w * 0.5) * tileSize;
    const sy = (town.substationPad.y + town.substationPad.h * 0.5) * tileSize;

    for (const entity of world.entities || []) {
        if (!entity || !entity.active) continue;
        const b = entity.getComponent?.(BuildingComponent);
        const tr = entity.getComponent?.(TransformComponent);
        if (!b || !tr || b.constructing) continue;
        const side = b.playerId ?? b.faction;
        if (!side || side === NEUTRAL_FACTION) continue;
        if (!b.powered) continue;
        const def = powerSystem.buildingDefs ? lookupBuildingDef(powerSystem.buildingDefs, b.buildingType, b.faction) : null;
        const rangeTiles = Number(def?.powerRange || 0);
        if (rangeTiles <= 0) continue;
        const reachPx = rangeTiles * tileSize;
        if (Math.hypot(tr.x - tx, tr.y - ty) <= reachPx || Math.hypot(tr.x - sx, tr.y - sy) <= reachPx) {
            return side;
        }
    }
    return null;
}

function checkNearbyFoodDelivery(town, match, world, tileSize, dtSec) {
    if (!world || town.food >= town.foodCapacity) return;
    const tx = (town.x + 0.5) * tileSize;
    const ty = (town.y + 0.5) * tileSize;
    const sx = (town.stationPad.x + town.stationPad.w * 0.5) * tileSize;
    const sy = (town.stationPad.y + town.stationPad.h * 0.5) * tileSize;
    const reachPx = TOWN_DEFAULTS.supplyReachTiles * tileSize;

    for (const entity of world.entities || []) {
        if (!entity || !entity.active) continue;
        const u = entity.getComponent?.(UnitComponent);
        const tr = entity.getComponent?.(TransformComponent);
        if (!u || !tr) continue;
        const side = u.playerId ?? u.faction;
        if (!side || side === NEUTRAL_FACTION) continue;
        const isHauler = u.unitType === "food-truck"
            || u.deliveringFoodToTown === town.id;
        if (!isHauler) continue;
        if (Math.hypot(tr.x - tx, tr.y - ty) <= reachPx || Math.hypot(tr.x - sx, tr.y - sy) <= reachPx) {
            const pool = match?.resources?.[side];
            const available = Number(pool?.food || 0);
            if (available <= 0) continue;
            const transfer = Math.min(available, 2.0 * dtSec, town.foodCapacity - town.food);
            if (transfer > 0) {
                pool.food = Math.max(0, Math.round((available - transfer) * 100) / 100);
                deliverTownFood(match, town.id, side, transfer);
            }
        }
    }
}

/**
 * Advance every neutral town by `dtSec` seconds: consumes food & power,
 * checks nearby power lines/sources and food haulers/trains, decays trust on
 * hunger or darkness, and updates `lit` state on town buildings.
 */
export function stepNeutralTowns(match, dtSec, { world = null, powerSystem = null, tileSize = 48, tileMap = null } = {}) {
    if (!match || !Array.isArray(match.neutralTowns) || match.neutralTowns.length === 0) return;
    const dt = Math.max(0, Number(dtSec) || 0);
    if (dt === 0) return;

    for (const town of match.neutralTowns) {
        if (!town) continue;

        // Continuous consumption
        town.food = Math.max(0, Math.round((town.food - town.foodUsePerSec * dt) * 100) / 100);
        town.power = Math.max(0, Math.round((town.power - town.powerUsePerSec * dt) * 100) / 100);

        // Automatic power-line / substation supply
        const supplier = findPowerSupplier(town, world, powerSystem, tileSize);
        if (supplier) {
            deliverTownPower(match, town.id, supplier, (town.powerUsePerSec + 0.6) * dt);
        } else {
            town.powered = false;
            if (town.power <= 0) town.poweredBy = null;
        }

        // Automatic food drop-off by nearby trucks / harvesters / supply units
        checkNearbyFoodDelivery(town, match, world, tileSize, dt);

        // Hunger & darkness slowly erode positive trust
        const hungry = town.food <= 0;
        const dark = !town.powered && town.power <= 0;
        if (hungry || dark) {
            const unmetCount = (hungry ? 1 : 0) + (dark ? 1 : 0);
            const decay = TOWN_DEFAULTS.neglectTrustDecayPerSec * unmetCount * dt;
            for (const side of Object.keys(town.trust || {})) {
                if (town.trust[side] > 0) {
                    adjustTrust(town, side, -Math.min(town.trust[side], decay));
                }
            }
        }

        town.lit = town.powered || town.power > 0;
        if (town.layout) applyTownSupplyToLayout(town.layout, town);

        // Sync `lit` flag to any linked neutral building entities
        if (world && Array.isArray(town.buildingIds) && town.buildingIds.length > 0) {
            for (const bId of town.buildingIds) {
                const ent = world.getEntityById?.(bId);
                const b = ent?.getComponent?.(BuildingComponent);
                if (b) b.lit = town.lit;
            }
        }
    }

    if (world) {
        stepDoctorTownTrust(match, world, dt, { tileSize });
    }
    stepTownTraffic(match, dt, { tileMap });
}

export function formatTownDuration(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${String(rem).padStart(2, "0")}s`;
}

/**
 * Pure display summary for the town selection panel (GM05).
 */
export function describeTownPanel(town, { viewerSide = null } = {}) {
    if (!town) return null;
    const foodSecondsLeft = town.foodUsePerSec > 0 ? town.food / town.foodUsePerSec : 0;
    const powerSecondsLeft = town.powerUsePerSec > 0 ? town.power / town.powerUsePerSec : 0;
    const trust = viewerSide ? Number(town.trust?.[viewerSide] || 0) : 0;
    const hungry = town.food <= 0;
    const dark = !town.lit;
    const status = hungry && dark ? "hungry & dark" : hungry ? "hungry" : dark ? "dark" : "supplied";
    return {
        id: town.id,
        name: town.name,
        food: Math.round(town.food),
        foodCapacity: town.foodCapacity,
        foodSecondsLeft: Math.floor(foodSecondsLeft),
        foodText: `${Math.round(town.food)}/${town.foodCapacity} (${formatTownDuration(foodSecondsLeft)})`,
        power: Math.round(town.power),
        powerCapacity: town.powerCapacity,
        powerSecondsLeft: Math.floor(powerSecondsLeft),
        powerText: `${Math.round(town.power)}/${town.powerCapacity} (${formatTownDuration(powerSecondsLeft)})`,
        lit: Boolean(town.lit),
        poweredBy: town.poweredBy || null,
        trust: Math.round(trust * 10) / 10,
        status
    };
}

export function serializeNeutralTowns(match) {
    if (!match || !Array.isArray(match.neutralTowns)) return [];
    return match.neutralTowns.map((t) => ({
        ...t,
        trust: { ...(t.trust || {}) },
        stationPad: { ...t.stationPad },
        substationPad: { ...t.substationPad },
        buildingIds: [...(t.buildingIds || [])],
        ...(t.layout ? { layout: JSON.parse(JSON.stringify(t.layout)) } : {}),
        ...(t.populationState ? { populationState: JSON.parse(JSON.stringify(t.populationState)) } : {}),
        ...(t.workState ? { workState: JSON.parse(JSON.stringify(t.workState)) } : {}),
        ...(t.builderState ? { builderState: JSON.parse(JSON.stringify(t.builderState)) } : {}),
        ...(t.serviceState ? { serviceState: JSON.parse(JSON.stringify(t.serviceState)) } : {}),
        ...(t.gatheringState ? { gatheringState: JSON.parse(JSON.stringify(t.gatheringState)) } : {}),
        ...(t.moodState ? { moodState: JSON.parse(JSON.stringify(t.moodState)) } : {}),
        ...(t.techState ? { techState: JSON.parse(JSON.stringify(t.techState)) } : {}),
        ...(t.influenceState ? { influenceState: JSON.parse(JSON.stringify(t.influenceState)) } : {}),
        ...(t.industryState ? { industryState: JSON.parse(JSON.stringify(t.industryState)) } : {}),
        ...(t.streetState ? { streetState: JSON.parse(JSON.stringify(t.streetState)) } : {}),
        ...(t.roadState ? { roadState: JSON.parse(JSON.stringify(t.roadState)) } : {}),
        ...(t.railwayState ? { railwayState: JSON.parse(JSON.stringify(t.railwayState)) } : {}),
        ...(t.mineState ? { mineState: JSON.parse(JSON.stringify(t.mineState)) } : {}),
        ...(t.residents ? { residents: JSON.parse(JSON.stringify(t.residents)) } : {}),
        ...(t.requestState ? { requestState: JSON.parse(JSON.stringify(t.requestState)) } : {}),
        ...(t.reactionState ? { reactionState: JSON.parse(JSON.stringify(t.reactionState)) } : {})
    }));
}

export function restoreNeutralTowns(match, saved) {
    if (!match) return [];
    const list = Array.isArray(saved)
        ? saved.map((t) => ({
            ...t,
            trust: { ...(t.trust || {}) },
            stationPad: { ...t.stationPad },
            substationPad: { ...t.substationPad },
            buildingIds: [...(t.buildingIds || [])],
            ...(t.layout ? { layout: JSON.parse(JSON.stringify(t.layout)) } : {}),
            ...(t.populationState ? { populationState: JSON.parse(JSON.stringify(t.populationState)) } : {}),
            ...(t.workState ? { workState: JSON.parse(JSON.stringify(t.workState)) } : {}),
            ...(t.builderState ? { builderState: JSON.parse(JSON.stringify(t.builderState)) } : {}),
            ...(t.serviceState ? { serviceState: JSON.parse(JSON.stringify(t.serviceState)) } : {}),
            ...(t.gatheringState ? { gatheringState: JSON.parse(JSON.stringify(t.gatheringState)) } : {}),
            ...(t.moodState ? { moodState: JSON.parse(JSON.stringify(t.moodState)) } : {}),
            ...(t.techState ? { techState: JSON.parse(JSON.stringify(t.techState)) } : {}),
            ...(t.influenceState ? { influenceState: JSON.parse(JSON.stringify(t.influenceState)) } : {}),
            ...(t.industryState ? { industryState: JSON.parse(JSON.stringify(t.industryState)) } : {}),
            ...(t.streetState ? { streetState: JSON.parse(JSON.stringify(t.streetState)) } : {}),
            ...(t.roadState ? { roadState: JSON.parse(JSON.stringify(t.roadState)) } : {}),
            ...(t.railwayState ? { railwayState: JSON.parse(JSON.stringify(t.railwayState)) } : {}),
            ...(t.mineState ? { mineState: JSON.parse(JSON.stringify(t.mineState)) } : {}),
            ...(t.residents ? { residents: JSON.parse(JSON.stringify(t.residents)) } : {}),
            ...(t.requestState ? { requestState: JSON.parse(JSON.stringify(t.requestState)) } : {}),
            ...(t.reactionState ? { reactionState: JSON.parse(JSON.stringify(t.reactionState)) } : {})
        }))
        : [];
    match.neutralTowns = list;
    return list;
}
