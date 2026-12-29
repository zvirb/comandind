/**
 * Why people are happy, fall ill or leave (TW40).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Mirrors `public/assets/data/town-mood.json` verbatim (verified in Jest).
 * Joins directly with `town.populationState.mood` so there is ONE unified mood
 * across towns, events, panels, and emigration causes.
 */

export const TROUBLE_ESCALATION_SEC = 120;
export const LAST_FAMILIES_FLOOR = 10;

export const MOOD_NEED_WEIGHTS = Object.freeze({
    food: 18,
    water: 16,
    roof: 14,
    work: 12,
    warmth: 10,
    health: 10,
    safety: 8,
    school: 6,
    joy: 6
});

export const NEED_ORDER = Object.freeze(
    Object.keys(MOOD_NEED_WEIGHTS)
);

export const TROUBLE_DEFS = Object.freeze({
    "water-fever": {
        warningStage: "well-queue",
        activeStage: "fever",
        moodPenalty: 14,
        waysOut: ["dig-well", "pipe-water", "truck-water", "clinic-medicine"]
    },
    "waste-rats": {
        warningStage: "full-bins",
        activeStage: "rats",
        moodPenalty: 10,
        waysOut: ["build-drains", "dust-cart", "clean-up-day"]
    },
    "poverty-thieves": {
        warningStage: "empty-tills",
        activeStage: "thieves",
        moodPenalty: 10,
        waysOut: ["create-jobs", "police-patrol", "cut-taxes"]
    },
    "dry-fire": {
        warningStage: "dry-roofs",
        activeStage: "fire",
        moodPenalty: 12,
        waysOut: ["fire-engine", "water-buckets", "wet-roofs"]
    }
});

const RECOVERY_MEASURES = Object.freeze({
    "cut-costs": { moodBoost: 8, flag: "cutCosts" },
    "abandon-street": { moodBoost: 6, flag: "abandonedStreets" },
    "ask-help": { moodBoost: 10, flag: "aidRequested" }
});

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

/**
 * Evaluate one street's mood from the 9 core needs and environment modifiers.
 * Returns score (0..100), weighted contributions, missing list, and `firstMissing`.
 */
export function evaluateStreetMood(streetNeeds = {}, env = {}) {
    let baseScore = 0;
    const contributions = {};
    const missingNeeds = [];

    for (const need of NEED_ORDER) {
        const w = MOOD_NEED_WEIGHTS[need];
        const met = streetNeeds[need] !== false;
        contributions[need] = met ? w : 0;
        if (met) {
            baseScore += w;
        } else {
            missingNeeds.push(need);
        }
    }

    // Smoke, noise & heavy lorries lower desirability; parks, trees & water raise it
    const negative = (env.smoke ? 5 : 0) + (env.noise ? 4 : 0) + (env.lorries ? 3 : 0);
    const positive = (env.parks ? 4 : 0) + (env.trees ? 2 : 0) + (env.waterfront ? 2 : 0);
    const envDelta = clamp(positive - negative, -12, 8);
    const score = clamp(Math.round(baseScore + envDelta), 0, 100);

    // Highest-weight missing need is named first
    missingNeeds.sort((a, b) => MOOD_NEED_WEIGHTS[b] - MOOD_NEED_WEIGHTS[a]);

    return {
        score,
        baseScore,
        envDelta,
        contributions,
        missingNeeds,
        firstMissing: missingNeeds[0] || null
    };
}

export function initTownMood(town, { families = 20, shops = 4 } = {}) {
    const troubles = {};
    for (const [k, def] of Object.entries(TROUBLE_DEFS)) {
        troubles[k] = {
            stage: "clear",
            label: "clear",
            timerSec: 0,
            waysOut: [...def.waysOut]
        };
    }

    const state = {
        overallMood: 100,
        streetMoods: {},
        firstMissing: null,
        families: Math.max(0, Math.floor(town?.populationState?.households ?? families)),
        openShops: Math.max(0, Math.floor(shops)),
        closedShops: 0,
        troubles,
        resolvedTroubles: 0,
        departureCauses: {},
        leaveAccum: 0,
        recoveryMeasures: {
            cutCosts: false,
            abandonedStreets: 0,
            aidRequested: false
        },
        simClockSec: 0
    };
    if (town) {
        town.moodState = state;
        if (town.populationState) town.populationState.mood = state.overallMood;
    }
    return state;
}

/**
 * Resolve a warning or active trouble using one of its allowed `waysOut`.
 */
export function resolveTownTrouble(town, troubleKey, method) {
    if (!town?.moodState) initTownMood(town);
    const def = TROUBLE_DEFS[troubleKey];
    const rec = town.moodState.troubles?.[troubleKey];
    if (!def || !rec) return { ok: false, reason: "unknown-trouble" };
    if (!def.waysOut.includes(method)) return { ok: false, reason: "invalid-method" };
    if (rec.stage === "clear") return { ok: false, reason: "not-active" };

    rec.stage = "clear";
    rec.label = "clear";
    rec.timerSec = 0;
    town.moodState.resolvedTroubles += 1;
    return { ok: true, troubleKey, method };
}

/**
 * Apply a recovery measure so a shrinking town ("the hole") can always stop and turn around.
 */
export function applyRecoveryMeasure(town, measure) {
    if (!town?.moodState) initTownMood(town);
    const spec = RECOVERY_MEASURES[measure];
    if (!spec) return { ok: false, reason: "unknown-measure" };
    const ms = town.moodState;
    if (measure === "abandon-street") ms.recoveryMeasures.abandonedStreets += 1;
    else ms.recoveryMeasures[spec.flag] = true;
    ms.overallMood = clamp(ms.overallMood + spec.moodBoost, 0, 100);
    if (town.populationState) town.populationState.mood = ms.overallMood;
    return { ok: true, measure, overallMood: ms.overallMood };
}

function advanceTrouble(rec, def, condition, dt) {
    if (!condition) {
        rec.stage = "clear";
        rec.label = "clear";
        rec.timerSec = 0;
        return;
    }
    if (rec.stage === "clear") {
        rec.stage = "warning";
        rec.label = def.warningStage;
        rec.timerSec = dt;
    } else if (rec.stage === "warning") {
        rec.timerSec = Math.round((rec.timerSec + dt) * 100) / 100;
        if (rec.timerSec >= TROUBLE_ESCALATION_SEC) {
            rec.stage = "active";
            rec.label = def.activeStage;
        }
    } else {
        rec.timerSec = Math.round((rec.timerSec + dt) * 100) / 100;
    }
}

/**
 * Step town mood, troubles, shop closures, and spiral departures/recovery.
 */
export function stepTownMood(town, dtSec, {
    streets = null,
    env = {},
    needs = null,
    contaminatedWater = false,
    dirtLevel = null,
    hasDrains = true,
    unemployedRatio = 0,
    emptyTills = false,
    drought = false,
    heatwave = false,
    hasFireEngine = true
} = {}) {
    if (!town) return null;
    if (!town.moodState) initTownMood(town);
    const ms = town.moodState;
    const dt = Math.max(0, Number(dtSec) || 0);
    ms.simClockSec = Math.round((ms.simClockSec + dt) * 100) / 100;

    const effNeeds = needs || {
        food: (town.food ?? 60) > 10,
        water: town.serviceState?.summary?.waterCoverage !== 0,
        roof: (town.homeless ?? 0) <= 0,
        warmth: town.lit !== false,
        work: unemployedRatio <= 0.25,
        health: !contaminatedWater,
        safety: town.reactionState?.mode !== "danger",
        school: true,
        joy: true
    };
    const effDirt = dirtLevel !== null ? dirtLevel : (town.serviceState?.dirtLevel ?? 0);

    // 1. Evaluate per-street moods
    const streetList = Array.isArray(streets) && streets.length > 0
        ? streets
        : [{ id: "main-street", needs: effNeeds, env }];
    let totalScore = 0;
    const streetMoods = {};
    let topMissing = null;
    let topWeight = -1;

    for (const s of streetList) {
        const res = evaluateStreetMood(s.needs || effNeeds, s.env || env);
        streetMoods[s.id] = res;
        totalScore += res.score;
        if (res.firstMissing && MOOD_NEED_WEIGHTS[res.firstMissing] > topWeight) {
            topWeight = MOOD_NEED_WEIGHTS[res.firstMissing];
            topMissing = res.firstMissing;
        }
    }
    ms.streetMoods = streetMoods;
    ms.firstMissing = topMissing;
    let mood = Math.round(totalScore / streetList.length);

    // 2. Progress troubles (warning -> active after 120s)
    const conditions = {
        "water-fever": !effNeeds.water || Boolean(contaminatedWater),
        "waste-rats": effDirt >= 40 && !hasDrains,
        "poverty-thieves": unemployedRatio > 0.25 || Boolean(emptyTills),
        "dry-fire": Boolean(drought || heatwave) && !hasFireEngine
    };
    let activeTroubleKey = null;
    for (const [key, def] of Object.entries(TROUBLE_DEFS)) {
        const rec = ms.troubles[key];
        advanceTrouble(rec, def, conditions[key], dt);
        if (rec.stage === "active") {
            mood -= def.moodPenalty;
            if (!activeTroubleKey) activeTroubleKey = rec.label;
        }
    }

    // Recovery measure bonuses
    if (ms.recoveryMeasures.cutCosts) mood += 8;
    if (ms.recoveryMeasures.abandonedStreets > 0) mood += Math.min(12, ms.recoveryMeasures.abandonedStreets * 6);
    if (ms.recoveryMeasures.aidRequested) mood += 10;

    ms.overallMood = clamp(Math.round(mood), 0, 100);

    // 3. The hole: families leave when mood < 35; last 10 families stay longest
    if (dt > 0 && ms.overallMood < 35 && ms.families > 0) {
        const resilience = ms.families <= LAST_FAMILIES_FLOOR ? 0.15 : 1.0;
        const ratePerSec = 0.08 * ((35 - ms.overallMood) / 25) * resilience;
        ms.leaveAccum += dt * ratePerSec;
        if (ms.leaveAccum >= 1) {
            const leave = Math.min(ms.families, Math.floor(ms.leaveAccum));
            ms.leaveAccum -= leave;
            ms.families -= leave;
            const cause = activeTroubleKey || ms.firstMissing || "low-mood";
            ms.departureCauses[cause] = (ms.departureCauses[cause] || 0) + leave;

            // Shops close as customers leave
            if (ms.families < ms.openShops * 5 && ms.openShops > 0) {
                ms.openShops -= 1;
                ms.closedShops += 1;
            }
        }
    } else if (dt > 0 && ms.overallMood >= 65 && ms.closedShops > 0 && ms.families >= (ms.openShops + 1) * 5) {
        // Reopen closed shops when town recovers
        ms.openShops += 1;
        ms.closedShops -= 1;
    }

    // Unified mood written back to populationState (TW33)
    if (town.populationState) {
        town.populationState.mood = ms.overallMood;
    }
    return ms;
}

export function stepAllTownMoods(match, dtSec, options = {}) {
    if (!match || !Array.isArray(match.neutralTowns)) return;
    for (const town of match.neutralTowns) {
        if (town) stepTownMood(town, dtSec, options);
    }
}

export function getTownMoodReport(town) {
    if (!town?.moodState) initTownMood(town);
    const ms = town.moodState;
    const activeWarnings = [];
    const activeTroubles = [];
    for (const [key, rec] of Object.entries(ms.troubles)) {
        if (rec.stage === "warning") activeWarnings.push({ key, label: rec.label, timerSec: rec.timerSec, waysOut: [...rec.waysOut] });
        if (rec.stage === "active") activeTroubles.push({ key, label: rec.label, timerSec: rec.timerSec, waysOut: [...rec.waysOut] });
    }
    return {
        overallMood: ms.overallMood,
        streetMoods: ms.streetMoods,
        firstMissing: ms.firstMissing,
        activeWarnings,
        activeTroubles,
        departureCauses: { ...ms.departureCauses },
        families: ms.families,
        openShops: ms.openShops,
        closedShops: ms.closedShops,
        recoveryMeasures: { ...ms.recoveryMeasures }
    };
}

export function serializeTownMood(town) {
    if (!town?.moodState) return null;
    return JSON.parse(JSON.stringify(town.moodState));
}

export function restoreTownMood(town, saved) {
    if (!town) return null;
    town.moodState = saved ? JSON.parse(JSON.stringify(saved)) : null;
    return town.moodState;
}
