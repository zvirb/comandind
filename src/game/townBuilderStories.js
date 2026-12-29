/**
 * GM40 — Goals, medals and six stories for the town builder.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * `TOWN_BUILDER_STORIES_DATA` mirrors `public/assets/data/town-builder-stories.json`
 * (verified equal in Jest).
 */

export const TOWN_BUILDER_STORIES_DATA = {
    medals: {
        people: {
            label: "People",
            tiers: [
                { id: "bronze", target: 60 },
                { id: "silver", target: 200 },
                { id: "gold", target: 500 }
            ]
        },
        living: {
            label: "How well they live",
            tiers: [
                { id: "bronze", target: 55 },
                { id: "silver", target: 75 },
                { id: "gold", target: 90 }
            ]
        },
        saved: {
            label: "What was saved",
            tiers: [
                { id: "bronze", target: 40 },
                { id: "silver", target: 70 },
                { id: "gold", target: 92 }
            ]
        }
    },
    stories: [
        {
            id: "five-carts",
            title: "Five carts",
            era: "1950",
            mapId: "green-valley-1950",
            requiresGM18: false,
            summary: "20 refugees in a green valley — build a small town before the first winter.",
            start: {
                people: 20,
                buildings: 2,
                homes: 1,
                water: 100,
                food: 40,
                airQuality: 92,
                jobs: 8,
                cash: 120,
                rubble: 0
            },
            timeLimitMin: 90,
            goal: { metric: "buildings", bronze: 12, silver: 16, gold: 22 },
            twist: {
                id: "early-frost",
                triggerMin: 45,
                description: "An early frost halves open-field harvests until granaries and stoves are ready."
            }
        },
        {
            id: "stones-and-bricks",
            title: "Stones and bricks",
            era: "1950",
            mapId: "ruined-quarter-1950",
            requiresGM18: false,
            summary: "A big town in ruins with no money — roofs for 200 built from rubble.",
            start: {
                people: 120,
                buildings: 4,
                homes: 2,
                water: 70,
                food: 65,
                airQuality: 74,
                jobs: 25,
                cash: 0,
                rubble: 320
            },
            timeLimitMin: 120,
            goal: { metric: "roofedPeople", bronze: 200, silver: 240, gold: 280 },
            twist: {
                id: "no-money-double-rubble",
                triggerMin: 1,
                description: "Cash starts at zero; clearing rubble yields twice the usable brick and timber."
            }
        },
        {
            id: "the-dry-town",
            title: "The dry town",
            era: "1950",
            mapId: "arid-wells-1950",
            requiresGM18: false,
            summary: "Desert, three wells — grow a big town that never runs dry.",
            start: {
                people: 80,
                buildings: 8,
                homes: 5,
                water: 60,
                food: 55,
                airQuality: 88,
                jobs: 35,
                cash: 180,
                rubble: 0
            },
            timeLimitMin: 110,
            goal: { metric: "waterSecureBuildings", bronze: 20, silver: 26, gold: 32 },
            twist: {
                id: "summer-heatwave",
                triggerMin: 30,
                description: "A dry wind doubles well evaporation until shaded cisterns are dug."
            }
        },
        {
            id: "between-two-armies",
            title: "Between two armies",
            era: "1950",
            mapId: "frontline-crossroads-1950",
            requiresGM18: true,
            summary: "A village on the front — bring 100 people through two hours.",
            start: {
                people: 100,
                buildings: 10,
                homes: 6,
                water: 80,
                food: 70,
                airQuality: 76,
                jobs: 40,
                cash: 150,
                rubble: 20
            },
            timeLimitMin: 120,
            goal: { metric: "survivors", bronze: 100, silver: 115, gold: 130 },
            twist: {
                id: "shelling-waves",
                triggerMin: 20,
                description: "Passing patrols and night barrages test shelters and nerves every 25 minutes."
            }
        },
        {
            id: "when-the-mine-closes",
            title: "When the mine closes",
            era: "1950",
            mapId: "flooded-pit-1950",
            requiresGM18: false,
            summary: "A mining town whose galleries are drowned — build a new living before half have left.",
            start: {
                people: 160,
                buildings: 14,
                homes: 9,
                water: 90,
                food: 60,
                airQuality: 70,
                jobs: 90,
                cash: 200,
                rubble: 0
            },
            timeLimitMin: 100,
            goal: { metric: "newLivingJobs", bronze: 80, silver: 110, gold: 140 },
            twist: {
                id: "galleries-flooded",
                triggerMin: 5,
                description: "Pit pumps fail early; coal wages fall to zero until farms, workshops and trade replace them."
            }
        },
        {
            id: "smoke-over-the-city",
            title: "Smoke over the city",
            era: "1950",
            mapId: "ironworks-basin-1950",
            requiresGM18: false,
            summary: "A city of 500 under smog — clean the air without losing jobs.",
            start: {
                people: 500,
                buildings: 48,
                homes: 26,
                water: 85,
                food: 80,
                airQuality: 28,
                jobs: 240,
                cash: 340,
                rubble: 0
            },
            timeLimitMin: 120,
            goal: { metric: "cleanAirWithJobs", bronze: 75, silver: 85, gold: 95 },
            twist: {
                id: "smokestack-lock",
                triggerMin: 15,
                description: "Shutting furnaces before clean replacements are built triggers layoffs and unrest."
            }
        }
    ]
};

/**
 * List stories with availability (GM18 merged enables `between-two-armies`).
 */
export function listStories({ gm18Enabled = true } = {}, data = TOWN_BUILDER_STORIES_DATA) {
    return data.stories.map((story) => ({
        ...story,
        available: !story.requiresGM18 || Boolean(gm18Enabled),
        statusLabel: !story.requiresGM18 || gm18Enabled ? "Play" : "Coming (requires GM18)"
    }));
}

/**
 * Evaluate a single medal category showing current tier and distance to the next medal.
 */
export function evaluateMedalTrack(categoryId, value, data = TOWN_BUILDER_STORIES_DATA) {
    const def = data.medals[categoryId];
    if (!def) throw new Error(`Unknown medal category: ${categoryId}`);
    const v = Math.max(0, Number(value) || 0);
    let tier = "none";
    let nextTier = def.tiers[0].id;
    let nextTarget = def.tiers[0].target;

    for (let i = 0; i < def.tiers.length; i += 1) {
        const t = def.tiers[i];
        if (v >= t.target) {
            tier = t.id;
            const nxt = def.tiers[i + 1];
            nextTier = nxt ? nxt.id : null;
            nextTarget = nxt ? nxt.target : t.target;
        }
    }

    const remaining = nextTier ? Math.max(0, nextTarget - v) : 0;
    const progressPercent = nextTier
        ? Math.min(100, Math.round((v / nextTarget) * 100))
        : 100;

    return {
        category: categoryId,
        label: def.label,
        value: Math.round(v),
        tier,
        nextTier,
        nextTarget,
        remaining: Math.round(remaining),
        progressPercent
    };
}

/**
 * Evaluate all three medal tracks: people, living, saved.
 */
export function evaluateAllMedals(scores = {}, data = TOWN_BUILDER_STORIES_DATA) {
    return {
        people: evaluateMedalTrack("people", scores.people, data),
        living: evaluateMedalTrack("living", scores.living, data),
        saved: evaluateMedalTrack("saved", scores.saved, data)
    };
}

function computeGoalMetric(state, story) {
    const m = story.goal.metric;
    if (m === "buildings") return state.buildings;
    if (m === "roofedPeople") return state.roofedPeople;
    if (m === "waterSecureBuildings") return state.water > 25 ? state.buildings : 0;
    if (m === "survivors") return state.people;
    if (m === "newLivingJobs") return state.newLivingJobs;
    if (m === "cleanAirWithJobs") {
        return state.jobs >= Math.round(story.start.jobs * 0.95) ? state.airQuality : 0;
    }
    return 0;
}

/**
 * Initialise runtime state for one story.
 */
export function initStoryState(storyId, options = {}, data = TOWN_BUILDER_STORIES_DATA) {
    const story = data.stories.find((s) => s.id === storyId);
    if (!story) throw new Error(`Unknown story: ${storyId}`);
    const gm18Enabled = options.gm18Enabled !== false;
    if (story.requiresGM18 && !gm18Enabled) {
        return { ok: false, reason: "Between two armies is listed as coming until GM18 is enabled" };
    }

    const s = story.start;
    return {
        storyId: story.id,
        title: story.title,
        minute: 0,
        timeLimitMin: story.timeLimitMin,
        twistTriggered: false,
        people: s.people,
        buildings: s.buildings,
        homes: s.homes,
        roofedPeople: Math.min(s.people, s.homes * 20),
        water: s.water,
        food: s.food,
        airQuality: s.airQuality,
        jobs: s.jobs,
        newLivingJobs: 0,
        cash: s.cash,
        rubble: s.rubble,
        livingScore: 40,
        savedScore: 30,
        ledger: { arrived: 0, born: 0, left: 0, died: 0 },
        populationHistory: [{ minute: 0, people: s.people }],
        bestDay: { day: 1, score: s.people, headline: "Settlers unpacked the carts" },
        worstDay: { day: 1, score: s.people, headline: "Quiet first evening" },
        outcome: "ongoing",
        events: []
    };
}

/**
 * Advance a story by `stepMin` minutes with an optional action plan (`active` vs `idle`).
 */
export function stepStory(state, stepMin = 10, action = {}, data = TOWN_BUILDER_STORIES_DATA) {
    if (state.outcome !== "ongoing") return state;
    const story = data.stories.find((s) => s.id === state.storyId);
    const dt = Math.max(1, Number(stepMin) || 10);
    state.minute = Math.min(state.timeLimitMin, state.minute + dt);
    const day = Math.max(1, Math.ceil(state.minute / 15));

    let dayScoreDelta = 0;
    let headline = "Steady work";

    // Trigger story twist once
    if (!state.twistTriggered && state.minute >= story.twist.triggerMin) {
        state.twistTriggered = true;
        state.events.push({ type: "twist-triggered", twistId: story.twist.id, minute: state.minute });
        if (story.twist.id === "early-frost") {
            state.food = Math.max(0, state.food - 18);
            headline = "Early frost hit the fields";
            dayScoreDelta -= 15;
        } else if (story.twist.id === "summer-heatwave") {
            state.water = Math.max(0, state.water - 22);
            headline = "Heatwave dried the shallow wells";
            dayScoreDelta -= 18;
        } else if (story.twist.id === "shelling-waves") {
            state.people = Math.max(0, state.people - 4);
            state.ledger.died += 4;
            headline = "Night barrage shook the village";
            dayScoreDelta -= 20;
        } else if (story.twist.id === "galleries-flooded") {
            state.jobs = Math.max(0, Math.round(state.jobs * 0.35));
            headline = "Mine galleries flooded overnight";
            dayScoreDelta -= 25;
        } else if (story.twist.id === "smokestack-lock") {
            state.airQuality = Math.max(10, state.airQuality - 4);
            headline = "Heavy smog settled over the valley";
            dayScoreDelta -= 12;
        }
    }

    // Apply player / mayor action
    if (action.active) {
        const gain = action.power || 1;
        if (story.id === "five-carts") {
            state.buildings += 2 * gain;
            state.homes += 1;
            state.people += 8;
            state.roofedPeople = state.people;
            state.food = Math.min(100, state.food + 8);
            state.ledger.arrived += 7;
            state.ledger.born += 1;
            state.livingScore = Math.min(100, state.livingScore + 6);
            state.savedScore = Math.min(100, state.savedScore + 5);
            dayScoreDelta += 14;
            headline = "Raised cottages and stocked the granary";
        } else if (story.id === "stones-and-bricks") {
            const cleared = Math.min(state.rubble, 28 * gain);
            state.rubble -= cleared;
            state.homes += 2;
            state.buildings += 2;
            state.people += 12;
            state.roofedPeople = Math.min(state.people + 40, state.homes * 18);
            state.ledger.arrived += 10;
            state.ledger.born += 2;
            state.savedScore = Math.min(100, state.savedScore + 7);
            state.livingScore = Math.min(100, state.livingScore + 5);
            dayScoreDelta += 16;
            headline = "Masons rebuilt roofs from salvaged brick";
        } else if (story.id === "the-dry-town") {
            state.buildings += 2 * gain;
            state.homes += 1;
            state.water = Math.min(100, state.water + 10);
            state.people += 9;
            state.ledger.arrived += 8;
            state.ledger.born += 1;
            state.livingScore = Math.min(100, state.livingScore + 6);
            state.savedScore = Math.min(100, state.savedScore + 6);
            dayScoreDelta += 15;
            headline = "Dug shaded cisterns and expanded street";
        } else if (story.id === "between-two-armies") {
            state.buildings += 1;
            state.people += 4;
            state.food = Math.min(100, state.food + 6);
            state.water = Math.min(100, state.water + 6);
            state.ledger.arrived += 3;
            state.ledger.born += 1;
            state.savedScore = Math.min(100, state.savedScore + 8);
            state.livingScore = Math.min(100, state.livingScore + 4);
            dayScoreDelta += 18;
            headline = "Reinforced shelters guided residents through";
        } else if (story.id === "when-the-mine-closes") {
            state.newLivingJobs += 14 * gain;
            state.jobs += 10 * gain;
            state.buildings += 1;
            state.people += 2;
            state.ledger.arrived += 2;
            state.livingScore = Math.min(100, state.livingScore + 5);
            state.savedScore = Math.min(100, state.savedScore + 6);
            dayScoreDelta += 14;
            headline = "Opened workshops and river trade stalls";
        } else if (story.id === "smoke-over-the-city") {
            state.airQuality = Math.min(100, state.airQuality + 8 * gain);
            state.jobs = Math.max(story.start.jobs, state.jobs + 4);
            state.livingScore = Math.min(100, state.livingScore + 7);
            state.savedScore = Math.min(100, state.savedScore + 6);
            dayScoreDelta += 17;
            headline = "Replaced coal stacks with clean turbines";
        }
    } else {
        // Doing nothing lets conditions decay
        state.food = Math.max(0, state.food - 4);
        state.water = Math.max(0, state.water - 5);
        state.livingScore = Math.max(0, state.livingScore - 4);
        state.savedScore = Math.max(0, state.savedScore - 3);
        const leaving = Math.min(state.people, 4);
        state.people -= leaving;
        state.ledger.left += leaving;
        if (story.id === "between-two-armies") {
            const lost = Math.min(state.people, 3);
            state.people -= lost;
            state.ledger.died += lost;
        }
        dayScoreDelta -= 12;
        headline = "Residents waited with no new orders";
    }

    const dayScore = state.people + dayScoreDelta;
    if (dayScore >= state.bestDay.score) {
        state.bestDay = { day, score: dayScore, headline };
    }
    if (dayScore <= state.worstDay.score || state.minute === dt) {
        state.worstDay = { day, score: dayScore, headline };
    }

    state.populationHistory.push({ minute: state.minute, people: state.people });

    // Check goal / time over
    if (state.minute >= state.timeLimitMin) {
        const val = computeGoalMetric(state, story);
        if (val >= story.goal.gold) state.outcome = "gold";
        else if (val >= story.goal.silver) state.outcome = "silver";
        else if (val >= story.goal.bronze) state.outcome = "bronze";
        else state.outcome = "time-over";
    }

    return state;
}

/**
 * Run a full story with a headless mayor (`"active"` reaches bronze+; `"idle"` reaches none).
 */
export function runHeadlessMayor(storyId, mode = "active", data = TOWN_BUILDER_STORIES_DATA) {
    const state = initStoryState(storyId, { gm18Enabled: true }, data);
    while (state.outcome === "ongoing") {
        stepStory(state, 10, { active: mode === "active", power: 1 }, data);
    }
    return buildStorySummary(state, data);
}

/**
 * Build the end-of-story summary report required by GM40.
 */
export function buildStorySummary(state, data = TOWN_BUILDER_STORIES_DATA) {
    const story = data.stories.find((s) => s.id === state.storyId);
    const goalValue = computeGoalMetric(state, story);
    const medals = evaluateAllMedals(
        {
            people: state.people,
            living: state.livingScore,
            saved: state.savedScore
        },
        data
    );
    return {
        storyId: story.id,
        title: story.title,
        outcome: state.outcome,
        goalMetric: story.goal.metric,
        goalValue,
        bronzeTarget: story.goal.bronze,
        twistTriggered: state.twistTriggered,
        thenVsNow: {
            startBuildings: story.start.buildings,
            endBuildings: state.buildings,
            startPeople: story.start.people,
            endPeople: state.people,
            startAirQuality: story.start.airQuality,
            endAirQuality: state.airQuality
        },
        populationHistory: state.populationHistory,
        ledger: { ...state.ledger },
        bestDay: { ...state.bestDay },
        worstDay: { ...state.worstDay },
        medals
    };
}

/**
 * Save/load helpers.
 */
export function serializeStoryState(state) {
    return JSON.stringify(state);
}

export function deserializeStoryState(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        ledger: { ...parsed.ledger },
        populationHistory: (parsed.populationHistory || []).map((p) => ({ ...p })),
        bestDay: { ...parsed.bestDay },
        worstDay: { ...parsed.worstDay },
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
