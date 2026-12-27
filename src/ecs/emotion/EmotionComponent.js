import { Component } from "../Component.js";
import { DEFAULT_EMOTION_RULES, createInitialEmotionState } from "./emotionDefaults.js";

/**
 * Per-unit emotion state (EM02). All fields are plain integers or JSON-safe
 * values so SaveLoad, replays, and hashSimState stay deterministic.
 */
export class EmotionComponent extends Component {
    constructor({ unitId = 1, rank = 0, simTimeMs = 0, rules = DEFAULT_EMOTION_RULES } = {}) {
        super();
        this.reset({ unitId, rank, simTimeMs, rules });
    }

    /** Reset to fresh starting feelings (called on construction and pool reuse). */
    reset({ unitId = 1, rank = 0, simTimeMs = 0, rules = DEFAULT_EMOTION_RULES } = {}) {
        const r = rules && rules.bounds ? rules : DEFAULT_EMOTION_RULES;
        const initial = createInitialEmotionState({ unitId, rank, rules: r });
        const stepMs = r.stepMs ?? 500;
        this.fear = initial.fear;
        this.anger = initial.anger;
        this.pride = initial.pride;
        this.loyalty = initial.loyalty;
        this.rank = initial.rank;
        this.nervePercent = initial.nervePercent;
        this.nextThinkTimeMs = Math.trunc(Number(simTimeMs) || 0) + ((Math.max(0, Math.trunc(Number(unitId) || 0)) * 73) % stepMs);
        this.panickingUntilMs = 0;
        this.panicCooldownUntilMs = 0;
        this.cornered = false;
        this.coverTarget = null;
        this.savedOrder = null;
        this.inTransport = false;
        this.repairLoyaltyEligible = false;
        this.repairLoyaltyAwarded = false;
        this.nextHqLoyaltyTimeMs = Math.trunc(Number(simTimeMs) || 0) + (r.loyalty?.nearHqIntervalMs ?? 10000);
        return this;
    }
}
