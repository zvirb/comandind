/**
 * UI64 — Pure view-model for "The mayor's building card: streets, plots and
 * every civilian building".
 *
 * Zero DOM / PIXI / JSON imports. Uses `TOWN_TECH_TREE` (`townTechData.js`)
 * and `UI56` shortage helpers (`shortageHighlight.js`).
 */

import { TOWN_TECH_TREE } from "../game/townTechData.js";
import { SHORTAGE_STRINGS } from "./kit/shortageHighlight.js";

export const PAGE_SIZE = 12; // 8-12 tiles at a time so 269 buildings are never a wall of icons
export const BRANCH_IDS = Object.freeze(Object.keys(TOWN_TECH_TREE.branches));

export const STEP_NAMES = Object.freeze({
    0: "camp",
    1: "village",
    2: "small-town",
    3: "big-town",
    4: "city"
});

const STEP_NUM = Object.freeze({
    camp: 0,
    village: 1,
    "small-town": 2,
    "big-town": 3,
    city: 4,
    "major-city": 4
});

export const ZONE_TOOLS = Object.freeze(["homes", "shops", "workshops", "free", "nothing"]);
export const STREET_TOOL_WIDTHS = Object.freeze([1, 2, 3]);
export const ROAD_TOOL_GRADES = Object.freeze(["cart-track", "gravel-road", "asphalt-road"]);

const SERVES_LABEL = Object.freeze({
    home: "Families",
    food: "Food supply",
    water: "Water & light",
    work: "Workers & trade",
    shop: "Residents & visitors",
    care: "Sick & safety",
    mind: "Pupils & community",
    way: "Arrivals & freight",
    mine: "Ore & stone"
});

const PLAN_MAP = new Map(TOWN_TECH_TREE.plans.map((p) => [p.id, p]));
const STEP_MAP = new Map(TOWN_TECH_TREE.steps.map((s) => [s.step, s]));

function humanize(id) {
    return String(id || "")
        .split("-")
        .filter(Boolean)
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(" ");
}

function stepNumberOf(step) {
    if (typeof step === "number") return Math.max(0, Math.min(4, step));
    return STEP_NUM[step] ?? 0;
}

export function isBuildingInRegion(building, region = "temperate") {
    const ca = building?.climateArt;
    if (!ca || typeof ca !== "object" || Object.keys(ca).length === 0) return true;
    return Array.isArray(ca[region]) && ca[region].length > 0;
}

export function formatBuildingCost(cost = {}) {
    const parts = [];
    if (cost.wood > 0) parts.push(`${cost.wood}W`);
    if (cost.stone > 0) parts.push(`${cost.stone}S`);
    if (cost.bricks > 0) parts.push(`${cost.bricks}B`);
    if (cost.steel > 0) parts.push(`${cost.steel}St`);
    return parts.length ? parts.join(" ") : "Free";
}

function toTile(b, { currentStepNum, knownPlans, stoppedBuilds }) {
    const plan = PLAN_MAP.get(b.plan);
    const stepMeta = STEP_MAP.get(b.step);
    const unlockedByStep = b.step <= currentStepNum;
    const unlockedByPlan = !knownPlans || knownPlans.has(b.plan);
    const locked = !unlockedByStep || !unlockedByPlan;
    let lockedReason = null;
    if (!unlockedByStep) {
        lockedReason = `Unlocks at ${stepMeta?.name || STEP_NAMES[b.step] || `step ${b.step}`}`;
    } else if (!unlockedByPlan) {
        lockedReason = `Needs plan: ${plan?.name || b.plan}`;
    }

    const stopped = stoppedBuilds?.[b.id] || null;
    let stoppedKind = null;
    let stoppedText = null;
    if (stopped?.kind === "power") {
        stoppedKind = "power";
        stoppedText = SHORTAGE_STRINGS.stoppedPower;
    } else if (stopped?.kind === "shortage") {
        stoppedKind = "shortage";
        stoppedText = `${humanize(b.id)}: ${stopped.missing || "materials"} missing`;
    }

    return {
        id: b.id,
        name: humanize(b.id),
        branch: b.branch,
        step: b.step,
        plan: b.plan,
        role: b.role,
        jobs: Number(b.jobs) || 0,
        serves: SERVES_LABEL[b.role] || "Town",
        cost: { ...(b.cost || {}) },
        costText: formatBuildingCost(b.cost),
        artRef: b.art?.[0] || b.id,
        locked,
        lockedReason,
        isTownMine: b.id === "town-mine" || b.id === "coal-gallery" || b.id === "town-pit" || b.id === "winding-tower",
        stoppedKind,
        stoppedText
    };
}

/**
 * Filter the 269 civilian buildings into 8-12 tiles for a branch, region, and step
 * (showing the next locked step greyed out with its exact requirement), or search
 * by name across all branches.
 */
export function buildMayorCatalogView({
    branch = "homes",
    region = "temperate",
    step = "camp",
    search = "",
    page = 0,
    pageSize = PAGE_SIZE,
    knownPlans = null,
    stoppedBuilds = {}
} = {}) {
    const currentStepNum = stepNumberOf(step);
    const knownSet = Array.isArray(knownPlans) ? new Set(knownPlans) : (knownPlans instanceof Set ? knownPlans : null);
    const q = String(search || "").trim().toLowerCase();
    const safePageSize = Math.max(8, Math.min(12, Math.round(Number(pageSize) || PAGE_SIZE)));

    let matching = TOWN_TECH_TREE.buildings.filter((b) => isBuildingInRegion(b, region));
    if (q) {
        matching = matching.filter((b) => {
            const name = humanize(b.id).toLowerCase();
            return b.id.toLowerCase().includes(q) || name.includes(q);
        });
    } else {
        matching = matching.filter((b) => b.branch === branch && b.step <= currentStepNum + 1);
    }

    // Unlocked first, then next-locked sorted by step and name.
    matching.sort((a, b) => {
        const aLock = a.step > currentStepNum ? 1 : 0;
        const bLock = b.step > currentStepNum ? 1 : 0;
        if (aLock !== bLock) return aLock - bLock;
        if (a.step !== b.step) return a.step - b.step;
        return a.id.localeCompare(b.id);
    });

    const total = matching.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const clampedPage = Math.max(0, Math.min(totalPages - 1, Math.round(Number(page) || 0)));
    const slice = matching.slice(clampedPage * safePageSize, clampedPage * safePageSize + safePageSize);

    return {
        branch,
        region,
        step: STEP_NAMES[currentStepNum] || "camp",
        stepNum: currentStepNum,
        search: q,
        page: clampedPage,
        totalPages,
        totalMatching: total,
        tiles: slice.map((b) => toTile(b, { currentStepNum, knownPlans: knownSet, stoppedBuilds })),
        tools: {
            streetWidths: [...STREET_TOOL_WIDTHS],
            roadGrades: [...ROAD_TOOL_GRADES],
            railwayUnlocked: currentStepNum >= 3,
            zones: [...ZONE_TOOLS],
            bridgesAllowed: currentStepNum >= 1,
            demolishAllowed: true
        }
    };
}

/** Top 3 recommended buildings under `People ask for` based on current town needs. */
export function getPeopleAskForRecommendations(needs = {}) {
    const candidates = [];
    if ((needs.water ?? 100) < 50) candidates.push({ id: "covered-well", name: "Covered Well", reason: "Low water reach" });
    if ((needs.food ?? 100) < 50) candidates.push({ id: "town-farm", name: "Town Farm", reason: "Food stock falling" });
    if ((needs.homes ?? 100) < 50) candidates.push({ id: "terrace-house", name: "Terrace House", reason: "Families need homes" });
    if ((needs.health ?? 100) < 50) candidates.push({ id: "small-clinic", name: "Small Clinic", reason: "No clinic within reach" });
    if ((needs.light ?? 100) < 50) candidates.push({ id: "town-power-plant", name: "Town Power Plant", reason: "Town stands dark" });
    if ((needs.school ?? 100) < 50) candidates.push({ id: "school", name: "School", reason: "Children need a school" });
    if ((needs.jobs ?? 100) < 50) candidates.push({ id: "smithy", name: "Smithy", reason: "Open more local jobs" });
    return candidates.slice(0, 3);
}

/**
 * Shared reach calculator: exact same function drives both the pre-placement
 * highlight preview (`reachShown`) AND the live applied service reach (`reachGiven`).
 */
export function computeBuildingReachPreview({ x = 0, y = 0, reachTiles = 10, streets = [], homes = [] } = {}) {
    const streetsInReach = [];
    for (const s of streets) {
        const sx = Number(s.x ?? s.start?.x ?? 0);
        const sy = Number(s.y ?? s.start?.y ?? 0);
        if (Math.hypot(sx - x, sy - y) <= reachTiles) {
            streetsInReach.push(s.id);
        }
    }
    let homesGaining = 0;
    const homeIds = [];
    for (const h of homes) {
        if (h.alreadyCovered) continue;
        const hx = Number(h.x ?? 0);
        const hy = Number(h.y ?? 0);
        if (Math.hypot(hx - x, hy - y) <= reachTiles) {
            homesGaining += 1;
            homeIds.push(h.id);
        }
    }
    return { streetsInReach, homesGaining, homeIds };
}

/** Highlight mineable seams whenever a town mine building is selected. */
export function getHighlightedSeamsForBuilding(buildingId, seams = []) {
    const mineIds = new Set(["town-mine", "coal-gallery", "town-pit", "winding-tower"]);
    if (!mineIds.has(buildingId)) return [];
    return seams.filter((s) => s && s.townAllowed !== false).map((s) => ({ x: s.x, y: s.y, kind: s.kind || "ore" }));
}

/** Create and manage an undo stack for queued orders that no crew has begun yet. */
export function createBuildUndoStack() {
    return { orders: [] };
}

export function pushQueuedOrder(stack, order) {
    const entry = { ...order, crewStarted: Boolean(order.crewStarted) };
    stack.orders.push(entry);
    return entry;
}

export function undoLastOrder(stack) {
    if (!stack || stack.orders.length === 0) return { ok: false, reason: "Nothing to undo" };
    const last = stack.orders[stack.orders.length - 1];
    if (last.crewStarted) {
        return { ok: false, reason: "Crew has already begun this build" };
    }
    stack.orders.pop();
    return { ok: true, undone: last };
}
