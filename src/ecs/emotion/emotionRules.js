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
import {
    DEFAULT_EMOTION_RULES,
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
    canUnitPanic,
    isCouncilTentBuildingType,
    exportUnitLoyaltyState,
    restoreUnitLoyaltyState
} from "./emotionDefaults.js";

export {
    DEFAULT_EMOTION_RULES,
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
    canUnitPanic,
    isCouncilTentBuildingType,
    exportUnitLoyaltyState,
    restoreUnitLoyaltyState
};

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
