/**
 * Ambulances, hospitals and the people who work there (TW14).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Reuses TW04 (`src/game/fireBrigade.js`) rules for road safety, waiting three
 * streets away from fighting, turning back under fire, neutrality, vehicle
 * replacement, and cross-town trust penalties. Integrates with GM13
 * (`src/game/townMedicalRest.js`) for friendly-town wounded soldier recovery.
 *
 * No red cross and no red crescent: health vehicles are white/cream with a
 * pale-blue band and lamp.
 */

import { NEUTRAL_FACTION } from "../data/gameData.js";
import {
    BELL_YIELD_RADIUS_TILES,
    ENGINE_DESTROY_TRUST_PENALTY,
    ENGINE_REPLACE_SEC,
    FIGHT_HOLD_RADIUS_TILES,
    HOLD_BACK_TILES,
    QUIET_RESUME_SEC
} from "./fireBrigade.js";
import { hasTownDoctorAvailable } from "./townMedicalRest.js";
import {
    advanceAlongWay,
    findGroundWay,
    findNearestDoor,
    isPassableGroundTile
} from "./townWays.js";

export const MEDICAL_LIVERY = Object.freeze({
    bodyColor: "#f5f2e6",
    bandColor: "#7ab8e8",
    lampColor: "#9fd3ff",
    emblem: "pale-blue-band-and-lamp",
    noRedCross: true,
    noRedCrescent: true
});

export const INJURY_CAUSES = Object.freeze(["accident", "fire", "gas", "animal", "shells"]);
export const MIN_SOLDIER_TRUST = 20;
export const HELICOPTER_MIN_YEAR = 1953;
export const STRETCHER_BEARER_COUNT = 2;
export const STRETCHER_LOAD_SEC = 6;
export const HOSPITAL_HEAL_SEC = 20;
export const ON_SITE_HEAL_SEC = 35;
export const NURSE_SHIFT_DURATION_SEC = 480;

export const MEDICAL_FLEET_LAYOUTS = Object.freeze({
    village: Object.freeze({
        ambulances: 1,
        vehicleType: "doctor-car",
        onFootFallback: true,
        speedTilesPerSec: 2.4,
        beds: 2,
        hasHospital: false,
        hasHelipad: false
    }),
    "small-town": Object.freeze({
        ambulances: 1,
        vehicleType: "ambulance",
        onFootFallback: false,
        speedTilesPerSec: 4.0,
        beds: 4,
        hasHospital: true,
        hasHelipad: false
    }),
    "big-town": Object.freeze({
        ambulances: 2,
        vehicleType: "ambulance",
        onFootFallback: false,
        speedTilesPerSec: 4.4,
        beds: 8,
        hasHospital: true,
        hasHelipad: false
    }),
    "major-city": Object.freeze({
        ambulances: 4,
        vehicleType: "ambulance",
        onFootFallback: false,
        speedTilesPerSec: 4.8,
        beds: 16,
        hasHospital: true,
        hasHelipad: true
    })
});

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

function dist(ax, ay, bx, by) {
    return Math.hypot((bx || 0) - (ax || 0), (by || 0) - (ay || 0));
}

function moveToward(curX, curY, targetX, targetY, maxStep) {
    const d = dist(curX, curY, targetX, targetY);
    if (d <= maxStep || d === 0) {
        return { x: targetX, y: targetY, arrived: true };
    }
    const ratio = maxStep / d;
    return {
        x: curX + (targetX - curX) * ratio,
        y: curY + (targetY - curY) * ratio,
        arrived: false
    };
}

function layoutFor(size) {
    const key = String(size || "big-town").toLowerCase();
    return MEDICAL_FLEET_LAYOUTS[key] || MEDICAL_FLEET_LAYOUTS["big-town"];
}

/** True if a rescue helicopter may operate for this town/year. */
export function canUseRescueHelicopter(service, { year = 1950, lateMatch = false } = {}) {
    if (!service) return false;
    const isEligiblePlace = service.townSize === "major-city" || service.terrain === "mountains" || Boolean(service.hasHelipad);
    if (!isEligiblePlace) return false;
    return Boolean(lateMatch) || Math.trunc(Number(year) || 1950) >= HELICOPTER_MIN_YEAR;
}

/** True if the town is willing to treat wounded soldiers of `side`. */
export function isSoldierSideAccepted(town, side) {
    if (!side || side === NEUTRAL_FACTION) return false;
    if (Array.isArray(town?.hostileSides) && town.hostileSides.includes(side)) return false;
    const trust = Number(town?.trust?.[side]);
    return Number.isFinite(trust) && trust >= MIN_SOLDIER_TRUST;
}

/** Create a deterministic medical-service state for one town. */
export function createMedicalServiceState({
    townId = "town-1",
    townSize = "big-town",
    terrain = "temperate",
    x = 10,
    y = 10,
    homeX = null,
    homeY = null,
    hasHospital = null,
    beds = null,
    trust = { factionA: 60, factionB: 5 },
    hostileSides = [],
    hungry = false,
    dark = false,
    epidemic = false,
    tileMap = null,
    town = null,
    allTowns = null
} = {}) {
    const layout = layoutFor(townSize);
    let hx = homeX === null ? x : homeX;
    let hy = homeY === null ? y : homeY;
    if (tileMap && !isPassableGroundTile(tileMap, Math.floor(hx), Math.floor(hy), { kind: "road-vehicle" })) {
        const door = findNearestDoor(tileMap, hx, hy, town, allTowns, { kind: "road-vehicle" });
        if (door) {
            hx = door.x;
            hy = door.y;
        }
    }
    const effectiveHospital = hasHospital === null ? layout.hasHospital : Boolean(hasHospital);
    const effectiveBeds = beds === null ? layout.beds : Math.max(0, Math.trunc(Number(beds) || 0));

    const vehicles = Array.from({ length: layout.ambulances }, (_, i) => ({
        id: `${townId}-amb-${i + 1}`,
        vehicleType: layout.vehicleType,
        faction: NEUTRAL_FACTION,
        livery: MEDICAL_LIVERY.emblem,
        x: hx,
        y: hy,
        homeX: hx,
        homeY: hy,
        state: "idle", // idle | en-route | holding-back | loading | to-hospital | returning | lost
        bellOn: false,
        bellYieldRadius: BELL_YIELD_RADIUS_TILES,
        stretcherBearers: STRETCHER_BEARER_COUNT,
        assignedVictimId: null,
        loadTimerSec: 0,
        quietTimerSec: 0,
        replaceTimerSec: 0,
        speedTilesPerSec: layout.speedTilesPerSec
    }));

    return {
        townId: String(townId),
        townSize: String(townSize),
        terrain: String(terrain),
        x: Number(x) || 0,
        y: Number(y) || 0,
        hospitalX: hx,
        hospitalY: hy,
        hasHospital: effectiveHospital,
        hasHelipad: Boolean(layout.hasHelipad || terrain === "mountains"),
        onFootFallback: layout.onFootFallback,
        beds: effectiveBeds,
        occupiedBeds: 0,
        trust: { ...trust },
        hostileSides: [...hostileSides],
        hungry: Boolean(hungry),
        dark: Boolean(dark),
        epidemic: Boolean(epidemic),
        nextVictimSeq: 1,
        vehicles,
        helicopter: {
            id: `${townId}-heli-1`,
            faction: NEUTRAL_FACTION,
            x: hx,
            y: hy,
            homeX: hx,
            homeY: hy,
            state: "idle",
            assignedVictimId: null,
            loadTimerSec: 0,
            speedTilesPerSec: 9.0
        },
        victims: [],
        events: []
    };
}

/** Report someone hurt by accident, fire, gas, animal, or shells. */
export function reportInjury(service, {
    x = 0,
    y = 0,
    homeX = null,
    homeY = null,
    cause = "accident",
    isSoldier = false,
    side = NEUTRAL_FACTION,
    roadReachable = true,
    tileMap = null,
    town = null,
    allTowns = null
} = {}) {
    const cleanCause = INJURY_CAUSES.includes(cause) ? cause : "accident";
    const id = `${service.townId}-vic-${service.nextVictimSeq++}`;
    let vx = Number(x) || 0;
    let vy = Number(y) || 0;
    let vhx = homeX === null ? vx : Number(homeX);
    let vhy = homeY === null ? vy : Number(homeY);
    let reachable = Boolean(roadReachable);
    if (tileMap) {
        if (!isPassableGroundTile(tileMap, Math.floor(vx), Math.floor(vy), { kind: "foot" })) {
            const door = findNearestDoor(tileMap, vx, vy, town, allTowns, { kind: "foot" });
            if (door) {
                vx = door.x;
                vy = door.y;
            }
        }
        if (!isPassableGroundTile(tileMap, Math.floor(vhx), Math.floor(vhy), { kind: "foot" })) {
            const door = findNearestDoor(tileMap, vhx, vhy, town, allTowns, { kind: "foot" });
            if (door) {
                vhx = door.x;
                vhy = door.y;
            }
        }
        const hosp = { x: service.hospitalX, y: service.hospitalY };
        const vicDoor = findNearestDoor(tileMap, vx, vy, town, allTowns, { kind: "road-vehicle" });
        if (!vicDoor || !findGroundWay(tileMap, hosp, vicDoor, { kind: "road-vehicle" })) {
            reachable = false;
        }
    }

    if (isSoldier && !isSoldierSideAccepted(service, side)) {
        const refused = {
            id,
            x: vx,
            y: vy,
            homeX: vhx,
            homeY: vhy,
            cause: cleanCause,
            isSoldier: true,
            side: String(side || NEUTRAL_FACTION),
            roadReachable: reachable,
            status: "refused-distrust",
            assignedUnitId: null,
            healTimerSec: 0,
            waitReason: "distrusted-side"
        };
        service.victims.push(refused);
        service.events.push({ type: "refused", victimId: id, reason: "distrusted-side" });
        return refused;
    }

    const victim = {
        id,
        x: vx,
        y: vy,
        homeX: vhx,
        homeY: vhy,
        cause: cleanCause,
        isSoldier: Boolean(isSoldier),
        side: String(side || NEUTRAL_FACTION),
        roadReachable: reachable,
        status: "waiting", // waiting | assigned | loading | in-transit | healing | stabilized | walking-home | recovered | refused-distrust
        assignedUnitId: null,
        healTimerSec: 0,
        waitReason: null
    };
    service.victims.push(victim);
    service.events.push({ type: "call", victimId: id, cause: cleanCause });
    return victim;
}

function nearestFightDist(x, y, fights = []) {
    let best = Infinity;
    for (let i = 0; i < fights.length; i++) {
        const f = fights[i];
        const d = dist(x, y, f.x, f.y);
        if (d < best) best = d;
    }
    return best;
}

function findVictim(service, id) {
    return service.victims.find((v) => v.id === id) || null;
}

/** Destroy a medical vehicle; starts replacement timer and penalizes town trust if attacked on purpose. */
export function destroyMedicalVehicle(service, vehicleId, {
    attackerSide = null,
    allTowns = null
} = {}) {
    const v = service.vehicles.find((u) => u.id === vehicleId);
    if (!v || v.state === "lost") return false;

    if (v.assignedVictimId) {
        const vic = findVictim(service, v.assignedVictimId);
        if (vic && (vic.status === "assigned" || vic.status === "loading" || vic.status === "in-transit")) {
            vic.status = "waiting";
            vic.assignedUnitId = null;
            vic.waitReason = "vehicle-lost";
        }
    }

    v.state = "lost";
    v.bellOn = false;
    v.assignedVictimId = null;
    v.replaceTimerSec = ENGINE_REPLACE_SEC;
    v.x = v.homeX;
    v.y = v.homeY;

    if (attackerSide && attackerSide !== NEUTRAL_FACTION) {
        const towns = Array.isArray(allTowns) && allTowns.length > 0 ? allTowns : [service];
        for (let i = 0; i < towns.length; i++) {
            const t = towns[i];
            if (!t.trust) t.trust = {};
            const prev = Number(t.trust[attackerSide]) || 0;
            t.trust[attackerSide] = clamp(prev - ENGINE_DESTROY_TRUST_PENALTY, 0, 100);
        }
        service.events.push({ type: "trust-penalty", attackerSide, penalty: ENGINE_DESTROY_TRUST_PENALTY });
    }
    service.events.push({ type: "vehicle-lost", vehicleId });
    return true;
}

/** Advance one deterministic simulation tick for ambulances, helicopter, hospital beds, and patients. */
export function stepMedicalService(service, dtSec = 1, {
    fights = [],
    underFireVehicleIds = [],
    year = 1950,
    lateMatch = false,
    tileMap = null,
    town = null,
    allTowns = null
} = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    const underFire = new Set(underFireVehicleIds);
    const doctorReady = hasTownDoctorAvailable(service);

    const snapActor = (actor, kind) => {
        if (!tileMap || !actor) return;
        if (!isPassableGroundTile(tileMap, Math.floor(actor.x), Math.floor(actor.y), { kind })) {
            const door = findNearestDoor(tileMap, actor.x, actor.y, town, allTowns, { kind });
            if (door) {
                actor.x = door.x;
                actor.y = door.y;
            }
        }
        if (Number.isFinite(actor.homeX) && Number.isFinite(actor.homeY)
            && !isPassableGroundTile(tileMap, Math.floor(actor.homeX), Math.floor(actor.homeY), { kind })) {
            const door = findNearestDoor(tileMap, actor.homeX, actor.homeY, town, allTowns, { kind });
            if (door) {
                actor.homeX = door.x;
                actor.homeY = door.y;
            }
        }
    };

    const moveGround = (actor, targetX, targetY, maxStep, kind) => {
        if (!tileMap) return moveToward(actor.x, actor.y, targetX, targetY, maxStep);
        snapActor(actor, kind);
        const dest = isPassableGroundTile(tileMap, Math.floor(targetX), Math.floor(targetY), { kind })
            ? { x: targetX, y: targetY }
            : findNearestDoor(tileMap, targetX, targetY, town, allTowns, { kind });
        if (!dest) return { x: actor.x, y: actor.y, arrived: false, noWay: true };
        const way = findGroundWay(tileMap, actor, dest, { kind });
        if (!way || way.length === 0) return { x: actor.x, y: actor.y, arrived: false, noWay: true };
        const moved = advanceAlongWay(way, actor.x, actor.y, maxStep);
        const rx = isPassableGroundTile(tileMap, Math.floor(moved.x), Math.floor(moved.y), { kind }) ? moved.x : actor.x;
        const ry = isPassableGroundTile(tileMap, Math.floor(moved.x), Math.floor(moved.y), { kind }) ? moved.y : actor.y;
        return { x: rx, y: ry, arrived: moved.arrived || dist(rx, ry, dest.x, dest.y) <= 0.08, noWay: false };
    };

    if (tileMap) {
        if (!isPassableGroundTile(tileMap, Math.floor(service.hospitalX), Math.floor(service.hospitalY), { kind: "road-vehicle" })) {
            const door = findNearestDoor(tileMap, service.hospitalX, service.hospitalY, town, allTowns, { kind: "road-vehicle" });
            if (door) {
                service.hospitalX = door.x;
                service.hospitalY = door.y;
            }
        }
        for (const veh of service.vehicles) snapActor(veh, "road-vehicle");
        for (const vic of service.victims) {
            if (vic.status !== "healing" && vic.status !== "in-transit") {
                snapActor(vic, "foot");
            }
        }
    }

    // 1. Replace lost vehicles over ENGINE_REPLACE_SEC.
    for (const veh of service.vehicles) {
        if (veh.state === "lost") {
            veh.replaceTimerSec = Math.max(0, veh.replaceTimerSec - dt);
            if (veh.replaceTimerSec === 0) {
                veh.state = "idle";
                service.events.push({ type: "vehicle-replaced", vehicleId: veh.id });
            }
        }
    }

    // 2. Dispatch idle road ambulances / helicopter to waiting victims.
    const orderedVictims = [...service.victims].sort((a, b) => a.id.localeCompare(b.id));
    for (const vic of orderedVictims) {
        if (vic.status !== "waiting") continue;

        if (service.hasHospital && service.occupiedBeds >= service.beds) {
            vic.waitReason = "beds-full";
            continue;
        }

        if (tileMap && vic.roadReachable) {
            const vicDoor = findNearestDoor(tileMap, vic.x, vic.y, town, allTowns, { kind: "road-vehicle" });
            const hospWay = vicDoor
                ? findGroundWay(tileMap, { x: service.hospitalX, y: service.hospitalY }, vicDoor, { kind: "road-vehicle" })
                : null;
            if (!hospWay) {
                vic.roadReachable = false;
                vic.waitReason = "no-way";
            }
        }

        // Road-unreachable victim: try late-match rescue helicopter in city/mountains.
        if (!vic.roadReachable) {
            if (canUseRescueHelicopter(service, { year, lateMatch }) && service.helicopter.state === "idle") {
                service.helicopter.state = "en-route";
                service.helicopter.assignedVictimId = vic.id;
                vic.status = "assigned";
                vic.assignedUnitId = service.helicopter.id;
                vic.waitReason = null;
                service.events.push({ type: "heli-dispatch", victimId: vic.id });
            } else {
                vic.waitReason = canUseRescueHelicopter(service, { year, lateMatch }) ? "heli-busy" : (vic.waitReason === "no-way" ? "no-way" : "no-helicopter");
            }
            continue;
        }

        // Choose nearest idle road vehicle.
        const free = service.vehicles
            .filter((u) => u.state === "idle")
            .sort((a, b) => {
                const da = dist(a.x, a.y, vic.x, vic.y);
                const db = dist(b.x, b.y, vic.x, vic.y);
                if (da !== db) return da - db;
                return a.id.localeCompare(b.id);
            });

        if (free.length === 0) {
            vic.waitReason = "no-free-ambulance";
            continue;
        }

        const chosen = free[0];
        if (tileMap) {
            const vicDoor = findNearestDoor(tileMap, vic.x, vic.y, town, allTowns, { kind: "road-vehicle" });
            if (!vicDoor || !findGroundWay(tileMap, chosen, vicDoor, { kind: "road-vehicle" })) {
                vic.roadReachable = false;
                vic.waitReason = "no-way";
                continue;
            }
        }
        chosen.state = "en-route";
        chosen.bellOn = true;
        chosen.assignedVictimId = vic.id;
        chosen.quietTimerSec = 0;
        vic.status = "assigned";
        vic.assignedUnitId = chosen.id;
        vic.waitReason = null;
        service.events.push({ type: "dispatch", vehicleId: chosen.id, victimId: vic.id });
    }

    // 3. Step road vehicles.
    for (const veh of service.vehicles) {
        if (veh.state === "idle" || veh.state === "lost") continue;

        if (underFire.has(veh.id) && veh.state !== "returning") {
            const vic = findVictim(service, veh.assignedVictimId);
            if (vic && (vic.status === "assigned" || vic.status === "loading")) {
                vic.status = "waiting";
                vic.assignedUnitId = null;
                vic.waitReason = "under-fire";
            }
            veh.assignedVictimId = null;
            veh.state = "returning";
            veh.bellOn = false;
            service.events.push({ type: "turn-back", vehicleId: veh.id });
        }

        const stepDist = veh.speedTilesPerSec * dt;

        if (veh.state === "en-route" || veh.state === "holding-back") {
            const vic = findVictim(service, veh.assignedVictimId);
            if (!vic) {
                veh.state = "returning";
                veh.bellOn = false;
                continue;
            }
            const fightD = nearestFightDist(vic.x, vic.y, fights);
            if (fightD < FIGHT_HOLD_RADIUS_TILES) {
                veh.state = "holding-back";
                veh.quietTimerSec = 0;
                const dToVic = dist(veh.x, veh.y, vic.x, vic.y);
                if (dToVic > HOLD_BACK_TILES) {
                    const m = moveGround(veh, vic.x, vic.y, Math.min(stepDist, dToVic - HOLD_BACK_TILES), "road-vehicle");
                    veh.x = m.x;
                    veh.y = m.y;
                }
                continue;
            }
            if (veh.state === "holding-back") {
                veh.quietTimerSec += dt;
                if (veh.quietTimerSec < QUIET_RESUME_SEC) continue;
                veh.state = "en-route";
                continue;
            }

            const moved = moveGround(veh, vic.x, vic.y, stepDist, "road-vehicle");
            if (moved.noWay) {
                vic.status = "waiting";
                vic.assignedUnitId = null;
                vic.roadReachable = false;
                vic.waitReason = "no-way";
                veh.assignedVictimId = null;
                veh.state = "returning";
                veh.bellOn = false;
                continue;
            }
            veh.x = moved.x;
            veh.y = moved.y;
            if (moved.arrived) {
                veh.state = "loading";
                veh.loadTimerSec = STRETCHER_LOAD_SEC;
                vic.status = "loading";
                service.events.push({ type: "stretcher", vehicleId: veh.id, victimId: vic.id, bearers: STRETCHER_BEARER_COUNT });
            }
        } else if (veh.state === "loading") {
            const vic = findVictim(service, veh.assignedVictimId);
            if (!vic) {
                veh.state = "returning";
                continue;
            }
            veh.loadTimerSec = Math.max(0, veh.loadTimerSec - dt);
            if (veh.loadTimerSec === 0) {
                if (!service.hasHospital) {
                    // No hospital in town/village: stabilize on site and return home.
                    vic.status = "stabilized";
                    vic.healTimerSec = ON_SITE_HEAL_SEC;
                    vic.assignedUnitId = null;
                    veh.assignedVictimId = null;
                    veh.state = "returning";
                    veh.bellOn = false;
                    service.events.push({ type: "stabilized-no-hospital", victimId: vic.id });
                } else {
                    veh.state = "to-hospital";
                    vic.status = "in-transit";
                    service.events.push({ type: "loaded", vehicleId: veh.id, victimId: vic.id });
                }
            }
        } else if (veh.state === "to-hospital") {
            const vic = findVictim(service, veh.assignedVictimId);
            const moved = moveGround(veh, service.hospitalX, service.hospitalY, stepDist, "road-vehicle");
            if (moved.noWay) {
                if (vic) {
                    vic.status = "stabilized";
                    vic.healTimerSec = ON_SITE_HEAL_SEC;
                    vic.assignedUnitId = null;
                }
                veh.assignedVictimId = null;
                veh.state = "idle";
                veh.bellOn = false;
                continue;
            }
            veh.x = moved.x;
            veh.y = moved.y;
            if (vic) {
                vic.x = moved.x;
                vic.y = moved.y;
            }
            if (moved.arrived) {
                if (vic) {
                    if (service.occupiedBeds < service.beds) {
                        service.occupiedBeds++;
                        vic.status = "healing";
                        vic.healTimerSec = HOSPITAL_HEAL_SEC;
                        service.events.push({ type: "admitted", victimId: vic.id });
                    } else {
                        vic.status = "waiting";
                        vic.waitReason = "beds-full";
                    }
                    vic.assignedUnitId = null;
                }
                veh.assignedVictimId = null;
                veh.state = "idle";
                veh.bellOn = false;
            }
        } else if (veh.state === "returning") {
            const moved = moveGround(veh, veh.homeX, veh.homeY, stepDist, "road-vehicle");
            if (moved.noWay) {
                veh.state = "idle";
                veh.bellOn = false;
                continue;
            }
            veh.x = moved.x;
            veh.y = moved.y;
            if (moved.arrived) {
                veh.state = "idle";
                veh.bellOn = false;
            }
        }
    }

    // 4. Step rescue helicopter.
    const heli = service.helicopter;
    if (heli.state !== "idle") {
        const vic = findVictim(service, heli.assignedVictimId);
        const hStep = heli.speedTilesPerSec * dt;
        if (heli.state === "en-route" && vic) {
            const moved = moveToward(heli.x, heli.y, vic.x, vic.y, hStep);
            heli.x = moved.x;
            heli.y = moved.y;
            if (moved.arrived) {
                heli.state = "loading";
                heli.loadTimerSec = STRETCHER_LOAD_SEC;
                vic.status = "loading";
            }
        } else if (heli.state === "loading" && vic) {
            heli.loadTimerSec = Math.max(0, heli.loadTimerSec - dt);
            if (heli.loadTimerSec === 0) {
                heli.state = "to-hospital";
                vic.status = "in-transit";
            }
        } else if (heli.state === "to-hospital") {
            const moved = moveToward(heli.x, heli.y, service.hospitalX, service.hospitalY, hStep);
            heli.x = moved.x;
            heli.y = moved.y;
            if (vic) {
                vic.x = moved.x;
                vic.y = moved.y;
            }
            if (moved.arrived) {
                if (vic && service.occupiedBeds < service.beds) {
                    service.occupiedBeds++;
                    vic.status = "healing";
                    vic.healTimerSec = HOSPITAL_HEAL_SEC;
                    vic.assignedUnitId = null;
                    service.events.push({ type: "heli-admitted", victimId: vic.id });
                }
                heli.assignedVictimId = null;
                heli.state = "idle";
            }
        }
    }

    // 5. Heal admitted & stabilized patients; discharged patients walk home.
    for (const vic of service.victims) {
        if (vic.status === "healing" && doctorReady) {
            vic.healTimerSec = Math.max(0, vic.healTimerSec - dt);
            if (vic.healTimerSec === 0) {
                service.occupiedBeds = Math.max(0, service.occupiedBeds - 1);
                vic.status = "walking-home";
                service.events.push({ type: "discharged", victimId: vic.id });
            }
        } else if (vic.status === "stabilized") {
            vic.healTimerSec = Math.max(0, vic.healTimerSec - dt);
            if (vic.healTimerSec === 0) {
                vic.status = "recovered";
                service.events.push({ type: "recovered", victimId: vic.id });
            }
        } else if (vic.status === "walking-home") {
            const moved = moveGround(vic, vic.homeX, vic.homeY, 1.5 * dt, "foot");
            if (moved.noWay) {
                vic.status = "recovered";
                vic.stayedAtDoor = true;
                service.events.push({ type: "home", victimId: vic.id });
                continue;
            }
            vic.x = moved.x;
            vic.y = moved.y;
            if (moved.arrived) {
                vic.status = "recovered";
                service.events.push({ type: "home", victimId: vic.id });
            }
        }
    }

    return service;
}

/** Ambient hospital activity snapshot (shifts, garden patients, visitors, epidemic tents/queues). */
export function getHospitalLifeSnapshot(service, { simTimeSec = 0, epidemic = null } = {}) {
    const isEpidemic = epidemic === null ? Boolean(service?.epidemic) : Boolean(epidemic);
    if (!service?.hasHospital) {
        return {
            hasHospital: false,
            visitors: 0,
            gardenPatients: 0,
            nurseShift: 0,
            doctorBreakBehindHouse: false,
            epidemicQueue: 0,
            triageTents: 0
        };
    }
    const occupied = Math.max(0, Math.trunc(Number(service.occupiedBeds) || 0));
    const shift = Math.trunc(Math.max(0, Number(simTimeSec) || 0) / NURSE_SHIFT_DURATION_SEC) % 3;
    return {
        hasHospital: true,
        visitors: Math.min(8, Math.max(1, occupied)),
        gardenPatients: Math.min(4, Math.trunc(occupied / 2)),
        nurseShift: shift,
        doctorBreakBehindHouse: Math.trunc(Math.max(0, Number(simTimeSec) || 0)) % 180 >= 150,
        epidemicQueue: isEpidemic ? Math.max(4, service.victims.filter((v) => v.status === "waiting").length + 4) : 0,
        triageTents: isEpidemic ? Math.max(1, Math.ceil(service.beds / 6)) : 0
    };
}

/** Serialize full medical service state to a JSON-safe snapshot. */
export function serializeMedicalService(service) {
    return JSON.parse(JSON.stringify(service));
}

/** Restore medical service state from serialized snapshot. */
export function deserializeMedicalService(data) {
    return JSON.parse(JSON.stringify(data));
}

/** Deterministic FNV-1a replay hash of medical service state. */
export function hashMedicalService(service) {
    const payload = JSON.stringify(serializeMedicalService(service));
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}
