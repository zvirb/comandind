/**
 * Pure deterministic emotion calculation rules (EM01).
 *
 * Implements docs/gameplay/unit-emotions.md using whole numbers and
 * simulation milliseconds only. No Math.random, Date.now, performance.now, or
 * Math.pow. Zero DOM, PIXI, or ECS imports so the rules stay standalone.
 */
import emotionsSchema from "../../data/schemas/emotions.schema.json";
import { validateSchema } from "../../data/schemaValidator.js";
import { DataValidationError } from "../../data/dataValidation.js";
import { hasUnitCapability } from "../../data/capabilities.js";
import {
    DEFAULT_EMOTION_RULES,
    clampEmotion,
    steadyNervePercent,
    restingPrideForRank,
    createInitialEmotionState
} from "./emotionDefaults.js";

export {
    DEFAULT_EMOTION_RULES,
    clampEmotion,
    steadyNervePercent,
    restingPrideForRank,
    createInitialEmotionState
};

function resolveRules(rules) {
    return rules && rules.bounds ? rules : DEFAULT_EMOTION_RULES;
}

/** Validate raw emotions.json content against schema and cross-field rules. */
export function validateEmotionData(data) {
    const errors = validateSchema(data, emotionsSchema).map((err) => ({ file: "emotions.json", ...err }));
    if (data?.bounds && Number.isInteger(data.bounds.min) && Number.isInteger(data.bounds.max)) {
        if (data.bounds.min >= data.bounds.max) {
            errors.push({
                file: "emotions.json",
                path: "bounds.min",
                message: `must be less than bounds.max (${data.bounds.max}), got ${data.bounds.min}`
            });
        }
    }
    if (data?.steadyNerve && Number.isInteger(data.steadyNerve.minPercent) && Number.isInteger(data.steadyNerve.maxPercent)) {
        if (data.steadyNerve.minPercent > data.steadyNerve.maxPercent) {
            errors.push({
                file: "emotions.json",
                path: "steadyNerve.minPercent",
                message: `must be at most steadyNerve.maxPercent (${data.steadyNerve.maxPercent}), got ${data.steadyNerve.minPercent}`
            });
        }
    }
    if (data?.loyalty) {
        for (const key of ["repairedDelta", "nearHqDelta", "missionWonDelta", "friendlyFireDelta", "hqLostDelta", "zeroFoodDelta"]) {
            const val = data.loyalty[key];
            if (Number.isInteger(val) && Math.abs(val) > 100) {
                errors.push({
                    file: "emotions.json",
                    path: `loyalty.${key}`,
                    message: `loyalty event delta must not exceed 100 in magnitude, got ${val}`
                });
            }
        }
    }
    return errors;
}

/** Throw DataValidationError if raw emotions.json data is invalid. */
export function assertValidEmotionData(data) {
    const errors = validateEmotionData(data);
    if (errors.length > 0) throw new DataValidationError(errors);
    return data;
}

/**
 * Panic threshold line: `650 + loyalty * 0.3` (`650` at 0, `830` at 600, `950` at 1000).
 */
export function computePanicLine(loyalty, rules = DEFAULT_EMOTION_RULES) {
    const r = resolveRules(rules);
    const clampedLoyalty = clampEmotion(loyalty, r);
    return r.thresholds.panicBase + Math.trunc((clampedLoyalty * r.thresholds.panicLoyaltyPermille) / 1000);
}

/**
 * Scale positive fear gain by strong pride (`-25%`) and steady nerve (`90..110%`).
 * Uses integer truncation only.
 */
export function scaleFearGain(rawGain, { pride = 0, nervePercent = 100 } = {}, rules = DEFAULT_EMOTION_RULES) {
    const gain = Math.trunc(Number(rawGain) || 0);
    if (gain <= 0) return 0;
    const r = resolveRules(rules);
    const strongPride = Math.trunc(Number(pride) || 0) >= r.thresholds.strongFeeling;
    const afterPride = strongPride
        ? Math.trunc((gain * r.step.strongPrideFearGrowthPercent) / 100)
        : gain;
    const nerve = Math.max(1, Math.trunc(Number(nervePercent) || 100));
    return Math.trunc((afterPride * 100) / nerve);
}

function accumulateEventDelta(event, rules, totals) {
    if (!event || typeof event !== "object") return;
    const ev = rules.events;
    switch (event.type) {
    case "hit": {
        const damage = Math.max(0, Math.trunc(Number(event.damage) || 0));
        const maxHealth = Math.max(0, Math.trunc(Number(event.maxHealth) || 0));
        if (damage > 0 && maxHealth > 0) {
            totals.fearPos += Math.trunc((ev.hitFearAtFullHealth * damage) / maxHealth);
        }
        break;
    }
    case "friend_died":
        totals.fearPos += ev.friendDiesFear;
        totals.anger += ev.friendDiesAnger;
        break;
    case "friend_panicked":
        totals.fearPos += ev.friendPanicsFear;
        break;
    case "own_kill":
        totals.pride += ev.ownKillPride;
        totals.fearNeg += ev.ownKillFearDelta;
        break;
    case "rank_gained": {
        const ranks = Math.max(1, Math.trunc(Number(event.ranks ?? 1) || 1));
        totals.rank += ranks;
        totals.loyalty += ev.rankLoyaltyGain * ranks;
        totals.pride += ev.rankRestingPrideGain * ranks;
        break;
    }
    case "repaired":
        totals.loyalty += rules.loyalty?.repairedDelta ?? 25;
        break;
    case "near_hq":
        totals.loyalty += rules.loyalty?.nearHqDelta ?? 10;
        break;
    case "mission_won":
        totals.loyalty += rules.loyalty?.missionWonDelta ?? 60;
        break;
    case "friendly_fire":
        totals.loyalty += rules.loyalty?.friendlyFireDelta ?? -40;
        break;
    case "hq_lost":
        totals.loyalty += rules.loyalty?.hqLostDelta ?? -80;
        break;
    case "zero_food":
        totals.loyalty += rules.loyalty?.zeroFoodDelta ?? -15;
        break;
    case "loyalty":
        totals.loyalty += Math.trunc(Number(event.delta) || 0);
        break;
    case "anger":
        totals.anger += Math.trunc(Number(event.delta) || 0);
        break;
    case "pride":
        totals.pride += Math.trunc(Number(event.delta) || 0);
        break;
    case "fear": {
        const delta = Math.trunc(Number(event.delta) || 0);
        if (delta > 0) totals.fearPos += delta;
        else totals.fearNeg += delta;
        break;
    }
    default:
        break;
    }
}

/**
 * Apply a batch of emotion events to `state` deterministically.
 *
 * All raw channel deltas are summed first, positive fear is scaled once against
 * the pre-batch `pride` and `nervePercent`, and clamping happens once at the
 * end. Any permutation of `events` therefore yields the exact same result.
 */
export function applyEmotionEvents(state, events = [], rules = DEFAULT_EMOTION_RULES) {
    const r = resolveRules(rules);
    const list = Array.isArray(events) ? events : [];
    const totals = { fearPos: 0, fearNeg: 0, anger: 0, pride: 0, loyalty: 0, rank: 0 };
    for (let i = 0; i < list.length; i++) {
        accumulateEventDelta(list[i], r, totals);
    }

    const scaledFearPos = scaleFearGain(totals.fearPos, state, r);
    const baseRank = Math.max(0, Math.trunc(Number(state.rank) || 0));
    return {
        fear: clampEmotion(Math.trunc(Number(state.fear) || 0) + scaledFearPos + totals.fearNeg, r),
        anger: clampEmotion(Math.trunc(Number(state.anger) || 0) + totals.anger, r),
        pride: clampEmotion(Math.trunc(Number(state.pride) || 0) + totals.pride, r),
        loyalty: clampEmotion(Math.trunc(Number(state.loyalty) || 0) + totals.loyalty, r),
        rank: baseRank + totals.rank,
        nervePercent: Math.max(1, Math.trunc(Number(state.nervePercent) || 100))
    };
}

/**
 * Advance one unit's emotion state by one 0.5 s emotion step (outnumbered
 * pressure, calm-friend relief, fear/anger fading, pride moving to rest).
 */
export function stepEmotionState(state, context = {}, rules = DEFAULT_EMOTION_RULES) {
    const r = resolveRules(rules);
    const baseRank = Math.max(0, Math.trunc(Number(state.rank) || 0));
    const current = {
        fear: clampEmotion(state.fear, r),
        anger: clampEmotion(state.anger, r),
        pride: clampEmotion(state.pride, r),
        loyalty: clampEmotion(state.loyalty, r),
        rank: baseRank,
        nervePercent: Math.max(1, Math.trunc(Number(state.nervePercent) || 100))
    };

    if (context.inTransport && r.eligibility.pauseInTransport) {
        return current;
    }

    const enemyHealth = Math.max(0, Math.trunc(Number(context.enemyHealth) || 0));
    const friendHealth = Math.max(0, Math.trunc(Number(context.friendHealth) || 0));
    const enemiesNear = Boolean(context.enemiesNear) || enemyHealth > 0;
    const totalHealth = enemyHealth + friendHealth;

    let outnumberedFear = 0;
    if (enemyHealth > friendHealth && totalHealth > 0) {
        const rawOutnumbered = Math.trunc((r.step.outnumberedMaxFear * (enemyHealth - friendHealth)) / totalHealth);
        outnumberedFear = scaleFearGain(rawOutnumbered, current, r);
    }

    const calmFriends = Math.min(r.step.calmFriendsMaxCount, Math.max(0, Math.trunc(Number(context.calmFriends) || 0)));
    const reliefPerFriend = enemiesNear ? r.step.calmFriendFearReliefEnemyNear : r.step.calmFriendFearRelief;
    const calmRelief = calmFriends * reliefPerFriend;
    const fearFade = enemiesNear ? r.step.fearFadeEnemyNear : r.step.fearFadeClear;

    const restPride = restingPrideForRank(current.rank, r);
    let nextPride = current.pride;
    if (nextPride > restPride) {
        nextPride = Math.max(restPride, nextPride - r.step.prideToRestStep);
    } else if (nextPride < restPride) {
        nextPride = Math.min(restPride, nextPride + r.step.prideToRestStep);
    }

    return {
        fear: clampEmotion(current.fear + outnumberedFear - calmRelief - fearFade, r),
        anger: clampEmotion(current.anger - r.step.angerFade, r),
        pride: clampEmotion(nextPride, r),
        loyalty: current.loyalty,
        rank: current.rank,
        nervePercent: current.nervePercent
    };
}

function clampDelta(value, limit) {
    const n = Math.trunc(Number(value) || 0);
    if (n < -limit) return -limit;
    if (n > limit) return limit;
    return n;
}

/**
 * Combined damage and rate-of-fire modifiers from feelings and veterancy rank.
 * Capped strictly at `±maxModifierPercent` (`±25%`).
 */
export function getCombatEmotionModifiers(state, { rankDamagePercent = 0, rankRofPercent = 0, rules = DEFAULT_EMOTION_RULES } = {}) {
    const r = resolveRules(rules);
    const mod = r.combatModifiers;
    const fear = clampEmotion(state?.fear ?? 0, r);
    const anger = clampEmotion(state?.anger ?? 0, r);
    const pride = clampEmotion(state?.pride ?? 0, r);

    const rawRof = Math.trunc(Number(rankRofPercent) || 0)
        + (fear >= r.thresholds.shakenFear ? mod.shakenRofDeltaPercent : 0)
        + (anger >= r.thresholds.strongFeeling ? mod.strongAngerRofDeltaPercent : 0);
    const rawDamage = Math.trunc(Number(rankDamagePercent) || 0)
        + (pride >= r.thresholds.strongFeeling ? mod.strongPrideDamageDeltaPercent : 0);

    const rofDeltaPercent = clampDelta(rawRof, mod.maxModifierPercent);
    const damageDeltaPercent = clampDelta(rawDamage, mod.maxModifierPercent);
    return {
        damageDeltaPercent,
        rofDeltaPercent,
        damagePermille: 1000 + damageDeltaPercent * 10,
        rofPermille: 1000 + rofDeltaPercent * 10
    };
}

/** Apply an integer permille modifier (`750..1250`) to a positive integer stat. */
export function applyCombatModifierPermille(baseStat, permille) {
    const base = Math.trunc(Number(baseStat) || 0);
    if (base <= 0) return 0;
    const scale = Math.max(0, Math.trunc(Number(permille) || 1000));
    return Math.max(1, Math.trunc((base * scale + 500) / 1000));
}

function readEligibilitySubject(unitDefOrEntity) {
    if (!unitDefOrEntity || typeof unitDefOrEntity !== "object") return null;
    if (typeof unitDefOrEntity.getComponent === "function") {
        const unit = unitDefOrEntity.getComponent("UnitComponent");
        if (!unit) return null;
        const mine = unitDefOrEntity.getComponent("MobileMineComponent");
        return {
            id: unit.unitType,
            class: unit.unitClass,
            capabilities: unit.capabilities,
            isBuilding: false,
            isAnimal: Boolean(unitDefOrEntity.getComponent("AnimalComponent")),
            isUnpackedRig: Boolean(mine?.unpacked)
        };
    }
    return {
        id: unitDefOrEntity.id ?? unitDefOrEntity.unitType ?? "",
        class: unitDefOrEntity.class ?? unitDefOrEntity.unitClass ?? "",
        capabilities: unitDefOrEntity.capabilities,
        isBuilding: Boolean(unitDefOrEntity.isBuilding || unitDefOrEntity.buildingType),
        isAnimal: Boolean(unitDefOrEntity.isAnimal),
        isUnpackedRig: Boolean(unitDefOrEntity.unpacked)
    };
}

/** Whether a unit definition or ECS entity experiences emotions (section 4). */
export function doesUnitFeel(unitDefOrEntity, rules = DEFAULT_EMOTION_RULES) {
    const subject = readEligibilitySubject(unitDefOrEntity);
    if (!subject || subject.isBuilding || subject.isAnimal) return false;
    const r = resolveRules(rules);
    if (r.eligibility.excludeUnpackedRigs && subject.isUnpackedRig) return false;
    if (r.eligibility.excludedUnitIds.includes(subject.id)) return false;
    return r.eligibility.classes.includes(subject.class);
}

/** Whether a feeling unit can enter panic (commandos and heroes never panic). */
export function canUnitPanic(unitDefOrEntity, rules = DEFAULT_EMOTION_RULES) {
    if (!doesUnitFeel(unitDefOrEntity, rules)) return false;
    const subject = readEligibilitySubject(unitDefOrEntity);
    const r = resolveRules(rules);
    if (r.eligibility.neverPanicUnitIds.includes(subject.id)) return false;
    for (const cap of r.eligibility.neverPanicCapabilities) {
        if (Array.isArray(subject.capabilities) && subject.capabilities.includes(cap)) return false;
        if (hasUnitCapability(subject, cap)) return false;
    }
    return true;
}

/** Export a unit's persistent loyalty and veterancy rank for campaign carryover (CM01 / EM05). */
export function exportUnitLoyaltyState(entity) {
    const unit = entity?.getComponent?.("UnitComponent");
    const em = entity?.getComponent?.("EmotionComponent");
    if (!em) return null;
    return {
        unitType: unit?.unitType ?? null,
        rank: Math.max(0, Math.trunc(Number(em.rank) || 0)),
        loyalty: clampEmotion(em.loyalty)
    };
}

/** Restore a veteran unit's saved loyalty and rank into its EmotionComponent (CM01 / EM05). */
export function restoreUnitLoyaltyState(entity, saved, rules = DEFAULT_EMOTION_RULES) {
    const em = entity?.getComponent?.("EmotionComponent");
    if (!em || !saved || typeof saved !== "object") return false;
    if (saved.loyalty !== undefined) {
        em.loyalty = clampEmotion(saved.loyalty, rules);
    }
    if (saved.rank !== undefined) {
        em.rank = Math.max(0, Math.trunc(Number(saved.rank) || 0));
    }
    return true;
}
