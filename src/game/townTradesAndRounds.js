/**
 * TW17 — People at work: town works, station, port, shops and days out.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Extends the 24 archetypes of TW13 without modifying them.
 */

export const MAX_ACTIVE_ROUND_VEHICLES_CITY = 16;

export const TOWN_SERVICE_TRADES = Object.freeze([
    { id: "milkman", workplace: "dairy", hours: [5, 9], vehicle: "n-svc-milk-float", weather: ["any"], climate: ["any"] },
    { id: "bread-driver", workplace: "bakery", hours: [5, 10], vehicle: "n-svc-bread-van", weather: ["any"], climate: ["any"] },
    { id: "newspaper-driver", workplace: "press-office", hours: [6, 10], vehicle: "n-svc-newspaper-van", weather: ["any"], climate: ["any"] },
    { id: "postman", workplace: "post-office", hours: [7, 17], vehicle: "n-svc-post-van", weather: ["any"], climate: ["any"] },
    { id: "dustman-morning", workplace: "works-yard", hours: [6, 9], vehicle: "n-svc-dust-cart", weather: ["any"], climate: ["any"] },
    { id: "dustman-evening", workplace: "works-yard", hours: [16, 19], vehicle: "n-svc-dust-cart", weather: ["any"], climate: ["any"] },
    { id: "water-carrier", workplace: "water-tower", hours: [7, 18], vehicle: "n-svc-water-cart", weather: ["any"], climate: ["desert"] },
    { id: "ice-carrier", workplace: "ice-house", hours: [10, 17], vehicle: "n-svc-ice-cart", weather: ["sunny", "heatwave"], climate: ["any"] },
    { id: "beer-dray", workplace: "brewery", hours: [8, 16], vehicle: "n-svc-beer-cart", weather: ["any"], climate: ["any"] },
    { id: "removal-crew", workplace: "depot", hours: [8, 17], vehicle: "n-svc-removal-lorry", weather: ["any"], climate: ["any"], eventOnly: "moving-house" },
    { id: "coal-driver", workplace: "coal-yard", hours: [7, 17], vehicle: "n-svc-coal-lorry", weather: ["snow", "cloudy"], climate: ["winter", "temperate"] },
    { id: "fuel-tanker", workplace: "fuel-depot", hours: [8, 18], vehicle: "n-svc-town-fuel-tanker", weather: ["any"], climate: ["any"] },
    { id: "snow-plough", workplace: "works-yard", hours: [0, 24], vehicle: "n-svc-snow-plough", weather: ["snow"], climate: ["winter", "temperate"] },
    { id: "lamplighter", workplace: "town-hall", hours: [17, 21], vehicle: null, weather: ["any"], climate: ["any"] },
    { id: "line-fitter", workplace: "power-house", hours: [7, 20], vehicle: "n-svc-tower-wagon", repairType: "power-line", weather: ["any"], climate: ["any"] },
    { id: "plumber", workplace: "water-works", hours: [7, 19], vehicle: "n-svc-water-van", repairType: "water-main", weather: ["any"], climate: ["any"] },
    { id: "gas-fitter", workplace: "gas-works", hours: [7, 19], vehicle: "n-svc-gas-van", repairType: "gas-main", weather: ["any"], climate: ["any"] },
    { id: "road-gang", workplace: "works-yard", hours: [8, 17], vehicle: "n-svc-coal-lorry", repairType: "shell-hole", weather: ["any"], climate: ["any"] },
    { id: "station-master", workplace: "station", hours: [6, 22], vehicle: null, weather: ["any"], climate: ["any"] },
    { id: "port-clerk", workplace: "quay", hours: [6, 20], vehicle: null, weather: ["any"], climate: ["any"] }
]);

function inHours(hour, [start, end]) {
    const h = ((Number(hour) % 24) + 24) % 24;
    if (start === 0 && end === 24) return true;
    return h >= start && h < end;
}

export function initTownTradesState(options = {}) {
    return {
        townId: options.townId || "town-1",
        climate: options.climate || "temperate",
        maxVehicles: Math.min(MAX_ACTIVE_ROUND_VEHICLES_CITY, Number.isFinite(options.maxVehicles) ? options.maxVehicles : 12),
        buildings: Array.isArray(options.buildings) ? options.buildings.map((b) => ({ ...b })) : [],
        repairs: Array.isArray(options.repairs) ? options.repairs.map((r) => ({ ...r })) : [],
        trustEarnedFromEscort: 0,
        activeRounds: [],
        events: []
    };
}

/**
 * Determine active rounds and workers for the current hour, weather, climate and danger.
 * Work stops completely during danger (TW03) or town hunger.
 */
export function stepTownTrades(state, dtSec, context = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    const hour = Number.isFinite(context.hour) ? context.hour : 8;
    const weather = context.weather || "sunny";
    const climate = context.climate || state.climate || "temperate";
    const activeEvent = context.activeEvent || null;
    const danger = Boolean(context.dangerActive);
    const hungry = Boolean(context.hungry);

    // Update closed status for empty buildings
    for (const b of state.buildings) {
        b.closed = (Number(b.staffCount) || 0) <= 0 || danger || hungry;
    }

    if (danger || hungry) {
        state.activeRounds = [];
        return {
            activeRounds: [],
            repairsCompleted: [],
            haltedReason: danger ? "danger" : "hungry"
        };
    }

    const rounds = [];
    for (const trade of TOWN_SERVICE_TRADES) {
        if (!inHours(hour, trade.hours)) continue;
        if (trade.climate[0] !== "any" && !trade.climate.includes(climate)) continue;
        if (trade.weather[0] !== "any" && !trade.weather.includes(weather)) continue;
        if (trade.eventOnly && activeEvent !== trade.eventOnly) continue;
        if (trade.vehicle && rounds.filter((r) => r.vehicle).length >= state.maxVehicles) continue;
        rounds.push({ tradeId: trade.id, workplace: trade.workplace, vehicle: trade.vehicle });
    }
    state.activeRounds = rounds;

    // Quiet-time repairs (power line, water main, gas main, shell craters)
    const repairsCompleted = [];
    state.repairs = state.repairs.filter((rep) => {
        rep.remainingSec = Math.max(0, (Number(rep.remainingSec) || 60) - dt * 0.5); // Slow in quiet times
        if (context.guardedBySide) {
            state.trustEarnedFromEscort += 1;
            rep.guardedBySide = context.guardedBySide;
        }
        if (rep.remainingSec <= 0) {
            repairsCompleted.push(rep.id);
            state.events.push({ type: "repair-completed", id: rep.id, kind: rep.kind, guardedBySide: rep.guardedBySide || null });
            return false;
        }
        return true;
    });

    return { activeRounds: rounds, repairsCompleted, haltedReason: null };
}

export function queueTownRepair(state, { id, kind, durationSec = 120 }) {
    const repair = { id, kind, remainingSec: durationSec, guardedBySide: null };
    state.repairs.push(repair);
    return repair;
}

export function serializeTownTrades(state) {
    return JSON.stringify(state);
}

export function deserializeTownTrades(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        buildings: (parsed.buildings || []).map((b) => ({ ...b })),
        repairs: (parsed.repairs || []).map((r) => ({ ...r })),
        activeRounds: (parsed.activeRounds || []).map((a) => ({ ...a })),
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
