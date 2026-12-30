/**
 * TW38 — Technology tree of a town: 38 plans in seven branches and five steps.
 *
 * Pure ESM module with ZERO bare `.json` imports so HeadlessMatchRunner runs
 * cleanly in native Node ESM workers. Reads from `townTechData.js`.
 */

import { TOWN_TECH_TREE } from "./townTechData.js";

export const STEP_THRESHOLDS = TOWN_TECH_TREE.steps;
export const HALL_POINTS_PER_MINUTE = 1;
export const BONUS_BUILDING_POINTS_PER_MINUTE = 0.25;

export const BONUS_BUILDING_IDS = Object.freeze(new Set([
    "school",
    "school-tent",
    "one-room-school",
    "secondary-school",
    "technical-college",
    "kindergarten",
    "small-clinic",
    "first-aid-tent",
    "town-hospital",
    "teaching-hospital",
    "library",
    "uni-library",
    "national-archive"
]));

export const HALL_BUILDING_IDS = Object.freeze(new Set([
    "town-hall",
    "village-hall",
    "parliament",
    "camp-kitchen"
]));

const SIZE_TO_STEP = Object.freeze({
    camp: 0,
    village: 1,
    "small-town": 2,
    small: 2,
    "big-town": 3,
    big: 3,
    city: 4,
    "major-city": 4
});

export const PLAN_MAP = new Map(TOWN_TECH_TREE.plans.map((p) => [p.id, p]));
export const BUILDING_MAP = new Map(TOWN_TECH_TREE.buildings.map((b) => [b.id, b]));

export function createTownTechState(init = {}) {
    const known = Array.isArray(init.knownPlans)
        ? Array.from(new Set(init.knownPlans.filter((id) => PLAN_MAP.has(id)))).sort()
        : [];
    const progressByPlan = {};
    if (init.progressByPlan && typeof init.progressByPlan === "object") {
        for (const [k, v] of Object.entries(init.progressByPlan)) {
            if (PLAN_MAP.has(k) && Number.isFinite(Number(v)) && Number(v) > 0) {
                progressByPlan[k] = Number(v);
            }
        }
    }
    return {
        knownPlans: known,
        activePlanId: typeof init.activePlanId === "string" && PLAN_MAP.has(init.activePlanId) ? init.activePlanId : null,
        queuedPlanId: typeof init.queuedPlanId === "string" && PLAN_MAP.has(init.queuedPlanId) ? init.queuedPlanId : null,
        progressByPlan
    };
}

export function getTownStepCounts(townOrTowns) {
    const towns = Array.isArray(townOrTowns) ? townOrTowns : (townOrTowns ? [townOrTowns] : []);
    let buildings = 0;
    let population = 0;
    for (const t of towns) {
        if (!t) continue;
        if (Number.isFinite(t.buildingCount)) {
            buildings += t.buildingCount;
        } else if (Array.isArray(t.buildings)) {
            buildings += t.buildings.filter((b) => b && !b.destroyed && b.kind !== "ruin").length;
        }
        if (Number.isFinite(t.population)) {
            population += t.population;
        } else if (t.populationState && Number.isFinite(t.populationState.total)) {
            population += t.populationState.total;
        } else if (Array.isArray(t.residents)) {
            population += t.residents.length;
        }
    }
    return { buildings, population };
}

function normalizeStats(townStats) {
    if (!townStats) return { buildings: 0, population: 0 };
    if (Number.isFinite(townStats.buildings) || Number.isFinite(townStats.population)) {
        return {
            buildings: Number.isFinite(townStats.buildings) ? townStats.buildings : 0,
            population: Number.isFinite(townStats.population) ? townStats.population : 0
        };
    }
    return getTownStepCounts(townStats);
}

export function countKnownPlansInStep(techState, step) {
    const known = new Set(techState?.knownPlans || []);
    let count = 0;
    for (const p of TOWN_TECH_TREE.plans) {
        if (p.step === step && known.has(p.id)) count += 1;
    }
    return count;
}

export function getMissingStepRequirements(techState, targetStep, townStats) {
    const stats = normalizeStats(townStats);
    const missing = [];
    for (let s = 1; s <= targetStep; s += 1) {
        const req = STEP_THRESHOLDS[s];
        if (!req) continue;
        if (stats.buildings < req.buildings) {
            missing.push({ kind: "buildings", step: s, have: stats.buildings, need: req.buildings });
        }
        if (stats.population < req.population) {
            missing.push({ kind: "population", step: s, have: stats.population, need: req.population });
        }
        const prevCount = countKnownPlansInStep(techState, s - 1);
        if (prevCount < req.prevStepPlans) {
            missing.push({ kind: "prevStepPlans", step: s, prevStep: s - 1, have: prevCount, need: req.prevStepPlans });
        }
    }
    return missing;
}

export function getUnlockedStep(techState, townStats) {
    const stats = normalizeStats(townStats);
    let highest = 0;
    for (let s = 1; s < STEP_THRESHOLDS.length; s += 1) {
        const req = STEP_THRESHOLDS[s];
        const prevCount = countKnownPlansInStep(techState, s - 1);
        if (stats.buildings >= req.buildings && stats.population >= req.population && prevCount >= req.prevStepPlans) {
            highest = s;
        } else {
            break;
        }
    }
    return highest;
}

export function canResearchPlan(techState, planId, townStats) {
    const plan = PLAN_MAP.get(planId);
    if (!plan) {
        return { ok: false, reason: "unknown_plan", missingPlans: [], missingStepRequirements: [] };
    }
    const known = new Set(techState?.knownPlans || []);
    if (known.has(planId)) {
        return { ok: false, reason: "already_known", missingPlans: [], missingStepRequirements: [] };
    }
    const missingPlans = plan.needs.filter((nid) => !known.has(nid));
    const missingStepRequirements = plan.step > 0 ? getMissingStepRequirements(techState, plan.step, townStats) : [];
    if (missingPlans.length > 0) {
        return { ok: false, reason: "missing_plans", missingPlans, missingStepRequirements };
    }
    if (missingStepRequirements.length > 0) {
        return { ok: false, reason: "step_locked", missingPlans, missingStepRequirements };
    }
    return { ok: true, reason: null, missingPlans: [], missingStepRequirements: [] };
}

export function startOrQueuePlan(techState, planId, townStats, options = {}) {
    if (!techState) return { ok: false, reason: "missing_state" };
    const check = canResearchPlan(techState, planId, townStats);
    if (!check.ok) return check;

    const queue = Boolean(options.queue);
    const switchActive = Boolean(options.switchActive);

    if (!techState.activePlanId) {
        techState.activePlanId = planId;
        if (techState.queuedPlanId === planId) techState.queuedPlanId = null;
        return { ok: true, action: "started", activePlanId: planId, queuedPlanId: techState.queuedPlanId };
    }

    if (techState.activePlanId === planId) {
        return { ok: true, action: "already_active", activePlanId: planId, queuedPlanId: techState.queuedPlanId };
    }

    if (switchActive) {
        // Switching keeps all accumulated learning points in progressByPlan for the old active plan.
        techState.activePlanId = planId;
        if (techState.queuedPlanId === planId) techState.queuedPlanId = null;
        return { ok: true, action: "switched", activePlanId: planId, queuedPlanId: techState.queuedPlanId };
    }

    if (queue || techState.activePlanId) {
        techState.queuedPlanId = planId;
        return { ok: true, action: "queued", activePlanId: techState.activePlanId, queuedPlanId: planId };
    }

    return { ok: false, reason: "cannot_schedule" };
}

export function computeLearningRatePerMinute(townOrTowns) {
    const towns = Array.isArray(townOrTowns) ? townOrTowns : (townOrTowns ? [townOrTowns] : []);
    let rate = 0;
    for (const town of towns) {
        if (!town) continue;
        const buildings = Array.isArray(town.buildings) ? town.buildings : [];
        let hasHall = false;
        let bonusCount = 0;
        for (const b of buildings) {
            if (!b || b.destroyed || b.kind === "ruin") continue;
            const id = b.id || b.type || b.buildingId || "";
            if (HALL_BUILDING_IDS.has(id) || b.isHall || b.role === "hall") {
                hasHall = true;
            }
            if (BONUS_BUILDING_IDS.has(id)) {
                const staffed = b.staffed === undefined ? true : Boolean(b.staffed);
                if (staffed) bonusCount += 1;
            }
        }
        if (hasHall || buildings.length === 0 && town.hasHall) {
            rate += HALL_POINTS_PER_MINUTE;
        }
        rate += bonusCount * BONUS_BUILDING_POINTS_PER_MINUTE;
    }
    return Math.max(0, rate);
}

export function stepTownTech(techState, townOrTowns, dtSeconds) {
    if (!techState || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
        return { completed: [], ratePerMinute: 0 };
    }
    const ratePerMinute = computeLearningRatePerMinute(townOrTowns);
    const completed = [];
    if (!techState.activePlanId || ratePerMinute <= 0) {
        return { completed, ratePerMinute };
    }

    const plan = PLAN_MAP.get(techState.activePlanId);
    if (!plan) {
        techState.activePlanId = null;
        return { completed, ratePerMinute };
    }

    if (techState.knownPlans.includes(plan.id)) {
        techState.activePlanId = null;
    } else {
        const gain = (ratePerMinute / 60) * dtSeconds;
        const prev = Number(techState.progressByPlan[plan.id] || 0);
        const next = prev + gain;
        techState.progressByPlan[plan.id] = next;

        if (next + 1e-9 >= plan.learningPoints) {
            techState.knownPlans.push(plan.id);
            techState.knownPlans.sort();
            delete techState.progressByPlan[plan.id];
            completed.push(plan.id);
            techState.activePlanId = null;
        }
    }

    // Promote waiting plan if valid
    if (!techState.activePlanId && techState.queuedPlanId) {
        const qId = techState.queuedPlanId;
        techState.queuedPlanId = null;
        if (canResearchPlan(techState, qId, townOrTowns).ok) {
            techState.activePlanId = qId;
        }
    }

    return { completed, ratePerMinute };
}

export function getBuildingUnlockInfo(techState, buildingId, townStats) {
    const building = BUILDING_MAP.get(buildingId);
    if (!building) {
        return {
            unlocked: false,
            building: null,
            plan: null,
            missingPlans: [],
            missingStepRequirements: []
        };
    }
    const plan = PLAN_MAP.get(building.plan);
    const known = new Set(techState?.knownPlans || []);
    const unlocked = known.has(building.plan);
    const missingPlans = unlocked ? [] : [building.plan, ...plan.needs.filter((nid) => !known.has(nid))];
    const missingStepRequirements = unlocked || plan.step === 0
        ? []
        : getMissingStepRequirements(techState, plan.step, townStats);

    return { unlocked, building, plan, missingPlans, missingStepRequirements };
}

export function pickBuildingArtForClimate(buildingId, climate = "temperate") {
    const building = BUILDING_MAP.get(buildingId);
    if (!building) return null;
    const norm = climate === "alpine" || climate === "snow" ? "winter" : climate;
    const map = building.climateArt || {};
    if (Array.isArray(map[norm]) && map[norm].length > 0) return map[norm][0];
    if (Array.isArray(map.temperate) && map.temperate.length > 0) return map.temperate[0];
    return Array.isArray(building.art) && building.art.length > 0 ? building.art[0] : null;
}

export function getOwnerTechState(match, town) {
    if (match && town && typeof town.owner === "string" && town.owner.length > 0) {
        if (!match.townTechByOwner) match.townTechByOwner = {};
        if (!match.townTechByOwner[town.owner]) {
            match.townTechByOwner[town.owner] = town.techState
                ? createTownTechState(town.techState)
                : createTownTechState();
        }
        town.techState = match.townTechByOwner[town.owner];
        return match.townTechByOwner[town.owner];
    }
    if (town) {
        if (!town.techState) town.techState = createTownTechState();
        return town.techState;
    }
    return createTownTechState();
}

export function plansUpToStep(maxStep) {
    return TOWN_TECH_TREE.plans
        .filter((p) => p.step <= maxStep)
        .map((p) => p.id)
        .sort();
}

export function initTownTech(town, options = {}) {
    if (!town) return null;
    const tech = getOwnerTechState(options.match || null, town);
    const sizeKey = typeof options.startingSize === "string"
        ? options.startingSize.toLowerCase()
        : (typeof town.size === "string" ? town.size.toLowerCase() : "camp");
    const step = SIZE_TO_STEP[sizeKey] ?? 0;
    const merged = new Set(tech.knownPlans);
    for (const id of plansUpToStep(step)) merged.add(id);
    tech.knownPlans = Array.from(merged).sort();
    town.techState = tech;
    return tech;
}

export function chooseAiNextPlan(techState, townStats, rng = Math.random) {
    const candidates = TOWN_TECH_TREE.plans.filter((p) => canResearchPlan(techState, p.id, townStats).ok);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => (a.step !== b.step ? a.step - b.step : a.id.localeCompare(b.id)));
    const lowestStep = candidates[0].step;
    const tier = candidates.filter((p) => p.step === lowestStep);
    const idx = Math.floor(rng() * tier.length) % tier.length;
    return tier[idx].id;
}

export function stepAllTownTech(match, dtSeconds) {
    const towns = match?.neutralTowns;
    if (!Array.isArray(towns) || towns.length === 0) return [];
    const groups = new Map();
    const standalone = [];

    for (const town of towns) {
        if (!town) continue;
        const state = getOwnerTechState(match, town);
        if (typeof town.owner === "string" && town.owner.length > 0) {
            if (!groups.has(town.owner)) groups.set(town.owner, { state, towns: [] });
            groups.get(town.owner).towns.push(town);
        } else {
            standalone.push({ state, towns: [town] });
        }
    }

    const events = [];
    const allGroups = [...groups.values(), ...standalone];
    for (const grp of allGroups) {
        if (!grp.state.activePlanId && grp.towns.some((t) => t.isAi !== false)) {
            const pick = chooseAiNextPlan(grp.state, grp.towns, () => 0);
            if (pick) startOrQueuePlan(grp.state, pick, grp.towns);
        }
        const res = stepTownTech(grp.state, grp.towns, dtSeconds);
        if (res.completed.length > 0) {
            events.push({ towns: grp.towns.map((t) => t.id), completed: res.completed });
        }
    }
    return events;
}
