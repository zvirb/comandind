/**
 * GM18 — A person in the mayor's chair.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Seats a human civilian mayor beside 2-8 armies in skirmish or online setup
 * (`LobbyLogic` `"civilian"` faction). Builds and leads as in GM39, gives
 * TW21 orders by hand, answers TW22 requests, trades with armies, supplies
 * GM11 volunteers (leaving town jobs empty), sees only what towns see, earns
 * population medals when the war ends, and hands off immediately to AI on disconnect.
 */

import { evaluateCivilianBuildingPlacement, resolveCivilianBuildingSpec } from "./civilianBuildRules.js";

export const MAYOR_FACTION_ID = "civilian";

export const MAYOR_ORDERS = Object.freeze([
    "cellars",
    "all-clear",
    "evacuate",
    "return",
    "curfew",
    "all-hands-harvest",
    "all-hands-fire",
    "all-hands-flood",
    "all-hands-rubble",
    "all-hands-snow",
    "ration-bread",
    "repair-line",
    "strike",
    "feast"
]);

export const MEDAL_THRESHOLDS = Object.freeze({
    bronze: 80,
    silver: 160,
    gold: 300
});

export const TOWN_SERVICES_FOR_ARMIES = Object.freeze({
    bread: 12,
    beds: 15,
    repairs: 20,
    station: 30
});

export const TOWN_PURCHASES_FROM_ARMIES = Object.freeze({
    guards: { coin: 25, guards: 2 },
    steel: { coin: 20, steel: 15 },
    quiet: { coin: 30, truceSec: 120 }
});

export const ARMY_GROUND_MIN_DIST = 10;

function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
}

export function createMayorSeatState({
    matchId = "match-1",
    seed = 1,
    playerId = "mayor-1",
    controller = "human",
    towns = null,
    armies = ["factionA", "factionB"],
    coin = 120,
    steel = 20,
    guards = 0,
    spawnPoint = { x: 32, y: 24 }
} = {}) {
    const initialTowns = Array.isArray(towns) && towns.length > 0
        ? towns.map((t) => ({
            id: t.id,
            name: t.name || t.id,
            x: Number(t.x) || 0,
            y: Number(t.y) || 0,
            visionRadius: Number(t.visionRadius) || 16,
            population: Math.max(0, Math.round(Number(t.population) || 40)),
            filledJobs: Math.max(0, Math.round(Number(t.filledJobs) || 20)),
            openJobs: Math.max(0, Math.round(Number(t.openJobs) || 4)),
            activeOrder: t.activeOrder || null,
            buildings: Array.isArray(t.buildings) ? [...t.buildings] : []
        }))
        : [
            { id: "t-north", name: "Northbridge", x: 32, y: 24, visionRadius: 16, population: 60, filledJobs: 26, openJobs: 6, activeOrder: null, buildings: [] },
            { id: "t-south", name: "Millhaven", x: 64, y: 48, visionRadius: 16, population: 50, filledJobs: 22, openJobs: 4, activeOrder: null, buildings: [] }
        ];

    const isHuman = controller === "human";
    return {
        matchId,
        seed,
        playerId,
        faction: MAYOR_FACTION_ID,
        // A civilian player needs a spawn point; building is confined around it and their own buildings.
        spawnPoint: spawnPoint && Number.isFinite(spawnPoint.x) && Number.isFinite(spawnPoint.y)
            ? { x: spawnPoint.x, y: spawnPoint.y }
            : null,
        controller: isHuman ? "human" : "ai",
        // TW19 / TW31 pauses and 1-site limit apply only to computer-led towns.
        aiPausesEnabled: !isHuman,
        oneSitePerTownLimit: !isHuman,
        armies: [...armies],
        coin,
        steel,
        guards,
        truceTimers: {}, // armySide -> seconds remaining
        towns: initialTowns,
        orderLog: [],
        trades: [],
        volunteersSent: [],
        timeline: [],
        elapsedSec: 0,
        warEnded: false,
        armyWinner: null,
        medal: null
    };
}

/** Disconnect immediately hands the mayor seat to the computer (TW19/TW31 limits on). */
export function disconnectMayor(state) {
    state.controller = "ai";
    state.aiPausesEnabled = true;
    state.oneSitePerTownLimit = true;
    state.orderLog.push({ t: state.elapsedSec, kind: "handoff", controller: "ai" });
    return { ok: true, controller: "ai" };
}

/** Reconnect immediately restores human control (no AI pauses or 1-site cap). */
export function reconnectMayor(state) {
    state.controller = "human";
    state.aiPausesEnabled = false;
    state.oneSitePerTownLimit = false;
    state.orderLog.push({ t: state.elapsedSec, kind: "handoff", controller: "human" });
    return { ok: true, controller: "human" };
}

/**
 * Issue a TW21 town order or place a building by hand.
 * Strictly forbids attacks and forbids building on any army player's ground.
 */
export function issueMayorOrder(state, {
    townId,
    order,
    target = null,
    x = null,
    y = null,
    armyGrounds = []
} = {}) {
    if (order === "attack") {
        return { ok: false, reason: "The civilian mayor has no army and cannot attack." };
    }
    const town = state.towns.find((t) => t.id === townId);
    if (!town) return { ok: false, reason: `Unknown town "${townId}"` };

    if (order === "build") {
        if (Number.isFinite(x) && Number.isFinite(y)) {
            for (const g of armyGrounds) {
                if (dist(x, y, g.x, g.y) < (g.radius || ARMY_GROUND_MIN_DIST)) {
                    return { ok: false, reason: "Cannot build on an army player's ground." };
                }
            }
        }
        if (Number.isFinite(x) && Number.isFinite(y)) {
            const spec = resolveCivilianBuildingSpec(target || "house");
            const own = state.towns.flatMap((t) => t.buildings).map((b) => {
                const s = resolveCivilianBuildingSpec(b.role);
                return { tx: Math.floor(b.x), ty: Math.floor(b.y), width: s.width, height: s.height };
            });
            const check = evaluateCivilianBuildingPlacement({
                tileMap: state.tileMap || null,
                tx: Math.floor(x),
                ty: Math.floor(y),
                width: spec.width,
                height: spec.height,
                role: spec.role,
                spawnPoint: state.spawnPoint,
                friendlyBuildings: own,
                armyGrounds
            });
            if (!check.valid) return { ok: false, reason: check.message, code: check.reason };
        }
        if (state.oneSitePerTownLimit && town.activeSites >= 1) {
            return { ok: false, reason: "Computer-led town limited to one active site." };
        }
        town.buildings.push({ role: target || "house", x: x ?? town.x, y: y ?? town.y });
        state.orderLog.push({ t: state.elapsedSec, kind: "build", townId, target, x, y, controller: state.controller });
        return { ok: true, townId, order: "build" };
    }

    if (!MAYOR_ORDERS.includes(order)) {
        return { ok: false, reason: `Unknown mayor order "${order}"` };
    }
    town.activeOrder = { order, target, atSec: state.elapsedSec, by: state.controller };
    state.orderLog.push({ t: state.elapsedSec, kind: "tw21", townId, order, target, controller: state.controller });
    return { ok: true, townId, order };
}

/** Trade town goods/services (`bread`, `beds`, `repairs`, `station`) or buy `guards`, `steel`, `quiet`. */
export function tradeWithArmy(state, { armySide, sellService = null, buyItem = null, quantity = 1 } = {}) {
    const qty = Math.max(1, Math.round(Number(quantity) || 1));
    if (!state.armies.includes(armySide)) {
        return { ok: false, reason: `Unknown army "${armySide}"` };
    }
    if (sellService) {
        const price = TOWN_SERVICES_FOR_ARMIES[sellService];
        if (!price) return { ok: false, reason: `Unknown town service "${sellService}"` };
        const earned = price * qty;
        state.coin += earned;
        const entry = { t: state.elapsedSec, kind: "sell", armySide, service: sellService, qty, coinDelta: earned };
        state.trades.push(entry);
        return { ok: true, ...entry };
    }
    if (buyItem) {
        const spec = TOWN_PURCHASES_FROM_ARMIES[buyItem];
        if (!spec) return { ok: false, reason: `Unknown army item "${buyItem}"` };
        const cost = spec.coin * qty;
        if (state.coin < cost) return { ok: false, reason: "Not enough coin" };
        state.coin -= cost;
        if (spec.guards) state.guards += spec.guards * qty;
        if (spec.steel) state.steel += spec.steel * qty;
        if (spec.truceSec) {
            state.truceTimers[armySide] = (state.truceTimers[armySide] || 0) + spec.truceSec * qty;
        }
        const entry = { t: state.elapsedSec, kind: "buy", armySide, item: buyItem, qty, coinDelta: -cost };
        state.trades.push(entry);
        return { ok: true, ...entry };
    }
    return { ok: false, reason: "Specify sellService or buyItem" };
}

/**
 * Send GM11 volunteers to an army: takes them from the town's own people
 * and leaves their town jobs empty!
 */
export function sendVolunteers(state, { townId, armySide, count = 1 } = {}) {
    const town = state.towns.find((t) => t.id === townId);
    if (!town) return { ok: false, reason: `Unknown town "${townId}"` };
    if (!state.armies.includes(armySide)) return { ok: false, reason: `Unknown army "${armySide}"` };

    const want = Math.max(1, Math.round(Number(count) || 1));
    const taken = Math.min(want, Math.max(0, town.population - 1));
    if (taken <= 0) return { ok: false, reason: "Not enough residents left to volunteer" };

    const jobsVacated = Math.min(taken, town.filledJobs);
    town.population -= taken;
    town.filledJobs -= jobsVacated;
    town.openJobs += jobsVacated;

    const record = { t: state.elapsedSec, townId, armySide, count: taken, jobsVacated };
    state.volunteersSent.push(record);
    return { ok: true, ...record };
}

/** Vision strictly covers what the towns themselves can see — never army fog-of-war. */
export function getMayorVisionAreas(state) {
    return state.towns.map((t) => ({
        townId: t.id,
        x: t.x,
        y: t.y,
        radius: t.visionRadius
    }));
}

export function totalTownPopulation(state) {
    return state.towns.reduce((sum, t) => sum + (Number(t.population) || 0), 0);
}

/** Armies win/lose by their own rules; mayor earns one of three population medals. */
export function evaluateWarEndMedals(state, { winningArmy = "factionA" } = {}) {
    const population = totalTownPopulation(state);
    let medal = "none";
    if (population >= MEDAL_THRESHOLDS.gold) medal = "gold";
    else if (population >= MEDAL_THRESHOLDS.silver) medal = "silver";
    else if (population >= MEDAL_THRESHOLDS.bronze) medal = "bronze";

    state.warEnded = true;
    state.armyWinner = winningArmy;
    state.medal = medal;
    return { armyWinner: winningArmy, population, medal };
}

export function tickMayorSeat(state, dtSeconds = 0) {
    const dt = Math.max(0, Number(dtSeconds) || 0);
    state.elapsedSec += dt;

    for (const side of Object.keys(state.truceTimers)) {
        state.truceTimers[side] = Math.max(0, state.truceTimers[side] - dt);
    }

    // Undecided town needs are handled by the computer's calm rules.
    for (const t of state.towns) {
        if (!t.activeOrder && state.controller === "ai") {
            t.activeOrder = { order: "all-hands-harvest", target: null, atSec: state.elapsedSec, by: "ai" };
        }
    }

    state.timeline.push({
        t: state.elapsedSec,
        controller: state.controller,
        population: totalTownPopulation(state),
        coin: state.coin
    });
}

/** Run a deterministic 20-minute (1200s) recorded match with 2 armies and 1 mayor. */
export function simulateMayorMatch20Min({ seed = 7 } = {}) {
    const s = createMayorSeatState({ seed, controller: "human", armies: ["factionA", "factionB"] });
    // Gentle growth over 20 minutes while trading, ordering, and sending volunteers.
    for (let step = 1; step <= 20; step += 1) {
        tickMayorSeat(s, 60);
        for (const t of s.towns) t.population += 3;
        if (step === 2) issueMayorOrder(s, { townId: "t-north", order: "ration-bread" });
        if (step === 5) tradeWithArmy(s, { armySide: "factionA", sellService: "bread", quantity: 2 });
        if (step === 8) tradeWithArmy(s, { armySide: "factionB", buyItem: "quiet", quantity: 1 });
        if (step === 10) disconnectMayor(s);
        if (step === 12) reconnectMayor(s);
        if (step === 15) sendVolunteers(s, { townId: "t-south", armySide: "factionA", count: 4 });
        if (step === 18) issueMayorOrder(s, { townId: "t-south", order: "feast" });
    }
    const result = evaluateWarEndMedals(s, { winningArmy: "factionA" });
    return { state: s, result, durationSec: s.elapsedSec };
}

export function serializeMayorSeat(state) {
    return JSON.parse(JSON.stringify(state));
}

export function restoreMayorSeat(saved) {
    if (!saved || typeof saved !== "object") return createMayorSeatState();
    return JSON.parse(JSON.stringify(saved));
}
