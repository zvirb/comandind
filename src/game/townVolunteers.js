/**
 * Towns you protect send free soldiers (GM11).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * A town that is fed, lit, trusts a side most, and has >= 3 armed units or
 * >= 1 defence of that side sends squads of 3 local volunteers for free every
 * 4 minutes (slowing down as fallen volunteers grow). Works regardless of
 * whether `Win the towns` (`GM06`) is enabled.
 */

export const VOLUNTEER_RULES = Object.freeze({
    squadSize: 3,
    baseIntervalSec: 240, // 4 minutes
    fallenPenaltySecPerLoss: 30,
    minArmedUnits: 3,
    minDefences: 1,
    minTrust: 50,
    hpScale: 0.75,
    damageScale: 0.8,
    nearHomeRadiusTiles: 14,
    farFromHomeRadiusTiles: 28,
    nearHomeLoyaltyBonus: 120,
    nearHomeNightSightBonusPercent: 15,
    farFromHomeLoyaltyPenalty: -150,
    raidTrustPenalty: 15,
    cellEntryPenalty: 0.5, // GM09: harder for hidden cell to enter protected town
    lendableVehicleTypes: Object.freeze(["car", "van", "pickup"]) // AB31
});

export const TOWN_YOUTH_POOLS = Object.freeze({
    village: 6, // 2 squads
    "small-town": 15, // 5 squads
    "big-town": 36, // 12 squads
    "major-city": 72 // 24 squads
});

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

function dist(ax, ay, bx, by) {
    return Math.hypot((bx || 0) - (ax || 0), (by || 0) - (ay || 0));
}

/** Create deterministic town volunteer state. */
export function createTownVolunteerState({
    townId = "town-1",
    townSize = "small-town",
    x = 0,
    y = 0,
    trust = { factionA: 70 },
    hungry = false,
    dark = false,
    armedUnits = {},
    defences = {},
    parkedVehicles = []
} = {}) {
    const size = String(townSize || "small-town").toLowerCase();
    const initialYouth = TOWN_YOUTH_POOLS[size] ?? TOWN_YOUTH_POOLS["small-town"];
    return {
        townId: String(townId),
        townSize: size,
        x: Number(x) || 0,
        y: Number(y) || 0,
        trust: { ...trust },
        hungry: Boolean(hungry),
        dark: Boolean(dark),
        armedUnits: { ...armedUnits },
        defences: { ...defences },
        youthPool: initialYouth,
        initialYouthPool: initialYouth,
        fallenVolunteers: 0,
        nextSquadTimerSec: VOLUNTEER_RULES.baseIntervalSec,
        squadsSent: 0,
        nextVolunteerSeq: 1,
        volunteers: [],
        parkedVehicles: parkedVehicles.map((v) => ({ ...v })),
        events: []
    };
}

/** Check protection status for `side`, returning exact missing requirements for UI. */
export function getProtectionStatus(state, side, rules = VOLUNTEER_RULES) {
    const r = rules || VOLUNTEER_RULES;
    const missing = [];

    let bestSide = null;
    let bestTrust = -1;
    for (const s of Object.keys(state.trust || {}).sort()) {
        if (s === "neutral") continue;
        const val = Number(state.trust[s]) || 0;
        if (val > bestTrust) {
            bestTrust = val;
            bestSide = s;
        }
    }
    const trustsMost = bestSide === side && bestTrust >= r.minTrust;
    if (!trustsMost) missing.push("trust");
    if (state.hungry) missing.push("food");
    if (state.dark) missing.push("light");

    const unitsCount = Number(state.armedUnits?.[side]) || 0;
    const defCount = Number(state.defences?.[side]) || 0;
    const guarded = unitsCount >= r.minArmedUnits || defCount >= r.minDefences;
    if (!guarded) missing.push("guards");

    return {
        protected: missing.length === 0,
        missing,
        trustsMost,
        fed: !state.hungry,
        lit: !state.dark,
        guarded,
        cellEntryMultiplier: missing.length === 0 ? r.cellEntryPenalty : 1.0
    };
}

/** Effective spawn interval taking fallen volunteer losses into account. */
export function getCurrentSquadIntervalSec(state, rules = VOLUNTEER_RULES) {
    const r = rules || VOLUNTEER_RULES;
    return r.baseIntervalSec + Math.max(0, state.fallenVolunteers) * r.fallenPenaltySecPerLoss;
}

/** Home-distance loyalty & night-sight modifier for a volunteer unit. */
export function getVolunteerHomeModifier(state, unit, rules = VOLUNTEER_RULES) {
    const r = rules || VOLUNTEER_RULES;
    const d = dist(state.x, state.y, unit?.x, unit?.y);
    if (d <= r.nearHomeRadiusTiles) {
        return { zone: "near-home", loyaltyDelta: r.nearHomeLoyaltyBonus, nightSightBonusPercent: r.nearHomeNightSightBonusPercent };
    }
    if (d > r.farFromHomeRadiusTiles) {
        return { zone: "far-from-home", loyaltyDelta: r.farFromHomeLoyaltyPenalty, nightSightBonusPercent: 0 };
    }
    return { zone: "mid", loyaltyDelta: 0, nightSightBonusPercent: 0 };
}

/** Record an enemy raid reaching houses; costs trust. */
export function recordTownHouseRaid(state, protectingSide, rules = VOLUNTEER_RULES) {
    const r = rules || VOLUNTEER_RULES;
    if (!protectingSide) return state;
    const prev = Number(state.trust[protectingSide]) || 0;
    state.trust[protectingSide] = clamp(prev - r.raidTrustPenalty, 0, 100);
    state.events.push({ type: "raid-trust-loss", side: protectingSide, trust: state.trust[protectingSide] });
    return state;
}

/** Record fallen volunteer casualties (slows future squads). */
export function recordVolunteerFallen(state, volunteerId) {
    const v = state.volunteers.find((u) => u.id === volunteerId);
    if (!v || !v.alive) return false;
    v.alive = false;
    state.fallenVolunteers++;
    return true;
}

/** AB31: Lend unoccupied parked civilian vehicles to a protecting Front force with zero trust loss. */
export function lendCivilianVehicle(state, side, vehicleId, rules = VOLUNTEER_RULES) {
    const r = rules || VOLUNTEER_RULES;
    const status = getProtectionStatus(state, side, r);
    const veh = state.parkedVehicles.find((v) => v.id === vehicleId && !v.occupied && !v.lentTo);
    if (!veh) return { lent: false, trustLoss: 0, reason: "unavailable" };
    if (side === "factionB" && status.protected && r.lendableVehicleTypes.includes(veh.type)) {
        veh.lentTo = side;
        state.events.push({ type: "vehicle-lent", vehicleId: veh.id, side, trustLoss: 0 });
        return { lent: true, trustLoss: 0, vehicle: veh };
    }
    return { lent: false, trustLoss: 0, reason: "not-eligible" };
}

/** Advance one deterministic tick for a town's volunteer recruitment timer. */
export function stepTownVolunteers(state, protectingSide, dtSec = 1, rules = VOLUNTEER_RULES) {
    const r = rules || VOLUNTEER_RULES;
    const dt = Math.max(0, Number(dtSec) || 0);
    const status = getProtectionStatus(state, protectingSide, r);

    if (!status.protected) {
        // Guards leaving or conditions failing stops NEW squads; existing volunteers stay!
        return { spawned: false, status, squad: [] };
    }
    if (state.youthPool < r.squadSize) {
        return { spawned: false, status, squad: [], reason: "youth-exhausted" };
    }

    state.nextSquadTimerSec = Math.max(0, state.nextSquadTimerSec - dt);
    if (state.nextSquadTimerSec > 0) {
        return { spawned: false, status, squad: [] };
    }

    const squad = [];
    for (let i = 0; i < r.squadSize; i++) {
        const vol = {
            id: `${state.townId}-vol-${state.nextVolunteerSeq++}`,
            side: protectingSide,
            homeTownId: state.townId,
            unitType: "volunteer-rifle",
            armband: true,
            hpScale: r.hpScale,
            damageScale: r.damageScale,
            rank: 0,
            x: state.x,
            y: state.y,
            alive: true
        };
        state.volunteers.push(vol);
        squad.push(vol);
    }

    state.youthPool -= r.squadSize;
    state.squadsSent++;
    state.nextSquadTimerSec = getCurrentSquadIntervalSec(state, r);
    state.events.push({ type: "squad-sent", side: protectingSide, count: r.squadSize, youthRemaining: state.youthPool });

    return { spawned: true, status, squad };
}

export function serializeTownVolunteers(state) {
    return JSON.parse(JSON.stringify(state));
}

export function deserializeTownVolunteers(data) {
    return JSON.parse(JSON.stringify(data));
}
