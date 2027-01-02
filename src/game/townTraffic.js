/**
 * TW05 — Cars, buses and carts in towns, and accidents.
 *
 * Pure deterministic ESM module: zero DOM, PIXI, Math.random, or wall-clock calls.
 * All state lives as plain JSON on `match.townTraffic` so SaveLoad.js preserves
 * it verbatim without extra hooks.
 */

import { NEUTRAL_FACTION } from "../data/gameData.js";
import {
    advanceAlongWay,
    findGroundWay,
    findNearestDoor,
    getTownWayGraph,
    isPassableGroundTile
} from "./townWays.js";

const lastTileMapByTownState = new WeakMap();

export const VEHICLE_KINDS = Object.freeze([
    "car",
    "bus",
    "van",
    "pickup",
    "tractor",
    "horse-cart",
    "donkey-cart",
    "bicycle"
]);

/** Stable deterministic hook kinds for NALF AB31 commandeering (never emergency/public vehicles). */
export const COMMANDEERABLE_KINDS = Object.freeze(["car", "van", "pickup"]);

export const ACCIDENT_COOLDOWN_SEC = 600; // max 1 accident per town per ~10 minutes
export const ACCIDENT_BASE_RATE_PER_SEC = 1 / 2400; // rare baseline per town per second
export const ACCIDENT_TOW_CLEAR_SEC = 60; // tow truck clears after 1 minute
export const MILITARY_YIELD_RADIUS_TILES = 6;
export const PEDESTRIAN_STOP_RADIUS_TILES = 2.5;
export const CROSSING_YIELD_RADIUS_TILES = 2.0;
export const ACCIDENT_SLOW_RADIUS_TILES = 5.0;
export const COMBAT_FLEE_RADIUS_TILES = 14;
export const PARKED_CAR_CRUSH_TRUST_PENALTY = 3;

export const VEHICLE_CAPS = Object.freeze({
    village: 5,
    "small-town": 8,
    "big-town": 16,
    "major-city": 30
});

export const ACCIDENT_MULTIPLIERS = Object.freeze({
    night: 2.0,
    rain: 1.8,
    ice: 2.4,
    drunk: 3.0
});

const KIND_SPEED_TILES_PER_SEC = Object.freeze({
    car: 2.6,
    bus: 2.0,
    van: 2.2,
    pickup: 2.4,
    tractor: 1.0,
    "horse-cart": 0.9,
    "donkey-cart": 0.75,
    bicycle: 1.4
});

const SPRITE_ID_BY_KIND = Object.freeze({
    car: "n-town-veh-car",
    bus: "n-town-veh-bus",
    van: "n-town-veh-van",
    pickup: "n-town-veh-pickup",
    tractor: "n-town-veh-tractor",
    "horse-cart": "n-town-veh-horse-cart",
    "donkey-cart": "n-town-veh-donkey-cart",
    bicycle: "n-town-veh-bicycle"
});

const NON_COMMANDEERABLE_SPECIALS = new Set(["ambulance", "fire-engine", "police-car"]);

function nextRng(state) {
    // Deterministic 32-bit LCG (Numerical Recipes constants)
    let s = (Number(state.seed) >>> 0) || 1;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    state.seed = s;
    return s / 4294967296;
}

function hashSeed(input) {
    const str = String(input ?? "tw05");
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
}

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

function distTiles(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function sizeKeyOf(town) {
    const raw = String(town?.size || town?.tier || "small-town").toLowerCase();
    if (raw in VEHICLE_CAPS) return raw;
    const n = town?.layout?.buildings?.length ?? 0;
    if (n >= 60) return "major-city";
    if (n >= 20) return "big-town";
    if (n >= 12) return "small-town";
    return "village";
}

function isDesertOrVillage(town) {
    const climate = String(town?.climate || town?.biome || "").toLowerCase();
    const size = sizeKeyOf(town);
    return climate === "desert" || size === "village";
}

/** Share of private cars actively driving by hour of day (0-23). */
export function drivingShareForHour(hour = 12) {
    const h = ((Number(hour) || 0) % 24 + 24) % 24;
    if (h >= 7 && h < 9.5) return 0.75; // morning commute to work
    if (h >= 10 && h < 16) return 0.55; // daytime shopping & errands
    if (h >= 17 && h < 19.5) return 0.80; // evening return home
    if (h >= 19.5 && h < 22) return 0.30;
    if (h >= 5.5 && h < 7) return 0.25;
    return 0.08; // midnight / late night mostly parked
}

/** Compute per-second accident probability for a single town given current conditions. */
export function computeAccidentProbability({
    baseRatePerSec = ACCIDENT_BASE_RATE_PER_SEC,
    isNight = false,
    weather = "sunny",
    hasDrunkOnRoad = false
} = {}) {
    let rate = Math.max(0, Number(baseRatePerSec) || 0);
    if (isNight) rate *= ACCIDENT_MULTIPLIERS.night;
    const w = String(weather || "sunny").toLowerCase();
    if (w === "rain" || w === "storm") rate *= ACCIDENT_MULTIPLIERS.rain;
    if (w === "ice" || w === "snow" || w === "frost") rate *= ACCIDENT_MULTIPLIERS.ice;
    if (hasDrunkOnRoad) rate *= ACCIDENT_MULTIPLIERS.drunk;
    return rate;
}

function buildTownRoadLoop(town) {
    const cx = Number(town?.x) || 0;
    const cy = Number(town?.y) || 0;
    const half = sizeKeyOf(town) === "major-city" ? 12 : sizeKeyOf(town) === "big-town" ? 8 : 5;
    return [
        { x: cx - half, y: cy - half, crossing: true },
        { x: cx + half, y: cy - half, crossing: true },
        { x: cx + half, y: cy + half, crossing: true },
        { x: cx - half, y: cy + half, crossing: true }
    ];
}

function buildStopsForTown(loop) {
    const [p0, p1, p2, p3] = loop;
    return {
        busStops: [
            { x: (p0.x + p1.x) * 0.5, y: p0.y },
            { x: (p2.x + p3.x) * 0.5, y: p2.y }
        ],
        shopStops: [
            { x: p1.x, y: (p1.y + p2.y) * 0.5 },
            { x: p3.x, y: (p3.y + p0.y) * 0.5 }
        ]
    };
}

function createTownTrafficState(town, seed) {
    const size = sizeKeyOf(town);
    const cap = VEHICLE_CAPS[size];
    const loop = buildTownRoadLoop(town);
    const stops = buildStopsForTown(loop);
    const rngState = { seed: hashSeed(`${seed}:${town.id}`) };
    const vehicles = [];
    const wantDonkey = isDesertOrVillage(town);

    // Guaranteed balanced mix up to TW01 vehicle cap
    const template = [];
    if (wantDonkey) template.push("donkey-cart");
    template.push("car", "van", "pickup", "bicycle");
    if (size !== "village") template.push("bus");
    if (size === "village" || size === "small-town") template.push("tractor", "horse-cart");
    while (template.length < cap) {
        const roll = nextRng(rngState);
        if (roll < 0.48) template.push("car");
        else if (roll < 0.62) template.push("bicycle");
        else if (roll < 0.76) template.push("van");
        else if (roll < 0.88) template.push("pickup");
        else template.push(wantDonkey ? "donkey-cart" : "horse-cart");
    }

    for (let i = 0; i < cap; i++) {
        const kind = template[i];
        const wpIdx = i % loop.length;
        const nextIdx = (wpIdx + 1) % loop.length;
        const wp = loop[wpIdx];
        const nwp = loop[nextIdx];
        const dx = nwp.x - wp.x;
        const dy = nwp.y - wp.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        // Right-hand lane offset (perpendicular right vector in screen Y-down coordinates)
        const rightX = -uy;
        const rightY = ux;
        const laneOffset = 0.35;
        const t = (i * 0.23) % 1;
        const x = wp.x + dx * t + rightX * laneOffset;
        const y = wp.y + dy * t + rightY * laneOffset;
        const isCmd = COMMANDEERABLE_KINDS.includes(kind);
        vehicles.push({
            id: `${town.id}-veh-${i + 1}`,
            townId: town.id,
            kind,
            spriteId: SPRITE_ID_BY_KIND[kind],
            commandeerKind: isCmd ? kind : null,
            owner: NEUTRAL_FACTION,
            isPlayerVehicle: false,
            x: Math.round(x * 100) / 100,
            y: Math.round(y * 100) / 100,
            headingRad: Math.round(Math.atan2(uy, ux) * 1000) / 1000,
            lane: "right",
            laneOffset,
            waypointIdx: nextIdx,
            speed: KIND_SPEED_TILES_PER_SEC[kind],
            speedScale: 1,
            state: kind === "car" ? (i % 3 === 0 ? "driving" : "parked") : "driving",
            purpose: kind === "car" ? (i % 2 === 0 ? "commute" : "shop") : kind === "bus" ? "route" : kind === "van" ? "delivery" : "local",
            stopTimerSec: 0,
            abandoned: false,
            crushed: false,
            inAccident: false,
            accidentId: null,
            militaryPushPast: false
        });
    }

    return {
        townId: town.id,
        size,
        climate: String(town?.climate || town?.biome || "temperate").toLowerCase(),
        seed: rngState.seed,
        loop,
        busStops: stops.busStops,
        shopStops: stops.shopStops,
        vehicles,
        activeAccident: null,
        lastAccidentAtSec: -ACCIDENT_COOLDOWN_SEC,
        accidentCount: 0,
        events: []
    };
}

/** Initialise `match.townTraffic` for all neutral towns deterministically. */
export function initTownTraffic(match, towns = null, { seed = 1, tileMap = null } = {}) {
    if (!match) return null;
    const list = Array.isArray(towns) ? towns : (Array.isArray(match.neutralTowns) ? match.neutralTowns : []);
    const byTown = {};
    for (const town of list) {
        if (!town || !town.id) continue;
        const st = createTownTrafficState(town, seed);
        if (tileMap) syncTownTrafficWays(st, town, tileMap, list);
        byTown[town.id] = st;
    }
    match.townTraffic = {
        seed: hashSeed(seed),
        timeSec: 0,
        byTown,
        fireCalls: []
    };
    return match.townTraffic;
}

function ensureTownTraffic(match, town, tileMap = null) {
    if (!match.townTraffic || !match.townTraffic.byTown) {
        initTownTraffic(match, match.neutralTowns || [town], { seed: match.seed ?? 1, tileMap });
    }
    if (!match.townTraffic.byTown[town.id]) {
        const st = createTownTrafficState(town, match.townTraffic.seed);
        if (tileMap) syncTownTrafficWays(st, town, tileMap, match.neutralTowns);
        match.townTraffic.byTown[town.id] = st;
    }
    return match.townTraffic.byTown[town.id];
}

/**
 * Trigger a deterministic traffic accident between two civilian cars (never
 * player vehicles) with tyre squeal, crooked cars, steam, broken lamp, arguing
 * drivers, crowd onlookers, optional rare fire call, and 60s tow clearance.
 */
export function startTownAccident(match, townId, { x, y, catchesFire = false, onFireCall = null, tileMap = null } = {}) {
    const state = match?.townTraffic?.byTown?.[townId];
    if (!state) return null;
    if (state.activeAccident) return null;
    const now = Number(match.townTraffic.timeSec) || 0;
    if (now - state.lastAccidentAtSec < ACCIDENT_COOLDOWN_SEC) return null;

    const candidates = state.vehicles.filter((v) =>
        !v.isPlayerVehicle
        && !v.crushed
        && !v.inAccident
        && v.owner === NEUTRAL_FACTION
        && (v.kind === "car" || v.kind === "van" || v.kind === "pickup")
    );
    if (candidates.length < 2) return null;

    const map = tileMap || lastTileMapByTownState.get(state) || null;
    const a = candidates[0];
    const b = candidates[1];
    let ax = Number.isFinite(x) ? x : a.x;
    let ay = Number.isFinite(y) ? y : a.y;
    let bx = Math.round((ax + 0.9) * 100) / 100;
    let by = Math.round((ay + 0.35) * 100) / 100;
    if (map) {
        const town = Array.isArray(match?.neutralTowns) ? match.neutralTowns.find((t) => t?.id === townId) : null;
        if (!isPassableGroundTile(map, Math.floor(ax), Math.floor(ay), { kind: "town-vehicle" })) {
            const safeA = findNearestDoor(map, ax, ay, town, match?.neutralTowns, { kind: "town-vehicle" });
            if (safeA) {
                ax = safeA.x;
                ay = safeA.y;
            }
        }
        if (!isPassableGroundTile(map, Math.floor(bx), Math.floor(by), { kind: "town-vehicle" })) {
            const safeB = findNearestDoor(map, ax + 0.5, ay, town, match?.neutralTowns, { kind: "town-vehicle" });
            bx = safeB ? safeB.x : ax;
            by = safeB ? safeB.y : ay;
        }
    }
    const id = `${townId}-acc-${state.accidentCount + 1}`;
    a.inAccident = true;
    a.accidentId = id;
    a.state = "accident";
    a.x = ax;
    a.y = ay;
    a.headingRad = 0.42; // crooked angle
    b.inAccident = true;
    b.accidentId = id;
    b.state = "accident";
    b.x = bx;
    b.y = by;
    b.headingRad = -0.58; // crooked angle

    const accident = {
        id,
        townId,
        phase: "squeal",
        elapsedSec: 0,
        x: ax,
        y: ay,
        vehicleIds: [a.id, b.id],
        tyreSqueal: true,
        steam: true,
        brokenLamp: true,
        driversOut: 0,
        arguing: false,
        onlookerCount: 0,
        towDispatched: false,
        towClearSec: ACCIDENT_TOW_CLEAR_SEC,
        catchesFire: Boolean(catchesFire),
        fireCalled: false,
        casualties: 0
    };
    state.activeAccident = accident;
    state.lastAccidentAtSec = now;
    state.accidentCount += 1;
    state.events.push({ type: "accident-squeal", accidentId: id, atSec: now, x: ax, y: ay });
    if (state.events.length > 24) state.events.shift();

    if (accident.catchesFire) {
        accident.fireCalled = true;
        const call = { townId, accidentId: id, x: ax, y: ay, atSec: now };
        match.townTraffic.fireCalls.push(call);
        if (typeof onFireCall === "function") onFireCall(call);
    }
    return accident;
}

function advanceAccident(match, state, dt, onFireCall) {
    const acc = state.activeAccident;
    if (!acc) return;
    acc.elapsedSec += dt;

    if (acc.phase === "squeal" && acc.elapsedSec >= 2) {
        acc.phase = "crooked";
        state.events.push({ type: "accident-crooked", accidentId: acc.id, atSec: match.townTraffic.timeSec });
    }
    if (acc.phase === "crooked" && acc.elapsedSec >= 5) {
        acc.phase = "arguing";
        acc.driversOut = 2;
        acc.arguing = true;
        acc.onlookerCount = 3;
        state.events.push({ type: "accident-arguing", accidentId: acc.id, atSec: match.townTraffic.timeSec });
        if (acc.catchesFire && !acc.fireCalled) {
            acc.fireCalled = true;
            const call = { townId: state.townId, accidentId: acc.id, x: acc.x, y: acc.y, atSec: match.townTraffic.timeSec };
            match.townTraffic.fireCalls.push(call);
            if (typeof onFireCall === "function") onFireCall(call);
        }
    }
    if (acc.phase === "arguing" && acc.elapsedSec >= 18) {
        acc.phase = "tow-clearing";
        acc.towDispatched = true;
        state.events.push({ type: "accident-tow-arrived", accidentId: acc.id, atSec: match.townTraffic.timeSec });
    }
    if (acc.elapsedSec >= acc.towClearSec) {
        for (const vid of acc.vehicleIds) {
            const v = state.vehicles.find((u) => u.id === vid);
            if (v) {
                v.inAccident = false;
                v.accidentId = null;
                v.state = "driving";
                v.speedScale = 1;
            }
        }
        acc.phase = "cleared";
        acc.steam = false;
        acc.arguing = false;
        acc.onlookerCount = 0;
        state.events.push({ type: "accident-cleared", accidentId: acc.id, atSec: match.townTraffic.timeSec });
        state.activeAccident = null;
    }
}

/**
 * Notify town traffic that shots fell near `(x, y)` (in tile coords):
 * drivers either abandon their vehicle and flee on foot (preserving
 * `commandeerKind` for AB31) or turn around and drive out of town.
 */
export function notifyTownTrafficCombat(match, { x, y, radiusTiles = COMBAT_FLEE_RADIUS_TILES } = {}) {
    if (!match?.townTraffic?.byTown) return 0;
    let affected = 0;
    for (const state of Object.values(match.townTraffic.byTown)) {
        for (const v of state.vehicles) {
            if (v.crushed || v.isPlayerVehicle || v.inAccident) continue;
            if (distTiles(v.x, v.y, x, y) <= radiusTiles) {
                affected++;
                const fleeRoll = nextRng(state);
                if (fleeRoll < 0.5 && v.commandeerKind) {
                    v.abandoned = true;
                    v.state = "abandoned";
                    v.speedScale = 0;
                } else {
                    v.state = "fleeing-town";
                    v.headingRad = Math.atan2(v.y - y, v.x - x);
                    v.speedScale = 1.35;
                }
            }
        }
    }
    return affected;
}

/**
 * Tank drives over a parked town car: marks it crushed and applies a small
 * trust penalty to the offending faction in that town.
 */
export function crushParkedTownCar(match, townId, vehicleId, attackerFaction = null) {
    const state = match?.townTraffic?.byTown?.[townId];
    if (!state) return { ok: false, reason: "no-town" };
    const veh = state.vehicles.find((v) => v.id === vehicleId);
    if (!veh) return { ok: false, reason: "no-vehicle" };
    if (veh.crushed) return { ok: false, reason: "already-crushed" };
    if (veh.state !== "parked" && !veh.abandoned) return { ok: false, reason: "not-parked" };
    veh.crushed = true;
    veh.state = "crushed";
    veh.speedScale = 0;

    let trustAfter = null;
    if (attackerFaction && attackerFaction !== NEUTRAL_FACTION && Array.isArray(match.neutralTowns)) {
        const town = match.neutralTowns.find((t) => t && t.id === townId);
        if (town) {
            if (!town.trust) town.trust = {};
            const cur = Number(town.trust[attackerFaction]) || 0;
            trustAfter = clamp(cur - PARKED_CAR_CRUSH_TRUST_PENALTY, -100, 100);
            town.trust[attackerFaction] = trustAfter;
        }
    }
    return { ok: true, vehicleId, trustAfter };
}

/**
 * Return unoccupied parked or abandoned town vehicles exposing stable AB31
 * `commandeerKind` (`car`, `van`, `pickup`). Never includes ambulances, fire
 * engines, police cars, buses, tractors, carts, or bicycles.
 */
export function getCommandeerableTownVehicles(match, townId = null) {
    if (!match?.townTraffic?.byTown) return [];
    const states = townId
        ? (match.townTraffic.byTown[townId] ? [match.townTraffic.byTown[townId]] : [])
        : Object.values(match.townTraffic.byTown);
    const out = [];
    for (const st of states) {
        for (const v of st.vehicles) {
            if (v.crushed || v.inAccident || v.isPlayerVehicle) continue;
            if (NON_COMMANDEERABLE_SPECIALS.has(v.kind)) continue;
            if (!v.commandeerKind || !COMMANDEERABLE_KINDS.includes(v.commandeerKind)) continue;
            if (v.state === "parked" || v.abandoned) {
                out.push({
                    id: v.id,
                    townId: v.townId,
                    kind: v.kind,
                    commandeerKind: v.commandeerKind,
                    x: v.x,
                    y: v.y,
                    abandoned: Boolean(v.abandoned)
                });
            }
        }
    }
    return out;
}

function round2(v) {
    return Math.round(v * 100) / 100;
}

function isDryVehicleTile(tileMap, wx, wy) {
    if (!tileMap) return true;
    return isPassableGroundTile(tileMap, Math.floor(wx), Math.floor(wy), { kind: "town-vehicle" });
}

function pickNearestLoopIdx(loop, x, y) {
    if (!Array.isArray(loop) || loop.length === 0) return 0;
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < loop.length; i++) {
        const d2 = (loop[i].x - x) ** 2 + (loop[i].y - y) ** 2;
        if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = i;
        }
    }
    return bestIdx;
}

function syncTownTrafficWays(st, town, tileMap, allTowns = null) {
    if (!st || !tileMap) return null;
    lastTileMapByTownState.set(st, tileMap);
    const graph = getTownWayGraph(tileMap, town, allTowns);
    if (!graph) return null;
    if (st._wayStamp === graph.stamp) return graph;

    const loop = graph.vehLoop;
    st.loop = loop.map((pt) => ({ x: pt.x, y: pt.y, tx: pt.tx, ty: pt.ty, crossing: Boolean(pt.crossing) }));
    if (st.loop.length >= 4) {
        const q = Math.floor(st.loop.length / 4);
        st.busStops = [
            { x: st.loop[0].x, y: st.loop[0].y },
            { x: st.loop[q * 2 % st.loop.length].x, y: st.loop[q * 2 % st.loop.length].y }
        ];
        st.shopStops = [
            { x: st.loop[q % st.loop.length].x, y: st.loop[q % st.loop.length].y },
            { x: st.loop[q * 3 % st.loop.length].x, y: st.loop[q * 3 % st.loop.length].y }
        ];
    } else {
        st.busStops = [];
        st.shopStops = [];
    }

    const spots = graph.parkingSpots;
    const vehicles = Array.isArray(st.vehicles) ? st.vehicles : [];
    for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (!v) continue;
        const spot = spots.length > 0
            ? spots[i % spots.length]
            : findNearestDoor(tileMap, v.x, v.y, town, allTowns, { kind: "town-vehicle" });

        if (spot) {
            v.homeX = round2(spot.x);
            v.homeY = round2(spot.y);
            v.homeHeadingRad = Math.round((spot.headingRad || 0) * 1000) / 1000;
        } else {
            v.homeX = round2(v.x);
            v.homeY = round2(v.y);
            v.homeHeadingRad = v.headingRad || 0;
        }

        // Snap wet, walled, or pit starts straight to the nearest house curb/door
        if (!isDryVehicleTile(tileMap, v.x, v.y)) {
            v.x = v.homeX;
            v.y = v.homeY;
            v.headingRad = v.homeHeadingRad;
        }

        if (v.state === "parked") {
            v.x = v.homeX;
            v.y = v.homeY;
            v.headingRad = v.homeHeadingRad;
        }

        if (st.loop.length < 2) {
            v.noWay = true;
            if (!v.crushed && !v.inAccident && !v.abandoned) {
                v.state = "parked";
                v.speedScale = 0;
                v.x = v.homeX;
                v.y = v.homeY;
                v.headingRad = v.homeHeadingRad;
            }
            continue;
        }

        // Verify vehicle can reach the town loop over dry land/bridges
        const nearestIdx = pickNearestLoopIdx(st.loop, v.x, v.y);
        const way = findGroundWay(tileMap, v, st.loop[nearestIdx], { kind: "town-vehicle" });
        if (!way) {
            v.noWay = true;
            if (!v.crushed && !v.inAccident && !v.abandoned) {
                v.state = "parked";
                v.speedScale = 0;
                v.x = v.homeX;
                v.y = v.homeY;
                v.headingRad = v.homeHeadingRad;
            }
        } else {
            v.noWay = false;
            if (v.state === "parked") {
                v.waypointIdx = nearestIdx;
            } else {
                const curWp = st.loop[v.waypointIdx % st.loop.length];
                const curWay = curWp ? findGroundWay(tileMap, v, curWp, { kind: "town-vehicle" }) : null;
                v.waypointIdx = curWay ? (v.waypointIdx % st.loop.length) : nearestIdx;
            }
        }
    }

    st._wayStamp = graph.stamp;
    return graph;
}

/**
 * Advance traffic across every neutral town by `dtSec` seconds.
 */
export function stepTownTraffic(match, dtSec, {
    hour = 12,
    weather = "sunny",
    isNight = null,
    militaryUnits = [],
    pedestrians = [],
    drunkPositions = [],
    onFireCall = null,
    allowRandomAccidents = true,
    tileMap = null
} = {}) {
    if (!match || !Array.isArray(match.neutralTowns) || match.neutralTowns.length === 0) return;
    const dt = Math.max(0, Number(dtSec) || 0);
    if (dt === 0) return;
    if (!match.townTraffic) initTownTraffic(match, match.neutralTowns, { seed: match.seed ?? 1, tileMap });

    match.townTraffic.timeSec = Math.round(((Number(match.townTraffic.timeSec) || 0) + dt) * 1000) / 1000;
    const h = ((Number(hour) || 0) % 24 + 24) % 24;
    const night = isNight !== null ? Boolean(isNight) : (h < 6 || h >= 20);
    const share = drivingShareForHour(h);

    for (const town of match.neutralTowns) {
        if (!town || !town.id) continue;
        const st = ensureTownTraffic(match, town, tileMap);
        if (tileMap) {
            syncTownTrafficWays(st, town, tileMap, match.neutralTowns);
        }
        if (st.activeAccident) advanceAccident(match, st, dt, onFireCall);

        // Maybe start a rare random accident (never involves player vehicles)
        if (allowRandomAccidents && !st.activeAccident && (match.townTraffic.timeSec - st.lastAccidentAtSec >= ACCIDENT_COOLDOWN_SEC)) {
            const hasDrunkOnRoad = drunkPositions.some((p) => distTiles(p.x, p.y, town.x, town.y) <= 14);
            const probPerSec = computeAccidentProbability({ isNight: night, weather, hasDrunkOnRoad });
            if (nextRng(st) < probPerSec * dt) {
                const catchesFire = nextRng(st) < 0.08;
                startTownAccident(match, town.id, { catchesFire, onFireCall, tileMap });
            }
        }

        const loop = st.loop;
        const hasLoop = Array.isArray(loop) && loop.length >= 2;

        // Update driving/parked car count against hour-of-day target
        const cars = st.vehicles.filter((v) => v.kind === "car" && !v.crushed && !v.inAccident && !v.abandoned && v.state !== "fleeing-town");
        const targetDrivingCars = Math.max(night ? 0 : 1, Math.round(cars.length * share));
        for (let i = 0; i < cars.length; i++) {
            const car = cars[i];
            if (tileMap && (!hasLoop || car.noWay)) {
                car.state = "parked";
                car.speedScale = 0;
                if (Number.isFinite(car.homeX) && Number.isFinite(car.homeY)) {
                    car.x = car.homeX;
                    car.y = car.homeY;
                    car.headingRad = car.homeHeadingRad ?? car.headingRad;
                }
                continue;
            }
            if (i < targetDrivingCars) {
                if (car.state === "parked") {
                    car.state = "driving";
                    if (tileMap && hasLoop) {
                        car.waypointIdx = pickNearestLoopIdx(loop, car.x, car.y);
                    }
                }
            } else if (car.state === "driving") {
                car.state = "parked";
                car.speedScale = 0;
                if (tileMap && Number.isFinite(car.homeX) && Number.isFinite(car.homeY)) {
                    car.x = car.homeX;
                    car.y = car.homeY;
                    car.headingRad = car.homeHeadingRad ?? car.headingRad;
                }
            }
        }

        for (const v of st.vehicles) {
            if (v.crushed || v.inAccident || v.abandoned) continue;
            if (tileMap && !isDryVehicleTile(tileMap, v.x, v.y)) {
                const safe = findNearestDoor(tileMap, v.homeX ?? v.x, v.homeY ?? v.y, town, match.neutralTowns, { kind: "town-vehicle" });
                if (safe) {
                    v.x = round2(safe.x);
                    v.y = round2(safe.y);
                    v.homeX = v.x;
                    v.homeY = v.y;
                }
            }
            if (v.state === "parked") {
                v.speedScale = 0;
                if (tileMap && Number.isFinite(v.homeX) && Number.isFinite(v.homeY) && isDryVehicleTile(tileMap, v.homeX, v.homeY)) {
                    v.x = v.homeX;
                    v.y = v.homeY;
                    v.headingRad = v.homeHeadingRad ?? v.headingRad;
                }
                continue;
            }
            if (tileMap && (!hasLoop || v.noWay)) {
                v.state = "parked";
                v.speedScale = 0;
                if (Number.isFinite(v.homeX) && Number.isFinite(v.homeY)) {
                    v.x = v.homeX;
                    v.y = v.homeY;
                    v.headingRad = v.homeHeadingRad ?? v.headingRad;
                }
                continue;
            }
            if (v.state === "fleeing-town") {
                const nx = round2(v.x + Math.cos(v.headingRad) * v.speed * v.speedScale * dt);
                const ny = round2(v.y + Math.sin(v.headingRad) * v.speed * v.speedScale * dt);
                if (!tileMap) {
                    v.x = nx;
                    v.y = ny;
                } else {
                    const ax = Math.floor(v.x);
                    const ay = Math.floor(v.y);
                    const bx = Math.floor(nx);
                    const by = Math.floor(ny);
                    const sameTile = ax === bx && ay === by;
                    const stepOk = isDryVehicleTile(tileMap, nx, ny)
                        && (sameTile || (Math.abs(ax - bx) + Math.abs(ay - by) === 1 && !tileMap.isCliffEdge?.(ax, ay, bx, by)));
                    if (stepOk) {
                        v.x = nx;
                        v.y = ny;
                    } else if (Number.isFinite(v.homeX) && Number.isFinite(v.homeY)) {
                        const way = findGroundWay(tileMap, v, { x: v.homeX, y: v.homeY }, { kind: "town-vehicle" });
                        if (way) {
                            const moved = advanceAlongWay(way, v.x, v.y, v.speed * v.speedScale * dt);
                            if (isDryVehicleTile(tileMap, moved.x, moved.y)) {
                                v.x = round2(moved.x);
                                v.y = round2(moved.y);
                                v.headingRad = Math.round(moved.headingRad * 1000) / 1000;
                            }
                        } else {
                            v.state = "parked";
                            v.speedScale = 0;
                        }
                    }
                }
                continue;
            }

            // Military vehicles never get slowed or blocked — town vehicles pull over immediately!
            const nearMil = militaryUnits.some((m) => distTiles(v.x, v.y, m.x, m.y) <= MILITARY_YIELD_RADIUS_TILES);
            if (nearMil) {
                v.state = "pulled-over";
                v.speedScale = 0;
                v.militaryPushPast = true;
                continue;
            }
            v.militaryPushPast = false;

            // Stop for pedestrians directly ahead
            const nearPed = pedestrians.some((p) => distTiles(v.x, v.y, p.x, p.y) <= PEDESTRIAN_STOP_RADIUS_TILES);
            if (nearPed) {
                v.state = "pedestrian-stop";
                v.speedScale = 0;
                continue;
            }

            // Pause at bus stops (buses) or shop stops (delivery vans)
            if (v.stopTimerSec > 0) {
                v.stopTimerSec = Math.max(0, v.stopTimerSec - dt);
                v.state = v.kind === "bus" ? "bus-stop" : "shop-stop";
                v.speedScale = 0;
                continue;
            }

            // Check waypoint progression & give-way at crossings
            const target = loop[v.waypointIdx % loop.length];
            const dToTarget = distTiles(v.x, v.y, target.x, target.y);
            if (target.crossing && dToTarget <= CROSSING_YIELD_RADIUS_TILES && dToTarget > 0.65) {
                v.state = "yielding";
                v.speedScale = 0.45;
            } else if (st.activeAccident && distTiles(v.x, v.y, st.activeAccident.x, st.activeAccident.y) <= ACCIDENT_SLOW_RADIUS_TILES) {
                v.state = "slowed-accident";
                v.speedScale = 0.35;
            } else {
                v.state = "driving";
                v.speedScale = 1.0;
            }

            v.lane = "right";
            const step = v.speed * v.speedScale * dt;

            if (tileMap) {
                // Follow exact 4-connected dry-land loop segments (never cut diagonally over water, walls, or pits)
                const curTx = Math.floor(v.x);
                const curTy = Math.floor(v.y);
                let moveRes;
                if (curTx !== target.tx || curTy !== target.ty) {
                    const segWay = findGroundWay(tileMap, v, target, { kind: "town-vehicle" });
                    if (!segWay) {
                        v.state = "parked";
                        v.speedScale = 0;
                        v.noWay = true;
                        if (Number.isFinite(v.homeX) && Number.isFinite(v.homeY)) {
                            v.x = v.homeX;
                            v.y = v.homeY;
                        }
                        continue;
                    }
                    moveRes = advanceAlongWay(segWay, v.x, v.y, step);
                } else {
                    const dx = target.x - v.x;
                    const dy = target.y - v.y;
                    const len = Math.hypot(dx, dy);
                    if (len <= step + 0.1) {
                        moveRes = { x: target.x, y: target.y, arrived: true, headingRad: v.headingRad };
                    } else {
                        moveRes = {
                            x: v.x + (dx / len) * step,
                            y: v.y + (dy / len) * step,
                            arrived: false,
                            headingRad: Math.atan2(dy, dx)
                        };
                    }
                }

                // Subtle right-hand lane offset kept strictly inside the valid tile
                const ux = Math.cos(moveRes.headingRad);
                const uy = Math.sin(moveRes.headingRad);
                const baseTx = Math.floor(moveRes.x);
                const baseTy = Math.floor(moveRes.y);
                const laneOff = 0.18;
                const offX = round2(moveRes.x - uy * laneOff);
                const offY = round2(moveRes.y + ux * laneOff);
                const mx = round2(moveRes.x);
                const my = round2(moveRes.y);
                if (Math.floor(offX) === baseTx && Math.floor(offY) === baseTy && isDryVehicleTile(tileMap, offX, offY)) {
                    v.x = offX;
                    v.y = offY;
                } else if (isDryVehicleTile(tileMap, mx, my)) {
                    v.x = mx;
                    v.y = my;
                }
                v.headingRad = Math.round(moveRes.headingRad * 1000) / 1000;
                if (moveRes.arrived) {
                    v.waypointIdx = (v.waypointIdx + 1) % loop.length;
                    if ((v.kind === "bus" || v.kind === "van") && target.crossing) v.stopTimerSec = 4;
                }
            } else {
                const dx = target.x - v.x;
                const dy = target.y - v.y;
                const len = Math.hypot(dx, dy) || 1;
                const ux = dx / len;
                const uy = dy / len;
                v.headingRad = Math.round(Math.atan2(uy, ux) * 1000) / 1000;
                if (len <= step + 0.25) {
                    v.waypointIdx = (v.waypointIdx + 1) % loop.length;
                    if (v.kind === "bus" || v.kind === "van") v.stopTimerSec = 4;
                } else {
                    v.x = round2(v.x + ux * step);
                    v.y = round2(v.y + uy * step);
                }
            }
        }
    }
}

/** Return a JSON-safe summary snapshot of town traffic for HUD, debug, or tests. */
export function getTownTrafficSnapshot(match) {
    if (!match?.townTraffic?.byTown) return { timeSec: 0, towns: {} };
    const towns = {};
    for (const [id, st] of Object.entries(match.townTraffic.byTown)) {
        towns[id] = {
            size: st.size,
            vehicleCount: st.vehicles.length,
            drivingCount: st.vehicles.filter((v) => v.state === "driving" || v.state === "yielding" || v.state === "slowed-accident").length,
            parkedCount: st.vehicles.filter((v) => v.state === "parked").length,
            pulledOverCount: st.vehicles.filter((v) => v.state === "pulled-over").length,
            activeAccident: st.activeAccident ? { ...st.activeAccident } : null,
            accidentCount: st.accidentCount
        };
    }
    return { timeSec: match.townTraffic.timeSec, towns };
}
