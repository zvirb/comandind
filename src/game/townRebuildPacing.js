/**
 * TW31 — Towns never give up: they rebuild again and again, and grow at a measured pace.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * `REBUILD_PACING_MIRROR` mirrors `public/assets/data/town-rules.json#rebuildPacing`
 * (verified equal in Jest).
 */

export const REBUILD_PACING_MIRROR = {
    priorityOrder: ["home", "water", "food", "clinic", "power", "work", "joy"],
    rebuildWaitStepsSec: [120, 240, 480, 600],
    quietResetSec: 600,
    repeatedHitThreshold: 3,
    salvagePercent: 25,
    helpCooldownSec: 600,
    minFoodReserveSec: 300,
    minSafeSec: 180,
    reserveHomesCount: 2,
    growthCooldownSecByTemper: {
        busy: 360,
        balanced: 480,
        careful: 720
    },
    maxGrowthPercentPerHalfHour: 25,
    halfHourWindowSec: 1800,
    serviceEveryHomes: 3,
    wipeoutReturnQuietSec: 600,
    maxWipeoutReturns: 2
};

export const HOME_COST_DEFAULT = 20;
export const FOOD_RATE_PER_SEC_DEFAULT = 0.05; // 5 min = 15 food

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

const CATEGORY_ORDER_MAP = Object.freeze(
    REBUILD_PACING_MIRROR.priorityOrder.reduce((acc, cat, idx) => {
        acc[cat] = idx;
        return acc;
    }, {})
);

const DEFAULT_COSTS = Object.freeze({
    home: 20,
    water: 18,
    food: 24,
    clinic: 30,
    power: 32,
    work: 26,
    joy: 22,
    school: 20,
    shelter: 14,
    tent: 6
});

const SERVICE_ROTATION = Object.freeze(["school", "clinic", "water", "food", "joy", "power"]);

function ordinalWord(n) {
    if (n >= 1 && n <= ORDINALS.length) return ORDINALS[n - 1];
    return `${n}th`;
}

function getCategoryRank(category) {
    if (category === "shelter") return -1;
    if (category === "tent") return -2;
    return CATEGORY_ORDER_MAP[category] !== undefined ? CATEGORY_ORDER_MAP[category] : 99;
}

/**
 * Initialise rebuild/growth pacing state for a town.
 */
export function initTownRebuildPacing(options = {}) {
    const config = options.config || REBUILD_PACING_MIRROR;
    const temper = config.growthCooldownSecByTemper[options.temper] ? options.temper : "balanced";
    const startBuildings = Math.max(0, Number.isFinite(options.buildingCount) ? options.buildingCount : 12);
    const maxBuildings = Number.isFinite(options.maxBuildings) ? options.maxBuildings : 35;
    const homeCost = Number.isFinite(options.homeCost) ? options.homeCost : HOME_COST_DEFAULT;
    const foodRatePerSec = Number.isFinite(options.foodRatePerSec) ? options.foodRatePerSec : FOOD_RATE_PER_SEC_DEFAULT;

    return {
        townId: options.townId || "town-1",
        temper,
        timeSec: Number.isFinite(options.timeSec) ? options.timeSec : 0,
        quietSec: Number.isFinite(options.quietSec) ? options.quietSec : config.minSafeSec,
        quietSinceRebuildSec: 0,
        dangerActive: Boolean(options.dangerActive),
        underShelling: Boolean(options.underShelling),
        buildingCount: startBuildings,
        maxBuildings,
        alivePeople: Number.isFinite(options.alivePeople) ? options.alivePeople : startBuildings * 5,
        homelessFamilies: Number.isFinite(options.homelessFamilies) ? options.homelessFamilies : 0,
        purse: Number.isFinite(options.purse) ? options.purse : 60,
        food: Number.isFinite(options.food) ? options.food : 30,
        concrete: Number.isFinite(options.concrete) ? options.concrete : 20,
        homeCost,
        foodRatePerSec,
        rebuildQueue: [],
        plotHits: {},
        activeSite: null,
        growthCooldownRemainingSec: 0,
        lastGrowthTimeSec: -9999,
        buildingCountHistory: [{ timeSec: 0, count: startBuildings }],
        homesBuiltSinceService: 0,
        servicesBuilt: [],
        tentsPlaced: 0,
        rubbleCleared: 0,
        feastsGiven: 0,
        giftsTowardRebuild: 0,
        lastHelpAskedTownSec: -9999,
        lastHelpAskedPlayerSec: -9999,
        wipeoutCount: 0,
        wipeoutReturns: 0,
        wipedOutSinceSec: null,
        statusMessage: "Town is steady",
        events: []
    };
}

/**
 * Compute protected reserve (2 homes cost + 5 minutes of food).
 * Rebuilding may spend this reserve; growing never may.
 */
export function computeTownReserve(state, config = REBUILD_PACING_MIRROR) {
    const purseReserve = config.reserveHomesCount * (state.homeCost || HOME_COST_DEFAULT);
    const foodReserve = config.minFoodReserveSec * (state.foodRatePerSec || FOOD_RATE_PER_SEC_DEFAULT);
    return { purseReserve, foodReserve };
}

/**
 * Compute wait duration (seconds) for rebuild attempt #attempt (1-indexed).
 * Attempt 1: 120s, 2: 240s, 3: 480s, 4+: 600s (capped).
 */
export function getRebuildWaitSec(attempt, config = REBUILD_PACING_MIRROR) {
    const steps = config.rebuildWaitStepsSec;
    const idx = Math.min(steps.length - 1, Math.max(0, (Number(attempt) || 1) - 1));
    return steps[idx];
}

/**
 * Record a lost building on the town's endless rebuild queue.
 */
export function recordBuildingDestroyed(state, info = {}, config = REBUILD_PACING_MIRROR) {
    const plotId = info.plotId || `plot-${Object.keys(state.plotHits).length + 1}`;
    const label = info.label || info.buildingType || "house";
    const category = info.category || "home";
    const cost = Number.isFinite(info.cost) ? info.cost : (DEFAULT_COSTS[category] || HOME_COST_DEFAULT);
    const material = info.material || "concrete";
    const hits = (state.plotHits[plotId] || 0) + 1;
    state.plotHits[plotId] = hits;

    // Quiet timer resets on destruction
    state.quietSec = 0;
    state.quietSinceRebuildSec = 0;
    state.buildingCount = Math.max(0, state.buildingCount - 1);

    // Salvage 25% of the ruin's materials immediately
    const salvaged = Math.floor((cost * config.salvagePercent) / 100);
    state.purse += salvaged;
    state.rubbleCleared += 1;

    // Repeated hits mark plot dangerous -> build last or relocate
    const relocate = hits >= config.repeatedHitThreshold;
    const waitSec = getRebuildWaitSec(hits, config);

    state.rebuildQueue.push({
        id: `${plotId}-try-${hits}-${state.timeSec}`,
        plotId,
        originalPlotId: plotId,
        label,
        category,
        cost,
        material,
        attempt: hits,
        waitRemainingSec: waitSec,
        deprioritized: relocate,
        relocatedToSafePlot: relocate && Boolean(info.safePlotId),
        safePlotId: relocate ? (info.safePlotId || null) : null,
        progressCost: 0
    });

    if (category === "home") {
        state.homelessFamilies += 1;
    }

    // Track bombing shelter priority
    if (info.byBomb || state.underShelling) {
        const hasShelterQueued = state.rebuildQueue.some((q) => q.category === "shelter");
        if (!hasShelterQueued && hits >= 2) {
            state.rebuildQueue.push({
                id: `shelter-${state.timeSec}`,
                plotId: info.safePlotId || "safe-shelter-plot",
                originalPlotId: "safe-shelter-plot",
                label: "shelter",
                category: "shelter",
                cost: DEFAULT_COSTS.shelter,
                material: "concrete",
                attempt: 1,
                waitRemainingSec: Math.min(60, waitSec),
                deprioritized: false,
                relocatedToSafePlot: true,
                safePlotId: info.safePlotId || "safe-shelter-plot",
                progressCost: 0
            });
        }
    }

    // Detect total wipeout
    if (state.buildingCount === 0) {
        state.wipeoutCount += 1;
        state.wipedOutSinceSec = state.timeSec;
        state.events.push({ type: "town-wiped-out", timeSec: state.timeSec, wipeoutCount: state.wipeoutCount });
    }

    state.events.push({
        type: "building-destroyed",
        plotId,
        label,
        category,
        attempt: hits,
        waitSec,
        salvaged,
        relocate,
        timeSec: state.timeSec
    });

    state.statusMessage = describeRebuildStatus(state, config);
    return { attempt: hits, waitSec, salvaged, relocate };
}

/**
 * Player gift toward rebuilding ONLY (never speeds up growing!).
 */
export function applyPlayerGift(state, amount, purpose = "rebuild") {
    const val = Math.max(0, Number(amount) || 0);
    if (val === 0) return { ok: false, reason: "Zero gift" };
    if (purpose === "rebuild") {
        state.giftsTowardRebuild += val;
        state.purse += val;
        state.events.push({ type: "player-gift-rebuild", amount: val, timeSec: state.timeSec });
        return { ok: true, speedsUpRebuild: true, speedsUpGrowth: false, amount: val };
    }
    // Any general gift goes to treasury but still never bypasses growth pacing
    state.purse += val;
    state.events.push({ type: "player-gift-treasury", amount: val, timeSec: state.timeSec });
    return { ok: true, speedsUpRebuild: false, speedsUpGrowth: false, amount: val };
}

function getCountHalfHourAgo(state, config) {
    const cutoff = state.timeSec - config.halfHourWindowSec;
    let baseline = state.buildingCountHistory[0]?.count ?? state.buildingCount;
    for (const sample of state.buildingCountHistory) {
        if (sample.timeSec <= cutoff) {
            baseline = sample.count;
        } else {
            break;
        }
    }
    return Math.max(1, baseline);
}

/**
 * Check whether the town may start a new growth building right now.
 */
export function canTownGrow(state, config = REBUILD_PACING_MIRROR) {
    if (state.buildingCount === 0) return { allowed: false, reason: "town is wiped out" };
    if (state.rebuildQueue.length > 0 || state.activeSite) return { allowed: false, reason: "rebuild queue not empty" };
    if (state.homelessFamilies > 0) return { allowed: false, reason: "homeless families remain" };
    if (state.dangerActive || state.underShelling) return { allowed: false, reason: "danger active" };
    if (state.quietSec < config.minSafeSec) return { allowed: false, reason: "waiting for safe period" };
    if (state.growthCooldownRemainingSec > 0) return { allowed: false, reason: "growth cooldown active" };
    if (state.buildingCount >= state.maxBuildings) return { allowed: false, reason: "at TW01 size limit" };

    const { purseReserve, foodReserve } = computeTownReserve(state, config);
    if (state.food < foodReserve) return { allowed: false, reason: "food below 5-minute reserve" };

    const nextCost = state.homesBuiltSinceService >= config.serviceEveryHomes
        ? DEFAULT_COSTS.school
        : state.homeCost;
    if (state.purse < purseReserve + nextCost) {
        return { allowed: false, reason: `Saving for a ${state.homesBuiltSinceService >= config.serviceEveryHomes ? "school" : "home"}: ${Math.floor(Math.max(0, state.purse - purseReserve))} of ${nextCost} concrete` };
    }

    // Never more than 25% larger than half an hour ago
    const base = getCountHalfHourAgo(state, config);
    const maxAllowed = Math.floor(base * (1 + config.maxGrowthPercentPerHalfHour / 100));
    if (state.buildingCount >= maxAllowed && state.timeSec >= 0) {
        return { allowed: false, reason: "half-hour growth cap reached" };
    }

    return { allowed: true, reason: null, nextCost };
}

function sortRebuildQueue(queue) {
    return [...queue].sort((a, b) => {
        // Dangerous repeated-hit plots go last (unless relocated to safe plot or shelter)
        if (a.category === "shelter" && b.category !== "shelter") return -1;
        if (b.category === "shelter" && a.category !== "shelter") return 1;
        if (a.deprioritized !== b.deprioritized && !a.relocatedToSafePlot && !b.relocatedToSafePlot) {
            return a.deprioritized ? 1 : -1;
        }
        const ra = getCategoryRank(a.category);
        const rb = getCategoryRank(b.category);
        if (ra !== rb) return ra - rb;
        return a.cost - b.cost;
    });
}

/**
 * Produce UI39-compatible human status text explaining what the town is doing or why it waits.
 */
export function describeRebuildStatus(state, config = REBUILD_PACING_MIRROR) {
    if (state.buildingCount === 0) {
        if (state.alivePeople <= 0) return "Town lost: no survivors remain";
        if (state.wipeoutReturns >= config.maxWipeoutReturns) return "Town abandoned after two returns";
        const rem = Math.max(0, Math.ceil((config.wipeoutReturnQuietSec - state.quietSec) / 60));
        return `Survivors waiting ${rem}m to return with tents and a well`;
    }
    if (state.activeSite) {
        const s = state.activeSite;
        if (s.progressCost < s.cost) {
            return `Saving for a ${s.label}: ${Math.floor(s.progressCost)} of ${s.cost} ${s.material || "concrete"}`;
        }
        return `Rebuilds the ${s.label}, ${ordinalWord(s.attempt)} try`;
    }
    if (state.rebuildQueue.length > 0) {
        const sorted = sortRebuildQueue(state.rebuildQueue);
        const next = sorted[0];
        if (next.waitRemainingSec > 0) {
            return `Rebuilds the ${next.label}, ${ordinalWord(next.attempt)} try`;
        }
        if (state.purse < next.cost) {
            return `Saving for a ${next.label}: ${Math.floor(state.purse)} of ${next.cost} ${next.material || "concrete"}`;
        }
        return `Rebuilds the ${next.label}, ${ordinalWord(next.attempt)} try`;
    }
    const growCheck = canTownGrow(state, config);
    if (!growCheck.allowed && growCheck.reason && growCheck.reason.startsWith("Saving for")) {
        return growCheck.reason;
    }
    if (state.growthCooldownRemainingSec > 0) {
        return `Paused growth for ${Math.ceil(state.growthCooldownRemainingSec / 60)}m`;
    }
    return "Town is steady";
}

/**
 * Step town rebuilding, help requests, tents, growth pacing and wipeout returns.
 */
export function stepTownRebuildPacing(state, dtSec, context = {}, config = REBUILD_PACING_MIRROR) {
    const dt = Math.max(0, Number(dtSec) || 0);
    state.timeSec += dt;

    if (context.dangerActive !== undefined) state.dangerActive = Boolean(context.dangerActive);
    if (context.underShelling !== undefined) state.underShelling = Boolean(context.underShelling);
    if (Number.isFinite(context.purseDelta)) state.purse = Math.max(0, state.purse + context.purseDelta);
    if (Number.isFinite(context.foodDelta)) state.food = Math.max(0, state.food + context.foodDelta);

    // Track quiet period & reset retry waits after 10 quiet minutes with nothing awaiting rebuild
    if (state.dangerActive || state.underShelling) {
        state.quietSec = 0;
        state.quietSinceRebuildSec = 0;
    } else {
        state.quietSec += dt;
        if (state.rebuildQueue.length === 0 && !state.activeSite) {
            state.quietSinceRebuildSec = (state.quietSinceRebuildSec || 0) + dt;
            if (state.quietSinceRebuildSec >= config.quietResetSec) {
                for (const plotId of Object.keys(state.plotHits)) {
                    state.plotHits[plotId] = 0;
                }
            }
        } else {
            state.quietSinceRebuildSec = 0;
        }
    }

    if (state.growthCooldownRemainingSec > 0) {
        state.growthCooldownRemainingSec = Math.max(0, state.growthCooldownRemainingSec - dt);
    }

    // Prune building history slightly beyond 2 windows while keeping baseline
    if (state.buildingCountHistory.length > 200) {
        state.buildingCountHistory = state.buildingCountHistory.slice(-120);
    }

    const actions = [];

    // 7. Wiped-out town returns after 10 quiet minutes, at most twice
    if (state.buildingCount === 0) {
        if (
            state.alivePeople > 0
            && state.wipeoutReturns < config.maxWipeoutReturns
            && state.quietSec >= config.wipeoutReturnQuietSec
        ) {
            state.wipeoutReturns += 1;
            state.buildingCount = 2; // tents + a well
            state.tentsPlaced += 1;
            state.wipedOutSinceSec = null;
            state.rebuildQueue = [];
            state.activeSite = null;
            state.homelessFamilies = 0;
            state.buildingCountHistory.push({ timeSec: state.timeSec, count: state.buildingCount });
            const ev = {
                type: "town-returned",
                returnNumber: state.wipeoutReturns,
                buildings: ["tent", "well"],
                timeSec: state.timeSec
            };
            state.events.push(ev);
            actions.push(ev);
        }
        state.statusMessage = describeRebuildStatus(state, config);
        return { actions, statusMessage: state.statusMessage };
    }

    // Tick rebuild waits
    for (const item of state.rebuildQueue) {
        if (item.waitRemainingSec > 0 && !state.dangerActive) {
            item.waitRemainingSec = Math.max(0, item.waitRemainingSec - dt);
        }
    }

    // Progress active scaffolded site (never abandon scaffold when broke)
    if (state.activeSite) {
        const needed = state.activeSite.cost - state.activeSite.progressCost;
        if (needed > 0 && state.purse > 0) {
            const spend = Math.min(needed, state.purse);
            state.purse -= spend;
            state.activeSite.progressCost += spend;
        }
        if (state.activeSite.progressCost >= state.activeSite.cost) {
            const done = state.activeSite;
            state.activeSite = null;
            state.quietSinceRebuildSec = 0;
            state.buildingCount += 1;
            if (done.category === "home") {
                state.homelessFamilies = Math.max(0, state.homelessFamilies - 1);
            }
            state.buildingCountHistory.push({ timeSec: state.timeSec, count: state.buildingCount });
            const ev = {
                type: "building-rebuilt",
                plotId: done.safePlotId || done.plotId,
                label: done.label,
                category: done.category,
                attempt: done.attempt,
                relocated: Boolean(done.relocatedToSafePlot),
                timeSec: state.timeSec
            };
            state.events.push(ev);
            actions.push(ev);
        } else {
            // Ask towns / players for help at most once every 10 minutes
            if (state.timeSec - state.lastHelpAskedTownSec >= config.helpCooldownSec) {
                state.lastHelpAskedTownSec = state.timeSec;
                const ev = { type: "ask-help-town", need: Math.ceil(state.activeSite.cost - state.activeSite.progressCost), ref: "TW22", timeSec: state.timeSec };
                state.events.push(ev);
                actions.push(ev);
            }
            if (state.timeSec - state.lastHelpAskedPlayerSec >= config.helpCooldownSec) {
                state.lastHelpAskedPlayerSec = state.timeSec;
                const ev = { type: "ask-help-player", need: Math.ceil(state.activeSite.cost - state.activeSite.progressCost), ref: "TW22", timeSec: state.timeSec };
                state.events.push(ev);
                actions.push(ev);
            }
        }
    }

    // Start next ready rebuild item (rebuilding MAY use the reserve!)
    if (!state.activeSite && state.rebuildQueue.length > 0) {
        state.rebuildQueue = sortRebuildQueue(state.rebuildQueue);
        const idx = state.rebuildQueue.findIndex((item) => item.waitRemainingSec <= 0);
        if (idx >= 0) {
            const next = state.rebuildQueue[idx];
            // If broke and missing homes, put up a temporary tent first
            if (state.purse < next.cost && next.category === "home" && state.tentsPlaced < state.homelessFamilies) {
                state.tentsPlaced += 1;
                const ev = { type: "tent-erected", plotId: next.plotId, timeSec: state.timeSec };
                state.events.push(ev);
                actions.push(ev);
            }
            // Start scaffold with whatever purse (or gift) we have — keeps scaffold if short
            const seedFunds = Math.min(next.cost, state.purse);
            state.purse -= seedFunds;
            if (state.giftsTowardRebuild > 0) {
                state.giftsTowardRebuild = Math.max(0, state.giftsTowardRebuild - seedFunds);
            }
            state.rebuildQueue.splice(idx, 1);
            next.progressCost = seedFunds;
            state.activeSite = next;

            if (next.progressCost >= next.cost) {
                state.activeSite = null;
                state.quietSinceRebuildSec = 0;
                state.buildingCount += 1;
                if (next.category === "home") {
                    state.homelessFamilies = Math.max(0, state.homelessFamilies - 1);
                }
                state.buildingCountHistory.push({ timeSec: state.timeSec, count: state.buildingCount });
                const ev = {
                    type: "building-rebuilt",
                    plotId: next.safePlotId || next.plotId,
                    label: next.label,
                    category: next.category,
                    attempt: next.attempt,
                    relocated: Boolean(next.relocatedToSafePlot),
                    timeSec: state.timeSec
                };
                state.events.push(ev);
                actions.push(ev);
            } else {
                const ev = {
                    type: "rebuild-scaffold-started",
                    plotId: next.plotId,
                    label: next.label,
                    paid: seedFunds,
                    cost: next.cost,
                    timeSec: state.timeSec
                };
                state.events.push(ev);
                actions.push(ev);
                if (state.timeSec - state.lastHelpAskedTownSec >= config.helpCooldownSec) {
                    state.lastHelpAskedTownSec = state.timeSec;
                    actions.push({ type: "ask-help-town", need: Math.ceil(next.cost - seedFunds), ref: "TW22", timeSec: state.timeSec });
                    state.events.push(actions[actions.length - 1]);
                }
            }
        }
    }

    // 4-6. Growing: strictly gated, never touches reserve, respects temper & 25%/30m cap
    const growCheck = canTownGrow(state, config);
    if (growCheck.allowed) {
        const isServiceDue = state.homesBuiltSinceService >= config.serviceEveryHomes;
        let builtType = "home";
        let cost = state.homeCost;
        if (isServiceDue) {
            builtType = SERVICE_ROTATION[state.servicesBuilt.length % SERVICE_ROTATION.length];
            cost = DEFAULT_COSTS[builtType] || 20;
            state.servicesBuilt.push(builtType);
            state.homesBuiltSinceService = 0;
        } else {
            state.homesBuiltSinceService += 1;
            state.alivePeople += 5; // arrivals/refugees fill the new home
        }
        state.purse -= cost;
        state.buildingCount += 1;
        state.lastGrowthTimeSec = state.timeSec;
        state.growthCooldownRemainingSec = config.growthCooldownSecByTemper[state.temper];
        state.buildingCountHistory.push({ timeSec: state.timeSec, count: state.buildingCount });

        const ev = {
            type: isServiceDue ? "service-expanded" : "home-expanded",
            buildingType: builtType,
            cost,
            buildingCount: state.buildingCount,
            timeSec: state.timeSec
        };
        state.events.push(ev);
        actions.push(ev);
    } else if (state.purse > 5000 && state.feastsGiven < Math.floor(state.timeSec / 1800) + 1 && !state.dangerActive && state.rebuildQueue.length === 0) {
        // Rich town saves or throws feasts — NEVER builds faster
        state.feastsGiven += 1;
        const ev = { type: "feast-held", timeSec: state.timeSec };
        state.events.push(ev);
        actions.push(ev);
    }

    state.statusMessage = describeRebuildStatus(state, config);
    return { actions, statusMessage: state.statusMessage };
}

/**
 * Save/load helpers.
 */
export function serializeTownRebuildPacing(state) {
    return JSON.stringify(state);
}

export function deserializeTownRebuildPacing(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        rebuildQueue: (parsed.rebuildQueue || []).map((q) => ({ ...q })),
        plotHits: { ...(parsed.plotHits || {}) },
        activeSite: parsed.activeSite ? { ...parsed.activeSite } : null,
        buildingCountHistory: (parsed.buildingCountHistory || []).map((h) => ({ ...h })),
        servicesBuilt: [...(parsed.servicesBuilt || [])],
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
