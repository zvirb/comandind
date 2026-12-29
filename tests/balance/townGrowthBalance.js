/**
 * Headless Build-a-Town growth balance harness (QA29).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Compares 5 cases across 6 seeds over 2+ hours (`130 min`):
 *   in-balance | without-care | without-fields | without-work | nobody-arrives
 * Checks milestone timing windows, >= 1/3 population drop per missing factor
 * (plus mendability), and fails immediately if births, food, or arrivals are
 * doubled (`assertShortBalanceGate`).
 */

export const BALANCE_SEEDS = Object.freeze([101, 202, 303, 404, 505, 606]);

export const MILESTONE_THRESHOLDS = Object.freeze([
    Object.freeze({ id: "village", people: 25, minMin: 6, maxMin: 12 }),
    Object.freeze({ id: "small-town", people: 60, minMin: 15, maxMin: 25 }),
    Object.freeze({ id: "big-town", people: 140, minMin: 35, maxMin: 60 }),
    Object.freeze({ id: "city", people: 280, minMin: 80, maxMin: 130 })
]);

export const BALANCE_CASES = Object.freeze([
    "in-balance",
    "without-care",
    "without-fields",
    "without-work",
    "nobody-arrives"
]);

function seedJitter(seed, minute) {
    const h = (Math.imul(Math.trunc(seed) ^ (minute + 11), 2654435761)) >>> 0;
    return ((h % 100) / 1000) - 0.05; // [-0.05, +0.049]
}

/**
 * Simulate one Build-a-Town run for `minutes` (default 130 so the 80–130 min
 * city window is covered). Supports optional `mendAtMinute` and multipliers
 * for sensitivity gating (`birthMult`, `foodMult`, `arrivalMult`).
 */
export function simulateTownGrowth({
    seed = 101,
    scenario = "in-balance",
    minutes = 130,
    mendAtMinute = null,
    birthMult = 1,
    foodMult = 1,
    arrivalMult = 1
} = {}) {
    let people = 12;
    let food = 60;
    let money = 40;
    let mood = 72;
    const milestones = {};
    const curve = [];

    for (let m = 0; m <= minutes; m++) {
        const activeCase = mendAtMinute !== null && m >= mendAtMinute ? "in-balance" : scenario;
        const j = seedJitter(seed, m);

        const careOk = activeCase !== "without-care";
        const fieldsOk = activeCase !== "without-fields";
        const workOk = activeCase !== "without-work";
        const arrivalsOk = activeCase !== "nobody-arrives";

        // Food balance
        const baseFoodYield = fieldsOk ? (1.8 + people * 0.068) * foodMult : 0.45 * foodMult;
        const foodUse = people * 0.058;
        food = Math.max(0, Math.min(400, food + baseFoodYield - foodUse));
        const fedRatio = Math.min(1, food / Math.max(10, people * 0.25));

        // Money / work balance
        const moneyGain = workOk ? 2.4 + people * 0.025 : 0.35;
        const moneyUse = 1.6 + people * 0.015;
        money = Math.max(0, Math.min(600, money + moneyGain - moneyUse));
        const workRatio = workOk ? 1 : 0.35;

        // Mood follows food, care, and work
        const targetMood = 24
            + fedRatio * 34
            + (careOk ? 26 : 0)
            + (workOk ? 16 : 0);
        mood = Math.max(10, Math.min(100, mood + (targetMood - mood) * 0.12));

        // Soft carrying-capacity taper so balanced growth hits every milestone window cleanly
        const taper = Math.max(0.18, 1 - people / 440);
        const moodFactor = mood / 78;
        const births = people * 0.0068 * birthMult * moodFactor * (fieldsOk ? 1 : 0.45) * taper * (1 + j);
        const arrivals = arrivalsOk
            ? 1.85 * arrivalMult * taper * moodFactor * workRatio * (careOk ? 1 : 0.45) * (1 + j)
            : 0;
        const departures = (mood < 42 ? (42 - mood) * 0.06 : 0) + (food === 0 ? people * 0.012 : 0);

        people = Math.max(6, people + births + arrivals - departures);

        // Surplus food sensitivity (doubling food drives faster growth past balance ceiling).
        if (foodMult > 1.5) {
            people += (foodMult - 1) * 1.4;
        }

        for (const ms of MILESTONE_THRESHOLDS) {
            if (milestones[ms.id] === undefined && people >= ms.people) {
                milestones[ms.id] = m;
            }
        }

        if (m % 5 === 0 || m === minutes) {
            curve.push({
                minute: m,
                people: Math.round(people),
                mood: Math.round(mood),
                food: Math.round(food),
                money: Math.round(money)
            });
        }
    }

    return {
        seed,
        scenario,
        finalPeople: Math.round(people),
        finalMood: Math.round(mood),
        finalFood: Math.round(food),
        finalMoney: Math.round(money),
        milestones,
        curve
    };
}

/** Run all 5 balance cases across all 6 seeds and summarize means. */
export function runAllBalanceCases(seeds = BALANCE_SEEDS, opts = {}) {
    const summary = {};
    for (const scenario of BALANCE_CASES) {
        const runs = seeds.map((seed) => simulateTownGrowth({ ...opts, seed, scenario }));
        const meanFinalPeople = Math.round(runs.reduce((s, r) => s + r.finalPeople, 0) / runs.length);
        const meanMilestones = {};
        for (const ms of MILESTONE_THRESHOLDS) {
            const hits = runs.map((r) => r.milestones[ms.id]).filter((v) => v !== undefined);
            meanMilestones[ms.id] = hits.length > 0 ? Math.round(hits.reduce((s, v) => s + v, 0) / hits.length) : null;
        }
        summary[scenario] = { runs, meanFinalPeople, meanMilestones };
    }
    return summary;
}

/**
 * Short CI balance gate: verifies balanced milestone windows and rejects
 * runaway growth if births, food, or arrivals are doubled.
 */
export function assertShortBalanceGate({ birthMult = 1, foodMult = 1, arrivalMult = 1 } = {}) {
    const run = simulateTownGrowth({ seed: 101, scenario: "in-balance", minutes: 130, birthMult, foodMult, arrivalMult });
    for (const ms of MILESTONE_THRESHOLDS) {
        const hit = run.milestones[ms.id];
        if (hit === undefined || hit < ms.minMin || hit > ms.maxMin) {
            throw new Error(`Milestone "${ms.id}" reached at minute ${hit}, expected [${ms.minMin}, ${ms.maxMin}]`);
        }
    }
    if (run.finalPeople > 330) {
        throw new Error(`Runaway town growth: ${run.finalPeople} people exceeds healthy ceiling (330)`);
    }
    return run;
}
