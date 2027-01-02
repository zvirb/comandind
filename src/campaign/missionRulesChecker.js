/**
 * Automated checker enforcing docs/gameplay/mission-rules.md (CM14).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random().
 */

import { alliedSidesOf } from "./campaignDifficulty.js";
import { validateMissionFile } from "./missionFile.js";

export const MISSION_RULE_IDS = Object.freeze([
    "schema",
    "attack-warning",
    "goal-text-and-place",
    "goal-two-ways",
    "saves",
    "finish-choice",
    "loss-hint",
    "new-things-count",
    "try-before-needed"
]);

export const MIN_ATTACK_WARNING_SECONDS = 60;
export const MIN_PRACTICE_WINDOW_SECONDS = 60;
export const DEFAULT_FIRST_ATTACK_MIN_SECONDS = MIN_PRACTICE_WINDOW_SECONDS + MIN_ATTACK_WARNING_SECONDS;

export class MissionRulesError extends Error {
    constructor(violations, missionId = "unknown") {
        const list = Array.isArray(violations) ? violations : [{ rule: "unknown", path: "", message: String(violations) }];
        const summary = list.map((v) => `[${v.rule}] ${v.path ? `${v.path}: ` : ""}${v.message}`).join("; ");
        super(`Mission "${missionId}" violates mission rules: ${summary}`);
        this.name = "MissionRulesError";
        this.missionId = missionId;
        this.violations = list;
    }
}

function isNonEmptyText(value, minLength = 1) {
    return typeof value === "string" && value.trim().length >= minLength;
}

function isEnemyOwner(owner, playerSide, missionFaction, allies) {
    return Boolean(
        owner
        && !allies.has(owner)
        && owner !== playerSide
        && owner !== missionFaction
        && owner !== "neutral"
        && owner !== "civilian"
    );
}

function isEnemyAttackEvent(ev, playerSide, missionFaction, allies) {
    const actions = Array.isArray(ev?.actions) ? ev.actions : [];
    return actions.some((action) => {
        if (!action || typeof action !== "object") return false;
        if ((action.type === "attack-move" || action.type === "splinter-strike") && isEnemyOwner(action.side, playerSide, missionFaction, allies)) {
            return true;
        }
        if (action.type === "spawn" && Array.isArray(action.spawns)) {
            return action.spawns.some((sp) => (
                sp?.kind === "unit" && isEnemyOwner(sp.owner ?? action.side, playerSide, missionFaction, allies)
            ));
        }
        return false;
    });
}

function collectKnownTags(mission) {
    const tags = new Set();
    const record = (list) => {
        for (const item of Array.isArray(list) ? list : []) {
            if (isNonEmptyText(item?.tag)) tags.add(item.tag.trim());
        }
    };
    record(mission?.spawns);
    record(mission?.map?.startingUnits);
    record(mission?.map?.startingBuildings);
    record(mission?.baseDamage?.replacements);
    record(mission?.convoys);
    for (const ev of Array.isArray(mission?.events) ? mission.events : []) {
        for (const action of Array.isArray(ev?.actions) ? ev.actions : []) {
            if (action?.type === "spawn") record(action.spawns);
        }
    }
    return tags;
}

/**
 * Check a mission object or JSON string against schema rules and every rule in
 * `docs/gameplay/mission-rules.md`.
 */
export function checkMissionRules(missionInput, options = {}) {
    const schemaResult = validateMissionFile(missionInput, options);
    const violations = schemaResult.errors.map((err) => ({
        rule: "schema",
        path: err.path || "",
        message: err.message
    }));

    let mission = schemaResult.mission;
    if (!mission) {
        if (typeof missionInput === "string") {
            try {
                mission = JSON.parse(missionInput);
            } catch {
                mission = null;
            }
        } else {
            mission = missionInput;
        }
    }
    if (!mission || typeof mission !== "object" || Array.isArray(mission)) {
        return { valid: false, violations, mission: null };
    }

    const playerSide = options.playerSide ?? mission.faction;
    const allies = alliedSidesOf(mission, playerSide);
    const knownTags = collectKnownTags(mission);
    const events = Array.isArray(mission.events) ? mission.events : [];
    const goals = Array.isArray(mission.goals) ? mission.goals : [];

    // Rule 1: Every scripted enemy attack warns >= 60 s in advance.
    for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (!ev || typeof ev !== "object") continue;
        if (!isEnemyAttackEvent(ev, playerSide, mission.faction, allies)) continue;
        const basePath = `events[${i}]`;
        if (!(Number(ev.warningSeconds) >= MIN_ATTACK_WARNING_SECONDS)) {
            violations.push({
                rule: "attack-warning",
                path: `${basePath}.warningSeconds`,
                message: `enemy attack "${ev.id || i}" must warn at least ${MIN_ATTACK_WARNING_SECONDS}s before striking`
            });
        }
        if (!isNonEmptyText(ev.warningMessage, 8)) {
            violations.push({
                rule: "attack-warning",
                path: `${basePath}.warningMessage`,
                message: `enemy attack "${ev.id || i}" must provide a readable warningMessage (at least 8 chars)`
            });
        }
        if (ev.trigger?.type === "timer") {
            const needed = Math.max(MIN_ATTACK_WARNING_SECONDS, Number(ev.warningSeconds) || 0);
            if (!(Number(ev.trigger.atSeconds) >= needed)) {
                violations.push({
                    rule: "attack-warning",
                    path: `${basePath}.trigger.atSeconds`,
                    message: `timed enemy attack "${ev.id || i}" fires at ${ev.trigger.atSeconds}s before its ${needed}s warning finishes`
                });
            }
        } else if (ev.delayAfterWarning !== true) {
            violations.push({
                rule: "attack-warning",
                path: `${basePath}.delayAfterWarning`,
                message: `non-timer enemy attack "${ev.id || i}" must set delayAfterWarning: true so players get the full warning window`
            });
        }
    }

    // Rule 2 & 3 & 6: Goal text/place, at least two ways per main goal, and tactical loss hint.
    const missionHasHint = isNonEmptyText(mission.hint, 10);
    for (let i = 0; i < goals.length; i++) {
        const goal = goals[i];
        if (!goal || typeof goal !== "object") continue;
        const basePath = `goals[${i}]`;

        for (const field of ["what", "where", "why"]) {
            if (!isNonEmptyText(goal[field], 5)) {
                violations.push({
                    rule: "goal-text-and-place",
                    path: `${basePath}.${field}`,
                    message: `goal "${goal.id || i}" must include "${field}" (at least 5 chars)`
                });
            }
        }

        const hasPlace = Boolean(
            goal.area
            || isNonEmptyText(goal.targetType)
            || isNonEmptyText(goal.targetSide)
            || (goal.type === "gather" && isNonEmptyText(goal.resource))
            || isNonEmptyText(goal.targetTag)
            || ((goal.type === "convoy-escort" || goal.type === "convoy-ambush") && (isNonEmptyText(goal.convoyId) || goal.convoyIds?.length > 0))
            || (goal.type === "evacuate" && mission.evacuees?.length > 0)
            || (goal.type === "power-ring-finale" && Boolean(mission.powerRingFinale || goal.perspective))
        );
        if (!hasPlace) {
            violations.push({
                rule: "goal-text-and-place",
                path: basePath,
                message: `goal "${goal.id || i}" must point to an area, resource, targetType, targetSide, targetTag, convoyId, or powerRingFinale`
            });
        } else if (isNonEmptyText(goal.targetTag) && !knownTags.has(goal.targetTag.trim())) {
            violations.push({
                rule: "goal-text-and-place",
                path: `${basePath}.targetTag`,
                message: `goal "${goal.id || i}" references targetTag "${goal.targetTag}" which is not placed by spawns, starting forces, replacements, or events`
            });
        }
        if (isNonEmptyText(goal.mustStandTag) && !knownTags.has(goal.mustStandTag.trim())) {
            violations.push({
                rule: "goal-text-and-place",
                path: `${basePath}.mustStandTag`,
                message: `goal "${goal.id || i}" references mustStandTag "${goal.mustStandTag}" which is not placed by spawns, starting forces, replacements, or events`
            });
        }

        if (!goal.optional) {
            const approaches = Array.isArray(goal.approaches)
                ? new Set(goal.approaches.filter((a) => isNonEmptyText(a, 5)).map((a) => a.trim().toLowerCase()))
                : new Set();
            if (approaches.size < 2) {
                violations.push({
                    rule: "goal-two-ways",
                    path: `${basePath}.approaches`,
                    message: `main goal "${goal.id || i}" must list at least 2 distinct approaches`
                });
            }
            if (!isNonEmptyText(goal.hint, 10) && !missionHasHint) {
                violations.push({
                    rule: "loss-hint",
                    path: `${basePath}.hint`,
                    message: `main goal "${goal.id || i}" (or mission.hint) must provide a tactical hint (>= 10 chars) for repeat losses`
                });
            }
        }
    }

    // Rule 4: Autosave on every goal, and saving allowed anytime.
    if (mission.autosaveOnGoal !== true) {
        violations.push({
            rule: "saves",
            path: "autosaveOnGoal",
            message: "mission must set autosaveOnGoal: true"
        });
    }
    if (mission.allowSaveAnytime === false) {
        violations.push({
            rule: "saves",
            path: "allowSaveAnytime",
            message: "mission must allow manual saving at any time (allowSaveAnytime cannot be false)"
        });
    }

    // Rule 5: Last goal prompts Finish now / Look after my base first when base carries over.
    const hasStartingBuildings = Array.isArray(mission.map?.startingBuildings) && mission.map.startingBuildings.length > 0;
    if ((!mission.allowNoBase && mission.confirmBeforeFinish !== true)
        || (hasStartingBuildings && mission.confirmBeforeFinish === false)) {
        violations.push({
            rule: "finish-choice",
            path: "confirmBeforeFinish",
            message: "mission must set confirmBeforeFinish: true so the last goal offers Finish now and Look after my base first"
        });
    }

    // Rule 7a: 1 or 2 unique new things introduced per mission.
    const intro = mission.introduces;
    const uniqueIntro = new Set(
        Array.isArray(intro)
            ? intro.filter((id) => isNonEmptyText(id)).map((id) => id.trim())
            : []
    );
    if (!Array.isArray(intro) || intro.length < 1 || intro.length > 2 || uniqueIntro.size !== intro.length) {
        violations.push({
            rule: "new-things-count",
            path: "introduces",
            message: "mission must introduce 1 or 2 unique new items in introduces"
        });
    }

    // Rule 7b: New things can be tried before the first attack needs them.
    if (mission.practiceWindowSeconds !== undefined
        && !(Number(mission.practiceWindowSeconds) >= MIN_PRACTICE_WINDOW_SECONDS)) {
        violations.push({
            rule: "try-before-needed",
            path: "practiceWindowSeconds",
            message: `practiceWindowSeconds must be at least ${MIN_PRACTICE_WINDOW_SECONDS}s when specified`
        });
    }
    const minFirstAttackAt = Number.isFinite(Number(mission.practiceWindowSeconds))
        && Number(mission.practiceWindowSeconds) > 0
        ? Number(mission.practiceWindowSeconds) + MIN_ATTACK_WARNING_SECONDS
        : DEFAULT_FIRST_ATTACK_MIN_SECONDS;

    const timedAttacks = [];
    const timedUnlocks = [];
    for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (!ev || ev.trigger?.type !== "timer" || !Number.isFinite(Number(ev.trigger.atSeconds))) continue;
        const at = Number(ev.trigger.atSeconds);
        if (isEnemyAttackEvent(ev, playerSide, mission.faction, allies)) {
            timedAttacks.push({ ev, i, at });
            if (at < minFirstAttackAt) {
                violations.push({
                    rule: "try-before-needed",
                    path: `events[${i}].trigger.atSeconds`,
                    message: `timed enemy attack "${ev.id || i}" arrives at ${at}s before the ${minFirstAttackAt}s trial + warning window`
                });
            }
        }
        if (Array.isArray(ev.unlocks) && ev.unlocks.some((id) => uniqueIntro.has(String(id).trim()))) {
            timedUnlocks.push({ ev, i, at });
        }
    }
    for (const unlock of timedUnlocks) {
        const nextAttack = timedAttacks
            .filter((atk) => atk.at >= unlock.at)
            .sort((a, b) => a.at - b.at)[0];
        if (nextAttack && (nextAttack.at - unlock.at) < MIN_PRACTICE_WINDOW_SECONDS) {
            violations.push({
                rule: "try-before-needed",
                path: `events[${nextAttack.i}].trigger.atSeconds`,
                message: `attack "${nextAttack.ev.id || nextAttack.i}" arrives only ${nextAttack.at - unlock.at}s after unlock event "${unlock.ev.id || unlock.i}" (needs >= ${MIN_PRACTICE_WINDOW_SECONDS}s)`
            });
        }
    }

    return {
        valid: violations.length === 0,
        violations,
        mission
    };
}

export function assertMissionRules(missionInput, options = {}) {
    const result = checkMissionRules(missionInput, options);
    if (!result.valid) {
        const id = (missionInput && typeof missionInput === "object" && missionInput.id) || "unknown";
        throw new MissionRulesError(result.violations, id);
    }
    return result.mission;
}
