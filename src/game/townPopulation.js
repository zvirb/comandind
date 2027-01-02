/**
 * Where people come from: households that arrive, have children, grow old and
 * leave (TW33).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * One game day (24 minutes = 1440s) represents ~8 years:
 *   - children: 1 day -> pupils
 *   - pupils:   1 day -> workers
 *   - workers:  6 days -> elders
 * 1950 rates (24.1 births / 9.6 deaths per 1000/yr) -> ~19.28 births & ~7.68
 * deaths per 100 people per game day.
 */

export const GAME_DAY_SEC = 1440; // 24 minutes

export const HOUSING_CAPACITY = Object.freeze({
    home: 5,
    flats: 12,
    "high-block": 30
});

export const ARRIVAL_RATE_PER_MIN = Object.freeze({
    cut: 0,
    track: 4,
    gravel: 6,
    bus: 8,
    rail: 16,
    "great-station": 24
});

export const RATES_1950 = Object.freeze({
    birthsPer100PerDay: 24.1 * 0.8,  // ~19.28
    deathsPer100PerDay: 9.6 * 0.8    // ~7.68
});

export function totalPopulation(pop) {
    if (!pop) return 0;
    return (pop.children | 0) + (pop.pupils | 0) + (pop.workers | 0) + (pop.elders | 0);
}

/** Calculate housing capacity for a town from its laid-out buildings. */
export function housingCapacityOf(town) {
    const buildings = town?.layout?.buildings;
    if (!Array.isArray(buildings) || buildings.length === 0) return 30;
    let cap = 0;
    for (const b of buildings) {
        if (!b || b.health <= 0) continue;
        if (b.category === "homes" || b.role === "home" || b.role === "tent") {
            if (b.role === "tent" || b.buildingType === "family-tent") {
                cap += 2;
            } else {
                cap += HOUSING_CAPACITY[b.housingTier || b.buildingType] || b.housingCapacity || HOUSING_CAPACITY.home;
            }
        }
    }
    return Math.max(5, cap);
}

/** Initialize integer demographic state for one town. */
export function initTownPopulation(town, {
    children = 4,
    pupils = 4,
    workers = 10,
    elders = 2,
    jobs = 16,
    mood = 65,
    linkType = "track",
    hasClinic = false
} = {}) {
    const pop = {
        children: Math.max(0, Math.floor(children)),
        pupils: Math.max(0, Math.floor(pupils)),
        workers: Math.max(0, Math.floor(workers)),
        elders: Math.max(0, Math.floor(elders)),
        households: Math.max(1, Math.ceil((children + pupils + workers + elders) / 4)),
        jobs: Math.max(0, Math.floor(jobs)),
        mood: Math.max(0, Math.min(100, mood)),
        linkType: linkType in ARRIVAL_RATE_PER_MIN ? linkType : "track",
        hasClinic: Boolean(hasClinic),
        accum: { birth: 0, death: 0, pupilAge: 0, workerAge: 0, elderAge: 0, arrive: 0, leave: 0 },
        totals: { births: 0, deaths: 0, arrivals: 0, refugees: 0, returningSoldiers: 0, departed: 0 },
        departureCauses: { "no-work": 0, "no-food": 0, danger: 0, "no-home": 0 }
    };
    if (town) town.populationState = pop;
    return pop;
}

function addPeople(pop, count, bucket = "workers") {
    const n = Math.max(0, Math.floor(count));
    if (n <= 0) return 0;
    if (bucket === "children") pop.children += n;
    else if (bucket === "pupils") pop.pupils += n;
    else if (bucket === "elders") pop.elders += n;
    else pop.workers += n;
    pop.households = Math.max(0, Math.ceil(totalPopulation(pop) / 4));
    return n;
}

function removePeople(pop, count, cause = "no-work") {
    let left = Math.max(0, Math.floor(count));
    let removed = 0;
    for (const key of ["workers", "pupils", "children", "elders"]) {
        if (left <= 0) break;
        const take = Math.min(pop[key], left);
        pop[key] -= take;
        left -= take;
        removed += take;
    }
    if (removed > 0) {
        pop.totals.departed += removed;
        if (cause in pop.departureCauses) pop.departureCauses[cause] += removed;
        pop.households = Math.max(0, Math.ceil(totalPopulation(pop) / 4));
    }
    return removed;
}

/** Add refugees fleeing a lost town. */
export function addTownRefugees(town, count) {
    if (!town?.populationState) initTownPopulation(town);
    const pop = town.populationState;
    const n = Math.max(0, Math.floor(count));
    const c = Math.floor(n * 0.25);
    const p = Math.floor(n * 0.2);
    const w = n - c - p;
    addPeople(pop, c, "children");
    addPeople(pop, p, "pupils");
    addPeople(pop, w, "workers");
    pop.totals.refugees += n;
    return n;
}

/** Add soldiers returning home after war service. */
export function addReturningSoldiers(town, count) {
    if (!town?.populationState) initTownPopulation(town);
    const pop = town.populationState;
    const n = addPeople(pop, count, "workers");
    pop.totals.returningSoldiers += n;
    return n;
}

/**
 * Step a town's population by `dtSec` seconds with deterministic integer
 * accumulators (births, deaths, aging, arrivals, and departures by cause).
 */
export function stepTownPopulation(town, dtSec, { danger = false } = {}) {
    if (!town) return null;
    if (!town.populationState) initTownPopulation(town);
    const pop = town.populationState;
    const dt = Math.max(0, Number(dtSec) || 0);
    if (dt === 0) return pop;

    const total = totalPopulation(pop);
    const cap = housingCapacityOf(town);
    const days = dt / GAME_DAY_SEC;
    const minutes = dt / 60;

    const hungry = Number(town.food ?? 60) <= 0;
    const cold = town.lit === false;

    // 1. Aging (children 1d -> pupils 1d -> workers 6d -> elders)
    pop.accum.pupilAge += pop.children * days;
    if (pop.accum.pupilAge >= 1) {
        const move = Math.min(pop.children, Math.floor(pop.accum.pupilAge));
        pop.children -= move;
        pop.pupils += move;
        pop.accum.pupilAge -= move;
    }

    pop.accum.workerAge += pop.pupils * days;
    if (pop.accum.workerAge >= 1) {
        const move = Math.min(pop.pupils, Math.floor(pop.accum.workerAge));
        pop.pupils -= move;
        pop.workers += move;
        pop.accum.workerAge -= move;
    }

    pop.accum.elderAge += pop.workers * (days / 6);
    if (pop.accum.elderAge >= 1) {
        const move = Math.min(pop.workers, Math.floor(pop.accum.elderAge));
        pop.workers -= move;
        pop.elders += move;
        pop.accum.elderAge -= move;
    }

    // 2. Births & deaths (1950 rates modified by hunger, cold, missing clinic)
    const birthMult = hungry ? 0.25 : cold ? 0.7 : 1.0;
    const deathMult = (hungry ? 2.2 : 1.0) * (cold ? 1.3 : 1.0) * (pop.hasClinic ? 0.85 : 1.15);

    if (total > 0 && total < cap) {
        pop.accum.birth += (total / 100) * RATES_1950.birthsPer100PerDay * birthMult * days;
        if (pop.accum.birth >= 1) {
            const births = Math.min(cap - total, Math.floor(pop.accum.birth));
            pop.children += births;
            pop.totals.births += births;
            pop.accum.birth -= births;
        }
    }

    if (total > 0) {
        pop.accum.death += (total / 100) * RATES_1950.deathsPer100PerDay * deathMult * days;
        if (pop.accum.death >= 1) {
            let die = Math.floor(pop.accum.death);
            pop.accum.death -= die;
            for (const key of ["elders", "workers", "pupils", "children"]) {
                if (die <= 0) break;
                const take = Math.min(pop[key], die);
                pop[key] -= take;
                pop.totals.deaths += take;
                die -= take;
            }
        }
    }

    // 3. Arrivals: households of 3..5 arrive when free home + free job + mood > 50
    const curTotal = totalPopulation(pop);
    const freeHome = cap - curTotal;
    const freeJob = pop.jobs - pop.workers;
    const linkCap = ARRIVAL_RATE_PER_MIN[pop.linkType] ?? 0;
    if (freeHome >= 3 && freeJob >= 1 && pop.mood > 50 && !hungry && !danger && linkCap > 0) {
        pop.accum.arrive += linkCap * minutes;
        if (pop.accum.arrive >= 3) {
            const batch = Math.min(freeHome, 5, Math.floor(pop.accum.arrive));
            if (batch >= 3) {
                addPeople(pop, batch, "workers");
                pop.totals.arrivals += batch;
                pop.accum.arrive -= batch;
            }
        }
    }

    // 4. Departures by explicit cause
    let cause = null;
    if (danger) cause = "danger";
    else if (hungry) cause = "no-food";
    else if (curTotal > cap) cause = "no-home";
    else if (pop.workers > pop.jobs + 4) cause = "no-work";

    if (cause && curTotal > 0) {
        const ratePerMin = cause === "danger" ? 3 : cause === "no-food" ? 2.5 : cause === "no-home" ? 2 : 1;
        pop.accum.leave += ratePerMin * minutes;
        if (pop.accum.leave >= 1) {
            const leave = Math.min(curTotal, Math.floor(pop.accum.leave));
            removePeople(pop, leave, cause);
            pop.accum.leave -= leave;
        }
    }

    pop.households = Math.max(0, Math.ceil(totalPopulation(pop) / 4));
    return pop;
}

export function stepAllTownPopulations(match, dtSec, { dangerByTown = null } = {}) {
    if (!match || !Array.isArray(match.neutralTowns)) return;
    for (const town of match.neutralTowns) {
        if (!town) continue;
        stepTownPopulation(town, dtSec, { danger: Boolean(dangerByTown?.[town.id]) });
    }
}
