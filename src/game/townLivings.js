/**
 * TW41 — What a town is known for, and towns that help each other.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Mirrors `public/assets/data/town-livings.json` (verified equal in Jest).
 */

export const TOWN_LIVINGS_DATA = {
    changeCooldownSec: 3600,
    changeTransitionSec: 180,
    changeCostCoin: 120,
    minTownDistanceTiles: 25,
    settlerCount: 10,
    settlerCartSprite: "n-build-settler-cart",
    bonusMultiplier: 1.25,
    livings: {
        farms: {
            id: "farms",
            label: "Farm town",
            mapNeed: "green-land",
            sells: ["food", "tins", "wool"],
            landmark: "grand-granary",
            danger: "drought",
            baseCoinPerHour: 520,
            dangerDragPerHour: 22
        },
        harbour: {
            id: "harbour",
            label: "Harbour town",
            mapNeed: "coast-or-river",
            sells: ["fish", "ferries", "freight"],
            landmark: "customs-quay",
            danger: "storm-flood",
            baseCoinPerHour: 530,
            dangerDragPerHour: 28
        },
        mine: {
            id: "mine",
            label: "Mining town",
            mapNeed: "seam",
            sells: ["ore", "stone", "steel"],
            landmark: "winding-tower",
            danger: "dust-and-flood",
            baseCoinPerHour: 540,
            dangerDragPerHour: 32
        },
        railway: {
            id: "railway",
            label: "Railway town",
            mapNeed: "rail-line",
            sells: ["freight", "repairs"],
            landmark: "engine-shed",
            danger: "cut-lines",
            baseCoinPerHour: 525,
            dangerDragPerHour: 26
        },
        factories: {
            id: "factories",
            label: "Factory town",
            mapNeed: "power-and-water",
            sells: ["goods", "tools"],
            landmark: "works-clocktower",
            danger: "smoke-and-strikes",
            baseCoinPerHour: 535,
            dangerDragPerHour: 30
        },
        university: {
            id: "university",
            label: "University town",
            mapNeed: "quiet-near-big-town",
            sells: ["learning"],
            landmark: "university-library",
            danger: "youth-emigration",
            baseCoinPerHour: 510,
            dangerDragPerHour: 18
        },
        holidays: {
            id: "holidays",
            label: "Holiday town",
            mapNeed: "scenic",
            sells: ["beds", "days-out"],
            landmark: "grand-hotel",
            danger: "nearby-war",
            baseCoinPerHour: 515,
            dangerDragPerHour: 20
        }
    }
};

export const LIVING_IDS = Object.freeze(Object.keys(TOWN_LIVINGS_DATA.livings));

const STEP_RANK = Object.freeze({
    camp: 0,
    village: 1,
    "small-town": 2,
    "big-town": 3,
    city: 4,
    "major-city": 4
});

function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
}

export function createTownLivingsState({
    towns = null,
    elapsedSec = 0
} = {}) {
    const list = Array.isArray(towns) && towns.length > 0
        ? towns.map((t) => ({
            id: t.id,
            x: Number(t.x) || 0,
            y: Number(t.y) || 0,
            step: t.step || "small-town",
            coin: Number.isFinite(t.coin) ? t.coin : 200,
            living: t.living || null,
            pendingLiving: null,
            transitionSec: 0,
            lastLivingChangeSec: -TOWN_LIVINGS_DATA.changeCooldownSec,
            plans: Array.isArray(t.plans) ? [...t.plans] : [],
            stock: { ...(t.stock || { food: 40, timber: 30, concrete: 30, steel: 15 }) },
            features: Array.isArray(t.features) ? [...t.features] : ["green-land", "power-and-water", "seam"]
        }))
        : [
            {
                id: "town-1",
                x: 20,
                y: 20,
                step: "small-town",
                coin: 250,
                living: null,
                pendingLiving: null,
                transitionSec: 0,
                lastLivingChangeSec: -TOWN_LIVINGS_DATA.changeCooldownSec,
                plans: ["solid-homes", "wells"],
                stock: { food: 60, timber: 40, concrete: 40, steel: 20 },
                features: ["green-land", "coast-or-river", "seam"]
            }
        ];

    return {
        towns: list,
        shipments: [],
        elapsedSec,
        nextTownNum: list.length + 1
    };
}

/** Pick or verify a town's living at small-town step (+25% bonus + landmark). */
export function chooseTownLiving(state, townId, livingId) {
    const town = state.towns.find((t) => t.id === townId);
    if (!town) return { ok: false, reason: `Unknown town "${townId}"` };
    if ((STEP_RANK[town.step] ?? 0) < STEP_RANK["small-town"]) {
        return { ok: false, reason: "A town picks its living at small town" };
    }
    const spec = TOWN_LIVINGS_DATA.livings[livingId];
    if (!spec) return { ok: false, reason: `Unknown living "${livingId}"` };
    if (!town.features.includes(spec.mapNeed)) {
        return { ok: false, reason: `Map lacks ${spec.mapNeed} for ${spec.label}` };
    }
    town.living = livingId;
    town.lastLivingChangeSec = state.elapsedSec;
    return {
        ok: true,
        living: livingId,
        bonusMult: TOWN_LIVINGS_DATA.bonusMultiplier,
        landmark: spec.landmark,
        danger: spec.danger
    };
}

/** Change living once per hour of match time, slowly (180s) and at a coin price (120). */
export function changeTownLiving(state, townId, newLivingId) {
    const town = state.towns.find((t) => t.id === townId);
    if (!town) return { ok: false, reason: `Unknown town "${townId}"` };
    const spec = TOWN_LIVINGS_DATA.livings[newLivingId];
    if (!spec) return { ok: false, reason: `Unknown living "${newLivingId}"` };
    if (town.pendingLiving) return { ok: false, reason: "Living change already underway" };
    if (state.elapsedSec - town.lastLivingChangeSec < TOWN_LIVINGS_DATA.changeCooldownSec) {
        return { ok: false, reason: "Living can only be changed once per hour" };
    }
    if (town.coin < TOWN_LIVINGS_DATA.changeCostCoin) {
        return { ok: false, reason: "Not enough coin to change living" };
    }
    if (!town.features.includes(spec.mapNeed)) {
        return { ok: false, reason: `Map lacks ${spec.mapNeed} for ${spec.label}` };
    }
    town.coin -= TOWN_LIVINGS_DATA.changeCostCoin;
    town.pendingLiving = newLivingId;
    town.transitionSec = TOWN_LIVINGS_DATA.changeTransitionSec;
    return { ok: true, pendingLiving: newLivingId, transitionSec: town.transitionSec };
}

/**
 * Found a second town from big town on using a settler cart (10 settlers),
 * at least 25 tiles from every existing town.
 */
export function foundSecondTown(state, { fromTownId, x, y, settlers = 10, cartSprite = TOWN_LIVINGS_DATA.settlerCartSprite } = {}) {
    const parent = state.towns.find((t) => t.id === fromTownId);
    if (!parent) return { ok: false, reason: `Unknown town "${fromTownId}"` };
    if ((STEP_RANK[parent.step] ?? 0) < STEP_RANK["big-town"]) {
        return { ok: false, reason: "Settler carts unlock at big town" };
    }
    if (settlers < TOWN_LIVINGS_DATA.settlerCount) {
        return { ok: false, reason: `Need at least ${TOWN_LIVINGS_DATA.settlerCount} settlers` };
    }
    for (const existing of state.towns) {
        if (dist(x, y, existing.x, existing.y) < TOWN_LIVINGS_DATA.minTownDistanceTiles) {
            return { ok: false, reason: `New town must be at least ${TOWN_LIVINGS_DATA.minTownDistanceTiles} tiles away` };
        }
    }
    const newTown = {
        id: `town-${state.nextTownNum++}`,
        x: Math.round(x),
        y: Math.round(y),
        step: "camp",
        coin: 80,
        living: null,
        pendingLiving: null,
        transitionSec: 0,
        lastLivingChangeSec: -TOWN_LIVINGS_DATA.changeCooldownSec,
        plans: [...parent.plans], // shares plans immediately
        stock: { food: 30, timber: 20, concrete: 20, steel: 5 },
        features: ["green-land", "power-and-water", "seam"],
        foundedWith: cartSprite
    };
    state.towns.push(newTown);
    return { ok: true, town: newTown, cartSprite };
}

/** Share plans and send spare resources between two connected towns (road, rail, or ship). */
export function shareBetweenTowns(state, { fromId, toId, resource, amount = 10, mode = "road", routeConnected = true } = {}) {
    const src = state.towns.find((t) => t.id === fromId);
    const dst = state.towns.find((t) => t.id === toId);
    if (!src || !dst) return { ok: false, reason: "Both towns must exist" };
    if (!routeConnected) {
        return { ok: false, reason: `Route (${mode}) between ${fromId} and ${toId} is cut` };
    }
    // Always sync unlocked plans.
    const mergedPlans = Array.from(new Set([...dst.plans, ...src.plans]));
    dst.plans = mergedPlans;

    if (resource && amount > 0) {
        const have = Number(src.stock[resource]) || 0;
        const sent = Math.min(have, amount);
        if (sent <= 0) return { ok: false, reason: `No spare ${resource} to send` };
        src.stock[resource] = have - sent;
        dst.stock[resource] = (Number(dst.stock[resource]) || 0) + sent;
        const shipment = { t: state.elapsedSec, fromId, toId, resource, amount: sent, mode };
        state.shipments.push(shipment);
        return { ok: true, shipment, sharedPlans: mergedPlans.length };
    }
    return { ok: true, shipment: null, sharedPlans: mergedPlans.length };
}

/** Guarantee every civilian start has map ground for at least 3 livings. */
export function ensureStartLivings(seed = 1, availableFeatures = []) {
    const mustHave = new Set(availableFeatures);
    const defaults = ["green-land", "seam", "power-and-water", "coast-or-river", "rail-line"];
    let idx = Math.abs(Math.trunc(seed)) % defaults.length;
    while (mustHave.size < 3) {
        mustHave.add(defaults[idx % defaults.length]);
        idx += 1;
    }
    return Array.from(mustHave);
}

/** Advance living transitions cleanly. */
export function tickTownLivings(state, dtSeconds = 0) {
    const dt = Math.max(0, Number(dtSeconds) || 0);
    state.elapsedSec += dt;
    for (const town of state.towns) {
        if (town.pendingLiving) {
            town.transitionSec -= dt;
            if (town.transitionSec <= 0) {
                town.living = town.pendingLiving;
                town.pendingLiving = null;
                town.transitionSec = 0;
                town.lastLivingChangeSec = state.elapsedSec;
            }
        }
    }
}

/** Deterministic 2-hour economic balance check across all 7 livings (spread <= 15%). */
export function simulateLiving2HourOutput(livingId) {
    const spec = TOWN_LIVINGS_DATA.livings[livingId];
    if (!spec) return 0;
    const netPerHour = spec.baseCoinPerHour * TOWN_LIVINGS_DATA.bonusMultiplier - spec.dangerDragPerHour;
    return Math.round(netPerHour * 2);
}

export function serializeTownLivings(state) {
    return JSON.parse(JSON.stringify(state));
}

export function restoreTownLivings(saved) {
    if (!saved || typeof saved !== "object") return createTownLivingsState();
    return JSON.parse(JSON.stringify(saved));
}
