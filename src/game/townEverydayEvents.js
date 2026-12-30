/**
 * TW08 — Everyday events and feast days in towns.
 *
 * Pure data adapter plugging 24 everyday events + 12 feast days directly into
 * the TW06 town events engine (`registerTownEvent` / `startTownEvent`).
 * Zero bare `.json` imports; mirrors `public/assets/data/town-everyday-events.json`.
 */
import { canTriggerEvent, registerTownEvent, startTownEvent } from "./townEvents.js";

export const MIN_UNIQUE_BEFORE_REPEAT = 5;

export const TOWN_EVERYDAY_EVENTS_DATA = {
    minUniqueBeforeRepeat: 5,
    events: [
        { id: "market-day", label: "Market day", category: "everyday", sizes: ["V", "T", "C"], hourRange: [7, 12], placeRoles: ["square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 120, frequencyWeight: 5, people: ["vendors", "shoppers", "dog"], props: ["stalls", "crates", "sausage"], effects: { visualOnly: true } },
        { id: "school-break", label: "School break", category: "everyday", sizes: ["V", "T", "C"], hourRange: [10, 12], placeRoles: ["school", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 60, frequencyWeight: 5, people: ["children", "teacher"], props: ["bell", "ball"], effects: { visualOnly: true } },
        { id: "street-football", label: "Football in the street", category: "everyday", sizes: ["V", "T", "C"], hourRange: [13, 18], placeRoles: ["street", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 110, frequencyWeight: 5, people: ["children", "youths"], props: ["crates", "football"], effects: { visualOnly: true, yieldToTrucks: true } },
        { id: "ball-through-window", label: "A ball through a window", category: "everyday", sizes: ["V", "T", "C"], hourRange: [13, 18], placeRoles: ["street", "home"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 35, frequencyWeight: 2, people: ["children", "homeowner"], props: ["football", "broken-pane"], effects: { visualOnly: true } },
        { id: "cat-in-tree", label: "Cat in a tree", category: "everyday", sizes: ["V", "T", "C"], hourRange: [8, 19], placeRoles: ["park", "square", "street"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 75, frequencyWeight: 3, people: ["firefighter", "owner", "watchers"], props: ["ladder", "tree", "cat"], effects: { visualOnly: true } },
        { id: "moving-house", label: "Moving house", category: "everyday", sizes: ["T", "C"], hourRange: [7, 12], placeRoles: ["street", "home"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 95, frequencyWeight: 3, people: ["movers", "family"], props: ["sofa", "cart", "boxes"], effects: { visualOnly: true } },
        { id: "lost-dog", label: "Lost dog", category: "everyday", sizes: ["V", "T", "C"], hourRange: [8, 20], placeRoles: ["square", "street", "park"], weatherAllowed: ["clear", "cloudy", "rain"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 70, frequencyWeight: 3, people: ["owner", "dog"], props: ["lead"], effects: { visualOnly: true } },
        { id: "escaped-chickens", label: "Escaped chickens or pigs", category: "everyday", sizes: ["V"], hourRange: [7, 18], placeRoles: ["farm", "street", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 80, frequencyWeight: 4, people: ["farmers", "villagers"], props: ["chickens", "basket"], effects: { visualOnly: true } },
        { id: "sheep-main-street", label: "Sheep on the main street", category: "everyday", sizes: ["V"], hourRange: [6, 19], placeRoles: ["street", "main-street"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 65, frequencyWeight: 4, people: ["herder", "sheep-dog"], props: ["flock"], effects: { visualOnly: true } },
        { id: "bread-van-late", label: "Bread van is late", category: "everyday", sizes: ["V", "T", "C"], hourRange: [5, 9], placeRoles: ["bakery", "square"], weatherAllowed: ["clear", "cloudy", "rain", "snow"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 85, frequencyWeight: 4, people: ["queue", "baker", "driver"], props: ["bread-van", "loaves"], effects: { visualOnly: true } },
        { id: "cafe-chess-dominoes", label: "Men playing chess or dominoes", category: "everyday", sizes: ["V", "T", "C"], hourRange: [12, 19], placeRoles: ["cafe", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 120, frequencyWeight: 5, people: ["elders", "watchers"], props: ["table", "chessboard", "cups"], effects: { visualOnly: true } },
        { id: "fishermen-home", label: "Fishermen come home", category: "everyday", sizes: ["V", "T", "C"], hourRange: [16, 20], placeRoles: ["quay", "waterfront"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert"], durationSec: 90, frequencyWeight: 4, people: ["fishermen", "buyers", "cats"], props: ["baskets", "fish", "gulls"], effects: { visualOnly: true } },
        { id: "open-air-cinema", label: "Open-air cinema", category: "everyday", sizes: ["T", "C"], hourRange: [20, 23], placeRoles: ["square", "park"], weatherAllowed: ["clear", "cloudy"], seasons: ["summer", "autumn"], climates: ["temperate", "desert"], durationSec: 150, frequencyWeight: 3, people: ["audience", "projectionist"], props: ["white-wall", "chairs", "projector"], effects: { visualOnly: true } },
        { id: "dance-evening", label: "Dance evening", category: "everyday", sizes: ["V", "T", "C"], hourRange: [19, 23], placeRoles: ["inn", "hall", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 120, frequencyWeight: 4, people: ["couples", "musicians"], props: ["lanterns", "music"], effects: { visualOnly: true } },
        { id: "neighbours-quarrel", label: "Two neighbours quarrel", category: "everyday", sizes: ["V", "T", "C"], hourRange: [8, 20], placeRoles: ["home", "street"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 50, frequencyWeight: 3, people: ["neighbour-a", "neighbour-b", "laugher"], props: ["fence"], effects: { visualOnly: true } },
        { id: "courting-couple", label: "Courting couple", category: "everyday", sizes: ["V", "T", "C"], hourRange: [18, 22], placeRoles: ["bench", "park", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 75, frequencyWeight: 4, people: ["couple", "patrol"], props: ["bench", "lamp"], effects: { visualOnly: true } },
        { id: "roof-repair", label: "Roof repair", category: "everyday", sizes: ["V", "T", "C"], hourRange: [8, 17], placeRoles: ["home", "street"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 100, frequencyWeight: 3, people: ["roofer", "helpers"], props: ["ladder", "tiles"], effects: { visualOnly: true } },
        { id: "new-baby", label: "New baby", category: "everyday", sizes: ["V", "T", "C"], hourRange: [8, 20], placeRoles: ["home"], weatherAllowed: ["clear", "cloudy", "rain", "snow"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 80, frequencyWeight: 3, people: ["family", "neighbours"], props: ["food-basket", "ribbon"], effects: { visualOnly: true } },
        { id: "square-photographer", label: "Photographer on the square", category: "everyday", sizes: ["T", "C"], hourRange: [10, 16], placeRoles: ["square"], weatherAllowed: ["clear"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert", "winter"], durationSec: 70, frequencyWeight: 3, people: ["photographer", "family"], props: ["tripod", "cloth-camera"], effects: { visualOnly: true } },
        { id: "police-pickpocket", label: "Police chase a pickpocket", category: "everyday", sizes: ["C"], hourRange: [9, 18], placeRoles: ["square", "market", "street"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 45, frequencyWeight: 3, people: ["officer", "pickpocket", "shoppers"], props: ["whistle"], effects: { visualOnly: true } },
        { id: "power-cut-candles", label: "Power cut", category: "everyday", sizes: ["V", "T", "C"], hourRange: [18, 23], placeRoles: ["home", "street", "square"], weatherAllowed: ["clear", "cloudy", "rain", "snow"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 90, frequencyWeight: 2, people: ["residents"], props: ["candles", "lanterns"], effects: { visualOnly: true } },
        { id: "sudden-shower", label: "Sudden shower", category: "everyday", sizes: ["V", "T", "C"], hourRange: [7, 20], placeRoles: ["street", "square", "home"], weatherAllowed: ["rain"], seasons: ["spring", "summer", "autumn"], climates: ["temperate"], durationSec: 55, frequencyWeight: 4, people: ["residents", "shoppers"], props: ["umbrellas", "washing-line"], effects: { visualOnly: true } },
        { id: "heat-wave-fountain", label: "Heat wave", category: "everyday", sizes: ["V", "T", "C"], hourRange: [12, 17], placeRoles: ["square", "fountain", "park"], weatherAllowed: ["clear", "heatwave"], seasons: ["summer"], climates: ["temperate", "desert"], durationSec: 100, frequencyWeight: 3, people: ["children", "dogs"], props: ["fountain", "parasols"], effects: { visualOnly: true } },
        { id: "snowball-fight", label: "Snowball fight", category: "everyday", sizes: ["V", "T", "C"], hourRange: [10, 17], placeRoles: ["square", "park", "street"], weatherAllowed: ["snow"], seasons: ["winter"], climates: ["temperate", "winter"], durationSec: 75, frequencyWeight: 4, people: ["children", "soldier"], props: ["snowballs", "scarves"], effects: { visualOnly: true } },

        { id: "harvest-feast", label: "Harvest feast", category: "feast", sizes: ["V", "T", "C"], hourRange: [14, 22], placeRoles: ["square", "farm"], weatherAllowed: ["clear", "cloudy"], seasons: ["autumn"], climates: ["temperate", "desert"], durationSec: 180, frequencyWeight: 2, people: ["families", "musicians", "dancers"], props: ["wreaths", "long-tables", "carts"], effects: { visualOnly: true, respectful: true } },
        { id: "lantern-night", label: "Lantern night at the end of a fast", category: "feast", sizes: ["V", "T", "C"], hourRange: [18, 23], placeRoles: ["square", "street", "cafe"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["desert", "temperate"], durationSec: 180, frequencyWeight: 2, people: ["families", "visitors", "children"], props: ["string-lanterns", "sweets"], effects: { visualOnly: true, respectful: true } },
        { id: "winter-feast", label: "Winter feast", category: "feast", sizes: ["V", "T", "C"], hourRange: [16, 22], placeRoles: ["square", "hall"], weatherAllowed: ["clear", "cloudy", "snow"], seasons: ["winter"], climates: ["temperate", "winter"], durationSec: 180, frequencyWeight: 2, people: ["singers", "families", "children"], props: ["lit-tree", "candles", "parcels"], effects: { visualOnly: true, respectful: true } },
        { id: "spring-feast", label: "Spring feast", category: "feast", sizes: ["V", "T", "C"], hourRange: [9, 17], placeRoles: ["square", "park", "street"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring"], climates: ["temperate", "desert", "winter"], durationSec: 160, frequencyWeight: 2, people: ["procession", "drummers", "children"], props: ["painted-eggs", "green-branches", "drums"], effects: { visualOnly: true, respectful: true } },
        { id: "travelling-circus", label: "Travelling circus", category: "feast", sizes: ["T", "C"], hourRange: [10, 20], placeRoles: ["park", "edge", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 190, frequencyWeight: 1, people: ["acrobats", "crowd", "children"], props: ["circus-tent", "parade-animal", "banners"], effects: { visualOnly: true, respectful: true } },
        { id: "town-fair", label: "Fair", category: "feast", sizes: ["T", "C"], hourRange: [11, 22], placeRoles: ["square", "park"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 180, frequencyWeight: 2, people: ["visitors", "vendors", "children"], props: ["carousel", "shooting-stall", "big-wheel"], effects: { visualOnly: true, respectful: true } },
        { id: "town-anniversary", label: "Town anniversary", category: "feast", sizes: ["V", "T", "C"], hourRange: [10, 18], placeRoles: ["town-hall", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 150, frequencyWeight: 1, people: ["mayor", "brass-band", "citizens"], props: ["podium", "bunting", "drums"], effects: { visualOnly: true, respectful: true } },
        { id: "bicycle-donkey-race", label: "Bicycle or donkey race", category: "feast", sizes: ["V", "T", "C"], hourRange: [11, 17], placeRoles: ["square", "street"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert"], durationSec: 110, frequencyWeight: 2, people: ["racers", "watchers"], props: ["bicycles", "donkeys", "finish-ribbon"], effects: { visualOnly: true, respectful: true } },
        { id: "kite-day", label: "Kite day", category: "feast", sizes: ["V", "T", "C"], hourRange: [11, 18], placeRoles: ["park", "edge", "square"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "autumn"], climates: ["temperate", "desert"], durationSec: 120, frequencyWeight: 2, people: ["children", "families"], props: ["kites", "spools"], effects: { visualOnly: true, respectful: true } },
        { id: "wedding-two-faiths", label: "Wedding of two faiths", category: "feast", sizes: ["V", "T", "C"], hourRange: [11, 19], placeRoles: ["square", "town-hall", "hall"], weatherAllowed: ["clear", "cloudy"], seasons: ["spring", "summer", "autumn"], climates: ["temperate", "desert", "winter"], durationSec: 150, frequencyWeight: 1, people: ["couple", "families", "two-bands"], props: ["lanterns", "flowers", "drums"], effects: { visualOnly: true, respectful: true } },
        { id: "funeral-procession", label: "Funeral", category: "feast", sizes: ["V", "T", "C"], hourRange: [9, 17], placeRoles: ["street", "square", "church", "mosque"], weatherAllowed: ["clear", "cloudy", "rain", "snow"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 120, frequencyWeight: 1, people: ["mourners"], props: ["flowers", "carriage"], effects: { visualOnly: true, respectful: true, trafficYields: true } },
        { id: "election-day", label: "Election day", category: "feast", sizes: ["V", "T", "C"], hourRange: [8, 19], placeRoles: ["town-hall", "square"], weatherAllowed: ["clear", "cloudy", "rain"], seasons: ["spring", "summer", "autumn", "winter"], climates: ["temperate", "desert", "winter"], durationSec: 160, frequencyWeight: 1, people: ["voters", "clerks"], props: ["posters", "ballot-box"], effects: { visualOnly: true, respectful: true } }
    ]
};

/**
 * Register all 36 TW08 everyday & feast events onto a TW06 town events state.
 */
export function registerEverydayAndFeastEvents(state, data = TOWN_EVERYDAY_EVENTS_DATA) {
    for (const def of data.events) {
        registerTownEvent(state, def);
    }
    if (!Array.isArray(state.recentEventIds)) {
        state.recentEventIds = [];
    }
    return data.events.length;
}

/**
 * Check TW06 rules + TW08 size/season/climate + no-repeat-before-5-others rule.
 */
export function canTriggerEverydayEvent(state, eventId, ctx = {}) {
    const def = state.catalog?.[eventId];
    if (!def) return { ok: false, reason: `Unknown event "${eventId}"` };
    if (ctx.size && Array.isArray(def.sizes) && !def.sizes.includes(ctx.size)) {
        return { ok: false, reason: `Event "${eventId}" not valid for town size ${ctx.size}` };
    }
    if (ctx.season && Array.isArray(def.seasons) && !def.seasons.includes(ctx.season)) {
        return { ok: false, reason: `Event "${eventId}" not valid in season ${ctx.season}` };
    }
    if (ctx.climate && Array.isArray(def.climates) && !def.climates.includes(ctx.climate)) {
        return { ok: false, reason: `Event "${eventId}" not valid in climate ${ctx.climate}` };
    }
    const recent = Array.isArray(state.recentEventIds) ? state.recentEventIds : [];
    const lastSeenSlice = recent.slice(-MIN_UNIQUE_BEFORE_REPEAT);
    if (!ctx.ignoreRepeatRule && lastSeenSlice.includes(eventId)) {
        return { ok: false, reason: `Event "${eventId}" repeated before ${MIN_UNIQUE_BEFORE_REPEAT} other events` };
    }
    return canTriggerEvent(state, eventId, ctx);
}

/**
 * Start a named TW08 event using the TW06 engine and record it in recent history.
 */
export function startEverydayEventByName(state, eventId, ctx = {}) {
    const check = canTriggerEverydayEvent(state, eventId, ctx);
    if (!check.ok) return check;
    const started = startTownEvent(state, eventId, ctx);
    if (started.ok) {
        if (!Array.isArray(state.recentEventIds)) state.recentEventIds = [];
        state.recentEventIds.push(eventId);
        if (state.recentEventIds.length > 20) {
            state.recentEventIds = state.recentEventIds.slice(-20);
        }
    }
    return started;
}

/**
 * Pick the next eligible non-repeating TW08 event deterministically from catalog.
 */
export function pickNextEverydayEvent(state, ctx = {}) {
    const candidates = TOWN_EVERYDAY_EVENTS_DATA.events.filter(
        (ev) => canTriggerEverydayEvent(state, ev.id, ctx).ok
    );
    if (candidates.length === 0) return null;
    const seed = Math.abs((Number(ctx.seed) || 0) + (state.recentEventIds?.length || 0) * 7 + Math.floor(state.elapsedSec || 0));
    return candidates[seed % candidates.length];
}

export function serializeEverydayEvents(state) {
    return JSON.stringify(state);
}

export function deserializeEverydayEvents(raw) {
    return typeof raw === "string" ? JSON.parse(raw) : JSON.parse(JSON.stringify(raw));
}
