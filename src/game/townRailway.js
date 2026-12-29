/**
 * TW43 — The town's own railway: stations, track, passenger and goods trains.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Reuses EC70 `getStationTrackBed` so towns share the exact same railway rules
 * and track geometry as armies — no second railway system.
 */

import { getStationTrackBed } from "../ecs/economy/stationTrack.js";

export const PASSENGER_TIMETABLE_SEC = 180; // 3 minutes by timetable
export const MIN_TRAINED_RAIL_STAFF = 2;
export const FUEL_PER_RUN = 2;
export const FARE_PER_PASSENGER = 2;
export const FREIGHT_COIN_PER_UNIT = 3;
export const TRACK_REPAIR_SEC = 20;

export const STATION_SPECS = Object.freeze({
    "wayside-halt": { step: "small-town", platforms: 1, arrivalCap: 6, cost: { concrete: 16, steel: 10, coin: 20 } },
    "railway-station": { step: "big-town", platforms: 2, arrivalCap: 16, cost: { concrete: 34, steel: 24, coin: 42 } },
    "goods-platform": { step: "big-town", platforms: 1, arrivalCap: 0, cost: { concrete: 20, steel: 14, coin: 24 } },
    siding: { step: "big-town", platforms: 1, arrivalCap: 0, cost: { concrete: 10, steel: 12, coin: 12 } },
    "engine-shed": { step: "big-town", platforms: 1, arrivalCap: 0, cost: { concrete: 24, steel: 18, coin: 30 } },
    "great-station": { step: "city", platforms: 4, arrivalCap: 24, cost: { concrete: 64, steel: 48, coin: 88 } }
});

const STEP_RANK = Object.freeze({
    camp: 0,
    village: 1,
    "small-town": 2,
    "big-town": 3,
    city: 4,
    "major-city": 4
});

export const MSG_STATION_NO_LINE = "A station alone brings nobody until its line reaches another town or the map edge.";
export const MSG_HALT_NO_LEAVE = "The line's owner has not agreed to a wayside halt here.";
export const MSG_NO_FUEL = "No coal or diesel fuel";
export const MSG_NO_STAFF = "No trained railway staff";
export const MSG_TRACK_TORN = "Track is torn and awaits repair";

function tileKey(x, y) {
    return `${x},${y}`;
}

export function createTownRailwayState({
    townId = "town-1",
    step = "big-town",
    origin = { x: 20, y: 20 },
    coal = 40,
    diesel = 20,
    coin = 120,
    trainedStaff = 4,
    mapWidth = 128,
    mapHeight = 128
} = {}) {
    return {
        townId,
        step,
        origin: { x: Math.round(origin.x), y: Math.round(origin.y) },
        coal: Number.isFinite(coal) ? coal : 0,
        diesel: Number.isFinite(diesel) ? diesel : 0,
        coin: Number.isFinite(coin) ? coin : 0,
        trainedStaff: Math.max(0, Math.round(Number(trainedStaff) || 0)),
        mapWidth,
        mapHeight,
        stations: [],
        trackTiles: {}, // "x,y" -> { x, y, torn, owner, repairProgressSec }
        linePermissions: {}, // armySide -> { status: "yes" | "price" | "no", tollCoin }
        waitingPassengers: 12,
        waitingCargo: 0, // goods / TW44 ore waiting at goods platform
        timetableTimerSec: PASSENGER_TIMETABLE_SEC,
        trains: [],
        totalArrivals: 0,
        totalFreightMoved: 0,
        totalFaresCoin: 0,
        haltReason: null,
        elapsedSec: 0,
        nextId: 1
    };
}

/** Check whether intact track from any station reaches another town or the map edge. */
export function evaluateTrackConnectivity(state, { otherTowns = [] } = {}) {
    const townSet = new Set(otherTowns.map((t) => tileKey(Math.round(t.x), Math.round(t.y))));
    const originKey = tileKey(state.origin.x, state.origin.y);
    const visited = new Set();
    const queue = [];

    for (const s of state.stations) {
        const k = tileKey(Math.round(s.x), Math.round(s.y));
        const t = state.trackTiles[k];
        if (t && !t.torn && !visited.has(k)) {
            visited.add(k);
            queue.push(t);
        }
    }
    if (queue.length === 0) {
        return { connected: false, reachedEdge: false, reachedTown: false, tornCount: countTornTracks(state) };
    }

    let reachedEdge = false;
    let reachedTown = false;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (queue.length > 0) {
        const cur = queue.shift();
        const k = tileKey(cur.x, cur.y);
        if (cur.x === 0 || cur.y === 0 || cur.x === state.mapWidth - 1 || cur.y === state.mapHeight - 1) {
            reachedEdge = true;
        }
        if (townSet.has(k) && k !== originKey) {
            reachedTown = true;
        }
        for (const [dx, dy] of dirs) {
            const nk = tileKey(cur.x + dx, cur.y + dy);
            if (visited.has(nk)) continue;
            const nt = state.trackTiles[nk];
            if (!nt || nt.torn) continue;
            visited.add(nk);
            queue.push(nt);
        }
    }

    return {
        connected: reachedEdge || reachedTown,
        reachedEdge,
        reachedTown,
        tornCount: countTornTracks(state)
    };
}

function countTornTracks(state) {
    let n = 0;
    for (const t of Object.values(state.trackTiles)) {
        if (t.torn) n += 1;
    }
    return n;
}

export function getStationArrivalCap(state, { otherTowns = [] } = {}) {
    const conn = evaluateTrackConnectivity(state, { otherTowns });
    if (!conn.connected) return 0;
    let best = 0;
    for (const s of state.stations) {
        const cap = STATION_SPECS[s.kind]?.arrivalCap || 0;
        if (cap > best) best = cap;
    }
    return best;
}

/** Lay track tiles along a straight/orthogonal corridor between two points. */
export function layTrackSegment(state, start, end, { owner = "town" } = {}) {
    let x = Math.round(start.x);
    let y = Math.round(start.y);
    const ex = Math.round(end.x);
    const ey = Math.round(end.y);
    const laid = [];
    const addTile = (tx, ty) => {
        const k = tileKey(tx, ty);
        if (!state.trackTiles[k]) {
            state.trackTiles[k] = { x: tx, y: ty, torn: false, owner, repairProgressSec: 0 };
            laid.push(state.trackTiles[k]);
        }
    };
    while (x !== ex) {
        addTile(x, y);
        x += ex > x ? 1 : -1;
    }
    while (y !== ey) {
        addTile(x, y);
        y += ey > y ? 1 : -1;
    }
    addTile(ex, ey);
    return { ok: true, laid };
}

/**
 * Preview station placement BEFORE paying — warns loudly if no line reaches
 * another town or the map edge, and verifies owner consent for wayside halts.
 */
export function previewStationPlacement(state, {
    kind = "railway-station",
    x,
    y,
    axis = "horizontal",
    ownerAgreed = true,
    otherTowns = []
} = {}) {
    const spec = STATION_SPECS[kind];
    if (!spec) return { ok: false, reason: `Unknown station kind "${kind}"` };
    if ((STEP_RANK[state.step] ?? 0) < (STEP_RANK[spec.step] ?? 0)) {
        return { ok: false, reason: `${kind} unlocks at ${spec.step}` };
    }
    if (kind === "wayside-halt" && !ownerAgreed) {
        return { ok: false, reason: MSG_HALT_NO_LEAVE };
    }

    const bed = getStationTrackBed({ x, y, axis, longTiles: spec.platforms >= 4 ? 5 : 3, shortTiles: 2 }, 1);
    // Simulate station present for connectivity check without mutating state.
    const simState = { ...state, stations: [...state.stations, { kind, x, y }] };
    const conn = evaluateTrackConnectivity(simState, { otherTowns });
    const warning = !conn.connected && spec.arrivalCap > 0 ? MSG_STATION_NO_LINE : null;

    return {
        ok: true,
        kind,
        cost: { ...spec.cost },
        platforms: spec.platforms,
        trackBed: bed,
        connected: conn.connected,
        arrivalCap: conn.connected ? spec.arrivalCap : 0,
        warning
    };
}

export function buildTownStation(state, opts = {}) {
    const preview = previewStationPlacement(state, opts);
    if (!preview.ok) return preview;
    const station = {
        id: `st-${state.nextId++}`,
        kind: opts.kind || "railway-station",
        x: Math.round(opts.x),
        y: Math.round(opts.y),
        axis: opts.axis || "horizontal",
        platforms: preview.platforms,
        trackBed: preview.trackBed
    };
    state.stations.push(station);
    return { ok: true, station, warning: preview.warning, arrivalCap: preview.arrivalCap };
}

/** In a war, an army asks to use the town's line: "yes", "price" (toll), or "no". */
export function requestArmyLineUse(state, { armySide, decision = "yes", tollCoin = 8 } = {}) {
    if (!armySide) return { ok: false, reason: "armySide required" };
    if (!["yes", "price", "no"].includes(decision)) {
        return { ok: false, reason: `Invalid decision "${decision}"` };
    }
    state.linePermissions[armySide] = {
        status: decision,
        tollCoin: decision === "price" ? Math.max(1, Math.round(Number(tollCoin) || 8)) : 0
    };
    return { ok: true, permission: state.linePermissions[armySide] };
}

export function runArmyTrainOnTownLine(state, armySide, { otherTowns = [] } = {}) {
    const perm = state.linePermissions[armySide];
    if (!perm || perm.status === "no") return { ok: false, reason: "Town refused line use" };
    if (!evaluateTrackConnectivity(state, { otherTowns }).connected) {
        return { ok: false, reason: MSG_TRACK_TORN };
    }
    if (perm.status === "price") {
        state.coin += perm.tollCoin;
        state.totalFaresCoin += perm.tollCoin;
    }
    return { ok: true, tollPaid: perm.status === "price" ? perm.tollCoin : 0 };
}

export function runTownTrainOnArmyLine(state, { armyAgreed = false, otherTowns = [] } = {}) {
    if (!armyAgreed) return { ok: false, reason: "Army line owner has not agreed" };
    if (!evaluateTrackConnectivity(state, { otherTowns }).connected) {
        return { ok: false, reason: MSG_TRACK_TORN };
    }
    return { ok: true };
}

export function tearTrackAt(state, x, y) {
    const k = tileKey(Math.round(x), Math.round(y));
    const t = state.trackTiles[k];
    if (!t) return { ok: false, reason: "No track tile here" };
    t.torn = true;
    t.repairProgressSec = 0;
    return { ok: true, tile: t };
}

function consumeFuel(state, amount) {
    if (state.coal >= amount) {
        state.coal -= amount;
        return "coal";
    }
    if (state.diesel >= amount) {
        state.diesel -= amount;
        return "diesel";
    }
    return null;
}

/**
 * Advance passenger timetable (3 min), goods/ore dispatch, fuel & staff checks,
 * and automatic track repairs by the town's crew when quiet.
 */
export function tickTownRailway(state, dtSeconds = 0, { inDanger = false, otherTowns = [] } = {}) {
    const dt = Math.max(0, Number(dtSeconds) || 0);
    state.elapsedSec += dt;
    const events = [];

    // 1. Repair torn track when quiet.
    if (!inDanger) {
        for (const tile of Object.values(state.trackTiles)) {
            if (!tile.torn) continue;
            tile.repairProgressSec += dt;
            if (tile.repairProgressSec >= TRACK_REPAIR_SEC) {
                tile.torn = false;
                tile.repairProgressSec = 0;
                events.push({ kind: "track-mended", x: tile.x, y: tile.y });
            }
        }
    }

    const conn = evaluateTrackConnectivity(state, { otherTowns });
    if (!conn.connected) {
        state.haltReason = conn.tornCount > 0 ? MSG_TRACK_TORN : MSG_STATION_NO_LINE;
        return { events, haltReason: state.haltReason };
    }
    if (state.trainedStaff < MIN_TRAINED_RAIL_STAFF) {
        state.haltReason = MSG_NO_STAFF;
        return { events, haltReason: state.haltReason };
    }
    if (state.coal < FUEL_PER_RUN && state.diesel < FUEL_PER_RUN) {
        state.haltReason = MSG_NO_FUEL;
        return { events, haltReason: state.haltReason };
    }

    state.haltReason = null;
    const cap = getStationArrivalCap(state, { otherTowns });
    if (cap <= 0) return { events, haltReason: null };

    // 2. Passenger timetable (every 3 minutes, faster when waiting queue exceeds 16).
    const interval = state.waitingPassengers > 16 ? Math.round(PASSENGER_TIMETABLE_SEC * 0.65) : PASSENGER_TIMETABLE_SEC;
    state.timetableTimerSec -= dt;
    while (state.timetableTimerSec <= 0) {
        if (state.coal < FUEL_PER_RUN && state.diesel < FUEL_PER_RUN) {
            state.haltReason = MSG_NO_FUEL;
            break;
        }
        const fuelUsed = consumeFuel(state, FUEL_PER_RUN);
        const riders = Math.min(cap, Math.max(4, state.waitingPassengers || cap));
        const fare = riders * FARE_PER_PASSENGER;
        state.waitingPassengers = Math.max(0, state.waitingPassengers - riders);
        state.totalArrivals += riders;
        state.coin += fare;
        state.totalFaresCoin += fare;
        events.push({ kind: "passenger-arrival", count: riders, fareCoin: fare, fuelUsed });
        state.timetableTimerSec += interval;
    }

    // 3. Goods / TW44 ore train departs whenever cargo waits.
    if (state.waitingCargo > 0 && state.coal + state.diesel >= FUEL_PER_RUN) {
        const fuelUsed = consumeFuel(state, FUEL_PER_RUN);
        const units = Math.min(40, state.waitingCargo);
        const freightCoin = units * FREIGHT_COIN_PER_UNIT;
        state.waitingCargo -= units;
        state.totalFreightMoved += units;
        state.coin += freightCoin;
        state.totalFaresCoin += freightCoin;
        events.push({ kind: "goods-departed", units, freightCoin, fuelUsed });
    }

    return { events, haltReason: state.haltReason };
}

export function serializeTownRailway(state) {
    return JSON.parse(JSON.stringify(state));
}

export function restoreTownRailway(saved) {
    if (!saved || typeof saved !== "object") return createTownRailwayState();
    return JSON.parse(JSON.stringify(saved));
}
