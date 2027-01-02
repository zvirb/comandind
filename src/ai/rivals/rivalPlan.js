/**
 * What a computer player is set on in a match (LL06, LC10): how soon it attacks, what it prepares for, and its raids.
 * What it learned in earlier matches makes the first one, and an AI model may change it with the `ai_plan` command.
 * It lives in `match.aiPlans`, so a saved match and a recording have it. `SkirmishMatchAI` carries it out.
 */

/** How many units an attack waits for, against the usual number. */
export const MOODS = Object.freeze({ attack: 0.6, steady: 1, defend: 1.5 });
/** Kinds of enemy it can prepare for: the same as `THREAT_BUCKETS` in src/ai/army/ArmyComposer.js. */
export const ENEMY_KINDS = Object.freeze(["air", "infantry", "light-armour", "heavy-armour", "fortification"]);
/** Raids beside its attacks, by their group command. */
export const RAIDS = Object.freeze(["none", "harass_harvest", "harass_base"]);
const MOST_KINDS = 2;
const AUTHORS = ["habits", "model"];

/** The plan without anything that doesn't belong to it. */
export function cleanPlan(plan = {}) {
    return {
        mood: plan.mood in MOODS ? plan.mood : "steady",
        prepare: ENEMY_KINDS.filter((kind) => Array.isArray(plan.prepare) && plan.prepare.includes(kind)).slice(0, MOST_KINDS),
        raid: RAIDS.includes(plan.raid) ? plan.raid : "none",
        by: AUTHORS.includes(plan.by) ? plan.by : "model"
    };
}

export function planErrors(plan) {
    const errors = [];
    if (!Object.hasOwn(MOODS, plan.mood)) errors.push("mood must be attack, steady or defend");
    if (!RAIDS.includes(plan.raid)) errors.push(`unknown raid: ${String(plan.raid)}`);
    if (!Array.isArray(plan.prepare) || plan.prepare.length > MOST_KINDS || plan.prepare.some((kind) => !ENEMY_KINDS.includes(kind))) errors.push(`prepare must name at most ${MOST_KINDS} kinds of enemy`);
    return errors;
}

export function planOf(match, side) {
    return match?.aiPlans?.[side] ?? null;
}

export function setPlan(match, side, plan) {
    match.aiPlans ??= {};
    match.aiPlans[side] = cleanPlan(plan);
    return match.aiPlans[side];
}

/** Only a computer player takes a plan, and nobody sends one into a match against people. */
export function orderPlan(match, side, plan) {
    const player = match.players?.find(({ id }) => id === side);
    if (match.online || player?.isHuman !== false) return { ok: false, affectedIds: [], reason: "not_a_computer_player" };
    setPlan(match, side, plan);
    return { ok: true, affectedIds: [] };
}
