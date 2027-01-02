/**
 * Campaign stealth recon, night photography, courier extraction, civilian
 * evacuation, squad-only no-base phases, and scripted truce zones (CM10).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Also provides the reusable evacuee/refugee escort state machine used by TW10.
 */

import {
    advanceAlongWay,
    findGroundWay,
    findNearestDoor,
    isPassableGroundTile
} from "../game/townWays.js";

export const PROOF_TARGETS = Object.freeze([
    "cold-smokeless-furnace",
    "open-crystal-tailgate",
    "geneva-quay-crates"
]);

export const DEFAULT_BUILDER_UNIT = "mobile-command-trailer";
export const DEFAULT_EXIT_ZONE = "the-cairo-lantern";
export const DEFAULT_RELIEF_CAMP = "field-hospital";
export const DEFAULT_CAMERA_CHANNEL_SEC = 4;
export const DEFAULT_COMPASS_RANGE_TILES = 20;

function dist(ax, ay, bx, by) {
    return Math.hypot((bx || 0) - (ax || 0), (by || 0) - (ay || 0));
}

function pointInZone(x, y, zone) {
    if (!zone) return false;
    if (Number.isFinite(Number(zone.radius))) {
        return dist(x, y, zone.x, zone.y) <= Number(zone.radius);
    }
    const zx = Number(zone.x) || 0;
    const zy = Number(zone.y) || 0;
    const zw = Number(zone.width) || 0;
    const zh = Number(zone.height) || 0;
    return x >= zx && x <= zx + zw && y >= zy && y <= zy + zh;
}

/** 1. No-base squad-only phase state (Front 1, Panel 3.1). */
export function createNoBasePhaseState({
    allowNoBase = true,
    finishWithoutBuilding = false,
    builderUnitType = DEFAULT_BUILDER_UNIT,
    safeCampZone = { x: 20, y: 20, radius: 4 }
} = {}) {
    return {
        allowNoBase: Boolean(allowNoBase),
        finishWithoutBuilding: Boolean(finishWithoutBuilding),
        builderUnitType: String(builderUnitType || DEFAULT_BUILDER_UNIT),
        safeCampZone: { ...safeCampZone },
        builderUnlocked: false,
        spawnEvents: []
    };
}

/** Evaluate whether a no-base phase should fail for missing base or unlock the builder rig. */
export function stepNoBasePhase(state, units = [], { hasBase = false } = {}) {
    if (!state) return { defeatedForNoBase: false, unlockedBuilder: false };
    const defeatedForNoBase = !state.allowNoBase && !hasBase;
    let unlockedBuilder = false;

    if (!state.builderUnlocked && !state.finishWithoutBuilding) {
        const reached = units.find((u) => u && u.alive !== false && pointInZone(u.x, u.y, state.safeCampZone));
        if (reached) {
            state.builderUnlocked = true;
            unlockedBuilder = true;
            state.spawnEvents.push({
                type: "unlock-builder",
                unitType: state.builderUnitType,
                x: reached.x,
                y: reached.y
            });
        }
    }

    return { defeatedForNoBase, unlockedBuilder };
}

/** 2. Unarmed civilian evacuee / refugee group (UN 1 Panel 2.1, Front 1 Panel 3.1, TW10). */
export function createEvacueeGroup({
    id = "evac-1",
    total = 8,
    minSurvivors = 5,
    x = 0,
    y = 0,
    gate = { x: 10, y: 0, radius: 2 },
    reliefCamp = { id: DEFAULT_RELIEF_CAMP, x: 24, y: 0, radius: 3 },
    speedTilesPerSec = 1.5,
    fromTown = null,
    toTown = null,
    tileMap = null,
    town = null,
    allTowns = null
} = {}) {
    const count = Math.max(0, Math.trunc(Number(total) || 0));
    const min = Math.max(0, Math.min(count, Math.trunc(Number(minSurvivors) || 0)));
    let gx = Number(x) || 0;
    let gy = Number(y) || 0;
    if (tileMap && !isPassableGroundTile(tileMap, Math.floor(gx), Math.floor(gy), { kind: "foot" })) {
        const door = findNearestDoor(tileMap, gx, gy, town, allTowns, { kind: "foot" });
        if (door) {
            gx = door.x;
            gy = door.y;
        }
    }
    return {
        id: String(id),
        total: count,
        alive: count,
        arrived: 0,
        lost: 0,
        minSurvivors: min,
        x: gx,
        y: gy,
        gate: { ...gate },
        reliefCamp: { ...reliefCamp },
        speedTilesPerSec: Number(speedTilesPerSec) || 1.5,
        passedGate: false,
        stage: "moving-to-gate", // moving-to-gate | moving-to-camp | arrived | failed
        stayedHome: false,
        fromTown,
        toTown
    };
}

/** Record civilian evacuee casualties (reduces alive count and increments lost count). */
export function loseEvacuees(group, count = 1) {
    if (!group || group.stage === "arrived" || group.stage === "failed") return group;
    const drop = Math.max(0, Math.min(group.alive, Math.trunc(Number(count) || 0)));
    group.alive -= drop;
    group.lost += drop;
    if (group.alive + group.arrived < group.minSurvivors) {
        group.stage = "failed";
    }
    return group;
}

/** Advance evacuee group along crater-ring gate route to the relief camp. */
export function stepEvacueeGroup(group, dtSec = 1, {
    escortPresent = true,
    blocked = false,
    tileMap = null,
    town = null,
    allTowns = null
} = {}) {
    if (!group || group.stage === "arrived" || group.stage === "failed") return group;
    if (tileMap && !isPassableGroundTile(tileMap, Math.floor(group.x), Math.floor(group.y), { kind: "foot" })) {
        const door = findNearestDoor(tileMap, group.x, group.y, town, allTowns, { kind: "foot" });
        if (door) {
            group.x = door.x;
            group.y = door.y;
        }
    }
    if (blocked || !escortPresent) return group;

    const rawTarget = group.passedGate ? group.reliefCamp : group.gate;
    const step = group.speedTilesPerSec * Math.max(0, Number(dtSec) || 0);

    if (tileMap) {
        const target = isPassableGroundTile(tileMap, Math.floor(rawTarget.x), Math.floor(rawTarget.y), { kind: "foot" })
            ? rawTarget
            : findNearestDoor(tileMap, rawTarget.x, rawTarget.y, town, allTowns, { kind: "foot" });
        if (!target) {
            group.stayedHome = true;
            return group;
        }
        const way = findGroundWay(tileMap, group, target, { kind: "foot" });
        if (!way || way.length === 0) {
            group.stayedHome = true;
            return group;
        }
        group.stayedHome = false;
        const moved = advanceAlongWay(way, group.x, group.y, step);
        if (isPassableGroundTile(tileMap, Math.floor(moved.x), Math.floor(moved.y), { kind: "foot" })) {
            group.x = moved.x;
            group.y = moved.y;
        }
        const d = dist(group.x, group.y, target.x, target.y);
        if (moved.arrived || d <= (Number(rawTarget.radius) || 1)) {
            if (!group.passedGate) {
                group.passedGate = true;
                group.stage = "moving-to-camp";
            } else {
                group.arrived = group.alive;
                group.alive = 0;
                group.stage = group.arrived >= group.minSurvivors ? "arrived" : "failed";
            }
        }
        return group;
    }

    const target = rawTarget;
    const d = dist(group.x, group.y, target.x, target.y);

    if (d <= step || d <= (Number(target.radius) || 1)) {
        group.x = target.x;
        group.y = target.y;
        if (!group.passedGate) {
            group.passedGate = true;
            group.stage = "moving-to-camp";
        } else {
            group.arrived = group.alive;
            group.alive = 0;
            group.stage = group.arrived >= group.minSurvivors ? "arrived" : "failed";
        }
    } else {
        const ratio = step / d;
        group.x += (target.x - group.x) * ratio;
        group.y += (target.y - group.y) * ratio;
    }

    return group;
}

/** Outcome of an evacuee group escort objective. */
export function evaluateEvacueeOutcome(group) {
    if (!group) return "failed";
    if (group.stage === "failed") return "failed";
    if (group.stage === "arrived") return group.arrived >= group.minSurvivors ? "success" : "failed";
    return "pending";
}

/** 3a. Searchlight / enemy sight cone test (`B12` lights & cones). */
export function isPointInCone(point, cone) {
    if (!point || !cone || cone.active === false) return false;
    const dx = (Number(point.x) || 0) - (Number(cone.x) || 0);
    const dy = (Number(point.y) || 0) - (Number(cone.y) || 0);
    const d = Math.hypot(dx, dy);
    const range = Number(cone.range) || 0;
    if (d > range) return false;
    if (d === 0) return true;

    const dirRad = ((Number(cone.dirDeg) || 0) * Math.PI) / 180;
    const halfConeRad = ((Number(cone.halfAngleDeg) || 30) * Math.PI) / 180;
    const dot = (dx / d) * Math.cos(dirRad) + (dy / d) * Math.sin(dirRad);
    return dot >= Math.cos(halfConeRad);
}

/** Check stealth alarm state against enemy sight and searchlight cones. */
export function evaluateStealthDetection(observer, cones = []) {
    const detectedBy = [];
    for (let i = 0; i < cones.length; i++) {
        const cone = cones[i];
        if (isPointInCone(observer, cone)) {
            detectedBy.push(cone.id || `cone-${i + 1}`);
        }
    }
    return {
        detected: detectedBy.length > 0,
        alarmRaised: detectedBy.length > 0,
        detectedBy
    };
}

/** 3b. Magnetic compass needle swinging toward nearby covered crystal trucks (`M17`). */
export function getCrystalCompassReading(observer, trucks = [], { maxRange = DEFAULT_COMPASS_RANGE_TILES } = {}) {
    let best = null;
    let bestDist = Infinity;

    for (let i = 0; i < trucks.length; i++) {
        const t = trucks[i];
        if (!t || !t.carryingCrystal) continue;
        const d = dist(observer.x, observer.y, t.x, t.y);
        if (d <= maxRange && d < bestDist) {
            bestDist = d;
            best = t;
        }
    }

    if (!best) {
        return { swinging: false, angleDeg: 0, distance: null, truckId: null };
    }
    const rad = Math.atan2((best.y || 0) - (observer.y || 0), (best.x || 0) - (observer.x || 0));
    const deg = ((Math.round((rad * 180) / Math.PI) % 360) + 360) % 360;
    return {
        swinging: true,
        angleDeg: deg,
        distance: bestDist,
        truckId: best.id || null
    };
}

/** 3c. Channelled camera-sightline capture on tagged proof targets (Panel 3.3). */
export function createPhotoObjectiveState({
    targets = PROOF_TARGETS,
    channelDurationSec = DEFAULT_CAMERA_CHANNEL_SEC
} = {}) {
    return {
        channelDurationSec: Math.max(0.5, Number(channelDurationSec) || DEFAULT_CAMERA_CHANNEL_SEC),
        activeTarget: null,
        progressSec: 0,
        captured: targets.reduce((acc, t) => {
            acc[t] = false;
            return acc;
        }, {})
    };
}

export function stepCameraCapture(photoState, {
    targetTag = null,
    hasSightline = false,
    dtSec = 1
} = {}) {
    if (!photoState || !targetTag || !(targetTag in photoState.captured)) {
        if (photoState) {
            photoState.activeTarget = null;
            photoState.progressSec = 0;
        }
        return { capturedNow: false, allCaptured: false };
    }
    if (photoState.captured[targetTag]) {
        return {
            capturedNow: false,
            allCaptured: Object.values(photoState.captured).every(Boolean)
        };
    }
    if (!hasSightline) {
        photoState.activeTarget = null;
        photoState.progressSec = 0;
        return { capturedNow: false, allCaptured: false };
    }

    if (photoState.activeTarget !== targetTag) {
        photoState.activeTarget = targetTag;
        photoState.progressSec = 0;
    }
    photoState.progressSec += Math.max(0, Number(dtSec) || 0);

    let capturedNow = false;
    if (photoState.progressSec >= photoState.channelDurationSec) {
        photoState.captured[targetTag] = true;
        photoState.activeTarget = null;
        photoState.progressSec = 0;
        capturedNow = true;
    }
    return {
        capturedNow,
        allCaptured: Object.values(photoState.captured).every(Boolean)
    };
}

/** 4a. Carryable/droppable objective item (`film-roll`, Front 3 Panel 3.4). */
export function createObjectiveItem({
    id = "film-roll",
    x = 0,
    y = 0,
    carrierId = null,
    carrierSide = "factionB",
    friendlySide = "factionB",
    exitZone = { id: DEFAULT_EXIT_ZONE, x: 40, y: 0, radius: 3 }
} = {}) {
    return {
        id: String(id),
        x: Number(x) || 0,
        y: Number(y) || 0,
        carrierId,
        carrierSide: carrierId ? carrierSide : null,
        friendlySide: String(friendlySide),
        exitZone: { ...exitZone },
        state: carrierId ? "carried" : "dropped", // carried | dropped | extracted | seized
        seizedByEnemy: false
    };
}

export function dropObjectiveItem(item, { x = null, y = null } = {}) {
    if (!item || item.state === "extracted" || item.state === "seized") return item;
    if (x !== null) item.x = Number(x) || 0;
    if (y !== null) item.y = Number(y) || 0;
    item.carrierId = null;
    item.carrierSide = null;
    item.state = "dropped";
    return item;
}

export function pickupObjectiveItem(item, unit) {
    if (!item || !unit || item.state !== "dropped") return false;
    if (dist(item.x, item.y, unit.x, unit.y) > (Number(unit.pickupRadius) || 2)) return false;
    item.carrierId = unit.id;
    item.carrierSide = unit.side;
    item.x = Number(unit.x) || 0;
    item.y = Number(unit.y) || 0;
    if (unit.side === item.friendlySide) {
        item.state = "carried";
    } else {
        item.state = "seized";
        item.seizedByEnemy = true;
    }
    return true;
}

export function stepObjectiveItem(item, { carrier = null } = {}) {
    if (!item || item.state !== "carried") return item;
    if (!carrier || carrier.alive === false) {
        return dropObjectiveItem(item);
    }
    item.x = Number(carrier.x) || 0;
    item.y = Number(carrier.y) || 0;
    if (pointInZone(item.x, item.y, item.exitZone)) {
        item.state = "extracted";
    }
    return item;
}

/** 4b. Scripted truce hold-fire window around neutral medical tent (Panel 4.2). */
export function createTruceZone({
    id = "one-day-of-peace",
    x = 15,
    y = 15,
    radius = 10,
    startSec = 0,
    endSec = 120,
    medicalTent = true
} = {}) {
    return {
        id: String(id),
        x: Number(x) || 0,
        y: Number(y) || 0,
        radius: Number(radius) || 10,
        startSec: Number(startSec) || 0,
        endSec: Number(endSec) || 120,
        medicalTent: Boolean(medicalTent),
        violations: []
    };
}

export function isTruceActive(zone, simTimeSec = 0) {
    if (!zone) return false;
    const t = Number(simTimeSec) || 0;
    return t >= zone.startSec && t <= zone.endSec;
}

export function evaluateFireInTruce(zone, { attacker = null, target = null, simTimeSec = 0 } = {}) {
    if (!zone || !isTruceActive(zone, simTimeSec)) {
        return { suppressed: false, violated: false };
    }
    const attackerIn = attacker ? pointInZone(attacker.x, attacker.y, zone) : false;
    const targetIn = target ? pointInZone(target.x, target.y, zone) : false;
    if (!attackerIn && !targetIn) {
        return { suppressed: false, violated: false };
    }
    zone.violations.push({
        simTimeSec: Number(simTimeSec) || 0,
        attackerSide: attacker?.side || null,
        targetSide: target?.side || null
    });
    return { suppressed: true, violated: true };
}

/** Deterministic JSON serialization and FNV-1a replay hash. */
export function serializeMissionMechanics(state) {
    return JSON.parse(JSON.stringify(state));
}

export function deserializeMissionMechanics(data) {
    return JSON.parse(JSON.stringify(data));
}

export function hashMissionMechanics(state) {
    const payload = JSON.stringify(serializeMissionMechanics(state));
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}
