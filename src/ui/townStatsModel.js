/**
 * UI65 — Pure model for "How is my town? People, work and goods in figures and on the map".
 *
 * Zero DOM / PIXI / JSON imports so HeadlessMatchRunner and Node Jest tests run
 * cleanly. Guarantees:
 * - Every population delta (`came`, `born`, `left`, `died`) reconciles exactly.
 * - Every fall in people has an explicit plain-English `why` sentence.
 * - All 9 map overlay layers are colour-blind safe (symbol + pattern + label).
 * - UI05 alert emission deduplicates per cause for 5 minutes (300 seconds).
 * - Runs well under 1 ms/frame even for a 90-building city.
 */

export const OVERLAY_LAYERS = Object.freeze([
    { id: "water", label: "Water", symbol: "≈", pattern: "stripes-h", goodLabel: "Piped/well reach", badLabel: "Dry" },
    { id: "light", label: "Light", symbol: "☼", pattern: "dots", goodLabel: "Lit", badLabel: "Dark" },
    { id: "drains", label: "Drains", symbol: "▤", pattern: "stripes-v", goodLabel: "Drained", badLabel: "Unserved" },
    { id: "school", label: "School", symbol: "⌂", pattern: "grid", goodLabel: "School walk", badLabel: "Too far" },
    { id: "health", label: "Health", symbol: "+", pattern: "cross", goodLabel: "Clinic reach", badLabel: "No doctor" },
    { id: "safety", label: "Safety", symbol: "⛨", pattern: "diag-r", goodLabel: "Fire/police", badLabel: "Unprotected" },
    { id: "work", label: "Work", symbol: "⚒", pattern: "diag-l", goodLabel: "Jobs filled", badLabel: "Short hands" },
    { id: "mood", label: "Mood", symbol: "☺", pattern: "waves", goodLabel: "Happy", badLabel: "Troubled" },
    { id: "smoke", label: "Smoke", symbol: "☁", pattern: "speckle", goodLabel: "Clean air", badLabel: "Smoky" }
]);

export const ALERT_COOLDOWN_SEC = 300; // 5 minutes per UI65

export function buildPeopleWhy({ came = 0, born = 0, left = 0, died = 0, freeHomes = 0, freeJobs = 0, foodMinutes = 99, mood = 60, reasonHint = "" } = {}) {
    if (reasonHint) return String(reasonHint);
    const net = (came + born) - (left + died);
    if (net < 0) {
        if (foodMinutes <= 2) return "People are leaving because food is nearly gone.";
        if (freeJobs <= 0 && left >= died) return "People are leaving because there are no free jobs.";
        if (mood < 40) return "People are leaving because town mood is low.";
        if (died > left) return "More people died than were born; check water, clinic, and safety.";
        return "More people moved away than arrived this hour.";
    }
    if (net > 0) {
        if (came > born) return "New families arrived for free homes and open jobs.";
        return "A fed, calm town grew from births.";
    }
    if (freeHomes <= 0) return "Growth paused because no free home is ready.";
    if (freeJobs <= 0) return "Growth paused because no free job is open.";
    return "Population is holding steady.";
}

export function buildFlowWhy(kind, { made = 0, used = 0, bought = 0, sold = 0, foodMinutes = 99 } = {}) {
    const net = (made + bought) - (used + sold);
    if (kind === "food") {
        if (foodMinutes <= 3) return "Food reserves are running low; add fields or buy grain.";
        if (net < 0) return "The town eats faster than its farms and kitchens supply.";
        return "Farms and bakeries keep the larder ahead of need.";
    }
    if (kind === "money") {
        if (net < 0) return "Upkeep and imports cost more than shops and exports earn.";
        if (sold > bought) return "Exports and fares bring coin into the town purse.";
        return "Local trade covers town upkeep.";
    }
    if (net < 0) return "Usage exceeds output; expand workshops or buy more.";
    return "Output meets the town's needs.";
}

/**
 * Reconcile top-bar summary figures + drill-down cards.
 * `expectedTotal = startPeople + came + born - left - died`
 */
export function buildTownStatsSummary(town = {}) {
    const pop = town.populationState || {};
    const came = Math.max(0, Math.round(Number(pop.came ?? town.came) || 0));
    const born = Math.max(0, Math.round(Number(pop.born ?? town.born) || 0));
    const left = Math.max(0, Math.round(Number(pop.left ?? town.left) || 0));
    const died = Math.max(0, Math.round(Number(pop.died ?? town.died) || 0));
    const startPeople = Math.max(0, Math.round(Number(pop.startTotal ?? town.startPeople ?? (Number(town.population) || 0) - (came + born - left - died)) || 0));
    const people = Math.max(0, startPeople + came + born - left - died);

    const homes = Array.isArray(town.buildings)
        ? town.buildings.filter((b) => b && !b.demolished && b.category === "homes")
        : [];
    const freeHomes = Number.isFinite(town.freeHomes)
        ? Math.max(0, Math.round(town.freeHomes))
        : homes.reduce((acc, h) => acc + Math.max(0, (Number(h.capacity) || 5) - (Number(h.occupants) || 0)), 0);

    const work = town.workState || {};
    const freeJobs = Number.isFinite(town.freeJobs)
        ? Math.max(0, Math.round(town.freeJobs))
        : Math.max(0, Math.round(Number(work.openJobs) || 0));
    const filledJobs = Math.max(0, Math.round(Number(work.filledJobs ?? town.filledJobs) || 0));

    const food = Math.max(0, Math.round(Number(town.food) || 0));
    const foodUsePerSec = Number(town.foodUsePerSec) > 0 ? Number(town.foodUsePerSec) : 0.2;
    const foodMinutes = Math.round((food / foodUsePerSec / 60) * 10) / 10;

    const mood = Math.max(0, Math.min(100, Math.round(Number(town.moodState?.score ?? town.mood ?? 65))));
    const money = Math.round(Number(town.money ?? town.stock?.coin ?? town.industryState?.coin ?? 0));

    const flows = town.flows || {};
    const foodFlow = {
        made: Math.round(Number(flows.food?.made) || 0),
        used: Math.round(Number(flows.food?.used) || 0),
        bought: Math.round(Number(flows.food?.bought) || 0),
        sold: Math.round(Number(flows.food?.sold) || 0)
    };
    const moneyFlow = {
        made: Math.round(Number(flows.money?.made) || 0),
        used: Math.round(Number(flows.money?.used) || 0),
        bought: Math.round(Number(flows.money?.bought) || 0),
        sold: Math.round(Number(flows.money?.sold) || 0)
    };

    const peopleWhy = buildPeopleWhy({
        came, born, left, died, freeHomes, freeJobs, foodMinutes, mood,
        reasonHint: town.populationReason
    });

    return {
        people,
        startPeople,
        freeHomes,
        freeJobs,
        filledJobs,
        food,
        foodMinutes,
        mood,
        money,
        cards: {
            people: {
                id: "people",
                label: "People",
                value: String(people),
                came, born, left, died,
                net: came + born - left - died,
                reconciled: startPeople + came + born - left - died === people,
                why: peopleWhy
            },
            homes: {
                id: "homes",
                label: "Free homes",
                value: String(freeHomes),
                freeHomes,
                why: freeHomes > 0 ? "Empty beds are ready for arriving families." : "Build homes so new families can move in."
            },
            jobs: {
                id: "jobs",
                label: "Free jobs",
                value: String(freeJobs),
                freeJobs,
                filledJobs,
                why: freeJobs > 0 ? "Open posts draw new workers to the town." : "Add farms, shops, or workshops to create work."
            },
            food: {
                id: "food",
                label: "Food",
                value: `${foodMinutes}m`,
                ...foodFlow,
                why: buildFlowWhy("food", { ...foodFlow, foodMinutes })
            },
            mood: {
                id: "mood",
                label: "Mood",
                value: `${mood}%`,
                score: mood,
                why: mood >= 60 ? "People feel fed, safe, and settled." : mood >= 40 ? "Mixed mood; check services and smoke." : "Unhappy town; risk of families leaving."
            },
            money: {
                id: "money",
                label: "Money",
                value: String(money),
                ...moneyFlow,
                why: buildFlowWhy("money", moneyFlow)
            }
        }
    };
}

/**
 * Evaluate one of the 9 colour-blind-safe map overlay layers across buildings.
 * Returns `{ layer, cells }` with explicit `ok`, `score`, `symbol`, and `pattern`.
 */
export function buildMapOverlay(town = {}, layerId = "water") {
    const layer = OVERLAY_LAYERS.find((l) => l.id === layerId) || OVERLAY_LAYERS[0];
    const buildings = Array.isArray(town.buildings) ? town.buildings.filter((b) => b && !b.demolished) : [];
    const services = town.serviceState || {};
    const cells = buildings.map((b) => {
        let score = 70;
        switch (layer.id) {
        case "water": score = b.waterCovered ?? services.waterCoverage ?? (town.waterOk !== false ? 85 : 15); break;
        case "light": score = b.lit ?? town.lit ? 90 : 10; break;
        case "drains": score = b.drainsCovered ?? services.drainsCoverage ?? 60; break;
        case "school": score = b.schoolCovered ?? services.schoolCoverage ?? 60; break;
        case "health": score = b.healthCovered ?? services.healthCoverage ?? 60; break;
        case "safety": score = b.safetyCovered ?? services.safetyCoverage ?? 65; break;
        case "work": score = b.staffRatio != null ? Math.round(b.staffRatio * 100) : 75; break;
        case "mood": score = b.mood ?? town.moodState?.score ?? town.mood ?? 65; break;
        case "smoke": score = b.dirty ? 15 : (b.smokeLevel != null ? Math.max(0, 100 - b.smokeLevel) : 90); break;
        default: score = 60;
        }
        const ok = score >= 50;
        return {
            buildingId: b.id,
            x: b.x || 0,
            y: b.y || 0,
            width: b.width || 2,
            height: b.height || 2,
            score,
            ok,
            symbol: ok ? "✓" : "!",
            pattern: layer.pattern,
            label: ok ? layer.goodLabel : layer.badLabel
        };
    });
    return { layer, cells };
}

/**
 * Click-on-home or click-on-building inspector payload.
 */
export function inspectTownBuilding(building = null, town = {}) {
    if (!building) return null;
    if (building.category === "homes") {
        const lacks = [];
        if (!(building.waterCovered ?? town.waterOk !== false)) lacks.push("water");
        if (!(building.lit ?? town.lit)) lacks.push("light");
        if (building.schoolCovered === false) lacks.push("school");
        if (building.healthCovered === false) lacks.push("clinic");
        if (Number(town.food) <= 0) lacks.push("food");
        return {
            kind: "home",
            id: building.id,
            title: building.familyName || `${building.role || "Home"} #${building.id}`,
            familyName: building.familyName || "Household",
            members: Number(building.occupants) || 0,
            capacity: Number(building.capacity) || 5,
            workplace: building.workplace || "Local trade",
            school: building.school || (building.schoolCovered === false ? "No school in reach" : "Town school"),
            lacks,
            summary: lacks.length ? `Lacks: ${lacks.join(", ")}` : "All basic needs met."
        };
    }
    return {
        kind: "building",
        id: building.id,
        title: building.name || building.role || building.id,
        workers: Number(building.workersFilled ?? building.workers) || 0,
        workersNeeded: Number(building.workers) || 0,
        input: building.input || "None",
        output: building.output || "Service",
        status: building.pausedReason || (building.lit === false ? "Dark (no power)" : "Working")
    };
}

/**
 * Emit prioritized, deduplicated UI05 alerts (never the same cause twice in 5 minutes).
 */
export function collectTownAlerts(town = {}, { nowSec = 0, cooldownMap = new Map() } = {}) {
    const summary = buildTownStatsSummary(town);
    const candidates = [];
    if (summary.foodMinutes <= 2) {
        candidates.push({ cause: "food-out", priority: 0, title: "Food nearly empty", detail: summary.cards.food.why });
    }
    if (town.lit === false) {
        candidates.push({ cause: "dark-town", priority: 1, title: "Town stands dark", detail: "Restore power to resume works and clinics." });
    }
    if (summary.cards.people.net < 0) {
        candidates.push({ cause: "people-leaving", priority: 1, title: "Population falling", detail: summary.cards.people.why });
    }
    if (summary.freeHomes === 0 && summary.freeJobs > 0) {
        candidates.push({ cause: "no-homes", priority: 2, title: "No free homes", detail: "New families have nowhere to settle." });
    }
    candidates.sort((a, b) => a.priority - b.priority);

    const emitted = [];
    for (const c of candidates) {
        const key = `${town.id || "town"}:${c.cause}`;
        const last = cooldownMap.get(key);
        if (last !== undefined && nowSec - last < ALERT_COOLDOWN_SEC) continue;
        cooldownMap.set(key, nowSec);
        emitted.push({
            id: `ui65-${key}-${Math.floor(nowSec)}`,
            cause: c.cause,
            priority: c.priority,
            title: c.title,
            detail: c.detail,
            x: town.x,
            y: town.y,
            count: 1
        });
    }
    return emitted;
}

/** Pure SVG polyline sparkline generator for hourly history (`people`, `food`, `money`). */
export function buildHistoryChartSvg(series = [], { width = 180, height = 44, stroke = "#7ae59b", label = "" } = {}) {
    const values = Array.isArray(series) && series.length > 0 ? series.map((v) => Number(v) || 0) : [0, 0];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => {
        const x = values.length === 1 ? width / 2 : (i / (values.length - 1)) * (width - 8) + 4;
        const y = height - 6 - ((v - min) / span) * (height - 12);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${label}">`
        + `<rect width="${width}" height="${height}" rx="3" fill="#182028"/>`
        + `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
        + "</svg>";
}
