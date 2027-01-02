/**
 * Campaign difficulty scaling & shared rules table resolution (CM13 / Q25).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random().
 * Scales scripted attack sizes/times, mission time limits, and player starting
 * goods while keeping story text, goals, and unit health/damage identical at
 * every difficulty level.
 */

import { DIFFICULTY_IDS, getDifficultyProfile } from "../ai/difficulty/AIDifficulty.js";

export const CAMPAIGN_DIFFICULTY_IDS = DIFFICULTY_IDS;
export const DEFAULT_CAMPAIGN_DIFFICULTY = "normal";

export const CAMPAIGN_DIFFICULTY_LABELS = Object.freeze({
    easy: "Easy",
    normal: "Normal",
    hard: "Hard",
    brutal: "Brutal"
});

export const DEFAULT_CAMPAIGN_DIFFICULTY_TABLE = Object.freeze({
    easy: Object.freeze({
        attackSizeMultiplier: 0.6,
        attackTimeMultiplier: 1.3,
        timeLimitMultiplier: 1.35,
        startingResourcesMultiplier: 1.3
    }),
    normal: Object.freeze({
        attackSizeMultiplier: 1.0,
        attackTimeMultiplier: 1.0,
        timeLimitMultiplier: 1.0,
        startingResourcesMultiplier: 1.0
    }),
    hard: Object.freeze({
        attackSizeMultiplier: 1.35,
        attackTimeMultiplier: 0.82,
        timeLimitMultiplier: 0.85,
        startingResourcesMultiplier: 0.85
    }),
    brutal: Object.freeze({
        attackSizeMultiplier: 1.75,
        attackTimeMultiplier: 0.68,
        timeLimitMultiplier: 0.75,
        startingResourcesMultiplier: 0.7
    })
});

export function normalizeCampaignDifficulty(id = DEFAULT_CAMPAIGN_DIFFICULTY) {
    const key = typeof id === "string" ? id.trim().toLowerCase() : DEFAULT_CAMPAIGN_DIFFICULTY;
    return CAMPAIGN_DIFFICULTY_IDS.includes(key) ? key : DEFAULT_CAMPAIGN_DIFFICULTY;
}

export function getLowerCampaignDifficulty(id = DEFAULT_CAMPAIGN_DIFFICULTY) {
    const level = normalizeCampaignDifficulty(id);
    const idx = CAMPAIGN_DIFFICULTY_IDS.indexOf(level);
    return idx > 0 ? CAMPAIGN_DIFFICULTY_IDS[idx - 1] : null;
}

function readDifficultyBase(level, rules = null) {
    const fromRules = rules?.campaign?.difficulty?.[level];
    const fallback = DEFAULT_CAMPAIGN_DIFFICULTY_TABLE[level] || DEFAULT_CAMPAIGN_DIFFICULTY_TABLE.normal;
    return {
        attackSizeMultiplier: Number(fromRules?.attackSizeMultiplier) > 0
            ? Number(fromRules.attackSizeMultiplier)
            : fallback.attackSizeMultiplier,
        attackTimeMultiplier: Number(fromRules?.attackTimeMultiplier) > 0
            ? Number(fromRules.attackTimeMultiplier)
            : fallback.attackTimeMultiplier,
        timeLimitMultiplier: Number(fromRules?.timeLimitMultiplier) > 0
            ? Number(fromRules.timeLimitMultiplier)
            : fallback.timeLimitMultiplier,
        startingResourcesMultiplier: Number(fromRules?.startingResourcesMultiplier) > 0
            ? Number(fromRules.startingResourcesMultiplier)
            : fallback.startingResourcesMultiplier
    };
}

/**
 * Resolve effective campaign difficulty numbers by merging a mission's optional
 * `difficultyOverrides[level]` over the shared `rules.json` `campaign.difficulty` table.
 */
export function resolveCampaignDifficultyNumbers(mission = null, difficulty = DEFAULT_CAMPAIGN_DIFFICULTY, rules = null) {
    const level = normalizeCampaignDifficulty(difficulty);
    const base = readDifficultyBase(level, rules);
    const ovr = mission?.difficultyOverrides?.[level] && typeof mission.difficultyOverrides[level] === "object"
        ? mission.difficultyOverrides[level]
        : {};

    const attackSizeMultiplier = Number(ovr.attackSizeMultiplier) > 0
        ? Number(ovr.attackSizeMultiplier)
        : base.attackSizeMultiplier;
    const attackTimeMultiplier = Number(ovr.attackTimeMultiplier) > 0
        ? Number(ovr.attackTimeMultiplier)
        : base.attackTimeMultiplier;
    const timeLimitMultiplier = Number(ovr.timeLimitMultiplier) > 0
        ? Number(ovr.timeLimitMultiplier)
        : base.timeLimitMultiplier;
    const startingResourcesMultiplier = Number(ovr.startingResourcesMultiplier) > 0
        ? Number(ovr.startingResourcesMultiplier)
        : base.startingResourcesMultiplier;

    let timeLimitSeconds = null;
    if (Number.isFinite(Number(ovr.timeLimitSeconds)) && Number(ovr.timeLimitSeconds) > 0) {
        timeLimitSeconds = Math.max(1, Math.round(Number(ovr.timeLimitSeconds)));
    } else if (Number.isFinite(Number(mission?.timeLimitSeconds)) && Number(mission.timeLimitSeconds) > 0) {
        timeLimitSeconds = Math.max(1, Math.round(Number(mission.timeLimitSeconds) * timeLimitMultiplier));
    }

    return {
        level,
        attackSizeMultiplier,
        attackTimeMultiplier,
        timeLimitMultiplier,
        startingResourcesMultiplier,
        timeLimitSeconds,
        startingResources: ovr.startingResources && typeof ovr.startingResources === "object"
            ? { ...ovr.startingResources }
            : null,
        events: ovr.events && typeof ovr.events === "object" ? ovr.events : {}
    };
}

/** Describe a difficulty level for CampaignScreen and setup captions. */
export function describeCampaignDifficulty(difficulty = DEFAULT_CAMPAIGN_DIFFICULTY, rules = null) {
    const level = normalizeCampaignDifficulty(difficulty);
    const aiProfile = getDifficultyProfile(level);
    const numbers = resolveCampaignDifficultyNumbers(null, level, rules);
    let summary;
    if (level === "easy") {
        summary = "Smaller, later scripted waves and +30% starting goods. AI plays by your rules.";
    } else if (level === "normal") {
        summary = "Standard waves, timers and starting goods. AI plays by your rules.";
    } else if (level === "hard") {
        summary = "Larger, earlier waves, sharper AI and -15% starting goods. AI plays by your rules.";
    } else {
        summary = `Heaviest waves, fastest AI (+${aiProfile.bonusResourcesPerSecond}/s bonus & starting goods) and -30% player goods.`;
    }
    return {
        id: level,
        label: CAMPAIGN_DIFFICULTY_LABELS[level],
        aiProfile,
        numbers,
        summary
    };
}

/**
 * Scale player starting resources using `rules.campaign.difficulty` and optional
 * per-mission `difficultyOverrides[level].startingResources`.
 */
export function resolveStartingResourcesForDifficulty({
    baseStartingResources = null,
    mission = null,
    difficulty = DEFAULT_CAMPAIGN_DIFFICULTY,
    rules = null
} = {}) {
    const nums = resolveCampaignDifficultyNumbers(mission, difficulty, rules);
    const base = baseStartingResources || mission?.map?.startingResources || rules?.startingResources || {};
    const out = {};
    for (const [resId, amount] of Object.entries(base)) {
        const val = Number(amount);
        if (!Number.isFinite(val)) continue;
        out[resId] = Math.max(0, Math.round(val * nums.startingResourcesMultiplier));
    }
    if (nums.startingResources) {
        for (const [resId, amount] of Object.entries(nums.startingResources)) {
            const val = Number(amount);
            if (!Number.isFinite(val)) continue;
            out[resId] = Math.max(0, Math.round(val));
        }
    }
    return out;
}

/** The sides on the player's own team in this mission, such as an ally that only the script leads. */
export function alliedSidesOf(mission, playerSide) {
    const players = Array.isArray(mission?.players) ? mission.players : [];
    const team = players.find(({ id }) => id === playerSide)?.team;
    return new Set(team ? players.filter((player) => player.team === team).map(({ id }) => id) : []);
}

/**
 * Return a deep clone of `mission` scaled for `difficulty` (CM13).
 * Story (`briefing`), `goals`, message text, and unit/building stats are never modified.
 */
export function resolveMissionForDifficulty(
    mission,
    difficulty = DEFAULT_CAMPAIGN_DIFFICULTY,
    { rules = null, playerSide = null } = {}
) {
    if (!mission || typeof mission !== "object") return mission;
    const nums = resolveCampaignDifficultyNumbers(mission, difficulty, rules);
    const cloned = JSON.parse(JSON.stringify(mission));
    const pSide = playerSide ?? cloned.faction;
    const allies = alliedSidesOf(cloned, pSide);
    const isEnemy = (owner) => Boolean(
        owner
        && !allies.has(owner)
        && owner !== pSide
        && owner !== cloned.faction
        && owner !== "neutral"
        && owner !== "civilian"
    );

    if (Array.isArray(cloned.spawns)) {
        for (const sp of cloned.spawns) {
            if (sp && sp.kind === "unit" && isEnemy(sp.owner) && (sp.count ?? 1) > 1) {
                sp.count = Math.max(1, Math.round(sp.count * nums.attackSizeMultiplier));
            }
        }
    }

    if (Array.isArray(cloned.events)) {
        for (const ev of cloned.events) {
            if (!ev || typeof ev !== "object") continue;
            const evOvr = nums.events?.[ev.id] || null;
            const actions = Array.isArray(ev.actions) ? ev.actions : [];
            const isAttackEvent = actions.some((a) => (
                (a?.type === "spawn" && Array.isArray(a.spawns) && a.spawns.some((sp) => sp?.kind === "unit" && isEnemy(sp.owner ?? a.side)))
                || ((a?.type === "attack-move" || a?.type === "splinter-strike") && isEnemy(a.side))
            ));
            const isLoseTimer = actions.some((a) => a?.type === "lose");

            for (const action of actions) {
                if (action?.type !== "spawn" || !Array.isArray(action.spawns)) continue;
                for (const sp of action.spawns) {
                    if (sp?.kind === "unit" && isEnemy(sp.owner ?? action.side)) {
                        sp.count = Number.isInteger(evOvr?.count)
                            ? Math.max(1, evOvr.count)
                            : Math.max(1, Math.round((sp.count ?? 1) * nums.attackSizeMultiplier));
                    }
                }
            }

            if (ev.trigger?.type === "timer") {
                if (Number.isFinite(Number(evOvr?.atSeconds)) && Number(evOvr.atSeconds) >= 0) {
                    ev.trigger.atSeconds = Number(evOvr.atSeconds);
                } else if (isLoseTimer && ev.trigger.atSeconds > 0) {
                    ev.trigger.atSeconds = Number.isFinite(nums.timeLimitSeconds)
                        ? nums.timeLimitSeconds
                        : Math.max(1, Math.round(ev.trigger.atSeconds * nums.timeLimitMultiplier));
                } else if (isAttackEvent && ev.trigger.atSeconds > 0) {
                    ev.trigger.atSeconds = Math.max(1, Math.round(ev.trigger.atSeconds * nums.attackTimeMultiplier));
                }
            }
        }
    }

    if (nums.timeLimitSeconds !== null) {
        cloned.timeLimitSeconds = nums.timeLimitSeconds;
    }

    if (cloned.map?.startingResources || nums.startingResources) {
        cloned.map = {
            ...(cloned.map || {}),
            startingResources: resolveStartingResourcesForDifficulty({
                baseStartingResources: cloned.map?.startingResources,
                mission,
                difficulty: nums.level,
                rules
            })
        };
    }

    cloned.resolvedDifficulty = nums.level;
    return cloned;
}
