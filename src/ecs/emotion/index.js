export {
    DEFAULT_EMOTION_RULES,
    validateEmotionData,
    assertValidEmotionData,
    clampEmotion,
    steadyNervePercent,
    restingPrideForRank,
    createInitialEmotionState,
    computePanicLine,
    scaleFearGain,
    applyEmotionEvents,
    stepEmotionState,
    getCombatEmotionModifiers,
    applyCombatModifierPermille,
    doesUnitFeel,
    canUnitPanic
} from "./emotionRules.js";
