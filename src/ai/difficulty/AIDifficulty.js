/**
 * AI difficulty level profiles (AI07 / Q25).
 *
 * Four levels: `easy`, `normal`, `hard`, and `brutal` (cheats).
 * Differ in reaction time (`decisionIntervalMs`), macro efficiency
 * (`productionSpeedMultiplier`, `incomeMultiplier`, `attackThreshold`), and
 * when a losing attack is broken off (`retreatOddsRatio`: with less than this share of the enemy's
 * strength; `retreatLossRatio`: after losing this share of its own: Easy late, Brutal early, AI60), and
 * Brutal-only economy cheat bonuses (`cheats`, `bonusResourcesPerSecond`,
 * `startingBonus`).
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { addFactionResource } from "../../game/matchState.js";

export const DIFFICULTY_IDS = Object.freeze(["easy", "normal", "hard", "brutal"]);

export const AI_DIFFICULTIES = Object.freeze({
    easy: Object.freeze({
        id: "easy",
        label: "Easy AI",
        decisionIntervalMs: 1200,
        productionSpeedMultiplier: 0.72,
        incomeMultiplier: 0.80,
        attackThreshold: 2,
        retreatOddsRatio: 0.2,
        retreatLossRatio: 0.85,
        cheats: false,
        bonusResourcesPerSecond: 0,
        startingBonus: Object.freeze({})
    }),
    normal: Object.freeze({
        id: "normal",
        label: "Normal AI",
        decisionIntervalMs: 600,
        productionSpeedMultiplier: 1.0,
        incomeMultiplier: 1.0,
        attackThreshold: 3,
        retreatOddsRatio: 0.5,
        retreatLossRatio: 0.5,
        cheats: false,
        bonusResourcesPerSecond: 0,
        startingBonus: Object.freeze({})
    }),
    hard: Object.freeze({
        id: "hard",
        label: "Hard AI",
        decisionIntervalMs: 250,
        productionSpeedMultiplier: 1.22,
        incomeMultiplier: 1.22,
        attackThreshold: 4,
        retreatOddsRatio: 0.65,
        retreatLossRatio: 0.4,
        cheats: false,
        bonusResourcesPerSecond: 0,
        startingBonus: Object.freeze({})
    }),
    brutal: Object.freeze({
        id: "brutal",
        label: "Brutal AI",
        decisionIntervalMs: 120,
        productionSpeedMultiplier: 1.45,
        incomeMultiplier: 1.5,
        attackThreshold: 5,
        retreatOddsRatio: 0.8,
        retreatLossRatio: 0.35,
        cheats: true,
        bonusResourcesPerSecond: 1.5,
        startingBonus: Object.freeze({
            food: 10,
            concrete: 15,
            steel: 15,
            "dirty-energy": 6
        })
    })
});

/** Return the frozen difficulty profile for `id` (defaults safely to `normal`). */
export function getDifficultyProfile(id = "normal") {
    const key = typeof id === "string" ? id.trim().toLowerCase() : "normal";
    return Object.prototype.hasOwnProperty.call(AI_DIFFICULTIES, key)
        ? AI_DIFFICULTIES[key]
        : AI_DIFFICULTIES.normal;
}

/** Return the ordered list of all four Q25 difficulty profiles. */
export function listDifficultyProfiles() {
    return DIFFICULTY_IDS.map((id) => AI_DIFFICULTIES[id]);
}

/** Return the reaction interval in simulation milliseconds for `id`. */
export function getDifficultyDecisionInterval(id = "normal") {
    return getDifficultyProfile(id).decisionIntervalMs;
}

/**
 * Grant Brutal-only starting cheat bonus resources to `faction`.
 * No-op for `easy`, `normal`, and `hard`.
 */
export function applyDifficultyStartingBonus(match, faction, id = "normal") {
    const profile = getDifficultyProfile(id);
    if (!profile.cheats || !match || !faction) return false;
    const bonus = profile.startingBonus || {};
    let applied = false;
    for (const [resourceType, amount] of Object.entries(bonus)) {
        if (amount > 0) {
            addFactionResource(match, faction, resourceType, amount);
            applied = true;
        }
    }
    return applied;
}
