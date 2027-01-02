/**
 * Events that the war brings to towns (TW10).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Mirrors `public/assets/data/town-war-events.json` verbatim (verified in Jest).
 * Reuses `CM10` (`src/campaign/missionMechanics.js`) evacuee/refugee escort
 * rules: towns receiving refugees need more food and later send more
 * volunteers (`GM11`).
 *
 * Strict non-cruelty guarantee: no executions, no harm to children, and no
 * looting of the dead.
 */

import {
    createEvacueeGroup,
    evaluateEvacueeOutcome,
    stepEvacueeGroup
} from "../campaign/missionMechanics.js";

export const TOWN_WAR_EVENTS_DATA = Object.freeze({
    version: 1,
    contentRules: Object.freeze({
        noExecutions: true,
        noHarmToChildren: true,
        noLootingOfDead: true,
        oneEventAtATimePerTown: true
    }),
    refugeeRules: Object.freeze({
        foodDemandPerFamily: 2,
        volunteerDelaySec: 600,
        volunteersPerFamily: 1
    }),
    events: Object.freeze([
        Object.freeze({ id: "families-handcarts", label: "Families arrive with handcarts", cause: "nearbyTownLostOrShelled", durationSec: 180, priority: 90 }),
        Object.freeze({ id: "air-raid-warning", label: "Air raid warning, everybody to the cellars", cause: "bombersNear", durationSec: 120, priority: 100 }),
        Object.freeze({ id: "windows-painted-dark", label: "Windows painted dark", cause: "nightBombersBefore", durationSec: 240, priority: 55 }),
        Object.freeze({ id: "queue-for-bread", label: "Queue for bread", cause: "shortOfFood", durationSec: 180, priority: 70 }),
        Object.freeze({ id: "black-market", label: "Black market in a back street", cause: "prolongedFoodShortage", durationSec: 240, priority: 75 }),
        Object.freeze({ id: "protest-town-hall", label: "Protest with signs at the town hall", cause: "housesShelledOrLightsOff", durationSec: 180, priority: 80 }),
        Object.freeze({ id: "works-strike", label: "Strike at a works", cause: "highBillsOrNoFood", durationSec: 240, priority: 78 }),
        Object.freeze({ id: "soldiers-farewell", label: "Soldiers' farewell at the station", cause: "volunteersLeave", durationSec: 120, priority: 65 }),
        Object.freeze({ id: "homecoming", label: "Homecoming", cause: "volunteersReturnAlive", durationSec: 150, priority: 68 }),
        Object.freeze({ id: "newsboy-headline", label: "News boy shouts the headline", cause: "bigBattleOrLostBaseOrNewWeapon", durationSec: 90, priority: 60 }),
        Object.freeze({ id: "children-play-soldiers", label: "Children play soldiers", cause: "armyCampedLong", durationSec: 150, priority: 40 }),
        Object.freeze({ id: "soldiers-help-harvest", label: "Soldiers help with the harvest", cause: "restingInFriendlyVillage", durationSec: 240, priority: 45 }),
        Object.freeze({ id: "football-soldiers-town", label: "Football, soldiers against the town", cause: "longQuietSpell", durationSec: 180, priority: 42 }),
        Object.freeze({ id: "soldier-falls-in-love", label: "A soldier falls in love", cause: "longStay", durationSec: 180, priority: 38 }),
        Object.freeze({ id: "rebuilding-scaffolds", label: "Rebuilding", cause: "quietAfterDamage", durationSec: 300, priority: 52 }),
        Object.freeze({ id: "memorial", label: "Memorial", cause: "oneYearAfterStreetLost", durationSec: 180, priority: 85 }),
        Object.freeze({ id: "white-flags", label: "White flags in windows", cause: "strongerArmyNear", durationSec: 180, priority: 88 }),
        Object.freeze({ id: "street-barricade", label: "Barricade across the street", cause: "enemiesNearAndTrustedDefender", durationSec: 240, priority: 86 }),
        Object.freeze({ id: "feast-day-truce", label: "Truce for a feast day", cause: "feastDayBothSidesAgree", durationSec: 120, priority: 95 }),
        Object.freeze({ id: "spy-unmasked", label: "Spy unmasked", cause: "cellOrHiddenEnemyFound", durationSec: 120, priority: 82 })
    ])
});

export const FORBIDDEN_WAR_THEMES = Object.freeze([
    "execution",
    "executions",
    "firing-squad",
    "child-harm",
    "harm-children",
    "loot-dead",
    "looting-the-dead"
]);

/** Assert no forbidden cruel themes appear in a list of war events. */
export function assertNoCruelty(events = TOWN_WAR_EVENTS_DATA.events) {
    for (let i = 0; i < events.length; i++) {
        const hay = `${events[i].id} ${events[i].label}`.toLowerCase();
        for (let j = 0; j < FORBIDDEN_WAR_THEMES.length; j++) {
            if (hay.includes(FORBIDDEN_WAR_THEMES[j])) {
                throw new Error(`Forbidden cruel war theme "${FORBIDDEN_WAR_THEMES[j]}" in event "${events[i].id}"`);
            }
        }
    }
    return true;
}

/** Create deterministic per-town war-event & refugee state. */
export function createTownWarEventState({ townId = "town-1", baseFoodPerMin = 10 } = {}) {
    return {
        townId: String(townId),
        baseFoodPerMin: Number(baseFoodPerMin) || 10,
        refugeeFamilies: 0,
        extraFoodPerMin: 0,
        extraVolunteers: 0,
        activeEvent: null, // { id, label, cause, startedAtSec, endsAtSec }
        refugeeGroups: [], // CM10 evacuee groups in transit
        pendingVolunteers: [], // { readyAtSec, count }
        triggeredCauses: {}, // tracks continuous cause episodes so events don't spam back-to-back
        history: [] // { simTimeSec, eventId, label, cause }
    };
}

/** Dispatch a refugee group from a lost/shelled town using CM10 evacuee rules. */
export function dispatchRefugeeGroup(state, {
    id = null,
    families = 4,
    fromTown = "neighbour",
    x = 0,
    y = 0,
    gate = { x: 10, y: 0, radius: 1 },
    reliefCamp = { id: null, x: 20, y: 0, radius: 1 },
    speedTilesPerSec = 2,
    tileMap = null,
    town = null,
    allTowns = null
} = {}) {
    const groupId = id || `${state.townId}-ref-${state.refugeeGroups.length + 1}`;
    const group = createEvacueeGroup({
        id: groupId,
        total: families,
        minSurvivors: 1,
        x,
        y,
        gate,
        reliefCamp: { ...reliefCamp, id: reliefCamp.id || state.townId },
        speedTilesPerSec,
        fromTown,
        toTown: state.townId,
        tileMap,
        town,
        allTowns
    });
    state.refugeeGroups.push(group);
    return group;
}

/** Step refugee groups & volunteer maturity (`GM11`). */
export function stepRefugees(state, dtSec = 1, {
    simTimeSec = 0,
    escortPresent = true,
    blocked = false,
    tileMap = null,
    town = null,
    allTowns = null
} = {}) {
    const r = TOWN_WAR_EVENTS_DATA.refugeeRules;
    let newlyArrivedFamilies = 0;

    for (let i = 0; i < state.refugeeGroups.length; i++) {
        const g = state.refugeeGroups[i];
        if (g.countedArrival) continue;
        stepEvacueeGroup(g, dtSec, { escortPresent, blocked, tileMap, town, allTowns });
        if (evaluateEvacueeOutcome(g) === "success") {
            g.countedArrival = true;
            newlyArrivedFamilies += g.arrived;
            state.refugeeFamilies += g.arrived;
            state.extraFoodPerMin += g.arrived * r.foodDemandPerFamily;
            state.pendingVolunteers.push({
                readyAtSec: (Number(simTimeSec) || 0) + r.volunteerDelaySec,
                count: g.arrived * r.volunteersPerFamily
            });
        }
    }

    const stillPending = [];
    for (let i = 0; i < state.pendingVolunteers.length; i++) {
        const pv = state.pendingVolunteers[i];
        if ((Number(simTimeSec) || 0) >= pv.readyAtSec) {
            state.extraVolunteers += pv.count;
        } else {
            stillPending.push(pv);
        }
    }
    state.pendingVolunteers = stillPending;

    return {
        newlyArrivedFamilies,
        totalFoodPerMin: state.baseFoodPerMin + state.extraFoodPerMin,
        extraVolunteers: state.extraVolunteers
    };
}

/**
 * Evaluate real match causes and start at most one matching war event at a time.
 * Never fires any event unless its corresponding cause flag is truthy.
 */
export function evaluateWarEvents(state, causes = {}, simTimeSec = 0) {
    const now = Number(simTimeSec) || 0;
    const activeCauses = causes && typeof causes === "object" ? causes : {};

    // Re-arm causes that have cleared since the previous tick.
    if (!state.triggeredCauses) state.triggeredCauses = {};
    for (const key of Object.keys(state.triggeredCauses)) {
        if (!activeCauses[key]) {
            delete state.triggeredCauses[key];
        }
    }

    if (state.activeEvent && now >= state.activeEvent.endsAtSec) {
        state.activeEvent = null;
    }
    if (state.activeEvent) {
        return state.activeEvent;
    }

    const eligible = TOWN_WAR_EVENTS_DATA.events
        .filter((ev) => Boolean(activeCauses[ev.cause]) && !state.triggeredCauses[ev.cause])
        .sort((a, b) => (b.priority - a.priority) || a.id.localeCompare(b.id));

    if (eligible.length === 0) {
        return null;
    }

    const chosen = eligible[0];
    state.triggeredCauses[chosen.cause] = true;
    state.activeEvent = {
        id: chosen.id,
        label: chosen.label,
        cause: chosen.cause,
        startedAtSec: now,
        endsAtSec: now + chosen.durationSec
    };
    state.history.push({
        simTimeSec: now,
        eventId: chosen.id,
        label: chosen.label,
        cause: chosen.cause
    });
    return state.activeEvent;
}

/**
 * Run a deterministic 2-hour (7200 s) headless match timeline and return the
 * chronological log of what happened and why.
 */
export function simulateTwoHourTownWarLog(timeline = []) {
    const state = createTownWarEventState({ townId: "marsa-zarqa", baseFoodPerMin: 12 });
    const stepSec = 60;
    const totalSec = 7200;

    for (let t = 0; t <= totalSec; t += stepSec) {
        const causes = {};
        for (let i = 0; i < timeline.length; i++) {
            const seg = timeline[i];
            if (t >= seg.startSec && t < seg.endSec) {
                causes[seg.cause] = true;
            }
        }
        evaluateWarEvents(state, causes, t);
        stepRefugees(state, stepSec, { simTimeSec: t });
    }

    return {
        durationSec: totalSec,
        events: state.history,
        state
    };
}

/** Serialize war-event state for SaveLoad. */
export function serializeTownWarEvents(state) {
    return JSON.parse(JSON.stringify(state));
}

/** Restore war-event state from SaveLoad snapshot. */
export function deserializeTownWarEvents(data) {
    return JSON.parse(JSON.stringify(data));
}

/** Deterministic FNV-1a replay hash. */
export function hashTownWarEvents(state) {
    const payload = JSON.stringify(serializeTownWarEvents(state));
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}
