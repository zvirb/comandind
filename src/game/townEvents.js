/**
 * TW06 — Weddings, drunks at night, and data-driven small town events.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * Designed so TW08-TW10 only add entries to `TOWN_EVENTS_DATA.events`.
 * Mirrors `public/assets/data/town-events.json` (verified equal in Jest).
 */

export const TOWN_EVENTS_DATA = {
    minIntervalSec: 300,
    maxIntervalSec: 600,
    events: {
        wedding: {
            id: "wedding",
            label: "Wedding",
            hourRange: [9, 17],
            placeRoles: ["church", "mosque", "temple", "town-hall"],
            weatherAllowed: ["clear", "cloudy"],
            durationSec: 90,
            people: ["couple", "guests", "musicians", "dancers"],
            props: ["bells", "drums", "rice-petals", "decorated-car", "tin-cans"],
            effects: {
                protectTrustBonus: 4,
                shellTrustMultiplier: 2,
                moodBonus: 6
            }
        },
        drunks: {
            id: "drunks",
            label: "Drunks at night",
            hourRange: [22, 4],
            placeRoles: ["inn", "cafe", "square"],
            weatherAllowed: ["clear", "cloudy", "rain"],
            durationSec: 75,
            people: ["drunk-1", "drunk-2", "drunk-3"],
            props: ["lamp-post", "dustbin", "barking-dog"],
            effects: {
                truckDelaySec: 5,
                triggersTripFlare: true,
                distractsNonVeteranGuards: true
            }
        }
    }
};

function hashSeed(input) {
    let h = 2166136261 >>> 0;
    const s = String(input);
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function nextRand(state) {
    let t = (state.rngState + 0x6d2b79f5) >>> 0;
    state.rngState = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function nextInterval(state) {
    const span = TOWN_EVENTS_DATA.maxIntervalSec - TOWN_EVENTS_DATA.minIntervalSec;
    return Math.round(TOWN_EVENTS_DATA.minIntervalSec + nextRand(state) * span);
}

export function isHourInRange(hour, [start, end]) {
    const h = ((Number(hour) || 0) % 24 + 24) % 24;
    if (start <= end) return h >= start && h < end;
    return h >= start || h < end; // wraps past midnight
}

export function createTownEventsState({
    townId = "town-1",
    seed = 1,
    townEventsEnabled = true,
    places = ["church", "town-hall", "inn", "square"],
    catalog = TOWN_EVENTS_DATA.events
} = {}) {
    const state = {
        townId,
        seed,
        rngState: hashSeed(`tw06:${townId}:${seed}`),
        townEventsEnabled: Boolean(townEventsEnabled),
        places: Array.isArray(places) ? [...places] : [],
        catalog: JSON.parse(JSON.stringify(catalog)),
        activeEvent: null,
        cooldownSec: 0,
        trustDeltaBySide: {},
        history: [],
        elapsedSec: 0
    };
    state.cooldownSec = nextInterval(state);
    return state;
}

/** Register a new data-driven event (used by TW08-TW10 without engine changes). */
export function registerTownEvent(state, eventDef) {
    if (!eventDef || !eventDef.id) return { ok: false, reason: "eventDef.id required" };
    state.catalog[eventDef.id] = JSON.parse(JSON.stringify(eventDef));
    return { ok: true, id: eventDef.id };
}

export function canTriggerEvent(state, eventId, { hour = 12, weather = "clear", inDanger = false, hungry = false } = {}) {
    if (!state.townEventsEnabled) return { ok: false, reason: "Town events disabled" };
    if (state.activeEvent) return { ok: false, reason: "Another event is already active" };
    if (inDanger) return { ok: false, reason: "Cannot start during fighting" };
    if (hungry) return { ok: false, reason: "Cannot start during hunger" };
    const def = state.catalog[eventId];
    if (!def) return { ok: false, reason: `Unknown event "${eventId}"` };
    if (!isHourInRange(hour, def.hourRange)) return { ok: false, reason: "Wrong hour of day" };
    if (!def.weatherAllowed.includes(weather)) return { ok: false, reason: "Weather not suitable" };
    const matchingPlace = def.placeRoles.find((p) => state.places.includes(p));
    if (!matchingPlace) return { ok: false, reason: "No matching building/place in town" };
    return { ok: true, place: matchingPlace, def };
}

export function startTownEvent(state, eventId, ctx = {}) {
    const check = canTriggerEvent(state, eventId, ctx);
    if (!check.ok) return check;
    const drunkCount = eventId === "drunks" ? 1 + Math.floor(nextRand(state) * 3) : 0;
    state.activeEvent = {
        id: eventId,
        label: check.def.label,
        place: check.place,
        remainingSec: check.def.durationSec,
        paused: false,
        drunkCount,
        props: [...check.def.props],
        effects: { ...check.def.effects },
        protectingSide: ctx.protectingSide || null
    };
    state.history.push({ t: state.elapsedSec, kind: "start", id: eventId, place: check.place, drunkCount });
    return { ok: true, event: state.activeEvent };
}

/** Apply combat/shelling impact to an active event (e.g. 2x trust penalty on wedding). */
export function shellDuringEvent(state, side, baseTrustPenalty = -10) {
    const active = state.activeEvent;
    if (!active) return { trustDelta: baseTrustPenalty, multiplier: 1 };
    const mult = active.effects?.shellTrustMultiplier || 1;
    const delta = baseTrustPenalty * mult;
    state.trustDeltaBySide[side] = (state.trustDeltaBySide[side] || 0) + delta;
    if (active.id === "wedding") active.paused = true;
    state.history.push({ t: state.elapsedSec, kind: "shelled", id: active.id, side, trustDelta: delta });
    return { trustDelta: delta, multiplier: mult, paused: active.paused };
}

/** Evaluate drunk interactions with passing trucks, AB17 trip flares, and U20 guards. */
export function interactDrunksWithWorld(state, { hasTruck = false, hasTripFlare = false, guards = [] } = {}) {
    const active = state.activeEvent;
    if (!active || active.id !== "drunks" || active.paused) {
        return { truckDelaySec: 0, tripFlareTriggered: false, distractedGuardIds: [] };
    }
    const distractedGuardIds = active.effects.distractsNonVeteranGuards
        ? guards.filter((g) => g && !g.veteran).map((g) => g.id)
        : [];
    return {
        truckDelaySec: hasTruck ? active.effects.truckDelaySec : 0,
        tripFlareTriggered: Boolean(hasTripFlare && active.effects.triggersTripFlare),
        distractedGuardIds
    };
}

/**
 * Tick the town event engine. Pauses active events during danger and resumes
 * once safe. Schedules random eligible events every 5-10 minutes.
 */
export function tickTownEvents(state, dtSeconds = 0, ctx = {}) {
    const dt = Math.max(0, Number(dtSeconds) || 0);
    state.elapsedSec += dt;
    if (!state.townEventsEnabled) return { event: state.activeEvent, started: null, ended: null };

    const { inDanger = false, hungry = false, hour = 12, weather = "clear" } = ctx;
    let started = null;
    let ended = null;

    if (state.activeEvent) {
        if (inDanger) {
            state.activeEvent.paused = true;
        } else {
            state.activeEvent.paused = false;
            state.activeEvent.remainingSec -= dt;
            if (state.activeEvent.remainingSec <= 0) {
                const fin = state.activeEvent;
                if (fin.id === "wedding" && fin.protectingSide && fin.effects.protectTrustBonus) {
                    const side = fin.protectingSide;
                    state.trustDeltaBySide[side] = (state.trustDeltaBySide[side] || 0) + fin.effects.protectTrustBonus;
                }
                state.history.push({ t: state.elapsedSec, kind: "end", id: fin.id });
                ended = fin;
                state.activeEvent = null;
                state.cooldownSec = nextInterval(state);
            }
        }
        return { event: state.activeEvent, started, ended };
    }

    state.cooldownSec -= dt;
    if (state.cooldownSec <= 0 && !inDanger && !hungry) {
        const eligible = Object.keys(state.catalog).filter((id) =>
            canTriggerEvent(state, id, { hour, weather, inDanger, hungry }).ok
        );
        if (eligible.length > 0) {
            const pick = eligible[Math.floor(nextRand(state) * eligible.length) % eligible.length];
            const res = startTownEvent(state, pick, ctx);
            if (res.ok) started = res.event;
        } else {
            state.cooldownSec = 60;
        }
    }

    return { event: state.activeEvent, started, ended };
}

export function serializeTownEvents(state) {
    return JSON.parse(JSON.stringify(state));
}

export function restoreTownEvents(saved) {
    if (!saved || typeof saved !== "object") return createTownEventsState();
    return JSON.parse(JSON.stringify(saved));
}
