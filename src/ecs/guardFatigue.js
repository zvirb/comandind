/**
 * Deterministic guard tiredness, post rotation, wake-up, false-alarm shots,
 * watch-circle UI indicators, and AI day-rest helpers (U20).
 *
 * Separate from the four emotions (`EM02`): feelings never change sight,
 * whereas tiredness reduces watch distance (including against hidden units)
 * and delays the first shot until the unit rests or wakes under fire.
 *
 * Pure module: integer arithmetic only (no Math.random, Date.now, or bare JSON
 * imports) so matches, saves, replays, and multiplayer stay in lockstep.
 */

import { DAY_NIGHT_DEFAULTS, MUZZLE_REVEAL_MS } from "../game/dayNight.js";
import { DEFAULT_VETERANCY_RULES } from "./combat/veterancy.js";

const NIGHT_MS = DAY_NIGHT_DEFAULTS.nightMinutes * 60 * 1000; // 360,000 ms (6 min)
const MILLI_SCALE = 1000;

export const GUARD_FATIGUE_RULES = Object.freeze({
    minTiredness: 0,
    maxTiredness: 1000,
    maxRank: DEFAULT_VETERANCY_RULES.maxRank, // 5 (ranks 0..5)
    nightLengthMs: NIGHT_MS,
    // Fatigue accumulated in `nightLengthMs` (in tiredness points 0..1000):
    gainPerNightGuard: 1000,
    gainPerNightCombat: 1500,
    gainPerDayGuard: 250,
    // Fatigue recovered in `nightLengthMs` while resting:
    recoverPerBaseRest: 2000,
    townRestMultiplier: 2, // Friendly town beds rest 2x faster (aligned with GM13)
    // Auto-rotation at posts with >= 3 guards halves watch fatigue gain:
    minGuardsToRotate: 3,
    postRadiusTiles: 4,
    // Rank scaling at tiredness = 1000:
    recruitMaxSightLossPermille: 400, // drops to 60% (600 permille)
    veteranMaxSightLossPermille: 100, // drops to 90% (900 permille)
    recruitMaxFirstShotDelayMs: 1500, // +1.5 s at full tiredness for rank 0
    // Attack wake-up:
    wakeAfterAttackMs: 3000,
    // False alarms (tired recruits only):
    falseAlarmMinTiredness: 600,
    falseAlarmCooldownMs: 15000,
    falseAlarmChancePermillePerSec: 120,
    falseAlarmRevealMs: MUZZLE_REVEAL_MS,
    // UI & AI thresholds:
    veryTiredThreshold: 700,
    aiRestStartTiredness: 300,
    aiRestStopTiredness: 50
});

const EXCLUDED_UNIT_CLASSES = Object.freeze(new Set(["building", "wall", "mine", "animal", "wreck", "rubble"]));

function clampInt(value, min, max) {
    const n = Math.trunc(Number(value) || 0);
    if (n < min) return min;
    if (n > max) return max;
    return n === 0 ? 0 : n;
}

/** Whether a unit carries tiredness (soldiers and vehicle crews). */
export function isFatigueEligible(unit = {}) {
    if (!unit || typeof unit !== "object") return false;
    if (unit.unmanned || unit.inTransport) return false;
    const cls = String(unit.unitClass || unit.class || "infantry").toLowerCase();
    if (EXCLUDED_UNIT_CLASSES.has(cls)) return false;
    return cls === "infantry" || cls === "vehicle" || cls === "air" || cls === "naval" || Boolean(unit.hasCrew);
}

/** Create a deterministic guard-fatigue state object (all integers/booleans). */
export function createGuardFatigueState({
    id = 1,
    rank = 0,
    unitClass = "infantry",
    hasCrew = true,
    unmanned = false,
    x = 0,
    y = 0,
    tiredness = 0,
    rules = GUARD_FATIGUE_RULES
} = {}) {
    const r = rules || GUARD_FATIGUE_RULES;
    return {
        id: Math.max(0, Math.trunc(Number(id) || 0)),
        rank: clampInt(rank, 0, r.maxRank),
        unitClass: String(unitClass || "infantry"),
        hasCrew: Boolean(hasCrew),
        unmanned: Boolean(unmanned),
        x: Number(x) || 0,
        y: Number(y) || 0,
        tiredness: clampInt(tiredness, r.minTiredness, r.maxTiredness),
        remainderMilli: 0,
        attackedAtMs: null,
        wakeAtMs: null,
        wideAwake: false,
        rotating: false,
        lastFalseAlarmMs: null,
        falseAlarmCount: 0
    };
}

/**
 * Maximum sight loss in permille at full tiredness (1000) for a given rank.
 * - rank 0 (recruit): 400 (drops to 60% sight)
 * - rank maxRank (veteran): 100 (drops to 90% sight)
 */
export function maxSightLossPermille(rank = 0, rules = GUARD_FATIGUE_RULES) {
    const r = rules || GUARD_FATIGUE_RULES;
    const clampedRank = clampInt(rank, 0, r.maxRank);
    const span = r.recruitMaxSightLossPermille - r.veteranMaxSightLossPermille;
    return r.recruitMaxSightLossPermille - Math.trunc((clampedRank * span) / r.maxRank);
}

/** Effective tiredness (`0` when wide awake after being attacked). */
export function effectiveTiredness(state, rules = GUARD_FATIGUE_RULES) {
    if (!state || state.wideAwake) return 0;
    const r = rules || GUARD_FATIGUE_RULES;
    return clampInt(state.tiredness, r.minTiredness, r.maxTiredness);
}

/** Sight multiplier in permille (`600..1000`) from guard tiredness and rank. */
export function getGuardSightPermille(state, rules = GUARD_FATIGUE_RULES) {
    const r = rules || GUARD_FATIGUE_RULES;
    const t = effectiveTiredness(state, r);
    if (t <= 0) return 1000;
    const maxLoss = maxSightLossPermille(state.rank, r);
    const loss = Math.trunc((t * maxLoss) / r.maxTiredness);
    return Math.max(0, 1000 - loss);
}

/** Detection distance multiplier against hidden/stealthed enemies (`600..1000`). */
export function getHiddenSightPermille(state, rules = GUARD_FATIGUE_RULES) {
    return getGuardSightPermille(state, rules);
}

/** Additional delay in ms before the first shot (`0..1500` ms). */
export function getFirstShotDelayMs(state, rules = GUARD_FATIGUE_RULES) {
    const r = rules || GUARD_FATIGUE_RULES;
    const t = effectiveTiredness(state, r);
    if (t <= 0) return 0;
    const maxLoss = maxSightLossPermille(state.rank, r);
    const denom = r.maxTiredness * r.recruitMaxSightLossPermille;
    return Math.trunc((r.recruitMaxFirstShotDelayMs * t * maxLoss) / denom);
}

/** Record that a guard was attacked; wakes it wide awake 3 seconds later. */
export function markGuardAttacked(state, simTimeMs = 0, rules = GUARD_FATIGUE_RULES) {
    const r = rules || GUARD_FATIGUE_RULES;
    const now = Math.max(0, Math.trunc(Number(simTimeMs) || 0));
    state.attackedAtMs = now;
    state.wakeAtMs = now + r.wakeAfterAttackMs;
    return state;
}

/**
 * Deterministic LCG step returning `{ nextSeed, value }` where `value` is in
 * `[0, 999]` (permille). Never uses `Math.random()`.
 */
export function nextDeterministicPermille(seed) {
    const s = (Math.imul(Math.trunc(Number(seed) || 0), 1664525) + 1013904223) >>> 0;
    return { nextSeed: s, value: s % 1000 };
}

/**
 * Advance a single guard's tiredness over `dtMs` using exact integer milli-points.
 * Updates wake-up state when attacked >= `wakeAfterAttackMs` ago.
 */
export function stepGuardFatigue(state, dtMs, {
    simTimeMs = 0,
    isNight = false,
    onGuard = true,
    inCombat = false,
    restingAtBase = false,
    restingInTown = false,
    guardsAtPost = 1,
    rules = GUARD_FATIGUE_RULES
} = {}) {
    const r = rules || GUARD_FATIGUE_RULES;
    const dt = Math.max(0, Math.trunc(Number(dtMs) || 0));
    const endTimeMs = Math.max(0, Math.trunc(Number(simTimeMs) || 0)) + dt;

    if (!isFatigueEligible(state)) {
        state.rotating = false;
        return state;
    }

    // Check wake-up timer triggered by taking fire.
    if (state.wakeAtMs !== null && endTimeMs >= state.wakeAtMs) {
        state.tiredness = 0;
        state.remainderMilli = 0;
        state.attackedAtMs = null;
        state.wakeAtMs = null;
        state.wideAwake = true;
        state.rotating = false;
        return state;
    }

    if (dt === 0) return state;

    const canRotate = onGuard && !inCombat && !restingAtBase && !restingInTown
        && Math.trunc(Number(guardsAtPost) || 1) >= r.minGuardsToRotate;
    state.rotating = canRotate;

    let ratePerNight = 0;
    if (restingInTown) {
        ratePerNight = -(r.recoverPerBaseRest * r.townRestMultiplier);
    } else if (restingAtBase) {
        ratePerNight = -r.recoverPerBaseRest;
    } else if (inCombat) {
        state.wideAwake = false;
        ratePerNight = r.gainPerNightCombat;
    } else if (onGuard) {
        state.wideAwake = false;
        ratePerNight = isNight ? r.gainPerNightGuard : r.gainPerDayGuard;
        if (canRotate) {
            ratePerNight = Math.trunc(ratePerNight / 2);
        }
    }

    if (ratePerNight === 0) return state;

    const totalMilli = state.remainderMilli + Math.trunc((ratePerNight * dt * MILLI_SCALE) / r.nightLengthMs);
    const whole = Math.trunc(totalMilli / MILLI_SCALE);
    const rem = totalMilli - whole * MILLI_SCALE;

    const nextTiredness = clampInt(state.tiredness + whole, r.minTiredness, r.maxTiredness);
    state.tiredness = nextTiredness;
    if (nextTiredness === r.minTiredness && whole < 0) {
        state.remainderMilli = 0;
    } else if (nextTiredness === r.maxTiredness && whole > 0) {
        state.remainderMilli = 0;
    } else {
        state.remainderMilli = rem;
    }

    return state;
}

/**
 * Count how many eligible guards share each unit's post (within `postRadiusTiles`).
 * Returns a Map keyed by unit `id`.
 */
export function countGuardsByPost(units = [], postRadiusTiles = GUARD_FATIGUE_RULES.postRadiusTiles) {
    const counts = new Map();
    const radiusSq = postRadiusTiles * postRadiusTiles;
    const eligible = units.filter((u) => isFatigueEligible(u) && !u.restingAtBase && !u.restingInTown && !u.inCombat);

    for (let i = 0; i < eligible.length; i++) {
        const a = eligible[i];
        let count = 0;
        for (let j = 0; j < eligible.length; j++) {
            const b = eligible[j];
            const dx = (a.x || 0) - (b.x || 0);
            const dy = (a.y || 0) - (b.y || 0);
            if (dx * dx + dy * dy <= radiusSq) count++;
        }
        counts.set(a.id, count);
    }
    return counts;
}

/**
 * Step a group of guards deterministically (sorted by `id`) with automatic
 * post-rotation detection (`>= 3` guards at one post halves fatigue gain).
 */
export function stepGuardGroup(units = [], dtMs, context = {}, rules = GUARD_FATIGUE_RULES) {
    const r = rules || GUARD_FATIGUE_RULES;
    const ordered = [...units].sort((a, b) => a.id - b.id);
    const postCounts = countGuardsByPost(ordered, r.postRadiusTiles);
    for (let i = 0; i < ordered.length; i++) {
        const unit = ordered[i];
        stepGuardFatigue(unit, dtMs, {
            ...context,
            guardsAtPost: postCounts.get(unit.id) ?? 1,
            rules: r
        });
    }
    return ordered;
}

/**
 * Possibly trigger a deterministic false-alarm shot by a tired recruit.
 * Ranked units (`rank >= 1`) never fire at nothing.
 */
export function maybeFireFalseAlarm(state, {
    seed = 1,
    simTimeMs = 0,
    dtMs = 1000,
    isNight = true,
    onGuard = true,
    rules = GUARD_FATIGUE_RULES
} = {}) {
    const r = rules || GUARD_FATIGUE_RULES;
    if (!isFatigueEligible(state) || state.rank >= 1 || !isNight || !onGuard || state.wideAwake) {
        return { fired: false, seed: (Math.trunc(Number(seed) || 0)) >>> 0 };
    }
    const t = effectiveTiredness(state, r);
    if (t < r.falseAlarmMinTiredness) {
        return { fired: false, seed: (Math.trunc(Number(seed) || 0)) >>> 0 };
    }
    const now = Math.max(0, Math.trunc(Number(simTimeMs) || 0));
    if (state.lastFalseAlarmMs !== null && now - state.lastFalseAlarmMs < r.falseAlarmCooldownMs) {
        return { fired: false, seed: (Math.trunc(Number(seed) || 0)) >>> 0 };
    }

    const roll = nextDeterministicPermille(seed);
    const dt = Math.max(0, Math.trunc(Number(dtMs) || 0));
    const scalePermille = Math.trunc(((t - r.falseAlarmMinTiredness + 100) * 1000) / (r.maxTiredness - r.falseAlarmMinTiredness + 100));
    const threshold = Math.min(999, Math.trunc((r.falseAlarmChancePermillePerSec * dt * scalePermille) / 1000000));

    if (roll.value >= threshold) {
        return { fired: false, seed: roll.nextSeed };
    }

    const angleRoll = nextDeterministicPermille(roll.nextSeed);
    state.lastFalseAlarmMs = now;
    state.falseAlarmCount = (state.falseAlarmCount || 0) + 1;

    return {
        fired: true,
        seed: angleRoll.nextSeed,
        unitId: state.id,
        angleDeg: Math.trunc((angleRoll.value * 360) / 1000),
        revealMs: r.falseAlarmRevealMs
    };
}

/** Scaled radius of the watch circle drawn for a selected guard. */
export function watchCircleRadius(baseSightTiles, state, rules = GUARD_FATIGUE_RULES) {
    const base = Math.max(0, Number(baseSightTiles) || 0);
    return (base * getGuardSightPermille(state, rules)) / 1000;
}

/** Whether to show the small "very tired" mark on the unit. */
export function isVeryTired(state, rules = GUARD_FATIGUE_RULES) {
    const r = rules || GUARD_FATIGUE_RULES;
    return effectiveTiredness(state, r) >= r.veryTiredThreshold;
}

/** Read-only UI snapshot for a selected guard. */
export function getGuardFatigueIndicator(state, baseSightTiles = 6, rules = GUARD_FATIGUE_RULES) {
    const r = rules || GUARD_FATIGUE_RULES;
    return {
        tiredness: effectiveTiredness(state, r),
        sightPermille: getGuardSightPermille(state, r),
        hiddenSightPermille: getHiddenSightPermille(state, r),
        watchRadiusTiles: watchCircleRadius(baseSightTiles, state, r),
        firstShotDelayMs: getFirstShotDelayMs(state, r),
        showVeryTiredMark: isVeryTired(state, r),
        wideAwake: Boolean(state?.wideAwake),
        rotating: Boolean(state?.rotating)
    };
}

/** Computer-player policy: rest tired troops by day when not in combat. */
export function shouldAiRestUnit(state, {
    isDay = true,
    inCombat = false,
    currentlyResting = false,
    rules = GUARD_FATIGUE_RULES
} = {}) {
    const r = rules || GUARD_FATIGUE_RULES;
    if (!isDay || inCombat || !isFatigueEligible(state)) return false;
    const t = effectiveTiredness(state, r);
    if (currentlyResting) return t > r.aiRestStopTiredness;
    return t >= r.aiRestStartTiredness;
}

/** Serialize a guard-fatigue state to a plain JSON-safe integer object. */
export function serializeGuardFatigue(state) {
    return {
        id: Math.max(0, Math.trunc(Number(state?.id) || 0)),
        rank: clampInt(state?.rank, 0, GUARD_FATIGUE_RULES.maxRank),
        unitClass: String(state?.unitClass || "infantry"),
        hasCrew: Boolean(state?.hasCrew ?? true),
        unmanned: Boolean(state?.unmanned),
        x: Number(state?.x) || 0,
        y: Number(state?.y) || 0,
        tiredness: clampInt(state?.tiredness, GUARD_FATIGUE_RULES.minTiredness, GUARD_FATIGUE_RULES.maxTiredness),
        remainderMilli: Math.trunc(Number(state?.remainderMilli) || 0),
        attackedAtMs: state?.attackedAtMs === null || state?.attackedAtMs === undefined ? null : Math.trunc(Number(state.attackedAtMs)),
        wakeAtMs: state?.wakeAtMs === null || state?.wakeAtMs === undefined ? null : Math.trunc(Number(state.wakeAtMs)),
        wideAwake: Boolean(state?.wideAwake),
        rotating: Boolean(state?.rotating),
        lastFalseAlarmMs: state?.lastFalseAlarmMs === null || state?.lastFalseAlarmMs === undefined ? null : Math.trunc(Number(state.lastFalseAlarmMs)),
        falseAlarmCount: Math.max(0, Math.trunc(Number(state?.falseAlarmCount) || 0))
    };
}

/** Restore a guard-fatigue state from serialized save data. */
export function deserializeGuardFatigue(data, rules = GUARD_FATIGUE_RULES) {
    const r = rules || GUARD_FATIGUE_RULES;
    const state = createGuardFatigueState({
        id: data?.id,
        rank: data?.rank,
        unitClass: data?.unitClass,
        hasCrew: data?.hasCrew ?? true,
        unmanned: data?.unmanned,
        x: data?.x,
        y: data?.y,
        tiredness: data?.tiredness,
        rules: r
    });
    state.remainderMilli = Math.trunc(Number(data?.remainderMilli) || 0);
    state.attackedAtMs = data?.attackedAtMs === null || data?.attackedAtMs === undefined ? null : Math.trunc(Number(data.attackedAtMs));
    state.wakeAtMs = data?.wakeAtMs === null || data?.wakeAtMs === undefined ? null : Math.trunc(Number(data.wakeAtMs));
    state.wideAwake = Boolean(data?.wideAwake);
    state.rotating = Boolean(data?.rotating);
    state.lastFalseAlarmMs = data?.lastFalseAlarmMs === null || data?.lastFalseAlarmMs === undefined ? null : Math.trunc(Number(data.lastFalseAlarmMs));
    state.falseAlarmCount = Math.max(0, Math.trunc(Number(data?.falseAlarmCount) || 0));
    return state;
}

/** Deterministic FNV-1a hash for `hashSimState` and replay checks. */
export function hashGuardFatigue(states = []) {
    const ordered = [...states].sort((a, b) => (a.id || 0) - (b.id || 0));
    const payload = JSON.stringify(ordered.map(serializeGuardFatigue));
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}
