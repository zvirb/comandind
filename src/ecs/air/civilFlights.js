/**
 * TW16 — Civil flights: airliners, small planes and helicopters.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 */

export const MAX_VISIBLE_CIVIL_FLIGHTS = 3;
export const DANGER_RADIUS_TILES = 30;
export const JET_FIRST_YEAR = 1952;

export const GROUND_SERVICE_VEHICLES = Object.freeze([
    "stairs",
    "luggage-cart",
    "n-svc-airport-bus",
    "fuel-lorry"
]);

export const EXTRA_CIVIL_FLIGHTS = Object.freeze([
    "mail-plane",
    "flying-club",
    "crop-duster",
    "flying-boat",
    "banner-plane",
    "weather-balloon"
]);

const TURNAROUND_PHASES = Object.freeze([
    "approach",
    "landing",
    "taxi-to-terminal",
    "turnaround",
    "boarding",
    "takeoff"
]);

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Determine whether an aircraft class may operate on a runway in a given year.
 */
export function canOperateAircraftOnRunway(aircraftKind, runwaySurface = "gravel", year = 1950) {
    if (aircraftKind === "passenger-jet") {
        return runwaySurface === "concrete" && year >= JET_FIRST_YEAR;
    }
    return true;
}

export function initCivilFlightsState(options = {}) {
    return {
        seed: Number.isFinite(options.seed) ? options.seed : 101,
        rngState: Number.isFinite(options.seed) ? options.seed : 101,
        year: Number.isFinite(options.year) ? options.year : 1950,
        townId: options.townId || "town-1",
        runwaySurface: options.runwaySurface === "concrete" ? "concrete" : "gravel",
        airportCapacity: Number.isFinite(options.airportCapacity) ? options.airportCapacity : 2,
        graphicsLevel: options.graphicsLevel || "high", // "low" | "medium" | "high"
        airportShelled: false,
        airportHeldByForce: false,
        flights: [],
        nextFlightId: 1,
        trustBonusRate: 1.15,
        supplyBonusRate: 1.15,
        affectsUnitPathfinding: false,
        evacuatedPeople: 0,
        newspaperHeadlines: [],
        events: []
    };
}

/**
 * Schedule a civil flight onto the airport deterministically.
 */
export function scheduleCivilFlight(state, options = {}) {
    const rng = createRng(state.rngState);
    const kind = options.kind || (canOperateAircraftOnRunway("passenger-jet", state.runwaySurface, state.year) && rng() > 0.5 ? "passenger-jet" : "prop-airliner");
    state.rngState = Math.floor(rng() * 0xffffffff);

    if (!canOperateAircraftOnRunway(kind, state.runwaySurface, state.year)) {
        return { ok: false, reason: `${kind} requires concrete runway and year >= ${JET_FIRST_YEAR}` };
    }

    const activeOnAirport = state.flights.filter((f) => f.phase !== "diverted" && f.phase !== "departed").length;
    if (activeOnAirport >= state.airportCapacity) {
        return { ok: false, reason: "Airport apron is full" };
    }

    const flight = {
        id: `flight-${state.nextFlightId}`,
        kind,
        phase: "approach",
        phaseTimerSec: 15,
        neutral: true,
        autoFireTargetable: false,
        radarDotColor: "white",
        militaryPriorityCircling: false,
        groundServicesActive: [],
        passengersToTerminal: false,
        isEvacuation: Boolean(options.isEvacuation),
        passengersCount: Number.isFinite(options.passengersCount) ? options.passengersCount : 28
    };
    state.nextFlightId += 1;
    state.flights.push(flight);
    state.events.push({ type: "flight-scheduled", flightId: flight.id, kind });
    return { ok: true, flight };
}

/**
 * Launch an emergency evacuation flight for a town about to fall.
 */
export function launchEvacuationFlight(state, peopleWaiting = 40) {
    const res = scheduleCivilFlight(state, {
        kind: "prop-airliner",
        isEvacuation: true,
        passengersCount: Math.min(60, Math.max(1, peopleWaiting))
    });
    if (res.ok) {
        state.evacuatedPeople += res.flight.passengersCount;
        state.events.push({ type: "evacuation-flight-launched", flightId: res.flight.id, count: res.flight.passengersCount });
    }
    return res;
}

/**
 * Check auto-fire safety: civil flights are neutral and never targeted automatically.
 */
export function filterAutoFireAircraft(candidates = []) {
    return candidates.filter((a) => a && !(a.neutral && a.autoFireTargetable === false));
}

/**
 * Explicit attack order on a civil aircraft warns first, and shooting it down
 * damages trust across EVERY town and publishes a newspaper headline.
 */
export function issueAttackCivilFlightOrder(state, flightId, sideId, { confirmed = false, allTownIds = ["town-1", "town-2"] } = {}) {
    if (!confirmed) {
        return {
            ok: false,
            requiresWarning: true,
            warningMessage: "Target is a neutral civil aircraft. Shooting it down will hurt trust in every town."
        };
    }
    const idx = state.flights.findIndex((f) => f.id === flightId);
    if (idx < 0) return { ok: false, reason: "Flight not found" };
    state.flights.splice(idx, 1);
    const headline = `Outrage: side ${sideId.toUpperCase()} shot down a civilian flight!`;
    state.newspaperHeadlines.push(headline);
    const trustLossByTown = {};
    for (const tid of allTownIds) {
        trustLossByTown[tid] = -25;
    }
    state.events.push({ type: "civil-flight-shot-down", flightId, sideId, headline });
    return { ok: true, headline, trustLossByTown };
}

/**
 * Return the flights rendered on screen (max 3; lowest graphics shows landings only).
 */
export function getVisibleCivilFlights(state) {
    const filtered = state.graphicsLevel === "low"
        ? state.flights.filter((f) => f.phase === "landing")
        : state.flights.filter((f) => f.phase !== "departed");
    return filtered.slice(0, MAX_VISIBLE_CIVIL_FLIGHTS);
}

/**
 * Advance civil flights respecting military priority (U29) and 30-tile danger radius.
 */
export function stepCivilFlights(state, dtSec, context = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (context.airportShelled !== undefined) state.airportShelled = Boolean(context.airportShelled);
    if (context.airportHeldByForce !== undefined) state.airportHeldByForce = Boolean(context.airportHeldByForce);
    const airCombatNear = Number.isFinite(context.nearestAirCombatTiles) && context.nearestAirCombatTiles <= DANGER_RADIUS_TILES;
    const danger = state.airportShelled || state.airportHeldByForce || airCombatNear;
    const militaryLanding = Boolean(context.militaryLanding);

    state.trustBonusRate = danger ? 1.0 : 1.15;
    state.supplyBonusRate = danger ? 1.0 : 1.15;

    for (const f of state.flights) {
        if (f.phase === "departed" || f.phase === "diverted") continue;

        if (danger) {
            if (f.phase === "approach" || f.phase === "landing" || f.phase === "takeoff") {
                f.phase = "diverted";
                f.groundServicesActive = [];
                continue;
            }
            // Grounded flights stay put while passengers run to the hall
            f.passengersToTerminal = true;
            f.groundServicesActive = [];
            continue;
        }

        // Military aircraft landing (U29) takes priority; civil aircraft circles
        if (militaryLanding && f.phase === "approach") {
            f.militaryPriorityCircling = true;
            continue;
        }
        f.militaryPriorityCircling = false;

        f.phaseTimerSec -= dt;
        if (f.phaseTimerSec <= 0) {
            const idx = TURNAROUND_PHASES.indexOf(f.phase);
            if (idx >= 0 && idx < TURNAROUND_PHASES.length - 1) {
                f.phase = TURNAROUND_PHASES[idx + 1];
                f.phaseTimerSec = 15;
                if (f.phase === "turnaround") {
                    f.groundServicesActive = [...GROUND_SERVICE_VEHICLES];
                    f.passengersToTerminal = true;
                } else {
                    f.groundServicesActive = [];
                }
            } else {
                f.phase = "departed";
            }
        }
    }

    return {
        dangerActive: danger,
        visibleCount: getVisibleCivilFlights(state).length,
        trustBonusRate: state.trustBonusRate
    };
}

export function serializeCivilFlights(state) {
    return JSON.stringify(state);
}

export function deserializeCivilFlights(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        flights: (parsed.flights || []).map((f) => ({ ...f, groundServicesActive: [...(f.groundServicesActive || [])] })),
        newspaperHeadlines: [...(parsed.newspaperHeadlines || [])],
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
