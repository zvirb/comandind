/**
 * Military planes landing at civilian airports to refuel and repair (U29).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Covers:
 * - Auto-selection order: own airfield -> carrier (NV11) -> civilian airport.
 * - Gravel small airfield (2 slots: light/cargo/helicopter) vs concrete large
 *   airport (6 slots: all aircraft incl. jets & bombers).
 * - Refuel & repair at 0.5x own airbase speed; pays materials from nearest base
 *   in reach; never reloads weapons or builds planes.
 * - Neutral, trusted, distrusted, and forced-hold trust rules.
 * - Airport fuel tank (passive + truck/train/pipeline refill), closed runway
 *   from shell holes (helicopters still land), grounded plane damage, AI helper,
 *   and deterministic save/load + FNV-1a replay hash.
 */

export const AIRPORT_RULES = Object.freeze({
    refuelRatePerSec: 12, // 0.5x own airbase (24/s)
    repairRatePerSec: 10, // 0.5x own airbase (20/s)
    materialCostPerHp: 0.5,
    passiveFuelFillPerSec: 1,
    deliveryFuelBonus: Object.freeze({ truck: 30, train: 80, pipeline: 12 }),
    neutralMinTrust: 20,
    trustedOwnerThreshold: 60,
    forcedUseTrustDrainPerSec: 0.5,
    shellHitTrustPenalty: 15,
    lowFuelThresholdPercent: 30,
    damagedThresholdPercent: 60,
    canReloadWeapons: false,
    canBuildPlanes: false
});

export const AIRPORT_SPECS = Object.freeze({
    "small-airfield": Object.freeze({
        surface: "gravel",
        slots: 2,
        maxFuel: 300,
        allowedKinds: Object.freeze(["light", "cargo", "helicopter"])
    }),
    "large-airport": Object.freeze({
        surface: "concrete",
        slots: 6,
        maxFuel: 1000,
        allowedKinds: Object.freeze(["light", "cargo", "helicopter", "fighter", "jet", "bomber"])
    })
});

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

function dist(ax, ay, bx, by) {
    return Math.hypot((bx || 0) - (ax || 0), (by || 0) - (ay || 0));
}

/** Create deterministic civilian airport state. */
export function createCivilianAirportState({
    id = "airport-1",
    kind = "large-airport",
    x = 0,
    y = 0,
    fuel = null,
    trust = { factionA: 40, factionB: 40 },
    alliances = {},
    hostileSides = [],
    heldByForceSide = null,
    runwayClosed = false
} = {}) {
    const spec = AIRPORT_SPECS[kind] || AIRPORT_SPECS["large-airport"];
    return {
        id: String(id),
        kind: AIRPORT_SPECS[kind] ? kind : "large-airport",
        surface: spec.surface,
        slots: spec.slots,
        maxFuel: spec.maxFuel,
        allowedKinds: [...spec.allowedKinds],
        x: Number(x) || 0,
        y: Number(y) || 0,
        fuel: fuel === null ? spec.maxFuel : clamp(Number(fuel) || 0, 0, spec.maxFuel),
        trust: { ...trust },
        alliances: { ...alliances },
        hostileSides: [...hostileSides],
        heldByForceSide,
        runwayClosed: Boolean(runwayClosed),
        parked: [], // { planeId, side, kind, hp, maxHp, fuel, maxFuel, ammo, burning, destroyed }
        circling: [], // planeIds waiting for a free slot
        events: []
    };
}

function dominantTrustedSide(airport, rules = AIRPORT_RULES) {
    let bestSide = null;
    let bestScore = -1;
    for (const s of Object.keys(airport.trust || {}).sort()) {
        if (s === "neutral") continue;
        const val = Number(airport.trust[s]) || 0;
        if (val > bestScore) {
            bestScore = val;
            bestSide = s;
        }
    }
    return bestScore >= (rules?.trustedOwnerThreshold ?? AIRPORT_RULES.trustedOwnerThreshold) ? bestSide : null;
}

function sameAlliance(airport, sideA, sideB) {
    if (!sideA || !sideB) return false;
    if (sideA === sideB) return true;
    return Boolean(airport.alliances?.[sideA] && airport.alliances[sideA] === airport.alliances[sideB]);
}

/** Check whether `side` may land at `airport`. */
export function canSideLandAtAirport(airport, side, rules = AIRPORT_RULES) {
    if (!airport || !side || side === "neutral") return { allowed: false, forced: false, reason: "invalid-side" };
    if (airport.heldByForceSide === side) {
        return { allowed: true, forced: true, reason: "held-by-force" };
    }
    const dom = dominantTrustedSide(airport, rules);
    if (dom) {
        if (sameAlliance(airport, side, dom)) {
            return { allowed: true, forced: false, reason: "trusted-owner" };
        }
        return { allowed: false, forced: false, reason: "exclusive-owner" };
    }
    if (Array.isArray(airport.hostileSides) && airport.hostileSides.includes(side)) {
        return { allowed: false, forced: false, reason: "hostile" };
    }
    const trust = Number(airport.trust?.[side]) || 0;
    if (trust >= (rules?.neutralMinTrust ?? AIRPORT_RULES.neutralMinTrust)) {
        return { allowed: true, forced: false, reason: "neutral-accepted" };
    }
    return { allowed: false, forced: false, reason: "distrusted" };
}

/** Check whether a specific aircraft may land (surface, runway, slots, access). */
export function canAircraftLand(airport, aircraft, rules = AIRPORT_RULES) {
    const access = canSideLandAtAirport(airport, aircraft?.side, rules);
    if (!access.allowed) return { ok: false, reason: access.reason };

    const kind = String(aircraft?.kind || "light").toLowerCase();
    if (!airport.allowedKinds.includes(kind)) {
        return { ok: false, reason: "runway-too-short" };
    }
    if (airport.runwayClosed && kind !== "helicopter") {
        return { ok: false, reason: "runway-closed" };
    }
    if (airport.parked.filter((p) => !p.destroyed).length >= airport.slots) {
        return { ok: false, reason: "slots-full", shouldCircle: true };
    }
    return { ok: true, forced: access.forced, reason: access.reason };
}

/**
 * Pick nearest valid landing site with priority:
 * 1. own airfields, 2. friendly carriers (NV11), 3. civilian airports.
 */
export function pickLandingSite(aircraft, { ownAirfields = [], carriers = [], civilianAirports = [] } = {}, rules = AIRPORT_RULES) {
    const sortByDist = (list) => [...list].sort((a, b) => dist(aircraft.x, aircraft.y, a.x, a.y) - dist(aircraft.x, aircraft.y, b.x, b.y));

    for (const af of sortByDist(ownAirfields)) {
        if (!af.full && !af.runwayClosed) return { type: "own-airfield", id: af.id };
    }
    for (const c of sortByDist(carriers)) {
        if (!c.full && c.side === aircraft.side) return { type: "carrier", id: c.id };
    }
    for (const ap of sortByDist(civilianAirports)) {
        const chk = canAircraftLand(ap, aircraft, rules);
        if (chk.ok) return { type: "civilian-airport", id: ap.id, forced: chk.forced };
    }
    return null;
}

/** Land an aircraft at a civilian airport (never reloads weapons). */
export function landAircraft(airport, aircraft, rules = AIRPORT_RULES) {
    const chk = canAircraftLand(airport, aircraft, rules);
    if (!chk.ok) {
        if (chk.shouldCircle && !airport.circling.includes(aircraft.id)) {
            airport.circling.push(aircraft.id);
        }
        return { landed: false, reason: chk.reason };
    }
    airport.circling = airport.circling.filter((id) => id !== aircraft.id);
    airport.parked.push({
        planeId: aircraft.id,
        side: aircraft.side,
        kind: String(aircraft.kind || "light").toLowerCase(),
        hp: Number(aircraft.hp) || 100,
        maxHp: Number(aircraft.maxHp) || 100,
        fuel: Number(aircraft.fuel) || 0,
        maxFuel: Number(aircraft.maxFuel) || 100,
        ammo: Number(aircraft.ammo) || 0,
        burning: false,
        destroyed: false
    });
    airport.events.push({ type: "landed", planeId: aircraft.id, side: aircraft.side, forced: chk.forced });
    return { landed: true, forced: chk.forced };
}

/** Refuel airport tank via truck, train, or pipeline. */
export function deliverAirportFuel(airport, mode = "truck", rules = AIRPORT_RULES) {
    const r = rules || AIRPORT_RULES;
    const bonus = Number(r.deliveryFuelBonus?.[mode]) || 0;
    airport.fuel = clamp(airport.fuel + bonus, 0, airport.maxFuel);
    return airport.fuel;
}

/** Damage a grounded plane (can catch fire and be destroyed); costs town trust. */
export function hitAirportOrPlane(airport, { planeId = null, damage = 0, attackerSide = null } = {}, rules = AIRPORT_RULES) {
    const r = rules || AIRPORT_RULES;
    if (attackerSide && attackerSide !== "neutral") {
        airport.trust[attackerSide] = clamp((Number(airport.trust[attackerSide]) || 0) - r.shellHitTrustPenalty, 0, 100);
        airport.events.push({ type: "airport-shelled", attackerSide, trust: airport.trust[attackerSide] });
    }
    if (!planeId) {
        airport.runwayClosed = true;
        return { runwayClosed: true, planeDestroyed: false };
    }
    const p = airport.parked.find((x) => x.planeId === planeId && !x.destroyed);
    if (!p) return { runwayClosed: airport.runwayClosed, planeDestroyed: false };
    p.hp = Math.max(0, p.hp - Math.max(0, Number(damage) || 0));
    if (p.hp < p.maxHp * 0.5 && p.hp > 0) p.burning = true;
    if (p.hp === 0) {
        p.burning = false;
        p.destroyed = true;
        airport.events.push({ type: "plane-destroyed", planeId });
        return { runwayClosed: airport.runwayClosed, planeDestroyed: true };
    }
    return { runwayClosed: airport.runwayClosed, planeDestroyed: false };
}

/** Advance one deterministic tick for airport fuel tank, repairs, refueling, and forced-hold trust drain. */
export function stepCivilianAirport(airport, dtSec = 1, { bases = [] } = {}, rules = AIRPORT_RULES) {
    const r = rules || AIRPORT_RULES;
    const dt = Math.max(0, Number(dtSec) || 0);

    // Passive slow fuel refill.
    airport.fuel = clamp(airport.fuel + r.passiveFuelFillPerSec * dt, 0, airport.maxFuel);

    // Forced-hold drains trust continuously.
    if (airport.heldByForceSide) {
        const s = airport.heldByForceSide;
        airport.trust[s] = clamp((Number(airport.trust[s]) || 0) - r.forcedUseTrustDrainPerSec * dt, 0, 100);
    }

    for (const p of airport.parked) {
        if (p.destroyed) continue;

        // Refuel from airport tank (waits if empty).
        if (p.fuel < p.maxFuel && airport.fuel > 0) {
            const need = p.maxFuel - p.fuel;
            const take = Math.min(need, r.refuelRatePerSec * dt, airport.fuel);
            p.fuel += take;
            airport.fuel -= take;
        }

        // Repair at 0.5x airbase speed using materials from owner's nearest base in reach.
        if (p.hp < p.maxHp) {
            const base = bases
                .filter((b) => b && b.ownerSide === p.side && (Number(b.materials) || 0) > 0)
                .sort((a, b) => dist(airport.x, airport.y, a.x, a.y) - dist(airport.x, airport.y, b.x, b.y))[0];
            if (base) {
                const maxByHp = Math.min(p.maxHp - p.hp, r.repairRatePerSec * dt);
                const maxByMat = base.materials / r.materialCostPerHp;
                const heal = Math.min(maxByHp, maxByMat);
                p.hp += heal;
                base.materials = Math.max(0, base.materials - heal * r.materialCostPerHp);
                if (p.hp >= p.maxHp * 0.5) p.burning = false;
            }
        }
    }

    return airport;
}

/** Take off once ready (ammo intentionally never changed by airport). */
export function takeoffAircraft(airport, planeId) {
    const idx = airport.parked.findIndex((p) => p.planeId === planeId && !p.destroyed);
    if (idx === -1) return null;
    const [plane] = airport.parked.splice(idx, 1);
    airport.events.push({ type: "takeoff", planeId: plane.planeId });
    return plane;
}

/** AI policy: divert damaged or low-fuel aircraft to a valid landing site. */
export function shouldAiUseCivilianAirport(aircraft, rules = AIRPORT_RULES) {
    const r = rules || AIRPORT_RULES;
    const fuelPct = aircraft.maxFuel > 0 ? (aircraft.fuel / aircraft.maxFuel) * 100 : 100;
    const hpPct = aircraft.maxHp > 0 ? (aircraft.hp / aircraft.maxHp) * 100 : 100;
    return fuelPct <= r.lowFuelThresholdPercent || hpPct <= r.damagedThresholdPercent;
}

/** UI panel snapshot for a civilian airport. */
export function getAirportPanelSnapshot(airport, sides = ["factionA", "factionB", "factionC"]) {
    const used = airport.parked.filter((p) => !p.destroyed).length;
    return {
        id: airport.id,
        surface: airport.surface,
        usedSlots: used,
        totalSlots: airport.slots,
        fuel: Math.round(airport.fuel),
        maxFuel: airport.maxFuel,
        runwayClosed: airport.runwayClosed,
        canReloadWeapons: false,
        canBuildPlanes: false,
        allowedSides: sides.filter((s) => canSideLandAtAirport(airport, s).allowed)
    };
}

export function serializeCivilianAirport(airport) {
    return JSON.parse(JSON.stringify(airport));
}

export function deserializeCivilianAirport(data) {
    return JSON.parse(JSON.stringify(data));
}

export function hashCivilianAirport(airport) {
    const payload = JSON.stringify(serializeCivilianAirport(airport));
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}
