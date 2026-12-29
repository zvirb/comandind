/**
 * TW45 — City trams and streetcars: routes, stops, depots, fares and power cuts.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 */

export const TRAM_DEFAULTS = Object.freeze({
    depotAsset: "n-1950-tram-depot",
    stopAsset: "n-1950-tram-stop",
    tramAsset: "n-svc-tram",
    minRoadWidthTiles: 2,
    maxRoadWidthTiles: 3,
    minStops: 2,
    baseSpeedTilesPerSec: 2.6,
    capacity: 20,
    farePerPassenger: 1,
    stopDwellSec: 2.0,
    serviceReachBonusTiles: 6,
    maxHp: 100
});

/**
 * Convert a velocity/direction vector (dx, dy) into a 16-direction facing index (0..15).
 * Index 0 points East (+X), moving clockwise in 22.5° steps.
 */
export function headingIndex16(dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return 0;
    const angle = Math.atan2(dy, dx);
    return Math.round(((angle / (Math.PI * 2)) * 16 + 16)) % 16;
}

/**
 * Target tram count on the line by hour of day.
 */
export function getScheduledTramCount(hour, fleetSize = 4) {
    const h = ((Number(hour) % 24) + 24) % 24;
    let desired = 0;
    if (h >= 0 && h < 5) desired = 0; // Parked in depot after midnight
    else if (h >= 5 && h < 7) desired = 1; // Early shift
    else if (h >= 7 && h < 10) desired = Math.min(fleetSize, 4); // Morning peak
    else if (h >= 10 && h < 16) desired = Math.min(fleetSize, 2); // Midday
    else if (h >= 16 && h < 20) desired = Math.min(fleetSize, 4); // Evening peak
    else desired = Math.min(fleetSize, 1); // Night service
    return Math.max(0, Math.min(fleetSize, desired));
}

function interpolateSegment(a, b) {
    const pts = [];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist));
    for (let i = 1; i <= steps; i += 1) {
        const t = i / steps;
        pts.push({
            x: Math.round((a.x + (b.x - a.x) * t) * 100) / 100,
            y: Math.round((a.y + (b.y - a.y) * t) * 100) / 100,
            stopId: null,
            isDepot: false,
            isJunction: false
        });
    }
    return pts;
}

/**
 * Build a closed street-rail loop joining a tram depot to two or more stop islands
 * along 2- or 3-tile paved roads.
 */
export function buildTramLoop(depot, stops = [], options = {}) {
    const roadWidth = Number.isFinite(options.roadWidthTiles) ? options.roadWidthTiles : 2;
    if (roadWidth < TRAM_DEFAULTS.minRoadWidthTiles || roadWidth > TRAM_DEFAULTS.maxRoadWidthTiles) {
        return { ok: false, reason: "Street rails require a 2- or 3-tile paved road" };
    }
    if (!depot || !Number.isFinite(depot.x) || !Number.isFinite(depot.y)) {
        return { ok: false, reason: "A valid n-1950-tram-depot is required" };
    }
    if (!Array.isArray(stops) || stops.length < TRAM_DEFAULTS.minStops) {
        return { ok: false, reason: "A tram loop requires at least two n-1950-tram-stop islands" };
    }

    const anchors = [
        { id: depot.id || "depot-1", x: depot.x, y: depot.y, isDepot: true, stopId: null },
        ...stops.map((s, idx) => ({
            id: s.id || `stop-${idx + 1}`,
            x: s.x,
            y: s.y,
            isDepot: false,
            stopId: s.id || `stop-${idx + 1}`
        }))
    ];

    const junctions = new Set(
        (options.junctions || []).map((j) => `${Math.round(j.x)},${Math.round(j.y)}`)
    );

    const waypoints = [{ x: anchors[0].x, y: anchors[0].y, stopId: null, isDepot: true, isJunction: false }];
    for (let i = 0; i < anchors.length; i += 1) {
        const a = anchors[i];
        const b = anchors[(i + 1) % anchors.length];
        // Build L-curve or direct segment along paved road
        const mid = options.curved === false ? null : { x: b.x, y: a.y };
        const segPts = mid && (a.x !== b.x && a.y !== b.y)
            ? [...interpolateSegment(a, mid), ...interpolateSegment(mid, b)]
            : interpolateSegment(a, b);
        for (const p of segPts) {
            p.isJunction = junctions.has(`${Math.round(p.x)},${Math.round(p.y)}`);
            waypoints.push(p);
        }
        const end = waypoints[waypoints.length - 1];
        end.stopId = b.stopId;
        end.isDepot = b.isDepot;
    }

    return {
        ok: true,
        assetDepot: TRAM_DEFAULTS.depotAsset,
        assetStop: TRAM_DEFAULTS.stopAsset,
        assetTram: TRAM_DEFAULTS.tramAsset,
        roadWidthTiles: roadWidth,
        waypoints,
        stops: stops.map((s, idx) => ({
            id: s.id || `stop-${idx + 1}`,
            x: s.x,
            y: s.y,
            waitingPassengers: Number.isFinite(s.waitingPassengers) ? s.waitingPassengers : 6,
            servedReachTiles: TRAM_DEFAULTS.serviceReachBonusTiles
        }))
    };
}

/**
 * Initialise tram network state.
 */
export function initTownTrams(options = {}) {
    const loop = options.loop || buildTramLoop(
        options.depot || { id: "depot-1", x: 10, y: 10 },
        options.stops || [
            { id: "stop-1", x: 22, y: 10, waitingPassengers: 8 },
            { id: "stop-2", x: 22, y: 20, waitingPassengers: 6 }
        ],
        { roadWidthTiles: options.roadWidthTiles ?? 2, junctions: options.junctions }
    );
    if (!loop.ok) {
        throw new Error(loop.reason);
    }

    const fleetSize = Math.max(1, Number.isFinite(options.fleetSize) ? options.fleetSize : 4);
    const startWaypoint = loop.waypoints[0];
    const trams = [];
    for (let i = 0; i < fleetSize; i += 1) {
        trams.push({
            id: `tram-${i + 1}`,
            asset: TRAM_DEFAULTS.tramAsset,
            x: startWaypoint.x,
            y: startWaypoint.y,
            waypointIndex: 0,
            progress: 0,
            heading16: 0,
            speed: 0,
            active: false,
            lightsOn: true,
            ringBell: false,
            lastSoundCue: null,
            status: "parked-depot",
            dwellTimerSec: 0,
            passengers: 0,
            hp: TRAM_DEFAULTS.maxHp,
            damaged: false,
            blocksMilitary: false,
            totalFares: 0,
            totalBoardings: 0
        });
    }

    return {
        townId: options.townId || "town-1",
        hour: Number.isFinite(options.hour) ? options.hour : 8,
        powerOn: options.powerOn !== false,
        dangerActive: Boolean(options.dangerActive),
        fleetSize,
        loop,
        trams,
        faresEarned: 0,
        evacuatedToShelter: 0,
        serviceReachTiles: TRAM_DEFAULTS.serviceReachBonusTiles,
        events: []
    };
}

/**
 * Repair or tow-clear a damaged tram back to the depot.
 */
export function towClearTram(state, tramId) {
    const tram = state.trams.find((t) => t.id === tramId);
    if (!tram) return { ok: false, reason: "Tram not found" };
    const depotPt = state.loop.waypoints[0];
    tram.x = depotPt.x;
    tram.y = depotPt.y;
    tram.waypointIndex = 0;
    tram.progress = 0;
    tram.speed = 0;
    tram.passengers = 0;
    tram.damaged = false;
    tram.hp = TRAM_DEFAULTS.maxHp;
    tram.active = false;
    tram.status = "parked-depot";
    state.events.push({ type: "tram-tow-cleared", tramId: tram.id, hour: state.hour });
    return { ok: true, tramId: tram.id };
}

/**
 * Damage a tram; if HP drops to 0 it halts awaiting repair or tow-clear.
 */
export function damageTram(state, tramId, amount) {
    const tram = state.trams.find((t) => t.id === tramId);
    if (!tram) return { ok: false };
    tram.hp = Math.max(0, tram.hp - Math.max(0, Number(amount) || 0));
    if (tram.hp <= 0) {
        tram.damaged = true;
        tram.speed = 0;
        tram.status = "damaged-awaiting-tow";
        state.events.push({ type: "tram-damaged", tramId: tram.id, hour: state.hour });
    }
    return { ok: true, hp: tram.hp, damaged: tram.damaged };
}

/**
 * Step all trams along the loop respecting timetable, power cuts, danger, pedestrians and military vehicles.
 */
export function stepTownTrams(state, context = {}) {
    const dt = Math.max(0, Number(context.dtSec) || 0.25);
    if (Number.isFinite(context.hour)) state.hour = ((context.hour % 24) + 24) % 24;
    if (context.powerOn !== undefined) state.powerOn = Boolean(context.powerOn);
    if (context.dangerActive !== undefined || context.shotsNearby !== undefined) {
        state.dangerActive = Boolean(context.dangerActive || context.shotsNearby);
    }

    const pedestrians = Array.isArray(context.pedestrians) ? context.pedestrians : [];
    const militaryVehicles = Array.isArray(context.militaryVehicles) ? context.militaryVehicles : [];
    const waypoints = state.loop.waypoints;
    const stepEvents = [];

    const targetActive = state.dangerActive ? 0 : getScheduledTramCount(state.hour, state.fleetSize);
    let currentlyActive = state.trams.filter((t) => t.active && !t.damaged).length;

    // Dispatch from depot up to timetable count (only when powered & quiet)
    if (state.powerOn && !state.dangerActive && currentlyActive < targetActive) {
        for (const tram of state.trams) {
            if (currentlyActive >= targetActive) break;
            if (!tram.active && !tram.damaged) {
                tram.active = true;
                tram.status = "running";
                tram.lightsOn = true;
                currentlyActive += 1;
                const ev = { type: "tram-dispatched", tramId: tram.id, hour: state.hour };
                stepEvents.push(ev);
                state.events.push(ev);
            }
        }
    }

    // Retire excess trams when at depot (e.g. after midnight)
    const retiring = !state.dangerActive && currentlyActive > targetActive;

    for (const tram of state.trams) {
        tram.blocksMilitary = false; // Always yield — armies are never blocked
        tram.ringBell = false;

        if (tram.damaged) {
            tram.speed = 0;
            tram.status = "damaged-awaiting-tow";
            continue;
        }
        if (!tram.active) {
            tram.speed = 0;
            tram.lightsOn = state.powerOn;
            tram.status = "parked-depot";
            continue;
        }

        // Danger: halt immediately, passengers exit to shelter (TW03)
        if (state.dangerActive) {
            tram.speed = 0;
            tram.status = "danger-halted";
            if (tram.passengers > 0) {
                state.evacuatedToShelter += tram.passengers;
                const ev = {
                    type: "tram-passengers-to-shelter",
                    tramId: tram.id,
                    count: tram.passengers,
                    ref: "TW03",
                    hour: state.hour
                };
                tram.passengers = 0;
                stepEvents.push(ev);
                state.events.push(ev);
            }
            continue;
        }

        // Power cut: coast to a halt with dark interiors until power returns
        if (!state.powerOn) {
            tram.speed = 0;
            tram.lightsOn = false;
            tram.status = "power-cut-halted";
            continue;
        }

        tram.lightsOn = true;

        // Pedestrian safety bell & yield
        const pedAhead = pedestrians.some((p) => Math.hypot(p.x - tram.x, p.y - tram.y) <= 2.2);
        if (pedAhead) {
            tram.speed = 0;
            tram.ringBell = true;
            tram.lastSoundCue = "tram-bell";
            tram.status = "yielding-pedestrian";
            stepEvents.push({ type: "tram-bell", tramId: tram.id });
            continue;
        }

        // Military vehicle yield (keep junction clear first if already inside junction box)
        const currentWp = waypoints[tram.waypointIndex];
        const milNear = militaryVehicles.some((m) => Math.hypot(m.x - tram.x, m.y - tram.y) <= 3.5);
        if (milNear && !currentWp.isJunction) {
            tram.speed = 0;
            tram.status = "yielding-military";
            continue;
        }

        // Dwell at stops for boarding & alighting
        if (tram.dwellTimerSec > 0) {
            tram.dwellTimerSec = Math.max(0, tram.dwellTimerSec - dt);
            tram.speed = 0;
            tram.status = "boarding";
            continue;
        }

        // Move along street-rail loop
        let distanceRemaining = TRAM_DEFAULTS.baseSpeedTilesPerSec * dt;
        tram.speed = TRAM_DEFAULTS.baseSpeedTilesPerSec;
        tram.status = currentWp.isJunction && milNear ? "clearing-junction" : "running";

        while (distanceRemaining > 0 && waypoints.length > 1) {
            const nextIdx = (tram.waypointIndex + 1) % waypoints.length;
            const a = waypoints[tram.waypointIndex];
            const b = waypoints[nextIdx];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const segLen = Math.hypot(dx, dy) || 1;
            tram.heading16 = headingIndex16(dx, dy);

            const leftOnSeg = (1 - tram.progress) * segLen;
            if (distanceRemaining >= leftOnSeg) {
                distanceRemaining -= leftOnSeg;
                tram.waypointIndex = nextIdx;
                tram.progress = 0;
                tram.x = b.x;
                tram.y = b.y;

                // Depot return when retiring
                if (b.isDepot && retiring && currentlyActive > targetActive) {
                    tram.active = false;
                    tram.speed = 0;
                    tram.passengers = 0;
                    tram.status = "parked-depot";
                    currentlyActive -= 1;
                    stepEvents.push({ type: "tram-returned-depot", tramId: tram.id, hour: state.hour });
                    break;
                }

                // Stop exchange & fares (TW36)
                if (b.stopId) {
                    const stop = state.loop.stops.find((s) => s.id === b.stopId);
                    if (stop) {
                        const alighting = Math.min(tram.passengers, Math.max(1, Math.floor(tram.passengers / 2)));
                        tram.passengers -= alighting;
                        const room = TRAM_DEFAULTS.capacity - tram.passengers;
                        const boarding = Math.min(room, stop.waitingPassengers);
                        if (boarding > 0) {
                            stop.waitingPassengers -= boarding;
                            tram.passengers += boarding;
                            const fare = boarding * TRAM_DEFAULTS.farePerPassenger;
                            tram.totalFares += fare;
                            tram.totalBoardings += boarding;
                            state.faresEarned += fare;
                            const ev = {
                                type: "tram-fare-collected",
                                tramId: tram.id,
                                stopId: stop.id,
                                boarding,
                                alighting,
                                fare,
                                ref: "TW36"
                            };
                            stepEvents.push(ev);
                            state.events.push(ev);
                        }
                        tram.dwellTimerSec = TRAM_DEFAULTS.stopDwellSec;
                        tram.status = "boarding";
                        break;
                    }
                }
            } else {
                tram.progress += distanceRemaining / segLen;
                tram.x = Math.round((a.x + dx * tram.progress) * 100) / 100;
                tram.y = Math.round((a.y + dy * tram.progress) * 100) / 100;
                distanceRemaining = 0;
            }
        }
    }

    return {
        activeCount: state.trams.filter((t) => t.active && !t.damaged).length,
        faresEarned: state.faresEarned,
        evacuatedToShelter: state.evacuatedToShelter,
        serviceReachTiles: state.powerOn && !state.dangerActive ? state.serviceReachTiles : 0,
        events: stepEvents
    };
}

/**
 * Save/load helpers.
 */
export function serializeTownTrams(state) {
    return JSON.stringify(state);
}

export function deserializeTownTrams(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        loop: {
            ...parsed.loop,
            waypoints: (parsed.loop.waypoints || []).map((w) => ({ ...w })),
            stops: (parsed.loop.stops || []).map((s) => ({ ...s }))
        },
        trams: (parsed.trams || []).map((t) => ({ ...t })),
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
