/**
 * Water, drains, light and services that reach along the streets (TW37).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Mirrors `public/assets/data/town-services.json` verbatim (verified in Jest).
 * Reach is measured strictly in steps along passable street tiles — never a
 * Euclidean circle — and rivers block reach unless crossed by a bridge.
 */

export const CLIMATE_WELL_YIELD = Object.freeze({
    temperate: 1.0,
    winter: 0.9,
    desert: 0.65
});

export const DROUGHT_MULTIPLIER = 0.55;
export const DROUGHT_FLOOR = 0.35;
export const DIRT_CONTAMINATION_THRESHOLD = 40;

export const SERVICE_SPECS = Object.freeze({
    well: {
        reach: 6,
        capacity: 40,
        piped: false,
        buildingTypes: ["covered-well", "street-tap", "shaduf-well", "well", "cistern"]
    },
    "water-tower": {
        reach: 40,
        capacity: 300,
        piped: true,
        buildingTypes: ["water-tower", "waterworks", "small-water-works", "pumping-station", "water-reservoir"]
    },
    drains: {
        reach: 30,
        capacity: 400,
        piped: false,
        buildingTypes: ["sewage-works", "waste-works", "drains", "dust-cart-depot"]
    },
    school: {
        reach: 12,
        capacity: 120,
        piped: false,
        buildingTypes: ["school", "primary-school", "college", "university"]
    },
    doctor: {
        reach: 14,
        capacity: 120,
        piped: false,
        buildingTypes: ["clinic", "doctors-house", "hospital"],
        typeOverrides: {
            hospital: { reach: 24, capacity: 400 }
        }
    },
    police: {
        reach: 16,
        capacity: 200,
        piped: false,
        buildingTypes: ["police-station", "police-fort"]
    },
    fire: {
        reach: 18,
        capacity: 250,
        piped: false,
        buildingTypes: ["fire-station", "fire-pump"]
    },
    park: {
        reach: 10,
        capacity: 150,
        piped: false,
        buildingTypes: ["park", "town-park", "garden-square", "fountain-square"]
    },
    shop: {
        reach: 10,
        capacity: 100,
        piped: false,
        buildingTypes: ["shop", "grocer", "bakery", "market", "village-shop", "covered-market-hall"]
    }
});

const POWER_TYPES = new Set(["town-power-plant", "town-substation", "city-power-plant", "power-plant"]);
const HOME_TYPES = new Set([
    "home", "flats", "high-block", "family-tent", "desert-house", "terrace-house",
    "courtyard-house", "mudbrick-house", "farmhouse", "chalet", "duplex",
    "row-house", "suburban-house", "villa", "city-block", "apartment-tower"
]);

const HOME_OCCUPANCY = Object.freeze({
    home: 5,
    flats: 12,
    "high-block": 30
});

// Precompute buildingType -> serviceKey index
const TYPE_TO_SERVICE = new Map();
for (const [serviceKey, spec] of Object.entries(SERVICE_SPECS)) {
    for (const bt of spec.buildingTypes) {
        TYPE_TO_SERVICE.set(bt, serviceKey);
    }
}

export function packTile(x, y) {
    const ix = (Math.round(Number(x) || 0) + 32768) & 0xffff;
    const iy = (Math.round(Number(y) || 0) + 32768) & 0xffff;
    return (ix << 16) | iy;
}

export function unpackTile(key) {
    return [((key >>> 16) & 0xffff) - 32768, (key & 0xffff) - 32768];
}

function tileListToSet(tiles) {
    const set = new Set();
    if (!Array.isArray(tiles)) return set;
    for (const t of tiles) {
        if (!t) continue;
        if (Array.isArray(t)) set.add(packTile(t[0], t[1]));
        else set.add(packTile(t.x, t.y));
    }
    return set;
}

function buildingKey(b, idx) {
    return String(b?.id ?? b?.buildingId ?? `${b?.buildingType || b?.type || b?.role || "b"}-${idx}`);
}

function isHomeBuilding(b) {
    if (!b) return false;
    if (b.category === "homes" || b.role === "home") return true;
    const bt = b.buildingType || b.type;
    return Boolean(bt && HOME_TYPES.has(bt));
}

function homeResidents(b) {
    if (typeof b?.residents === "number" && b.residents >= 0) return b.residents;
    const bt = b?.buildingType || b?.type;
    return HOME_OCCUPANCY[bt] || HOME_OCCUPANCY.home;
}

/**
 * Build passable street tile set, blocking any river tile without a bridge.
 */
export function buildStreetGraph(streets = [], rivers = [], bridges = []) {
    const riverSet = tileListToSet(rivers);
    const bridgeSet = tileListToSet(bridges);
    const passable = new Set();
    if (Array.isArray(streets)) {
        for (const t of streets) {
            if (!t) continue;
            const k = Array.isArray(t) ? packTile(t[0], t[1]) : packTile(t.x, t.y);
            if (riverSet.has(k) && !bridgeSet.has(k)) continue;
            passable.add(k);
        }
    }
    // Bridges are always passable road tiles
    for (const bk of bridgeSet) {
        passable.add(bk);
    }
    return { passable, riverSet, bridgeSet };
}

/**
 * Fast flat-array-queue BFS over 4-connected passable street tiles.
 * Returns Map<packedTileKey, steps>.
 */
export function bfsStreetDistances(graph, startKey, maxSteps = 40) {
    const dist = new Map();
    if (!graph?.passable?.has(startKey)) return dist;
    const passable = graph.passable;
    const queue = [startKey];
    const stepsQ = [0];
    dist.set(startKey, 0);
    let head = 0;

    while (head < queue.length) {
        const cur = queue[head];
        const d = stepsQ[head];
        head += 1;
        if (d >= maxSteps) continue;

        const cx = ((cur >>> 16) & 0xffff) - 32768;
        const cy = (cur & 0xffff) - 32768;
        const nd = d + 1;

        const n1 = packTile(cx + 1, cy);
        if (passable.has(n1) && !dist.has(n1)) { dist.set(n1, nd); queue.push(n1); stepsQ.push(nd); }
        const n2 = packTile(cx - 1, cy);
        if (passable.has(n2) && !dist.has(n2)) { dist.set(n2, nd); queue.push(n2); stepsQ.push(nd); }
        const n3 = packTile(cx, cy + 1);
        if (passable.has(n3) && !dist.has(n3)) { dist.set(n3, nd); queue.push(n3); stepsQ.push(nd); }
        const n4 = packTile(cx, cy - 1);
        if (passable.has(n4) && !dist.has(n4)) { dist.set(n4, nd); queue.push(n4); stepsQ.push(nd); }
    }
    return dist;
}

function snapBuildingToStreet(b, graph) {
    const bx = Math.round(Number(b?.x) || 0);
    const by = Math.round(Number(b?.y) || 0);
    const self = packTile(bx, by);
    if (graph.passable.has(self)) return self;
    let bestKey = null;
    let bestDist = Infinity;
    for (let dx = -2; dx <= 2; dx++) {
        for (let dy = -2; dy <= 2; dy++) {
            const d = Math.abs(dx) + Math.abs(dy);
            if (d === 0 || d > 2 || d >= bestDist) continue;
            const k = packTile(bx + dx, by + dy);
            if (graph.passable.has(k)) {
                bestDist = d;
                bestKey = k;
            }
        }
    }
    return bestKey;
}

function makeDefaultStreetSpine(buildings) {
    const tiles = [];
    const seen = new Set();
    for (const b of buildings) {
        const bx = Math.round(Number(b?.x) || 0);
        const by = Math.round(Number(b?.y) || 0);
        const k = packTile(bx, by);
        if (!seen.has(k)) {
            seen.add(k);
            tiles.push({ x: bx, y: by });
        }
    }
    return tiles;
}

export function initTownServices(town, {
    climate = "temperate",
    pipedWaterUnlocked = false,
    drought = false,
    heatwave = false,
    dirtLevel = 0,
    powerSupplied = null
} = {}) {
    const state = {
        climate: climate in CLIMATE_WELL_YIELD ? climate : "temperate",
        pipedWaterUnlocked: Boolean(pipedWaterUnlocked),
        drought: Boolean(drought),
        heatwave: Boolean(heatwave),
        dirtLevel: Math.max(0, Math.min(100, Number(dirtLevel) || 0)),
        powerSupplied,
        dirty: true,
        lastSignature: null,
        homeReports: {},
        summary: {
            homesTotal: 0,
            homesFullService: 0,
            waterCoverage: 0,
            pressure: false,
            light: false,
            dirtLevel: 0
        },
        simClockSec: 0
    };
    if (town) town.serviceState = state;
    return state;
}

export function markTownServicesDirty(town) {
    if (town?.serviceState) town.serviceState.dirty = true;
}

function buildSignature(town, state, streets, rivers, bridges, powerOn, piped) {
    const buildings = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
    let sig = `${state.climate}|${piped ? 1 : 0}|${state.drought ? 1 : 0}|${state.heatwave ? 1 : 0}|${powerOn ? 1 : 0}|${state.dirtLevel >= DIRT_CONTAMINATION_THRESHOLD ? 1 : 0}|${buildings.length}|${streets.length}|${rivers.length}|${bridges.length}`;
    for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        const alive = !(typeof b?.health === "number" && b.health <= 0);
        sig += `;${b?.id ?? i}:${b?.buildingType || b?.type || ""}:${alive ? 1 : 0}:${b?.dryWell ? 1 : 0}:${Math.round(Number(b?.x) || 0)},${Math.round(Number(b?.y) || 0)}`;
    }
    return sig;
}

function resolveServiceSpec(serviceKey, buildingType) {
    const base = SERVICE_SPECS[serviceKey];
    if (!base) return null;
    const override = base.typeOverrides?.[buildingType];
    if (override) {
        return {
            reach: override.reach ?? base.reach,
            capacity: override.capacity ?? base.capacity,
            piped: override.piped ?? base.piped
        };
    }
    return { reach: base.reach, capacity: base.capacity, piped: base.piped };
}

/**
 * Recompute street-step service reach for every home in `town`.
 * Returns `{ recomputed: false }` immediately when nothing has changed.
 */
export function recomputeTownServices(town, {
    streets = null,
    rivers = null,
    bridges = null,
    powerSupplied = undefined
} = {}) {
    if (!town) return { recomputed: false, homeReports: {} };
    if (!town.serviceState) initTownServices(town);
    const state = town.serviceState;

    const buildings = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
    const effStreets = streets ?? town?.layout?.streets ?? makeDefaultStreetSpine(buildings);
    const effRivers = rivers ?? town?.layout?.rivers ?? [];
    const effBridges = bridges ?? town?.layout?.bridges ?? [];
    const piped = Boolean(state.pipedWaterUnlocked || town?.knownPlans?.includes("piped-water"));

    const hasOwnPower = buildings.some((b) => {
        const bt = b?.buildingType || b?.type;
        const alive = !(typeof b?.health === "number" && b.health <= 0);
        return alive && bt && POWER_TYPES.has(bt);
    });
    const explicitPower = powerSupplied !== undefined ? powerSupplied : state.powerSupplied;
    const powerOn = explicitPower !== null
        ? Boolean(explicitPower)
        : (town.lit !== false && (hasOwnPower || town.lit === true || town.lit === undefined));

    const sig = buildSignature(town, state, effStreets, effRivers, effBridges, powerOn, piped);
    if (!state.dirty && sig === state.lastSignature) {
        return { recomputed: false, homeReports: state.homeReports, summary: state.summary };
    }

    const graph = buildStreetGraph(effStreets, effRivers, effBridges);
    const homes = [];
    const activeServices = [];
    let anyTowerLost = false;
    let anyWellDry = false;
    let anyTowerAlive = false;

    for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (!b) continue;
        const id = buildingKey(b, i);
        const bt = b.buildingType || b.type || b.role || "";
        const alive = !(typeof b.health === "number" && b.health <= 0);

        if (isHomeBuilding(b) && alive) {
            homes.push({
                id,
                raw: b,
                residents: homeResidents(b),
                streetKey: snapBuildingToStreet(b, graph)
            });
        }

        const svcKey = TYPE_TO_SERVICE.get(bt);
        if (!svcKey) continue;
        if (!alive) {
            if (svcKey === "water-tower") anyTowerLost = true;
            continue;
        }
        if (svcKey === "water-tower") anyTowerAlive = true;
        if (svcKey === "well" && b.dryWell) {
            anyWellDry = true;
            continue;
        }
        const spec = resolveServiceSpec(svcKey, bt);
        let cap = spec.capacity;
        if (svcKey === "well") {
            const climMult = CLIMATE_WELL_YIELD[state.climate] ?? 1.0;
            const droughtMult = state.drought ? DROUGHT_MULTIPLIER : 1.0;
            const heatDemand = (state.climate === "desert" || state.heatwave) ? 0.8 : 1.0;
            cap = Math.floor(cap * Math.max(DROUGHT_FLOOR, climMult * droughtMult) * heatDemand);
            if (cap <= 0) {
                anyWellDry = true;
                continue;
            }
        }
        const streetKey = snapBuildingToStreet(b, graph);
        if (streetKey === null) continue;
        activeServices.push({
            id,
            serviceKey: svcKey,
            reach: spec.reach,
            capacity: cap,
            piped: spec.piped,
            streetKey
        });
    }

    // Track per-home coverage
    const homeReports = {};
    const homeById = new Map();
    const homesByStreet = new Map();
    for (const h of homes) {
        homeById.set(h.id, h);
        homeReports[h.id] = {
            homeId: h.id,
            has: {
                water: false,
                pressure: false,
                drains: false,
                light: powerOn,
                school: false,
                doctor: false,
                police: false,
                fire: false,
                park: false,
                shop: false
            },
            lacks: [],
            reasons: {},
            contaminatedWater: false,
            dirtLevel: Math.round(state.dirtLevel),
            _sawOverCapacity: {}
        };
        if (h.streetKey !== null) {
            if (!homesByStreet.has(h.streetKey)) homesByStreet.set(h.streetKey, []);
            homesByStreet.get(h.streetKey).push(h);
        }
    }

    // Deterministic BFS allocation per active service building
    activeServices.sort((a, b) => a.serviceKey.localeCompare(b.serviceKey) || a.id.localeCompare(b.id));
    for (const svc of activeServices) {
        if (svc.piped && !piped) continue;
        const dists = bfsStreetDistances(graph, svc.streetKey, svc.reach);
        const reachableHomes = [];
        for (const [tileK, steps] of dists.entries()) {
            const list = homesByStreet.get(tileK);
            if (!list) continue;
            for (const h of list) reachableHomes.push({ h, steps });
        }
        reachableHomes.sort((a, b) => (a.steps - b.steps) || a.h.id.localeCompare(b.h.id));

        let remaining = svc.capacity;
        for (const { h } of reachableHomes) {
            const rep = homeReports[h.id];
            const targetKey = (svc.serviceKey === "water-tower" || svc.serviceKey === "well") ? "water" : svc.serviceKey;
            if (rep.has[targetKey] && (svc.serviceKey !== "water-tower" || rep.has.pressure)) continue;

            if (remaining < h.residents) {
                rep._sawOverCapacity[targetKey] = true;
                continue;
            }
            remaining -= h.residents;
            rep.has[targetKey] = true;
            if (svc.serviceKey === "water-tower") {
                rep.has.pressure = true;
                rep.contaminatedWater = false;
            } else if (svc.serviceKey === "well" && state.dirtLevel >= DIRT_CONTAMINATION_THRESHOLD && !rep.has.pressure) {
                rep.contaminatedWater = true;
            }
        }
    }

    // Finalize lacks + reasons
    const requiredKeys = ["water", "drains", "light", "school", "doctor", "police", "fire", "park", "shop"];
    let fullCount = 0;
    let waterCount = 0;

    for (const h of homes) {
        const rep = homeReports[h.id];
        const overCap = rep._sawOverCapacity;
        delete rep._sawOverCapacity;

        if (rep.has.water) waterCount += 1;
        for (const k of requiredKeys) {
            if (rep.has[k]) continue;
            rep.lacks.push(k);
            if (k === "light") {
                rep.reasons[k] = "no-power";
            } else if (k === "water") {
                if (piped && anyTowerLost && !anyTowerAlive) rep.reasons[k] = "tower-lost";
                else if (anyWellDry) rep.reasons[k] = "dry-well";
                else if (overCap.water) rep.reasons[k] = "over-capacity";
                else rep.reasons[k] = "out-of-reach";
            } else if (overCap[k]) {
                rep.reasons[k] = "over-capacity";
            } else {
                rep.reasons[k] = h.streetKey === null ? "no-street" : "out-of-reach";
            }
        }
        if (rep.lacks.length === 0) fullCount += 1;
    }

    state.homeReports = homeReports;
    state.lastSignature = sig;
    state.dirty = false;
    state.summary = {
        homesTotal: homes.length,
        homesFullService: fullCount,
        waterCoverage: homes.length > 0 ? Math.round((waterCount / homes.length) * 1000) / 1000 : 1,
        pressure: piped && anyTowerAlive,
        light: powerOn,
        dirtLevel: Math.round(state.dirtLevel)
    };

    return { recomputed: true, homeReports, summary: state.summary };
}

/**
 * Single canonical query for any home: what it has, what it lacks, and why.
 */
export function queryHomeServices(town, homeId) {
    if (!town?.serviceState) recomputeTownServices(town);
    const rep = town?.serviceState?.homeReports?.[String(homeId)];
    if (rep) return rep;
    return {
        homeId: String(homeId),
        has: { water: false, pressure: false, drains: false, light: false, school: false, doctor: false, police: false, fire: false, park: false, shop: false },
        lacks: ["water", "drains", "light", "school", "doctor", "police", "fire", "park", "shop"],
        reasons: { water: "unknown-home" },
        contaminatedWater: false,
        dirtLevel: Math.round(town?.serviceState?.dirtLevel || 0)
    };
}

export function stepTownServices(town, dtSec, options = {}) {
    if (!town) return null;
    if (!town.serviceState) initTownServices(town);
    const state = town.serviceState;
    const dt = Math.max(0, Number(dtSec) || 0);
    state.simClockSec = Math.round((state.simClockSec + dt) * 100) / 100;

    if (dt > 0) {
        const buildings = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
        const hasDrains = buildings.some((b) => {
            const bt = b?.buildingType || b?.type;
            const alive = !(typeof b?.health === "number" && b.health <= 0);
            return alive && TYPE_TO_SERVICE.get(bt) === "drains";
        });
        const popScale = Math.max(0.2, (Number(town?.populationState?.workers) || 10) / 20);
        if (hasDrains) {
            state.dirtLevel = Math.max(0, state.dirtLevel - dt * 0.2);
        } else {
            state.dirtLevel = Math.min(100, state.dirtLevel + dt * 0.05 * popScale);
        }
    }

    return recomputeTownServices(town, options);
}

export function stepAllTownServices(match, dtSec, options = {}) {
    if (!match || !Array.isArray(match.neutralTowns)) return;
    for (const town of match.neutralTowns) {
        if (town) stepTownServices(town, dtSec, options);
    }
}

export function serializeTownServices(town) {
    if (!town?.serviceState) return null;
    return JSON.parse(JSON.stringify(town.serviceState));
}

export function restoreTownServices(town, saved) {
    if (!town) return null;
    town.serviceState = saved ? JSON.parse(JSON.stringify(saved)) : null;
    return town.serviceState;
}
