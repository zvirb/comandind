/**
 * Schema-free emotion defaults and initialization math shared by ECS components
 * and pure Node ESM runners (no JSON schema imports).
 */

export const DEFAULT_EMOTION_RULES = Object.freeze({
    stepMs: 500,
    bounds: Object.freeze({ min: 0, max: 1000 }),
    defaults: Object.freeze({
        fear: 0,
        anger: 0,
        restingPride: 200,
        startingLoyalty: 600
    }),
    thresholds: Object.freeze({
        shakenFear: 400,
        strongFeeling: 600,
        strongLoyalty: 900,
        panicBase: 650,
        panicLoyaltyPermille: 300
    }),
    steadyNerve: Object.freeze({
        minPercent: 90,
        maxPercent: 110
    }),
    panic: Object.freeze({
        maxDurationMs: 8000,
        recoveryFear: 450,
        cooldownMs: 20000,
        coverSearchTiles: 12,
        calmFriendGroupCount: 4
    }),
    events: Object.freeze({
        hitFearAtFullHealth: 900,
        friendDiesRadiusTiles: 6,
        friendDiesFear: 50,
        friendDiesAnger: 90,
        friendPanicsRadiusTiles: 4,
        friendPanicsFear: 20,
        ownKillPride: 120,
        ownKillFearDelta: -80,
        rankLoyaltyGain: 20,
        rankRestingPrideGain: 40
    }),
    step: Object.freeze({
        outnumberedRadiusTiles: 7,
        outnumberedMaxFear: 45,
        calmFriendsRadiusTiles: 6,
        calmFriendsMaxCount: 4,
        calmFriendFearRelief: 12,
        calmFriendFearReliefEnemyNear: 6,
        enemyNearRadiusTiles: 7,
        fearFadeClear: 30,
        fearFadeEnemyNear: 10,
        angerFade: 20,
        prideToRestStep: 6,
        strongPrideFearGrowthPercent: 75
    }),
    combatModifiers: Object.freeze({
        shakenRofDeltaPercent: -15,
        strongAngerRofDeltaPercent: 15,
        strongPrideDamageDeltaPercent: 10,
        maxModifierPercent: 25
    }),
    eligibility: Object.freeze({
        classes: Object.freeze(["infantry", "vehicle", "air", "naval"]),
        neverPanicCapabilities: Object.freeze(["commando", "hero"]),
        neverPanicUnitIds: Object.freeze(["commando"]),
        excludedUnitIds: Object.freeze(["landmine", "sea-mine"]),
        pauseInTransport: true,
        excludeUnpackedRigs: true
    }),
    loyalty: Object.freeze({
        repairedDelta: 25,
        nearHqRadiusTiles: 8,
        nearHqIntervalMs: 10000,
        nearHqDelta: 10,
        missionWonDelta: 60,
        friendlyFireDelta: -40,
        hqLostDelta: -80,
        zeroFoodIntervalMs: 10000,
        zeroFoodDelta: -15
    })
});

function resolveRules(rules) {
    return rules && rules.bounds ? rules : DEFAULT_EMOTION_RULES;
}

/** Clamp an integer emotion value to `[rules.bounds.min, rules.bounds.max]` (`0..1000`). */
export function clampEmotion(value, rules = DEFAULT_EMOTION_RULES) {
    const { min, max } = resolveRules(rules).bounds;
    const n = Math.trunc(Number(value) || 0);
    if (n < min) return min;
    if (n > max) return max;
    return n;
}

/** Deterministic steady nerve percentage (`90..110`) derived from unit id. */
export function steadyNervePercent(unitId, rules = DEFAULT_EMOTION_RULES) {
    const { minPercent, maxPercent } = resolveRules(rules).steadyNerve;
    const span = maxPercent - minPercent + 1;
    const hash = Math.imul(Math.trunc(Number(unitId) || 0), 2654435761) >>> 0;
    return minPercent + (hash % span);
}

/** Resting pride value for a veterancy rank (`0..4+`). */
export function restingPrideForRank(rank = 0, rules = DEFAULT_EMOTION_RULES) {
    const r = resolveRules(rules);
    const cleanRank = Math.max(0, Math.trunc(Number(rank) || 0));
    return clampEmotion(r.defaults.restingPride + cleanRank * r.events.rankRestingPrideGain, r);
}

/** Build the starting whole-number emotion state for a unit. */
export function createInitialEmotionState({ unitId = 1, rank = 0, rules = DEFAULT_EMOTION_RULES } = {}) {
    const r = resolveRules(rules);
    const cleanRank = Math.max(0, Math.trunc(Number(rank) || 0));
    return {
        fear: clampEmotion(r.defaults.fear, r),
        anger: clampEmotion(r.defaults.anger, r),
        pride: restingPrideForRank(cleanRank, r),
        loyalty: clampEmotion(r.defaults.startingLoyalty + cleanRank * r.events.rankLoyaltyGain, r),
        rank: cleanRank,
        nervePercent: steadyNervePercent(unitId, r)
    };
}
