/**
 * Computer mayors that build by the same rules (AI55).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Plays by the full civilian-side rules with ZERO free goods or hidden sight:
 * keeps food, homes, work, services, streets/railways, and mines in step using
 * lookahead foresight determined solely by difficulty (`easy` / `normal` / `hard`).
 *
 * Four tempers: `careful` (stores, wells), `busy` (works, railway), `proud`
 * (landmarks), and `stubborn` (keeps old streets).
 */

import { findDensificationSite, findValidBuildSite } from "../game/townBuilder.js";

export const MAYOR_TEMPERS = Object.freeze({
    careful: Object.freeze({ focus: "stores-wells", reserveMultiplier: 1.4, keepOldStreets: false, landmarkBonus: 0, worksPriority: 1.0 }),
    busy: Object.freeze({ focus: "works-railway", reserveMultiplier: 1.0, keepOldStreets: false, landmarkBonus: 0, worksPriority: 1.5 }),
    proud: Object.freeze({ focus: "landmarks", reserveMultiplier: 1.1, keepOldStreets: false, landmarkBonus: 2.0, worksPriority: 1.0 }),
    stubborn: Object.freeze({ focus: "old-streets", reserveMultiplier: 1.2, keepOldStreets: true, landmarkBonus: 0.4, worksPriority: 0.9 })
});

export const MAYOR_DIFFICULTIES = Object.freeze({
    easy: Object.freeze({ foresightMinutes: 2, lookaheadBias: 0.65, freeGifts: 0 }),
    normal: Object.freeze({ foresightMinutes: 6, lookaheadBias: 0.85, freeGifts: 0 }),
    hard: Object.freeze({ foresightMinutes: 10, lookaheadBias: 1.0, freeGifts: 0 })
});

export const BIG_TOWN_MIN_BUILDINGS = 20;

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

/** Create deterministic state for one computer-or-human mayor town. */
export function createComputerMayorState({
    id = "mayor-1",
    seed = 1,
    temper = "careful",
    difficulty = "normal",
    mode = "build-a-town", // "build-a-town" (freeGrowth) | "war" (calmPace TW31)
    controlledBy = "ai"
} = {}) {
    const cleanTemper = MAYOR_TEMPERS[temper] ? temper : "careful";
    const cleanDiff = MAYOR_DIFFICULTIES[difficulty] ? difficulty : "normal";
    return {
        id: String(id),
        seed: Math.trunc(Number(seed) || 1),
        temper: cleanTemper,
        difficulty: cleanDiff,
        mode: mode === "war" ? "war" : "build-a-town",
        controlledBy: controlledBy === "human" ? "human" : "ai",
        buildings: 10, // starts as a village
        homes: 6,
        farms: 2,
        wells: 1,
        stores: 1,
        works: 0,
        landmarks: 0,
        railSegments: 0,
        oldStreetsKept: cleanTemper === "stubborn",
        mineActive: false,
        population: 30,
        happyPeople: 20,
        food: 40,
        materials: 30,
        credits: 20,
        freeGiftsReceived: 0, // strictly always 0 (same rules as a person)
        buildCooldownSec: 0,
        tradeRequests: [],
        lastAction: null
    };
}

/** Hand control of a town from human to AI or back cleanly. */
export function handOverToAi(state) {
    state.controlledBy = "ai";
    return state;
}

export function handBackToHuman(state) {
    state.controlledBy = "human";
    return state;
}

const MAYOR_BUILD_TO_ROLE = Object.freeze({
    farm: "farm",
    mine: "town-mine",
    home: "home",
    store: "shop",
    well: "well",
    works: "factory",
    landmark: "faith"
});

/**
 * Advance one deterministic mayor decision step (`dtSec`).
 * Strictly no free gifts; only uses the town's own food, materials, and credits.
 */
export function stepComputerMayor(state, dtSec = 60, context = null) {
    if (!state) return state;
    const dt = Math.max(0, Number(dtSec) || 0);
    const diff = MAYOR_DIFFICULTIES[state.difficulty];
    const tSpec = MAYOR_TEMPERS[state.temper];

    // Production from existing town buildings (identical rules for human & AI).
    const mins = dt / 60;
    const farmYield = state.farms * 6 * mins;
    const mineYield = state.mineActive ? 8 * mins : 0;
    const worksYield = (state.works * 4 + 3) * mins;
    const foodUse = (state.population * 0.14) * mins;

    state.food = Math.max(0, state.food + farmYield - foodUse);
    state.materials += worksYield + mineYield;
    state.credits += (2 + state.works * 2 + state.railSegments) * mins;

    // Population & happiness follow food, homes, wells, landmarks, and foresight.
    const homeCap = state.homes * 6;
    if (state.food > state.population * 0.2 && state.population < homeCap) {
        state.population = Math.min(homeCap, state.population + Math.max(1, Math.round(2 * mins)));
    }
    const foodRatio = clamp(state.food / Math.max(1, state.population * 0.6), 0, 1);
    const serviceBonus = Math.min(0.25, (state.wells + state.stores + state.landmarks) * 0.04);
    const foresightBonus = diff.lookaheadBias * 0.12;
    const happyRatio = clamp(0.45 + foodRatio * 0.25 + serviceBonus + foresightBonus, 0.2, 0.98);
    state.happyPeople = Math.round(state.population * happyRatio);

    if (state.controlledBy !== "ai") return state;

    state.buildCooldownSec = Math.max(0, state.buildCooldownSec - dt);
    const paceInterval = state.mode === "war" ? 420 : 240; // TW31 calm pace in war matches
    if (state.buildCooldownSec > 0) return state;

    // Choose next build purely from visible town needs & temper priorities.
    const matCost = 10;
    if (state.materials < matCost) return state;

    let built = null;
    const needFoodThreshold = Math.round(state.population * 0.5 * tSpec.reserveMultiplier * diff.lookaheadBias);
    if (state.food < needFoodThreshold) {
        built = "farm";
    } else if (!state.mineActive && state.buildings >= 12) {
        built = "mine";
    } else if (state.population >= state.homes * 5) {
        built = "home";
    } else if (state.temper === "careful" && state.stores < 3) {
        built = "store";
    } else if (state.temper === "careful" && state.wells < 3) {
        built = "well";
    } else if (state.temper === "busy" && state.works < 4) {
        built = "works";
    } else if (state.temper === "busy" && state.railSegments < 3) {
        built = "rail-segment";
    } else if (state.temper === "proud" && state.landmarks < 2) {
        built = "landmark";
    } else if (state.buildings < BIG_TOWN_MIN_BUILDINGS + 4) {
        if (state.farms <= state.homes / 2) {
            built = "farm";
        } else {
            built = "home";
        }
    }

    if (built && context?.tileMap && context?.town && MAYOR_BUILD_TO_ROLE[built]) {
        const role = MAYOR_BUILD_TO_ROLE[built];
        let plot = findValidBuildSite(context.town, role, context);
        if (!plot && role === "home") {
            plot = findDensificationSite(context.town, context);
        }
        if (!plot) {
            state.noRoomLeft = true;
            return state;
        }
        state.noRoomLeft = false;
    }

    if (built) {
        if (built === "farm") state.farms++;
        else if (built === "mine") state.mineActive = true;
        else if (built === "home") state.homes++;
        else if (built === "store") state.stores++;
        else if (built === "well") state.wells++;
        else if (built === "works") state.works++;
        else if (built === "rail-segment") state.railSegments++;
        else if (built === "landmark") state.landmarks++;

        state.materials -= matCost;
        state.buildings++;
        state.lastAction = built;
        state.buildCooldownSec = paceInterval;
        if (state.food < 15 && state.tradeRequests.length < 4) {
            state.tradeRequests.push({ need: "food", amount: 20, via: "TW20/TW22" });
        }
    }

    return state;
}

/** Run a 2-hour (7200 s) headless growth simulation for one mayor. */
export function simulateTwoHourMayor(opts = {}) {
    const state = createComputerMayorState(opts);
    const stepSec = 60;
    for (let t = 0; t < 7200; t += stepSec) {
        stepComputerMayor(state, stepSec);
    }
    return state;
}

export function serializeComputerMayor(state) {
    return JSON.parse(JSON.stringify(state));
}

export function deserializeComputerMayor(data) {
    return JSON.parse(JSON.stringify(data));
}

export function hashComputerMayor(state) {
    const payload = JSON.stringify(serializeComputerMayor(state));
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}
